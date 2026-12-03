import * as THREE from 'three';
import type { CameraPresetId } from '../types/flight.ts';

// Default origin: Adolfo Suárez Madrid-Barajas Airport (LEMD)
export let ORIGIN_LAT = 40.488;
export let ORIGIN_LON = -3.567;
export let FIELD_ELEVATION_FT = 2001; // 610 meters MSL
export const METERS_PER_UNIT = 10; // 1 scene unit = 10 meters

const METERS_PER_DEG_LAT = 111_044;
let metersPerDegLon = 111_320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export function setActiveAirportGeo(lat: number, lon: number, elevationFt: number): void {
  ORIGIN_LAT = lat;
  ORIGIN_LON = lon;
  FIELD_ELEVATION_FT = elevationFt;
  metersPerDegLon = 111_320 * Math.cos((lat * Math.PI) / 180);
}

export function getActiveAirportGeo(): { lat: number; lon: number; elevationFt: number } {
  return { lat: ORIGIN_LAT, lon: ORIGIN_LON, elevationFt: FIELD_ELEVATION_FT };
}

export function latLonToWorld(lat: number, lon: number, altY = 0): THREE.Vector3 {
  const x = ((lon - ORIGIN_LON) * metersPerDegLon) / METERS_PER_UNIT;
  const z = ((ORIGIN_LAT - lat) * METERS_PER_DEG_LAT) / METERS_PER_UNIT;
  return new THREE.Vector3(x, altY, z);
}

export function latLonToXZ(
  lat: number,
  lon: number,
  originLat = ORIGIN_LAT,
  originLon = ORIGIN_LON,
): { x: number; z: number } {
  const lonScale =
    originLat === ORIGIN_LAT
      ? metersPerDegLon
      : 111_320 * Math.cos((originLat * Math.PI) / 180);
  return {
    x: ((lon - originLon) * lonScale) / METERS_PER_UNIT,
    z: ((originLat - lat) * METERS_PER_DEG_LAT) / METERS_PER_UNIT,
  };
}

export function feetMslToWorldY(altitudeFt: number, onGround: boolean): number {
  if (onGround) return 0;
  const aglFt = Math.max(0, altitudeFt - FIELD_ELEVATION_FT);
  const meters = aglFt * 0.3048;
  return meters / METERS_PER_UNIT;
}

export interface RunwaySpec {
  id: string;
  labelA: string;
  labelB: string;
  startLat: number;
  startLon: number;
  endLat: number;
  endLon: number;
  widthMeters: number;
  displacedStartMeters?: number;
  displacedEndMeters?: number;
}

// Official ENAIRE AIP Spain (AD 2-LEMD) + physical pavement ends matching aerial OSM geometry
export const BARAJAS_RUNWAYS: RunwaySpec[] = [
  {
    id: '18R-36L',
    labelA: '18R',
    labelB: '36L',
    startLat: 40.531777,
    startLon: -3.574848,
    endLat: 40.492558,
    endLon: -3.574611,
    widthMeters: 60,
    displacedStartMeters: 987,
    displacedEndMeters: 0,
  },
  {
    id: '18L-36R',
    labelA: '18L',
    labelB: '36R',
    startLat: 40.533158,
    startLon: -3.559391,
    endLat: 40.501103,
    endLon: -3.559208,
    widthMeters: 60,
    displacedStartMeters: 560,
    displacedEndMeters: 0,
  },
  {
    id: '14L-32R',
    labelA: '14L',
    labelB: '32R',
    startLat: 40.495355,
    startLon: -3.558303,
    endLat: 40.469599,
    endLon: -3.532178,
    widthMeters: 60,
    displacedStartMeters: 61,
    displacedEndMeters: 557,
  },
  {
    id: '14R-32L',
    labelA: '14R',
    labelB: '32L',
    startLat: 40.484861,
    startLon: -3.576011,
    endLat: 40.455656,
    endLon: -3.546357,
    widthMeters: 60,
    displacedStartMeters: 0,
    displacedEndMeters: 1043,
  },
];

export interface CameraPresetConfig {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

// Compute Barajas preset targets from real lat/lon landmarks
const t4Pos = latLonToXZ(40.4914, -3.5916, 40.488, -3.567);
const t4sPos = latLonToXZ(40.4945, -3.5672, 40.488, -3.567);
const t2Pos = latLonToXZ(40.4665, -3.5712, 40.488, -3.567);
const towerNorthPos = latLonToXZ(40.4917, -3.5692, 40.488, -3.567);
const rwy32Pos = latLonToXZ(40.468, -3.548, 40.488, -3.567);
const rwy18Pos = latLonToXZ(40.514, -3.567, 40.488, -3.567);

export const CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: 'Panorámica',
    position: [-520, 420, 560],
    target: [0, 0, -40],
  },
  {
    id: 't4',
    label: 'Terminal T4',
    position: [t4Pos.x - 140, 75, t4Pos.z + 150],
    target: [t4Pos.x + 25, 8, t4Pos.z],
  },
  {
    id: 't4s',
    label: 'Satélite T4S',
    position: [t4sPos.x + 120, 68, t4sPos.z + 135],
    target: [t4sPos.x, 8, t4sPos.z],
  },
  {
    id: 't123',
    label: 'T1 · T2 · T3',
    position: [t2Pos.x - 145, 78, t2Pos.z + 160],
    target: [t2Pos.x + 15, 6, t2Pos.z],
  },
  {
    id: 'tower',
    label: 'Torre Norte',
    position: [towerNorthPos.x + 68, 36, towerNorthPos.z + 72],
    target: [towerNorthPos.x, 12, towerNorthPos.z],
  },
  {
    id: 'runway32',
    label: 'Pistas 32L/32R',
    position: [rwy32Pos.x + 140, 95, rwy32Pos.z + 230],
    target: [rwy32Pos.x - 40, 4, rwy32Pos.z - 80],
  },
  {
    id: 'runway18',
    label: 'Pistas 18R/18L',
    position: [rwy18Pos.x - 180, 110, rwy18Pos.z - 220],
    target: [rwy18Pos.x, 4, rwy18Pos.z + 80],
  },
];
