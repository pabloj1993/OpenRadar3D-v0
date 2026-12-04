import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Globe,
  List,
  Moon,
  Plane,
  RefreshCw,
  Route,
  Search,
  SlidersHorizontal,
  Sun,
  Sunset,
  Video,
  X,
} from 'lucide-react';
import {
  AIRPORTS,
  CONTINENTS,
  getAirportCameraPresets,
  getAirportsByCountry,
  getCountriesByContinent,
  type AirportSpec,
  type ContinentId,
} from '../data/airports.ts';
import { AdSenseSlot } from './AdSenseSlot.tsx';
import type {
  ActiveProvider,
  AirportWeatherResponse,
  AppPageId,
  CameraPresetId,
  DataSourceId,
  FlightDetailsResponse,
  GraphicsQuality,
  LightingMode,
  LiveAircraft,
  SourcesStatusResponse,
} from '../types/flight.ts';

interface RadarOverlayProps {
  airport: AirportSpec;
  onSelectAirport: (airport: AirportSpec) => void;
  flights: LiveAircraft[];
  selectedFlight: LiveAircraft | null;
  flightDetails: FlightDetailsResponse | null;
  isDetailsLoading: boolean;
  onSelectFlight: (id: string | null) => void;
  activeProvider: ActiveProvider;
  requestedSource: DataSourceId;
  onChangeSource: (src: DataSourceId) => void;
  sourcesStatus: SourcesStatusResponse;
  fallbackNotice: string | null;
  weather: AirportWeatherResponse | null;
  lastUpdated: string | null;
  isLoading: boolean;
  errorMessage: string | null;
  onManualRefresh: () => void;
  lightingMode: LightingMode;
  onChangeLighting: (mode: LightingMode) => void;
  graphicsQuality: GraphicsQuality;
  onChangeGraphicsQuality: (quality: GraphicsQuality) => void;
  visibilityScale: number;
  onToggleScale: () => void;
  showTrails: boolean;
  onToggleTrails: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  followSelected: boolean;
  onToggleFollow: () => void;
  activePreset: CameraPresetId;
  onSelectPreset: (presetId: CameraPresetId) => void;
  onFocusSelected: () => void;
  onNavigate: (page: AppPageId) => void;
}

const PROVIDER_LABELS: Record<ActiveProvider, string> = {
  'adsb-lol': 'adsb.lol (ODbL 1.0)',
  opensky: 'OpenSky Network',
  'adsb-fi': 'adsb.fi Open Data',
  'airplanes-live': 'airplanes.live',
};

