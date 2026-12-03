<?php
declare(strict_types=1);

@ini_set('display_errors', '0');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');

const AIRPORT_PRESETS = [
    'LEMD' => [
        'icao' => 'LEMD',
        'iata' => 'MAD',
        'name' => 'Adolfo Suárez Madrid-Barajas',
        'lat' => 40.488,
        'lon' => -3.567,
        'elevationFt' => 2001,
    ],
    'LEBL' => [
        'icao' => 'LEBL',
        'iata' => 'BCN',
        'name' => 'Josep Tarradellas Barcelona-El Prat',
        'lat' => 41.2974,
        'lon' => 2.0833,
        'elevationFt' => 14,
    ],
    'LEPA' => [
        'icao' => 'LEPA',
        'iata' => 'PMI',
        'name' => 'Palma de Mallorca',
        'lat' => 39.5517,
        'lon' => 2.7388,
        'elevationFt' => 27,
    ],
    'LEMG' => [
        'icao' => 'LEMG',
        'iata' => 'AGP',
        'name' => 'Málaga-Costa del Sol',
        'lat' => 36.6749,
        'lon' => -4.4991,
        'elevationFt' => 52,
    ],
    'EGLL' => [
        'icao' => 'EGLL',
        'iata' => 'LHR',
        'name' => 'London Heathrow',
        'lat' => 51.47,
        'lon' => -0.4543,
        'elevationFt' => 83,
    ],
    'LFPG' => [
        'icao' => 'LFPG',
        'iata' => 'CDG',
        'name' => 'Paris Charles de Gaulle',
        'lat' => 49.0097,
        'lon' => 2.5479,
        'elevationFt' => 392,
    ],
    'KJFK' => [
        'icao' => 'KJFK',
        'iata' => 'JFK',
        'name' => 'John F. Kennedy International',
        'lat' => 40.6413,
        'lon' => -73.7781,
        'elevationFt' => 13,
    ],
];

function resolve_airport_preset(?string $rawCode): array
{
    if ($rawCode !== null) {
        $clean = strtoupper(trim($rawCode));
        if (preg_match('/^[A-Z0-9]{3,4}$/', $clean) === 1) {
            if (isset(AIRPORT_PRESETS[$clean])) {
                return AIRPORT_PRESETS[$clean];
            }
            foreach (AIRPORT_PRESETS as $preset) {
                if ($preset['iata'] === $clean) {
                    return $preset;
                }
            }
        }
    }
    return AIRPORT_PRESETS['LEMD'];
}

