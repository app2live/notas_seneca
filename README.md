# Notas para Séneca (Local, no oficial)

[![Security & Privacy Check](https://github.com/app2live/notas_seneca/actions/workflows/security-check.yml/badge.svg)](https://github.com/app2live/notas_seneca/actions/workflows/security-check.yml)

Extensión de Chrome (Manifest V3) **100 % local y gratuita** para previsualizar y volcar notas desde archivos Excel (`.xlsx`) o `.csv` hacia Séneca sin enviar ningún dato fuera del navegador.

> **Aviso:** Herramienta independiente y no oficial. No está afiliada ni avalada por la Junta de Andalucía.

## Documentación de privacidad y arquitectura

- [Arquitectura y aislamiento de red](docs/ARCHITECTURE.md) — cómo funciona, capas de seguridad y qué cubre cada comprobación.
- [Preguntas frecuentes (FAQ)](docs/FAQ.md) — cómo verificar que no hay llamadas externas, por qué aparecen `ko-fi.com` y `paypal.me` y qué ocurre con `xlsx`.
- [Política de privacidad](PRIVACY.md) — resumen de tratamiento de datos y permisos MV3.

## Verificación automática (CI y VirusTotal)

Cada push y pull request a `main` ejecuta [Security & Privacy Check](https://github.com/app2live/notas_seneca/actions/workflows/security-check.yml), que comprueba:

1. `pnpm run check:network` — auditoría estática de `src/`, `public/` y `manifest.json` (`connect-src 'none'`, permisos mínimos, `0` APIs de red, `0` URLs no autorizadas).
2. `pnpm test` — tests unitarios con Vitest.
3. `pnpm package` — compilación y empaquetado `.zip` listo para Chrome Web Store.
4. `pnpm test:e2e` — tests E2E con Playwright, incluido `tests/e2e/networkIsolation.spec.ts` (`0` peticiones externas durante el flujo real).
5. **VirusTotal (opcional):** en releases, tags `v*` o ejecuciones manuales, si existe el secreto `VIRUSTOTAL_API_KEY`, el workflow sube el `.zip` a VirusTotal API v3 (comprobando antes el SHA-256 para ahorrar cuota) y publica el enlace permanente del informe en el *Job Summary*.

Último informe de VirusTotal (run `53005333172`, SHA-256 `0ea20131e2b5e19839ff901e858d4f0c1e0120d7660fadc3d61172da6a787874`):  
[Ver análisis en VirusTotal](https://www.virustotal.com/gui/file/0ea20131e2b5e19839ff901e858d4f0c1e0120d7660fadc3d61172da6a787874) · [Historial de chequeos en GitHub Actions](https://github.com/app2live/notas_seneca/actions/workflows/security-check.yml)

## Desarrollo local

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm run check:network
pnpm test
pnpm build
pnpm test:e2e
pnpm package
```

El paquete generado se guarda en `release/notas-seneca-v<versión>.zip`.
