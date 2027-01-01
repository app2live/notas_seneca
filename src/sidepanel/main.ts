import fictionalCsvRaw from '../../fixtures/alumnos_ficticios.csv?raw';
import type {
  DomScanResult,
  FillInstruction,
  FillReport,
} from '../adapters/senecaDomAdapter';
import { buildDryRunPlan } from '../core/matcher';
import { detectDefaultColumns, parseSpreadsheetBuffer } from '../core/parser';
import type {
  ColumnMapping,
  DryRunPlan,
  GradeScaleConfig,
  MatchEntry,
  ParsedSheet,
} from '../core/types';
import { validateSheetRows } from '../core/validator';
import { loadPreferences, savePreferences, type ExtensionPreferences } from './preferences';

let prefs: ExtensionPreferences = loadPreferences();
let currentSheet: ParsedSheet | null = null;
let isDemoSheetLoaded = false;
let currentScan: DomScanResult | null = null;
let scannedTabId: number | null = null;
let demoTabId: number | null = (() => {
  try {
    const raw = sessionStorage.getItem('notas_seneca_demo_tab_id');
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
})();
let ensureDemoTabPromise: Promise<void> | null = null;
let currentPlan: DryRunPlan | null = null;
let stepCursor = 0;
let execMode: 'step' | 'auto' = 'step';
let isApplying = false;
let demoStep: 0 | 1 | 2 | 3 | 4 = 0;

const btnModeReal = document.getElementById('btn-mode-real') as HTMLButtonElement;
const btnModeDummy = document.getElementById('btn-mode-dummy') as HTMLButtonElement;
const btnStartDemo = document.getElementById('btn-start-demo') as HTMLButtonElement;
const demoTourCard = document.getElementById('demo-tour-card') as HTMLElement;
const demoTourStep = document.getElementById('demo-tour-step') as HTMLSpanElement;
const demoTourText = document.getElementById('demo-tour-text') as HTMLParagraphElement;
const btnDemoClose = document.getElementById('btn-demo-close') as HTMLButtonElement;
const btnDemoPrev = document.getElementById('btn-demo-prev') as HTMLButtonElement;
const btnDemoNext = document.getElementById('btn-demo-next') as HTMLButtonElement;
const btnDemoRun = document.getElementById('btn-demo-run') as HTMLButtonElement;
const demoCompleteActions = document.getElementById('demo-complete-actions') as HTMLDivElement;
const btnDemoShare = document.getElementById('btn-demo-share') as HTMLButtonElement;
const btnDemoFeedback = document.getElementById('btn-demo-feedback') as HTMLButtonElement;
const btnDemoCoffee = document.getElementById('btn-demo-coffee') as HTMLButtonElement;
const demoShareStatus = document.getElementById('demo-share-status') as HTMLParagraphElement;
const SHARE_MESSAGE =
  'Notas Séneca (gratis y 100 % local, sin red): pasa calificaciones de Excel o CSV a Séneca desde tu ordenador. https://github.com/app2live/notas_seneca';
const SENECA_ORIGIN_PATTERN = 'https://seneca.juntadeandalucia.es/*';
const realModeDisclaimer = document.getElementById('real-mode-disclaimer') as HTMLElement;
const btnCancelReal = document.getElementById('btn-cancel-real') as HTMLButtonElement;
const btnConfirmReal = document.getElementById('btn-confirm-real') as HTMLButtonElement;

const btnScan = document.getElementById('btn-scan') as HTMLButtonElement;
const scanStatus = document.getElementById('scan-status') as HTMLSpanElement;
const domDiagnosticBox = document.getElementById('dom-diagnostic-box') as HTMLDivElement;
const mockWarningBanner = document.getElementById('mock-warning-banner') as HTMLDivElement;

const fileDropzone = document.getElementById('file-dropzone') as HTMLLabelElement;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const fileStatus = document.getElementById('file-status') as HTMLParagraphElement;

const mappingCard = document.getElementById('mapping-card') as HTMLElement;
const mappingDetails = document.getElementById('mapping-details') as HTMLDetailsElement;
const mappingSummary = document.getElementById('mapping-summary') as HTMLElement;
const selectStudentCol = document.getElementById('select-student-col') as HTMLSelectElement;
const selectGradeCol = document.getElementById('select-grade-col') as HTMLSelectElement;
const selectTargetField = document.getElementById('select-target-field') as HTMLSelectElement;
const selectScaleMode = document.getElementById('select-scale-mode') as HTMLSelectElement;
const numericOptions = document.getElementById('numeric-options') as HTMLDivElement;
const inputMin = document.getElementById('input-min') as HTMLInputElement;
const inputMax = document.getElementById('input-max') as HTMLInputElement;
const inputDecimals = document.getElementById('input-decimals') as HTMLInputElement;

const previewCard = document.getElementById('preview-card') as HTMLElement;
const chkOnlyIssues = document.getElementById('chk-only-issues') as HTMLInputElement;
const summaryBadges = document.getElementById('summary-badges') as HTMLDivElement;
const previewTbody = document.getElementById('preview-tbody') as HTMLTableSectionElement;

const applyCard = document.getElementById('apply-card') as HTMLElement;
const btnExecStep = document.getElementById('btn-exec-step') as HTMLButtonElement;
const btnExecAuto = document.getElementById('btn-exec-auto') as HTMLButtonElement;
const execModeHint = document.getElementById('exec-mode-hint') as HTMLParagraphElement;
const stepControls = document.getElementById('step-controls') as HTMLDivElement;
const autoControls = document.getElementById('auto-controls') as HTMLDivElement;
const btnApplyStep = document.getElementById('btn-apply-step') as HTMLButtonElement;
const btnResetStep = document.getElementById('btn-reset-step') as HTMLButtonElement;
const btnRequestAuto = document.getElementById('btn-request-auto') as HTMLButtonElement;
const batchConfirmBox = document.getElementById('batch-confirm-box') as HTMLDivElement;
const batchConfirmText = document.getElementById('batch-confirm-text') as HTMLParagraphElement;
const chkOverwriteExisting = document.getElementById('chk-overwrite-existing') as HTMLInputElement;
const btnCancelBatch = document.getElementById('btn-cancel-batch') as HTMLButtonElement;
const btnConfirmBatch = document.getElementById('btn-confirm-batch') as HTMLButtonElement;
const applyStatus = document.getElementById('apply-status') as HTMLParagraphElement;

const donationPrompt = document.getElementById('donation-prompt') as HTMLElement;
const btnDonationLater = document.getElementById('btn-donation-later') as HTMLButtonElement;
const btnDonationDismiss = document.getElementById('btn-donation-dismiss') as HTMLButtonElement;
const feedbackPrompt = document.getElementById('feedback-prompt') as HTMLElement;
const btnOpenFeedback = document.getElementById('btn-open-feedback') as HTMLButtonElement;
const btnFeedbackClose = document.getElementById('btn-feedback-close') as HTMLButtonElement;

function formatStudentMismatchTooltip(entry: MatchEntry): string {
  if (entry.reason === 'AMBIGUOUS_MATCH') {
    return 'Hay varios alumnos con el mismo nombre en Séneca';
  }
  if (entry.reason === 'FUZZY_MATCH') {
    return entry.candidates[0]
      ? `Nombre parecido en Séneca: ${entry.candidates[0].displayName}`
      : 'Nombre parecido en Séneca';
  }
  return 'No coincide exactamente con ningún alumno de la clase en Séneca';
}

function formatTargetFieldLabel(field: string): string {
  if (field === 'nota_actividad') return 'Nota de la actividad';
  if (field === 'eval1') return 'Nota 1ª Evaluación';
  if (field === 'codigo') return 'Calificación (letras)';
  return field;
}

function maybeShowDonationPrompt(): void {
  if (prefs.targetMode === 'real' && !prefs.donationPromptDismissed) {
    donationPrompt.classList.remove('hidden');
  }
}

function getMarkedInstructions(): FillInstruction[] {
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

function syncMockWarningBanner(): void {
  const showWarning = prefs.targetMode === 'real' && Boolean(currentScan?.isMockPage);
  mockWarningBanner.classList.toggle('hidden', !showWarning);
}

function syncModeUi(): void {
  const isDemoActive = demoStep !== 0;
  const isDummy = prefs.targetMode === 'dummy';
  btnStartDemo.classList.toggle('active', isDemoActive);
  btnModeDummy.classList.toggle('active', !isDemoActive && isDummy);
  btnModeReal.classList.toggle('active', !isDemoActive && !isDummy);
  syncMockWarningBanner();
}

function syncExecModeUi(): void {
  const isAuto = execMode === 'auto';
  btnExecStep.classList.toggle('active', !isAuto);
  btnExecAuto.classList.toggle('active', isAuto);
  stepControls.classList.toggle('hidden', isAuto);
  autoControls.classList.toggle('hidden', !isAuto);
  execModeHint.textContent = isAuto
    ? 'Rellena y pulsa Guardar en todos los alumnos marcados (pide confirmación previa).'
    : 'Rellena la nota y tú pulsas Guardar en Séneca.';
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

function updateMappingSummary(): void {
  const studentCol = selectStudentCol.value;
  const gradeCol = selectGradeCol.value;
  const targetField = selectTargetField.value;
  const scaleText =
    selectScaleMode.value === 'code'
      ? 'Letras'
      : `${inputMin.value || '1'}–${inputMax.value || '10'} (${inputDecimals.value || '2'} dec.)`;

  if (studentCol && gradeCol && targetField) {
    mappingSummary.textContent = `${studentCol} → ${gradeCol} · ${formatTargetFieldLabel(targetField)} · ${scaleText}`;
  } else if (studentCol && gradeCol) {
    mappingSummary.textContent = `${studentCol} → ${gradeCol} · ${scaleText}`;
  } else {
    mappingSummary.textContent = 'Ajustar columnas y tipo de nota';
  }
}

function updateButtons(): void {
  const marked = getMarkedInstructions();
  const hasMarked = marked.length > 0;
  btnApplyStep.disabled = !hasMarked || isApplying;
  btnRequestAuto.disabled = !hasMarked || isApplying;
  btnConfirmBatch.disabled = isApplying;

  const isModalMode =
    currentScan?.mode === 'seneca-modal' || currentScan?.mode === 'seneca-cuaderno';

  if (hasMarked && isModalMode) {
    if (stepCursor >= marked.length) {
      btnApplyStep.textContent = `Completado (${marked.length}/${marked.length})`;
      btnApplyStep.disabled = true;
    } else {
      btnApplyStep.textContent = `Rellenar alumno ${stepCursor + 1}/${marked.length} (sin Guardar)`;
    }
    btnResetStep.classList.toggle('hidden', stepCursor === 0);
  } else {
    btnApplyStep.textContent = hasMarked
      ? `Rellenar ${marked.length} marcados (sin Guardar)`
      : 'Rellenar marcados (sin Guardar)';
    btnResetStep.classList.add('hidden');
  }
}

function populateSelect(
  select: HTMLSelectElement,
  options: string[],
  preferred?: string,
  labelFormatter?: (opt: string) => string,
): void {
  const previous = select.value;
  select.innerHTML = '';
  for (const opt of options) {
    const el = document.createElement('option');
    el.value = opt;
    el.textContent = labelFormatter ? labelFormatter(opt) : opt;
    select.appendChild(el);
  }
  if (preferred && options.includes(preferred)) {
    select.value = preferred;
  } else if (previous && options.includes(previous)) {
    select.value = previous;
  }
}

function hidePlanCards(): void {
  previewCard.classList.add('hidden');
  applyCard.classList.add('hidden');
  batchConfirmBox.classList.add('hidden');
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
  mappingCard.classList.add('hidden');
  hidePlanCards();
  summaryBadges.innerHTML = `
    <span class="badge green">✓ Listos: 0</span>
    <span class="badge red">⚠ Revisar: 0</span>
  `;
  fileStatus.textContent = message;
  updateMappingSummary();
  updateButtons();
}

function getExistingGradeConflict(entry: MatchEntry): string | null {
  if (!entry.targetSlot) return null;
  for (const [fieldKey, nextVal] of Object.entries(entry.proposedValues)) {
    const existingRaw = entry.targetSlot.fields[fieldKey]?.currentValue?.trim() ?? '';
    const nextTrimmed = nextVal.trim();
    if (!existingRaw || !nextTrimmed) continue;
    const numExisting = Number(existingRaw.replace(',', '.'));
    const numNext = Number(nextTrimmed.replace(',', '.'));
    const differs =
      Number.isFinite(numExisting) && Number.isFinite(numNext)
        ? numExisting !== numNext
        : existingRaw.replace(',', '.').toUpperCase() !== nextTrimmed.replace(',', '.').toUpperCase();
    if (differs) return existingRaw;
  }
  return null;
}

function getMarkedConflictCount(): number {
  if (!currentPlan) return 0;
  return currentPlan.entries.filter(
    (entry) => entry.approved && getExistingGradeConflict(entry) !== null,
  ).length;
}

function formatStepStatusMessage(
  count: number,
  total: number,
  overwroteExisting?: boolean,
  existingValue?: string,
): string {
  const conflictNote =
    overwroteExisting && existingValue
      ? ` (⚠ ya tenía ${existingValue}; revisa antes de guardar)`
      : '';
  if (count >= total) {
    return `Alumno ${count}/${total} rellenado${conflictNote} (último de la lista). Revisa y pulsa Guardar en Séneca.`;
  }
  return `Alumno ${count}/${total} rellenado${conflictNote}. Al pulsar «Guardar y continuar» en Séneca saltará y precargará el siguiente con nota.`;
}

function applyRowFilter(): void {
  const onlyIssues = chkOnlyIssues.checked;
  const rows = previewTbody.querySelectorAll<HTMLTableRowElement>('tr');
  rows.forEach((row) => {
    const hide = onlyIssues && row.classList.contains('status-green');
    row.classList.toggle('hidden', hide);
  });
}

function renderPlan(plan: DryRunPlan): void {
  stepCursor = 0;
  batchConfirmBox.classList.add('hidden');
  previewCard.classList.remove('hidden');
  applyCard.classList.remove('hidden');

  const reviewCount = plan.summary.amber + plan.summary.red;
  summaryBadges.innerHTML = `
    <span class="badge green">✓ Listos: ${plan.summary.green}</span>
    <span class="badge red">⚠ Revisar: ${reviewCount}</span>
  `;

  previewTbody.innerHTML = '';
  plan.entries.forEach((entry, index) => {
    const tr = document.createElement('tr');
    tr.className = entry.status === 'green' ? 'status-green' : 'status-red';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = entry.status === 'green' && entry.approved;
    checkbox.disabled = entry.status !== 'green' || !entry.targetSlot;
    checkbox.addEventListener('change', () => {
      entry.approved = checkbox.checked;
      stepCursor = 0;
      batchConfirmBox.classList.add('hidden');
      updateButtons();
    });

    const tdCheck = document.createElement('td');
    tdCheck.className = entry.status === 'green' ? 'cell-ok' : '';
    tdCheck.appendChild(checkbox);

    const isDuplicate = entry.sourceRow.issues.includes('DUPLICATE_STUDENT');
    const isEmptyGrade = entry.sourceRow.issues.includes('EMPTY_GRADE');
    const isInvalidGrade = entry.sourceRow.issues.includes('INVALID_GRADE');
    const hasGradeError = isEmptyGrade || isInvalidGrade;

    const exactSlot =
      entry.targetSlot ??
      (entry.reason !== 'FUZZY_MATCH' && entry.candidates.length === 1
        ? entry.candidates[0]!
        : null);
    const hasStudentMatch = Boolean(exactSlot);

    const tdSource = document.createElement('td');
    tdSource.textContent = isDuplicate
      ? `${entry.sourceRow.rawName} (duplicado)`
      : entry.sourceRow.rawName;
    if (isDuplicate) {
      tdSource.className = 'cell-error';
      tdSource.title = 'Alumno repetido en tu archivo Excel/CSV';
    } else if (!hasStudentMatch) {
      tdSource.className = 'cell-error';
      tdSource.title = formatStudentMismatchTooltip(entry);
    } else {
      tdSource.className = 'cell-ok';
    }

    const tdTarget = document.createElement('td');
    tdTarget.textContent = exactSlot?.displayName ?? '—';
    if (hasStudentMatch) {
      tdTarget.className = 'cell-ok';
    } else {
      tdTarget.className = 'cell-error';
      tdTarget.title = formatStudentMismatchTooltip(entry);
    }

    const tdGrade = document.createElement('td');
    const gradeVal = isEmptyGrade
      ? '(vacía)'
      : (Object.values(entry.proposedValues)[0] ?? Object.values(entry.sourceRow.rawGrades)[0] ?? '');
    const existingConflict = !hasGradeError ? getExistingGradeConflict(entry) : null;
    if (hasGradeError) {
      tdGrade.textContent = gradeVal;
      tdGrade.className = 'cell-error';
      tdGrade.title = isEmptyGrade
        ? 'Celda de nota vacía en tu archivo'
        : 'Nota fuera de rango o con formato no válido';
    } else if (existingConflict) {
      tdGrade.textContent = `${existingConflict} → ${gradeVal}`;
      tdGrade.className = 'cell-overwrite';
      tdGrade.title = `Ya tiene nota en Séneca (${existingConflict}). No coincide con ${gradeVal}.`;
    } else {
      tdGrade.textContent = gradeVal;
      tdGrade.className = 'cell-ok';
    }

    tr.dataset.entryIndex = String(index);
    tr.append(tdCheck, tdSource, tdTarget, tdGrade);
    previewTbody.appendChild(tr);
  });

  applyRowFilter();
  updateButtons();
}

function buildScaleConfig(): GradeScaleConfig {
  if (selectScaleMode.value === 'code') {
    return { mode: 'code', allowedCodes: prefs.allowedCodes };
  }
  return {
    mode: 'numeric',
    min: Math.max(1, Number(inputMin.value || '1')),
    max: Number(inputMax.value || '10'),
    maxDecimals: Number(inputDecimals.value || '2'),
    decimalSeparator: prefs.decimalSeparator,
  };
}

function confirmResetIfMidStep(): boolean {
  if (stepCursor === 0) return true;
  return window.confirm(
    `Ya has rellenado ${stepCursor} alumno(s) paso a paso. Cambiar este ajuste reiniciará el recorrido. ¿Continuar?`,
  );
}

function recalculatePlan(): void {
  updateMappingSummary();
  batchConfirmBox.classList.add('hidden');

  if (
    !currentSheet ||
    currentSheet.rows.length === 0 ||
    !currentScan ||
    currentScan.slots.length === 0 ||
    !selectStudentCol.value ||
    !selectGradeCol.value ||
    !selectTargetField.value
  ) {
    currentPlan = null;
    hidePlanCards();
    updateButtons();
    return;
  }

  prefs = {
    ...prefs,
    scaleMode: selectScaleMode.value === 'code' ? 'code' : 'numeric',
    minGrade: Math.max(1, Number(inputMin.value || '1')),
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

  if (isDemoSheetLoaded && !currentScan.isMockPage) {
    applyStatus.textContent =
      'Aviso: tienes la lista de ejemplo cargada sobre una página real. Activa Séneca Real y sube tu Excel/CSV.';
  } else {
    applyStatus.textContent = 'Revisa los alumnos marcados y pulsa para pasar las notas.';
  }
}

async function getActiveTabId(): Promise<number> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
    throw new Error('Abre la extensión desde Chrome para leer la pestaña activa.');
  }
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

function formatTabAccessError(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (
    message.includes('Cannot access contents of the page') ||
    message.includes('must request permission')
  ) {
    return 'No hay permiso para leer esta pestaña. Abre Séneca (seneca.juntadeandalucia.es), pulsa «Confirmar y leer clase» o haz clic en el icono de la extensión sobre esa pestaña.';
  }
  return message || 'No se pudo leer la pestaña.';
}

function requestSenecaHostPermission(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.permissions?.request) {
    return Promise.resolve(true);
  }
  return chrome.permissions.request({ origins: [SENECA_ORIGIN_PATTERN] });
}

async function scanActiveTab(opts: { silent?: boolean } = {}): Promise<void> {
  const silent = Boolean(opts.silent);
  try {
    if (!silent) {
      scanStatus.textContent = 'Leyendo pestaña...';
    }
    const tabId = await getActiveTabId();
    const scan = await ensureContentScriptAndSend<DomScanResult>(tabId, { type: 'SCAN_DOM' });
    currentScan = scan;
    scannedTabId = tabId;
    syncMockWarningBanner();

    if (scan.mode === 'unsupported' || scan.slots.length === 0) {
      scanStatus.textContent = silent
        ? 'Abre tu clase en Séneca y pulsa Actualizar.'
        : 'No se detectaron alumnos en esta pestaña.';
      if (!silent) {
        domDiagnosticBox.classList.remove('hidden');
      }
      currentPlan = null;
      hidePlanCards();
    } else {
      domDiagnosticBox.classList.add('hidden');
      const modeLabel =
        scan.mode === 'seneca-modal'
          ? 'Cuaderno (ventana)'
          : scan.mode === 'seneca-cuaderno'
            ? 'Cuaderno'
            : 'Evaluación';
      scanStatus.textContent = `${modeLabel}: ${scan.slots.length} alumnos leídos.`;
      populateSelect(selectTargetField, scan.availableFields, undefined, formatTargetFieldLabel);

      if (scan.availableFields.length > 1) {
        mappingDetails.open = true;
      }
      recalculatePlan();
    }
    updateMappingSummary();
    updateButtons();
  } catch (err) {
    if (silent) {
      scanStatus.textContent = 'Abre tu clase en Séneca y pulsa Actualizar.';
      return;
    }
    scanStatus.textContent = formatTabAccessError(err);
  }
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

  fileStatus.textContent = `Lista de ejemplo cargada: ${currentSheet.rows.length} alumnos ficticios.`;
  mappingCard.classList.remove('hidden');
  mappingDetails.open = !detected.studentColumn || detected.gradeColumns.length !== 1;
  recalculatePlan();
}

async function handleUploadedFile(file: File): Promise<void> {
  if (!confirmResetIfMidStep()) return;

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

  fileStatus.textContent = `${file.name}: ${currentSheet.rows.length} filas leídas en local.`;
  mappingCard.classList.remove('hidden');
  mappingDetails.open = !detected.studentColumn || detected.gradeColumns.length > 1;

  if (!currentScan || currentScan.slots.length === 0) {
    await scanActiveTab({ silent: true });
  }
  recalculatePlan();
}

function assertSafeToWrite(activeTabId: number): string | null {
  if (!currentScan) return 'Primero actualiza la clase abierta en Séneca.';
  if (isDemoSheetLoaded && !currentScan.isMockPage) {
    return 'Bloqueado: tienes cargada la lista de ejemplo sobre una pestaña real. Activa Séneca Real y sube tu archivo.';
  }
  if (scannedTabId !== null && scannedTabId !== activeTabId) {
    return 'Has cambiado de pestaña desde el último escaneo. Pulsa ↻ Actualizar antes de pasar las notas.';
  }
  return null;
}

function saveDemoTabId(tabId: number | null): void {
  demoTabId = tabId;
  try {
    if (tabId === null) {
      sessionStorage.removeItem('notas_seneca_demo_tab_id');
    } else {
      sessionStorage.setItem('notas_seneca_demo_tab_id', String(tabId));
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

async function findExistingDemoTab(demoUrl: string): Promise<number | null> {
  if (demoTabId !== null && typeof chrome.tabs?.get === 'function') {
    try {
      const tab = await chrome.tabs.get(demoTabId);
      if (tab?.id && (!tab.url || tab.url.startsWith(demoUrl))) {
        return tab.id;
      }
    } catch {
      saveDemoTabId(null);
    }
  }

  try {
    const tabs = await chrome.tabs.query({ url: `${demoUrl}*` });
    const match = tabs.find((t) => t.id !== undefined);
    if (match?.id) {
      saveDemoTabId(match.id);
      return match.id;
    }
  } catch {
    // Ignore if URL filtering is restricted.
  }

  try {
    const windowTabs = await chrome.tabs.query({ currentWindow: true });
    const match = windowTabs.find((t) => t.id !== undefined && t.url?.startsWith(demoUrl));
    if (match?.id) {
      saveDemoTabId(match.id);
      return match.id;
    }
  } catch {
    // Ignore if window query fails.
  }

  return null;
}

async function ensureDemoTabOpenAndScan(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query || !chrome.runtime?.getURL) {
    return;
  }
  if (ensureDemoTabPromise) {
    return ensureDemoTabPromise;
  }

  ensureDemoTabPromise = (async () => {
    try {
      const demoUrl = chrome.runtime.getURL('demo/mock_seneca.html');
      const existingId = await findExistingDemoTab(demoUrl);

      if (existingId !== null) {
        await chrome.tabs.update(existingId, { active: true });
        await scanActiveTab({ silent: true });
        return;
      }

      const created = await chrome.tabs.create({ url: demoUrl, active: true });
      if (!created?.id) return;
      const createdId = created.id;
      saveDemoTabId(createdId);

      await new Promise<void>((resolveWait) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          chrome.tabs.onUpdated.removeListener(onUpdated);
          resolveWait();
        };
        const onUpdated = (tabId: number, info: { status?: string }) => {
          if (tabId === createdId && info.status === 'complete') {
            done();
          }
        };
        chrome.tabs.onUpdated.addListener(onUpdated);
        setTimeout(done, 1500);
      });

      await scanActiveTab({ silent: true });
    } catch {
      await scanActiveTab({ silent: true });
    } finally {
      ensureDemoTabPromise = null;
    }
  })();

  return ensureDemoTabPromise;
}

function clearTourHighlights(): void {
  fileDropzone.classList.remove('tour-highlight');
  mappingCard.classList.remove('tour-highlight');
  previewCard.classList.remove('tour-highlight');
  applyCard.classList.remove('tour-highlight');
}

function closeDemoTour(): void {
  demoStep = 0;
  clearTourHighlights();
  mappingDetails.open = false;
  demoCompleteActions.classList.add('hidden');
  demoShareStatus.classList.add('hidden');
  demoShareStatus.textContent = '';
  demoTourCard.classList.add('hidden');
  syncModeUi();
  chkOnlyIssues.checked = false;
  applyRowFilter();
  execMode = 'step';
  syncExecModeUi();
}

function renderDemoTourStep(step: 1 | 2 | 3 | 4): void {
  demoStep = step;
  clearTourHighlights();
  demoCompleteActions.classList.add('hidden');
  demoShareStatus.classList.add('hidden');
  demoShareStatus.textContent = '';
  demoTourCard.classList.remove('hidden');
  syncModeUi();
  demoTourStep.textContent = `Demo · Paso ${step}/4`;
  btnDemoPrev.classList.toggle('hidden', step === 1);
  btnDemoNext.classList.toggle('hidden', step === 4);
  btnDemoRun.classList.toggle('hidden', step !== 4);
  btnDemoRun.disabled = isApplying;

  if (step === 1) {
    mappingDetails.open = false;
    chkOnlyIssues.checked = false;
    applyRowFilter();
    execMode = 'step';
    syncExecModeUi();
    fileDropzone.classList.add('tour-highlight');
    fileDropzone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    demoTourText.textContent =
      '1. Archivo y clase en Séneca: elige o arrastra tu Excel (.xlsx) o CSV. La extensión lee la clase abierta en Séneca y cruza los alumnos al instante.';
  } else if (step === 2) {
    chkOnlyIssues.checked = false;
    applyRowFilter();
    execMode = 'step';
    syncExecModeUi();
    mappingCard.classList.remove('hidden');
    mappingDetails.open = true;
    mappingCard.classList.add('tour-highlight');
    mappingCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    demoTourText.textContent =
      '2. Revisar columnas: comprueba las columnas detectadas (Alumno, Nota, destino) y el tipo de nota (1–10 o letras). Si tu archivo tiene varias columnas de nota, puedes elegirla aquí.';
  } else if (step === 3) {
    mappingDetails.open = false;
    chkOnlyIssues.checked = false;
    applyRowFilter();
    previewCard.classList.add('tour-highlight');
    previewCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    demoTourText.textContent =
      '3. Revisar notas: las celdas en verde están listas y las rojas señalan incidencias (duplicado, nota vacía/fuera de rango o alumno sin coincidencia). Puedes marcar «Solo con aviso» para filtrarlas.';
  } else {
    mappingDetails.open = false;
    chkOnlyIssues.checked = false;
    applyRowFilter();
    execMode = 'auto';
    syncExecModeUi();
    applyCard.classList.add('tour-highlight');
    applyCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    demoTourText.textContent =
      '4. Pasar notas a Séneca: elige «Uno a uno» o «Todas a la vez». Pulsa abajo para ver en directo cómo se rellenan y guardan solo los alumnos en verde sobre la tabla de ejemplo.';
  }
}

async function startDemoTour(): Promise<void> {
  realModeDisclaimer.classList.add('hidden');
  prefs = { ...prefs, targetMode: 'dummy' };
  savePreferences(prefs);
  syncModeUi();
  loadBundledDemoCsv();
  await ensureDemoTabOpenAndScan();
  renderDemoTourStep(1);
}

btnStartDemo.addEventListener('click', () => {
  if (demoStep !== 0) {
    closeDemoTour();
    return;
  }
  void startDemoTour();
});

btnDemoClose.addEventListener('click', closeDemoTour);

btnDemoPrev.addEventListener('click', () => {
  if (demoStep === 2) renderDemoTourStep(1);
  else if (demoStep === 3) renderDemoTourStep(2);
  else if (demoStep === 4) renderDemoTourStep(3);
});

btnDemoNext.addEventListener('click', () => {
  if (demoStep === 1) renderDemoTourStep(2);
  else if (demoStep === 2) renderDemoTourStep(3);
  else if (demoStep === 3) renderDemoTourStep(4);
});

btnDemoRun.addEventListener('click', async () => {
  if (!currentPlan || isApplying) return;
  isApplying = true;
  btnDemoRun.disabled = true;
  updateButtons();
  try {
    await ensureDemoTabOpenAndScan();
    if (!currentScan?.isMockPage) {
      demoTourText.textContent = 'La demo solo se ejecuta sobre la pestaña de ejemplo de Séneca.';
      return;
    }
    const tabId = await getActiveTabId();
    const report = await ensureContentScriptAndSend<FillReport>(tabId, {
      type: 'APPLY_GRADES',
      instructions: getAllTargetInstructions(),
      autoSave: true,
    });
    demoStep = 0;
    clearTourHighlights();
    syncModeUi();
    execMode = 'step';
    syncExecModeUi();
    demoTourStep.textContent = 'Demo completada · Modo Probar';
    demoTourText.textContent = `¡Listo! Mira la tabla de ejemplo: se han rellenado y guardado ${report.filledCount} alumnos en verde, y los que tenían aviso (${report.skippedCount}) han quedado intactos. Ya estás en Probar; cuando quieras usar tus notas, pulsa «Séneca».`;
    btnDemoPrev.classList.add('hidden');
    btnDemoNext.classList.add('hidden');
    btnDemoRun.classList.add('hidden');
    demoCompleteActions.classList.remove('hidden');
  } catch (err) {
    demoTourText.textContent =
      err instanceof Error ? err.message : 'No se pudo ejecutar la demo en la pestaña de ejemplo.';
  } finally {
    isApplying = false;
    btnDemoRun.disabled = false;
    updateButtons();
  }
});

btnDemoShare.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(SHARE_MESSAGE);
    demoShareStatus.textContent = 'Enlace copiado: pégalo en WhatsApp, correo o donde prefieras.';
  } catch {
    demoShareStatus.textContent =
      'No se pudo copiar automáticamente. Enlace: https://github.com/app2live/notas_seneca';
  }
  demoShareStatus.classList.remove('hidden');
});

