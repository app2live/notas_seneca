import fictionalCsvRaw from '../../fixtures/alumnos_ficticios.csv?raw';
import type {
  AnonymousDomDiagnostic,
  DomScanResult,
  FillInstruction,
  FillReport,
} from '../adapters/senecaDomAdapter';
import { buildBackupCsv, buildBackupFilename } from '../core/backup';
import { buildDryRunPlan } from '../core/matcher';
import { detectDefaultColumns, parseSpreadsheetBuffer } from '../core/parser';
import type { ColumnMapping, DryRunPlan, GradeScaleConfig, ParsedSheet } from '../core/types';
import { validateSheetRows } from '../core/validator';
import { loadPreferences, savePreferences, type ExtensionPreferences } from './preferences';

let prefs: ExtensionPreferences = loadPreferences();
let currentSheet: ParsedSheet | null = null;
let isDemoSheetLoaded = false;
let currentScan: DomScanResult | null = null;
let currentPlan: DryRunPlan | null = null;
let stepCursor = 0;

const btnModeReal = document.getElementById('btn-mode-real') as HTMLButtonElement;
const btnModeDummy = document.getElementById('btn-mode-dummy') as HTMLButtonElement;
const dummyBanner = document.getElementById('dummy-banner') as HTMLDivElement;
const btnOpenDummy = document.getElementById('btn-open-dummy') as HTMLButtonElement;
const btnLoadDemoCsv = document.getElementById('btn-load-demo-csv') as HTMLButtonElement;
const realModeDisclaimer = document.getElementById('real-mode-disclaimer') as HTMLElement;
const btnCancelReal = document.getElementById('btn-cancel-real') as HTMLButtonElement;
const btnConfirmReal = document.getElementById('btn-confirm-real') as HTMLButtonElement;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const fileStatus = document.getElementById('file-status') as HTMLParagraphElement;
const btnScan = document.getElementById('btn-scan') as HTMLButtonElement;
const scanStatus = document.getElementById('scan-status') as HTMLSpanElement;
const domDiagnosticBox = document.getElementById('dom-diagnostic-box') as HTMLDivElement;
const btnCopyDiagnostic = document.getElementById('btn-copy-diagnostic') as HTMLButtonElement;
const diagnosticStatus = document.getElementById('diagnostic-status') as HTMLSpanElement;
const selectStudentCol = document.getElementById('select-student-col') as HTMLSelectElement;
const selectGradeCol = document.getElementById('select-grade-col') as HTMLSelectElement;
const selectTargetField = document.getElementById('select-target-field') as HTMLSelectElement;
const selectScaleMode = document.getElementById('select-scale-mode') as HTMLSelectElement;
const numericOptions = document.getElementById('numeric-options') as HTMLDivElement;
const inputMin = document.getElementById('input-min') as HTMLInputElement;
const inputMax = document.getElementById('input-max') as HTMLInputElement;
const inputDecimals = document.getElementById('input-decimals') as HTMLInputElement;
const btnDryRun = document.getElementById('btn-dry-run') as HTMLButtonElement;
const summaryBadges = document.getElementById('summary-badges') as HTMLDivElement;
const previewTbody = document.getElementById('preview-tbody') as HTMLTableSectionElement;

