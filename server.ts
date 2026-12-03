import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  ActiveProvider,
  AircraftSizeClass,
  AirportEndpointInfo,
  AirportWeatherResponse,
  DataSourceId,
  FlightDetailsResponse,
  FlightsApiResponse,
  LiveAircraft,
  SourcesStatusResponse,
} from './src/types/flight.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ServerAirportSpec {
  icao: string;
  iata: string;
  name: string;
  lat: number;
  lon: number;
  elevationFt: number;
}

const AIRPORT_PRESETS: Record<string, ServerAirportSpec> = {
  LEMD: {
    icao: 'LEMD',
    iata: 'MAD',
    name: 'Adolfo Suárez Madrid-Barajas',
    lat: 40.488,
    lon: -3.567,
    elevationFt: 2001,
  },
  LEBL: {
    icao: 'LEBL',
    iata: 'BCN',
    name: 'Josep Tarradellas Barcelona-El Prat',
    lat: 41.2974,
    lon: 2.0833,
    elevationFt: 14,
  },
  LEPA: {
    icao: 'LEPA',
    iata: 'PMI',
    name: 'Palma de Mallorca',
    lat: 39.5517,
    lon: 2.7388,
    elevationFt: 27,
  },
  LEMG: {
    icao: 'LEMG',
    iata: 'AGP',
    name: 'Málaga-Costa del Sol',
    lat: 36.6749,
    lon: -4.4991,
    elevationFt: 52,
  },
  EGLL: {
    icao: 'EGLL',
    iata: 'LHR',
    name: 'London Heathrow',
    lat: 51.47,
    lon: -0.4543,
    elevationFt: 83,
  },
  LFPG: {
    icao: 'LFPG',
    iata: 'CDG',
    name: 'Paris Charles de Gaulle',
    lat: 49.0097,
    lon: 2.5479,
    elevationFt: 392,
  },
  KJFK: {
    icao: 'KJFK',
    iata: 'JFK',
    name: 'John F. Kennedy International',
    lat: 40.6413,
    lon: -73.7781,
    elevationFt: 13,
  },
};

function resolveAirportPreset(rawCode: unknown): ServerAirportSpec {
  if (typeof rawCode === 'string') {
    const clean = rawCode.trim().toUpperCase();
    if (/^[A-Z0-9]{3,4}$/.test(clean)) {
      if (AIRPORT_PRESETS[clean]) return AIRPORT_PRESETS[clean];
      const byIata = Object.values(AIRPORT_PRESETS).find((a) => a.iata === clean);
      if (byIata) return byIata;
    }
  }
  return AIRPORT_PRESETS.LEMD;
}

const PORT = Number(process.env.PORT) || 3000;

const VALID_SOURCES = new Set<DataSourceId>([
  'auto',
  'adsb-lol',
  'opensky',
  'adsb-fi',
  'airplanes-live',
]);

interface AirlineMeta {
  name: string;
  color: string;
  iata?: string;
}

const AIRLINE_PREFIXES: Record<string, AirlineMeta> = {
  IBE: { name: 'Iberia', color: '#D7192D', iata: 'IB' },
  IBS: { name: 'Iberia Express', color: '#E11D48', iata: 'I2' },
  ANE: { name: 'Air Nostrum', color: '#B91C1C', iata: 'YW' },
  AEA: { name: 'Air Europa', color: '#0284C7', iata: 'UX' },
  RYR: { name: 'Ryanair', color: '#073590', iata: 'FR' },
  RUK: { name: 'Ryanair UK', color: '#073590', iata: 'RK' },
  VLG: { name: 'Vueling', color: '#FACC15', iata: 'VY' },
  VOE: { name: 'Volotea', color: '#DC2626', iata: 'V7' },
  WZZ: { name: 'Wizz Air', color: '#C026D3', iata: 'W6' },
  WMT: { name: 'Wizz Air Malta', color: '#C026D3', iata: 'W4' },
  EJU: { name: 'easyJet Europe', color: '#F97316', iata: 'EC' },
  EZY: { name: 'easyJet', color: '#F97316', iata: 'U2' },
  EZS: { name: 'easyJet Switzerland', color: '#F97316', iata: 'DS' },
  BAW: { name: 'British Airways', color: '#1D4ED8', iata: 'BA' },
  AFR: { name: 'Air France', color: '#1E3A8A', iata: 'AF' },
  DLH: { name: 'Lufthansa', color: '#F59E0B', iata: 'LH' },
  KLM: { name: 'KLM', color: '#0EA5E9', iata: 'KL' },
  TAP: { name: 'TAP Air Portugal', color: '#16A34A', iata: 'TP' },
  SWR: { name: 'SWISS', color: '#DC2626', iata: 'LX' },
  AUA: { name: 'Austrian Airlines', color: '#EF4444', iata: 'OS' },
  ITY: { name: 'ITA Airways', color: '#1D4ED8', iata: 'AZ' },
  BEL: { name: 'Brussels Airlines', color: '#1E40AF', iata: 'SN' },
  SAS: { name: 'SAS', color: '#2563EB', iata: 'SK' },
  EIN: { name: 'Aer Lingus', color: '#059669', iata: 'EI' },
  THY: { name: 'Turkish Airlines', color: '#DC2626', iata: 'TK' },
  UAE: { name: 'Emirates', color: '#B91C1C', iata: 'EK' },
  QTR: { name: 'Qatar Airways', color: '#7F1D1D', iata: 'QR' },
  ETD: { name: 'Etihad Airways', color: '#CA8A04', iata: 'EY' },
  RAM: { name: 'Royal Air Maroc', color: '#DC2626', iata: 'AT' },
  AAL: { name: 'American Airlines', color: '#2563EB', iata: 'AA' },
  DAL: { name: 'Delta Air Lines', color: '#1E3A8A', iata: 'DL' },
  UAL: { name: 'United Airlines', color: '#0284C7', iata: 'UA' },
  ACA: { name: 'Air Canada', color: '#DC2626', iata: 'AC' },
  AMX: { name: 'Aeroméxico', color: '#1E3A8A', iata: 'AM' },
  AVA: { name: 'Avianca', color: '#DC2626', iata: 'AV' },
  LAN: { name: 'LATAM Airlines', color: '#4F46E5', iata: 'LA' },
  LPE: { name: 'LATAM Perú', color: '#4F46E5', iata: 'LP' },
  ARG: { name: 'Aerolíneas Argentinas', color: '#38BDF8', iata: 'AR' },
  PUE: { name: 'Plus Ultra', color: '#E11D48', iata: 'PU' },
  EVE: { name: 'Iberojet', color: '#0EA5E9', iata: 'E9' },
  SWT: { name: 'Swiftair', color: '#1D4ED8', iata: 'WT' },
  DHL: { name: 'DHL Air', color: '#EAB308', iata: 'D0' },
  BCS: { name: 'European Air Transport (DHL)', color: '#EAB308', iata: 'QY' },
  UPS: { name: 'UPS Airlines', color: '#92400E', iata: '5X' },
  FDX: { name: 'FedEx Express', color: '#7C3AED', iata: 'FX' },
  DGC: { name: 'Dirección General de Tráfico', color: '#EAB308' },
  AME: { name: 'Ejército del Aire y del Espacio', color: '#64748B' },
};

