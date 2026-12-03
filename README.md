# OpenRadar3D

Visualizador tridimensional de código abierto en tiempo real de tráfico aéreo y aeropuertos ([openradar3d.com](https://openradar3d.com)), construido con **React**, **TypeScript**, **Three.js** y **Express** (con soporte PHP para OVH en la rama `feat/ovh-php`).

Comienza con el gemelo digital del **Aeropuerto Adolfo Suárez Madrid-Barajas (LEMD / MAD)** y está diseñado de forma modular para escalar a más aeropuertos, países, rutas aéreas y vista en modo cabina, utilizando únicamente **fuentes de datos abiertas** y cumplimiento explícito de la licencia **ODbL 1.0**.

---

## Características principales

- **Escenario 3D de LEMD:** Pistas reales (`18R/36L`, `18L/36R`, `14R/32L`, `14L/32R`), balizamiento nocturno, terminales `T4`, `T4S`, `T1–T2–T3` con cubiertas onduladas de bambú y lucernarios, torres de control Norte y Sur, hangares (`La Muñoza`, `Zona Industrial`, `Aviación Ejecutiva PE`, `Globalia` y `Centro de Carga Aérea`) y red viaria de acceso (`M-12`, `M-14`, `M-11` y glorietas).
- **Tráfico aéreo en vivo:** Renderizado 3D de aeronaves por categoría (`widebody`, `narrowbody`, `regional`, `light`, `helicopter`, `ground-vehicle`), estelas de trayectoria, interpolación cinemática y panel lateral con ruta, matrícula, modelo OACI y telemetría.
- **Iluminación y meteorología:** Modos **Día**, **Ocaso** y **Noche** sincronizados con el boletín oficial **METAR** de `LEMD`.
- **Fuentes abiertas y gratuitas:**
  - **adsb.lol** — Fuente abierta principal bajo licencia **ODbL 1.0**.
  - **The OpenSky Network** — Soporte completo para autenticación **OAuth2 (`OPENSKY_CLIENT_ID` / `OPENSKY_CLIENT_SECRET`)**, token Bearer (`OPENSKY_API_KEY`) o acceso anónimo.
  - **adsb.fi** — Red comunitaria *Open Data v2* (uso no comercial).
  - **airplanes.live** — Red comunitaria ADS-B *v2* (uso no comercial).

---

## Instalación y uso local

### 1. Requisitos previos
- Node.js 20+ y `npm`

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno
Copia `.env.example` a `.env` y, si dispones de credenciales de **The OpenSky Network**, añádelas en el servidor (nunca en el cliente):

```bash
cp .env.example .env
```

Variables disponibles en `.env`:
```env
PORT=3000

# OAuth2 Client Credentials de OpenSky Network (recomendado)
OPENSKY_CLIENT_ID="tu_client_id"
OPENSKY_CLIENT_SECRET="tu_client_secret"

# Opcional: token Bearer directo si ya dispones de uno
OPENSKY_API_KEY=""
```

### 4. Ejecutar en desarrollo o producción
```bash
# Servidor de desarrollo (Express + Vite en el puerto 3000)
npm run dev

# Comprobación de tipos TypeScript
npm run lint

# Compilación de producción
npm run build
```

### Despliegue en OVH (Alojamiento Web compartido con PHP)
En la rama `feat/ovh-php`, `npm run build` copia automáticamente el backend PHP y las reglas `.htaccess` dentro de `dist/` para subirlo directamente por FTP a OVH sin Node.js. Consulta [`DEPLOY_OVH.md`](./DEPLOY_OVH.md).

---

## Licencias y cumplimiento ODbL 1.0

- **Código fuente:** Distribuido bajo licencia **MIT** ([`LICENSE`](./LICENSE)).
- **Datos ADS-B y cartografía:**
  > Contiene información de **adsb.lol**, disponible bajo la licencia **Open Data Commons Open Database License (ODbL) 1.0**.
  > Geometría base de referencia © **OpenStreetMap contributors** (**ODbL 1.0**).
- Consulta todos los detalles y créditos en [`DATA_LICENSE.md`](./DATA_LICENSE.md) y en el apartado **About** de la aplicación.

---

## Contribuir

Las contribuciones son bienvenidas. Lee [`CONTRIBUTING.md`](./CONTRIBUTING.md) y [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) antes de abrir un *Pull Request*.