const radioExecStep = document.getElementById('radio-exec-step') as HTMLInputElement;
const radioExecAuto = document.getElementById('radio-exec-auto') as HTMLInputElement;
const stepControls = document.getElementById('step-controls') as HTMLDivElement;
const autoControls = document.getElementById('auto-controls') as HTMLDivElement;
const btnApplyStep = document.getElementById('btn-apply-step') as HTMLButtonElement;
const btnResetStep = document.getElementById('btn-reset-step') as HTMLButtonElement;
const btnRequestAuto = document.getElementById('btn-request-auto') as HTMLButtonElement;
const batchConfirmBox = document.getElementById('batch-confirm-box') as HTMLDivElement;
const batchConfirmText = document.getElementById('batch-confirm-text') as HTMLParagraphElement;
const btnDownloadBackup = document.getElementById('btn-download-backup') as HTMLButtonElement;
const backupStatus = document.getElementById('backup-status') as HTMLSpanElement;
const btnCancelBatch = document.getElementById('btn-cancel-batch') as HTMLButtonElement;
const btnConfirmBatch = document.getElementById('btn-confirm-batch') as HTMLButtonElement;
const applyStatus = document.getElementById('apply-status') as HTMLParagraphElement;
const donationPrompt = document.getElementById('donation-prompt') as HTMLElement;
const btnDonationLater = document.getElementById('btn-donation-later') as HTMLButtonElement;
const btnDonationDismiss = document.getElementById('btn-donation-dismiss') as HTMLButtonElement;
const feedbackPrompt = document.getElementById('feedback-prompt') as HTMLElement;
const btnOpenFeedback = document.getElementById('btn-open-feedback') as HTMLButtonElement;
const btnFeedbackClose = document.getElementById('btn-feedback-close') as HTMLButtonElement;

function maybeShowDonationPrompt(): void {
  if (prefs.targetMode === 'real' && !prefs.donationPromptDismissed) {
    donationPrompt.classList.remove('hidden');
  }
}

function getApprovedInstructions(): FillInstruction[] {
  if (!currentPlan) return [];
  return currentPlan.entries
    .filter((entry) => entry.approved && entry.targetSlot !== null)
    .map((entry) => ({
      slotId: entry.targetSlot!.slotId,
      status: entry.status,
      approved: entry.approved,
      values: entry.proposedValues,
    }));
}

function getAllTargetInstructions(): FillInstruction[] {
  if (!currentPlan) return [];
  return currentPlan.entries
    .filter((entry) => entry.targetSlot !== null)
    .map((entry) => ({
      slotId: entry.targetSlot!.slotId,
      status: entry.status,
      approved: entry.approved,
      values: entry.proposedValues,
    }));
}

function syncModeUi(): void {
  const isDummy = prefs.targetMode === 'dummy';
  btnModeReal.classList.toggle('active', !isDummy);
  btnModeDummy.classList.toggle('active', isDummy);
  dummyBanner.classList.toggle('hidden', !isDummy);
}

function syncExecModeUi(): void {
  const isAuto = radioExecAuto.checked;
  stepControls.classList.toggle('hidden', isAuto);
  autoControls.classList.toggle('hidden', !isAuto);
  if (!isAuto) {
    batchConfirmBox.classList.add('hidden');
  }
  updateButtons();
}

function syncPrefsToInputs(): void {
  syncModeUi();
  selectScaleMode.value = prefs.scaleMode;
  numericOptions.classList.toggle('hidden', prefs.scaleMode !== 'numeric');
  inputMin.value = String(prefs.minGrade);
  inputMax.value = String(prefs.maxGrade);
  inputDecimals.value = String(prefs.maxDecimals);
}

function updateButtons(): void {
  const readyForDryRun =
    Boolean(currentSheet && currentSheet.rows.length > 0) &&
    Boolean(currentScan && currentScan.slots.length > 0) &&
    Boolean(selectStudentCol.value && selectGradeCol.value && selectTargetField.value);
  btnDryRun.disabled = !readyForDryRun;

  const approved = getApprovedInstructions();
  const hasApproved = approved.length > 0;
  btnApplyStep.disabled = !hasApproved;
  btnRequestAuto.disabled = !hasApproved;

  const isModalMode =
    currentScan?.mode === 'seneca-modal' || currentScan?.mode === 'seneca-cuaderno';

  if (hasApproved && isModalMode) {
    if (stepCursor >= approved.length) {
      btnApplyStep.textContent = `Completado (${approved.length}/${approved.length})`;
      btnApplyStep.disabled = true;
    } else {
      btnApplyStep.textContent = `Rellenar alumno ${stepCursor + 1}/${approved.length} (sin Guardar)`;
    }
    btnResetStep.classList.toggle('hidden', stepCursor === 0);
  } else {
    btnApplyStep.textContent = 'Rellenar aprobados (sin Guardar)';
    btnResetStep.classList.add('hidden');
  }
}

