import { useMemo, useState } from 'react';
import { Check, Copy, Mail } from 'lucide-react';
import type { AppPageId } from '../types/flight.ts';

interface ContactPageProps {
  onNavigate: (page: AppPageId) => void;
}

const MAINTAINER_EMAIL = 'pabloj1993@gmail.com';

export function ContactPage({ onNavigate }: ContactPageProps) {
  const [topic, setTopic] = useState<'bug' | '3d' | 'sources' | 'license'>('sources');
  const [senderName, setSenderName] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const topicLabels: Record<typeof topic, string> = {
    bug: 'Incidencia técnica / Bug',
    '3d': 'Sugerencia sobre escenario 3D de LEMD',
    sources: 'Fuentes ADS-B / API de OpenSky Network',
    license: 'Atribución ODbL 1.0 o licencia Open Source',
  };

  const formattedMessage = useMemo(() => {
    const cleanName = senderName.trim() || 'Colaborador';
    const cleanBody =
      message.trim() || 'Escribe aquí los detalles de tu consulta o propuesta de mejora.';
    return `Proyecto: OpenRadar3D (openradar3d.com)\nCategoría: ${topicLabels[topic]}\nRemitente: ${cleanName}\n\n${cleanBody}`;
  }, [topic, senderName, message]);

  const mailtoHref = useMemo(() => {
    const subject = `[OpenRadar3D] ${topicLabels[topic]}`;
    return `mailto:${MAINTAINER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(formattedMessage)}`;
  }, [topic, formattedMessage]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#070B12] text-slate-100">
      <div className="mx-auto max-w-[1100px] px-5 py-10 sm:px-8 sm:py-14 space-y-12">
        {/* Header */}
        <section className="space-y-4 border-b border-white/10 pb-8">
          <div className="text-xs text-slate-400">
            Contacto y comunidad · Proyecto Open Source
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white max-w-3xl text-balance">
            Contacto, reporte de incidencias y contribuciones
          </h1>
          <p className="text-base leading-relaxed text-slate-300 max-w-3xl">
            Si deseas reportar un error, proponer mejoras en el modelado 3D de Madrid-Barajas,
            consultar sobre la integración con OpenSky Network o tratar cuestiones de atribución
            ODbL 1.0, utiliza los canales directos o prepara un mensaje estructurado.
          </p>
        </section>

        {/* Two-column layout: Contact Channels + Interactive Report Builder */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-3">
              <h2 className="font-display text-lg font-semibold text-white">
                Correo del proyecto
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Contacto directo para consultas sobre el repositorio, licencias de datos o
                integración de nuevas fuentes abiertas.
              </p>
              <a
                href={`mailto:${MAINTAINER_EMAIL}`}
                className="inline-flex items-center gap-2 text-sm font-mono-tabular text-sky-400 hover:text-sky-300 transition-colors"
              >
                <Mail className="h-4 w-4" />
                {MAINTAINER_EMAIL}
              </a>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-3">
              <h2 className="font-display text-lg font-semibold text-white">
                Cómo contribuir en código abierto
              </h2>
              <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
                <li>
                  Revisa las guías en{' '}
                  <code className="font-mono-tabular text-xs text-sky-300">CONTRIBUTING.md</code> y{' '}
                  <code className="font-mono-tabular text-xs text-sky-300">CODE_OF_CONDUCT.md</code>.
                </li>
                <li>
                  Verifica tipos y compilación antes de enviar cambios con{' '}
                  <code className="font-mono-tabular text-xs text-slate-200">npm run lint</code> y{' '}
                  <code className="font-mono-tabular text-xs text-slate-200">npm run build</code>.
                </li>
                <li>
                  Mantén intactos los avisos de licencia MIT y las atribuciones ODbL 1.0 recogidas en{' '}
                  <code className="font-mono-tabular text-xs text-sky-300">DATA_LICENSE.md</code>.
                </li>
              </ul>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
                >
                  Consultar documentación de licencias y fuentes →
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0B101B] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-white">
                Preparar mensaje o reporte de incidencia
              </h2>
              <p className="text-xs text-slate-400">
                Redacta tu consulta para abrirla directamente en tu cliente de correo o copiarla para
                una issue en el repositorio.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="contact-topic" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Categoría
                </label>
                <select
                  id="contact-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as typeof topic)}
                  className="w-full rounded-lg border border-white/10 bg-[#070B12] px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none cursor-pointer"
                >
                  <option value="sources">Fuentes ADS-B / API de OpenSky Network</option>
                  <option value="3d">Sugerencia sobre escenario 3D de LEMD</option>
                  <option value="license">Atribución ODbL 1.0 o licencia Open Source</option>
                  <option value="bug">Incidencia técnica / Bug</option>
                </select>
              </div>

              <div>
                <label htmlFor="contact-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nombre o usuario (opcional)
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Tu nombre o handle de GitHub"
                  className="w-full rounded-lg border border-white/10 bg-[#070B12] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Descripción
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe tu propuesta, error detectado o consulta sobre el proyecto..."
                  className="w-full rounded-lg border border-white/10 bg-[#070B12] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none resize-y"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-400 transition-colors whitespace-nowrap"
                >
                  <Mail className="h-4 w-4" />
                  Enviar por correo
                </a>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Plantilla copiada' : 'Copiar para GitHub Issue'}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
