import {
  BARAJAS_RUNWAYS,
  CAMERA_PRESETS,
  latLonToXZ,
  type CameraPresetConfig,
  type RunwaySpec,
} from '../three/coordinates.ts';

export interface AirportSpec {
  icao: string;
  iata: string;
  subdomain: string;
  name: string;
  shortName: string;
  city: string;
  country: string;
  region: 'España' | 'Europa' | 'América';
  lat: number;
  lon: number;
  elevationFt: number;
  sceneType: 'full-3d' | 'procedural-3d';
  terminalLabel: string;
  terminalCenterLatLon: [number, number];
  towerLatLon: [number, number];
  runways: RunwaySpec[];
  defaultRadiusNm: number;
}

export const AIRPORTS: AirportSpec[] = [
  {
    icao: 'LEMD',
    iata: 'MAD',
    subdomain: 'mad',
    name: 'Aeropuerto Adolfo Suárez Madrid-Barajas',
    shortName: 'Madrid-Barajas',
    city: 'Madrid',
    country: 'España',
    region: 'España',
    lat: 40.488,
    lon: -3.567,
    elevationFt: 2001,
    sceneType: 'full-3d',
    terminalLabel: 'T1 · T2 · T3 · T4 · T4S',
    terminalCenterLatLon: [40.4914, -3.5916],
    towerLatLon: [40.4917, -3.5692],
    runways: BARAJAS_RUNWAYS,
    defaultRadiusNm: 28,
  },
  {
    icao: 'LEBL',
    iata: 'BCN',
    subdomain: 'bcn',
    name: 'Aeropuerto Josep Tarradellas Barcelona-El Prat',
    shortName: 'Barcelona-El Prat',
    city: 'Barcelona',
    country: 'España',
    region: 'España',
    lat: 41.2974,
    lon: 2.0833,
    elevationFt: 14,
    sceneType: 'procedural-3d',
    terminalLabel: 'Terminal T1 · Terminal T2',
    terminalCenterLatLon: [41.2896, 2.0736],
    towerLatLon: [41.2932, 2.0805],
    defaultRadiusNm: 28,
    runways: [
      {
        id: '06L-24R',
        labelA: '06L',
        labelB: '24R',
        startLat: 41.29484,
        startLon: 2.07194,
        endLat: 41.30573,
        endLon: 2.10372,
        widthMeters: 60,
      },
      {
        id: '06R-24L',
        labelA: '06R',
        labelB: '24L',
        startLat: 41.28231,
        startLon: 2.07434,
        endLat: 41.29222,
        endLon: 2.10327,
        widthMeters: 60,
      },
      {
        id: '02-20',
        labelA: '02',
        labelB: '20',
        startLat: 41.28776,
        startLon: 2.08483,
        endLat: 41.30929,
        endLon: 2.09465,
        widthMeters: 45,
      },
    ],
  },
  {
    icao: 'LEPA',
    iata: 'PMI',
    subdomain: 'pmi',
    name: 'Aeropuerto de Palma de Mallorca',
    shortName: 'Palma de Mallorca',
    city: 'Palma',
    country: 'España',
    region: 'España',
    lat: 39.5517,
    lon: 2.7388,
    elevationFt: 27,
    sceneType: 'procedural-3d',
    terminalLabel: 'Terminal Principal · Módulos A-D',
    terminalCenterLatLon: [39.5468, 2.7285],
    towerLatLon: [39.5522, 2.7322],
    defaultRadiusNm: 28,
    runways: [
      {
        id: '06L-24R',
        labelA: '06L',
        labelB: '24R',
        startLat: 39.54715,
        startLon: 2.71074,
        endLat: 39.56218,
        endLon: 2.74251,
        widthMeters: 45,
      },
      {
        id: '06R-24L',
        labelA: '06R',
        labelB: '24L',
        startLat: 39.54319,
        startLon: 2.73582,
        endLat: 39.55534,
        endLon: 2.76153,
        widthMeters: 45,
      },
    ],
  },
  {
    icao: 'LEMG',
    iata: 'AGP',
    subdomain: 'agp',
    name: 'Aeropuerto de Málaga-Costa del Sol',
    shortName: 'Málaga-Costa del Sol',
    city: 'Málaga',
    country: 'España',
    region: 'España',
    lat: 36.6749,
    lon: -4.4991,
    elevationFt: 52,
    sceneType: 'procedural-3d',
    terminalLabel: 'Terminal T2 · Terminal T3',
    terminalCenterLatLon: [36.6774, -4.4902],
    towerLatLon: [36.6795, -4.4945],
    defaultRadiusNm: 28,
    runways: [
      {
        id: '13-31',
        labelA: '13',
        labelB: '31',
        startLat: 36.68444,
        startLon: -4.51278,
        endLat: 36.66528,
        endLon: -4.48583,
        widthMeters: 45,
      },
      {
        id: '12-30',
        labelA: '12',
        labelB: '30',
        startLat: 36.69111,
        startLon: -4.50778,
        endLat: 36.67944,
        endLon: -4.48056,
        widthMeters: 45,
      },
    ],
  },
  {
    icao: 'EGLL',
    iata: 'LHR',
    subdomain: 'lhr',
    name: 'London Heathrow Airport',
    shortName: 'London Heathrow',
    city: 'Londres',
    country: 'Reino Unido',
    region: 'Europa',
    lat: 51.47,
    lon: -0.4543,
    elevationFt: 83,
    sceneType: 'procedural-3d',
    terminalLabel: 'Terminals T2 · T3 · T4 · T5',
    terminalCenterLatLon: [51.4713, -0.4598],
    towerLatLon: [51.4718, -0.4633],
    defaultRadiusNm: 28,
    runways: [
      {
        id: '09L-27R',
        labelA: '09L',
        labelB: '27R',
        startLat: 51.4775,
        startLon: -0.485,
        endLat: 51.4777,
        endLon: -0.4333,
        widthMeters: 50,
      },
      {
        id: '09R-27L',
        labelA: '09R',
        labelB: '27L',
        startLat: 51.465,
        startLon: -0.4823,
        endLat: 51.4648,
        endLon: -0.4342,
        widthMeters: 50,
      },
    ],
  },
  {
    icao: 'LFPG',
    iata: 'CDG',
    subdomain: 'cdg',
    name: 'Aéroport Paris-Charles de Gaulle',
    shortName: 'Paris Charles de Gaulle',
    city: 'París',
    country: 'Francia',
    region: 'Europa',
    lat: 49.0097,
    lon: 2.5479,
    elevationFt: 392,
    sceneType: 'procedural-3d',
    terminalLabel: 'Terminales 1 · 2 · 3',
    terminalCenterLatLon: [49.0041, 2.5712],
    towerLatLon: [49.0079, 2.5678],
    defaultRadiusNm: 28,
    runways: [
      {
        id: '08L-26R',
        labelA: '08L',
        labelB: '26R',
        startLat: 48.99569,
        startLon: 2.55274,
        endLat: 48.99832,
        endLon: 2.60201,
        widthMeters: 45,
      },
      {
        id: '09R-27L',
        labelA: '09R',
        labelB: '27L',
        startLat: 49.02062,
        startLon: 2.51306,
        endLat: 49.02325,
        endLon: 2.56212,
        widthMeters: 45,
      },
    ],
  },
  {
    icao: 'KJFK',
    iata: 'JFK',
    subdomain: 'jfk',
    name: 'John F. Kennedy International Airport',
    shortName: 'New York JFK',
    city: 'Nueva York',
    country: 'EE. UU.',
    region: 'América',
    lat: 40.6413,
    lon: -73.7781,
    elevationFt: 13,
    sceneType: 'procedural-3d',
    terminalLabel: 'Terminals 1 · 4 · 5 · 7 · 8',
    terminalCenterLatLon: [40.6437, -73.782],
    towerLatLon: [40.6407, -73.7787],
    defaultRadiusNm: 28,
    runways: [
      {
        id: '04L-22R',
        labelA: '04L',
        labelB: '22R',
        startLat: 40.62202,
        startLon: -73.78558,
        endLat: 40.65051,
        endLon: -73.76332,
        widthMeters: 60,
      },
      {
        id: '04R-22L',
        labelA: '04R',
        labelB: '22L',
        startLat: 40.62543,
        startLon: -73.77035,
        endLat: 40.64524,
        endLon: -73.75486,
        widthMeters: 60,
      },
      {
        id: '13L-31R',
        labelA: '13L',
        labelB: '31R',
        startLat: 40.65778,
        startLon: -73.7975,
        endLat: 40.62806,
        endLon: -73.77167,
        widthMeters: 60,
      },
      {
        id: '13R-31L',
        labelA: '13R',
        labelB: '31L',
        startLat: 40.64836,
        startLon: -73.81671,
        endLat: 40.62799,
        endLon: -73.77174,
        widthMeters: 60,
      },
    ],
  },
];