function populateSelect(select: HTMLSelectElement, options: string[], preferred?: string): void {
  select.innerHTML = '';
  for (const opt of options) {
    const el = document.createElement('option');
    el.value = opt;
    el.textContent = opt;
    select.appendChild(el);
  }
  if (preferred && options.includes(preferred)) {
    select.value = preferred;
  }
}

function clearSheetAndPlan(message: string): void {
  currentSheet = null;
  isDemoSheetLoaded = false;
  currentPlan = null;
  stepCursor = 0;
  fileInput.value = '';
  selectStudentCol.innerHTML = '';
  selectGradeCol.innerHTML = '';
  previewTbody.innerHTML = '';
  batchConfirmBox.classList.add('hidden');
  summaryBadges.innerHTML = `
    <span class="badge green">Verde: 0</span>
    <span class="badge amber">Ámbar: 0</span>
    <span class="badge red">Rojo: 0</span>
  `;
  fileStatus.textContent = message;
  updateButtons();
}

function loadBundledDemoCsv(): void {
  const bytes = new TextEncoder().encode(fictionalCsvRaw);
  currentSheet = parseSpreadsheetBuffer(bytes, 'alumnos_ficticios.csv');
  isDemoSheetLoaded = true;
  currentPlan = null;
  stepCursor = 0;

  const detected = detectDefaultColumns(currentSheet.headers);
  populateSelect(selectStudentCol, currentSheet.headers, detected.studentColumn ?? undefined);
  populateSelect(selectGradeCol, currentSheet.headers, detected.gradeColumns[0] ?? undefined);

  fileStatus.textContent = `CSV ficticio cargado por defecto: ${currentSheet.rows.length} alumnos ficticios en memoria.`;
  updateButtons();
}

async function getActiveTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error('No se encontró ninguna pestaña activa.');
  }
  return tab.id;
}

async function ensureContentScriptAndSend<T>(tabId: number, payload: unknown): Promise<T> {
  try {
    const ping = (await chrome.tabs.sendMessage(tabId, { type: 'PING' })) as { ok?: boolean };
    if (!ping?.ok) {
      throw new Error('Content script did not respond');
    }
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/contentScript.js'],
    });
  }

  const response = (await chrome.tabs.sendMessage(tabId, payload)) as {
    ok: boolean;
    data?: T;
    error?: string;
  };
  if (!response?.ok || response.data === undefined) {
    throw new Error(response?.error ?? 'Sin respuesta de la pestaña activa.');
  }
  return response.data;
}

function buildScaleConfig(): GradeScaleConfig {
  if (selectScaleMode.value === 'code') {
    return { mode: 'code', allowedCodes: prefs.allowedCodes };
  }
  return {
    mode: 'numeric',
    min: Number(inputMin.value || '0'),
    max: Number(inputMax.value || '10'),
    maxDecimals: Number(inputDecimals.value || '2'),
    decimalSeparator: prefs.decimalSeparator,
  };
}

