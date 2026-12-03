import type { AppPageId, SourcesStatusResponse } from '../types/flight.ts';

interface ProjectPageProps {
  sourcesStatus: SourcesStatusResponse;
  onNavigate: (page: AppPageId) => void;
}

export function ProjectPage({ sourcesStatus, onNavigate }: ProjectPageProps) {
  return (
    <div className="h-full overflow-y-auto bg-[#070B12] text-slate-100">
      <div className="mx-auto max-w-[1100px] px-5 py-10 sm:px-8 sm:py-14 space-y-12">
        {/* Hero / Project Overview */}
        <section className="space-y-4 border-b border-white/10 pb-10">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Código abierto · Licencia MIT</span>
            <span aria-hidden="true">·</span>
            <span>Aeropuerto Adolfo Suárez Madrid-Barajas (LEMD / MAD)</span>
            <span aria-hidden="true">·</span>
            <span>Three.js + React + Express</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white max-w-3xl text-balance">
            OpenRadar3D: gemelo digital 3D y radar aéreo de código abierto
          </h1>

          <p className="text-base leading-relaxed text-slate-300 max-w-3xl">
            OpenRadar3D (openradar3d.com) es una aplicación web de código abierto diseñada para
            observar en tiempo real las operaciones aéreas y en superficie con una arquitectura
            modular preparada para crecer a nuevos aeropuertos, países, rutas aéreas y vista en
            modo cabina, comenzando por el Aeropuerto Adolfo Suárez Madrid-Barajas (LEMD / MAD).
            Combina escenarios 3D detallados con fuentes públicas ADS-B y la API de The OpenSky
            Network, sin depender de proveedores de pago.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('radar')}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              Explorar Radar 3D
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Ver fuentes y licencia ODbL 1.0
            </button>
          </div>
        </section>

        {/* Core Architecture Capabilities */}
        <section className="space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-semibold text-white">
              Arquitectura del proyecto
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl">
              Diseñado de forma modular para separar el proxy seguro de datos en servidor del motor
              gráfico WebGL en el navegador.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-2.5">
              <h3 className="font-display text-lg font-semibold text-white">
                01. Escenario 3D fiel a Madrid-Barajas
              </h3>
              <p className="text-sm leading-relaxed text-slate-300">
                Modelado georreferenciado sobre coordenadas reales de LEMD: pistas 18R/36L, 18L/36R,
                14R/32L y 14L/32R con luces de aproximación y umbral, calles de rodaje, plataformas,
                terminales T4, T4S y T1-T2-T3, torres de control Norte y Sur, hangares (La Muñoza,
                Zona Industrial, Aviación Ejecutiva, Globalia y Carga Aérea) y red viaria perimetral.
              </p>
            </article>

            <article className="rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-2.5">
              <h3 className="font-display text-lg font-semibold text-white">
                02. Flota y cinemática en tiempo real
              </h3>
              <p className="text-sm leading-relaxed text-slate-300">
                Clasificación automática de aeronaves en seis familias 3D (fuselaje ancho, pasillo
                único, regional, aviación ligera, helicópteros y vehículos de asistencia en tierra)
                con suavizado temporal, alabeo y cabeceo interpolados, estelas 3D y tarjetas con
                número de vuelo comercial, indicativo ATC, matrícula y ruta.
              </p>
            </article>

            <article className="rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-2.5">
              <h3 className="font-display text-lg font-semibold text-white">
                03. Iluminación atmosférica y METAR en vivo
              </h3>
              <p className="text-sm leading-relaxed text-slate-300">
                Tres modos de escena (Día, Ocaso y Noche) con domo solar procedural, iluminación
                PBR, balizamiento nocturno de pistas, torres y terminales, además de lectura directa
                del boletín meteorológico METAR oficial de LEMD (viento, temperatura y QNH).
              </p>
            </article>

            <article className="rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-2.5">
              <h3 className="font-display text-lg font-semibold text-white">
                04. Proxy seguro de fuentes abiertas
              </h3>
              <p className="text-sm leading-relaxed text-slate-300">
                El servidor Express gestiona la caché de tráfico, la autenticación OAuth2 de OpenSky
                Network mediante variables de entorno del servidor (sin exponer credenciales en el
                cliente) y la conmutación automática entre fuentes comunitarias abiertas.
              </p>
            </article>
          </div>
        </section>

        {/* Open Telemetry Sources Comparison */}
        <section className="space-y-5 border-t border-white/10 pt-10">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-semibold text-white">
              Fuentes de tráfico aéreo gratuitas y abiertas
            </h2>
            <p className="text-sm text-slate-400 max-w-3xl">
              Todas las fuentes comerciales de pago han sido eliminadas. El visor integra únicamente
              redes abiertas y comunitarias seleccionables desde el panel inferior o mediante fallback
              automático.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0B101B]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="px-4 py-3 font-medium">Fuente</th>
                  <th className="px-4 py-3 font-medium">Modelo de acceso</th>
                  <th className="px-4 py-3 font-medium">Licencia / Condiciones</th>
                  <th className="px-4 py-3 font-medium">Estado en este servidor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                <tr>
                  <td className="px-4 py-3.5 font-medium text-white">adsb.lol</td>
                  <td className="px-4 py-3.5">REST JSON sin clave</td>
                  <td className="px-4 py-3.5">ODbL 1.0 (atribución obligatoria)</td>
                  <td className="px-4 py-3.5 font-mono-tabular text-xs text-sky-300">
                    Disponible
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3.5 font-medium text-white">The OpenSky Network</td>
                  <td className="px-4 py-3.5">OAuth2 (Client ID + Secret) o anónimo</td>
                  <td className="px-4 py-3.5">Uso académico, investigación y no comercial</td>
                  <td className="px-4 py-3.5 font-mono-tabular text-xs text-sky-300">
                    {sourcesStatus.openskyConfigured
                      ? `Autenticada (${sourcesStatus.openskyAuthMode})`
                      : 'Modo anónimo (añade clave en .env)'}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3.5 font-medium text-white">adsb.fi</td>
                  <td className="px-4 py-3.5">Open Data API v2 (máx. 1 req/s)</td>
                  <td className="px-4 py-3.5">Uso personal / no comercial con atribución</td>
                  <td className="px-4 py-3.5 font-mono-tabular text-xs text-sky-300">
                    Disponible
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3.5 font-medium text-white">airplanes.live</td>
                  <td className="px-4 py-3.5">REST JSON v2 comunitaria</td>
                  <td className="px-4 py-3.5">Uso comunitario y aficionado no comercial</td>
                  <td className="px-4 py-3.5 font-mono-tabular text-xs text-sky-300">
                    Disponible
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* OpenSky Credentials & Self-Hosting Guide */}
        <section className="space-y-4 border-t border-white/10 pt-10 pb-4">
          <h2 className="font-display text-2xl font-semibold text-white">
            Configuración de tu clave de OpenSky y despliegue propio
          </h2>
          <p className="text-sm leading-relaxed text-slate-300 max-w-3xl">
            Las credenciales nunca se solicitan ni se guardan en el navegador. Para usar tu cuenta
            de OpenSky Network en este proyecto, define las variables de entorno en el servidor (o en
            el archivo <code className="font-mono-tabular text-sky-300">.env</code>). Ten en cuenta
            que OpenSky Network bloquea por firewall las conexiones procedentes de centros de datos
            cloud (GCP/AWS/Azure), por lo que en entornos cloud se recomienda usar{' '}
            <code className="font-mono-tabular text-sky-300">OPENSKY_PROXY_URL</code> hacia un
            servidor residencial o ejecutar el proyecto en local (<code className="font-mono-tabular text-slate-200">npm run dev</code>):
          </p>

          <div className="rounded-xl border border-white/10 bg-[#0B101B] p-5 font-mono-tabular text-xs text-slate-200 space-y-1.5 overflow-x-auto">
            <div># Recomendado: cliente API OAuth2 de opensky-network.org</div>
            <div className="text-sky-300">OPENSKY_CLIENT_ID=&quot;tu_client_id&quot;</div>
            <div className="text-sky-300">OPENSKY_CLIENT_SECRET=&quot;tu_client_secret&quot;</div>
            <div className="pt-2 text-slate-400">
              # Opcional: token Bearer directo o JSON descargado de OpenSky (credentials.json):
            </div>
            <div className="text-slate-300">OPENSKY_API_KEY=&quot;tu_token_o_json&quot;</div>
            <div className="pt-2 text-slate-400">
              # Opcional en despliegues cloud (GCP/AWS) si OpenSky bloquea la IP del contenedor:
            </div>
            <div className="text-slate-300">OPENSKY_PROXY_URL=&quot;https://tu-proxy-no-cloud.ejemplo&quot;</div>
          </div>

          <p className="text-xs text-slate-400">
            El código fuente se distribuye bajo licencia MIT e incluye archivos{' '}
            <code className="font-mono-tabular text-slate-300">LICENSE</code>,{' '}
            <code className="font-mono-tabular text-slate-300">DATA_LICENSE.md</code>,{' '}
            <code className="font-mono-tabular text-slate-300">README.md</code>,{' '}
            <code className="font-mono-tabular text-slate-300">CONTRIBUTING.md</code> y{' '}
            <code className="font-mono-tabular text-slate-300">CODE_OF_CONDUCT.md</code> para
            facilitar contribuciones y forks en GitHub.
          </p>
        </section>
      </div>
    </div>
  );
}