export function RadarOverlay({
  airport,
  onSelectAirport,
  flights,
  selectedFlight,
  flightDetails,
  isDetailsLoading,
  onSelectFlight,
  activeProvider,
  requestedSource,
  onChangeSource,
  sourcesStatus,
  fallbackNotice,
  weather,
  lastUpdated,
  isLoading,
  errorMessage,
  onManualRefresh,
  lightingMode,
  onChangeLighting,
  graphicsQuality,
  onChangeGraphicsQuality,
  visibilityScale,
  onToggleScale,
  showTrails,
  onToggleTrails,
  showLabels,
  onToggleLabels,
  followSelected,
  onToggleFollow,
  activePreset,
  onSelectPreset,
  onFocusSelected,
  onNavigate: _onNavigate,
}: RadarOverlayProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [flightListOpen, setFlightListOpen] = useState(false);
  const [airportMenuOpen, setAirportMenuOpen] = useState(false);
  const [airportSearch, setAirportSearch] = useState('');
  const [selectedContinent, setSelectedContinent] = useState<ContinentId | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'air' | 'ground'>('all');
  const airportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setAirportMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!airportMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (airportMenuRef.current && !airportMenuRef.current.contains(e.target as Node)) {
        setAirportMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [airportMenuOpen]);

  const cameraPresets = useMemo(() => getAirportCameraPresets(airport), [airport]);

  const filteredAirports = useMemo(() => {
    const q = airportSearch.trim().toLowerCase();
    if (!q) return [];
    return AIRPORTS.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.shortName.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q) ||
        a.continent.toLowerCase().includes(q) ||
        a.icao.toLowerCase().includes(q) ||
        a.iata.toLowerCase().includes(q) ||
        a.subdomain.toLowerCase().includes(q),
    );
  }, [airportSearch]);

  const continentSummaries = useMemo(
    () =>
      CONTINENTS.map((cont) => {
        const countries = getCountriesByContinent(cont);
        const airportCount = AIRPORTS.filter((a) => a.continent === cont).length;
        return { continent: cont, countryCount: countries.length, airportCount };
      }),
    [],
  );

  const countrySummaries = useMemo(() => {
    if (!selectedContinent) return [];
    return getCountriesByContinent(selectedContinent).map((country) => ({
      country,
      airportCount: getAirportsByCountry(selectedContinent, country).length,
    }));
  }, [selectedContinent]);

  const airportsInSelectedCountry = useMemo(() => {
    if (!selectedContinent || !selectedCountry) return [];
    return getAirportsByCountry(selectedContinent, selectedCountry);
  }, [selectedContinent, selectedCountry]);

  const getSceneBadgeLabel = (item: AirportSpec): string => {
    if (item.sceneType === 'full-3d') return '3D completo';
    if (item.sceneType === 'detailed-es-3d') return '3D detallado';
    return item.runways.length === 1 ? '1 pista 3D' : `${item.runways.length} pistas 3D`;
  };

  const filteredFlights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flights.filter((f) => {
      if (filterMode === 'air' && f.onGround) return false;
      if (filterMode === 'ground' && !f.onGround) return false;
      if (!q) return true;
      return (
        (f.flightNumber || '').toLowerCase().includes(q) ||
        f.callsign.toLowerCase().includes(q) ||
        (f.airlineName || '').toLowerCase().includes(q) ||
        (f.registration || '').toLowerCase().includes(q) ||
        (f.aircraftType || '').toLowerCase().includes(q) ||
        f.hex.toLowerCase().includes(q)
      );
    });
  }, [flights, searchQuery, filterMode]);

  const airborneCount = useMemo(() => flights.filter((f) => !f.onGround).length, [flights]);
  const groundCount = flights.length - airborneCount;

  const formattedTime = useMemo(() => {
    if (!lastUpdated) return '--:--:--';
    try {
      return new Date(lastUpdated).toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '--:--:--';
    }
  }, [lastUpdated]);

  const windText =
    weather && weather.windSpeedKt !== null
      ? `${weather.windDir ?? 'VRB'}${typeof weather.windDir === 'number' ? '°' : ''} · ${weather.windSpeedKt} kt`
      : null;

  const resolvedOriginCode =
    flightDetails?.origin?.iata || flightDetails?.origin?.icao || selectedFlight?.origin || null;
  const resolvedDestCode =
    flightDetails?.destination?.iata ||
    flightDetails?.destination?.icao ||
    selectedFlight?.destination ||
    null;

  const selectedCommercialCode = selectedFlight
    ? selectedFlight.flightNumber ||
      (flightDetails?.callsignIata && flightDetails.callsignIata !== selectedFlight.callsign
        ? flightDetails.callsignIata
        : null)
    : null;
  const selectedPrimaryCode = selectedFlight
    ? selectedCommercialCode || selectedFlight.callsign
    : '';

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between">
      {/* Top Row: Compact Airport Header + Airport Selector (Top-Left) + Flight Side Panel (Top-Right) */}
      <div className="flex items-start justify-between gap-4 p-4 sm:p-5">
        <div ref={airportMenuRef} className="pointer-events-auto relative max-w-xl">
          <div className="rounded-xl border border-white/10 bg-[#0B101B]/92 px-3.5 py-2.5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight text-white truncate">
                  {airport.name}
                </h1>
                <span className="font-mono-tabular text-xs font-medium text-sky-400 whitespace-nowrap shrink-0">
                  {airport.icao} / {airport.iata}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAirportMenuOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setSelectedContinent(null);
                      setSelectedCountry(null);
                      setAirportSearch('');
                    }
                    return next;
                  });
                }}
                aria-expanded={airportMenuOpen}
                aria-label="Seleccionar otro aeropuerto"
                className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5 text-sky-400" />
                <span>Aeropuertos</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                    airportMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
              <span className="font-mono-tabular text-slate-200">{flights.length} aeronaves</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{airborneCount} en vuelo</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{groundCount} en tierra</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-sky-300">{PROVIDER_LABELS[activeProvider]}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono-tabular text-slate-400">{formattedTime}</span>
            </div>

            {(windText || weather?.tempC !== null || fallbackNotice || errorMessage) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/10 pt-1.5 text-[11px] text-slate-400">
                {weather && (windText || weather.tempC !== null) && (
                  <span className="font-mono-tabular text-slate-300">
                    METAR{windText ? ` · Viento ${windText}` : ''}
                    {weather.tempC !== null ? ` · ${weather.tempC}°C` : ''}
                    {weather.qnhHpa !== null ? ` · QNH ${Math.round(weather.qnhHpa)} hPa` : ''}
                  </span>
                )}
                {fallbackNotice && <span className="text-amber-300">{fallbackNotice}</span>}
                {errorMessage && <span className="text-rose-400">{errorMessage}</span>}
              </div>
            )}
          </div>

          {airportMenuOpen && (
            <div className="mt-2 w-full sm:w-[440px] rounded-xl border border-white/15 bg-[#0B101B]/98 p-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={airportSearch}
                    onChange={(e) => setAirportSearch(e.target.value)}
                    placeholder="Buscar aeropuerto, país, OACI o IATA..."
                    className="w-full rounded-lg border border-white/10 bg-[#070B12] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAirportMenuOpen(false)}
                  aria-label="Cerrar selector de aeropuertos"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {airportSearch.trim() === '' && (
                <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
                  <div className="flex items-center gap-1 min-w-0 truncate">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedContinent(null);
                        setSelectedCountry(null);
                      }}
                      className={`transition-colors cursor-pointer ${
                        selectedContinent === null
                          ? 'font-semibold text-sky-400'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Continentes
                    </button>
                    {selectedContinent && (
                      <>
                        <ChevronRight className="h-3 w-3 text-slate-600 shrink-0" />
                        <button
                          type="button"
                          onClick={() => setSelectedCountry(null)}
                          className={`transition-colors cursor-pointer ${
                            selectedCountry === null
                              ? 'font-semibold text-sky-400'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {selectedContinent}
                        </button>
                      </>
                    )}
                    {selectedCountry && (
                      <>
                        <ChevronRight className="h-3 w-3 text-slate-600 shrink-0" />
                        <span className="font-semibold text-sky-400 truncate">
                          {selectedCountry}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 whitespace-nowrap shrink-0">
                    {selectedContinent === null
                      ? 'Paso 1 · Continente'
                      : selectedCountry === null
                        ? 'Paso 2 · País'
                        : 'Paso 3 · Aeropuerto'}
                  </span>
                </div>
              )}

              <div className="radar-scroll mt-2 max-h-72 overflow-y-auto divide-y divide-white/5">
                {airportSearch.trim() !== '' ? (
                  filteredAirports.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      No hay aeropuertos que coincidan con «{airportSearch}».
                    </div>
                  ) : (
                    filteredAirports.map((item) => {
                      const isCurrent = item.icao === airport.icao;
                      return (
                        <button
                          key={item.icao}
                          type="button"
                          onClick={() => {
                            onSelectAirport(item);
                            setAirportMenuOpen(false);
                            setAirportSearch('');
                            setSelectedContinent(null);
                            setSelectedCountry(null);
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left transition-colors rounded-lg cursor-pointer ${
                            isCurrent ? 'bg-sky-500/20 text-white' : 'hover:bg-white/5 text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-tabular text-xs font-semibold text-sky-400">
                                {item.icao}/{item.iata}
                              </span>
                              <span className="text-xs font-medium text-white truncate">
                                {item.shortName}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                              {item.city}, {item.country} · {item.subdomain}.openradar3d.com
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] text-slate-400">
                              {getSceneBadgeLabel(item)}
                            </span>
                            {isCurrent && <Check className="h-3.5 w-3.5 text-sky-400" />}
                          </div>
                        </button>
                      );
                    })
                  )
                ) : selectedContinent === null ? (
                  continentSummaries.map(({ continent, countryCount, airportCount }) => {
                    const hasActive = airport.continent === continent;
                    return (
                      <button
                        key={continent}
                        type="button"
                        onClick={() => {
                          setSelectedContinent(continent);
                          setSelectedCountry(null);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors rounded-lg hover:bg-white/5 text-slate-200 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-white">{continent}</span>
                            {hasActive && (
                              <span className="text-[10px] font-medium text-sky-400">
                                Actual: {airport.iata}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {countryCount} {countryCount === 1 ? 'país' : 'países'} · {airportCount}{' '}
                            {airportCount === 1 ? 'aeropuerto' : 'aeropuertos'}
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })
                ) : selectedCountry === null ? (
                  countrySummaries.map(({ country, airportCount }) => {
                    const hasActive =
                      airport.continent === selectedContinent && airport.country === country;
                    return (
                      <button
                        key={country}
                        type="button"
                        onClick={() => setSelectedCountry(country)}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left transition-colors rounded-lg hover:bg-white/5 text-slate-200 cursor-pointer"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="text-xs font-medium text-white truncate">{country}</span>
                          {hasActive && (
                            <span className="text-[10px] font-medium text-sky-400 shrink-0">
                              {airport.iata}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400">
                            {airportCount} {airportCount === 1 ? 'aeropuerto' : 'aeropuertos'}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </button>
                    );
                  })
                ) : (
                  airportsInSelectedCountry.map((item) => {
                    const isCurrent = item.icao === airport.icao;
                    return (
                      <button
                        key={item.icao}
                        type="button"
                        onClick={() => {
                          onSelectAirport(item);
                          setAirportMenuOpen(false);
                          setAirportSearch('');
                          setSelectedContinent(null);
                          setSelectedCountry(null);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left transition-colors rounded-lg cursor-pointer ${
                          isCurrent ? 'bg-sky-500/20 text-white' : 'hover:bg-white/5 text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-xs font-semibold text-sky-400">
                              {item.icao}/{item.iata}
                            </span>
                            <span className="text-xs font-medium text-white truncate">
                              {item.shortName}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                            {item.city} · {item.subdomain}.openradar3d.com
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400">
                            {getSceneBadgeLabel(item)}
                          </span>
                          {isCurrent && <Check className="h-3.5 w-3.5 text-sky-400" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Rich Side Panel for Selected Flight */}
        {selectedFlight && (
          <aside className="pointer-events-auto w-[340px] sm:w-[390px] max-h-[calc(100vh-200px)] flex flex-col rounded-xl border border-white/15 bg-[#0B101B]/96 shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 border-b border-white/10">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-3.5 w-1.5 rounded-sm shrink-0"
                    style={{ backgroundColor: selectedFlight.airlineColor }}
                    aria-hidden="true"
                  />
                  <h2 className="font-mono-tabular text-xl font-semibold text-white truncate">
                    {selectedPrimaryCode}
                  </h2>
                  {selectedCommercialCode && selectedCommercialCode !== selectedFlight.callsign && (
                    <span className="font-mono-tabular text-xs text-sky-300 whitespace-nowrap">
                      / {selectedFlight.callsign}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-300 truncate">
                  {flightDetails?.airlineName || selectedFlight.airlineName || 'Operador desconocido'}
                  {flightDetails?.airlineCountry ? ` · ${flightDetails.airlineCountry}` : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectFlight(null)}
                aria-label="Cerrar panel de vuelo"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="radar-scroll overflow-y-auto px-4 py-3 space-y-3.5 text-xs">
              {/* Origin -> Destination Route Section */}
              <div className="rounded-lg border border-white/10 bg-[#070B12] p-3">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                  <span>Ruta del vuelo</span>
                  <span>{selectedFlight.onGround ? 'En plataforma / pista' : 'En vuelo'}</span>
                </div>

                {isDetailsLoading && !resolvedOriginCode && !resolvedDestCode ? (
                  <div className="py-2 text-center text-slate-400">
                    Consultando origen y destino en tiempo real...
                  </div>
                ) : resolvedOriginCode || resolvedDestCode ? (
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <div className="min-w-0">
                      <div className="font-mono-tabular text-lg font-bold text-white">
                        {resolvedOriginCode || '---'}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {flightDetails?.origin?.city || flightDetails?.origin?.name || 'Origen'}
                      </div>
                      {flightDetails?.origin?.country && (
                        <div className="text-[10px] text-slate-500 truncate">
                          {flightDetails.origin.country}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-center px-1 text-sky-400">
                      <ArrowRight className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 text-right">
                      <div className="font-mono-tabular text-lg font-bold text-white">
                        {resolvedDestCode || '---'}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {flightDetails?.destination?.city ||
                          flightDetails?.destination?.name ||
                          'Destino'}
                      </div>
                      {flightDetails?.destination?.country && (
                        <div className="text-[10px] text-slate-500 truncate">
                          {flightDetails.destination.country}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="py-1.5 text-slate-400">
                    Ruta no publicada para este vuelo ({selectedPrimaryCode}
                    {selectedCommercialCode && selectedCommercialCode !== selectedFlight.callsign
                      ? ` / ${selectedFlight.callsign}`
                      : ''}
                    ).
                  </div>
                )}
              </div>

              {/* Aircraft Model & Registration */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-400">Aeronave</div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-white">
                    {flightDetails?.manufacturer &&
                    flightDetails?.aircraftModel &&
                    !flightDetails.aircraftModel
                      .toLowerCase()
                      .includes(flightDetails.manufacturer.toLowerCase())
                      ? `${flightDetails.manufacturer} ${flightDetails.aircraftModel}`
                      : flightDetails?.aircraftModel ||
                        selectedFlight.aircraftType ||
                        'Modelo no reportado'}
                  </span>
                  {(flightDetails?.aircraftTypeCode || selectedFlight.aircraftType) && (
                    <span className="font-mono-tabular text-xs text-sky-300 shrink-0">
                      OACI {flightDetails?.aircraftTypeCode || selectedFlight.aircraftType}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 font-mono-tabular">
                  <span>Indicativo ATC: {selectedFlight.callsign}</span>
                  <span className="text-slate-600">·</span>
                  <span>
                    Matrícula: {flightDetails?.registration || selectedFlight.registration || 'N/D'}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span>Hex: {selectedFlight.hex || 'N/D'}</span>
                  {selectedFlight.squawk && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span>Squawk: {selectedFlight.squawk}</span>
                    </>
                  )}
                </div>
                {flightDetails?.registeredOwner && (
                  <div className="text-[11px] text-slate-400 truncate">
                    Propietario / Operador: {flightDetails.registeredOwner}
                  </div>
                )}
              </div>

              {/* Live Flight Telemetry Grid */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-white/10 pt-3">
                <div>
                  <div className="text-slate-400">Altitud MSL / AGL</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-medium text-white">
                    {selectedFlight.onGround
                      ? 'Superficie'
                      : `${selectedFlight.altitudeFt.toLocaleString('es-ES')} ft`}
                  </div>
                  {!selectedFlight.onGround && (
                    <div className="font-mono-tabular text-[11px] text-slate-400">
                      {Math.round(selectedFlight.altitudeAglFt * 0.3048)} m sobre pista
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-slate-400">Velocidad suelo (GS)</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-medium text-white">
                    {selectedFlight.groundSpeedKt} kt
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-400">
                    {Math.round(selectedFlight.groundSpeedKt * 1.852)} km/h
                    {selectedFlight.mach ? ` · M ${selectedFlight.mach}` : ''}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">Rumbo y alabeo</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-medium text-white">
                    {Math.round(selectedFlight.headingDeg).toString().padStart(3, '0')}°
                    <span className="ml-1.5 text-xs text-slate-400">
                      (roll {selectedFlight.rollDeg > 0 ? '+' : ''}
                      {selectedFlight.rollDeg}°)
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">Velocidad vertical</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-medium text-white">
                    {selectedFlight.verticalRateFpm > 0
                      ? `+${selectedFlight.verticalRateFpm}`
                      : selectedFlight.verticalRateFpm}{' '}
                    fpm
                  </div>
                </div>

                {(selectedFlight.iasKt !== null || selectedFlight.tasKt !== null) && (
                  <div>
                    <div className="text-slate-400">IAS / TAS</div>
                    <div className="mt-0.5 font-mono-tabular text-xs font-medium text-slate-200">
                      {selectedFlight.iasKt ?? '--'} kt / {selectedFlight.tasKt ?? '--'} kt
                    </div>
                  </div>
                )}

                {(selectedFlight.windSpeedKt !== null || selectedFlight.oatC !== null) && (
                  <div>
                    <div className="text-slate-400">Viento en vuelo / OAT</div>
                    <div className="mt-0.5 font-mono-tabular text-xs font-medium text-slate-200">
                      {selectedFlight.windDirDeg ?? '--'}° {selectedFlight.windSpeedKt ?? '--'} kt
                      {selectedFlight.oatC !== null ? ` · ${selectedFlight.oatC}°C` : ''}
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-slate-400">Distancia a {airport.icao}</div>
                  <div className="mt-0.5 font-mono-tabular text-xs font-medium text-slate-200">
                    {selectedFlight.distanceNm} NM · Marcación {selectedFlight.bearingDeg}°
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">Coordenadas</div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-300">
                    {selectedFlight.lat.toFixed(4)}°, {selectedFlight.lon.toFixed(4)}°
                  </div>
                </div>
              </div>

              {flightDetails?.detailSource && (
                <div className="text-[10px] text-slate-500 border-t border-white/5 pt-2">
                  Datos de ruta y aeronave: {flightDetails.detailSource}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center gap-2 px-4 py-3 border-t border-white/10 bg-[#080C16]">
              <button
                type="button"
                onClick={onToggleFollow}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  followSelected
                    ? 'bg-sky-500 text-white hover:bg-sky-400'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                {followSelected ? 'Siguiendo vuelo' : 'Seguir cámara'}
              </button>
              <button
                type="button"
                onClick={onFocusSelected}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Centrar
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Row: Collapsible Control Dock (Left) + Slim Bar-Height AdSense Banner (Right) */}
      <div className="pointer-events-none w-full px-3 pb-3 sm:px-4 sm:pb-4">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col md:flex-row items-center md:items-end justify-between gap-2">
          {/* Left: Flight List Drawer + Controls Toggle + Main Control Dock */}
          <div className="pointer-events-none flex-1 w-full min-w-0 flex flex-col items-start">
            {!dockCollapsed && flightListOpen && (
              <div className="pointer-events-auto mb-2 w-full rounded-xl border border-white/10 bg-[#0B101B]/95 p-3 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar indicativo, aerolínea, matrícula o modelo..."
                      className="w-full rounded-lg border border-white/10 bg-[#070B12] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-[#070B12] p-0.5 border border-white/10">
                    {(
                      [
                        { id: 'all', label: `Todos (${flights.length})` },
                        { id: 'air', label: `En vuelo (${airborneCount})` },
                        { id: 'ground', label: `Tierra (${groundCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterMode(tab.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          filterMode === tab.id
                            ? 'bg-sky-500 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFlightListOpen(false)}
                    aria-label="Cerrar lista de vuelos"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="radar-scroll mt-2 max-h-56 overflow-y-auto divide-y divide-white/5">
                  {filteredFlights.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      No se encontraron aeronaves que coincidan con el filtro actual.
                    </div>
                  ) : (
                    filteredFlights.map((f) => {
                      const isSel = selectedFlight?.id === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            onSelectFlight(f.id);
                            setFlightListOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                            isSel ? 'bg-sky-500/20 text-white' : 'hover:bg-white/5 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="inline-block h-3 w-1 rounded-sm shrink-0"
                              style={{ backgroundColor: f.airlineColor }}
                              aria-hidden="true"
                            />
                            <div className="flex items-baseline gap-1.5 min-w-[92px] shrink-0">
                              <span className="font-mono-tabular font-semibold text-white">
                                {f.flightNumber || f.callsign}
                              </span>
                              {f.flightNumber && f.flightNumber !== f.callsign && (
                                <span className="font-mono-tabular text-[10px] text-slate-400">
                                  {f.callsign}
                                </span>
                              )}
                            </div>
                            <span className="text-slate-300 truncate">
                              {f.airlineName}
                              {f.aircraftType ? ` · ${f.aircraftType}` : ''}
                              {f.registration ? ` · ${f.registration}` : ''}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 font-mono-tabular text-[11px] text-slate-300 shrink-0">
                            <span>{f.onGround ? 'Tierra' : `${f.altitudeFt.toLocaleString('es-ES')} ft`}</span>
                            <span className="text-slate-500">·</span>
                            <span>{f.groundSpeedKt} kt</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-sky-300">{f.distanceNm} NM</span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            <div className="pointer-events-auto mb-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B101B]/92 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap"
                title="Atajo de teclado: H"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Mostrar controles (H)
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Ocultar controles (H)
                  </>
                )}
              </button>
              {!dockCollapsed && (
                <span className="hidden xl:inline-block rounded-lg border border-white/10 bg-[#0B101B]/88 px-2.5 py-1 text-[11px] text-slate-400">
                  Arrastrar izq.: mover mapa · Clic der.: rotar 3D · Rueda: zoom
                </span>
              )}
            </div>

            <div
              className={`pointer-events-auto w-full rounded-xl border border-white/12 bg-[#0B101B]/94 px-3 py-2 shadow-2xl transition-transform duration-200 ${
                dockCollapsed
                  ? 'translate-y-[140%] pointer-events-none opacity-0 h-0 p-0 overflow-hidden border-0'
                  : 'translate-y-0 opacity-100'
              }`}
            >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setFlightListOpen((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                flightListOpen
                  ? 'bg-sky-500 text-white'
                  : 'bg-white/10 text-slate-100 hover:bg-white/15'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Vuelos ({flights.length})
            </button>

            <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#070B12] p-0.5 border border-white/10">
              <Compass className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-400 shrink-0" />
              {cameraPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activePreset === preset.id && !followSelected
                      ? 'bg-sky-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-0.5 rounded-lg bg-[#070B12] p-0.5 border border-white/10">
                {(
                  [
                    { id: 'day', label: 'Día', Icon: Sun },
                    { id: 'dusk', label: 'Ocaso', Icon: Sunset },
                    { id: 'night', label: 'Noche', Icon: Moon },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeLighting(id)}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      lightingMode === id
                        ? 'bg-amber-500/25 text-amber-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>

              <div
                className="flex items-center gap-0.5 rounded-lg bg-[#070B12] p-0.5 border border-white/10"
                title="Nivel de detalle y resolución gráfica (Bajo, Medio, Alto)"
              >
                <SlidersHorizontal className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-400 shrink-0" />
                {(
                  [
                    { id: 'low', label: 'Bajo' },
                    { id: 'medium', label: 'Medio' },
                    { id: 'high', label: 'Alto' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onChangeGraphicsQuality(q.id)}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      graphicsQuality === q.id
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onToggleScale}
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  visibilityScale > 1
                    ? 'border-sky-500/40 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
                title="Alternar tamaño visual de las aeronaves"
              >
                <Plane className="h-3.5 w-3.5" />
                {visibilityScale > 1 ? '2.5×' : '1×'}
              </button>

              <button
                type="button"
                onClick={onToggleTrails}
                title="Mostrar u ocultar las estelas de trayectoria 3D detrás de cada avión en vuelo"
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showTrails
                    ? 'border-sky-500/40 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                <Route className="h-3.5 w-3.5" />
                Estelas
              </button>

              <button
                type="button"
                onClick={onToggleLabels}
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showLabels
                    ? 'border-sky-500/40 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {showLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                Etiquetas
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Fuente de datos de tráfico aéreo"
                value={requestedSource}
                onChange={(e) => onChangeSource(e.target.value as DataSourceId)}
                className="rounded-lg border border-white/10 bg-[#070B12] px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-sky-500 focus:outline-none cursor-pointer"
              >
                <option value="auto">Fuente: Automática</option>
                <option value="adsb-lol">adsb.lol (ODbL 1.0)</option>
                <option value="opensky">
                  OpenSky Network {sourcesStatus.openskyConfigured ? '(API Activa)' : '(Anónima)'}
                </option>
                <option value="adsb-fi">adsb.fi (Open Data)</option>
                <option value="airplanes-live">airplanes.live (Libre)</option>
              </select>

              <button
                type="button"
                onClick={onManualRefresh}
                disabled={isLoading}
                aria-label="Actualizar posiciones ahora"
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Slim 320x50 Google AdSense Banner matching Control Bar Height */}
          <aside
            aria-label="Publicidad"
            className="pointer-events-auto shrink-0 w-[322px] max-w-full h-[52px] rounded-xl border border-white/10 bg-[#0B101B]/92 shadow-xl overflow-hidden flex items-center justify-center"
          >
            <AdSenseSlot
              slot="6865106765"
              width={320}
              height={50}
              className="w-[320px] h-[50px] overflow-hidden flex items-center justify-center"
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
