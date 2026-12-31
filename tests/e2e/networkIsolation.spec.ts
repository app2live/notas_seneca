import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { build as viteBuild } from 'vite';
import type { DomScanResult, FillInstruction } from '../../src/adapters/senecaDomAdapter';
import { buildDryRunPlan } from '../../src/core/matcher';
import { parseSpreadsheetBuffer } from '../../src/core/parser';
import type { ColumnMapping } from '../../src/core/types';
import { validateSheetRows } from '../../src/core/validator';

const rootDir = resolve(import.meta.dirname, '..', '..');
const mockHtmlUrl = pathToFileURL(resolve(rootDir, 'public', 'demo', 'mock_seneca.html')).href;
const xlsxPath = resolve(rootDir, 'fixtures', 'alumnos_ficticios.xlsx');
const distDir = resolve(rootDir, 'dist');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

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
    throw new Error('Failed to bundle senecaDomAdapter for network isolation test');
  }
});

test('Zero outbound network requests during scan, dry-run, and fill flows', async ({ page }) => {
  const outboundRequests: string[] = [];

  page.on('request', (request) => {
    const url = request.url();
    if (
      url.startsWith('http://') ||
      url.startsWith('https://') ||
      url.startsWith('ws://') ||
      url.startsWith('wss://')
    ) {
      outboundRequests.push(`${request.method()} ${url}`);
    }
  });

  await page.goto(mockHtmlUrl);
  await page.click('#tab-evaluacion');
  await page.addScriptTag({ content: adapterBundleCode });

  const scan = await page.evaluate<DomScanResult>(() => {
    const adapter = (window as unknown as { __notasSenecaAdapter: { scanSenecaDom: () => DomScanResult } })
      .__notasSenecaAdapter;
    return adapter.scanSenecaDom();
  });

  const sheet = parseSpreadsheetBuffer(readFileSync(xlsxPath), 'alumnos_ficticios.xlsx');
  const mapping: ColumnMapping = {
    studentColumn: 'Alumno',
    gradeColumns: [
      {
        sourceColumn: 'Nota 1Ev',
        targetField: 'eval1',
        scale: { mode: 'numeric', min: 0, max: 10, maxDecimals: 2, decimalSeparator: ',' },
      },
    ],
  };

  const validated = validateSheetRows(sheet, mapping);
  const plan = buildDryRunPlan(validated, scan.slots, mapping);

  const instructions: FillInstruction[] = plan.entries
    .filter((entry) => entry.targetSlot !== null)
    .map((entry) => ({
      slotId: entry.targetSlot!.slotId,
      status: entry.status,
      approved: entry.approved,
      values: entry.proposedValues,
    }));

  await page.evaluate(async (insts) => {
    const adapter = (
      window as unknown as {
        __notasSenecaAdapter: {
          applyFillInstructions: (i: FillInstruction[], opts?: { autoSave?: boolean }) => Promise<unknown>;
        };
      }
    ).__notasSenecaAdapter;
    return adapter.applyFillInstructions(insts, { autoSave: false });
  }, instructions);

  expect(outboundRequests).toEqual([]);
});

test('Zero outbound network requests when loading built dist/sidepanel/index.html', async ({ page }) => {
  const sidepanelIndex = resolve(distDir, 'sidepanel', 'index.html');
  expect(existsSync(sidepanelIndex), 'dist/sidepanel/index.html must exist (run pnpm build first)').toBe(true);

  const server = createServer((req, res) => {
    const reqPath = (req.url ?? '/').split('?')[0] ?? '/';
    const safeRel = reqPath.replace(/^\/+/, '');
    const filePath = resolve(distDir, safeRel);
    if (!filePath.startsWith(distDir) || !existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const contentType = MIME_TYPES[extname(filePath)] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', () => resolveListen()));
  const { port } = server.address() as AddressInfo;
  const localOrigin = `http://127.0.0.1:${port}`;
  const externalRequests: string[] = [];

  try {
    page.on('request', (request) => {
      const url = request.url();
      if (!url.startsWith(localOrigin) && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(`${request.method()} ${url}`);
      }
    });

    await page.goto(`${localOrigin}/sidepanel/index.html`, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveText('Notas Séneca');
    await expect(page.locator('#file-status')).toContainText('Lista de ejemplo cargada');
    expect(externalRequests).toEqual([]);
  } finally {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  }
});