const ICAO_AIRCRAFT_MODELS: Record<string, string> = {
  A318: 'Airbus A318',
  A319: 'Airbus A319',
  A19N: 'Airbus A319neo',
  A320: 'Airbus A320',
  A20N: 'Airbus A320neo',
  A321: 'Airbus A321',
  A21N: 'Airbus A321neo',
  A332: 'Airbus A330-200',
  A333: 'Airbus A330-300',
  A338: 'Airbus A330-800neo',
  A339: 'Airbus A330-900neo',
  A343: 'Airbus A340-300',
  A346: 'Airbus A340-600',
  A359: 'Airbus A350-900',
  A35K: 'Airbus A350-1000',
  A388: 'Airbus A380-800',
  BCS1: 'Airbus A220-100',
  BCS3: 'Airbus A220-300',
  B733: 'Boeing 737-300',
  B734: 'Boeing 737-400',
  B735: 'Boeing 737-500',
  B736: 'Boeing 737-600',
  B737: 'Boeing 737-700',
  B738: 'Boeing 737-800',
  B739: 'Boeing 737-900',
  B37M: 'Boeing 737 MAX 7',
  B38M: 'Boeing 737 MAX 8',
  B39M: 'Boeing 737 MAX 9',
  B3XM: 'Boeing 737 MAX 10',
  B744: 'Boeing 747-400',
  B748: 'Boeing 747-8',
  B752: 'Boeing 757-200',
  B753: 'Boeing 757-300',
  B762: 'Boeing 767-200ER',
  B763: 'Boeing 767-300ER',
  B764: 'Boeing 767-400ER',
  B772: 'Boeing 777-200ER',
  B77L: 'Boeing 777-200LR',
  B773: 'Boeing 777-300',
  B77W: 'Boeing 777-300ER',
  B788: 'Boeing 787-8 Dreamliner',
  B789: 'Boeing 787-9 Dreamliner',
  B78X: 'Boeing 787-10 Dreamliner',
  CRJ2: 'Bombardier CRJ-200',
  CRJ7: 'Bombardier CRJ-700',
  CRJ9: 'Bombardier CRJ-900',
  CRJX: 'Bombardier CRJ-1000',
  E170: 'Embraer E170',
  E175: 'Embraer E175',
  E190: 'Embraer E190',
  E195: 'Embraer E195',
  E290: 'Embraer E190-E2',
  E295: 'Embraer E195-E2',
  AT75: 'ATR 72-500',
  AT76: 'ATR 72-600',
  DH8D: 'De Havilland Dash 8-400',
  C25A: 'Cessna Citation CJ2',
  C25B: 'Cessna Citation CJ3',
  C25C: 'Cessna Citation CJ4',
  C510: 'Cessna Citation Mustang',
  C525: 'Cessna CitationJet CJ1',
  C550: 'Cessna Citation II',
  C560: 'Cessna Citation V',
  C56X: 'Cessna Citation Excel',
  C680: 'Cessna Citation Sovereign',
  C68A: 'Cessna Citation Latitude',
  C700: 'Cessna Citation Longitude',
  C750: 'Cessna Citation X',
  E50P: 'Embraer Phenom 100',
  E55P: 'Embraer Phenom 300',
  HDJT: 'HondaJet HA-420',
  PC24: 'Pilatus PC-24',
  PC12: 'Pilatus PC-12',
  TBM9: 'Daher TBM 900',
  GLF5: 'Gulfstream G550',
  GLF6: 'Gulfstream G650',
  GLEX: 'Bombardier Global Express',
  EC35: 'Airbus H135',
  EC45: 'Airbus H145',
};

const WIDEBODY_TYPES = new Set([
  'A332', 'A333', 'A338', 'A339', 'A342', 'A343', 'A345', 'A346', 'A359', 'A35K', 'A388',
  'B744', 'B748', 'B762', 'B763', 'B764', 'B772', 'B77L', 'B773', 'B77W', 'B778', 'B779',
  'B788', 'B789', 'B78X', 'MD11', 'DC10', 'A306', 'A310', 'A3ST',
]);

const REGIONAL_TYPES = new Set([
  'CRJ2', 'CRJ7', 'CRJ9', 'CRJX', 'E170', 'E175', 'E190', 'E195', 'E290', 'E295',
  'AT43', 'AT45', 'AT72', 'AT75', 'AT76', 'DH8A', 'DH8B', 'DH8C', 'DH8D', 'SF34', 'SB20',
  'SW4', 'BE20', 'BE30', 'BE9L', 'B350', 'E120', 'F50', 'CN35', 'C295',
  'C25A', 'C25B', 'C25C', 'C510', 'C525', 'C550', 'C560', 'C56X', 'C680', 'C68A', 'C700', 'C750',
  'E50P', 'E55P', 'HDJT', 'PC24', 'GLEX', 'GL5T', 'GL7T', 'G150', 'G280', 'GLF4', 'GLF5', 'GLF6',
  'GA5C', 'GA6C', 'F900', 'F2TH', 'FA50', 'FA7X', 'FA8X', 'CL30', 'CL35', 'CL60',
  'LJ31', 'LJ35', 'LJ40', 'LJ45', 'LJ55', 'LJ60', 'LJ75', 'BE40', 'PRM1', 'HA4T', 'EA50', 'SF50',
  'BCS1', 'BCS3',
]);

