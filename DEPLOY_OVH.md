# Despliegue en OVH Alojamiento Web (PHP + Apache)

Esta rama (`feat/ovh-php`) incluye el backend equivalente en **PHP 8** dentro de `public/api/`, de modo que al compilar el proyecto obtienes una carpeta `dist/` lista para subir por FTP/SFTP a tu alojamiento web compartido de OVH (sin necesidad de Node.js ni VPS).

---

## 1. Requisitos en tu panel de OVH

- **PHP 8.0 o superior** (en OVH: *Alojamiento > Información general > Configuración PHP*).
- Extensiones **`curl`** y **`json`** (activas por defecto en OVH).
- **`mod_rewrite` / `.htaccess`** habilitado (activo por defecto en OVH).
- Certificado **SSL / HTTPS** activo para tu dominio o subdominio.

---

## 2. Compilar el proyecto

```bash
npm install
npm run build
```

Vite generará la carpeta `dist/` incluyendo automáticamente:
- `dist/index.html` y `dist/assets/*` (aplicación 3D compilada)
- `dist/.htaccess` (enrutado SPA y redirección interna de `/api/*` hacia PHP)
- `dist/api/index.php` (proxy + caché en disco + fuentes `adsb.lol`, `OpenSky`, `adsb.fi`, `airplanes.live`, `ADSBdb`, `HexDB` y `METAR`)
- `dist/api/airports.json` (catálogo sincronizado con los 83 aeropuertos de España, Europa y EE. UU.)
- `dist/api/config.example.php` (plantilla de credenciales de OpenSky)
- `dist/api/.htaccess` y `dist/api/cache/.htaccess` (protección contra lectura pública de claves y caché)

---

## 3. Subir a OVH por FTP / SFTP

1. Conéctate por FTP/SFTP (por ejemplo con FileZilla) a tu alojamiento OVH y entra en `/www/` (o en la carpeta raíz asignada a tu dominio/subdominio en *Multisite*).
2. Sube **todo el contenido interior de `dist/`** (incluidos los archivos ocultos `.htaccess`).
3. En el servidor de OVH, entra en `/www/api/`, duplica o renombra `config.example.php` a **`config.php`** y añade tus credenciales de OpenSky Network:

```php
<?php
return [
    'OPENSKY_CLIENT_ID' => 'tu_client_id',
    'OPENSKY_CLIENT_SECRET' => 'tu_client_secret',
    'OPENSKY_API_KEY' => '',
    'OPENSKY_PROXY_URL' => '',
    'OPENSKY_USERNAME' => '',
    'OPENSKY_PASSWORD' => '',
];
```

> **Importante:** En futuras actualizaciones, **no sobrescribas `api/config.php`** en el servidor para conservar tus claves. El archivo `api/.htaccess` impide cualquier descarga directa de `config.php` desde el navegador.

---

## 4. Comprobación rápida tras subir

Abre en tu navegador:
- `https://openradar3d.com/api/sources` -> Debe responder JSON con `"openskyConfigured": true` (si pusiste claves) y `"adsbLolAvailable": true`.
- `https://openradar3d.com/api/flights?airport=LEMD&source=auto` -> Debe devolver la lista de aeronaves alrededor de LEMD.
- `https://openradar3d.com/` -> Cargará la interfaz completa de **OpenRadar3D**.

Si `https://openradar3d.com/api/sources` devuelve `404` o HTML, verifica que el archivo oculto `.htaccess` se subió correctamente dentro de la carpeta raíz del dominio en OVH.

---

## 5. Subdominios por aeropuerto (`mad.openradar3d.com`, `bcn.openradar3d.com`...)

La aplicación detecta automáticamente el subdominio, ruta o parámetro `?airport=` sin necesidad de duplicar archivos ni crear carpetas separadas:

- `https://mad.openradar3d.com` -> Madrid-Barajas (`LEMD / MAD`)
- `https://bcn.openradar3d.com` -> Barcelona-El Prat (`LEBL / BCN`)
- `https://pmi.openradar3d.com` -> Palma de Mallorca (`LEPA / PMI`)
- `https://agp.openradar3d.com` -> Málaga-Costa del Sol (`LEMG / AGP`)
- `https://lhr.openradar3d.com` -> London Heathrow (`EGLL / LHR`)
- `https://cdg.openradar3d.com` -> Paris Charles de Gaulle (`LFPG / CDG`)
- `https://jfk.openradar3d.com` -> New York JFK (`KJFK / JFK`)

### Cómo configurarlo en tu panel de OVH
1. En el panel de OVH ve a **Alojamiento > Multisite > Añadir un dominio o subdominio**.
2. Añade los subdominios que desees (por ejemplo `mad.openradar3d.com`, `bcn.openradar3d.com`, etc.) apuntando todos **al mismo directorio raíz `/www`** que `openradar3d.com` y marca **SSL** (Let's Encrypt).
3. OVH creará automáticamente los registros DNS `A` y el certificado HTTPS. Al entrar en `mad.openradar3d.com`, cargará directamente Madrid-Barajas y `bcn.openradar3d.com` abrirá Barcelona-El Prat.

---

## 6. Despliegue automático desde GitHub (GitHub Actions)

El repositorio incluye el flujo `.github/workflows/deploy-ovh.yml`, que compila el proyecto (`npm run build`) y sube automáticamente el contenido de `dist/` a OVH cada vez que haces `push` a `main` o `feat/ovh-php` (o cuando lo lanzas manualmente desde la pestaña **Actions**).

### Configuración única en GitHub
1. **Desactiva** el despliegue Git nativo de OVH si lo activaste (OVH solo clona el código fuente sin compilar).
2. En tu repositorio de GitHub ve a **Settings > Secrets and variables > Actions > Secrets** y añade estos 4 secretos (los datos FTP están en OVH dentro de *Alojamiento > FTP - SSH*):
   - `OVH_FTP_SERVER`: tu servidor FTP de OVH (por ejemplo `ftp.cluster029.hosting.ovh.net`).
   - `OVH_FTP_USERNAME`: tu usuario FTP de OVH.
   - `OVH_FTP_PASSWORD`: tu contraseña FTP de OVH.
   - `OVH_FTP_DIR`: ruta remota completa de la carpeta en OVH (por ejemplo `/ruta/a/OpenRadar3D/`).
3. El flujo conserva intactos `api/config.php` y la caché `api/cache/` en cada despliegue.