function send_json(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (!extension_loaded('curl')) {
    send_json(500, ['error' => 'La extensión PHP cURL es necesaria para consultar las fuentes en vivo.']);
}

$CONFIG = [];
$configFile = __DIR__ . '/config.php';
if (is_file($configFile)) {
    $loaded = require $configFile;
    if (is_array($loaded)) {
        $CONFIG = $loaded;
    }
}

function get_cfg(string $key): string
{
    global $CONFIG;
    if (isset($CONFIG[$key]) && is_string($CONFIG[$key]) && trim($CONFIG[$key]) !== '') {
        return trim($CONFIG[$key]);
    }
    $envVal = getenv($key);
    return is_string($envVal) ? trim($envVal) : '';
}

function get_cache_dir(): string
{
    static $dir = null;
    if ($dir !== null) {
        return $dir;
    }
    $localDir = __DIR__ . '/cache';
    if ((is_dir($localDir) || @mkdir($localDir, 0755, true)) && is_writable($localDir)) {
        $dir = $localDir;
        return $dir;
    }
    $tmpDir = rtrim(sys_get_temp_dir(), '/\\') . '/openradar3d_cache';
    if (!is_dir($tmpDir)) {
        @mkdir($tmpDir, 0755, true);
    }
    $dir = $tmpDir;
    return $dir;
}

function cache_get(string $key, int $ttlSeconds): ?array
{
    $file = get_cache_dir() . '/' . sha1($key) . '.json';
    if (!is_file($file)) {
        return null;
    }
    $mtime = @filemtime($file);
    if ($mtime === false || (time() - $mtime) >= $ttlSeconds) {
        return null;
    }
    $raw = @file_get_contents($file);
    if ($raw === false) {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function cache_set(string $key, array $data): void
{
    $file = get_cache_dir() . '/' . sha1($key) . '.json';
    $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($encoded !== false) {
        @file_put_contents($file, $encoded, LOCK_EX);
    }
}

function cache_delete(string $key): void
{
    $file = get_cache_dir() . '/' . sha1($key) . '.json';
    if (is_file($file)) {
        @unlink($file);
    }
}

function get_cooldown(string $provider): ?array
{
    $entry = cache_get('cooldown:' . $provider, 300);
    if (!$entry || !isset($entry['until']) || !is_string($entry['reason'] ?? null)) {
        return null;
    }
    if ((int)$entry['until'] <= time()) {
        return null;
    }
    return $entry;
}

function set_cooldown(string $provider, int $seconds, string $reason): void
{
    cache_set('cooldown:' . $provider, [
        'until' => time() + $seconds,
        'reason' => $reason,
    ]);
}

function clear_cooldown(string $provider): void
{
    cache_delete('cooldown:' . $provider);
}

const AIRLINE_PREFIXES = [
    'IBE' => ['name' => 'Iberia', 'color' => '#D7192D', 'iata' => 'IB'],
    'IBS' => ['name' => 'Iberia Express', 'color' => '#E11D48', 'iata' => 'I2'],
    'ANE' => ['name' => 'Air Nostrum', 'color' => '#B91C1C', 'iata' => 'YW'],
    'AEA' => ['name' => 'Air Europa', 'color' => '#0284C7', 'iata' => 'UX'],
    'RYR' => ['name' => 'Ryanair', 'color' => '#073590', 'iata' => 'FR'],
    'RUK' => ['name' => 'Ryanair UK', 'color' => '#073590', 'iata' => 'RK'],
    'VLG' => ['name' => 'Vueling', 'color' => '#FACC15', 'iata' => 'VY'],
    'VOE' => ['name' => 'Volotea', 'color' => '#DC2626', 'iata' => 'V7'],
    'WZZ' => ['name' => 'Wizz Air', 'color' => '#C026D3', 'iata' => 'W6'],
    'WMT' => ['name' => 'Wizz Air Malta', 'color' => '#C026D3', 'iata' => 'W4'],
    'EJU' => ['name' => 'easyJet Europe', 'color' => '#F97316', 'iata' => 'EC'],
    'EZY' => ['name' => 'easyJet', 'color' => '#F97316', 'iata' => 'U2'],
    'EZS' => ['name' => 'easyJet Switzerland', 'color' => '#F97316', 'iata' => 'DS'],
    'BAW' => ['name' => 'British Airways', 'color' => '#1D4ED8', 'iata' => 'BA'],
    'AFR' => ['name' => 'Air France', 'color' => '#1E3A8A', 'iata' => 'AF'],
    'DLH' => ['name' => 'Lufthansa', 'color' => '#F59E0B', 'iata' => 'LH'],
    'KLM' => ['name' => 'KLM', 'color' => '#0EA5E9', 'iata' => 'KL'],
    'TAP' => ['name' => 'TAP Air Portugal', 'color' => '#16A34A', 'iata' => 'TP'],
    'SWR' => ['name' => 'SWISS', 'color' => '#DC2626', 'iata' => 'LX'],
    'AUA' => ['name' => 'Austrian Airlines', 'color' => '#EF4444', 'iata' => 'OS'],
    'ITY' => ['name' => 'ITA Airways', 'color' => '#1D4ED8', 'iata' => 'AZ'],
    'BEL' => ['name' => 'Brussels Airlines', 'color' => '#1E40AF', 'iata' => 'SN'],
    'SAS' => ['name' => 'SAS', 'color' => '#2563EB', 'iata' => 'SK'],
    'EIN' => ['name' => 'Aer Lingus', 'color' => '#059669', 'iata' => 'EI'],
    'THY' => ['name' => 'Turkish Airlines', 'color' => '#DC2626', 'iata' => 'TK'],
    'UAE' => ['name' => 'Emirates', 'color' => '#B91C1C', 'iata' => 'EK'],
    'QTR' => ['name' => 'Qatar Airways', 'color' => '#7F1D1D', 'iata' => 'QR'],
    'ETD' => ['name' => 'Etihad Airways', 'color' => '#CA8A04', 'iata' => 'EY'],
    'RAM' => ['name' => 'Royal Air Maroc', 'color' => '#DC2626', 'iata' => 'AT'],
    'AAL' => ['name' => 'American Airlines', 'color' => '#2563EB', 'iata' => 'AA'],
    'DAL' => ['name' => 'Delta Air Lines', 'color' => '#1E3A8A', 'iata' => 'DL'],
    'UAL' => ['name' => 'United Airlines', 'color' => '#0284C7', 'iata' => 'UA'],
    'ACA' => ['name' => 'Air Canada', 'color' => '#DC2626', 'iata' => 'AC'],
    'AMX' => ['name' => 'Aeroméxico', 'color' => '#1E3A8A', 'iata' => 'AM'],
    'AVA' => ['name' => 'Avianca', 'color' => '#DC2626', 'iata' => 'AV'],
    'LAN' => ['name' => 'LATAM Airlines', 'color' => '#4F46E5', 'iata' => 'LA'],
    'LPE' => ['name' => 'LATAM Perú', 'color' => '#4F46E5', 'iata' => 'LP'],
    'ARG' => ['name' => 'Aerolíneas Argentinas', 'color' => '#38BDF8', 'iata' => 'AR'],
    'PUE' => ['name' => 'Plus Ultra', 'color' => '#E11D48', 'iata' => 'PU'],
    'EVE' => ['name' => 'Iberojet', 'color' => '#0EA5E9', 'iata' => 'E9'],
    'SWT' => ['name' => 'Swiftair', 'color' => '#1D4ED8', 'iata' => 'WT'],
    'DHL' => ['name' => 'DHL Air', 'color' => '#EAB308', 'iata' => 'D0'],
    'BCS' => ['name' => 'European Air Transport (DHL)', 'color' => '#EAB308', 'iata' => 'QY'],
    'UPS' => ['name' => 'UPS Airlines', 'color' => '#92400E', 'iata' => '5X'],
    'FDX' => ['name' => 'FedEx Express', 'color' => '#7C3AED', 'iata' => 'FX'],
    'DGC' => ['name' => 'Dirección General de Tráfico', 'color' => '#EAB308'],
    'AME' => ['name' => 'Ejército del Aire y del Espacio', 'color' => '#64748B'],
];

const ICAO_AIRCRAFT_MODELS = [
    'A318' => 'Airbus A318',
    'A319' => 'Airbus A319',
    'A19N' => 'Airbus A319neo',
    'A320' => 'Airbus A320',
    'A20N' => 'Airbus A320neo',
    'A321' => 'Airbus A321',
    'A21N' => 'Airbus A321neo',
    'A332' => 'Airbus A330-200',
    'A333' => 'Airbus A330-300',
    'A338' => 'Airbus A330-800neo',
    'A339' => 'Airbus A330-900neo',
    'A343' => 'Airbus A340-300',
    'A346' => 'Airbus A340-600',
    'A359' => 'Airbus A350-900',
    'A35K' => 'Airbus A350-1000',
    'A388' => 'Airbus A380-800',
    'BCS1' => 'Airbus A220-100',
    'BCS3' => 'Airbus A220-300',
    'B733' => 'Boeing 737-300',
    'B734' => 'Boeing 737-400',
    'B735' => 'Boeing 737-500',
    'B736' => 'Boeing 737-600',
    'B737' => 'Boeing 737-700',
    'B738' => 'Boeing 737-800',
    'B739' => 'Boeing 737-900',
    'B37M' => 'Boeing 737 MAX 7',
    'B38M' => 'Boeing 737 MAX 8',
    'B39M' => 'Boeing 737 MAX 9',
    'B3XM' => 'Boeing 737 MAX 10',
    'B744' => 'Boeing 747-400',
    'B748' => 'Boeing 747-8',
    'B752' => 'Boeing 757-200',
    'B753' => 'Boeing 757-300',
    'B762' => 'Boeing 767-200ER',
    'B763' => 'Boeing 767-300ER',
    'B764' => 'Boeing 767-400ER',
    'B772' => 'Boeing 777-200ER',
    'B77L' => 'Boeing 777-200LR',
    'B773' => 'Boeing 777-300',
    'B77W' => 'Boeing 777-300ER',
    'B788' => 'Boeing 787-8 Dreamliner',
    'B789' => 'Boeing 787-9 Dreamliner',
    'B78X' => 'Boeing 787-10 Dreamliner',
    'CRJ2' => 'Bombardier CRJ-200',
    'CRJ7' => 'Bombardier CRJ-700',
    'CRJ9' => 'Bombardier CRJ-900',
    'CRJX' => 'Bombardier CRJ-1000',
    'E170' => 'Embraer E170',
    'E175' => 'Embraer E175',
    'E190' => 'Embraer E190',
    'E195' => 'Embraer E195',
    'E290' => 'Embraer E190-E2',
    'E295' => 'Embraer E195-E2',
    'AT75' => 'ATR 72-500',
    'AT76' => 'ATR 72-600',
    'DH8D' => 'De Havilland Dash 8-400',
    'C25A' => 'Cessna Citation CJ2',
    'C25B' => 'Cessna Citation CJ3',
    'C25C' => 'Cessna Citation CJ4',
    'C510' => 'Cessna Citation Mustang',
    'C525' => 'Cessna CitationJet CJ1',
    'C550' => 'Cessna Citation II',
    'C560' => 'Cessna Citation V',
    'C56X' => 'Cessna Citation Excel',
    'C680' => 'Cessna Citation Sovereign',
    'C68A' => 'Cessna Citation Latitude',
    'C700' => 'Cessna Citation Longitude',
    'C750' => 'Cessna Citation X',
    'E50P' => 'Embraer Phenom 100',
    'E55P' => 'Embraer Phenom 300',
    'HDJT' => 'HondaJet HA-420',
    'PC24' => 'Pilatus PC-24',
    'PC12' => 'Pilatus PC-12',
    'TBM9' => 'Daher TBM 900',
    'GLF5' => 'Gulfstream G550',
    'GLF6' => 'Gulfstream G650',
    'GLEX' => 'Bombardier Global Express',
    'EC35' => 'Airbus H135',
    'EC45' => 'Airbus H145',
];

const WIDEBODY_TYPES = [
    'A332' => true, 'A333' => true, 'A338' => true, 'A339' => true, 'A342' => true, 'A343' => true,
    'A345' => true, 'A346' => true, 'A359' => true, 'A35K' => true, 'A388' => true, 'B744' => true,
    'B748' => true, 'B762' => true, 'B763' => true, 'B764' => true, 'B772' => true, 'B77L' => true,
    'B773' => true, 'B77W' => true, 'B778' => true, 'B779' => true, 'B788' => true, 'B789' => true,
    'B78X' => true, 'MD11' => true, 'DC10' => true, 'A306' => true, 'A310' => true, 'A3ST' => true,
];

const REGIONAL_TYPES = [
    'CRJ2' => true, 'CRJ7' => true, 'CRJ9' => true, 'CRJX' => true, 'E170' => true, 'E175' => true,
    'E190' => true, 'E195' => true, 'E290' => true, 'E295' => true, 'AT43' => true, 'AT45' => true,
    'AT72' => true, 'AT75' => true, 'AT76' => true, 'DH8A' => true, 'DH8B' => true, 'DH8C' => true,
    'DH8D' => true, 'SF34' => true, 'SB20' => true, 'SW4' => true, 'BE20' => true, 'BE30' => true,
    'BE9L' => true, 'B350' => true, 'E120' => true, 'F50' => true, 'CN35' => true, 'C295' => true,
    'C25A' => true, 'C25B' => true, 'C25C' => true, 'C510' => true, 'C525' => true, 'C550' => true,
    'C560' => true, 'C56X' => true, 'C680' => true, 'C68A' => true, 'C700' => true, 'C750' => true,
    'E50P' => true, 'E55P' => true, 'HDJT' => true, 'PC24' => true, 'GLEX' => true, 'GL5T' => true,
    'GL7T' => true, 'G150' => true, 'G280' => true, 'GLF4' => true, 'GLF5' => true, 'GLF6' => true,
    'GA5C' => true, 'GA6C' => true, 'F900' => true, 'F2TH' => true, 'FA50' => true, 'FA7X' => true,
    'FA8X' => true, 'CL30' => true, 'CL35' => true, 'CL60' => true, 'LJ31' => true, 'LJ35' => true,
    'LJ40' => true, 'LJ45' => true, 'LJ55' => true, 'LJ60' => true, 'LJ75' => true, 'BE40' => true,
    'PRM1' => true, 'HA4T' => true, 'EA50' => true, 'SF50' => true, 'BCS1' => true, 'BCS3' => true,
];

const LIGHT_TYPES = [
    'C150' => true, 'C152' => true, 'C172' => true, 'C182' => true, 'C206' => true, 'C208' => true,
    'C210' => true, 'P28A' => true, 'PA28' => true, 'PA32' => true, 'PA34' => true, 'PA46' => true,
    'DA20' => true, 'DA40' => true, 'DA42' => true, 'DA62' => true, 'SR20' => true, 'SR22' => true,
    'PC12' => true, 'TBM7' => true, 'TBM8' => true, 'TBM9' => true, 'M20P' => true, 'BE33' => true,
    'BE36' => true, 'BE58' => true,
];

const HELI_TYPES = [
    'EC35' => true, 'EC45' => true, 'EC55' => true, 'AS50' => true, 'AS55' => true, 'B407' => true,
    'B412' => true, 'B429' => true, 'AW39' => true, 'A139' => true, 'S76' => true, 'R44' => true,
    'H135' => true, 'H145' => true,
];

function infer_size_class(?string $typeCode, ?string $category): string
{
    $code = strtoupper(trim((string)$typeCode));
    if (isset(HELI_TYPES[$code]) || $category === 'A7') {
        return 'helicopter';
    }
    if ($category === 'C1' || $category === 'C2') {
        return 'ground-vehicle';
    }
    if (isset(WIDEBODY_TYPES[$code]) || $category === 'A5') {
        return 'widebody';
    }
    if (isset(REGIONAL_TYPES[$code]) || $category === 'A2') {
        return 'regional';
    }
    if (isset(LIGHT_TYPES[$code])) {
        return 'light';
    }
    if ($category === 'A1') {
        return 'regional';
    }
    return 'narrowbody';
}

function infer_airline(string $callsign): array
{
    $clean = strtoupper(trim($callsign));
    $prefix = substr($clean, 0, 3);
    if ($prefix !== '' && isset(AIRLINE_PREFIXES[$prefix])) {
        return AIRLINE_PREFIXES[$prefix];
    }
    return [
        'name' => $clean !== '' ? 'Operador Privado / Comercial' : 'Tráfico VFR/IFR',
        'color' => '#38BDF8',
    ];
}

function haversine_nm_and_bearing(float $lat1, float $lon1, float $lat2, float $lon2): array
{
    $toRad = M_PI / 180.0;
    $dLat = ($lat2 - $lat1) * $toRad;
    $dLon = ($lon2 - $lon1) * $toRad;
    $rLat1 = $lat1 * $toRad;
    $rLat2 = $lat2 * $toRad;

    $a = sin($dLat / 2.0) ** 2 + cos($rLat1) * cos($rLat2) * sin($dLon / 2.0) ** 2;
    $c = 2.0 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));
    $distanceNm = round(3440.065 * $c, 1);

    $y = sin($dLon) * cos($rLat2);
    $x = cos($rLat1) * sin($rLat2) - sin($rLat1) * cos($rLat2) * cos($dLon);
    $bearingDeg = (int)round(fmod((atan2($y, $x) * 180.0 / M_PI) + 360.0, 360.0));

    return ['distanceNm' => $distanceNm, 'bearingDeg' => $bearingDeg];
}

function infer_numeric_iata_fallback(string $callsign): ?string
{
    $clean = strtoupper(trim($callsign));
    if (preg_match('/^([A-Z]{3})0*([1-9][0-9]{0,3})$/', $clean, $m) === 1) {
        $meta = AIRLINE_PREFIXES[$m[1]] ?? null;
        if ($meta && isset($meta['iata'])) {
            return $meta['iata'] . $m[2];
        }
    }
    return null;
}

function is_synthetic_alphanumeric_iata(string $iataCode, string $icaoCallsign): bool
{
    $cleanIata = strtoupper(trim($iataCode));
    $cleanIcao = strtoupper(trim($icaoCallsign));
    return preg_match('/^[A-Z0-9]{2}\d+[A-Z]+$/', $cleanIata) === 1
        && preg_match('/^[A-Z]{3}\d+[A-Z]+$/', $cleanIcao) === 1;
}

function http_request(
    string $url,
    int $timeoutMs = 5000,
    array $headers = [],
    string $method = 'GET',
    ?string $body = null
): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 3,
        CURLOPT_TIMEOUT_MS => $timeoutMs,
        CURLOPT_CONNECTTIMEOUT_MS => min($timeoutMs, 3000),
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_USERAGENT => 'OpenRadar3D/1.0 (https://openradar3d.com; Open Source ADS-B Viewer)',
    ]);
    if ($method === 'POST') {
        curl_setopt($ch, CURLOPT_POST, true);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
    }

    $resp = curl_exec($ch);
    $errno = curl_errno($ch);
    $error = curl_error($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return [
        'ok' => $errno === 0 && $status >= 200 && $status < 300 && is_string($resp),
        'status' => $status,
        'errno' => $errno,
        'error' => $error,
        'body' => is_string($resp) ? $resp : '',
    ];
}

