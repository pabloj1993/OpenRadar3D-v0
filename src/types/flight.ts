export type DataSourceId = 'auto' | 'adsb-lol' | 'opensky' | 'adsb-fi' | 'airplanes-live';

export type ActiveProvider = 'adsb-lol' | 'opensky' | 'adsb-fi' | 'airplanes-live';

export type AppPageId = 'radar' | 'project' | 'about' | 'contact';

export type AircraftSizeClass = 'widebody' | 'narrowbody' | 'regional' | 'light' | 'helicopter' | 'ground-vehicle';

export type LightingMode = 'day' | 'dusk' | 'night';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type CameraPresetId =
  | 'overview'
  | 't4'
  | 't4s'
  | 't123'
  | 'tower'
  | 'runway32'
  | 'runway18'
  | 'terminal'
  | 'runways';

export interface LiveAircraft {
  id: string;
  hex: string;
  callsign: string;
  flightNumber: string | null;
  registration: string | null;
  aircraftType: string | null;
  sizeClass: AircraftSizeClass;
  airlineName: string | null;
  airlineColor: string;
  origin: string | null;
  destination: string | null;
  lat: number;
  lon: number;
  altitudeFt: number;
  altitudeAglFt: number;
  onGround: boolean;
  groundSpeedKt: number;
  iasKt: number | null;
  tasKt: number | null;
  mach: number | null;
  headingDeg: number;
  trackDeg: number;
  verticalRateFpm: number;
  rollDeg: number;
  squawk: string | null;
  oatC: number | null;
  windDirDeg: number | null;
  windSpeedKt: number | null;
  navAltitudeFt: number | null;
  distanceNm: number;
  bearingDeg: number;
  seenSec: number;
  provider: ActiveProvider;
}

export interface AirportEndpointInfo {
  iata: string | null;
  icao: string | null;
  name: string | null;
  city: string | null;
  country: string | null;
}

export interface FlightDetailsResponse {
  callsign: string;
  callsignIata: string | null;
  hex: string;
  airlineName: string | null;
  airlineCountry: string | null;
  manufacturer: string | null;
  aircraftModel: string | null;
  aircraftTypeCode: string | null;
  registration: string | null;
  registeredOwner: string | null;
  origin: AirportEndpointInfo | null;
  destination: AirportEndpointInfo | null;
  detailSource: string;
}

export interface FlightsApiResponse {
  flights: LiveAircraft[];
  activeProvider: ActiveProvider;
  requestedSource: DataSourceId;
  fallbackNotice: string | null;
  timestamp: string;
  airport: {
    icao: string;
    iata: string;
    name: string;
    lat: number;
    lon: number;
    elevationFt: number;
  };
}

export interface SourcesStatusResponse {
  openskyConfigured: boolean;
  openskyAuthMode: 'oauth2' | 'token' | 'basic' | 'anonymous';
  adsbLolAvailable: boolean;
  adsbFiAvailable: boolean;
  airplanesLiveAvailable: boolean;
}

export interface AirportWeatherResponse {
  icao: string;
  rawMetar: string | null;
  tempC: number | null;
  windDir: string | number | null;
  windSpeedKt: number | null;
  visibilitySm: number | null;
  qnhHpa: number | null;
  conditions: string | null;
  observedAt: string | null;
}