const LIGHT_TYPES = new Set([
  'C150', 'C152', 'C172', 'C182', 'C206', 'C208', 'C210',
  'P28A', 'PA28', 'PA32', 'PA34', 'PA46', 'DA20', 'DA40', 'DA42', 'DA62',
  'SR20', 'SR22', 'PC12', 'TBM7', 'TBM8', 'TBM9', 'M20P', 'BE33', 'BE36', 'BE58',
]);

const HELI_TYPES = new Set([
  'EC35', 'EC45', 'EC55', 'AS50', 'AS55', 'B407', 'B412', 'B429', 'AW39', 'A139', 'S76', 'R44', 'H135', 'H145',
]);

function inferSizeClass(typeCode: string | null, category: string | null): AircraftSizeClass {
  const code = (typeCode || '').toUpperCase().trim();
  if (HELI_TYPES.has(code) || category === 'A7') return 'helicopter';
  if (category === 'C1' || category === 'C2') return 'ground-vehicle';
  if (WIDEBODY_TYPES.has(code) || category === 'A5') return 'widebody';
  if (REGIONAL_TYPES.has(code) || category === 'A2') return 'regional';
  if (LIGHT_TYPES.has(code)) return 'light';
  if (category === 'A1') return 'regional';
  return 'narrowbody';
}

function inferAirline(callsign: string): AirlineMeta {
  const clean = callsign.trim().toUpperCase();
  const prefix = clean.slice(0, 3);
  if (AIRLINE_PREFIXES[prefix]) {
    return AIRLINE_PREFIXES[prefix];
  }
  return { name: clean ? 'Operador Privado / Comercial' : 'Tráfico VFR/IFR', color: '#38BDF8' };
}

function haversineNmAndBearing(lat1: number, lon1: number, lat2: number, lon2: number): { distanceNm: number; bearingDeg: number } {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const rLat1 = lat1 * toRad;
  const rLat2 = lat2 * toRad;

  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceNm = 3440.065 * c;

  const y = Math.sin(dLon) * Math.cos(rLat2);
  const x = Math.cos(rLat1) * Math.sin(rLat2) - Math.sin(rLat1) * Math.cos(rLat2) * Math.cos(dLon);
  const bearingDeg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

  return { distanceNm: Number(distanceNm.toFixed(1)), bearingDeg: Math.round(bearingDeg) };
}

interface CachedFlights {
  expiresAt: number;
  payload: FlightsApiResponse;
}

interface CachedHexMeta {
  aircraftType: string | null;
  registration: string | null;
  expiresAt: number;
}

interface CachedRouteMeta {
  callsignIata: string | null;
  originIata: string | null;
  destinationIata: string | null;
  expiresAt: number;
}

const flightsCache = new Map<string, CachedFlights>();
const detailsCache = new Map<string, { expiresAt: number; payload: FlightDetailsResponse }>();
const hexMetaCache = new Map<string, CachedHexMeta>();
const routeMetaCache = new Map<string, CachedRouteMeta>();
const providerCooldownUntil = new Map<ActiveProvider, { until: number; reason: string }>();
const weatherCache = new Map<string, { expiresAt: number; payload: AirportWeatherResponse }>();

// OpenSky OAuth2 token cache
let openSkyOAuthCache: { token: string; expiresAt: number } | null = null;

function resolveOpenSkyCredentials(): {
  mode: SourcesStatusResponse['openskyAuthMode'];
  clientId?: string;
  clientSecret?: string;
  bearerToken?: string;
  username?: string;
  password?: string;
} {
  const envClientId = process.env.OPENSKY_CLIENT_ID?.trim();
  const envClientSecret = process.env.OPENSKY_CLIENT_SECRET?.trim();
  if (envClientId && envClientSecret) {
    return { mode: 'oauth2', clientId: envClientId, clientSecret: envClientSecret };
  }

  const rawApiKey = process.env.OPENSKY_API_KEY?.trim();
  if (rawApiKey) {
    // Support OpenSky downloaded credentials.json pasted into OPENSKY_API_KEY
    if (rawApiKey.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawApiKey) as {
          clientId?: string;
          client_id?: string;
          clientSecret?: string;
          client_secret?: string;
        };
        const cid = (parsed.clientId || parsed.client_id || '').trim();
        const csec = (parsed.clientSecret || parsed.client_secret || '').trim();
        if (cid && csec) {
          return { mode: 'oauth2', clientId: cid, clientSecret: csec };
        }
      } catch {
        // Fall through to token handling
      }
    }
    // Support "clientId:clientSecret" shorthand
    const colonIdx = rawApiKey.indexOf(':');
    if (colonIdx > 0 && !rawApiKey.startsWith('Bearer ') && !rawApiKey.includes('.')) {
      const cid = rawApiKey.slice(0, colonIdx).trim();
      const csec = rawApiKey.slice(colonIdx + 1).trim();
      if (cid && csec) {
        return { mode: 'oauth2', clientId: cid, clientSecret: csec };
      }
    }
    return { mode: 'token', bearerToken: rawApiKey };
  }

  const user = process.env.OPENSKY_USERNAME?.trim();
  const pass = process.env.OPENSKY_PASSWORD?.trim();
  if (user && pass) {
    return { mode: 'basic', username: user, password: pass };
  }

  return { mode: 'anonymous' };
}

function getOpenSkyAuthMode(): SourcesStatusResponse['openskyAuthMode'] {
  return resolveOpenSkyCredentials().mode;
}

function getValidatedOpenSkyBaseUrl(): { apiBase: string; authBase: string } {
  const defaultBases = {
    apiBase: 'https://opensky-network.org',
    authBase: 'https://auth.opensky-network.org',
  };
  const customProxy = process.env.OPENSKY_PROXY_URL?.trim();
  if (!customProxy) return defaultBases;

  try {
    const parsed = new URL(customProxy);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return defaultBases;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return defaultBases;
    }
    const cleanOrigin = parsed.origin.replace(/\/+$/, '');
    return { apiBase: cleanOrigin, authBase: cleanOrigin };
  } catch {
    return defaultBases;
  }
}