function resolve_opensky_credentials(): array
{
    $cid = get_cfg('OPENSKY_CLIENT_ID');
    $csec = get_cfg('OPENSKY_CLIENT_SECRET');
    if ($cid !== '' && $csec !== '') {
        return ['mode' => 'oauth2', 'clientId' => $cid, 'clientSecret' => $csec];
    }

    $rawKey = get_cfg('OPENSKY_API_KEY');
    if ($rawKey !== '') {
        if ($rawKey[0] === '{') {
            $parsed = json_decode($rawKey, true);
            if (is_array($parsed)) {
                $pId = trim((string)($parsed['clientId'] ?? $parsed['client_id'] ?? ''));
                $pSec = trim((string)($parsed['clientSecret'] ?? $parsed['client_secret'] ?? ''));
                if ($pId !== '' && $pSec !== '') {
                    return ['mode' => 'oauth2', 'clientId' => $pId, 'clientSecret' => $pSec];
                }
            }
        }
        $colon = strpos($rawKey, ':');
        if ($colon !== false && $colon > 0 && strpos($rawKey, 'Bearer ') !== 0 && strpos($rawKey, '.') === false) {
            $pId = trim(substr($rawKey, 0, $colon));
            $pSec = trim(substr($rawKey, $colon + 1));
            if ($pId !== '' && $pSec !== '') {
                return ['mode' => 'oauth2', 'clientId' => $pId, 'clientSecret' => $pSec];
            }
        }
        return ['mode' => 'token', 'bearerToken' => $rawKey];
    }

    $user = get_cfg('OPENSKY_USERNAME');
    $pass = get_cfg('OPENSKY_PASSWORD');
    if ($user !== '' && $pass !== '') {
        return ['mode' => 'basic', 'username' => $user, 'password' => $pass];
    }

    return ['mode' => 'anonymous'];
}

