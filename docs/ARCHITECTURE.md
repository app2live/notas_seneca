# Arquitectura y Aislamiento de Red

**Notas para Séneca (Local, no oficial)** es una extensión de Chrome (Manifest V3) diseñada bajo el principio de **privacidad por diseño**: ningún dato de alumnado, calificación ni archivo Excel/CSV sale del navegador.

## Diagrama de flujo

```text
  Archivo local (.xlsx / .csv)
            │
            ▼
  ┌─────────────────────────────┐
  │  Side Panel (extensión)     │  CSP: connect-src 'none'
  │  - SheetJS en memoria       │  Sin backend, sin telemetría,
  │  - Normalización y cruce    │  sin almacenamiento de notas
  │  - Vista previa (Dry-Run)   │
  └──────────────┬──────────────┘
                 │  chrome.scripting / mensaje local
                 │  (solo al pulsar un botón)
                 ▼
  ┌─────────────────────────────┐
  │  Pestaña activa de Séneca   │  Adaptador DOM inyectado
  │  - Lee celdas visibles      │  bajo demanda (activeTab).
  │  - Rellena campos marcados  │  Sin cookies ni credenciales.
  └─────────────────────────────┘
```

## Componentes principales

| Componente | Ruta | Función |
|---|---|---|
| Manifiesto MV3 | `public/manifest.json` | Permisos mínimos (`sidePanel`, `activeTab`, `scripting`) y CSP `connect-src 'none'`. |
| Panel lateral | `src/sidepanel/` | Interfaz local en 4 pasos (con demo guiada interactiva) para cargar Excel/CSV, revisar columnas, validar celdas y pasar notas. |
| Núcleo puro | `src/core/` | Parser (SheetJS), normalización de nombres, validación de escalas (`1–10` / letras), motor de emparejamiento y copia CSV local (`backup.ts`). |
| Adaptador DOM | `src/adapters/senecaDomAdapter.ts` | Detecta tablas de *Evaluación* y *Cuaderno*, genera diagnóstico DOM anónimo (0 PII) y rellena únicamente los campos marcados. |
| Script de red | `scripts/checkNetworkIsolation.ts` | Auditoría estática automática que verifica ausencia de APIs de red y URLs no autorizadas. |

## Capas de seguridad y qué cubre cada una

1. **CSP estricta (`connect-src 'none'`)** en `public/manifest.json`:
   - Impide que las páginas propias de la extensión (como el Side Panel) realicen peticiones `fetch`, `XHR` o `WebSocket`.
   - *Matiz técnico:* la CSP de `extension_pages` **no** restringe el código inyectado como *content script* dentro de la pestaña activa, por lo que no basta por sí sola como garantía total.
2. **Permisos mínimos (Manifest V3)**:
   - `sidePanel`: mostrar el asistente lateral.
   - `activeTab`: acceso temporal solo a la pestaña en la que el docente invoca la extensión.
   - `scripting`: inyección bajo demanda del adaptador DOM en esa pestaña.
   - **Sin** `host_permissions`, **sin** `cookies`, **sin** `webRequest` y **sin** `history`.
3. **Auditoría estática automática en CI (`pnpm run check:network`)**:
   - Revisa todos los archivos de `src/` y `public/`, además de `public/manifest.json` y `dist/manifest.json` (cuando existe el build).
   - Falla si aparece `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon(`, `chrome.webRequest`, `chrome.cookies`, `chrome.history` o `import('http...')`.
   - Verifica que no existan URLs externas distintas de las permitidas (`https://paypal.me/app2live`, `https://ko-fi.com/app2live`, `https://github.com/app2live/notas_seneca/blob/main/docs/FAQ.md`, `https://github.com/app2live/notas_seneca/issues/new/choose` y `https://chromewebstore.google.com/detail/mfcpahgjjmdecbabomcleolhkcfhmkpb/reviews`, todos enlaces `<a href>` manuales).
4. **Test E2E de aislamiento de red (`tests/e2e/networkIsolation.spec.ts`)**:
   - Ejecuta con Playwright el flujo de escaneo, *dry-run* y volcado sobre la maqueta local (`public/demo/mock_seneca.html`, fuente única de verdad para el modo prueba y los tests E2E) y también carga `dist/sidepanel/index.html` interceptando todas las peticiones de red.
   - Verifica que se producen **`0` peticiones HTTP/HTTPS/WebSocket externas**.
5. **Análisis opcional de artefacto `.zip` en VirusTotal**:
   - El workflow de GitHub Actions puede enviar el `.zip` generado (`release/notas-seneca-vX.Y.Z.zip`) a VirusTotal API v3 en cada release o ejecución manual (si el secreto `VIRUSTOTAL_API_KEY` está configurado) y publicar el enlace permanente por SHA-256 en el resumen del job.
   - *Limitación:* VirusTotal detecta malware conocido en el paquete, pero **no** sustituye al análisis de código ni al test de red para confirmar ausencia de llamadas externas.

## Nota sobre `xlsx@0.18.5` y alternativas evaluadas

- `pnpm audit` señala dos avisos históricos en `xlsx@0.18.5` (Prototype Pollution `GHSA-4r6h-8v6p-xvw6` y ReDoS) porque SheetJS dejó de publicar en el registro público de npm a partir de `0.18.5`.
- **Riesgo efectivo en esta extensión:** muy bajo — la extensión solo abre archivos `.xlsx`/`.csv` seleccionados explícitamente por el docente en local, en memoria, bajo CSP `connect-src 'none'` y sin servidor.
- **Rutas de migración evaluadas (para futuras versiones si se desea limpiar `pnpm audit` o reducir el tamaño del bundle de ~350 KB):**
  1. Tarball oficial de SheetJS (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`) — drop-in sin cambios de API, pero depende de tarball externo fuera del registro npm.
  2. Parser CSV nativo ligero + `read-excel-file` (solo `.xlsx`, sin `.xls` legado) — reduce el tamaño de `sidepanel.js` y elimina los avisos de `xlsx@0.18.5`.

## Cómo verificarlo tú mismo

```bash
pnpm install --frozen-lockfile
pnpm run check:network
pnpm test
pnpm build
pnpm test:e2e
```
