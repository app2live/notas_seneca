import { buildNameTokenKey, normalizeStudentName } from '../core/normalizer';
import type { DomFieldInfo, DomStudentSlot } from '../core/types';

export type SenecaViewMode = 'seneca-modal' | 'seneca-cuaderno' | 'seneca-table' | 'unsupported';

export interface SenecaSelectors {
  modalContainer: string;
  modalStudentSelect: string;
  modalGradeInputs: string;
  modalSaveButton: string;
  modalCloseButton: string;
  cuadernoTable: string;
  cuadernoOpenModalButton: string;
  tableContainer: string;
  tableRow: string;
  tableStudentNameCell: string;
}

export const DEFAULT_SENECA_SELECTORS: SenecaSelectors = {
  modalContainer: '.modal-content',
  modalStudentSelect: 'select#selecbuscadoralumnado',
  modalGradeInputs: 'input.notaCriterioModal',
  modalSaveButton: '#btn-modal-guardar, .modal-footer button.btn:not(.btn-cancel)',
  modalCloseButton: '#btn-modal-salir, .modal-footer button.btn-cancel, .modal-header button.close',
  cuadernoTable: 'table.tabla-SNC, table#Gen_Id_000001',
  cuadernoOpenModalButton: '.btn-open-modal, td.snc-col-3 button, td.snc-col-3 a',
  tableContainer: 'table[data-seneca-table="calificaciones"]',
  tableRow: 'tbody tr',
  tableStudentNameCell: '.seneca-student-name, td.snc-col-0',
};

export interface DomScanResult {
  mode: SenecaViewMode;
  isMockPage: boolean;
  activeModalStudentId: string | null;
  availableFields: string[];
  slots: DomStudentSlot[];
}

export interface AnonymousDomElementSummary {
  tag: string;
  id: string | null;
  classes: string[];
  visible: boolean;
  dataSenecaTable?: string | null;
  rowCount?: number;
  inputCount?: number;
  selectCount?: number;
  buttonCount?: number;
  optionCount?: number;
}

export interface AnonymousDomDiagnostic {
  detectedMode: SenecaViewMode;
  tableCount: number;
  modalCount: number;
  selectCount: number;
  inputCount: number;
  iframeCount: number;
  tables: AnonymousDomElementSummary[];
  modals: AnonymousDomElementSummary[];
  selects: AnonymousDomElementSummary[];
}

export interface FillInstruction {
  slotId: string;
  status: 'green' | 'amber' | 'red';
  approved: boolean;
  values: Record<string, string>;
}

export interface FillReport {
  mode: SenecaViewMode;
  filledCount: number;
  savedCount: number;
  skippedCount: number;
  skippedExistingCount?: number;
  overwrittenCount?: number;
  details: Array<{
    slotId: string;
    action: 'filled' | 'filled-and-saved' | 'skipped' | 'marked-amber' | 'marked-red';
    fieldsUpdated: string[];
  }>;
}

export function normalizeGradeForCompare(raw: string): string {
  return raw.trim().replace(',', '.').toUpperCase();
}

export function gradeValuesDiffer(existingRaw: string, nextRaw: string): boolean {
  const existing = existingRaw.trim();
  const next = nextRaw.trim();
  if (!existing || !next) return false;
  const numExisting = Number(existing.replace(',', '.'));
  const numNext = Number(next.replace(',', '.'));
  if (Number.isFinite(numExisting) && Number.isFinite(numNext)) {
    return numExisting !== numNext;
  }
  return normalizeGradeForCompare(existing) !== normalizeGradeForCompare(next);
}

function isElementVisible(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
}

