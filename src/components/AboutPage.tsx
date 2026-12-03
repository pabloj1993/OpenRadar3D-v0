import { ExternalLink } from 'lucide-react';
import type { AppPageId } from '../types/flight.ts';

interface AboutPageProps {
  onNavigate: (page: AppPageId) => void;
}

const DATA_SOURCES = [
  {
    name: 'adsb.lol',
    role: 'Telemetría ADS-B en vivo (fuente abierta principal)',
    license: 'ODbL 1.0 (Open Data Commons Open Database License)',
    url: 'https://www.adsb.lol/',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  },
  {
    name: 'The OpenSky Network',
    role: 'Vectores de estado ADS-B vía OAuth2 / API REST',
    license: 'Uso académico, investigación y no comercial',
    url: 'https://opensky-network.org/',
    licenseUrl: 'https://opensky-network.org/about/terms-of-use',
  },
  {
    name: 'adsb.fi',
    role: 'Red comunitaria Open Data API v2',
    license: 'Uso personal / no comercial con atribución',
    url: 'https://adsb.fi/',
    licenseUrl: 'https://opendata.adsb.fi/',
  },
  {
    name: 'airplanes.live',
    role: 'Feed comunitario ADS-B REST v2 sin filtros',
    license: 'Uso comunitario y aficionado no comercial',
    url: 'https://airplanes.live/',
    licenseUrl: 'https://airplanes.live/api-guide/',
  },
  {
    name: 'OpenStreetMap',
    role: 'Referencia geoespacial de pistas, rodajes, terminales y viales de LEMD',
    license: 'ODbL 1.0 (© OpenStreetMap contributors)',
    url: 'https://www.openstreetmap.org/copyright',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  },
  {
    name: 'ADSBdb & HexDB',
    role: 'Resolución de rutas OACI/IATA, matrículas y modelos de aeronave',
    license: 'APIs abiertas comunitarias de consulta',
    url: 'https://www.adsbdb.com/',
    licenseUrl: 'https://hexdb.io/',
  },
  {
    name: 'NOAA Aviation Weather Center',
    role: 'Boletín meteorológico METAR en vivo para LEMD',
    license: 'Dominio público (Gobierno de EE. UU. / NOAA)',
    url: 'https://aviationweather.gov/',
    licenseUrl: 'https://aviationweather.gov/data/api/',
  },
];

