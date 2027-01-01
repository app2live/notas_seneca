import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, relative, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const scanDirs = [resolve(rootDir, 'src'), resolve(rootDir, 'public')];
const scanExtensions = new Set(['.ts', '.js', '.mjs', '.html', '.css', '.json']);

const ALLOWED_EXTERNAL_URLS = new Set<string>([
  'https://paypal.me/app2live',
  'https://ko-fi.com/app2live',
  'https://github.com/app2live/notas_seneca',
  'https://github.com/app2live/notas_seneca/blob/main/docs/FAQ.md',
  'https://github.com/app2live/notas_seneca/issues/new/choose',
  'https://chromewebstore.google.com/detail/mfcpahgjjmdecbabomcleolhkcfhmkpb/reviews',
  'https://seneca.juntadeandalucia.es/*',
]);

const FORBIDDEN_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'fetch()', regex: /\bfetch\s*\(/g },
  { name: 'XMLHttpRequest', regex: /\bXMLHttpRequest\b/g },
  { name: 'WebSocket', regex: /\bWebSocket\b/g },
  { name: 'EventSource', regex: /\bEventSource\b/g },
  { name: 'navigator.sendBeacon()', regex: /\bsendBeacon\s*\(/g },
  { name: 'chrome.webRequest', regex: /\bchrome\.webRequest\b/g },
  { name: 'chrome.cookies', regex: /\bchrome\.cookies\b/g },
  { name: 'chrome.history', regex: /\bchrome\.history\b/g },
  { name: 'dynamic import(http...)', regex: /\bimport\s*\(\s*['"`]https?:/g },
];

const URL_REGEX = /https?:\/\/[^\s"'`)<>]+/g;

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = resolve(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      results.push(...collectFiles(fullPath));
    } else if (scanExtensions.has(extname(entry))) {
      results.push(fullPath);
    }
  }
  return results;
}

const errors: string[] = [];
let filesChecked = 0;
let allowedUrlsFound = 0;

for (const dir of scanDirs) {
  for (const filePath of collectFiles(dir)) {
    filesChecked += 1;
    const relPath = relative(rootDir, filePath);
    const content = readFileSync(filePath, 'utf-8');
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      const lineNum = i + 1;

      for (const rule of FORBIDDEN_PATTERNS) {
        rule.regex.lastIndex = 0;
        if (rule.regex.test(line)) {
          errors.push(`${relPath}:${lineNum} — forbidden API pattern: ${rule.name}`);
        }
      }

      URL_REGEX.lastIndex = 0;
      const matches = line.match(URL_REGEX);
      if (matches) {
        for (const url of matches) {
          if (ALLOWED_EXTERNAL_URLS.has(url)) {
            allowedUrlsFound += 1;
          } else {
            errors.push(`${relPath}:${lineNum} — unallowlisted external URL: ${url}`);
          }
        }
      }
    }
  }
}

interface ManifestAuditTarget {
  permissions?: string[];
  host_permissions?: string[];
  optional_host_permissions?: string[];
  content_scripts?: unknown[];
  content_security_policy?: { extension_pages?: string };
}

function auditManifest(manifestPath: string, label: string): void {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as ManifestAuditTarget;

  const csp = manifest.content_security_policy?.extension_pages ?? '';
  if (!csp.includes("connect-src 'none'")) {
    errors.push(`${label} — missing \`connect-src 'none'\` in content_security_policy.extension_pages`);
  }

  if (manifest.host_permissions && manifest.host_permissions.length > 0) {
    errors.push(`${label} — unexpected host_permissions: ${manifest.host_permissions.join(', ')}`);
  }

  const allowedOptionalHostPermissions = new Set(['https://seneca.juntadeandalucia.es/*']);
  for (const origin of manifest.optional_host_permissions ?? []) {
    if (!allowedOptionalHostPermissions.has(origin)) {
      errors.push(`${label} — unexpected optional_host_permissions: ${origin}`);
    }
  }

  const allowedPermissions = new Set(['sidePanel', 'activeTab', 'scripting']);
  for (const perm of manifest.permissions ?? []) {
    if (!allowedPermissions.has(perm)) {
      errors.push(`${label} — unexpected permission: ${perm}`);
    }
  }
}

const publicManifestPath = resolve(rootDir, 'public', 'manifest.json');
auditManifest(publicManifestPath, 'public/manifest.json');

const distManifestPath = resolve(rootDir, 'dist', 'manifest.json');
let distManifestAudited = false;
if (existsSync(distManifestPath)) {
  auditManifest(distManifestPath, 'dist/manifest.json');
  distManifestAudited = true;
}

if (errors.length > 0) {
  console.error('Network isolation check FAILED:\n');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

const manifestSummary = distManifestAudited
  ? 'public/manifest.json + dist/manifest.json'
  : 'public/manifest.json';

console.log(
  `Network isolation check PASSED (${filesChecked} files scanned, 0 forbidden APIs, 0 unallowlisted URLs, ${allowedUrlsFound} allowlisted user-click link occurrences, CSP connect-src 'none' verified in ${manifestSummary}).`,
);