function renderPlan(plan: DryRunPlan): void {
  stepCursor = 0;
  batchConfirmBox.classList.add('hidden');
  summaryBadges.innerHTML = `
    <span class="badge green">Verde: ${plan.summary.green}</span>
    <span class="badge amber">Ámbar: ${plan.summary.amber}</span>
    <span class="badge red">Rojo: ${plan.summary.red}</span>
  `;

  previewTbody.innerHTML = '';
  plan.entries.forEach((entry, index) => {
    const tr = document.createElement('tr');
    tr.className = `status-${entry.status}`;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = entry.approved;
    checkbox.disabled = entry.status === 'red' || (!entry.targetSlot && entry.candidates.length === 0);
    checkbox.addEventListener('change', () => {
      entry.approved = checkbox.checked;
      stepCursor = 0;
      updateButtons();
    });

    const tdCheck = document.createElement('td');
    tdCheck.appendChild(checkbox);

    const tdStatus = document.createElement('td');
    tdStatus.textContent = entry.reason;

    const tdSource = document.createElement('td');
    tdSource.textContent = entry.sourceRow.rawName;

    const tdTarget = document.createElement('td');
    if (entry.status === 'amber' && entry.candidates.length > 0) {
      const sel = document.createElement('select');
      const blank = document.createElement('option');
      blank.value = '';
      blank.textContent = '-- Seleccionar alumno --';
      sel.appendChild(blank);

      for (const cand of entry.candidates) {
        const opt = document.createElement('option');
        opt.value = cand.slotId;
        opt.textContent = `${cand.displayName} (#${cand.domRowIndex + 1})`;
        sel.appendChild(opt);
      }

      sel.addEventListener('change', () => {
        const chosen = entry.candidates.find((c) => c.slotId === sel.value) ?? null;
        entry.targetSlot = chosen;
        entry.approved = Boolean(chosen);
        checkbox.checked = entry.approved;
        checkbox.disabled = !chosen;
        stepCursor = 0;
        updateButtons();
      });
      tdTarget.appendChild(sel);
    } else {
      tdTarget.textContent = entry.targetSlot?.displayName ?? '—';
    }

    const tdGrade = document.createElement('td');
    const gradeVal =
      Object.values(entry.proposedValues)[0] ?? Object.values(entry.sourceRow.rawGrades)[0] ?? '';
    tdGrade.textContent = gradeVal;

    tr.dataset.entryIndex = String(index);
    tr.append(tdCheck, tdStatus, tdSource, tdTarget, tdGrade);
    previewTbody.appendChild(tr);
  });

  updateButtons();
}

btnModeReal.addEventListener('click', () => {
  if (prefs.targetMode === 'real') return;
  realModeDisclaimer.classList.remove('hidden');
});

btnCancelReal.addEventListener('click', () => {
  realModeDisclaimer.classList.add('hidden');
});

btnConfirmReal.addEventListener('click', () => {
  realModeDisclaimer.classList.add('hidden');
  prefs = { ...prefs, targetMode: 'real' };
  savePreferences(prefs);
  syncModeUi();

  if (isDemoSheetLoaded) {
    clearSheetAndPlan('Modo Séneca Real activo. Selecciona tu archivo .xlsx/.csv local.');
  }
});

btnModeDummy.addEventListener('click', () => {
  realModeDisclaimer.classList.add('hidden');
  prefs = { ...prefs, targetMode: 'dummy' };
  savePreferences(prefs);
  syncModeUi();

  if (!currentSheet) {
    loadBundledDemoCsv();
  }
});

btnOpenDummy.addEventListener('click', () => {
  const url = chrome.runtime.getURL('demo/mock_seneca.html');
  void chrome.tabs.create({ url });
});

btnLoadDemoCsv.addEventListener('click', () => {
  loadBundledDemoCsv();
});

radioExecStep.addEventListener('change', syncExecModeUi);
radioExecAuto.addEventListener('change', syncExecModeUi);

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file) return;

  const buffer = await file.arrayBuffer();
  currentSheet = parseSpreadsheetBuffer(buffer, file.name);
  isDemoSheetLoaded = false;
  currentPlan = null;
  stepCursor = 0;

  const detected = detectDefaultColumns(currentSheet.headers);
  populateSelect(
    selectStudentCol,
    currentSheet.headers,
    detected.studentColumn ?? prefs.lastStudentColumn,
  );
  populateSelect(
    selectGradeCol,
    currentSheet.headers,
    detected.gradeColumns[0] ?? prefs.lastGradeColumn,
  );

  fileStatus.textContent = `${file.name}: ${currentSheet.rows.length} filas leídas en memoria.`;
  updateButtons();
});