async function getOpenSkyAuthHeader(forceRefresh = false): Promise<string | null> {
  const creds = resolveOpenSkyCredentials();
  const { authBase } = getValidatedOpenSkyBaseUrl();

  if (creds.mode === 'oauth2' && creds.clientId && creds.clientSecret) {
    const now = Date.now();
    if (!forceRefresh && openSkyOAuthCache && openSkyOAuthCache.expiresAt > now) {
      return `Bearer ${openSkyOAuthCache.token}`;
    }

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
    });

    const tokenRes = await fetch(
      `${authBase}/auth/realms/opensky-network/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(3000),
      },
    );

    if (!tokenRes.ok) {
      throw new Error(`OPENSKY_OAUTH_${tokenRes.status}`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!tokenData.access_token) {
      throw new Error('OPENSKY_OAUTH_NO_TOKEN');
    }

    const expiresInSec = typeof tokenData.expires_in === 'number' ? tokenData.expires_in : 1800;
    openSkyOAuthCache = {
      token: tokenData.access_token,
      expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000,
    };
    return `Bearer ${openSkyOAuthCache.token}`;
  }

  if (creds.mode === 'token' && creds.bearerToken) {
    return creds.bearerToken.startsWith('Bearer ')
      ? creds.bearerToken
      : `Bearer ${creds.bearerToken}`;
  }

  if (creds.mode === 'basic' && creds.username && creds.password) {
    return `Basic ${Buffer.from(`${creds.username}:${creds.password}`).toString('base64')}`;
  }

  return null;
}

function inferNumericIataFallback(callsign: string): string | null {
  const clean = callsign.trim().toUpperCase();
  const match = /^([A-Z]{3})0*([1-9][0-9]{0,3})$/.exec(clean);
  if (!match) return null;
  const meta = AIRLINE_PREFIXES[match[1]];
  if (!meta?.iata) return null;
  return `${meta.iata}${match[2]}`;
}

function isSyntheticAlphanumericIata(iataCode: string, icaoCallsign: string): boolean {
  const cleanIata = iataCode.trim().toUpperCase();
  const cleanIcao = icaoCallsign.trim().toUpperCase();
  if (/^[A-Z0-9]{2}\d+[A-Z]+$/.test(cleanIata) && /^[A-Z]{3}\d+[A-Z]+$/.test(cleanIcao)) {
    return true;
  }
  return false;
}

async function enrichOpenFlightsMetadata(flights: LiveAircraft[]): Promise<void> {
  const now = Date.now();
  const pendingHexLookups: string[] = [];
  const pendingRouteLookups: string[] = [];

  for (const f of flights) {
    const cleanHex = f.hex.trim().toUpperCase();
    const cleanCs = f.callsign.trim().toUpperCase();

    if (cleanHex.length === 6 && (!f.aircraftType || !f.registration)) {
      const cachedHex = hexMetaCache.get(cleanHex);
      if (cachedHex && cachedHex.expiresAt > now) {
        if (!f.aircraftType && cachedHex.aircraftType) {
          f.aircraftType = cachedHex.aircraftType;
          f.sizeClass = inferSizeClass(cachedHex.aircraftType, null);
        }
        if (!f.registration && cachedHex.registration) {
          f.registration = cachedHex.registration;
        }
      } else if (!pendingHexLookups.includes(cleanHex) && pendingHexLookups.length < 6) {
        pendingHexLookups.push(cleanHex);
      }
    }

    if (cleanCs.length >= 4 && /^[A-Z]{3}[0-9A-Z]{1,5}$/.test(cleanCs)) {
      const cachedRoute = routeMetaCache.get(cleanCs);
      if (cachedRoute && cachedRoute.expiresAt > now) {
        if (!f.flightNumber && cachedRoute.callsignIata) f.flightNumber = cachedRoute.callsignIata;
        if (!f.origin && cachedRoute.originIata) f.origin = cachedRoute.originIata;
        if (!f.destination && cachedRoute.destinationIata) f.destination = cachedRoute.destinationIata;
      } else if (!pendingRouteLookups.includes(cleanCs) && pendingRouteLookups.length < 5) {
        pendingRouteLookups.push(cleanCs);
      }
    }
  }

  const backgroundTasks: Array<Promise<void>> = [];

  for (const hex of pendingHexLookups) {
    backgroundTasks.push(
      fetch(`https://hexdb.io/api/v1/aircraft/${encodeURIComponent(hex)}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(2200),
      })
        .then(async (r) => {
          if (!r.ok) {
            hexMetaCache.set(hex, { aircraftType: null, registration: null, expiresAt: now + 900_000 });
            return;
          }
          const json = (await r.json()) as Record<string, unknown>;
          const aircraftType = json.ICAOTypeCode ? String(json.ICAOTypeCode).trim().toUpperCase() : null;
          const registration = json.Registration ? String(json.Registration).trim().toUpperCase() : null;
          hexMetaCache.set(hex, {
            aircraftType,
            registration,
            expiresAt: now + 7_200_000,
          });
        })
        .catch(() => {
          hexMetaCache.set(hex, { aircraftType: null, registration: null, expiresAt: now + 300_000 });
        }),
    );
  }

  for (const cs of pendingRouteLookups) {
    backgroundTasks.push(
      fetch(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(cs)}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(2200),
      })
        .then(async (r) => {
          if (!r.ok) {
            routeMetaCache.set(cs, {
              callsignIata: null,
              originIata: null,
              destinationIata: null,
              expiresAt: now + 900_000,
            });
            return;
          }
          const json = (await r.json()) as {
            response?: {
              flightroute?: {
                callsign_iata?: string;
                origin?: Record<string, unknown>;
                destination?: Record<string, unknown>;
              };
            };
          };
          const fr = json.response?.flightroute;
          const rawIata = fr?.callsign_iata ? fr.callsign_iata.trim().toUpperCase() : null;
          const callsignIata =
            rawIata && !isSyntheticAlphanumericIata(rawIata, cs) ? rawIata : null;
          const originIata = fr?.origin?.iata_code ? String(fr.origin.iata_code).trim().toUpperCase() : null;
          const destinationIata = fr?.destination?.iata_code
            ? String(fr.destination.iata_code).trim().toUpperCase()
            : null;
          routeMetaCache.set(cs, {
            callsignIata,
            originIata,
            destinationIata,
            expiresAt: now + 900_000,
          });
        })
        .catch(() => {
          routeMetaCache.set(cs, {
            callsignIata: null,
            originIata: null,
            destinationIata: null,
            expiresAt: now + 300_000,
          });
        }),
    );
  }

  if (backgroundTasks.length > 0) {
    await Promise.all(backgroundTasks);
  }

  for (const f of flights) {
    const cleanHex = f.hex.trim().toUpperCase();
    const cleanCs = f.callsign.trim().toUpperCase();
    const hexMeta = hexMetaCache.get(cleanHex);
    if (hexMeta) {
      if (!f.aircraftType && hexMeta.aircraftType) {
        f.aircraftType = hexMeta.aircraftType;
        f.sizeClass = inferSizeClass(hexMeta.aircraftType, null);
      }
      if (!f.registration && hexMeta.registration) {
        f.registration = hexMeta.registration;
      }
    }
    const routeMeta = routeMetaCache.get(cleanCs);
    if (routeMeta) {
      if (!f.flightNumber && routeMeta.callsignIata) f.flightNumber = routeMeta.callsignIata;
      if (!f.origin && routeMeta.originIata) f.origin = routeMeta.originIata;
      if (!f.destination && routeMeta.destinationIata) f.destination = routeMeta.destinationIata;
    }
    if (!f.flightNumber) {
      f.flightNumber = inferNumericIataFallback(cleanCs);
    }
  }
}

