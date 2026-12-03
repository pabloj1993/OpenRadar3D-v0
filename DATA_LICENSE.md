# Licencias de Datos y Atribuciones (ODbL 1.0 y Fuentes Abiertas)

El código fuente de **OpenRadar3D** (`openradar3d.com`) se distribuye bajo la licencia **MIT** (ver [`LICENSE`](./LICENSE)). Los conjuntos de datos y servicios de telemetría en vivo utilizados por la aplicación conservan sus propias licencias y condiciones de uso.

---

## 1. Atribución obligatoria ODbL 1.0 — adsb.lol

> **Contiene información de [adsb.lol](https://www.adsb.lol/), disponible bajo la licencia [Open Data Commons Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).**

### Cumplimiento de los términos de la ODbL 1.0:
1. **Atribución visible:** La interfaz principal de Radar 3D y la página **About** muestran de forma permanente el crédito a **adsb.lol** y el enlace directo al texto legal de la licencia **ODbL 1.0**.
2. **Obra Producida vs. Base de Datos Adaptada:** Este visualizador genera una representación gráfica 3D en tiempo real (Obra Producida) a partir de consultas a la API pública. Si modificas, transformas o redistribuyes una base de datos derivada de los datos de **adsb.lol**, dicha base de datos adaptada debe seguir licenciándose bajo **ODbL 1.0** (Share-Alike).
3. **Ausencia de restricciones adicionales:** No se imponen restricciones técnicas ni legales que limiten los derechos otorgados por la licencia ODbL 1.0 sobre los datos originales.

---

## 2. Atribución de cartografía base — OpenStreetMap

> **Geometría de referencia © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), disponible bajo la licencia [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).**

Las coordenadas de pistas, calles de rodaje, edificios terminales y viales de acceso de LEMD toman como referencia trazados públicos de OpenStreetMap.

---

## 3. Otras fuentes abiertas de tráfico aéreo y metadatos

| Proveedor | Uso en la aplicación | Términos / Licencia | Enlace |
| :--- | :--- | :--- | :--- |
| **The OpenSky Network** | Vectores de estado ADS-B (vía OAuth2 o acceso anónimo) | Uso académico, investigación y no comercial | https://opensky-network.org/about/terms-of-use |
| **adsb.fi** | Red comunitaria Open Data API v2 (máx. 1 req/s) | Uso personal y no comercial con atribución | https://opendata.adsb.fi/ |
| **airplanes.live** | API REST v2 comunitaria ADS-B sin filtros | Uso comunitario / aficionado no comercial | https://airplanes.live/api-guide/ |
| **ADSBdb** | Resolución de rutas OACI/IATA y aerolíneas | API pública comunitaria | https://www.adsbdb.com/ |
| **HexDB** | Matrículas, operadores y tipos OACI por código hex | API pública comunitaria | https://hexdb.io/ |
| **NOAA Aviation Weather Center** | Boletín meteorológico METAR en tiempo real para LEMD | Dominio público (NOAA / EE. UU.) | https://aviationweather.gov/data/api/ |