btnScan.addEventListener('click', async () => {
  try {
    scanStatus.textContent = 'Escaneando...';
    const tabId = await getActiveTabId();
    currentScan = await ensureContentScriptAndSend<DomScanResult>(tabId, { type: 'SCAN_DOM' });

    if (currentScan.mode === 'unsupported' || currentScan.slots.length === 0) {
      scanStatus.textContent = 'No se detectó tabla o modal de calificación en esta pestaña.';
      diagnosticStatus.textContent = '';
      domDiagnosticBox.classList.remove('hidden');
    } else {
      domDiagnosticBox.classList.add('hidden');
      const modeLabel =
        currentScan.mode === 'seneca-modal'
          ? 'Modal Cuaderno'
          : currentScan.mode === 'seneca-cuaderno'
            ? 'Tabla Cuaderno'
            : 'Tabla Evaluación';
      scanStatus.textContent = `${modeLabel}: ${currentScan.slots.length} alumnos detectados.`;
      populateSelect(selectTargetField, currentScan.availableFields);
    }
    updateButtons();
  } catch (err) {
    scanStatus.textContent = err instanceof Error ? err.message : 'Error al escanear.';
  }
});

btnCopyDiagnostic.addEventListener('click', async () => {
  try {
    diagnosticStatus.textContent = 'Generando...';
    const tabId = await getActiveTabId();
    const diagnostic = await ensureContentScriptAndSend<AnonymousDomDiagnostic>(tabId, {
      type: 'GET_DOM_DIAGNOSTIC',
    });
    const serialized = JSON.stringify(diagnostic, null, 2);
    await navigator.clipboard.writeText(serialized);
    diagnosticStatus.textContent = 'Esqueleto anónimo copiado (0 nombres ni notas).';
  } catch (err) {
    diagnosticStatus.textContent =
      err instanceof Error ? err.message : 'No se pudo copiar el diagnóstico.';
  }
});

selectScaleMode.addEventListener('change', () => {
  prefs = { ...prefs, scaleMode: selectScaleMode.value === 'code' ? 'code' : 'numeric' };
  savePreferences(prefs);
  syncPrefsToInputs();
});

btnDryRun.addEventListener('click', () => {
  if (!currentSheet || !currentScan) return;

  prefs = {
    ...prefs,
    minGrade: Number(inputMin.value || '0'),
    maxGrade: Number(inputMax.value || '10'),
    maxDecimals: Number(inputDecimals.value || '2'),
    lastStudentColumn: selectStudentCol.value,
    lastGradeColumn: selectGradeCol.value,
  };
  savePreferences(prefs);

  const mapping: ColumnMapping = {
    studentColumn: selectStudentCol.value,
    gradeColumns: [
      {
        sourceColumn: selectGradeCol.value,
        targetField: selectTargetField.value,
        scale: buildScaleConfig(),
      },
    ],
  };

  const validated = validateSheetRows(currentSheet, mapping);
  currentPlan = buildDryRunPlan(validated, currentScan.slots, mapping);
  renderPlan(currentPlan);
  applyStatus.textContent = 'Vista previa lista. Elige Paso a paso o Automático.';
});

btnResetStep.addEventListener('click', () => {
  stepCursor = 0;
  applyStatus.textContent = 'Secuencia paso a paso reiniciada.';
  updateButtons();
});