function get_validated_opensky_bases(): array
{
    $defaults = [
        'apiBase' => 'https://opensky-network.org',
        'authBase' => 'https://auth.opensky-network.org',
    ];
    $proxy = get_cfg('OPENSKY_PROXY_URL');
    if ($proxy === '') {
        return $defaults;
    }
    $parts = @parse_url($proxy);
    if (!is_array($parts) || !isset($parts['scheme'], $parts['host'])) {
        return $defaults;
    }
    $scheme = strtolower($parts['scheme']);
    if ($scheme !== 'https' && $scheme !== 'http') {
        return $defaults;
    }
    $host = strtolower($parts['host']);
    if (
        $host === 'localhost' ||
        $host === '127.0.0.1' ||
        $host === '169.254.169.254' ||
        strpos($host, '10.') === 0 ||
        strpos($host, '192.168.') === 0 ||
        preg_match('/^172\.(1[6-9]|2\d|3[0-1])\./', $host) === 1
    ) {
        return $defaults;
    }
    $portPart = isset($parts['port']) ? ':' . (int)$parts['port'] : '';
    $origin = $scheme . '://' . $parts['host'] . $portPart;
    return ['apiBase' => $origin, 'authBase' => $origin];
}

function get_opensky_auth_header(bool $forceRefresh = false): ?string
{
    $creds = resolve_opensky_credentials();
    $bases = get_validated_opensky_bases();

    if ($creds['mode'] === 'oauth2') {
        if (!$forceRefresh) {
            $cached = cache_get('opensky_oauth_token', 1740);
            if ($cached && isset($cached['token'], $cached['expiresAt']) && (int)$cached['expiresAt'] > time()) {
                return 'Bearer ' . $cached['token'];
            }
        }
        $body = http_build_query([
            'grant_type' => 'client_credentials',
            'client_id' => $creds['clientId'],
            'client_secret' => $creds['clientSecret'],
        ]);
        $res = http_request(
            $bases['authBase'] . '/auth/realms/opensky-network/protocol/openid-connect/token',
            3200,
            ['Content-Type: application/x-www-form-urlencoded', 'Accept: application/json'],
            'POST',
            $body
        );
        if (!$res['ok']) {
            if ($res['errno'] === CURLE_OPERATION_TIMEDOUT) {
                throw new RuntimeException('OPENSKY_TIMEOUT');
            }
            throw new RuntimeException('OPENSKY_OAUTH_' . $res['status']);
        }
        $json = json_decode($res['body'], true);
        if (!is_array($json) || empty($json['access_token'])) {
            throw new RuntimeException('OPENSKY_OAUTH_NO_TOKEN');
        }
        $expiresIn = isset($json['expires_in']) && is_numeric($json['expires_in']) ? (int)$json['expires_in'] : 1800;
        cache_set('opensky_oauth_token', [
            'token' => (string)$json['access_token'],
            'expiresAt' => time() + max(60, $expiresIn - 60),
        ]);
        return 'Bearer ' . (string)$json['access_token'];
    }

    if ($creds['mode'] === 'token') {
        $tok = $creds['bearerToken'];
        return strpos($tok, 'Bearer ') === 0 ? $tok : 'Bearer ' . $tok;
    }

    if ($creds['mode'] === 'basic') {
        return 'Basic ' . base64_encode($creds['username'] . ':' . $creds['password']);
    }

    return null;
}

function fetch_from_adsb_v2(string $url, string $provider, array $airport): array
{
    $res = http_request($url, 5500, ['Accept: application/json']);
    if (!$res['ok']) {
        if ($res['errno'] === CURLE_OPERATION_TIMEDOUT) {
            throw new RuntimeException(strtoupper($provider) . '_TIMEOUT');
        }
        throw new RuntimeException(strtoupper($provider) . '_HTTP_' . $res['status']);
    }

    $data = json_decode($res['body'], true);
    if (!is_array($data)) {
        throw new RuntimeException(strtoupper($provider) . '_INVALID_PAYLOAD');
    }

    $rows = null;
    if (isset($data['aircraft']) && is_array($data['aircraft'])) {
        $rows = $data['aircraft'];
    } elseif (isset($data['ac']) && is_array($data['ac'])) {
        $rows = $data['ac'];
    }
    if ($rows === null) {
        throw new RuntimeException(strtoupper($provider) . '_INVALID_PAYLOAD');
    }

    $elevFt = (int)$airport['elevationFt'];
    $apLat = (float)$airport['lat'];
    $apLon = (float)$airport['lon'];

    $result = [];
    foreach ($rows as $row) {
        if (!is_array($row)) {
            continue;
        }
        $lat = $row['lat'] ?? null;
        $lon = $row['lon'] ?? null;
        if ((!is_int($lat) && !is_float($lat)) || (!is_int($lon) && !is_float($lon))) {
            continue;
        }

        $hex = strtoupper(trim((string)($row['hex'] ?? '')));
        $rawFlight = isset($row['flight']) && is_string($row['flight']) ? trim($row['flight']) : '';
        $rawReg = isset($row['r']) && is_string($row['r']) ? trim($row['r']) : '';
        $callsign = $rawFlight !== '' ? $rawFlight : ($rawReg !== '' ? $rawReg : ($hex !== '' ? $hex : 'N/A'));
        $airline = infer_airline($callsign);

        $rawAlt = $row['alt_baro'] ?? null;
        $gsRaw = isset($row['gs']) && is_numeric($row['gs']) ? (float)$row['gs'] : 0.0;
        $onGround = $rawAlt === 'ground'
            || (is_numeric($rawAlt) && (float)$rawAlt <= $elevFt + 55 && $gsRaw < 55);

        if ($rawAlt === 'ground') {
            $altFt = $elevFt;
        } elseif (is_numeric($rawAlt)) {
            $altFt = (int)round((float)$rawAlt);
        } elseif (isset($row['alt_geom']) && is_numeric($row['alt_geom'])) {
            $altFt = (int)round((float)$row['alt_geom']);
        } else {
            $altFt = $elevFt;
        }

        $agl = $onGround ? 0 : max(0, $altFt - $elevFt);
        $typeCode = !empty($row['t']) ? (string)$row['t'] : null;
        $category = !empty($row['category']) ? (string)$row['category'] : null;

        if (isset($row['true_heading']) && is_numeric($row['true_heading'])) {
            $heading = (float)$row['true_heading'];
        } elseif (isset($row['mag_heading']) && is_numeric($row['mag_heading'])) {
            $heading = (float)$row['mag_heading'];
        } elseif (isset($row['track']) && is_numeric($row['track'])) {
            $heading = (float)$row['track'];
        } else {
            $heading = 0.0;
        }

        $track = isset($row['track']) && is_numeric($row['track']) ? (float)$row['track'] : $heading;
        $geo = haversine_nm_and_bearing($apLat, $apLon, (float)$lat, (float)$lon);

        $vrate = 0;
        if (isset($row['baro_rate']) && is_numeric($row['baro_rate'])) {
            $vrate = (int)round((float)$row['baro_rate']);
        } elseif (isset($row['geom_rate']) && is_numeric($row['geom_rate'])) {
            $vrate = (int)round((float)$row['geom_rate']);
        }

        $result[] = [
            'id' => $hex !== '' ? $hex : $callsign,
            'hex' => $hex,
            'callsign' => $callsign,
            'flightNumber' => null,
            'registration' => !empty($row['r']) ? (string)$row['r'] : null,
            'aircraftType' => $typeCode,
            'sizeClass' => infer_size_class($typeCode, $category),
            'airlineName' => $airline['name'],
            'airlineColor' => $airline['color'],
            'origin' => null,
            'destination' => null,
            'lat' => (float)$lat,
            'lon' => (float)$lon,
            'altitudeFt' => $altFt,
            'altitudeAglFt' => $agl,
            'onGround' => $onGround,
            'groundSpeedKt' => (int)round($gsRaw),
            'iasKt' => isset($row['ias']) && is_numeric($row['ias']) ? (int)round((float)$row['ias']) : null,
            'tasKt' => isset($row['tas']) && is_numeric($row['tas']) ? (int)round((float)$row['tas']) : null,
            'mach' => isset($row['mach']) && is_numeric($row['mach']) ? round((float)$row['mach'], 2) : null,
            'headingDeg' => fmod(fmod($heading, 360.0) + 360.0, 360.0),
            'trackDeg' => fmod(fmod($track, 360.0) + 360.0, 360.0),
            'verticalRateFpm' => $vrate,
            'rollDeg' => isset($row['roll']) && is_numeric($row['roll']) ? round((float)$row['roll'], 1) : 0,
            'squawk' => !empty($row['squawk']) ? (string)$row['squawk'] : null,
            'oatC' => isset($row['oat']) && is_numeric($row['oat']) ? (int)round((float)$row['oat']) : null,
            'windDirDeg' => isset($row['wd']) && is_numeric($row['wd']) ? (int)round((float)$row['wd']) : null,
            'windSpeedKt' => isset($row['ws']) && is_numeric($row['ws']) ? (int)round((float)$row['ws']) : null,
            'navAltitudeFt' => isset($row['nav_altitude_mcp']) && is_numeric($row['nav_altitude_mcp'])
                ? (int)round((float)$row['nav_altitude_mcp'])
                : null,
            'distanceNm' => $geo['distanceNm'],
            'bearingDeg' => $geo['bearingDeg'],
            'seenSec' => isset($row['seen_pos']) && is_numeric($row['seen_pos']) ? round((float)$row['seen_pos'], 1) : 0,
            'provider' => $provider,
        ];
    }

    return $result;
}