function formatForControl(control: HTMLInputElement | HTMLSelectElement, rawValue: string): string {
  if (control instanceof HTMLInputElement && control.type === 'number') {
    const numericVal = Number(rawValue.replace(',', '.'));
    if (!Number.isFinite(numericVal)) return rawValue;
    const min = control.min !== '' ? Number(control.min) : null;
    const max = control.max !== '' ? Number(control.max) : null;
    let clamped = numericVal;
    if (min !== null && Number.isFinite(min) && clamped < min) {
      clamped = min;
    }
    if (max !== null && Number.isFinite(max) && clamped > max) {
      clamped = max;
    }
    return String(clamped);
  }
  return rawValue;
}

function setControlValueWithEvents(
  control: HTMLInputElement | HTMLSelectElement,
  rawValue: string,
): boolean {
  const formatted = formatForControl(control, rawValue);

  if (control instanceof HTMLSelectElement) {
    const hasOption = Array.from(control.options).some((opt) => opt.value === formatted);
    if (!hasOption) return false;
  }

  control.focus();
  control.value = formatted;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
  control.dispatchEvent(new Event('blur', { bubbles: true }));
  return true;
}

function applyRowHighlight(row: HTMLElement, status: 'filled' | 'amber' | 'red' | 'skipped'): void {
  const colors: Record<typeof status, { bg: string; border: string }> = {
    filled: { bg: '#dcfce7', border: '#16a34a' },
    amber: { bg: '#fef3c7', border: '#d97706' },
    red: { bg: '#fee2e2', border: '#dc2626' },
    skipped: { bg: '#f1f5f9', border: '#94a3b8' },
  };
  const palette = colors[status];
  row.style.backgroundColor = palette.bg;
  row.style.outline = `2px solid ${palette.border}`;
  row.dataset.notasSenecaStatus = status;
}