btnDemoFeedback.addEventListener('click', () => {
  feedbackPrompt.classList.remove('hidden');
  feedbackPrompt.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

btnDemoCoffee.addEventListener('click', () => {
  donationPrompt.classList.remove('hidden');
  donationPrompt.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

btnModeReal.addEventListener('click', () => {
  if (demoStep !== 0) closeDemoTour();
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
    clearSheetAndPlan('Séneca Real activo. Elige o arrastra tu Excel (.xlsx) o CSV.');
  }

  void (async () => {
    try {
      const granted = await requestSenecaHostPermission();
      if (!granted) {
        scanStatus.textContent =
          'Permiso denegado para leer Séneca. Vuelve a pulsar «↻ Actualizar» o abre el icono de la extensión en la pestaña de Séneca.';
        return;
      }
    } catch {
      // Fallback to scanActiveTab error reporting if permissions API fails.
    }
    await scanActiveTab({ silent: false });
  })();
});

btnModeDummy.addEventListener('click', () => {
  if (demoStep !== 0) closeDemoTour();
  realModeDisclaimer.classList.add('hidden');
  prefs = { ...prefs, targetMode: 'dummy' };
  savePreferences(prefs);
  syncModeUi();

  if (!currentSheet) {
    loadBundledDemoCsv();
  }
  void ensureDemoTabOpenAndScan();
});

btnScan.addEventListener('click', () => {
  if (!confirmResetIfMidStep()) return;
  void (async () => {
    if (prefs.targetMode === 'real') {
      try {
        const granted = await requestSenecaHostPermission();
        if (!granted) {
          scanStatus.textContent =
            'Permiso denegado para leer Séneca. Concede acceso a seneca.juntadeandalucia.es para leer la clase.';
          return;
        }
      } catch {
        // Fallback to scanActiveTab error reporting if permissions API fails.
      }
    }
    await scanActiveTab({ silent: false });
  })();
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) {
    void handleUploadedFile(file);
  }
});

fileDropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  fileDropzone.classList.add('drag-over');
});