function fetch_from_opensky(int $radiusNm, array $airport): array
{
    $apLat = (float)$airport['lat'];
    $apLon = (float)$airport['lon'];
    $elevFt = (int)$airport['elevationFt'];
    $degLat = $radiusNm / 60.0;
    $degLon = $radiusNm / (60.0 * cos($apLat * M_PI / 180.0));
    $lamin = number_format($apLat - $degLat, 4, '.', '');
    $lamax = number_format($apLat + $degLat, 4, '.', '');
    $lomin = number_format($apLon - $degLon, 4, '.', '');
    $lomax = number_format($apLon + $degLon, 4, '.', '');

    $bases = get_validated_opensky_bases();
    $url = "{$bases['apiBase']}/api/states/all?lamin={$lamin}&lomin={$lomin}&lamax={$lamax}&lomax={$lomax}";

    $authHeader = get_opensky_auth_header(false);
    $headers = ['Accept: application/json'];
    if ($authHeader !== null) {
        $headers[] = 'Authorization: ' . $authHeader;
    }

    $res = http_request($url, 3500, $headers);
    $creds = resolve_opensky_credentials();
    if ($res['status'] === 401 && $creds['mode'] === 'oauth2') {
        $authHeader = get_opensky_auth_header(true);
        if ($authHeader !== null) {
            $res = http_request($url, 3500, ['Accept: application/json', 'Authorization: ' . $authHeader]);
        }
    }

    if (!$res['ok']) {
        if ($res['errno'] === CURLE_OPERATION_TIMEDOUT) {
            throw new RuntimeException('OPENSKY_TIMEOUT');
        }
        throw new RuntimeException('OPENSKY_HTTP_' . $res['status']);
    }

    $data = json_decode($res['body'], true);
    $rows = is_array($data['states'] ?? null) ? $data['states'] : [];
    $result = [];

    foreach ($rows as $s) {
        if (!is_array($s)) {
            continue;
        }
        $lon = $s[5] ?? null;
        $lat = $s[6] ?? null;
        if ((!is_int($lat) && !is_float($lat)) || (!is_int($lon) && !is_float($lon))) {
            continue;
        }
        $hex = strtoupper(trim((string)($s[0] ?? '')));
        $callsign = trim((string)($s[1] ?? ($hex !== '' ? $hex : 'N/A')));
        if ($callsign === '') {
            $callsign = $hex !== '' ? $hex : 'N/A';
        }
        $airline = infer_airline($callsign);
        $onGround = (bool)($s[8] ?? false);
        $defaultMeters = $elevFt * 0.3048;
        $baroMeters = is_numeric($s[7] ?? null)
            ? (float)$s[7]
            : (is_numeric($s[13] ?? null) ? (float)$s[13] : $defaultMeters);
        $altFt = $onGround ? $elevFt : (int)round($baroMeters * 3.28084);
        $agl = $onGround ? 0 : max(0, $altFt - $elevFt);
        $velocityMs = is_numeric($s[9] ?? null) ? (float)$s[9] : 0.0;
        $heading = is_numeric($s[10] ?? null) ? (float)$s[10] : 0.0;
        $verticalMs = is_numeric($s[11] ?? null) ? (float)$s[11] : 0.0;
        $geo = haversine_nm_and_bearing($apLat, $apLon, (float)$lat, (float)$lon);

        $result[] = [
            'id' => $hex !== '' ? $hex : $callsign,
            'hex' => $hex,
            'callsign' => $callsign,
            'flightNumber' => null,
            'registration' => null,
            'aircraftType' => null,
            'sizeClass' => 'narrowbody',
            'airlineName' => $airline['name'],
            'airlineColor' => $airline['color'],
            'origin' => null,
            'destination' => null,
            'lat' => (float)$lat,
            'lon' => (float)$lon,
            'altitudeFt' => $altFt,
            'altitudeAglFt' => $agl,
            'onGround' => $onGround,
            'groundSpeedKt' => (int)round($velocityMs * 1.94384),
            'iasKt' => null,
            'tasKt' => null,
            'mach' => null,
            'headingDeg' => fmod(fmod($heading, 360.0) + 360.0, 360.0),
            'trackDeg' => fmod(fmod($heading, 360.0) + 360.0, 360.0),
            'verticalRateFpm' => (int)round($verticalMs * 196.85),
            'rollDeg' => 0,
            'squawk' => !empty($s[14]) ? (string)$s[14] : null,
            'oatC' => null,
            'windDirDeg' => null,
            'windSpeedKt' => null,
            'navAltitudeFt' => null,
            'distanceNm' => $geo['distanceNm'],
            'bearingDeg' => $geo['bearingDeg'],
            'seenSec' => 0,
            'provider' => 'opensky',
        ];
    }

    return $result;
}

function multi_fetch_json(array $requests): array
{
    if (empty($requests)) {
        return [];
    }
    $mh = curl_multi_init();
    $handles = [];
    foreach ($requests as $key => $url) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT_MS => 2200,
            CURLOPT_CONNECTTIMEOUT_MS => 1500,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_USERAGENT => 'OpenRadar3D/1.0 (https://openradar3d.com; Open Source ADS-B Viewer)',
        ]);
        curl_multi_add_handle($mh, $ch);
        $handles[$key] = $ch;
    }

    do {
        $status = curl_multi_exec($mh, $active);
        if ($active) {
            curl_multi_select($mh, 0.2);
        }
    } while ($active && $status === CURLM_OK);

    $results = [];
    foreach ($handles as $key => $ch) {
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $raw = curl_multi_getcontent($ch);
        $results[$key] = ($httpCode >= 200 && $httpCode < 300 && is_string($raw))
            ? json_decode($raw, true)
            : null;
        curl_multi_remove_handle($mh, $ch);
        curl_close($ch);
    }
    curl_multi_close($mh);
    return $results;
}

