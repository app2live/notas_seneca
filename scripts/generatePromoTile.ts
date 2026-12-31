import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const rootDir = resolve(import.meta.dirname, '..');
const outDir = resolve(rootDir, 'release', 'store-assets');
mkdirSync(outDir, { recursive: true });

const iconBase64 = readFileSync(resolve(rootDir, 'public', 'icons', 'icon-128.png')).toString('base64');
const iconDataUrl = `data:image/png;base64,${iconBase64}`;

const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 440px;
      height: 280px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #0b5c4d 0%, #0f766e 55%, #115e59 100%);
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      text-align: center;
      padding: 20px;
      overflow: hidden;
      position: relative;
    }
    .ring {
      position: absolute;
      width: 300px;
      height: 300px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.12);
      top: -90px;
      right: -90px;
    }
    .ring2 {
      position: absolute;
      width: 220px;
      height: 220px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.05);
      bottom: -80px;
      left: -60px;
    }
    .icon-wrap {
      width: 76px;
      height: 76px;
      border-radius: 18px;
      background: rgba(255, 255, 255, 0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 14px;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
      z-index: 1;
    }
    .icon-wrap img {
      width: 58px;
      height: 58px;
      border-radius: 12px;
      display: block;
    }
    h1 {
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.3px;
      margin-bottom: 6px;
      z-index: 1;
    }
    p {
      font-size: 13.5px;
      font-weight: 400;
      color: rgba(255, 255, 255, 0.9);
      line-height: 1.35;
      margin-bottom: 14px;
      z-index: 1;
    }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.28);
      color: #ecfdf5;
      z-index: 1;
    }
  </style>
</head>
<body>
  <div class="ring"></div>
  <div class="ring2"></div>
  <div class="icon-wrap"><img src="${iconDataUrl}" alt="Icon" /></div>
  <h1>Notas para Séneca</h1>
  <p>Excel / CSV → Séneca con vista previa</p>
  <span class="badge">100 % Local · Sin red · No oficial</span>
</body>
</html>`;

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 440, height: 280 } });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForTimeout(100);
    await page.screenshot({
      path: resolve(outDir, 'promo-tile-440x280.jpg'),
      type: 'jpeg',
      quality: 94,
    });
    await context.close();
  } finally {
    await browser.close();
  }
  console.log('Generated promo-tile-440x280.jpg');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
