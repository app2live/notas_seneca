import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const rootDir = resolve(import.meta.dirname, '..');
const outDir = resolve(rootDir, 'release', 'store-assets');
mkdirSync(outDir, { recursive: true });

const mockHtmlUrl = pathToFileURL(resolve(rootDir, 'public', 'demo', 'mock_seneca.html')).href;
const sidepanelHtmlUrl = pathToFileURL(resolve(rootDir, 'src', 'sidepanel', 'index.html')).href;
const sidepanelCssPath = resolve(rootDir, 'src', 'sidepanel', 'styles.css');

async function captureComposite(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  leftSetup: (page: import('@playwright/test').Page) => Promise<void>,
  outputName: string,
) {
  const leftCtx = await browser.newContext({ viewport: { width: 860, height: 800 } });
  const leftPage = await leftCtx.newPage();
  await leftPage.goto(mockHtmlUrl, { waitUntil: 'load' });
  await leftSetup(leftPage);
  await leftPage.waitForTimeout(200);
  const leftPng = await leftPage.screenshot({ type: 'png' });
  await leftCtx.close();

  const rightCtx = await browser.newContext({ viewport: { width: 420, height: 800 } });
  const rightPage = await rightCtx.newPage();
  await rightPage.goto(sidepanelHtmlUrl, { waitUntil: 'load' });
  await rightPage.addStyleTag({ path: sidepanelCssPath });
  await rightPage.waitForTimeout(200);
  const rightPng = await rightPage.screenshot({ type: 'png' });
  await rightCtx.close();

  const compCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const compPage = await compCtx.newPage();
  const leftData = `data:image/png;base64,${leftPng.toString('base64')}`;
  const rightData = `data:image/png;base64,${rightPng.toString('base64')}`;

  await compPage.setContent(`<!DOCTYPE html>
<html>
<head><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 1280px; height: 800px; display: flex; overflow: hidden; background: #fff; }
  .left { width: 860px; height: 800px; border-right: 2px solid #cbd5e1; }
  .right { width: 420px; height: 800px; }
  img { width: 100%; height: 100%; object-fit: cover; object-position: top left; display: block; }
</style></head>
<body>
  <div class="left"><img src="${leftData}" /></div>
  <div class="right"><img src="${rightData}" /></div>
</body>
</html>`);
  await compPage.waitForTimeout(100);
  await compPage.screenshot({
    path: resolve(outDir, outputName),
    type: 'jpeg',
    quality: 92,
  });
  await compCtx.close();
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await captureComposite(
      browser,
      async (page) => {
        await page.click('#tab-evaluacion');
      },
      'screenshot-1-panel.jpg',
    );

    await captureComposite(
      browser,
      async () => {},
      'screenshot-2-cuaderno.jpg',
    );
  } finally {
    await browser.close();
  }
  console.log(`Screenshots generated in ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