export function findModalSaveButton(
  modal: Element,
  selectors: SenecaSelectors = DEFAULT_SENECA_SELECTORS,
): HTMLButtonElement | null {
  const explicit = modal.querySelector<HTMLButtonElement>(selectors.modalSaveButton);
  if (explicit) return explicit;
  const buttons = Array.from(modal.querySelectorAll<HTMLButtonElement>('button'));
  return (
    buttons.find((b) => /guardar/i.test(b.textContent ?? '') && !b.classList.contains('btn-cancel')) ??
    null
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isMockDocument(doc: Document): boolean {
  return (
    doc.documentElement?.dataset?.notasSenecaMock === 'true' ||
    doc.URL.includes('/demo/mock_seneca.html') ||
    doc.URL.endsWith('mock_seneca.html')
  );
}

export function scanSenecaDom(
  doc: Document = document,
  selectors: SenecaSelectors = DEFAULT_SENECA_SELECTORS,
): DomScanResult {
  const isMockPage = isMockDocument(doc);
  // 1. Open Cuaderno modal when visible
  const modal = doc.querySelector(selectors.modalContainer);
  const modalSelect = modal?.querySelector<HTMLSelectElement>(selectors.modalStudentSelect) ?? null;
  const modalInputs = modal
    ? Array.from(modal.querySelectorAll<HTMLInputElement>(selectors.modalGradeInputs))
    : [];

  if (isElementVisible(modal) && modalSelect && modalInputs.length > 0) {
    const fieldsTemplate: Record<string, DomFieldInfo> = {
      nota_actividad: {
        controlType: 'input',
        currentValue: modalInputs[0]?.value ?? '',
      },
    };

    const slots: DomStudentSlot[] = [];
    Array.from(modalSelect.options).forEach((opt, idx) => {
      const displayName = opt.text.trim();
      if (!displayName || opt.value === '' || opt.value === '-1') return;
      slots.push({
        slotId: opt.value || `modal-opt-${idx}`,
        domRowIndex: idx,
        displayName,
        normalizedName: normalizeStudentName(displayName),
        tokenKey: buildNameTokenKey(displayName),
        fields: { ...fieldsTemplate },
      });
    });

    return {
      mode: 'seneca-modal',
      isMockPage,
      activeModalStudentId: modalSelect.value || null,
      availableFields: ['nota_actividad'],
      slots,
    };
  }

  // 2. Visible flat grading table with direct input/select controls
  const directTables = Array.from(
    doc.querySelectorAll<HTMLTableElement>(selectors.tableContainer),
  ).filter((tbl) => isElementVisible(tbl));

  for (const table of directTables) {
    const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>(selectors.tableRow));
    const availableFields = new Set<string>();
    const slots: DomStudentSlot[] = [];

    rows.forEach((row, idx) => {
      const nameCell = row.querySelector(selectors.tableStudentNameCell);
      const displayName = nameCell?.textContent?.trim() ?? '';
      if (!displayName) return;

      const controls = Array.from(
        row.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input:not([type="hidden"]), select'),
      );
      if (controls.length === 0) return;

      const fields: Record<string, DomFieldInfo> = {};
      controls.forEach((ctrl, ctrlIdx) => {
        const fieldKey = ctrl.dataset.field || ctrl.name || ctrl.id || `field_${ctrlIdx}`;
        availableFields.add(fieldKey);
        fields[fieldKey] = {
          controlType: ctrl instanceof HTMLSelectElement ? 'select' : 'input',
          currentValue: ctrl.value,
          options:
            ctrl instanceof HTMLSelectElement
              ? Array.from(ctrl.options).map((o) => o.value)
              : undefined,
        };
      });

      const slotId = row.dataset.studentId || `row-${idx}`;
      row.dataset.notasSenecaSlotId = slotId;

      slots.push({
        slotId,
        domRowIndex: idx,
        displayName,
        normalizedName: normalizeStudentName(displayName),
        tokenKey: buildNameTokenKey(displayName),
        fields,
      });
    });

    if (slots.length > 0) {
      return {
        mode: 'seneca-table',
        isMockPage,
        activeModalStudentId: null,
        availableFields: [...availableFields],
        slots,
      };
    }
  }

  // 3. Visible Cuaderno table (modal currently closed — rows open grading modal on click)
  const cuadernoTables = Array.from(
    doc.querySelectorAll<HTMLTableElement>(selectors.cuadernoTable),
  ).filter((tbl) => isElementVisible(tbl));

  for (const table of cuadernoTables) {
    const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>(selectors.tableRow));
    const slots: DomStudentSlot[] = [];

    rows.forEach((row, idx) => {
      const nameCell = row.querySelector(selectors.tableStudentNameCell);
      const displayName = nameCell?.textContent?.trim() ?? '';
      if (!displayName) return;

      const slotId = row.dataset.studentId || `cuaderno-row-${idx}`;
      row.dataset.notasSenecaSlotId = slotId;

      slots.push({
        slotId,
        domRowIndex: idx,
        displayName,
        normalizedName: normalizeStudentName(displayName),
        tokenKey: buildNameTokenKey(displayName),
        fields: {
          nota_actividad: {
            controlType: 'input',
            currentValue: '',
          },
        },
      });
    });

    if (slots.length > 0) {
      return {
        mode: 'seneca-cuaderno',
        isMockPage,
        activeModalStudentId: null,
        availableFields: ['nota_actividad'],
        slots,
      };
    }
  }

  return {
    mode: 'unsupported',
    isMockPage,
    activeModalStudentId: null,
    availableFields: [],
    slots: [],
  };
}