function enrich_open_flights_metadata(array &$flights): void
{
    $pendingHex = [];
    $pendingRoutes = [];

    foreach ($flights as &$f) {
        $cleanHex = strtoupper(trim((string)$f['hex']));
        $cleanCs = strtoupper(trim((string)$f['callsign']));

        if (strlen($cleanHex) === 6 && ($f['aircraftType'] === null || $f['registration'] === null)) {
            $cachedHex = cache_get('hex:' . $cleanHex, 7200);
            if ($cachedHex !== null) {
                if ($f['aircraftType'] === null && !empty($cachedHex['aircraftType'])) {
                    $f['aircraftType'] = (string)$cachedHex['aircraftType'];
                    $f['sizeClass'] = infer_size_class($f['aircraftType'], null);
                }
                if ($f['registration'] === null && !empty($cachedHex['registration'])) {
                    $f['registration'] = (string)$cachedHex['registration'];
                }
            } elseif (!isset($pendingHex[$cleanHex]) && count($pendingHex) < 6) {
                $pendingHex[$cleanHex] = 'https://hexdb.io/api/v1/aircraft/' . rawurlencode($cleanHex);
            }
        }

        if (strlen($cleanCs) >= 4 && preg_match('/^[A-Z]{3}[0-9A-Z]{1,5}$/', $cleanCs) === 1) {
            $cachedRoute = cache_get('route:' . $cleanCs, 900);
            if ($cachedRoute !== null) {
                if ($f['flightNumber'] === null && !empty($cachedRoute['callsignIata'])) {
                    $f['flightNumber'] = (string)$cachedRoute['callsignIata'];
                }
                if ($f['origin'] === null && !empty($cachedRoute['originIata'])) {
                    $f['origin'] = (string)$cachedRoute['originIata'];
                }
                if ($f['destination'] === null && !empty($cachedRoute['destinationIata'])) {
                    $f['destination'] = (string)$cachedRoute['destinationIata'];
                }
            } elseif (!isset($pendingRoutes[$cleanCs]) && count($pendingRoutes) < 5) {
                $pendingRoutes[$cleanCs] = 'https://api.adsbdb.com/v0/callsign/' . rawurlencode($cleanCs);
            }
        }
    }
    unset($f);

    $reqs = [];
    foreach ($pendingHex as $hex => $url) {
        $reqs['hex:' . $hex] = $url;
    }
    foreach ($pendingRoutes as $cs => $url) {
        $reqs['route:' . $cs] = $url;
    }

    if (!empty($reqs)) {
        $responses = multi_fetch_json($reqs);
        foreach ($pendingHex as $hex => $_url) {
            $json = $responses['hex:' . $hex] ?? null;
            if (is_array($json)) {
                $type = !empty($json['ICAOTypeCode']) ? strtoupper(trim((string)$json['ICAOTypeCode'])) : null;
                $reg = !empty($json['Registration']) ? strtoupper(trim((string)$json['Registration'])) : null;
                cache_set('hex:' . $hex, ['aircraftType' => $type, 'registration' => $reg]);
            } else {
                cache_set('hex:' . $hex, ['aircraftType' => null, 'registration' => null]);
            }
        }
        foreach ($pendingRoutes as $cs => $_url) {
            $json = $responses['route:' . $cs] ?? null;
            $fr = $json['response']['flightroute'] ?? null;
            if (is_array($fr)) {
                $rawIata = !empty($fr['callsign_iata']) ? strtoupper(trim((string)$fr['callsign_iata'])) : null;
                $callsignIata = ($rawIata !== null && !is_synthetic_alphanumeric_iata($rawIata, $cs)) ? $rawIata : null;
                $origIata = !empty($fr['origin']['iata_code']) ? strtoupper(trim((string)$fr['origin']['iata_code'])) : null;
                $destIata = !empty($fr['destination']['iata_code']) ? strtoupper(trim((string)$fr['destination']['iata_code'])) : null;
                cache_set('route:' . $cs, [
                    'callsignIata' => $callsignIata,
                    'originIata' => $origIata,
                    'destinationIata' => $destIata,
                ]);
            } else {
                cache_set('route:' . $cs, [
                    'callsignIata' => null,
                    'originIata' => null,
                    'destinationIata' => null,
                ]);
            }
        }
    }

    foreach ($flights as &$f) {
        $cleanHex = strtoupper(trim((string)$f['hex']));
        $cleanCs = strtoupper(trim((string)$f['callsign']));

        $hexMeta = strlen($cleanHex) === 6 ? cache_get('hex:' . $cleanHex, 7200) : null;
        if ($hexMeta !== null) {
            if ($f['aircraftType'] === null && !empty($hexMeta['aircraftType'])) {
                $f['aircraftType'] = (string)$hexMeta['aircraftType'];
                $f['sizeClass'] = infer_size_class($f['aircraftType'], null);
            }
            if ($f['registration'] === null && !empty($hexMeta['registration'])) {
                $f['registration'] = (string)$hexMeta['registration'];
            }
        }

        $routeMeta = strlen($cleanCs) >= 4 ? cache_get('route:' . $cleanCs, 900) : null;
        if ($routeMeta !== null) {
            if ($f['flightNumber'] === null && !empty($routeMeta['callsignIata'])) {
                $f['flightNumber'] = (string)$routeMeta['callsignIata'];
            }
            if ($f['origin'] === null && !empty($routeMeta['originIata'])) {
                $f['origin'] = (string)$routeMeta['originIata'];
            }
            if ($f['destination'] === null && !empty($routeMeta['destinationIata'])) {
                $f['destination'] = (string)$routeMeta['destinationIata'];
            }
        }

        if ($f['flightNumber'] === null) {
            $f['flightNumber'] = infer_numeric_iata_fallback($cleanCs);
        }
    }
    unset($f);
}

function classify_provider_failure(string $provider, string $message): array
{
    if ($provider === 'opensky') {
        if (strpos($message, 'TIMEOUT') !== false) {
            return [
                'cooldownSec' => 45,
                'reason' => 'OpenSky Network no respondió a tiempo desde el servidor OVH.',
            ];
        }
        if (strpos($message, '401') !== false || strpos($message, '403') !== false) {
            return [
                'cooldownSec' => 25,
                'reason' => 'OpenSky Network rechazó la autenticación (401/403); revisa config.php.',
            ];
        }
        if (strpos($message, '429') !== false) {
            return [
                'cooldownSec' => 30,
                'reason' => 'OpenSky Network alcanzó el límite de créditos/peticiones (429).',
            ];
        }
        return ['cooldownSec' => 20, 'reason' => 'OpenSky Network no disponible temporalmente.'];
    }

    if (strpos($message, '429') !== false) {
        return ['cooldownSec' => 12, 'reason' => "{$provider} alcanzó temporalmente el límite de peticiones."];
    }
    if (strpos($message, '403') !== false) {
        return ['cooldownSec' => 45, 'reason' => "{$provider} restringió el acceso desde esta IP de servidor."];
    }
    return ['cooldownSec' => 10, 'reason' => "{$provider} temporalmente no disponible."];
}

