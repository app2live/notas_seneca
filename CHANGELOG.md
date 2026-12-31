# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el versionado semántico.

## [0.2.0] - 2026-12-31

### Added
- Flujo reactivo simplificado en 4 pasos (`1. Archivo y clase en Séneca` → `2. Revisar columnas` → `3. Revisar notas` → `4. Pasar notas a Séneca`) con *drag & drop*, auto-escaneo silencioso y recálculo inmediato al subir el archivo o ajustar columnas/escala.
- Demo interactiva guiada en 4 pasos (por defecto en primer uso, con transición automática a *Probar* y volcado en directo sobre la maqueta ficticia).
- Tabla de revisión simplificada a 4 columnas con resaltado por celda (verde/rojo, `(duplicado)` y `(vacía)`) y filtro *Solo con aviso*.
- Diagnóstico DOM anónimo (`buildAnonymousDomDiagnostic`, 0 PII) y copia CSV local opcional antes del volcado automático (`buildBackupCsv`).
- Guardarraíles de seguridad `isMockPage` (bloquea datos de ejemplo sobre Séneca real), `scannedTabId` y bloqueo anti doble clic.
- Apoyo voluntario en Ko-fi (`ko-fi.com/app2live`) y PayPal (`paypal.me/app2live`), selector rápido de Feedback (Chrome Web Store / GitHub) y plantilla de sugerencias (`feature_request.yml`).
- Licencia MIT (`LICENSE`), plantillas de issues con aviso RGPD (`.github/ISSUE_TEMPLATE/`), `CHANGELOG.md`, `.github/dependabot.yml` y scripts de assets (`scripts/generateScreenshots.ts`, `scripts/generatePromoTile.ts`).

### Changed
- Mínimo de nota por defecto fijado en `1` (acorde a la escala 1–10 de Séneca).
- Eliminado el alumno duplicado en la maqueta de Séneca (manteniendo el duplicado en el CSV ficticio) y ocultado el log técnico de eventos en la vista demo.
- `scripts/checkNetworkIsolation.ts` audita ahora también `dist/manifest.json`; `tests/e2e/networkIsolation.spec.ts` verifica `0` peticiones salientes al cargar `dist/sidepanel/index.html`.
- Consolidada `public/demo/mock_seneca.html` (+ `mock_seneca.js`) como fuente única de la maqueta para E2E y capturas.
- Modernizadas las acciones de GitHub Actions en `.github/workflows/security-check.yml`.

## [0.1.0] - 2026-12-31

### Added
- Primera versión estable enviada a Chrome Web Store (`mfcpahgjjmdecbabomcleolhkcfhmkpb`).
- Panel lateral MV3 100 % local con CSP `connect-src 'none'` y permisos mínimos (`sidePanel`, `activeTab`, `scripting`).
- Lectura en memoria de archivos `.xlsx` / `.csv` (SheetJS), normalización de nombres, validación de escalas numéricas y de códigos, y vista previa (*dry-run*) verde/ámbar/rojo.
- Modos *Paso a paso* (sin pulsar Guardar) y *Automático* (con confirmación explícita) para *Cuaderno de clase* y *Evaluación*.
- Auditoría estática de aislamiento de red, tests unitarios (Vitest), tests E2E (Playwright) y escaneo opcional con VirusTotal API v3 en CI.