async function fetchFromAdsbV2(
  url: string,
  provider: 'adsb-lol' | 'adsb-fi' | 'airplanes-live',
  airport: ServerAirportSpec,
): Promise<LiveAircraft[]> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'OpenRadar3D/1.0 (https://openradar3d.com; Open Source ADS-B Viewer)',
    },
    signal: AbortSignal.timeout(5500),
  });

  if (!response.ok) {
    throw new Error(`${provider.toUpperCase()}_HTTP_${response.status}`);
  }

  const data = (await response.json()) as {
    ac?: Array<Record<string, unknown>>;
    aircraft?: Array<Record<string, unknown>>;
  };
  const rows = Array.isArray(data.aircraft)
    ? data.aircraft
    : Array.isArray(data.ac)
      ? data.ac
      : null;

  if (!rows) {
    throw new Error(`${provider.toUpperCase()}_INVALID_PAYLOAD`);
  }
  const result: LiveAircraft[] = [];

  for (const row of rows) {
    if (typeof row.lat !== 'number' || typeof row.lon !== 'number') continue;
    const hex = String(row.hex || '').toUpperCase();
    const rawFlight = typeof row.flight === 'string' ? row.flight.trim() : '';
    const rawReg = typeof row.r === 'string' ? row.r.trim() : '';
    const callsign = rawFlight || rawReg || hex || 'N/A';
    const airline = inferAirline(callsign);
    const rawAlt = row.alt_baro;
    const onGround =
      rawAlt === 'ground' ||
      (typeof rawAlt === 'number' && rawAlt <= airport.elevationFt + 55 && Number(row.gs ?? 0) < 55);
    const altFt =
      rawAlt === 'ground'
        ? airport.elevationFt
        : typeof rawAlt === 'number'
          ? Math.round(rawAlt)
          : typeof row.alt_geom === 'number'
            ? Math.round(row.alt_geom)
            : airport.elevationFt;
    const agl = onGround ? 0 : Math.max(0, altFt - airport.elevationFt);
    const typeCode = row.t ? String(row.t) : null;
    const category = row.category ? String(row.category) : null;
    const heading =
      typeof row.true_heading === 'number'
        ? row.true_heading
        : typeof row.mag_heading === 'number'
          ? row.mag_heading
          : typeof row.track === 'number'
            ? row.track
            : 0;

    const { distanceNm, bearingDeg } = haversineNmAndBearing(airport.lat, airport.lon, row.lat, row.lon);

    result.push({
      id: hex || callsign,
      hex,
      callsign,
      flightNumber: null,
      registration: row.r ? String(row.r) : null,
      aircraftType: typeCode,
      sizeClass: inferSizeClass(typeCode, category),
      airlineName: airline.name,
      airlineColor: airline.color,
      origin: null,
      destination: null,
      lat: row.lat,
      lon: row.lon,
      altitudeFt: altFt,
      altitudeAglFt: agl,
      onGround,
      groundSpeedKt: typeof row.gs === 'number' ? Math.round(row.gs) : 0,
      iasKt: typeof row.ias === 'number' ? Math.round(row.ias) : null,
      tasKt: typeof row.tas === 'number' ? Math.round(row.tas) : null,
      mach: typeof row.mach === 'number' ? Number(row.mach.toFixed(2)) : null,
      headingDeg: ((heading % 360) + 360) % 360,
      trackDeg:
        (((typeof row.track === 'number' ? row.track : heading) % 360) + 360) % 360,
      verticalRateFpm:
        typeof row.baro_rate === 'number'
          ? Math.round(row.baro_rate)
          : typeof row.geom_rate === 'number'
            ? Math.round(row.geom_rate)
            : 0,
      rollDeg: typeof row.roll === 'number' ? Number(row.roll.toFixed(1)) : 0,
      squawk: row.squawk ? String(row.squawk) : null,
      oatC: typeof row.oat === 'number' ? Math.round(row.oat) : null,
      windDirDeg: typeof row.wd === 'number' ? Math.round(row.wd) : null,
      windSpeedKt: typeof row.ws === 'number' ? Math.round(row.ws) : null,
      navAltitudeFt: typeof row.nav_altitude_mcp === 'number' ? Math.round(row.nav_altitude_mcp) : null,
      distanceNm,
      bearingDeg,
      seenSec: typeof row.seen_pos === 'number' ? Number(row.seen_pos.toFixed(1)) : 0,
      provider,
    });
  }

  return result;
}

async function fetchFromAdsbLol(radiusNm: number, airport: ServerAirportSpec): Promise<LiveAircraft[]> {
  return await fetchFromAdsbV2(
    `https://api.adsb.lol/v2/lat/${airport.lat}/lon/${airport.lon}/dist/${radiusNm}`,
    'adsb-lol',
    airport,
  );
}

async function fetchFromAdsbFi(radiusNm: number, airport: ServerAirportSpec): Promise<LiveAircraft[]> {
  return await fetchFromAdsbV2(
    `https://opendata.adsb.fi/api/v2/lat/${airport.lat}/lon/${airport.lon}/dist/${radiusNm}`,
    'adsb-fi',
    airport,
  );
}

