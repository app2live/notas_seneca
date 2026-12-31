# Preguntas Frecuentes (FAQ)

## ¿La extensión envía notas o datos de alumnos fuera de mi ordenador?
**No.** Todo el procesamiento (lectura del Excel/CSV, emparejamiento de nombres, vista previa y volcado en la pestaña activa) ocurre 100 % en la memoria de tu navegador. No hay servidor propio, backend, analíticas ni telemetría.

## ¿Cómo puedo comprobar que no hace llamadas fuera de Séneca?
No tienes que fiarte solo de lo que dice la descripción. Puedes comprobarlo de cuatro formas:
1. **Verificación automática en GitHub Actions:** revisa el estado del workflow *Security & Privacy Check* en la pestaña **Actions** del repositorio (ejecuta `pnpm run check:network` y el test E2E de aislamiento de red en cada cambio).
2. **Inspeccionando el código fuente:** el script [`scripts/checkNetworkIsolation.ts`](../scripts/checkNetworkIsolation.ts) verifica que no haya APIs de red (`fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`) ni permisos excesivos en [`public/manifest.json`](../public/manifest.json).
3. **Con las DevTools de Chrome:** abre la pestaña **Red (Network)** mientras usas el panel y verás que la extensión no genera ninguna petición saliente.
4. **Reporte de VirusTotal (releases):** cuando el repositorio publica una versión con el secreto `VIRUSTOTAL_API_KEY` configurado, el resumen del workflow incluye el enlace permanente SHA-256 al análisis del paquete `.zip`.
   - Último análisis registrado (`v0.2.0`, run `53030941840`): [Ver en VirusTotal (`79ec71dc…`)](https://www.virustotal.com/gui/file/79ec71dcf8d83ce993cb64eab0580dcbccb8d22b878a1389aaa7adb5d0c496b9).
   - Historial completo de ejecuciones: [GitHub Actions — Security & Privacy Check](https://github.com/app2live/notas_seneca/actions/workflows/security-check.yml).
   - *(El enlace «Verificar seguridad» del pie de la extensión apunta a esta página en lugar de al SHA-256 de su propio `.zip`, porque incrustar ese hash cambiaría el propio `.zip` y su SHA-256.)*

## ¿Por qué aparecen URLs externas (`ko-fi.com`, `paypal.me`, GitHub o Chrome Web Store) en el código?
Son únicamente enlaces HTML estándar (`<a href="..." target="_blank" rel="noopener noreferrer">`) para apoyo voluntario (`ko-fi.com/app2live` y `paypal.me/app2live`), verificación de seguridad (esta FAQ) y envío de feedback (reseñas de Chrome Web Store o GitHub Issues). Solo se abren si haces clic en ellos; nunca generan tráfico automático ni envían datos de tu sesión o de tu Excel.

## ¿Por qué un escáner automático puede mencionar `fetch` dentro de `dist/`?
La librería **SheetJS (`xlsx`)** se empaqueta en el bundle compilado (`dist/`) e incluye comprobaciones internas de entorno (por ejemplo para Node o navegador) que no se usan en la extensión. El escaneo estricto se realiza sobre nuestro código en `src/` y `public/`, y además el test E2E de Playwright comprueba en ejecución real que hay **0 peticiones externas**.

## ¿Qué datos guarda en `localStorage`?
Únicamente preferencias no personales de la interfaz (modo `dummy`/`real`, escala de notas, mínimo/máximo, decimales y etiquetas de las últimas columnas mapeadas). **Nunca** se guardan nombres de alumnos, calificaciones ni credenciales.

## ¿Accede a mi usuario, contraseña o cookies de Séneca?
**No.** La extensión no solicita el permiso `cookies` ni lee credenciales. Actúa solo sobre la pestaña que tú ya tienes abierta y autenticada cuando pulsas un botón.

## ¿Es una herramienta oficial de la Junta de Andalucía?
**No.** Es un proyecto independiente, gratuito y no oficial. Revisa siempre la vista previa (*dry-run*) y las notas volcadas antes de cerrar tu sesión de Séneca.

## ¿Qué permisos pide y para qué?
- `sidePanel`: mostrar el asistente en el panel lateral de Chrome.
- `activeTab`: leer y rellenar temporalmente la pestaña activa cuando tú lo indicas.
- `scripting`: inyectar bajo demanda el adaptador DOM en esa pestaña.

No pide `host_permissions` globales ni acceso a tu historial.
