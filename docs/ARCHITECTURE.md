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
  │  - Rellena campos aprobados │  Sin cookies ni credenciales.
  └─────────────────────────────┘
```

## Componentes principales

| Componente | Ruta | Función |
|---|---|---|
| Manifiesto MV3 | `public/manifest.json` | Permisos mínimos (`sidePanel`, `activeTab`, `scripting`) y CSP `connect-src 'none'`. |
| Panel lateral | `src/sidepanel/` | Interfaz local para cargar Excel/CSV, mapear columnas, revisar el *diff* y lanzar el volcado. |
| Núcleo puro | `src/core/` | Parser (SheetJS), normalización de nombres, validación de escalas y motor de emparejamiento (*dry-run*). |
| Adaptador DOM | `src/adapters/senecaDomAdapter.ts` | Detecta tablas de *Evaluación* y *Cuaderno*, lee los alumnos visibles y rellena únicamente los campos aprobados. |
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
   - Revisa todos los archivos de `src/` y `public/`.
   - Falla si aparece `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon(`, `chrome.webRequest`, `chrome.cookies`, `chrome.history` o `import('http...')`.
   - Verifica que no existan URLs externas distintas de la única permitida (`https://paypal.me/app2live/1`, que es un enlace `<a href>` manual de apoyo voluntario).
4. **Test E2E de aislamiento de red (`tests/e2e/networkIsolation.spec.ts`)**:
   - Ejecuta con Playwright el flujo de escaneo, *dry-run* y volcado sobre la maqueta local de Séneca interceptando todas las peticiones de red.
   - Verifica que se producen **`0` peticiones HTTP/HTTPS/WebSocket**.
5. **Análisis opcional de artefacto `.zip` en VirusTotal**:
   - El workflow de GitHub Actions puede enviar el `.zip` generado (`release/notas-seneca-vX.Y.Z.zip`) a VirusTotal API v3 en cada release o ejecución manual (si el secreto `VIRUSTOTAL_API_KEY` está configurado) y publicar el enlace permanente por SHA-256 en el resumen del job.
   - *Limitación:* VirusTotal detecta malware conocido en el paquete, pero **no** sustituye al análisis de código ni al test de red para confirmar ausencia de llamadas externas.

## Cómo verificarlo tú mismo

```bash
pnpm install --frozen-lockfile
pnpm run check:network
pnpm test
pnpm build
pnpm test:e2e
```