function call_provider(string $provider, int $radiusNm, array $airport): array
{
    $lat = (float)$airport['lat'];
    $lon = (float)$airport['lon'];
    if ($provider === 'opensky') {
        return fetch_from_opensky($radiusNm, $airport);
    }
    if ($provider === 'adsb-lol') {
        return fetch_from_adsb_v2(
            'https://api.adsb.lol/v2/lat/' . $lat . '/lon/' . $lon . '/dist/' . $radiusNm,
            'adsb-lol',
            $airport
        );
    }
    if ($provider === 'adsb-fi') {
        return fetch_from_adsb_v2(
            'https://opendata.adsb.fi/api/v2/lat/' . $lat . '/lon/' . $lon . '/dist/' . $radiusNm,
            'adsb-fi',
            $airport
        );
    }
    if ($provider === 'airplanes-live') {
        return fetch_from_adsb_v2(
            'https://api.airplanes.live/v2/point/' . $lat . '/' . $lon . '/' . $radiusNm,
            'airplanes-live',
            $airport
        );
    }
    throw new RuntimeException('UNKNOWN_PROVIDER');
}

function fetch_with_open_fallback(array $order, int $radiusNm, string $requestedSource, array $airport): array
{
    $lastError = null;
    $primaryReason = null;

    foreach ($order as $provider) {
        $cooldown = get_cooldown($provider);
        if ($cooldown !== null) {
            if ($requestedSource === $provider && $primaryReason === null) {
                $primaryReason = $cooldown['reason'];
            }
            continue;
        }

        try {
            $flights = call_provider($provider, $radiusNm, $airport);
            clear_cooldown($provider);
            return [
                'flights' => $flights,
                'provider' => $provider,
                'primaryReason' => $primaryReason,
            ];
        } catch (Throwable $e) {
            $lastError = $e;
            $failure = classify_provider_failure($provider, $e->getMessage());
            set_cooldown($provider, $failure['cooldownSec'], $failure['reason']);
            if ($requestedSource === $provider && $primaryReason === null) {
                $primaryReason = $failure['reason'];
            }
        }
    }

    foreach (['adsb-fi', 'adsb-lol'] as $provider) {
        try {
            return [
                'flights' => call_provider($provider, $radiusNm, $airport),
                'provider' => $provider,
                'primaryReason' => $primaryReason,
            ];
        } catch (Throwable $e) {
            $lastError = $e;
        }
    }

    throw $lastError ?? new RuntimeException('ALL_OPEN_SOURCES_FAILED');
}

// Route resolution
$endpoint = '';
if (isset($_GET['endpoint']) && is_string($_GET['endpoint'])) {
    $endpoint = trim($_GET['endpoint'], '/');
} elseif (isset($_SERVER['REQUEST_URI'])) {
    $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if (is_string($path) && preg_match('#/api/([a-z0-9-]+)$#i', $path, $m) === 1) {
        $endpoint = strtolower($m[1]);
    }
}

if ($endpoint === 'sources') {
    $creds = resolve_opensky_credentials();
    send_json(200, [
        'openskyConfigured' => $creds['mode'] !== 'anonymous',
        'openskyAuthMode' => $creds['mode'],
        'adsbLolAvailable' => true,
        'adsbFiAvailable' => true,
        'airplanesLiveAvailable' => true,
    ]);
}

if ($endpoint === 'weather') {
    $rawCode = isset($_GET['icao']) && is_string($_GET['icao'])
        ? $_GET['icao']
        : (isset($_GET['airport']) && is_string($_GET['airport']) ? $_GET['airport'] : null);
    $airport = resolve_airport_preset($rawCode);
    $icao = $airport['icao'];

    $cached = cache_get('weather:' . $icao, 180);
    if ($cached !== null) {
        send_json(200, $cached);
    }

    $res = http_request(
        'https://aviationweather.gov/api/data/metar?ids=' . rawurlencode($icao) . '&format=json',
        5000,
        ['Accept: application/json']
    );
    if ($res['ok']) {
        $rows = json_decode($res['body'], true);
        $metar = (is_array($rows) && is_array($rows[0] ?? null)) ? $rows[0] : [];
        $payload = [
            'icao' => $icao,
            'rawMetar' => !empty($metar['rawOb']) ? (string)$metar['rawOb'] : null,
            'tempC' => is_numeric($metar['temp'] ?? null) ? (float)$metar['temp'] : null,
            'windDir' => isset($metar['wdir']) && $metar['wdir'] !== null
                ? (is_numeric($metar['wdir']) ? (int)$metar['wdir'] : (string)$metar['wdir'])
                : null,
            'windSpeedKt' => is_numeric($metar['wspd'] ?? null) ? (int)$metar['wspd'] : null,
            'visibilitySm' => is_numeric($metar['visib'] ?? null) ? (float)$metar['visib'] : null,
            'qnhHpa' => is_numeric($metar['altim'] ?? null) ? (float)$metar['altim'] : null,
            'conditions' => !empty($metar['wxString']) ? (string)$metar['wxString'] : null,
            'observedAt' => !empty($metar['reportTime']) ? (string)$metar['reportTime'] : null,
        ];
        cache_set('weather:' . $icao, $payload);
        send_json(200, $payload);
    }

    send_json(200, [
        'icao' => $icao,
        'rawMetar' => null,
        'tempC' => null,
        'windDir' => null,
        'windSpeedKt' => null,
        'visibilitySm' => null,
        'qnhHpa' => null,
        'conditions' => null,
        'observedAt' => null,
    ]);
}

