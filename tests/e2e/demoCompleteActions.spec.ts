import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const rootDir = resolve(import.meta.dirname, '..', '..');
const distDir = resolve(rootDir, 'dist');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

test('Demo completion reveals share/feedback/coffee actions and copies share link', async ({ page }) => {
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

  try {
    await page.addInitScript(() => {
      const copied: string[] = [];
      (window as unknown as { __copiedTexts: string[] }).__copiedTexts = copied;

      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            copied.push(text);
          },
        },
      });

      const mockScan = {
        mode: 'seneca-cuaderno',
        isMockPage: true,
        availableFields: ['nota_actividad'],
        slots: [
          { slotId: 'stu-1', displayName: 'Ana García López', fieldMap: { nota_actividad: 'i1' } },
          { slotId: 'stu-2', displayName: 'Luis Pérez Ruiz', fieldMap: { nota_actividad: 'i2' } },
          { slotId: 'stu-3', displayName: 'Marta Morales Gil', fieldMap: { nota_actividad: 'i3' } },
        ],
      };

      const mockChrome = {
        runtime: {
          getURL: (path: string) => `${location.origin}/${path.replace(/^\/+/, '')}`,
        },
        tabs: {
          query: async () => [{ id: 1, url: `${location.origin}/demo/mock_seneca.html` }],
          create: async () => ({ id: 1 }),
          update: async () => ({ id: 1 }),
          onUpdated: {
            addListener: () => undefined,
            removeListener: () => undefined,
          },
          sendMessage: async (_tabId: number, message: { type: string }) => {
            if (message.type === 'PING') return { ok: true };
            if (message.type === 'SCAN_DOM') return { ok: true, data: mockScan };
            if (message.type === 'APPLY_GRADES') {
              return {
                ok: true,
                data: { mode: 'seneca-cuaderno', filledCount: 2, savedCount: 2, skippedCount: 1 },
              };
            }
            return { ok: false, error: 'Unsupported mock message' };
          },
        },
        scripting: {
          executeScript: async () => [],
        },
      };

      Object.defineProperty(window, 'chrome', {
        configurable: true,
        value: mockChrome,
      });
    });

    await page.goto(`${localOrigin}/sidepanel/index.html`, { waitUntil: 'networkidle' });

    // Demo starts on step 1; completion actions must stay hidden during steps 1–4.
    await expect(page.locator('#demo-tour-step')).toHaveText('Demo · Paso 1/4');
    await expect(page.locator('#demo-complete-actions')).toBeHidden();

    // Advance through steps 2, 3, and 4.
    await page.click('#btn-demo-next');
    await expect(page.locator('#demo-tour-step')).toHaveText('Demo · Paso 2/4');
    await expect(page.locator('#demo-complete-actions')).toBeHidden();

    await page.click('#btn-demo-next');
    await expect(page.locator('#demo-tour-step')).toHaveText('Demo · Paso 3/4');
    await expect(page.locator('#demo-complete-actions')).toBeHidden();

    await page.click('#btn-demo-next');
    await expect(page.locator('#demo-tour-step')).toHaveText('Demo · Paso 4/4');
    await expect(page.locator('#demo-complete-actions')).toBeHidden();

    // Run demo fill on the mock tab.
    await page.click('#btn-demo-run');
    await expect(page.locator('#demo-tour-step')).toHaveText('Demo completada · Modo Probar');
    await expect(page.locator('#demo-complete-actions')).toBeVisible();

    // Click "Copiar enlace para compartir".
    await page.click('#btn-demo-share');
    await expect(page.locator('#demo-share-status')).toBeVisible();
    await expect(page.locator('#demo-share-status')).toContainText('Enlace copiado');

    const copiedTexts = await page.evaluate(
      () => (window as unknown as { __copiedTexts: string[] }).__copiedTexts,
    );
    expect(copiedTexts).toHaveLength(1);
    expect(copiedTexts[0]).toContain('https://github.com/app2live/notas_seneca');

    // Click "Comentar / valorar" -> opens existing #feedback-prompt.
    await expect(page.locator('#feedback-prompt')).toBeHidden();
    await page.click('#btn-demo-feedback');
    await expect(page.locator('#feedback-prompt')).toBeVisible();

    // Click "Invitar a un café" -> opens existing #donation-prompt.
    await expect(page.locator('#donation-prompt')).toBeHidden();
    await page.click('#btn-demo-coffee');
    await expect(page.locator('#donation-prompt')).toBeVisible();

    // Closing the demo hides #demo-complete-actions again.
    await page.click('#btn-demo-close');
    await expect(page.locator('#demo-tour-card')).toBeHidden();
    await expect(page.locator('#demo-complete-actions')).toBeHidden();
  } finally {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  }
});

test('Confirming Séneca real mode triggers automatic scan and shows error box when no students are found', async ({
  page,
}) => {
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

  try {
    await page.addInitScript(() => {
      let scanCount = 0;
      const requestedOrigins: string[][] = [];
      (window as unknown as { __getScanCount: () => number }).__getScanCount = () => scanCount;
      (window as unknown as { __requestedOrigins: string[][] }).__requestedOrigins = requestedOrigins;

      const mockChrome = {
        runtime: {
          getURL: (path: string) => `${location.origin}/${path.replace(/^\/+/, '')}`,
        },
        permissions: {
          request: async (opts: { origins?: string[] }) => {
            requestedOrigins.push(opts.origins ?? []);
            return true;
          },
        },
        tabs: {
          query: async () => [{ id: 1, url: 'https://seneca.juntadeandalucia.es/' }],
          create: async () => ({ id: 1 }),
          update: async () => ({ id: 1 }),
          onUpdated: {
            addListener: () => undefined,
            removeListener: () => undefined,
          },
          sendMessage: async (_tabId: number, message: { type: string }) => {
            if (message.type === 'PING') return { ok: true };
            if (message.type === 'SCAN_DOM') {
              scanCount += 1;
              return {
                ok: true,
                data: { mode: 'unsupported', isMockPage: false, availableFields: [], slots: [] },
              };
            }
            return { ok: false, error: 'Unsupported mock message' };
          },
        },
        scripting: {
          executeScript: async () => [],
        },
      };

      Object.defineProperty(window, 'chrome', {
        configurable: true,
        value: mockChrome,
      });
    });

    await page.goto(`${localOrigin}/sidepanel/index.html`, { waitUntil: 'networkidle' });
    await page.click('#btn-mode-real');

    await expect(page.locator('#real-mode-disclaimer')).toBeVisible();
    await expect(page.locator('#disclaimer-title')).toHaveText('Antes de continuar en Séneca');
    await expect(page.locator('#real-mode-disclaimer ol li')).toHaveCount(2);

    const beforeScans = await page.evaluate(
      () => (window as unknown as { __getScanCount: () => number }).__getScanCount(),
    );

    await page.click('#btn-confirm-real');

    await expect(page.locator('#real-mode-disclaimer')).toBeHidden();
    await expect(page.locator('#scan-status')).toHaveText('No se detectaron alumnos en esta pestaña.');
    await expect(page.locator('#dom-diagnostic-box')).toBeVisible();

    const afterScans = await page.evaluate(
      () => (window as unknown as { __getScanCount: () => number }).__getScanCount(),
    );
    expect(afterScans).toBeGreaterThan(beforeScans);

    const requestedOrigins = await page.evaluate(
      () => (window as unknown as { __requestedOrigins: string[][] }).__requestedOrigins,
    );
    expect(requestedOrigins).toEqual([['https://seneca.juntadeandalucia.es/*']]);
  } finally {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  }
});