async function fetchFromAirplanesLive(radiusNm: number, airport: ServerAirportSpec): Promise<LiveAircraft[]> {
  return await fetchFromAdsbV2(
    `https://api.airplanes.live/v2/point/${airport.lat}/${airport.lon}/${radiusNm}`,
    'airplanes-live',
    airport,
  );
}

async function fetchFromOpenSky(radiusNm: number, airport: ServerAirportSpec): Promise<LiveAircraft[]> {
  const degLat = radiusNm / 60;
  const degLon = radiusNm / (60 * Math.cos((airport.lat * Math.PI) / 180));
  const lamin = (airport.lat - degLat).toFixed(4);
  const lamax = (airport.lat + degLat).toFixed(4);
  const lomin = (airport.lon - degLon).toFixed(4);
  const lomax = (airport.lon + degLon).toFixed(4);

  const { apiBase } = getValidatedOpenSkyBaseUrl();
  const url = `${apiBase}/api/states/all?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`;

  let authHeader = await getOpenSkyAuthHeader(false);
  let response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      ...(authHeader ? { Authorization: authHeader } : {}),
    },
    signal: AbortSignal.timeout(3200),
  });

  if (response.status === 401 && getOpenSkyAuthMode() === 'oauth2') {
    authHeader = await getOpenSkyAuthHeader(true);
    if (authHeader) {
      response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          Authorization: authHeader,
        },
        signal: AbortSignal.timeout(3200),
      });
    }
  }

  if (!response.ok) {
    throw new Error(`OPENSKY_HTTP_${response.status}`);
  }

  const data = (await response.json()) as { states?: Array<Array<unknown>> };
  const rows = Array.isArray(data.states) ? data.states : [];
  const result: LiveAircraft[] = [];

  for (const s of rows) {
    const lon = s[5];
    const lat = s[6];
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const hex = String(s[0] || '').toUpperCase();
    const callsign = String(s[1] || hex || 'N/A').trim();
    const airline = inferAirline(callsign);
    const onGround = Boolean(s[8]);
    const defaultMeters = airport.elevationFt * 0.3048;
    const baroMeters = typeof s[7] === 'number' ? s[7] : typeof s[13] === 'number' ? s[13] : defaultMeters;
    const altFt = onGround ? airport.elevationFt : Math.round(baroMeters * 3.28084);
    const agl = onGround ? 0 : Math.max(0, altFt - airport.elevationFt);
    const velocityMs = typeof s[9] === 'number' ? s[9] : 0;
    const heading = typeof s[10] === 'number' ? s[10] : 0;
    const verticalMs = typeof s[11] === 'number' ? s[11] : 0;
    const { distanceNm, bearingDeg } = haversineNmAndBearing(airport.lat, airport.lon, lat, lon);

    result.push({
      id: hex || callsign,
      hex,
      callsign,
      flightNumber: null,
      registration: null,
      aircraftType: null,
      sizeClass: 'narrowbody',
      airlineName: airline.name,
      airlineColor: airline.color,
      origin: null,
      destination: null,
      lat,
      lon,
      altitudeFt: altFt,
      altitudeAglFt: agl,
      onGround,
      groundSpeedKt: Math.round(velocityMs * 1.94384),
      iasKt: null,
      tasKt: null,
      mach: null,
      headingDeg: ((heading % 360) + 360) % 360,
      trackDeg: ((heading % 360) + 360) % 360,
      verticalRateFpm: Math.round(verticalMs * 196.85),
      rollDeg: 0,
      squawk: s[14] ? String(s[14]) : null,
      oatC: null,
      windDirDeg: null,
      windSpeedKt: null,
      navAltitudeFt: null,
      distanceNm,
      bearingDeg,
      seenSec: 0,
      provider: 'opensky',
    });
  }

  return result;
}

async function resolveFlightDetails(
  callsign: string,
  hex: string,
  typeCode: string | null,
): Promise<FlightDetailsResponse> {
  const cleanCallsign = callsign.replace(/[^A-Z0-9]/g, '');
  const cleanHex = hex.replace(/[^A-F0-9]/g, '');
  const cachedRoute = routeMetaCache.get(cleanCallsign) || null;
  const cachedHex = hexMetaCache.get(cleanHex) || null;

  const airlineFallback = inferAirline(callsign);
  let callsignIata: string | null = cachedRoute?.callsignIata || inferNumericIataFallback(cleanCallsign);
  let airlineName: string | null = airlineFallback.name;
  let airlineCountry: string | null = null;
  let manufacturer: string | null = null;
  let aircraftTypeCode: string | null = typeCode || cachedHex?.aircraftType || null;
  let aircraftModel: string | null = aircraftTypeCode
    ? ICAO_AIRCRAFT_MODELS[aircraftTypeCode] || aircraftTypeCode
    : null;
  let registration: string | null = cachedHex?.registration || null;
  let registeredOwner: string | null = null;
  let origin: AirportEndpointInfo | null = null;
  let destination: AirportEndpointInfo | null = null;
  let detailSource = 'ADS-B abierto + Catálogo OACI';

  const tasks: Array<Promise<void>> = [];

  // 1. Query adsbdb.com for live callsign route (origin & destination airports + airline)
  if (cleanCallsign.length >= 3) {
    tasks.push(
      fetch(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(cleanCallsign)}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      })
        .then(async (r) => {
          if (!r.ok) return;
          const json = (await r.json()) as {
            response?: {
              flightroute?: {
                callsign_iata?: string;
                airline?: { name?: string; country?: string };
                origin?: Record<string, unknown>;
                destination?: Record<string, unknown>;
              };
            };
          };
          const fr = json.response?.flightroute;
          if (!fr) return;
          if (!callsignIata && fr.callsign_iata && !isSyntheticAlphanumericIata(fr.callsign_iata, cleanCallsign)) {
            callsignIata = fr.callsign_iata.trim().toUpperCase();
          }
          if (fr.airline?.name) airlineName = fr.airline.name;
          if (fr.airline?.country) airlineCountry = fr.airline.country;
          if (!origin && fr.origin) {
            origin = {
              iata: fr.origin.iata_code ? String(fr.origin.iata_code).toUpperCase() : null,
              icao: fr.origin.icao_code ? String(fr.origin.icao_code) : null,
              name: fr.origin.name ? String(fr.origin.name) : null,
              city: fr.origin.municipality ? String(fr.origin.municipality) : null,
              country: fr.origin.country_name ? String(fr.origin.country_name) : null,
            };
          }
          if (!destination && fr.destination) {
            destination = {
              iata: fr.destination.iata_code ? String(fr.destination.iata_code).toUpperCase() : null,
              icao: fr.destination.icao_code ? String(fr.destination.icao_code) : null,
              name: fr.destination.name ? String(fr.destination.name) : null,
              city: fr.destination.municipality ? String(fr.destination.municipality) : null,
              country: fr.destination.country_name ? String(fr.destination.country_name) : null,
            };
          }
          detailSource = 'ADSBdb + HexDB';
        })
        .catch(() => {}),
    );
  }

  // 2. Query hexdb.io for exact aircraft manufacturer, model, registration, and owner
  if (cleanHex.length === 6) {
    tasks.push(
      fetch(`https://hexdb.io/api/v1/aircraft/${encodeURIComponent(cleanHex)}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      })
        .then(async (r) => {
          if (!r.ok) return;
          const json = (await r.json()) as Record<string, unknown>;
          if (json.Manufacturer) manufacturer = String(json.Manufacturer);
          if (json.Type) aircraftModel = String(json.Type);
          if (json.ICAOTypeCode && !aircraftTypeCode) aircraftTypeCode = String(json.ICAOTypeCode);
          if (json.Registration && !registration) registration = String(json.Registration);
          if (json.RegisteredOwners) registeredOwner = String(json.RegisteredOwners);
        })
        .catch(() => {}),
    );
  }

  await Promise.all(tasks);

  // 3. Fallback route lookup via hexdb if adsbdb didn't have origin/destination
  if (!origin && !destination && cleanCallsign.length >= 3) {
    try {
      const r = await fetch(`https://hexdb.io/api/v1/route/icao/${encodeURIComponent(cleanCallsign)}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3500),
      });
      if (r.ok) {
        const json = (await r.json()) as { route?: string };
        if (json.route && json.route.includes('-')) {
          const [origCode, destCode] = json.route.split('-');
          origin = { iata: null, icao: origCode || null, name: null, city: null, country: null };
          destination = { iata: null, icao: destCode || null, name: null, city: null, country: null };
        }
      }
    } catch {
      // ignore fallback error
    }
  }

  return {
    callsign: cleanCallsign,
    callsignIata,
    hex: cleanHex,
    airlineName,
    airlineCountry,
    manufacturer,
    aircraftModel,
    aircraftTypeCode,
    registration,
    registeredOwner,
    origin,
    destination,
    detailSource,
  };
}