btnApplyStep.addEventListener('click', async () => {
  if (!currentPlan || !currentScan) return;

  try {
    const tabId = await getActiveTabId();
    const isModalMode =
      currentScan.mode === 'seneca-modal' || currentScan.mode === 'seneca-cuaderno';

    if (isModalMode) {
      const approved = getApprovedInstructions();
      const current = approved[stepCursor];
      if (!current) return;

      const res = await ensureContentScriptAndSend<{
        filled: boolean;
        saved: boolean;
        fieldsUpdated: string[];
      }>(tabId, {
        type: 'FILL_STEP_STUDENT',
        instruction: current,
      });

      if (res.filled) {
        stepCursor += 1;
        applyStatus.textContent = `Alumno ${stepCursor}/${approved.length} rellenado. Revisa en Séneca, pulsa «Guardar y continuar» y luego avanza al siguiente.`;
        if (stepCursor >= approved.length) {
          maybeShowDonationPrompt();
        }
      } else {
        applyStatus.textContent = 'No se pudo rellenar el alumno actual en el modal.';
      }
      updateButtons();
      return;
    }

    const report = await ensureContentScriptAndSend<FillReport>(tabId, {
      type: 'APPLY_GRADES',
      instructions: getAllTargetInstructions(),
      autoSave: false,
    });

    applyStatus.textContent = `Rellenados: ${report.filledCount} · Omitidos: ${report.skippedCount}. Recuerda pulsar Guardar manualmente.`;
    if (report.filledCount > 0) {
      maybeShowDonationPrompt();
    }
  } catch (err) {
    applyStatus.textContent = err instanceof Error ? err.message : 'Error al rellenar.';
  }
});

btnRequestAuto.addEventListener('click', () => {
  if (!currentPlan) return;
  const approvedCount = getApprovedInstructions().length;
  const omittedCount = currentPlan.summary.total - approvedCount;
  const envLabel = prefs.targetMode === 'real' ? 'SÉNECA REAL' : 'Modo Prueba (Dummy)';

  backupStatus.textContent = '';
  batchConfirmText.textContent = `Vas a rellenar y pulsar Guardar automáticamente para ${approvedCount} alumno(s) aprobado(s) en ${envLabel} (${omittedCount} omitido(s)). ¿Confirmar?`;
  batchConfirmBox.classList.remove('hidden');
});

btnDownloadBackup.addEventListener('click', () => {
  if (!currentScan || currentScan.slots.length === 0) return;
  const csv = buildBackupCsv(currentScan);
  const filename = buildBackupFilename();
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
  backupStatus.textContent = `Copia local guardada (${filename}).`;
});

btnCancelBatch.addEventListener('click', () => {
  batchConfirmBox.classList.add('hidden');
});

btnConfirmBatch.addEventListener('click', async () => {
  if (!currentPlan) return;
  batchConfirmBox.classList.add('hidden');

  try {
    applyStatus.textContent = 'Ejecutando lote automático…';
    const tabId = await getActiveTabId();
    const report = await ensureContentScriptAndSend<FillReport>(tabId, {
      type: 'APPLY_GRADES',
      instructions: getAllTargetInstructions(),
      autoSave: true,
    });

    applyStatus.textContent = `Lote completado: ${report.filledCount} rellenados, ${report.savedCount} guardados, ${report.skippedCount} omitidos.`;
    if (report.filledCount > 0) {
      maybeShowDonationPrompt();
    }
  } catch (err) {
    applyStatus.textContent = err instanceof Error ? err.message : 'Error en lote automático.';
  }
});

btnDonationLater.addEventListener('click', () => {
  donationPrompt.classList.add('hidden');
});

btnDonationDismiss.addEventListener('click', () => {
  prefs = { ...prefs, donationPromptDismissed: true };
  savePreferences(prefs);
  donationPrompt.classList.add('hidden');
});

btnOpenFeedback.addEventListener('click', () => {
  feedbackPrompt.classList.toggle('hidden');
});

btnFeedbackClose.addEventListener('click', () => {
  feedbackPrompt.classList.add('hidden');
});

syncPrefsToInputs();
syncExecModeUi();
if (prefs.targetMode === 'dummy') {
  loadBundledDemoCsv();
}
updateButtons();