fileDropzone.addEventListener('dragleave', () => {
  fileDropzone.classList.remove('drag-over');
});

fileDropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  fileDropzone.classList.remove('drag-over');
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    void handleUploadedFile(file);
  }
});

function handleMappingControlChange(): void {
  if (!confirmResetIfMidStep()) {
    syncPrefsToInputs();
    return;
  }
  numericOptions.classList.toggle('hidden', selectScaleMode.value !== 'numeric');
  recalculatePlan();
}

selectStudentCol.addEventListener('change', handleMappingControlChange);
selectGradeCol.addEventListener('change', handleMappingControlChange);
selectTargetField.addEventListener('change', handleMappingControlChange);
selectScaleMode.addEventListener('change', handleMappingControlChange);
inputMin.addEventListener('change', handleMappingControlChange);
inputMax.addEventListener('change', handleMappingControlChange);
inputDecimals.addEventListener('change', handleMappingControlChange);

chkOnlyIssues.addEventListener('change', applyRowFilter);

btnExecStep.addEventListener('click', () => {
  execMode = 'step';
  syncExecModeUi();
});

btnExecAuto.addEventListener('click', () => {
  execMode = 'auto';
  syncExecModeUi();
});

btnResetStep.addEventListener('click', () => {
  stepCursor = 0;
  applyStatus.textContent = 'Recorrido reiniciado.';
  updateButtons();
  if (scannedTabId !== null && typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
    void chrome.tabs.sendMessage(scannedTabId, { type: 'CLEAR_STEP_QUEUE' }).catch(() => undefined);
  }
});