if ($endpoint === 'flight-details') {
    $rawCallsign = strtoupper(trim((string)($_GET['callsign'] ?? '')));
    $rawHex = strtoupper(trim((string)($_GET['hex'] ?? '')));
    $rawType = strtoupper(trim((string)($_GET['type'] ?? '')));

    if (
        preg_match('/^[A-Z0-9]{0,12}$/', $rawCallsign) !== 1 ||
        preg_match('/^[A-F0-9]{0,8}$/', $rawHex) !== 1 ||
        preg_match('/^[A-Z0-9]{0,6}$/', $rawType) !== 1
    ) {
        send_json(400, ['error' => 'Parámetros de vuelo inválidos.']);
    }

    $cacheKey = "details:{$rawCallsign}:{$rawHex}:{$rawType}";
    $cached = cache_get($cacheKey, 600);
    if ($cached !== null) {
        send_json(200, $cached);
    }

    $cleanCallsign = preg_replace('/[^A-Z0-9]/', '', $rawCallsign);
    $cleanHex = preg_replace('/[^A-F0-9]/', '', $rawHex);
    $cachedRoute = $cleanCallsign !== '' ? cache_get('route:' . $cleanCallsign, 900) : null;
    $cachedHex = strlen($cleanHex) === 6 ? cache_get('hex:' . $cleanHex, 7200) : null;

    $airlineFallback = infer_airline($cleanCallsign);
    $callsignIata = ($cachedRoute['callsignIata'] ?? null) ?: infer_numeric_iata_fallback($cleanCallsign);
    $airlineName = $airlineFallback['name'];
    $airlineCountry = null;
    $manufacturer = null;
    $aircraftTypeCode = $rawType !== '' ? $rawType : ($cachedHex['aircraftType'] ?? null);
    $aircraftModel = $aircraftTypeCode !== null
        ? (ICAO_AIRCRAFT_MODELS[$aircraftTypeCode] ?? $aircraftTypeCode)
        : null;
    $registration = $cachedHex['registration'] ?? null;
    $registeredOwner = null;
    $origin = null;
    $destination = null;
    $detailSource = 'ADS-B abierto + Catálogo OACI';

    $reqs = [];
    if (strlen($cleanCallsign) >= 3) {
        $reqs['adsbdb'] = 'https://api.adsbdb.com/v0/callsign/' . rawurlencode($cleanCallsign);
    }
    if (strlen($cleanHex) === 6) {
        $reqs['hexdb'] = 'https://hexdb.io/api/v1/aircraft/' . rawurlencode($cleanHex);
    }
    $responses = multi_fetch_json($reqs);

    if (isset($responses['adsbdb']) && is_array($responses['adsbdb'])) {
        $fr = $responses['adsbdb']['response']['flightroute'] ?? null;
        if (is_array($fr)) {
            if (
                $callsignIata === null &&
                !empty($fr['callsign_iata']) &&
                !is_synthetic_alphanumeric_iata((string)$fr['callsign_iata'], $cleanCallsign)
            ) {
                $callsignIata = strtoupper(trim((string)$fr['callsign_iata']));
            }
            if (!empty($fr['airline']['name'])) {
                $airlineName = (string)$fr['airline']['name'];
            }
            if (!empty($fr['airline']['country'])) {
                $airlineCountry = (string)$fr['airline']['country'];
            }
            if (is_array($fr['origin'] ?? null)) {
                $o = $fr['origin'];
                $origin = [
                    'iata' => !empty($o['iata_code']) ? strtoupper((string)$o['iata_code']) : null,
                    'icao' => !empty($o['icao_code']) ? (string)$o['icao_code'] : null,
                    'name' => !empty($o['name']) ? (string)$o['name'] : null,
                    'city' => !empty($o['municipality']) ? (string)$o['municipality'] : null,
                    'country' => !empty($o['country_name']) ? (string)$o['country_name'] : null,
                ];
            }
            if (is_array($fr['destination'] ?? null)) {
                $d = $fr['destination'];
                $destination = [
                    'iata' => !empty($d['iata_code']) ? strtoupper((string)$d['iata_code']) : null,
                    'icao' => !empty($d['icao_code']) ? (string)$d['icao_code'] : null,
                    'name' => !empty($d['name']) ? (string)$d['name'] : null,
                    'city' => !empty($d['municipality']) ? (string)$d['municipality'] : null,
                    'country' => !empty($d['country_name']) ? (string)$d['country_name'] : null,
                ];
            }
            $detailSource = 'ADSBdb + HexDB';
        }
    }

    if (isset($responses['hexdb']) && is_array($responses['hexdb'])) {
        $h = $responses['hexdb'];
        if (!empty($h['Manufacturer'])) {
            $manufacturer = (string)$h['Manufacturer'];
        }
        if (!empty($h['Type'])) {
            $aircraftModel = (string)$h['Type'];
        }
        if (!empty($h['ICAOTypeCode']) && $aircraftTypeCode === null) {
            $aircraftTypeCode = (string)$h['ICAOTypeCode'];
        }
        if (!empty($h['Registration']) && $registration === null) {
            $registration = (string)$h['Registration'];
        }
        if (!empty($h['RegisteredOwners'])) {
            $registeredOwner = (string)$h['RegisteredOwners'];
        }
    }

    if ($origin === null && $destination === null && strlen($cleanCallsign) >= 3) {
        $fallbackRes = http_request(
            'https://hexdb.io/api/v1/route/icao/' . rawurlencode($cleanCallsign),
            3000,
            ['Accept: application/json']
        );
        if ($fallbackRes['ok']) {
            $rJson = json_decode($fallbackRes['body'], true);
            if (!empty($rJson['route']) && strpos((string)$rJson['route'], '-') !== false) {
                [$origCode, $destCode] = explode('-', (string)$rJson['route'], 2);
                $origin = ['iata' => null, 'icao' => $origCode ?: null, 'name' => null, 'city' => null, 'country' => null];
                $destination = ['iata' => null, 'icao' => $destCode ?: null, 'name' => null, 'city' => null, 'country' => null];
            }
        }
    }

    $payload = [
        'callsign' => $cleanCallsign,
        'callsignIata' => $callsignIata,
        'hex' => $cleanHex,
        'airlineName' => $airlineName,
        'airlineCountry' => $airlineCountry,
        'manufacturer' => $manufacturer,
        'aircraftModel' => $aircraftModel,
        'aircraftTypeCode' => $aircraftTypeCode,
        'registration' => $registration,
        'registeredOwner' => $registeredOwner,
        'origin' => $origin,
        'destination' => $destination,
        'detailSource' => $detailSource,
    ];
    cache_set($cacheKey, $payload);
    send_json(200, $payload);
}

if ($endpoint === 'flights') {
    $rawAirport = isset($_GET['airport']) && is_string($_GET['airport']) ? $_GET['airport'] : null;
    $airport = resolve_airport_preset($rawAirport);

    $validSources = ['auto', 'adsb-lol', 'opensky', 'adsb-fi', 'airplanes-live'];
    $rawSource = isset($_GET['source']) && is_string($_GET['source']) ? $_GET['source'] : 'auto';
    $source = in_array($rawSource, $validSources, true) ? $rawSource : 'auto';

    $rawRadius = isset($_GET['radius']) && is_numeric($_GET['radius']) ? (int)round((float)$_GET['radius']) : 28;
    $radiusNm = min(60, max(5, $rawRadius));

    $cacheKey = "flights:{$airport['icao']}:{$source}:{$radiusNm}";
    $cached = cache_get($cacheKey, 3);
    if ($cached !== null) {
        send_json(200, $cached);
    }

    $creds = resolve_opensky_credentials();
    $openSkyConfigured = $creds['mode'] !== 'anonymous';

    $orderBySource = [
        'auto' => $openSkyConfigured
            ? ['opensky', 'adsb-lol', 'adsb-fi', 'airplanes-live']
            : ['adsb-lol', 'adsb-fi', 'airplanes-live', 'opensky'],
        'opensky' => ['opensky', 'adsb-lol', 'adsb-fi', 'airplanes-live'],
        'adsb-lol' => ['adsb-lol', 'adsb-fi', 'airplanes-live', 'opensky'],
        'adsb-fi' => ['adsb-fi', 'adsb-lol', 'airplanes-live', 'opensky'],
        'airplanes-live' => ['airplanes-live', 'adsb-lol', 'adsb-fi', 'opensky'],
    ];

    try {
        $result = fetch_with_open_fallback($orderBySource[$source], $radiusNm, $source, $airport);
        $flights = $result['flights'];
        $activeProvider = $result['provider'];
        $fallbackNotice = null;

        if ($source !== 'auto' && $activeProvider !== $source) {
            $providerNames = [
                'adsb-lol' => 'adsb.lol (ODbL 1.0)',
                'opensky' => 'OpenSky Network',
                'adsb-fi' => 'adsb.fi Open Data',
                'airplanes-live' => 'airplanes.live',
            ];
            $fallbackNotice = $result['primaryReason']
                ? $result['primaryReason'] . ' Mostrando ' . $providerNames[$activeProvider] . '.'
                : 'Fuente solicitada no disponible; mostrando datos de ' . $providerNames[$activeProvider] . '.';
        }
    } catch (Throwable $e) {
        send_json(502, [
            'error' => 'No se pudo obtener la telemetría de tráfico aéreo en este momento.',
        ]);
    }

    enrich_open_flights_metadata($flights);
    usort($flights, static fn (array $a, array $b): int => $a['distanceNm'] <=> $b['distanceNm']);

    $payload = [
        'flights' => $flights,
        'activeProvider' => $activeProvider,
        'requestedSource' => $source,
        'fallbackNotice' => $fallbackNotice,
        'timestamp' => gmdate('c'),
        'airport' => [
            'icao' => $airport['icao'],
            'iata' => $airport['iata'],
            'name' => $airport['name'],
            'lat' => $airport['lat'],
            'lon' => $airport['lon'],
            'elevationFt' => $airport['elevationFt'],
        ],
    ];

    cache_set($cacheKey, $payload);
    send_json(200, $payload);
}

send_json(404, ['error' => 'Endpoint API no encontrado.']);
