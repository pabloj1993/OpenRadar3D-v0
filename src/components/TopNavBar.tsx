import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppPageId } from '../types/flight.ts';

interface TopNavBarProps {
  activePage: AppPageId;
  onNavigate: (page: AppPageId) => void;
}

const NAV_ITEMS: Array<{ id: AppPageId; label: string }> = [
  { id: 'radar', label: 'Radar 3D' },
  { id: 'project', label: 'Proyecto' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contacto' },
];

export function TopNavBar({ activePage, onNavigate }: TopNavBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const handleSelect = (page: AppPageId) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  return (
    <header className="relative z-40 shrink-0 border-b border-white/10 bg-[#090D16]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand Logo + Wordmark + BETA indicator */}
        <button
          type="button"
          onClick={() => handleSelect('radar')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group cursor-pointer"
          title="OpenRadar3D (versión Beta en desarrollo)"
        >
          {!logoFailed && (
            <img
              src="/recursos/logo.png"
              alt="Logo OpenRadar3D"
              onError={() => setLogoFailed(true)}
              className="h-8 w-auto max-w-[36px] object-contain shrink-0"
            />
          )}
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white group-hover:text-sky-300 transition-colors">
            OpenRadar3D
          </span>
          <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white leading-none">
            BETA
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const isCurrent = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isCurrent ? 'page' : undefined}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isCurrent
                    ? 'text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
                {isCurrent && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-sky-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action + compact mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          {activePage === 'radar' ? (
            <button
              type="button"
              onClick={() => handleSelect('about')}
              className="rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fuentes y ODbL
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSelect('radar')}
              className="rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Abrir Radar 3D
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
            className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Navegación móvil"
          className="border-t border-white/10 bg-[#090D16] px-4 py-2 flex flex-col gap-1 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const isCurrent = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-sky-500/15 text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
