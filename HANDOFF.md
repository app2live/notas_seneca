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
1. Add Chrome Web Store listing link to `README.md`.
2. Add **CRX Viewer** (`https://robwu.nl/crxviewer/`) and **CRXcavator** (`https://crxcavator.io/`) links for ID `mfcpahgjjmdecbabomcleolhkcfhmkpb` to `docs/FAQ.md`.
3. Add GitHub repository topics (`seneca`, `andalucia`, `excel`, `chrome-extension`, `notas`) and a concise repo description.
4. Optionally refine the long Store Listing description in CWS (`Fiche Store`) with natural teacher search phrases (*subir/volcar notas a Séneca*, *pasar calificaciones de Excel o CSV a Séneca*, *cuaderno de clase y evaluación en Andalucía*) without keyword stuffing or implying official Junta de Andalucía affiliation.
5. Tag `v0.1.0` (or trigger `workflow_dispatch` on `.github/workflows/security-check.yml`) to record the VirusTotal report for the exact `.zip` containing the `Verificar seguridad` footer link, and update the SHA-256 link in `README.md` / `docs/FAQ.md`.

## Proposed Next-Steps Plan (3-Lens Committee)

### P0 — Quick Wins & Trust Hygiene (Before/At CWS Approval)
- **Add `LICENSE`** (e.g., MIT) — currently missing in the public repo.
- **Add `.github/ISSUE_TEMPLATE/`** for bug reports / Séneca DOM changes with an explicit warning: *never attach real student names, grades, or PII screenshots*.
- **Fix VirusTotal hash parity:** re-run `workflow_dispatch` or tag `v0.1.0` so the VirusTotal SHA-256 linked in `README.md` and `docs/FAQ.md` matches the exact `.zip` uploaded to CWS (currently `8da2c105...` predates the `Verificar seguridad` footer link).
- **Add GitHub repo metadata:** topics + description + CWS URL (once approved) + `CHANGELOG.md`.

### P1 — Product Quality, UX & Security Hardening
- **Anonymous DOM diagnostic helper (no PII):** when `scanSenecaDom()` finds 0 students, offer a clear hint and an optional button that copies only the DOM tag/id/class skeleton (zero names/grades) for safe bug reporting if Séneca updates its layout.
- **Local backup CSV before auto-save batch:** optional download of current visible grades before running automatic batch save (100% local, zero network).
- **Extend network isolation checks:** audit `dist/manifest.json` in `scripts/checkNetworkIsolation.ts` and load `dist/sidepanel/index.html` inside `tests/e2e/networkIsolation.spec.ts`.
- **Single source of truth for mock HTML:** consolidate or document the split between `fixtures/mock_seneca.html` (18 KB) and `public/demo/mock_seneca.html` (10 KB).
- **Promote or clean `.tmp/` screenshot scripts:** move `.tmp/generate_screenshots.ts` and `.tmp/generate_promo_tile.ts` to `scripts/` if regenerating CWS assets is expected, or clean them up.

### P2 — Maintenance & Long-Term Polish
- **Evaluate `xlsx@0.18.5` (`sidepanel.js` ~350 KB):** assess SheetJS upstream maintained release or a lighter CSV parser path if CVE scanners flag `0.18.5`.
- **CI modernization:** bump `actions/*@v4` and `pnpm/action-setup@v4` to Node 24-compatible versions to clear deprecation annotations.
- **Dependabot / Renovate:** add `.github/dependabot.yml` for `github-actions` and `npm`.
- **Post-approval SEO & verification:** add CWS listing URL, CRX Viewer / CRXcavator links, and natural teacher search phrases in `Fiche Store` (no zip rebuild needed for listing text edits).
