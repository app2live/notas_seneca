# Privacy Policy — Notas para Séneca (Local, no oficial)

_Last updated: 2026-12-31_

## Summary
**Notas para Séneca (Local, no oficial)** processes all spreadsheet and grading data **100 % locally inside your browser**. It does **not** collect, transmit, store remotely, sell, or share any personal data.

## Data Processing
- **Spreadsheets & grades (`.xlsx` / `.csv`):** Parsed directly in browser memory using SheetJS. Data is discarded when you close the Side Panel or reload the extension.
- **Active tab DOM:** Read and updated strictly on demand when you click the corresponding action button in the Side Panel.
- **Credentials & cookies:** Never accessed, read, or stored.
- **Local preferences (`localStorage`):** Only stores non-personal UI settings (selected mode `dummy`/`real`, grading scale, min/max, decimal places, and last mapped header labels). No student names or grades are ever persisted.
- **Optional local CSV backup & anonymous DOM diagnostic:** Before batch auto-save, you may optionally download a local CSV snapshot of visible grades directly from browser memory (`Blob`, zero network). If a Séneca view is not detected, the optional diagnostic helper copies only structural HTML tags/IDs/classes with zero student names or grades.

## Network Access & Permissions
- Content Security Policy enforces `connect-src 'none'`, blocking outbound network requests from extension pages.
- No analytics, telemetry, remote APIs, or third-party servers are used.
- Automated verification runs in GitHub Actions (`pnpm run check:network` + Playwright network-isolation E2E test). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/FAQ.md](docs/FAQ.md) for details and how to verify locally.
- Minimal Manifest V3 permissions:
  - `sidePanel`: renders the local assistant UI.
  - `activeTab`: grants temporary access solely to the current tab when invoked by the user.
  - `scripting`: injects the local DOM adapter on demand into that active tab.

## Unofficial Tool Notice
This extension is an independent, unofficial productivity tool and is not affiliated with or endorsed by the Junta de Andalucía.

## Contact
For questions or issues, open an issue in the project repository.