function classifyProviderFailure(provider: ActiveProvider, err: unknown): { cooldownMs: number; reason: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';

  if (provider === 'opensky') {
    if (name === 'TimeoutError' || msg.includes('timeout') || msg.includes('aborted')) {
      return {
        cooldownMs: 45_000,
        reason: 'OpenSky Network no responde desde este servidor cloud (bloquea rangos GCP/AWS por firewall; en local sí conecta).',
      };
    }
    if (msg.includes('401') || msg.includes('403')) {
      return {
        cooldownMs: 25_000,
        reason: 'OpenSky Network rechazó la autenticación (401/403); revisa OPENSKY_CLIENT_ID y OPENSKY_CLIENT_SECRET.',
      };
    }
    if (msg.includes('429')) {
      return {
        cooldownMs: 30_000,
        reason: 'OpenSky Network alcanzó el límite de créditos/peticiones (429).',
      };
    }
    return {
      cooldownMs: 20_000,
      reason: 'OpenSky Network no disponible temporalmente.',
    };
  }

  if (msg.includes('429')) {
    return { cooldownMs: 12_000, reason: `${provider} alcanzó temporalmente el límite de peticiones.` };
  }
  if (msg.includes('403')) {
    return { cooldownMs: 45_000, reason: `${provider} restringió el acceso desde esta IP de servidor.` };
  }
  return { cooldownMs: 10_000, reason: `${provider} temporalmente no disponible.` };
}