btnApplyStep.addEventListener('click', async () => {
  if (!currentPlan || !currentScan || isApplying) return;

  isApplying = true;
  updateButtons();
  try {
    const tabId = await getActiveTabId();
    const blockReason = assertSafeToWrite(tabId);
    if (blockReason) {
      applyStatus.textContent = blockReason;
      return;
    }

    const isModalMode =
      currentScan.mode === 'seneca-modal' || currentScan.mode === 'seneca-cuaderno';

    if (isModalMode) {
      const marked = getMarkedInstructions();
      const current = marked[stepCursor];
      if (!current) return;

      const res = await ensureContentScriptAndSend<{
        filled: boolean;
        saved: boolean;
        fieldsUpdated: string[];
        overwroteExisting?: boolean;
        existingValue?: string;
      }>(tabId, {
        type: 'FILL_STEP_STUDENT',
        instruction: current,
        queue: marked,
        index: stepCursor,
      });

      if (res.filled) {
        stepCursor += 1;
        applyStatus.textContent = formatStepStatusMessage(
          stepCursor,
          marked.length,
          res.overwroteExisting,
          res.existingValue,
        );
        if (stepCursor >= marked.length) {
          maybeShowDonationPrompt();
        }
      } else {
        applyStatus.textContent = 'No se pudo rellenar el alumno actual en la ventana.';
      }
      return;
    }

    const report = await ensureContentScriptAndSend<FillReport>(tabId, {
      type: 'APPLY_GRADES',
      instructions: getAllTargetInstructions(),
      autoSave: false,
    });

    applyStatus.textContent = `Rellenados: ${report.filledCount} · Omitidos: ${report.skippedCount}. Recuerda pulsar Guardar en Séneca.`;
    if (report.filledCount > 0) {
      maybeShowDonationPrompt();
    }
  } catch (err) {
    applyStatus.textContent = err instanceof Error ? err.message : 'Error al rellenar.';
  } finally {
    isApplying = false;
    updateButtons();
  }
});

