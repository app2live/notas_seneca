import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const distDir = resolve(rootDir, 'dist');
const releaseDir = resolve(rootDir, 'release');

if (!existsSync(distDir)) {
  throw new Error('dist/ directory not found. Run "pnpm build" first.');
}

const manifest = JSON.parse(readFileSync(resolve(distDir, 'manifest.json'), 'utf-8')) as {
  version: string;
};

mkdirSync(releaseDir, { recursive: true });
const zipName = `notas-seneca-v${manifest.version}.zip`;
const zipPath = resolve(releaseDir, zipName);

if (existsSync(zipPath)) {
  rmSync(zipPath);
}

execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: distDir });
console.log(`Created Chrome Web Store package: ${zipPath}`);
