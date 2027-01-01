# AGENTS — notas_seneca

Project-specific notes for `notas_seneca` (100% local Chrome MV3 extension for transferring grades from Excel/CSV to Séneca). Inherits all global rules without overriding them.

## Architecture & Key Paths
- **Manifest V3:** `public/manifest.json` — minimal permissions (`sidePanel`, `activeTab`, `scripting`), optional host permission scoped strictly to `https://seneca.juntadeandalucia.es/*`, and CSP `connect-src 'none'` on `extension_pages`.
- **Side Panel UI (Spanish):** `src/sidepanel/` (`index.html`, `main.ts`, `preferences.ts`, `styles.css`).
- **Core logic (pure TS):** `src/core/` (`parser.ts`, `normalizer.ts`, `validator.ts`, `matcher.ts`, `backup.ts`, `types.ts`).
- **DOM adapter:** `src/adapters/senecaDomAdapter.ts` (injected on demand; never accesses cookies or credentials).
- **Docs (Spanish for teachers / English policy):** `README.md`, `docs/ARCHITECTURE.md`, `docs/FAQ.md`, `PRIVACY.md`.
- **Session handoff:** `HANDOFF.md` (check first for Chrome Web Store ID, status, and post-approval tasks).

## Verification Scripts & Commands
- Typecheck: `pnpm typecheck`
- Static network isolation audit: `pnpm run check:network` (runs `scripts/checkNetworkIsolation.ts`)
- Unit tests (Vitest): `pnpm test`
- Build & package CWS `.zip`: `pnpm package` (runs `scripts/packageExtension.ts` → `release/notas-seneca-v<version>.zip`)
- E2E tests (Playwright, includes `tests/e2e/networkIsolation.spec.ts`): `pnpm test:e2e`
- CI workflow: `.github/workflows/security-check.yml` (includes optional VirusTotal API v3 job on `release`, `tags: v*`, and `workflow_dispatch` using repository secret `VIRUSTOTAL_API_KEY`).

## Guardrails & Conventions
- **Zero outbound network calls:** never add `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `host_permissions`, `cookies`, or `webRequest`. The only allowlisted external URLs in `scripts/checkNetworkIsolation.ts` are user-clicked `<a href>` links (`https://paypal.me/app2live`, `https://ko-fi.com/app2live`, `https://github.com/app2live/notas_seneca/blob/main/docs/FAQ.md`, `https://github.com/app2live/notas_seneca/issues/new/choose`, and `https://chromewebstore.google.com/detail/mfcpahgjjmdecbabomcleolhkcfhmkpb/reviews`).
- **Privacy & disclaimers:** never commit real student data, `.env`, or secrets. Keep the unofficial tool notice clear (not affiliated with Junta de Andalucía).
- **Git identity:** repository is **public** (`app2live/notas_seneca`); commits use `app2live <25272430+app2live@users.noreply.github.com>`.
- **Chrome Web Store:** Extension ID `mfcpahgjjmdecbabomcleolhkcfhmkpb` (submitted for review 2026-12-31). Store listing text edits do not require rebuilding the `.zip`; manifest changes do. Store screenshots/promo tile live in gitignored `release/store-assets/`.
- **Temporary files:** put scratch scripts inside `.tmp/` (gitignored).
