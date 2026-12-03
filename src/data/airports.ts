import {
  CAMERA_PRESETS,
  latLonToXZ,
  type CameraPresetConfig,
} from '../three/coordinates.ts';
import {
  AIRPORTS,
  DEFAULT_AIRPORT,
  findAirportByCode,
  type AirportSpec,
  type ContinentId,
  type SpanishDetailConfig,
} from './airportsCatalog.ts';

export { AIRPORTS, DEFAULT_AIRPORT, findAirportByCode };
export type { AirportSpec, ContinentId, SpanishDetailConfig };

export const CONTINENTS: ContinentId[] = ['Europa', 'América'];

export function getCountriesByContinent(continent: ContinentId): string[] {
  const set = new Set<string>();
  for (const a of AIRPORTS) {
    if (a.continent === continent) set.add(a.country);
  }
  const list = Array.from(set);
  return list.sort((a, b) => {
    if (a === 'España') return -1;
    if (b === 'España') return 1;
    return a.localeCompare(b, 'es');
  });
}

export function getAirportsByCountry(continent: ContinentId, country: string): AirportSpec[] {
  return AIRPORTS.filter((a) => a.continent === continent && a.country === country);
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

  const isRegional = airport.spanishDetail?.tier === 'regional';
  const overviewScale = isRegional ? 0.72 : 1.0;

  return [
    {
      id: 'overview',
      label: 'Panorámica',
      position: [-430 * overviewScale, 320 * overviewScale, 450 * overviewScale],
      target: [0, 0, 0],
    },
    {
      id: 'terminal',
      label: 'Terminales',
      position: [termPos.x - 115, 62, termPos.z + 125],
      target: [termPos.x, 8, termPos.z],
    },
    {
      id: 'tower',
      label: 'Torre ATC',
      position: [towerPos.x + 56, 32, towerPos.z + 62],
      target: [towerPos.x, 10, towerPos.z],
    },
    {
      id: 'runways',
      label: rwy ? `Pista ${rwy.labelA}/${rwy.labelB}` : 'Pistas',
      position: [rwyMidX + 145, 92, rwyMidZ + 195],
      target: [rwyMidX, 4, rwyMidZ],
    },
  ];
}
