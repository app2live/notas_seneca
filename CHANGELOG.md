# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el versionado semántico.

## [Unreleased]

### Added
- Diagnóstico DOM anónimo (`buildAnonymousDomDiagnostic`): cuando el escaneo detecta `0` alumnos, el panel ofrece una pista contextual y un botón para copiar el esqueleto de etiquetas/`id`/`class` sin nombres ni notas (0 PII) para reportar cambios de Séneca.
- Copia de seguridad CSV local opcional antes de ejecutar el volcado automático en lote (`buildBackupCsv`), descargada 100 % en local sin red.
- Licencia MIT (`LICENSE`), plantillas de issues con advertencia estricta de privacidad (`.github/ISSUE_TEMPLATE/`), `CHANGELOG.md` y `.github/dependabot.yml`.
- Scripts de generación de assets para Chrome Web Store promovidos a `scripts/generateScreenshots.ts` y `scripts/generatePromoTile.ts`.

### Changed
- `scripts/checkNetworkIsolation.ts` audita ahora también `dist/manifest.json` cuando existe el build.
- `tests/e2e/networkIsolation.spec.ts` verifica además `0` peticiones salientes al cargar `dist/sidepanel/index.html`.
- Consolidada `public/demo/mock_seneca.html` (+ `mock_seneca.js`) como fuente única de la maqueta para tests E2E y capturas.
- Actualizadas las acciones de GitHub Actions en `.github/workflows/security-check.yml`.

## [0.1.0] - 2026-12-31

### Added
- Primera versión estable enviada a Chrome Web Store (`mfcpahgjjmdecbabomcleolhkcfhmkpb`).
- Panel lateral MV3 100 % local con CSP `connect-src 'none'` y permisos mínimos (`sidePanel`, `activeTab`, `scripting`).
- Lectura en memoria de archivos `.xlsx` / `.csv` (SheetJS), normalización de nombres, validación de escalas numéricas y de códigos, y vista previa (*dry-run*) verde/ámbar/rojo.
- Modos *Paso a paso* (sin pulsar Guardar) y *Automático* (con confirmación explícita) para *Cuaderno de clase* y *Evaluación*.
- Auditoría estática de aislamiento de red, tests unitarios (Vitest), tests E2E (Playwright) y escaneo opcional con VirusTotal API v3 en CI.