export function ensureModalOpenForStudent(
  slotId: string,
  doc: Document = document,
  selectors: SenecaSelectors = DEFAULT_SENECA_SELECTORS,
): boolean {
  const modal = doc.querySelector(selectors.modalContainer);
  const modalSelect = modal?.querySelector<HTMLSelectElement>(selectors.modalStudentSelect) ?? null;

  if (isElementVisible(modal) && modalSelect) {
    if (modalSelect.value === slotId) return true;
    return setControlValueWithEvents(modalSelect, slotId);
  }

  // Modal is closed: click the row's open-modal trigger in Cuaderno table
  const escapedId = CSS.escape(slotId);
  const row =
    doc.querySelector<HTMLElement>(`tr[data-notas-seneca-slot-id="${escapedId}"]`) ??
    Array.from(doc.querySelectorAll<HTMLElement>(`tr[data-student-id="${escapedId}"]`)).find((el) =>
      isElementVisible(el),
    ) ??
    null;

  const trigger =
    row?.querySelector<HTMLElement>(selectors.cuadernoOpenModalButton) ??
    doc.querySelector<HTMLElement>(selectors.cuadernoOpenModalButton);

  if (!trigger) return false;
  trigger.click();

  const openedSelect = doc.querySelector<HTMLSelectElement>(selectors.modalStudentSelect);
  if (!openedSelect) return false;
  if (openedSelect.value !== slotId) {
    return setControlValueWithEvents(openedSelect, slotId);
  }
  return true;
}

function setModalWarningBanner(modal: Element, message: string | null, doc: Document): void {
  const existing = modal.querySelector('[data-notas-seneca-warning="true"]');
  if (existing) {
    existing.remove();
  }
  if (!message) return;

  const banner = doc.createElement('div');
  banner.dataset.notasSenecaWarning = 'true';
  banner.setAttribute('role', 'alert');
  banner.style.cssText =
    'background:#fef3c7;border:1.5px solid #d97706;color:#92400e;padding:8px 12px;border-radius:6px;font-size:13px;font-weight:600;line-height:1.35;margin-bottom:4px;';
  banner.textContent = message;

  const container = modal.querySelector('.modal-body') ?? modal;
  container.prepend(banner);
}

export function fillSingleModalStudent(
  instruction: FillInstruction,
  options: { autoSave: boolean; overwriteExisting?: boolean } = { autoSave: false },
  doc: Document = document,
  selectors: SenecaSelectors = DEFAULT_SENECA_SELECTORS,
): {
  filled: boolean;
  saved: boolean;
  fieldsUpdated: string[];
  skippedExisting?: boolean;
  overwroteExisting?: boolean;
  existingValue?: string;
} {
  if (!instruction.approved) {
    return { filled: false, saved: false, fieldsUpdated: [] };
  }

  const opened = ensureModalOpenForStudent(instruction.slotId, doc, selectors);
  if (!opened) {
    return { filled: false, saved: false, fieldsUpdated: [] };
  }

  const modal = doc.querySelector(selectors.modalContainer);
  if (!modal) {
    return { filled: false, saved: false, fieldsUpdated: [] };
  }

  const modalInputs = Array.from(modal.querySelectorAll<HTMLInputElement>(selectors.modalGradeInputs));
  const valueToApply =
    instruction.values['nota_actividad'] ?? Object.values(instruction.values)[0] ?? '';
  const allowOverwrite = options.overwriteExisting ?? true;

  const conflictingInput = modalInputs.find((inp) => gradeValuesDiffer(inp.value, valueToApply));
  if (conflictingInput && !allowOverwrite) {
    conflictingInput.style.backgroundColor = '#fef3c7';
    conflictingInput.style.outline = '2px solid #d97706';
    conflictingInput.dataset.notasSenecaStatus = 'overwrite-skipped';
    const existingVal = conflictingInput.value.trim();
    setModalWarningBanner(
      modal,
      `⚠ Aviso: este alumno ya tenía nota (${existingVal}) distinta de ${valueToApply}. Se ha omitido para no sobrescribir.`,
      doc,
    );
    return {
      filled: false,
      saved: false,
      fieldsUpdated: [],
      skippedExisting: true,
      existingValue: existingVal,
    };
  }

  const existingValue = conflictingInput?.value.trim();
  const overwroteExisting = Boolean(conflictingInput);

  if (overwroteExisting && existingValue) {
    setModalWarningBanner(
      modal,
      `⚠ Aviso: vas a sobrescribir una nota existente (${existingValue} → ${valueToApply}). Revisa antes de pulsar Guardar.`,
      doc,
    );
  } else {
    setModalWarningBanner(modal, null, doc);
  }

  const fieldsUpdated: string[] = [];
  for (const inp of modalInputs) {
    if (valueToApply !== '' && setControlValueWithEvents(inp, valueToApply)) {
      if (overwroteExisting && gradeValuesDiffer(existingValue ?? '', valueToApply)) {
        inp.style.backgroundColor = '#fef3c7';
        inp.style.outline = '2px solid #d97706';
        inp.dataset.notasSenecaStatus = 'overwrite';
      } else {
        inp.style.backgroundColor = '#dcfce7';
        inp.style.outline = '2px solid #16a34a';
        inp.dataset.notasSenecaStatus = 'filled';
      }
      fieldsUpdated.push(inp.id || 'notaCriterioModal');
    }
  }

  let saved = false;
  if (options.autoSave && fieldsUpdated.length > 0) {
    const saveBtn = findModalSaveButton(modal, selectors);
    if (saveBtn) {
      saveBtn.click();
      saved = true;
    }
  }

  return {
    filled: fieldsUpdated.length > 0,
    saved,
    fieldsUpdated,
    overwroteExisting,
    existingValue,
  };
}