btnRequestAuto.addEventListener('click', () => {
  if (!currentPlan) return;
  const markedCount = getMarkedInstructions().length;
  const omittedCount = currentPlan.summary.total - markedCount;
  const conflictCount = getMarkedConflictCount();
  const envLabel = prefs.targetMode === 'real' ? 'SÉNECA REAL' : 'Modo Prueba';

  chkOverwriteExisting.checked = false;

  const conflictMessage =
    conflictCount > 0
      ? ` Hay ${conflictCount} alumno(s) con nota distinta que se machacarían si marcas «Sobrescribir».`
      : currentScan?.mode === 'seneca-cuaderno'
        ? ' En Cuaderno, si algún alumno ya tiene nota distinta, se omitirá salvo que marques «Sobrescribir».'
        : '';

  batchConfirmText.textContent = `Vas a rellenar y guardar automáticamente ${markedCount} alumno(s) marcado(s) en ${envLabel} (${omittedCount} sin marcar).${conflictMessage} ¿Confirmar?`;
  batchConfirmBox.classList.remove('hidden');
});

btnCancelBatch.addEventListener('click', () => {
  batchConfirmBox.classList.add('hidden');
});

btnConfirmBatch.addEventListener('click', async () => {
  if (!currentPlan || isApplying) return;
  batchConfirmBox.classList.add('hidden');

  isApplying = true;
  updateButtons();
  try {
    const tabId = await getActiveTabId();
    const blockReason = assertSafeToWrite(tabId);
    if (blockReason) {
      applyStatus.textContent = blockReason;
      return;
    }

    applyStatus.textContent = 'Rellenando y guardando notas…';
    const report = await ensureContentScriptAndSend<FillReport>(tabId, {
      type: 'APPLY_GRADES',
      instructions: getAllTargetInstructions(),
      autoSave: true,
      overwriteExisting: chkOverwriteExisting.checked,
    });

    const extraParts: string[] = [];
    if ((report.overwrittenCount ?? 0) > 0) {
      extraParts.push(`${report.overwrittenCount} sobrescritos`);
    }
    if ((report.skippedExistingCount ?? 0) > 0) {
      extraParts.push(`${report.skippedExistingCount} omitidos por tener nota distinta`);
    }
    const extraSuffix = extraParts.length > 0 ? ` (${extraParts.join(', ')})` : '';
    applyStatus.textContent = `Listo: ${report.filledCount} rellenados, ${report.savedCount} guardados, ${report.skippedCount} omitidos${extraSuffix}.`;
    if (report.filledCount > 0) {
      maybeShowDonationPrompt();
    }
  } catch (err) {
    applyStatus.textContent = err instanceof Error ? err.message : 'Error al guardar las notas.';
  } finally {
    isApplying = false;
    updateButtons();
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

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage?.addListener) {
  chrome.runtime.onMessage.addListener(
    (message: {
      type?: string;
      filledCount?: number;
      total?: number;
      overwroteExisting?: boolean;
      existingValue?: string;
    }) => {
      if (message?.type !== 'STEP_ADVANCED') return;
      const nextCount = Number(message.filledCount ?? 0);
      const total = Number(message.total ?? 0);
      if (nextCount > 0 && total > 0) {
        stepCursor = nextCount;
        applyStatus.textContent = formatStepStatusMessage(
          stepCursor,
          total,
          message.overwroteExisting,
          message.existingValue,
        );
        updateButtons();
        if (stepCursor >= total) {
          maybeShowDonationPrompt();
        }
      }
    },
  );
}

syncPrefsToInputs();
syncExecModeUi();
updateMappingSummary();
updateButtons();

if (prefs.targetMode === 'dummy') {
  void startDemoTour();
} else {
  void scanActiveTab({ silent: true });
}
