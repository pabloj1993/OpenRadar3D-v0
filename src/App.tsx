import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AboutPage } from './components/AboutPage.tsx';
import { BarajasViewport } from './components/BarajasViewport.tsx';
import { ContactPage } from './components/ContactPage.tsx';
import { ProjectPage } from './components/ProjectPage.tsx';
import { RadarOverlay } from './components/RadarOverlay.tsx';
import { TopNavBar } from './components/TopNavBar.tsx';
import { resolveInitialAirportFromLocation, type AirportSpec } from './data/airports.ts';
import type {
  ActiveProvider,
  AirportWeatherResponse,
  AppPageId,
  CameraPresetId,
  DataSourceId,
  FlightDetailsResponse,
  FlightsApiResponse,
  GraphicsQuality,
  LightingMode,
  LiveAircraft,
  SourcesStatusResponse,
} from './types/flight.ts';

export default function App() {
  const [activePage, setActivePage] = useState<AppPageId>('radar');
  const [activeAirport, setActiveAirport] = useState<AirportSpec>(() =>
    resolveInitialAirportFromLocation(),
  );
  const [flights, setFlights] = useState<LiveAircraft[]>([]);
  const [selectedFlightId, setSelectedFlightId] = useState<string | null>(null);
  const [flightDetails, setFlightDetails] = useState<FlightDetailsResponse | null>(null);
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);

  const [requestedSource, setRequestedSource] = useState<DataSourceId>('auto');
  const [activeProvider, setActiveProvider] = useState<ActiveProvider>('adsb-lol');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [sourcesStatus, setSourcesStatus] = useState<SourcesStatusResponse>({
    openskyConfigured: false,
    openskyAuthMode: 'anonymous',
    adsbLolAvailable: true,
    adsbFiAvailable: true,
    airplanesLiveAvailable: true,
  });
  const [weather, setWeather] = useState<AirportWeatherResponse | null>(null);

  const [lightingMode, setLightingMode] = useState<LightingMode>('dusk');
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>('medium');
  const [visibilityScale, setVisibilityScale] = useState<number>(1);
  const [showTrails, setShowTrails] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [followSelected, setFollowSelected] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [cameraCommand, setCameraCommand] = useState<{ presetId: CameraPresetId; seq: number } | null>(null);
  const [focusFlightSeq, setFocusFlightSeq] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  const loadFlights = useCallback(
    async (airportIcao: string, radiusNm: number, source: DataSourceId, force = false) => {
      if (inFlightRef.current && !force) return;
      if (force) {
        abortRef.current?.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      inFlightRef.current = true;

      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          airport: airportIcao,
          source,
          radius: String(radiusNm),
        });
        const res = await fetch(`/api/flights?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP_${res.status}`);
        }
        const data = (await res.json()) as FlightsApiResponse;
        setFlights(data.flights);
        setActiveProvider(data.activeProvider);
        setFallbackNotice(data.fallbackNotice);
        setLastUpdated(data.timestamp);
        setErrorMessage(null);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setErrorMessage('Error temporal al consultar posiciones en vivo.');
      } finally {
        if (abortRef.current === controller) {
          inFlightRef.current = false;
        }
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    document.title = `OpenRadar3D · ${activeAirport.iata} (${activeAirport.icao})`;
  }, [activeAirport]);

  useEffect(() => {
    fetch('/api/sources')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SourcesStatusResponse | null) => {
        if (data) setSourcesStatus(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchWeather = () => {
      fetch(`/api/weather?icao=${encodeURIComponent(activeAirport.icao)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: AirportWeatherResponse | null) => {
          if (!cancelled && data) setWeather(data);
        })
        .catch(() => {});
    };

    setWeather(null);
    fetchWeather();
    const weatherTimer = window.setInterval(fetchWeather, 180_000);
    return () => {
      cancelled = true;
      window.clearInterval(weatherTimer);
    };
  }, [activeAirport.icao]);

  useEffect(() => {
    loadFlights(activeAirport.icao, activeAirport.defaultRadiusNm, requestedSource, true);
    const timer = window.setInterval(() => {
      loadFlights(activeAirport.icao, activeAirport.defaultRadiusNm, requestedSource, false);
    }, 4000);
    return () => {
      window.clearInterval(timer);
      abortRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [activeAirport.icao, activeAirport.defaultRadiusNm, requestedSource, loadFlights]);

  const selectedFlight = useMemo(
    () => flights.find((f) => f.id === selectedFlightId) || null,
    [flights, selectedFlightId],
  );

  // Fetch live origin, destination, and aircraft model details whenever selected flight changes
  const selectedKey = selectedFlight
    ? `${selectedFlight.id}:${selectedFlight.callsign}:${selectedFlight.hex}:${selectedFlight.aircraftType || ''}`
    : '';

  useEffect(() => {
    if (!selectedFlight) {
      setFlightDetails(null);
      setIsDetailsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsDetailsLoading(true);
    setFlightDetails(null);

    const params = new URLSearchParams({
      callsign: selectedFlight.callsign,
      hex: selectedFlight.hex,
      type: selectedFlight.aircraftType || '',
    });

    fetch(`/api/flight-details?${params.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: FlightDetailsResponse | null) => {
        if (!controller.signal.aborted && data) {
          setFlightDetails(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsDetailsLoading(false);
        }
      });

    return () => controller.abort();
  }, [selectedKey]);

  const handleSelectFlight = useCallback((id: string | null) => {
    setSelectedFlightId(id);
    if (!id) setFollowSelected(false);
  }, []);

  const handleSelectPreset = useCallback((presetId: CameraPresetId) => {
    setFollowSelected(false);
    setActivePreset(presetId);
    setCameraCommand((prev) => ({ presetId, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleFocusSelected = useCallback(() => {
    setFollowSelected(false);
    setFocusFlightSeq((s) => s + 1);
  }, []);

  const handleSelectAirport = useCallback((nextAirport: AirportSpec) => {
    setSelectedFlightId(null);
    setFlightDetails(null);
    setFollowSelected(false);
    setFlights([]);
    setErrorMessage(null);
    setActivePreset('overview');
    setActiveAirport(nextAirport);

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const hostPrefix = url.hostname.split('.')[0]?.toLowerCase() || '';
      if (hostPrefix === nextAirport.subdomain) {
        url.searchParams.delete('airport');
        url.searchParams.delete('ap');
      } else {
        url.searchParams.set('airport', nextAirport.iata.toLowerCase());
      }
      window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    }
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#070B12]">
      <TopNavBar activePage={activePage} onNavigate={setActivePage} />

      <main className="relative flex-1 overflow-hidden">
        {/* Keep 3D WebGL scene mounted for instant return without reinitializing textures */}
        <div
          className={`absolute inset-0 ${
            activePage === 'radar' ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
          }`}
          aria-hidden={activePage !== 'radar'}
        >
          <BarajasViewport
            airport={activeAirport}
            flights={flights}
            flightsTimestamp={lastUpdated}
            selectedFlightId={selectedFlightId}
            onSelectFlight={handleSelectFlight}
            lightingMode={lightingMode}
            graphicsQuality={graphicsQuality}
            visibilityScale={visibilityScale}
            showTrails={showTrails}
            showLabels={showLabels}
            followSelected={followSelected}
            onStopFollowing={() => setFollowSelected(false)}
            cameraCommand={cameraCommand}
            focusFlightSeq={focusFlightSeq}
            isActive={activePage === 'radar'}
          />

          <RadarOverlay
            airport={activeAirport}
            onSelectAirport={handleSelectAirport}
            flights={flights}
            selectedFlight={selectedFlight}
            flightDetails={flightDetails}
            isDetailsLoading={isDetailsLoading}
            onSelectFlight={handleSelectFlight}
            activeProvider={activeProvider}
            requestedSource={requestedSource}
            onChangeSource={setRequestedSource}
            sourcesStatus={sourcesStatus}
            fallbackNotice={fallbackNotice}
            weather={weather}
            lastUpdated={lastUpdated}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onManualRefresh={() =>
              loadFlights(activeAirport.icao, activeAirport.defaultRadiusNm, requestedSource, true)
            }
            lightingMode={lightingMode}
            onChangeLighting={setLightingMode}
            graphicsQuality={graphicsQuality}
            onChangeGraphicsQuality={setGraphicsQuality}
            visibilityScale={visibilityScale}
            onToggleScale={() => setVisibilityScale((s) => (s > 1 ? 1 : 2.5))}
            showTrails={showTrails}
            onToggleTrails={() => setShowTrails((t) => !t)}
            showLabels={showLabels}
            onToggleLabels={() => setShowLabels((l) => !l)}
            followSelected={followSelected}
            onToggleFollow={() => setFollowSelected((f) => !f)}
            activePreset={activePreset}
            onSelectPreset={handleSelectPreset}
            onFocusSelected={handleFocusSelected}
            onNavigate={setActivePage}
          />
        </div>

        {activePage === 'project' && (
          <div className="relative z-30 h-full w-full">
            <ProjectPage sourcesStatus={sourcesStatus} onNavigate={setActivePage} />
          </div>
        )}

        {activePage === 'about' && (
          <div className="relative z-30 h-full w-full">
            <AboutPage onNavigate={setActivePage} />
          </div>
        )}

        {activePage === 'contact' && (
          <div className="relative z-30 h-full w-full">
            <ContactPage onNavigate={setActivePage} />
          </div>
        )}
      </main>
    </div>
  );
}