/**
 * Applies ONLY approved grade fills to the active Seneca DOM view.
 * - autoSave=false (default / step-by-step): NEVER clicks Save / Validate / Sign.
 * - autoSave=true (explicitly confirmed batch mode): saves each approved student in modal mode
 *   or clicks table Save after filling approved rows.
 */
export async function applyFillInstructions(
  instructions: FillInstruction[],
  options: { autoSave?: boolean; delayMs?: number; overwriteExisting?: boolean } = {},
  doc: Document = document,
  selectors: SenecaSelectors = DEFAULT_SENECA_SELECTORS,
): Promise<FillReport> {
  const autoSave = Boolean(options.autoSave);
  const delayMs = options.delayMs ?? 120;
  const allowOverwrite = options.overwriteExisting ?? true;
  const scan = scanSenecaDom(doc, selectors);
  const details: FillReport['details'] = [];
  let filledCount = 0;
  let savedCount = 0;
  let skippedCount = 0;
  let skippedExistingCount = 0;
  let overwrittenCount = 0;

  if (scan.mode === 'seneca-modal' || scan.mode === 'seneca-cuaderno') {
    const approvedList = instructions.filter((inst) => inst.approved);

    if (!autoSave) {
      // Step-by-step mode: fill ONLY the first requested/active approved student and stop so teacher clicks Save
      const target =
        (scan.activeModalStudentId
          ? approvedList.find((inst) => inst.slotId === scan.activeModalStudentId)
          : undefined) ?? approvedList[0];

      if (!target) {
        return {
          mode: scan.mode,
          filledCount: 0,
          savedCount: 0,
          skippedCount: instructions.length,
          details,
        };
      }

      const res = fillSingleModalStudent(target, { autoSave: false }, doc, selectors);
      if (res.filled) {
        filledCount += 1;
        details.push({ slotId: target.slotId, action: 'filled', fieldsUpdated: res.fieldsUpdated });
      } else {
        skippedCount += 1;
        details.push({ slotId: target.slotId, action: 'skipped', fieldsUpdated: [] });
      }
      return { mode: scan.mode, filledCount, savedCount, skippedCount, details };
    }

    // Confirmed batch auto-save mode: iterate through every approved student in modal
    for (const inst of instructions) {
      const escapedId = CSS.escape(inst.slotId);
      const cuadernoRow =
        doc.querySelector<HTMLElement>(`#cuaderno-tbody tr[data-student-id="${escapedId}"]`) ??
        doc.querySelector<HTMLElement>(`table.tabla-SNC tr[data-notas-seneca-slot-id="${escapedId}"]`) ??
        null;

      if (!inst.approved) {
        skippedCount += 1;
        if (cuadernoRow) {
          applyRowHighlight(
            cuadernoRow,
            inst.status === 'amber' ? 'amber' : inst.status === 'red' ? 'red' : 'skipped',
          );
        }
        details.push({ slotId: inst.slotId, action: 'skipped', fieldsUpdated: [] });
        continue;
      }

      const res = fillSingleModalStudent(
        inst,
        { autoSave: true, overwriteExisting: allowOverwrite },
        doc,
        selectors,
      );
      if (res.filled) {
        filledCount += 1;
        if (res.saved) savedCount += 1;
        if (res.overwroteExisting) overwrittenCount += 1;
        if (cuadernoRow) {
          applyRowHighlight(cuadernoRow, res.overwroteExisting ? 'amber' : 'filled');
        }
        details.push({
          slotId: inst.slotId,
          action: res.saved ? 'filled-and-saved' : 'filled',
          fieldsUpdated: res.fieldsUpdated,
        });
      } else {
        skippedCount += 1;
        if (res.skippedExisting) skippedExistingCount += 1;
        if (cuadernoRow) {
          applyRowHighlight(cuadernoRow, res.skippedExisting ? 'amber' : 'skipped');
        }
        details.push({ slotId: inst.slotId, action: 'skipped', fieldsUpdated: [] });
      }

      if (delayMs > 0) {
        await sleep(delayMs);
      }
    }

    // Close modal at the end of batch so the teacher immediately sees the updated table
    const openModal = doc.querySelector(selectors.modalContainer);
    if (isElementVisible(openModal)) {
      const closeBtn = openModal.querySelector<HTMLButtonElement>(selectors.modalCloseButton);
      closeBtn?.click();
    }

    return {
      mode: scan.mode,
      filledCount,
      savedCount,
      skippedCount,
      skippedExistingCount,
      overwrittenCount,
      details,
    };
  }

  if (scan.mode === 'seneca-table') {
    for (const inst of instructions) {
      const escapedId = CSS.escape(inst.slotId);
      const row =
        doc.querySelector<HTMLElement>(`tr[data-notas-seneca-slot-id="${escapedId}"]`) ??
        Array.from(doc.querySelectorAll<HTMLElement>(`tr[data-student-id="${escapedId}"]`)).find((el) =>
          isElementVisible(el),
        ) ??
        null;

      if (!row) {
        skippedCount += 1;
        details.push({ slotId: inst.slotId, action: 'skipped', fieldsUpdated: [] });
        continue;
      }

      if (!inst.approved) {
        skippedCount += 1;
        const visualStatus =
          inst.status === 'amber' ? 'amber' : inst.status === 'red' ? 'red' : 'skipped';
        applyRowHighlight(row, visualStatus);
        details.push({
          slotId: inst.slotId,
          action:
            inst.status === 'amber'
              ? 'marked-amber'
              : inst.status === 'red'
                ? 'marked-red'
                : 'skipped',
          fieldsUpdated: [],
        });
        continue;
      }

      const controls = Array.from(
        row.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input:not([type="hidden"]), select'),
      );
      const updatedFields: string[] = [];
      let rowSkippedExisting = false;
      let rowOverwroteExisting = false;

      controls.forEach((ctrl, ctrlIdx) => {
        const fieldKey = ctrl.dataset.field || ctrl.name || ctrl.id || `field_${ctrlIdx}`;
        const val = inst.values[fieldKey];
        if (val !== undefined && val !== '') {
          const hasConflict = gradeValuesDiffer(ctrl.value, val);
          if (hasConflict && !allowOverwrite) {
            rowSkippedExisting = true;
            return;
          }
          if (setControlValueWithEvents(ctrl, val)) {
            if (hasConflict) rowOverwroteExisting = true;
            updatedFields.push(fieldKey);
          }
        }
      });

      if (updatedFields.length > 0) {
        filledCount += 1;
        if (rowOverwroteExisting) overwrittenCount += 1;
        applyRowHighlight(row, rowOverwroteExisting ? 'amber' : 'filled');
        details.push({ slotId: inst.slotId, action: 'filled', fieldsUpdated: updatedFields });
      } else {
        skippedCount += 1;
        if (rowSkippedExisting) {
          skippedExistingCount += 1;
          applyRowHighlight(row, 'amber');
        } else {
          applyRowHighlight(row, 'skipped');
        }
        details.push({ slotId: inst.slotId, action: 'skipped', fieldsUpdated: [] });
      }
    }

    if (autoSave && filledCount > 0) {
      const saveBtn = doc.querySelector<HTMLButtonElement>('#btn-guardar');
      if (saveBtn) {
        saveBtn.click();
        savedCount = filledCount;
      }
    }

    return {
      mode: 'seneca-table',
      filledCount,
      savedCount,
      skippedCount,
      skippedExistingCount,
      overwrittenCount,
      details,
    };
  }

  return {
    mode: 'unsupported',
    filledCount: 0,
    savedCount: 0,
    skippedCount: instructions.length,
    details,
  };
}