async function fetchWithOpenFallback(
  order: ActiveProvider[],
  radiusNm: number,
  requestedSource: DataSourceId,
  airport: ServerAirportSpec,
): Promise<{ flights: LiveAircraft[]; provider: ActiveProvider; primaryReason: string | null }> {
  let lastError: unknown = null;
  let primaryReason: string | null = null;
  const now = Date.now();

  for (const provider of order) {
    const cooldown = providerCooldownUntil.get(provider);
    if (cooldown && cooldown.until > now) {
      if (requestedSource === provider && !primaryReason) {
        primaryReason = cooldown.reason;
      }
      continue;
    }

    try {
      if (provider === 'opensky') {
        const flights = await fetchFromOpenSky(radiusNm, airport);
        providerCooldownUntil.delete('opensky');
        return { flights, provider: 'opensky', primaryReason };
      }
      if (provider === 'adsb-lol') {
        const flights = await fetchFromAdsbLol(radiusNm, airport);
        providerCooldownUntil.delete('adsb-lol');
        return { flights, provider: 'adsb-lol', primaryReason };
      }
      if (provider === 'adsb-fi') {
        const flights = await fetchFromAdsbFi(radiusNm, airport);
        providerCooldownUntil.delete('adsb-fi');
        return { flights, provider: 'adsb-fi', primaryReason };
      }
      if (provider === 'airplanes-live') {
        const flights = await fetchFromAirplanesLive(radiusNm, airport);
        providerCooldownUntil.delete('airplanes-live');
        return { flights, provider: 'airplanes-live', primaryReason };
      }
    } catch (err) {
      lastError = err;
      const failure = classifyProviderFailure(provider, err);
      providerCooldownUntil.set(provider, { until: now + failure.cooldownMs, reason: failure.reason });
      if (requestedSource === provider && !primaryReason) {
        primaryReason = failure.reason;
      }
    }
  }

  // Last-chance retry ignoring cooldowns if everything was in cooldown
  for (const provider of order) {
    try {
      if (provider === 'adsb-fi') {
        return { flights: await fetchFromAdsbFi(radiusNm, airport), provider: 'adsb-fi', primaryReason };
      }
      if (provider === 'adsb-lol') {
        return { flights: await fetchFromAdsbLol(radiusNm, airport), provider: 'adsb-lol', primaryReason };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error('ALL_OPEN_SOURCES_FAILED');
}

async function main() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/sources', (_req, res) => {
    const authMode = getOpenSkyAuthMode();
    const status: SourcesStatusResponse = {
      openskyConfigured: authMode !== 'anonymous',
      openskyAuthMode: authMode,
      adsbLolAvailable: true,
      adsbFiAvailable: true,
      airplanesLiveAvailable: true,
    };
    res.json(status);
  });

  app.get('/api/weather', async (req, res) => {
    const airport = resolveAirportPreset(req.query.icao ?? req.query.airport);
    const now = Date.now();
    const cached = weatherCache.get(airport.icao);
    if (cached && cached.expiresAt > now) {
      res.json(cached.payload);
      return;
    }

    try {
      const response = await fetch(
        `https://aviationweather.gov/api/data/metar?ids=${encodeURIComponent(airport.icao)}&format=json`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!response.ok) throw new Error(`METAR_${response.status}`);
      const rows = (await response.json()) as Array<Record<string, unknown>>;
      const metar = rows[0] || {};
      const payload: AirportWeatherResponse = {
        icao: airport.icao,
        rawMetar: metar.rawOb ? String(metar.rawOb) : null,
        tempC: typeof metar.temp === 'number' ? metar.temp : null,
        windDir:
          metar.wdir !== undefined && metar.wdir !== null
            ? typeof metar.wdir === 'number'
              ? metar.wdir
              : String(metar.wdir)
            : null,
        windSpeedKt: typeof metar.wspd === 'number' ? metar.wspd : null,
        visibilitySm: typeof metar.visib === 'number' ? metar.visib : null,
        qnhHpa: typeof metar.altim === 'number' ? metar.altim : null,
        conditions: metar.wxString ? String(metar.wxString) : null,
        observedAt: metar.reportTime ? String(metar.reportTime) : null,
      };
      weatherCache.set(airport.icao, { expiresAt: now + 180_000, payload });
      res.json(payload);
    } catch {
      res.json({
        icao: airport.icao,
        rawMetar: null,
        tempC: null,
        windDir: null,
        windSpeedKt: null,
        visibilitySm: null,
        qnhHpa: null,
        conditions: null,
        observedAt: null,
      } satisfies AirportWeatherResponse);
    }
  });

  app.get('/api/flight-details', async (req, res) => {
    const rawCallsign = typeof req.query.callsign === 'string' ? req.query.callsign.trim().toUpperCase() : '';
    const rawHex = typeof req.query.hex === 'string' ? req.query.hex.trim().toUpperCase() : '';
    const rawType = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';

    if (!/^[A-Z0-9]{0,12}$/.test(rawCallsign) || !/^[A-F0-9]{0,8}$/.test(rawHex) || !/^[A-Z0-9]{0,6}$/.test(rawType)) {
      res.status(400).json({ error: 'Parámetros de vuelo inválidos.' });
      return;
    }

    const cacheKey = `${rawCallsign}:${rawHex}:${rawType}`;
    const now = Date.now();
    const cached = detailsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.json(cached.payload);
      return;
    }

    const payload = await resolveFlightDetails(rawCallsign, rawHex, rawType || null);
    detailsCache.set(cacheKey, { expiresAt: now + 600_000, payload });
    res.json(payload);
  });

  app.get('/api/flights', async (req, res) => {
    const airport = resolveAirportPreset(req.query.airport);
    const rawSource = typeof req.query.source === 'string' ? req.query.source : 'auto';
    const source: DataSourceId = VALID_SOURCES.has(rawSource as DataSourceId)
      ? (rawSource as DataSourceId)
      : 'auto';

    const rawRadius = Number(req.query.radius);
    const radiusNm = Number.isFinite(rawRadius) ? Math.min(60, Math.max(5, Math.round(rawRadius))) : 28;

    const cacheKey = `${airport.icao}:${source}:${radiusNm}`;
    const now = Date.now();
    const cached = flightsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.json(cached.payload);
      return;
    }

    const openSkyConfigured = getOpenSkyAuthMode() !== 'anonymous';
    let flights: LiveAircraft[] = [];
    let activeProvider: ActiveProvider = 'adsb-lol';
    let fallbackNotice: string | null = null;

    const orderBySource: Record<DataSourceId, ActiveProvider[]> = {
      auto: openSkyConfigured
        ? ['opensky', 'adsb-lol', 'adsb-fi', 'airplanes-live']
        : ['adsb-lol', 'adsb-fi', 'airplanes-live', 'opensky'],
      opensky: ['opensky', 'adsb-lol', 'adsb-fi', 'airplanes-live'],
      'adsb-lol': ['adsb-lol', 'adsb-fi', 'airplanes-live', 'opensky'],
      'adsb-fi': ['adsb-fi', 'adsb-lol', 'airplanes-live', 'opensky'],
      'airplanes-live': ['airplanes-live', 'adsb-lol', 'adsb-fi', 'opensky'],
    };

    try {
      const result = await fetchWithOpenFallback(orderBySource[source], radiusNm, source, airport);
      flights = result.flights;
      activeProvider = result.provider;

      if (source !== 'auto' && activeProvider !== source) {
        const providerNames: Record<ActiveProvider, string> = {
          'adsb-lol': 'adsb.lol (ODbL 1.0)',
          opensky: 'OpenSky Network',
          'adsb-fi': 'adsb.fi Open Data',
          'airplanes-live': 'airplanes.live',
        };
        fallbackNotice = result.primaryReason
          ? `${result.primaryReason} Mostrando ${providerNames[activeProvider]}.`
          : `Fuente solicitada no disponible; mostrando datos de ${providerNames[activeProvider]}.`;
      }
    } catch {
      res.status(502).json({
        error: 'No se pudo obtener la telemetría de tráfico aéreo en este momento.',
      });
      return;
    }

    await enrichOpenFlightsMetadata(flights);
    flights.sort((a, b) => a.distanceNm - b.distanceNm);

    const payload: FlightsApiResponse = {
      flights,
      activeProvider,
      requestedSource: source,
      fallbackNotice,
      timestamp: new Date().toISOString(),
      airport: {
        icao: airport.icao,
        iata: airport.iata,
        name: airport.name,
        lat: airport.lat,
        lon: airport.lon,
        elevationFt: airport.elevationFt,
      },
    };

    flightsCache.set(cacheKey, { expiresAt: now + 3000, payload });
    res.json(payload);
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not built');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`OpenRadar3D server listening on http://0.0.0.0:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
