import * as THREE from 'three';
import type { GraphicsQuality } from '../types/flight.ts';

export interface AirlineLiveryMaterials {
  fuselageMat: THREE.MeshPhysicalMaterial;
  noseMat: THREE.MeshPhysicalMaterial;
  tailMat: THREE.MeshStandardMaterial;
  engineMat: THREE.MeshStandardMaterial;
  wingletMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

interface LiveryDesign {
  code: string;
  title: string;
  titleColor: string;
  bellyColor: string;
  upperColor: string;
  cheatlineColor: string | null;
  secondaryStripeColor: string | null;
  engineColor: string;
  tailBgColor: string;
  tailAccentColor: string;
  tailSecondaryColor?: string;
  tailStyle:
    | 'iberia-wave'
    | 'aireuropa'
    | 'ryanair-harp'
    | 'vueling-dots'
    | 'easyjet-orange'
    | 'baw-ribbon'
    | 'lufthansa-crane'
    | 'airfrance-stripes'
    | 'klm-crown'
    | 'tap-split'
    | 'turkish-tulip'
    | 'emirates-flag'
    | 'qatar-oryx'
    | 'swiss-cross'
    | 'american-flag'
    | 'delta-widget'
    | 'ita-azure'
    | 'avianca-condor'
    | 'latam-wing'
    | 'dhl-bars'
    | 'wizz-magenta'
    | 'volotea-grid'
    | 'aeromexico-eagle'
    | 'etihad-facets'
    | 'royal-maroc'
    | 'shamrock'
    | 'plusultra'
    | 'maple-leaf'
    | 'generic';
}

const LIVERY_CATALOG: Record<string, LiveryDesign> = {
  IBE: {
    code: 'IBE',
    title: 'IBERIA',
    titleColor: '#B91C1C',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#D7192D',
    secondaryStripeColor: '#FACC15',
    engineColor: '#F8FAFC',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#D7192D',
    tailSecondaryColor: '#FACC15',
    tailStyle: 'iberia-wave',
  },
  IBS: {
    code: 'IBS',
    title: 'IBERIA express',
    titleColor: '#B91C1C',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#E11D48',
    secondaryStripeColor: '#FACC15',
    engineColor: '#FFFFFF',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#D7192D',
    tailSecondaryColor: '#FACC15',
    tailStyle: 'iberia-wave',
  },
  ANE: {
    code: 'ANE',
    title: 'AIR NOSTRUM',
    titleColor: '#991B1B',
    bellyColor: '#F1F5F9',
    upperColor: '#FFFFFF',
    cheatlineColor: '#B91C1C',
    secondaryStripeColor: '#F59E0B',
    engineColor: '#FFFFFF',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#B91C1C',
    tailSecondaryColor: '#F59E0B',
    tailStyle: 'iberia-wave',
  },
  AEA: {
    code: 'AEA',
    title: 'AirEuropa',
    titleColor: '#0284C7',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#0EA5E9',
    secondaryStripeColor: '#1E3A8A',
    engineColor: '#0284C7',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#0284C7',
    tailSecondaryColor: '#38BDF8',
    tailStyle: 'aireuropa',
  },
  RYR: {
    code: 'RYR',
    title: 'RYANAIR',
    titleColor: '#073590',
    bellyColor: '#073590',
    upperColor: '#FFFFFF',
    cheatlineColor: '#FACC15',
    secondaryStripeColor: '#073590',
    engineColor: '#073590',
    tailBgColor: '#073590',
    tailAccentColor: '#FACC15',
    tailStyle: 'ryanair-harp',
  },
  RUK: {
    code: 'RUK',
    title: 'RYANAIR',
    titleColor: '#073590',
    bellyColor: '#073590',
    upperColor: '#FFFFFF',
    cheatlineColor: '#FACC15',
    secondaryStripeColor: '#073590',
    engineColor: '#073590',
    tailBgColor: '#073590',
    tailAccentColor: '#FACC15',
    tailStyle: 'ryanair-harp',
  },
  VLG: {
    code: 'VLG',
    title: 'vueling',
    titleColor: '#475569',
    bellyColor: '#E2E8F0',
    upperColor: '#FFFFFF',
    cheatlineColor: '#FACC15',
    secondaryStripeColor: '#64748B',
    engineColor: '#FACC15',
    tailBgColor: '#FACC15',
    tailAccentColor: '#475569',
    tailSecondaryColor: '#FFFFFF',
    tailStyle: 'vueling-dots',
  },
  EJU: {
    code: 'EJU',
    title: 'easyJet',
    titleColor: '#FF6600',
    bellyColor: '#FFFFFF',
    upperColor: '#FFFFFF',
    cheatlineColor: '#FF6600',
    secondaryStripeColor: null,
    engineColor: '#FF6600',
    tailBgColor: '#FF6600',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'easyjet-orange',
  },
  EZY: {
    code: 'EZY',
    title: 'easyJet',
    titleColor: '#FF6600',
    bellyColor: '#FFFFFF',
    upperColor: '#FFFFFF',
    cheatlineColor: '#FF6600',
    secondaryStripeColor: null,
    engineColor: '#FF6600',
    tailBgColor: '#FF6600',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'easyjet-orange',
  },
  BAW: {
    code: 'BAW',
    title: 'BRITISH AIRWAYS',
    titleColor: '#1E3A8A',
    bellyColor: '#0F2557',
    upperColor: '#FFFFFF',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: '#1D4ED8',
    engineColor: '#0F2557',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#DC2626',
    tailSecondaryColor: '#0F2557',
    tailStyle: 'baw-ribbon',
  },
  DLH: {
    code: 'DLH',
    title: 'Lufthansa',
    titleColor: '#05164D',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#05164D',
    secondaryStripeColor: '#F59E0B',
    engineColor: '#FFFFFF',
    tailBgColor: '#05164D',
    tailAccentColor: '#FFFFFF',
    tailSecondaryColor: '#F59E0B',
    tailStyle: 'lufthansa-crane',
  },
  AFR: {
    code: 'AFR',
    title: 'AIR FRANCE',
    titleColor: '#002157',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: '#002157',
    engineColor: '#FFFFFF',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#002157',
    tailSecondaryColor: '#DC2626',
    tailStyle: 'airfrance-stripes',
  },
  KLM: {
    code: 'KLM',
    title: 'KLM',
    titleColor: '#FFFFFF',
    bellyColor: '#F8FAFC',
    upperColor: '#00A1DE',
    cheatlineColor: '#003087',
    secondaryStripeColor: '#FFFFFF',
    engineColor: '#00A1DE',
    tailBgColor: '#00A1DE',
    tailAccentColor: '#003087',
    tailSecondaryColor: '#FFFFFF',
    tailStyle: 'klm-crown',
  },
  TAP: {
    code: 'TAP',
    title: 'TAP AIR PORTUGAL',
    titleColor: '#15803D',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#16A34A',
    secondaryStripeColor: '#DC2626',
    engineColor: '#DC2626',
    tailBgColor: '#16A34A',
    tailAccentColor: '#DC2626',
    tailStyle: 'tap-split',
  },
  SWR: {
    code: 'SWR',
    title: 'SWISS',
    titleColor: '#DC2626',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: null,
    secondaryStripeColor: null,
    engineColor: '#FFFFFF',
    tailBgColor: '#DC2626',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'swiss-cross',
  },
  ITY: {
    code: 'ITY',
    title: 'ITA AIRWAYS',
    titleColor: '#FFFFFF',
    bellyColor: '#00338D',
    upperColor: '#0047AB',
    cheatlineColor: '#FFFFFF',
    secondaryStripeColor: '#16A34A',
    engineColor: '#00338D',
    tailBgColor: '#00338D',
    tailAccentColor: '#16A34A',
    tailSecondaryColor: '#DC2626',
    tailStyle: 'ita-azure',
  },
  THY: {
    code: 'THY',
    title: 'TURKISH AIRLINES',
    titleColor: '#1E293B',
    bellyColor: '#E2E8F0',
    upperColor: '#FFFFFF',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: null,
    engineColor: '#FFFFFF',
    tailBgColor: '#C70A0C',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'turkish-tulip',
  },
  UAE: {
    code: 'UAE',
    title: 'Emirates',
    titleColor: '#CA8A04',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#CA8A04',
    secondaryStripeColor: '#DC2626',
    engineColor: '#FFFFFF',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#DC2626',
    tailSecondaryColor: '#16A34A',
    tailStyle: 'emirates-flag',
  },
  QTR: {
    code: 'QTR',
    title: 'QATAR',
    titleColor: '#5C0632',
    bellyColor: '#E2E8F0',
    upperColor: '#F8FAFC',
    cheatlineColor: '#5C0632',
    secondaryStripeColor: null,
    engineColor: '#5C0632',
    tailBgColor: '#5C0632',
    tailAccentColor: '#F1F5F9',
    tailStyle: 'qatar-oryx',
  },
  AAL: {
    code: 'AAL',
    title: 'American',
    titleColor: '#1E3A8A',
    bellyColor: '#CBD5E1',
    upperColor: '#E2E8F0',
    cheatlineColor: '#2563EB',
    secondaryStripeColor: '#DC2626',
    engineColor: '#CBD5E1',
    tailBgColor: '#0F2557',
    tailAccentColor: '#DC2626',
    tailSecondaryColor: '#FFFFFF',
    tailStyle: 'american-flag',
  },
  DAL: {
    code: 'DAL',
    title: 'DELTA',
    titleColor: '#0F2557',
    bellyColor: '#0F2557',
    upperColor: '#FFFFFF',
    cheatlineColor: '#C8102E',
    secondaryStripeColor: null,
    engineColor: '#0F2557',
    tailBgColor: '#0F2557',
    tailAccentColor: '#C8102E',
    tailStyle: 'delta-widget',
  },
  UAL: {
    code: 'UAL',
    title: 'UNITED',
    titleColor: '#0284C7',
    bellyColor: '#E2E8F0',
    upperColor: '#FFFFFF',
    cheatlineColor: '#0284C7',
    secondaryStripeColor: '#1E3A8A',
    engineColor: '#0284C7',
    tailBgColor: '#0F2557',
    tailAccentColor: '#38BDF8',
    tailStyle: 'generic',
  },
  AVA: {
    code: 'AVA',
    title: 'Avianca',
    titleColor: '#DC2626',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: null,
    engineColor: '#DC2626',
    tailBgColor: '#DC2626',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'avianca-condor',
  },
  LAN: {
    code: 'LAN',
    title: 'LATAM',
    titleColor: '#1B0088',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#1B0088',
    secondaryStripeColor: '#E11D48',
    engineColor: '#1B0088',
    tailBgColor: '#1B0088',
    tailAccentColor: '#E11D48',
    tailSecondaryColor: '#FFFFFF',
    tailStyle: 'latam-wing',
  },
  LPE: {
    code: 'LPE',
    title: 'LATAM',
    titleColor: '#1B0088',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#1B0088',
    secondaryStripeColor: '#E11D48',
    engineColor: '#1B0088',
    tailBgColor: '#1B0088',
    tailAccentColor: '#E11D48',
    tailSecondaryColor: '#FFFFFF',
    tailStyle: 'latam-wing',
  },
  DHL: {
    code: 'DHL',
    title: 'DHL',
    titleColor: '#DC2626',
    bellyColor: '#FACC15',
    upperColor: '#FACC15',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: null,
    engineColor: '#FACC15',
    tailBgColor: '#FACC15',
    tailAccentColor: '#DC2626',
    tailStyle: 'dhl-bars',
  },
  BCS: {
    code: 'BCS',
    title: 'DHL',
    titleColor: '#DC2626',
    bellyColor: '#FACC15',
    upperColor: '#FACC15',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: null,
    engineColor: '#FACC15',
    tailBgColor: '#FACC15',
    tailAccentColor: '#DC2626',
    tailStyle: 'dhl-bars',
  },
  WZZ: {
    code: 'WZZ',
    title: 'WIZZ',
    titleColor: '#C6007E',
    bellyColor: '#06038D',
    upperColor: '#FFFFFF',
    cheatlineColor: '#C6007E',
    secondaryStripeColor: '#06038D',
    engineColor: '#C6007E',
    tailBgColor: '#C6007E',
    tailAccentColor: '#06038D',
    tailStyle: 'wizz-magenta',
  },
  WMT: {
    code: 'WMT',
    title: 'WIZZ',
    titleColor: '#C6007E',
    bellyColor: '#06038D',
    upperColor: '#FFFFFF',
    cheatlineColor: '#C6007E',
    secondaryStripeColor: '#06038D',
    engineColor: '#C6007E',
    tailBgColor: '#C6007E',
    tailAccentColor: '#06038D',
    tailStyle: 'wizz-magenta',
  },
  VOE: {
    code: 'VOE',
    title: 'VOLOTEA',
    titleColor: '#991B1B',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: null,
    engineColor: '#FFFFFF',
    tailBgColor: '#DC2626',
    tailAccentColor: '#F8FAFC',
    tailSecondaryColor: '#B91C1C',
    tailStyle: 'volotea-grid',
  },
  AMX: {
    code: 'AMX',
    title: 'AEROMEXICO',
    titleColor: '#0B2343',
    bellyColor: '#E2E8F0',
    upperColor: '#FFFFFF',
    cheatlineColor: '#C8102E',
    secondaryStripeColor: '#0B2343',
    engineColor: '#0B2343',
    tailBgColor: '#0B2343',
    tailAccentColor: '#E2E8F0',
    tailStyle: 'aeromexico-eagle',
  },
  ETD: {
    code: 'ETD',
    title: 'ETIHAD',
    titleColor: '#92702B',
    bellyColor: '#F4EFE6',
    upperColor: '#FAF7F0',
    cheatlineColor: '#B59449',
    secondaryStripeColor: null,
    engineColor: '#EFE6D5',
    tailBgColor: '#2C231A',
    tailAccentColor: '#D4AF37',
    tailSecondaryColor: '#8C6D23',
    tailStyle: 'etihad-facets',
  },
  RAM: {
    code: 'RAM',
    title: 'Royal Air Maroc',
    titleColor: '#15803D',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#C1272D',
    secondaryStripeColor: '#006233',
    engineColor: '#FFFFFF',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#C1272D',
    tailSecondaryColor: '#006233',
    tailStyle: 'royal-maroc',
  },
  EIN: {
    code: 'EIN',
    title: 'Aer Lingus',
    titleColor: '#00625F',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#00625F',
    secondaryStripeColor: '#52B788',
    engineColor: '#00625F',
    tailBgColor: '#00625F',
    tailAccentColor: '#52B788',
    tailStyle: 'shamrock',
  },
  PUE: {
    code: 'PUE',
    title: 'PlusUltra',
    titleColor: '#BE123C',
    bellyColor: '#F1F5F9',
    upperColor: '#FFFFFF',
    cheatlineColor: '#E11D48',
    secondaryStripeColor: '#F59E0B',
    engineColor: '#E11D48',
    tailBgColor: '#E11D48',
    tailAccentColor: '#FACC15',
    tailStyle: 'plusultra',
  },
  EVE: {
    code: 'EVE',
    title: 'iberojet',
    titleColor: '#0369A1',
    bellyColor: '#0284C7',
    upperColor: '#FFFFFF',
    cheatlineColor: '#0EA5E9',
    secondaryStripeColor: null,
    engineColor: '#0284C7',
    tailBgColor: '#0284C7',
    tailAccentColor: '#38BDF8',
    tailStyle: 'aireuropa',
  },
  ACA: {
    code: 'ACA',
    title: 'AIR CANADA',
    titleColor: '#0F172A',
    bellyColor: '#0F172A',
    upperColor: '#FFFFFF',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: null,
    engineColor: '#0F172A',
    tailBgColor: '#0F172A',
    tailAccentColor: '#DC2626',
    tailStyle: 'maple-leaf',
  },
  SAS: {
    code: 'SAS',
    title: 'SCANDINAVIAN',
    titleColor: '#000066',
    bellyColor: '#E2E8F0',
    upperColor: '#F8FAFC',
    cheatlineColor: '#000066',
    secondaryStripeColor: null,
    engineColor: '#000066',
    tailBgColor: '#000066',
    tailAccentColor: '#38BDF8',
    tailStyle: 'generic',
  },
  AUA: {
    code: 'AUA',
    title: 'Austrian',
    titleColor: '#DC2626',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#DC2626',
    secondaryStripeColor: null,
    engineColor: '#DC2626',
    tailBgColor: '#DC2626',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'delta-widget',
  },
  ARG: {
    code: 'ARG',
    title: 'Aerolíneas Argentinas',
    titleColor: '#0284C7',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#38BDF8',
    secondaryStripeColor: '#0284C7',
    engineColor: '#38BDF8',
    tailBgColor: '#0284C7',
    tailAccentColor: '#38BDF8',
    tailStyle: 'aireuropa',
  },
  TVF: {
    code: 'TVF',
    title: 'transavia',
    titleColor: '#16A34A',
    bellyColor: '#00D66C',
    upperColor: '#FFFFFF',
    cheatlineColor: '#00D66C',
    secondaryStripeColor: null,
    engineColor: '#00D66C',
    tailBgColor: '#00D66C',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'generic',
  },
  CCA: {
    code: 'CCA',
    title: 'AIR CHINA',
    titleColor: '#0F172A',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#2563EB',
    secondaryStripeColor: '#DC2626',
    engineColor: '#FFFFFF',
    tailBgColor: '#FFFFFF',
    tailAccentColor: '#DC2626',
    tailStyle: 'avianca-condor',
  },
  KAL: {
    code: 'KAL',
    title: 'KOREAN AIR',
    titleColor: '#0284C7',
    bellyColor: '#E2E8F0',
    upperColor: '#5EB6E4',
    cheatlineColor: '#0F172A',
    secondaryStripeColor: null,
    engineColor: '#5EB6E4',
    tailBgColor: '#5EB6E4',
    tailAccentColor: '#DC2626',
    tailSecondaryColor: '#0F2557',
    tailStyle: 'plusultra',
  },
  CPA: {
    code: 'CPA',
    title: 'CATHAY PACIFIC',
    titleColor: '#006564',
    bellyColor: '#F8FAFC',
    upperColor: '#FFFFFF',
    cheatlineColor: '#006564',
    secondaryStripeColor: null,
    engineColor: '#006564',
    tailBgColor: '#006564',
    tailAccentColor: '#FFFFFF',
    tailStyle: 'latam-wing',
  },
  MSR: {
    code: 'MSR',
    title: 'EGYPTAIR',
    titleColor: '#0B2D71',
    bellyColor: '#F1F5F9',
    upperColor: '#FFFFFF',
    cheatlineColor: '#0B2D71',
    secondaryStripeColor: '#D4AF37',
    engineColor: '#0B2D71',
    tailBgColor: '#0B2D71',
    tailAccentColor: '#38BDF8',
    tailStyle: 'aeromexico-eagle',
  },
};

function drawCabinWindowsAndDoors(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  _height: number,
  isStarboard: boolean,
  upperColor: string,
  isDoubleDeck: boolean,
) {
  const isDarkUpper =
    upperColor === '#00A1DE' || upperColor === '#0047AB' || upperColor === '#0F2557';

  // Main deck cabin windows (from nose y=85 down to aft y=455) with subtle sky glint
  for (let y = 92; y < 448; y += 10) {
    if (y > 246 && y < 270) continue;
    const winX = isStarboard ? centerX - 4 : centerX + 4;
    ctx.fillStyle = isDarkUpper ? '#090D16' : '#1E293B';
    ctx.beginPath();
    ctx.roundRect(winX - 4, y - 3, 8, 5.5, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(148, 197, 253, 0.35)';
    ctx.fillRect(winX - 3, y - 2, 2.5, 2);
  }

  // Upper-deck window strip for A380 double-deckers (closer to crown u=0/1)
  if (isDoubleDeck) {
    const upperX = isStarboard ? centerX - 28 : centerX + 28;
    for (let y = 104; y < 432; y += 11) {
      if (y > 244 && y < 270) continue;
      ctx.fillStyle = isDarkUpper ? '#090D16' : '#1E293B';
      ctx.beginPath();
      ctx.roundRect(upperX - 3.5, y - 2.5, 7, 4.5, 1.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(148, 197, 253, 0.32)';
      ctx.fillRect(upperX - 2.5, y - 1.5, 2, 1.6);
    }
  }

  // Forward, Overwing & Aft Cabin Doors with metallic frames & red arming warning bar
  ctx.strokeStyle = isDarkUpper ? 'rgba(255,255,255,0.75)' : 'rgba(71,85,105,0.85)';
  ctx.lineWidth = 2;
  for (const dy of [66, 254, 460]) {
    const dx = isStarboard ? centerX - 10 : centerX - 8;
    ctx.strokeRect(dx, dy, 18, 12);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(dx + 6, dy + 4, 4, 4);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(dx + 2, dy + 1, 14, 1.5);
  }

  // Lower Starboard Forward & Aft Cargo Hold Doors + Ground Power Hatch
  if (isStarboard) {
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(centerX + 26, 128, 18, 28);
    ctx.strokeRect(centerX + 26, 352, 18, 24);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.fillRect(centerX + 18, 54, 4, 6);
  }
}

function createFuselageTexture(
  design: LiveryDesign,
  maxAnisotropy: number,
  quality: GraphicsQuality,
  maxTexSize: number,
  isDoubleDeck: boolean,
): THREE.CanvasTexture {
  const scale = quality === 'low' ? 0.5 : quality === 'high' ? 2 : 1;
  const W = Math.min(maxTexSize, Math.round(1024 * scale));
  const H = Math.min(maxTexSize, Math.round(512 * scale));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(W / 1024, H / 512);

  const baseW = 1024;
  const baseH = 512;

  // 1. Base upper fuselage color
  ctx.fillStyle = design.upperColor;
  ctx.fillRect(0, 0, baseW, baseH);

  // 2. Belly paint (covers center belt around u=0.5 -> x=300..724)
  ctx.fillStyle = design.bellyColor;
  ctx.fillRect(285, 0, 454, baseH);

  // 3. Aircraft skin panel seams & circumferential frame lines
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
  ctx.lineWidth = 1;
  for (let y = 40; y < baseH; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(baseW, y);
    ctx.stroke();
  }
  if (quality === 'high') {
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.09)';
    for (let x = 32; x < baseW; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, baseH);
      ctx.stroke();
    }
  }

  // 4. Cheatlines / fuselage livery stripes along both sides (near x=256 and x=768)
  if (design.cheatlineColor) {
    ctx.fillStyle = design.cheatlineColor;
    ctx.fillRect(272, 20, 12, baseH - 30);
    ctx.fillRect(740, 20, 12, baseH - 30);

    if (design.secondaryStripeColor) {
      ctx.fillStyle = design.secondaryStripeColor;
      ctx.fillRect(284, 20, 6, baseH - 30);
      ctx.fillRect(734, 20, 6, baseH - 30);
    }
  }

  // 5. Rear fuselage tail-wrap sweep for modern airlines
  if (design.tailStyle === 'iberia-wave') {
    const grad = ctx.createLinearGradient(0, baseH - 150, 0, baseH);
    grad.addColorStop(0, 'rgba(215, 25, 45, 0)');
    grad.addColorStop(0.5, design.tailAccentColor);
    grad.addColorStop(1, '#991B1B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, baseH - 115, baseW, 115);

    ctx.fillStyle = '#FACC15';
    ctx.fillRect(0, baseH - 118, baseW, 6);
  } else if (design.tailStyle === 'aireuropa' || design.tailStyle === 'tap-split') {
    ctx.fillStyle = design.tailAccentColor;
    ctx.fillRect(0, baseH - 85, baseW, 85);
  } else if (design.tailStyle === 'easyjet-orange') {
    ctx.fillStyle = '#FF6600';
    ctx.fillRect(0, baseH - 125, baseW, 125);
  }

  // 6. Cabin windows & doors on Starboard (x=242) and Port (x=782)
  drawCabinWindowsAndDoors(ctx, 242, baseH, true, design.upperColor, isDoubleDeck);
  drawCabinWindowsAndDoors(ctx, 782, baseH, false, design.upperColor, isDoubleDeck);

  // 7. Bold Airline Titles above the forward window line on BOTH sides
  const drawSideTitle = (xPos: number, rot: number) => {
    ctx.save();
    ctx.translate(xPos, 178);
    ctx.rotate(rot);
    ctx.fillStyle = design.titleColor;
    ctx.font = '700 32px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(design.title, 0, 0);
    ctx.restore();
  };

  drawSideTitle(isDoubleDeck ? 174 : 200, -Math.PI / 2);
  drawSideTitle(isDoubleDeck ? 850 : 824, Math.PI / 2);

  // 8. Underbelly subtle wing-box fairing shading & nose gear door lines
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(492, 160, 40, 120);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(496, 36, 32, 42);

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createTailTexture(
  design: LiveryDesign,
  maxAnisotropy: number,
  quality: GraphicsQuality,
  maxTexSize: number,
): THREE.CanvasTexture {
  const scale = quality === 'low' ? 0.5 : quality === 'high' ? 2 : 1;
  const dim = Math.min(maxTexSize, Math.round(512 * scale));
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(dim / S, dim / S);

  ctx.fillStyle = design.tailBgColor;
  ctx.fillRect(0, 0, S, S);

  switch (design.tailStyle) {
    case 'iberia-wave': {
      // Sweeping modern Iberia crimson & yellow crown wave
      ctx.fillStyle = design.tailAccentColor;
      ctx.beginPath();
      ctx.moveTo(0, S);
      ctx.quadraticCurveTo(S * 0.42, S * 0.45, S, S * 0.08);
      ctx.lineTo(S, S);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = design.tailSecondaryColor || '#FACC15';
      ctx.beginPath();
      ctx.moveTo(0, S * 0.92);
      ctx.quadraticCurveTo(S * 0.42, S * 0.36, S, 0);
      ctx.lineTo(S, S * 0.12);
      ctx.quadraticCurveTo(S * 0.44, S * 0.46, S * 0.12, S);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'aireuropa': {
      ctx.fillStyle = design.tailAccentColor;
      ctx.beginPath();
      ctx.moveTo(S * 0.25, S);
      ctx.quadraticCurveTo(S * 0.55, S * 0.4, S, S * 0.15);
      ctx.lineTo(S, S);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 128px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ae', S * 0.62, S * 0.56);
      break;
    }
    case 'ryanair-harp': {
      // Golden winged harp emblem
      ctx.fillStyle = design.tailAccentColor;
      ctx.beginPath();
      ctx.moveTo(S * 0.22, S * 0.72);
      ctx.quadraticCurveTo(S * 0.38, S * 0.25, S * 0.78, S * 0.24);
      ctx.quadraticCurveTo(S * 0.64, S * 0.52, S * 0.68, S * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = design.tailBgColor;
      ctx.beginPath();
      ctx.arc(S * 0.52, S * 0.52, S * 0.14, 0, Math.PI * 2);
      ctx.fill();
      // Gold horizontal base stripe
      ctx.fillStyle = design.tailAccentColor;
      ctx.fillRect(0, S * 0.85, S, S * 0.08);
      break;
    }
    case 'vueling-dots': {
      // Grey upper angle + yellow lower + Vueling white polka dots
      ctx.fillStyle = design.tailAccentColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(S, 0);
      ctx.lineTo(S, S * 0.48);
      ctx.lineTo(0, S * 0.65);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      for (const [cx, cy, r] of [
        [0.45, 0.35, 36],
        [0.68, 0.28, 28],
        [0.58, 0.62, 42],
        [0.32, 0.65, 24],
        [0.78, 0.72, 30],
      ]) {
        ctx.beginPath();
        ctx.arc(S * cx, S * cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'easyjet-orange': {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, S * 0.25);
      ctx.lineTo(S * 0.45, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.font = '700 88px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('eJ', S * 0.56, S * 0.58);
      break;
    }
    case 'baw-ribbon': {
      // Chatham Dockyard Union ribbon stripes
      ctx.fillStyle = '#0F2557';
      ctx.fillRect(0, S * 0.55, S, S * 0.45);
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(0, S * 0.52);
      ctx.bezierCurveTo(S * 0.35, S * 0.28, S * 0.68, S * 0.62, S, S * 0.25);
      ctx.lineTo(S, S * 0.48);
      ctx.bezierCurveTo(S * 0.68, S * 0.78, S * 0.35, S * 0.46, 0, S * 0.68);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'lufthansa-crane': {
      // White circle ring + crane silhouette
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(S * 0.54, S * 0.46, S * 0.24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(S * 0.34, S * 0.48);
      ctx.lineTo(S * 0.72, S * 0.36);
      ctx.lineTo(S * 0.56, S * 0.55);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'airfrance-stripes': {
      // Iconic diagonal navy & red barcode stripes
      ctx.fillStyle = '#002157';
      for (let i = 0; i < 4; i++) {
        const x = S * (0.3 + i * 0.11);
        ctx.beginPath();
        ctx.moveTo(x, S);
        ctx.lineTo(x + 30, S);
        ctx.lineTo(x + 120, S * 0.1);
        ctx.lineTo(x + 90, S * 0.1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(S * 0.74, S);
      ctx.lineTo(S * 0.84, S);
      ctx.lineTo(S * 0.98, S * 0.1);
      ctx.lineTo(S * 0.88, S * 0.1);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'klm-crown': {
      ctx.fillStyle = '#003087';
      ctx.fillRect(0, S * 0.82, S, S * 0.18);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, S * 0.75, S, S * 0.07);
      ctx.font = '700 108px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KLM', S * 0.55, S * 0.48);
      break;
    }
    case 'tap-split': {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(S * 0.3, S);
      ctx.lineTo(S, S * 0.18);
      ctx.lineTo(S, S);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'swiss-cross': {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(S * 0.46, S * 0.24, S * 0.14, S * 0.46);
      ctx.fillRect(S * 0.3, S * 0.4, S * 0.46, S * 0.14);
      break;
    }
    case 'turkish-tulip': {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(S * 0.54, S * 0.45, S * 0.23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(S * 0.56, S * 0.45, S * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'emirates-flag': {
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(S * 0.22, S * 0.12, S * 0.18, S * 0.78);
      ctx.fillStyle = '#16A34A';
      ctx.fillRect(S * 0.4, S * 0.12, S * 0.52, S * 0.26);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(S * 0.4, S * 0.38, S * 0.52, S * 0.26);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(S * 0.4, S * 0.64, S * 0.52, S * 0.26);
      break;
    }
    case 'qatar-oryx': {
      ctx.fillStyle = '#F1F5F9';
      ctx.beginPath();
      ctx.arc(S * 0.55, S * 0.48, S * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = design.tailBgColor;
      ctx.beginPath();
      ctx.arc(S * 0.46, S * 0.48, S * 0.16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'american-flag': {
      const stripeColors = ['#DC2626', '#FFFFFF', '#0F2557', '#DC2626', '#FFFFFF', '#2563EB'];
      stripeColors.forEach((c, idx) => {
        ctx.fillStyle = c;
        ctx.fillRect(0, idx * (S / stripeColors.length), S, S / stripeColors.length);
      });
      break;
    }
    case 'delta-widget': {
      ctx.fillStyle = '#C8102E';
      ctx.beginPath();
      ctx.moveTo(S * 0.55, S * 0.18);
      ctx.lineTo(S * 0.85, S * 0.78);
      ctx.lineTo(S * 0.25, S * 0.78);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'ita-azure': {
      ctx.fillStyle = '#16A34A';
      ctx.fillRect(0, 0, S * 0.33, S * 0.16);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(S * 0.33, 0, S * 0.33, S * 0.16);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(S * 0.66, 0, S * 0.34, S * 0.16);
      break;
    }
    case 'avianca-condor': {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(S * 0.2, S * 0.7);
      ctx.quadraticCurveTo(S * 0.55, S * 0.2, S * 0.9, S * 0.32);
      ctx.quadraticCurveTo(S * 0.6, S * 0.52, S * 0.35, S * 0.78);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'latam-wing': {
      ctx.fillStyle = '#E11D48';
      ctx.beginPath();
      ctx.moveTo(S * 0.2, S * 0.8);
      ctx.lineTo(S * 0.85, S * 0.22);
      ctx.lineTo(S * 0.92, S * 0.45);
      ctx.lineTo(S * 0.38, S * 0.9);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'dhl-bars': {
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(0, S * 0.38, S, S * 0.08);
      ctx.fillRect(0, S * 0.54, S, S * 0.08);
      ctx.font = '700 108px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DHL', S * 0.55, S * 0.52);
      break;
    }
    case 'wizz-magenta': {
      ctx.fillStyle = '#06038D';
      ctx.beginPath();
      ctx.moveTo(0, S * 0.45);
      ctx.lineTo(S, S * 0.15);
      ctx.lineTo(S, S);
      ctx.lineTo(0, S);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 92px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('W', S * 0.56, S * 0.54);
      break;
    }
    case 'volotea-grid': {
      ctx.fillStyle = '#FFFFFF';
      for (let gx = 40; gx < S; gx += 68) {
        for (let gy = 40; gy < S; gy += 68) {
          ctx.fillRect(gx, gy, 34, 34);
        }
      }
      break;
    }
    case 'aeromexico-eagle': {
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(S * 0.56, S * 0.48, S * 0.24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#C8102E';
      ctx.fillRect(0, S * 0.85, S, S * 0.08);
      break;
    }
    case 'etihad-facets': {
      ctx.fillStyle = '#D4AF37';
      ctx.beginPath();
      ctx.moveTo(S * 0.18, S);
      ctx.lineTo(S * 0.58, S * 0.16);
      ctx.lineTo(S, S * 0.55);
      ctx.lineTo(S * 0.72, S);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8C6D23';
      ctx.beginPath();
      ctx.moveTo(S * 0.42, S);
      ctx.lineTo(S * 0.78, S * 0.34);
      ctx.lineTo(S, S);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'royal-maroc': {
      ctx.fillStyle = '#C1272D';
      ctx.fillRect(0, S * 0.65, S, S * 0.35);
      ctx.strokeStyle = '#006233';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(S * 0.54, S * 0.44, S * 0.18, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'shamrock': {
      ctx.fillStyle = '#52B788';
      for (const [cx, cy] of [[0.54, 0.35], [0.43, 0.54], [0.65, 0.54]]) {
        ctx.beginPath();
        ctx.arc(S * cx, S * cy, S * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'plusultra': {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(S * 0.56, S * 0.48, S * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'maple-leaf': {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(S * 0.55, S * 0.48, S * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      ctx.fillStyle = design.tailAccentColor;
      ctx.beginPath();
      ctx.moveTo(S * 0.25, S);
      ctx.lineTo(S * 0.85, S * 0.12);
      ctx.lineTo(S, S * 0.12);
      ctx.lineTo(S, S);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  // Brushed aluminum leading-edge de-icing strip + vertical rudder hinge line
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.fillRect(0, 0, 16, S);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(S * 0.72, 0);
  ctx.lineTo(S * 0.72, S);
  ctx.stroke();

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createWingTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const scale = quality === 'low' ? 0.5 : quality === 'high' ? 2 : 1;
  const dim = Math.min(maxTexSize, Math.round(512 * scale));
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(dim / S, dim / S);

  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, 0, S, S);

  // Polished metallic leading-edge anti-ice slat strip + slat actuator seams
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, S, 36);
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 48; x < S; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 36);
    ctx.stroke();
  }

  // Darker upper wing walk & spoiler panels
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(90, 290, 310, 130);
  ctx.fillStyle = '#64748B';
  for (let sx = 100; sx < 380; sx += 52) {
    ctx.fillRect(sx, 368, 42, 34);
  }

  // Wing panel grid & flap hinge lines
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.38)';
  ctx.lineWidth = 2;
  for (let i = 64; i < S; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }

  // Red "NO STEP" boundary box & fuel overwing filler port dots
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.75)';
  ctx.lineWidth = 3;
  ctx.strokeRect(110, 130, 260, 140);

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export class AirlineLiveryLibrary {
  private cache = new Map<string, AirlineLiveryMaterials>();
  private maxAnisotropy: number;
  private quality: GraphicsQuality;
  private maxTexSize: number;

  constructor(maxAnisotropy: number, quality: GraphicsQuality = 'medium', maxTexSize = 8192) {
    this.maxAnisotropy = maxAnisotropy;
    this.quality = quality;
    this.maxTexSize = maxTexSize;
  }

  getMaterials(
    callsign: string,
    fallbackColor: string,
    isDoubleDeck = false,
  ): AirlineLiveryMaterials {
    const prefix = callsign.trim().toUpperCase().slice(0, 3);
    const baseKey = LIVERY_CATALOG[prefix] ? prefix : `DEFAULT_${fallbackColor}`;
    const cacheKey = isDoubleDeck ? `${baseKey}_DD` : baseKey;
    const existing = this.cache.get(cacheKey);
    if (existing) return existing;

    const design: LiveryDesign = LIVERY_CATALOG[prefix] || {
      code: prefix || 'GEN',
      title: prefix || 'AIRLINE',
      titleColor: '#0F172A',
      bellyColor: '#E2E8F0',
      upperColor: '#FFFFFF',
      cheatlineColor: fallbackColor,
      secondaryStripeColor: null,
      engineColor: '#F8FAFC',
      tailBgColor: '#FFFFFF',
      tailAccentColor: fallbackColor,
      tailStyle: 'generic',
    };

    const fuseTex = createFuselageTexture(
      design,
      this.maxAnisotropy,
      this.quality,
      this.maxTexSize,
      isDoubleDeck,
    );
    const tailTex = createTailTexture(
      design,
      this.maxAnisotropy,
      this.quality,
      this.maxTexSize,
    );

    const fuselageMat = new THREE.MeshPhysicalMaterial({
      map: fuseTex,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    const noseMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(design.upperColor),
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    const tailMat = new THREE.MeshStandardMaterial({
      map: tailTex,
      roughness: 0.28,
      metalness: 0.16,
    });

    const engineMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(design.engineColor),
      roughness: 0.28,
      metalness: 0.28,
    });

    const wingletMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(design.tailAccentColor),
      roughness: 0.3,
      metalness: 0.25,
    });

    const entry: AirlineLiveryMaterials = {
      fuselageMat,
      noseMat,
      tailMat,
      engineMat,
      wingletMat,
      disposables: [fuseTex, tailTex, fuselageMat, noseMat, tailMat, engineMat, wingletMat],
    };

    this.cache.set(cacheKey, entry);
    return entry;
  }

  dispose(): void {
    for (const entry of this.cache.values()) {
      for (const d of entry.disposables) d.dispose();
    }
    this.cache.clear();
  }
}
