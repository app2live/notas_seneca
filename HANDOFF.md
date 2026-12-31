# HANDOFF — Notas para Séneca (Local, no oficial)

_Last updated: 2026-12-31_

## Current Status
- **GitHub repository:** `https://github.com/app2live/notas_seneca` (`PUBLIC`, branch `main`, HEAD `fa8d40f`).
- **Git author identity:** `app2live <25272430+app2live@users.noreply.github.com>` (configured globally; all 5 commits rewritten and force-pushed cleanly).
- **CI / Security workflow:** `.github/workflows/security-check.yml` active and green (`typecheck`, `check:network`, Vitest unit tests, `pnpm package`, Playwright E2E including `tests/e2e/networkIsolation.spec.ts`).
- **VirusTotal integration:** Secret `VIRUSTOTAL_API_KEY` configured in GitHub Actions; `workflow_dispatch` run `52995686280` succeeded.
  - Current `v0.1.0` `.zip` report (SHA-256 `8da2c1058e2d17cb61f479ce0133ab06d6bcda0ddf25b97d230c1eb626c44b69`): `https://www.virustotal.com/gui/file/8da2c1058e2d17cb61f479ce0133ab06d6bcda0ddf25b97d230c1eb626c44b69`.
  - Note: a subsequent local rebuild of `release/notas-seneca-v0.1.0.zip` (135 KB) was generated after adding the `Verificar seguridad` footer link in `src/sidepanel/index.html` and uploaded to Chrome Web Store. Run a new `workflow_dispatch` or tag `v0.1.0` when you want VirusTotal to scan the final published `.zip` hash.
- **Chrome Web Store:** **Submitted for review** on 2026-12-31 (typical review: 1–3 business days).
  - Extension ID: `mfcpahgjjmdecbabomcleolhkcfhmkpb`
  - Developer Console: `https://chrome.google.com/webstore/devconsole/1b4a3424-952d-4ec4-9a7d-c87c6703eaad/mfcpahgjjmdecbabomcleolhkcfhmkpb/edit`
  - Uploaded package: `release/notas-seneca-v0.1.0.zip` (135 KB)
  - Store assets (gitignored, under `release/store-assets/`): `screenshot-1-panel.jpg` (1280×800), `screenshot-2-cuaderno.jpg` (1280×800), `promo-tile-440x280.jpg` (440×280), and `public/icons/icon-128.png` (128×128).
  - Category / Language: `Éducation` / `espagnol`.
  - Store URLs: Homepage `https://github.com/app2live/notas_seneca`, Support `https://github.com/app2live/notas_seneca/issues`, Privacy `https://github.com/app2live/notas_seneca/blob/main/PRIVACY.md`.

## Pending Tasks (After CWS Approval)
1. Add Chrome Web Store listing link to `README.md` (and GitHub repository homepage URL).
2. Add **CRX Viewer** (`https://robwu.nl/crxviewer/`) and **CRXcavator** (`https://crxcavator.io/`) links for ID `mfcpahgjjmdecbabomcleolhkcfhmkpb` to `docs/FAQ.md`.
3. Optionally refine the long Store Listing description in CWS (`Fiche Store`) with natural teacher search phrases (*subir/volcar notas a Séneca*, *pasar calificaciones de Excel o CSV a Séneca*, *cuaderno de clase y evaluación en Andalucía*) without keyword stuffing or implying official Junta de Andalucía affiliation.
4. Once `v0.1.0` is approved, consider cutting `v0.2.0` to publish the P1 UX features (anonymous DOM diagnostic helper + optional local CSV backup before batch auto-save) to Chrome Web Store.

## Completed Next-Steps Plan (2026-12-31)
- **P0 — Quick Wins & Trust Hygiene:**
  - Added MIT `LICENSE`, `.github/ISSUE_TEMPLATE/` (`bug_report.yml`, `seneca_dom_change.yml`, `config.yml`) with mandatory PII/RGPD warnings, and `CHANGELOG.md`.
  - Updated GitHub repository topics (`seneca`, `andalucia`, `excel`, `chrome-extension`, `notas`) and concise description.
  - Triggered VirusTotal `workflow_dispatch` scan on the updated `main` branch.
- **P1 — Product Quality, UX & Security Hardening:**
  - Added anonymous DOM diagnostic helper (`buildAnonymousDomDiagnostic`, zero PII) + copy button in Side Panel when scan finds 0 students.
  - Added optional local CSV backup (`buildBackupCsv`, `buildBackupFilename`) inside the batch auto-save confirmation dialog.
  - Extended `scripts/checkNetworkIsolation.ts` to audit `dist/manifest.json` and extended `tests/e2e/networkIsolation.spec.ts` to verify 0 outbound requests when loading `dist/sidepanel/index.html`.
  - Consolidated `public/demo/mock_seneca.html` (+ `mock_seneca.js`) as single source of truth for E2E tests and screenshot generation (`fixtures/mock_seneca.html` is now legacy/unused).
  - Promoted `.tmp/generate_screenshots.ts` and `.tmp/generate_promo_tile.ts` to `scripts/generateScreenshots.ts` and `scripts/generatePromoTile.ts` (`pnpm run assets:screenshots`, `pnpm run assets:promo`).
- **P2 — Maintenance & Long-Term Polish:**
  - Documented `xlsx@0.18.5` CVE/bundle evaluation and migration options in `docs/ARCHITECTURE.md`.
  - Modernized `.github/workflows/security-check.yml` actions (`checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`, `pnpm/action-setup@v6`).
  - Added `.github/dependabot.yml` for `github-actions` and `npm`.