function sanitizeDiagnosticToken(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) return null;
  return cleaned.slice(0, 48);
}

function collectSafeClasses(el: Element): string[] {
  return Array.from(el.classList)
    .map((cls) => sanitizeDiagnosticToken(cls))
    .filter((cls): cls is string => Boolean(cls))
    .slice(0, 8);
}

/**
 * Produces a strictly anonymous DOM skeleton (tags, structural ids, classes, and counts only).
 * NEVER reads textContent, input/select values, option labels, student IDs, or URLs.
 */
export function buildAnonymousDomDiagnostic(
  doc: Document = document,
  selectors: SenecaSelectors = DEFAULT_SENECA_SELECTORS,
): AnonymousDomDiagnostic {
  const scan = scanSenecaDom(doc, selectors);
  const allTables = Array.from(doc.querySelectorAll('table'));
  const allModals = Array.from(
    doc.querySelectorAll(`${selectors.modalContainer}, [role="dialog"], .modal`),
  );
  const allSelects = Array.from(doc.querySelectorAll('select'));
  const allInputs = Array.from(doc.querySelectorAll('input:not([type="hidden"])'));
  const allIframes = Array.from(doc.querySelectorAll('iframe'));

  return {
    detectedMode: scan.mode,
    tableCount: allTables.length,
    modalCount: allModals.length,
    selectCount: allSelects.length,
    inputCount: allInputs.length,
    iframeCount: allIframes.length,
    tables: allTables.slice(0, 10).map((tbl) => ({
      tag: 'table',
      id: sanitizeDiagnosticToken(tbl.id),
      classes: collectSafeClasses(tbl),
      visible: isElementVisible(tbl),
      dataSenecaTable: sanitizeDiagnosticToken(tbl.getAttribute('data-seneca-table')),
      rowCount: tbl.querySelectorAll('tr').length,
      inputCount: tbl.querySelectorAll('input:not([type="hidden"])').length,
      selectCount: tbl.querySelectorAll('select').length,
    })),
    modals: allModals.slice(0, 5).map((modal) => ({
      tag: modal.tagName.toLowerCase(),
      id: sanitizeDiagnosticToken(modal.id),
      classes: collectSafeClasses(modal),
      visible: isElementVisible(modal),
      selectCount: modal.querySelectorAll('select').length,
      inputCount: modal.querySelectorAll('input:not([type="hidden"])').length,
      buttonCount: modal.querySelectorAll('button').length,
    })),
    selects: allSelects.slice(0, 10).map((sel) => ({
      tag: 'select',
      id: sanitizeDiagnosticToken(sel.id),
      classes: collectSafeClasses(sel),
      visible: isElementVisible(sel),
      optionCount: sel.options.length,
    })),
  };
}
