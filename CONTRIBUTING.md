# Guía de contribución — OpenRadar3D

¡Gracias por tu interés en contribuir a **OpenRadar3D** (`openradar3d.com`)! Este es un proyecto de código abierto bajo licencia **MIT** centrado en fuentes abiertas de telemetría aeronáutica y escenarios aeroportuarios 3D.

---

## Cómo empezar

1. Haz un *fork* del repositorio y clona tu copia local.
2. Crea una rama descriptiva desde `main`:
   ```bash
   git checkout -b feat/mejora-escenario-t4
   ```
3. Instala las dependencias (`npm install`) y copia `.env.example` a `.env` si necesitas probar tus credenciales locales de OpenSky Network.

---

## Estándares de calidad y seguridad

- **Sin claves en el cliente ni en el repositorio:** Nunca subas archivos `.env` ni credenciales reales. Cualquier clave de API debe leerse exclusivamente desde `process.env` en `server.ts`.
- **Solo fuentes abiertas:** No añadas integraciones con servicios comerciales de pago ni scrapers no autorizados.
- **Cumplimiento de licencias:** Si añades un nuevo proveedor de datos o dataset geográfico, actualiza [`DATA_LICENSE.md`](./DATA_LICENSE.md) y la vista **About** (`src/components/AboutPage.tsx`) con la atribución exigida (como **ODbL 1.0**).
- **Verificación obligatoria antes del Pull Request:**
  ```bash
  npm run lint
  npm run build
  ```

---

## Envío de Pull Requests

- Describe claramente el cambio realizado y el motivo.
- Si modificas geometría 3D (`src/three/`), comprueba que no existan solapes con pistas ni calles de rodaje y valida el renderizado en modos **Día**, **Ocaso** y **Noche**.
- Al contribuir, aceptas que tus aportaciones al código se publiquen bajo la licencia **MIT** del proyecto.
