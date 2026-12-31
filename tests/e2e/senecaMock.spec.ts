import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { build as viteBuild } from 'vite';
import type {
  AnonymousDomDiagnostic,
  DomScanResult,
  FillInstruction,
  FillReport,
} from '../../src/adapters/senecaDomAdapter';
import { buildDryRunPlan } from '../../src/core/matcher';
import { parseSpreadsheetBuffer } from '../../src/core/parser';
import type { ColumnMapping } from '../../src/core/types';
import { validateSheetRows } from '../../src/core/validator';

const rootDir = resolve(import.meta.dirname, '..', '..');
const mockHtmlUrl = pathToFileURL(resolve(rootDir, 'public', 'demo', 'mock_seneca.html')).href;
const xlsxPath = resolve(rootDir, 'fixtures', 'alumnos_ficticios.xlsx');

let adapterBundleCode = '';

test.beforeAll(async () => {
  const result = await viteBuild({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: {
        entry: resolve(rootDir, 'src', 'adapters', 'senecaDomAdapter.ts'),
        name: '__notasSenecaAdapter',
        formats: ['iife'],
        fileName: () => 'adapter.js',
      },
    },
  });
  const output = Array.isArray(result) ? result[0] : result;
  const chunk = output && 'output' in output ? output.output[0] : null;
  adapterBundleCode = chunk && 'code' in chunk ? chunk.code : '';
  if (!adapterBundleCode) {
    throw new Error('Failed to bundle senecaDomAdapter for E2E test');
  }
});

test('Evaluacion table view: runs dry-run from XLSX, fills only approved green rows with real events, never clicks Save', async ({
  page,
}) => {
  await page.goto(mockHtmlUrl);
  await page.click('#tab-evaluacion');
  await page.addScriptTag({ content: adapterBundleCode });

  const scan = await page.evaluate<DomScanResult>(() => {
    const adapter = (window as unknown as { __notasSenecaAdapter: { scanSenecaDom: () => DomScanResult } })
      .__notasSenecaAdapter;
    return adapter.scanSenecaDom();
  });

  expect(scan.mode).toBe('seneca-table');
  expect(scan.isMockPage).toBe(true);
  expect(scan.slots).toHaveLength(9);
  expect(scan.availableFields).toEqual(['eval1', 'codigo']);

  const sheet = parseSpreadsheetBuffer(readFileSync(xlsxPath), 'alumnos_ficticios.xlsx');
  const mapping: ColumnMapping = {
    studentColumn: 'Alumno',
    gradeColumns: [
      {
        sourceColumn: 'Nota 1Ev',
        targetField: 'eval1',
        scale: { mode: 'numeric', min: 0, max: 10, maxDecimals: 2, decimalSeparator: ',' },
      },
      {
        sourceColumn: 'Codigo',
        targetField: 'codigo',
        scale: { mode: 'code', allowedCodes: ['IN', 'SU', 'BI', 'NT', 'SB'] },
      },
    ],
  };

  const validated = validateSheetRows(sheet, mapping);
  const plan = buildDryRunPlan(validated, scan.slots, mapping);

  expect(plan.summary).toEqual({ green: 4, amber: 1, red: 5, total: 10 });

  const instructions: FillInstruction[] = plan.entries
    .filter((entry) => entry.targetSlot !== null)
    .map((entry) => ({
      slotId: entry.targetSlot!.slotId,
      status: entry.status,
      approved: entry.approved,
      values: entry.proposedValues,
    }));

  const report = await page.evaluate<FillReport, FillInstruction[]>(async (insts) => {
    const adapter = (
      window as unknown as {
        __notasSenecaAdapter: {
          applyFillInstructions: (i: FillInstruction[], opts?: { autoSave?: boolean }) => Promise<FillReport>;
        };
      }
    ).__notasSenecaAdapter;
    return adapter.applyFillInstructions(insts, { autoSave: false });
  }, instructions);

  expect(report.mode).toBe('seneca-table');
  expect(report.filledCount).toBe(4);
  expect(report.savedCount).toBe(0);

  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-2"] input[data-field="eval1"]')).toHaveValue('7,5');
  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-2"] select[data-field="codigo"]')).toHaveValue('NT');
  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-3"] input[data-field="eval1"]')).toHaveValue('9,5');
  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-4"] input[data-field="eval1"]')).toHaveValue('6');
  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-4"] select[data-field="codigo"]')).toHaveValue('BI');
  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-9"] input[data-field="eval1"]')).toHaveValue('4,5');

  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-6"] input[data-field="eval1"]')).toHaveValue('');
  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-7"] input[data-field="eval1"]')).toHaveValue('');

  const eventTypes = await page.evaluate(() => {
    const events = (window as unknown as { __senecaMockEvents: Array<{ type: string }> }).__senecaMockEvents;
    return [...new Set(events.map((e) => e.type))].sort();
  });
  expect(eventTypes).toEqual(['blur', 'change', 'input']);

  await expect(page.locator('#evaluacion-tbody tr[data-student-id="stu-2"]')).toHaveAttribute(
    'data-notas-seneca-status',
    'filled',
  );
  await expect(page.locator('#btn-guardar')).toHaveAttribute('data-save-count', '0');
});