const OSS_STACK = [
  { name: 'Three.js', license: 'MIT', purpose: 'Motor WebGL 3D del aeropuerto y aeronaves' },
  { name: 'React & React DOM', license: 'MIT', purpose: 'Interfaz de usuario y estado reactivo' },
  { name: 'Express', license: 'MIT', purpose: 'Proxy backend, caché y autenticación OpenSky' },
  { name: 'Tailwind CSS', license: 'MIT', purpose: 'Sistema de diseño y maquetación' },
  { name: 'Lucide Icons', license: 'ISC', purpose: 'Iconografía funcional de controles' },
  { name: 'Vite & TypeScript', license: 'MIT / Apache-2.0', purpose: 'Empaquetado y tipado estático' },
];

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="h-full overflow-y-auto bg-[#070B12] text-slate-100">
      <div className="mx-auto max-w-[1100px] px-5 py-10 sm:px-8 sm:py-14 space-y-12">
        {/* Header */}
        <section className="space-y-4 border-b border-white/10 pb-8">
          <div className="text-xs text-slate-400">
            Acerca de OpenRadar3D · Cumplimiento legal y atribuciones
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white max-w-3xl text-balance">
            Fuentes de datos, licencia ODbL 1.0 y software libre
          </h1>
          <p className="text-base leading-relaxed text-slate-300 max-w-3xl">
            Este proyecto es software de código abierto bajo licencia MIT y cumple de forma explícita
            con los requisitos de atribución de las redes comunitarias de datos ADS-B y de cartografía
            abierta que hacen posible la visualización en vivo.
          </p>
        </section>

        {/* Mandatory ODbL 1.0 Notice */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-semibold text-white">
            Aviso de licencia ODbL 1.0 (adsb.lol y OpenStreetMap)
          </h2>

          <div className="rounded-xl border border-sky-500/30 bg-[#0B101B] p-6 space-y-4">
            <p className="text-sm sm:text-base font-medium text-white leading-relaxed">
              &ldquo;Contiene información de{' '}
              <a
                href="https://www.adsb.lol/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 underline underline-offset-4 hover:text-sky-300"
              >
                adsb.lol
              </a>
              , disponible bajo la licencia{' '}
              <a
                href="https://opendatacommons.org/licenses/odbl/1-0/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 underline underline-offset-4 hover:text-sky-300"
              >
                Open Data Commons Open Database License (ODbL) 1.0
              </a>
              .&rdquo;
            </p>

            <p className="text-sm text-slate-300 leading-relaxed">
              &ldquo;La geometría de pistas, calles de rodaje, edificios y accesos viarios toma como
              referencia datos de{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 underline underline-offset-4 hover:text-sky-300"
              >
                © OpenStreetMap contributors
              </a>
              , disponibles igualmente bajo licencia ODbL 1.0.&rdquo;
            </p>

            <div className="border-t border-white/10 pt-4 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-slate-300">
              <div className="space-y-1">
                <div className="font-semibold text-white">1. Atribución visible</div>
                <p className="leading-relaxed text-slate-400">
                  La interfaz principal del Radar 3D muestra de forma permanente la fuente activa y el
                  enlace directo a la licencia ODbL 1.0 mientras se visualiza el tráfico.
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-white">2. Obra Producida vs. Base de Datos</div>
                <p className="leading-relaxed text-slate-400">
                  El visor 3D muestra una Obra Producida (renderizado gráfico) en tiempo real. El
                  código de la aplicación se licencia bajo MIT; cualquier redistribución o base de datos
                  derivada de los datos de adsb.lol u OSM mantiene la licencia ODbL 1.0 (Share-Alike).
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-white">3. Sin restricciones añadidas</div>
                <p className="leading-relaxed text-slate-400">
                  No se aplican medidas técnicas ni contractuales que restrinjan el ejercicio de los
                  derechos concedidos por la ODbL 1.0 sobre los datos originales.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* All Data Sources Table */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-white">
            Registro completo de fuentes de datos
          </h2>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0B101B]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="px-4 py-3 font-medium">Proveedor</th>
                  <th className="px-4 py-3 font-medium">Uso en la aplicación</th>
                  <th className="px-4 py-3 font-medium">Licencia / Términos</th>
                  <th className="px-4 py-3 font-medium">Enlaces</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                {DATA_SOURCES.map((src) => (
                  <tr key={src.name}>
                    <td className="px-4 py-3.5 font-medium text-white whitespace-nowrap">{src.name}</td>
                    <td className="px-4 py-3.5">{src.role}</td>
                    <td className="px-4 py-3.5 text-slate-300">{src.license}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-3 text-xs">
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                        >
                          Web <ExternalLink className="h-3 w-3" />
                        </a>
                        <a
                          href={src.licenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                        >
                          Licencia <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Software License & Dependencies */}
        <section className="space-y-4 border-t border-white/10 pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-white">
              Licencia del código fuente (MIT) y dependencias
            </h2>
            <span className="font-mono-tabular text-xs text-slate-400">
              Archivos incluidos: LICENSE · DATA_LICENSE.md · CONTRIBUTING.md
            </span>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
            El código fuente original de OpenRadar3D (componentes React, motor 3D de escenas y
            aeronaves, y backends Node/Express y PHP) se publica bajo la licencia permisiva{' '}
            <strong className="font-semibold text-white">MIT License</strong>, permitiendo su uso,
            copia, modificación y distribución manteniendo el aviso de copyright y licencia.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
            {OSS_STACK.map((lib) => (
              <div
                key={lib.name}
                className="rounded-xl border border-white/10 bg-[#0B101B] p-4 space-y-1"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-white text-sm">{lib.name}</span>
                  <span className="font-mono-tabular text-xs text-sky-300">{lib.license}</span>
                </div>
                <p className="text-xs text-slate-400">{lib.purpose}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Privacy, Cookies & Google AdSense Notice */}
        <section className="space-y-4 border-t border-white/10 pt-10">
          <h2 className="font-display text-2xl font-semibold text-white">
            Privacidad, cookies y publicidad
          </h2>
          <div className="rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-3 text-sm text-slate-300 leading-relaxed">
            <p>
              OpenRadar3D no solicita registro de usuarios ni almacena datos personales identificables
              en sus servidores. Las preferencias locales de visualización (calidad gráfica, modo de
              iluminación o aeropuerto seleccionado) se gestionan únicamente en tu navegador.
            </p>
            <p>
              Este sitio utiliza <strong className="font-semibold text-white">Google AdSense</strong>{' '}
              para ayudar a financiar los costes de dominio y alojamiento. Google y sus socios
              publicitarios pueden utilizar cookies o identificadores para mostrar anuncios
              personalizados o no personalizados en función de tu consentimiento previo (RGPD/UE).
              Puedes consultar cómo gestiona Google estos datos en la{' '}
              <a
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 underline underline-offset-4 hover:text-sky-300"
              >
                Política de privacidad y publicidad de Google
              </a>
              .
            </p>
          </div>

          <div className="pt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('radar')}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              Volver al Radar 3D
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Contacto y contribuciones
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
