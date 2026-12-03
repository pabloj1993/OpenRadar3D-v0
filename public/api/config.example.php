<?php
/**
 * Configuración del backend PHP para OpenRadar3D (openradar3d.com · OVH Alojamiento Web).
 *
 * Renombra o copia este archivo a `config.php` en la misma carpeta `/api/`
 * del servidor OVH y rellena únicamente las credenciales que necesites.
 * El acceso directo por navegador a `config.php` está bloqueado por `.htaccess`.
 */
return [
    // Recomendado: Cliente API OAuth2 de The OpenSky Network (opensky-network.org)
    'OPENSKY_CLIENT_ID' => '',
    'OPENSKY_CLIENT_SECRET' => '',

    // Opcional: token Bearer directo o JSON descargado {"clientId","clientSecret"}
    'OPENSKY_API_KEY' => '',

    // Opcional: proxy HTTP/HTTPS propio si la IP compartida del hosting fuera bloqueada por OpenSky
    'OPENSKY_PROXY_URL' => '',

    // Opcional: credenciales heredadas de OpenSky (si aplican)
    'OPENSKY_USERNAME' => '',
    'OPENSKY_PASSWORD' => '',
];