test('Cuaderno step-by-step mode: scans even with modal closed, opens modal, fills grade without clicking Save', async ({
  page,
}) => {
  await page.goto(mockHtmlUrl);
  await page.addScriptTag({ content: adapterBundleCode });

  // Modal is CLOSED initially — scan must still detect Cuaderno table
  const scan = await page.evaluate<DomScanResult>(() => {
    const adapter = (window as unknown as { __notasSenecaAdapter: { scanSenecaDom: () => DomScanResult } })
      .__notasSenecaAdapter;
    return adapter.scanSenecaDom();
  });

  expect(scan.mode).toBe('seneca-cuaderno');
  expect(scan.slots).toHaveLength(9);

  // Step-by-step fill opens modal automatically and fills stu-2 without saving
  const report = await page.evaluate<FillReport>(async () => {
    const adapter = (
      window as unknown as {
        __notasSenecaAdapter: {
          applyFillInstructions: (i: FillInstruction[], opts?: { autoSave?: boolean }) => Promise<FillReport>;
        };
      }
    ).__notasSenecaAdapter;
    return adapter.applyFillInstructions(
      [
        {
          slotId: 'stu-2',
          status: 'green',
          approved: true,
          values: { nota_actividad: '7,5' },
        },
      ],
      { autoSave: false },
    );
  });

  expect(report.filledCount).toBe(1);
  expect(report.savedCount).toBe(0);
  await expect(page.locator('#seneca-modal-backdrop')).toBeVisible();
  await expect(page.locator('#selecbuscadoralumnado')).toHaveValue('stu-2');
  await expect(page.locator('#X_CRIEVACOMBAS_9001')).toHaveValue('7.5');
  await expect(page.locator('#C_NIVLOMLOE_MODAL_9001')).toHaveValue('NT');
  await expect(page.locator('#btn-modal-guardar')).toHaveAttribute('data-save-count', '0');
});

test('Cuaderno confirmed batch auto-save mode: fills and saves all approved students and skips unapproved ones', async ({
  page,
}) => {
  await page.goto(mockHtmlUrl);
  await page.addScriptTag({ content: adapterBundleCode });

  const report = await page.evaluate<FillReport>(async () => {
    const adapter = (
      window as unknown as {
        __notasSenecaAdapter: {
          applyFillInstructions: (
            i: FillInstruction[],
            opts?: { autoSave?: boolean; delayMs?: number },
          ) => Promise<FillReport>;
        };
      }
    ).__notasSenecaAdapter;
    return adapter.applyFillInstructions(
      [
        { slotId: 'stu-2', status: 'green', approved: true, values: { nota_actividad: '7,5' } },
        { slotId: 'stu-3', status: 'green', approved: true, values: { nota_actividad: '9,5' } },
        { slotId: 'stu-4', status: 'amber', approved: false, values: { nota_actividad: '6' } },
        { slotId: 'stu-9', status: 'green', approved: true, values: { nota_actividad: '4,5' } },
      ],
      { autoSave: true, delayMs: 0 },
    );
  });

  expect(report.filledCount).toBe(3);
  expect(report.savedCount).toBe(3);
  expect(report.skippedCount).toBe(1);

  await expect(page.locator('#seneca-modal-backdrop')).toBeHidden();
  await expect(page.locator('#btn-modal-guardar')).toHaveAttribute('data-save-count', '3');
  await expect(page.locator('#cuaderno-tbody tr[data-student-id="stu-2"]')).toHaveAttribute(
    'data-notas-seneca-status',
    'filled',
  );
  await expect(page.locator('#cuaderno-tbody tr[data-student-id="stu-4"]')).toHaveAttribute(
    'data-notas-seneca-status',
    'amber',
  );
  await expect(page.locator('[data-saved-for="stu-2"]')).toContainText('7.5');
  await expect(page.locator('[data-saved-for="stu-3"]')).toContainText('9.5');
  await expect(page.locator('[data-saved-for="stu-4"]')).toHaveText('');
  await expect(page.locator('[data-saved-for="stu-9"]')).toContainText('4.5');
});

test('Anonymous DOM diagnostic returns structure counts and contains zero student PII or grades', async ({
  page,
}) => {
  await page.goto(mockHtmlUrl);
  await page.click('#tab-evaluacion');
  await page.addScriptTag({ content: adapterBundleCode });

  const diagnostic = await page.evaluate<AnonymousDomDiagnostic>(() => {
    const adapter = (
      window as unknown as {
        __notasSenecaAdapter: { buildAnonymousDomDiagnostic: () => AnonymousDomDiagnostic };
      }
    ).__notasSenecaAdapter;
    return adapter.buildAnonymousDomDiagnostic();
  });

  expect(diagnostic.detectedMode).toBe('seneca-table');
  expect(diagnostic.tableCount).toBeGreaterThanOrEqual(2);
  expect(diagnostic.selectCount).toBeGreaterThanOrEqual(1);

  const serialized = JSON.stringify(diagnostic);
  expect(serialized).not.toContain('García');
  expect(serialized).not.toContain('Morales');
  expect(serialized).not.toContain('Pérez');
  expect(serialized).not.toContain('Ruiz');
  expect(serialized).not.toContain('stu-2');
});