export const DEFAULT_AIRPORT: AirportSpec = AIRPORTS[0];

export function findAirportByCode(code: string | null | undefined): AirportSpec | null {
  if (!code) return null;
  const clean = code.trim().toLowerCase();
  if (!clean) return null;
  return (
    AIRPORTS.find(
      (a) =>
        a.icao.toLowerCase() === clean ||
        a.iata.toLowerCase() === clean ||
        a.subdomain.toLowerCase() === clean,
    ) || null
  );
}

export function resolveInitialAirportFromLocation(): AirportSpec {
  if (typeof window === 'undefined') return DEFAULT_AIRPORT;

  // 1. Subdomain resolution: e.g. mad.openradar3d.com, bcn.openradar3d.com, lhr.openradar3d.com
  const host = window.location.hostname.toLowerCase();
  const labels = host.split('.').filter(Boolean);
  if (labels.length >= 2) {
    const first = labels[0];
    if (first !== 'www' && first !== 'openradar3d' && first !== 'localhost' && !/^\d+$/.test(first)) {
      const matched = findAirportByCode(first);
      if (matched) return matched;
    }
  }

  // 2. Query param resolution: ?airport=LEBL or ?ap=bcn
  const params = new URLSearchParams(window.location.search);
  const queryCode = params.get('airport') || params.get('ap');
  const fromQuery = findAirportByCode(queryCode);
  if (fromQuery) return fromQuery;

  // 3. Path resolution: /bcn, /lebl, /mad, /jfk
  const pathSeg = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
  const fromPath = findAirportByCode(pathSeg);
  if (fromPath) return fromPath;

  return DEFAULT_AIRPORT;
}

export function getAirportCameraPresets(airport: AirportSpec): CameraPresetConfig[] {
  if (airport.icao === 'LEMD') {
    return CAMERA_PRESETS;
  }

  const termPos = latLonToXZ(
    airport.terminalCenterLatLon[0],
    airport.terminalCenterLatLon[1],
    airport.lat,
    airport.lon,
  );
  const towerPos = latLonToXZ(
    airport.towerLatLon[0],
    airport.towerLatLon[1],
    airport.lat,
    airport.lon,
  );
  const rwy = airport.runways[0];
  const rwyStart = rwy
    ? latLonToXZ(rwy.startLat, rwy.startLon, airport.lat, airport.lon)
    : { x: -120, z: 0 };
  const rwyEnd = rwy
    ? latLonToXZ(rwy.endLat, rwy.endLon, airport.lat, airport.lon)
    : { x: 120, z: 0 };
  const rwyMidX = (rwyStart.x + rwyEnd.x) * 0.5;
  const rwyMidZ = (rwyStart.z + rwyEnd.z) * 0.5;

  return [
    {
      id: 'overview',
      label: 'Panorámica',
      position: [-460, 360, 480],
      target: [0, 0, 0],
    },
    {
      id: 'terminal',
      label: 'Terminales',
      position: [termPos.x - 135, 76, termPos.z + 145],
      target: [termPos.x, 8, termPos.z],
    },
    {
      id: 'tower',
      label: 'Torre ATC',
      position: [towerPos.x + 68, 38, towerPos.z + 72],
      target: [towerPos.x, 12, towerPos.z],
    },
    {
      id: 'runways',
      label: rwy ? `Pista ${rwy.labelA}/${rwy.labelB}` : 'Pistas',
      position: [rwyMidX + 160, 105, rwyMidZ + 220],
      target: [rwyMidX, 4, rwyMidZ],
    },
  ];
}
