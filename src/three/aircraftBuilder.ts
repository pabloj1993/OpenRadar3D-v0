import * as THREE from 'three';
import type { AircraftSizeClass, GraphicsQuality, LiveAircraft } from '../types/flight.ts';
import { feetMslToWorldY, latLonToXZ, METERS_PER_UNIT } from './coordinates.ts';
import { AirlineLiveryLibrary, createWingTexture } from './liveries.ts';
import {
  createContactShadowTexture,
  createFanBladeTexture,
  createRadarRingTexture,
} from './textures.ts';

const _tmpVec = new THREE.Vector3();
const _trailColor = new THREE.Color();
const _trailHighlight = new THREE.Color(0xf0f9ff);
const MAX_TRAIL_POINTS = 72;

interface FuselageCurveSpec {
  noseLen: number;
  yScale: number;
  droopScale: number;
}

function evalNoseRadius(t: number, radius: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return radius * Math.pow(Math.max(0, 1 - Math.pow(clamped, 1.9)), 0.54);
}

function evalNoseDroopY(t: number, radius: number, droopScale: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return -radius * droopScale * (clamped * clamped * (3 - 2 * clamped));
}

function createAerodynamicNoseGeometry(
  radius: number,
  noseLen: number,
  yScale: number,
  droopScale: number,
  radialSegs: number,
  axialSegs: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = radialSegs + 1;

  for (let j = 0; j <= axialSegs; j++) {
    const t = (j / axialSegs) * 0.992;
    const r = evalNoseRadius(t, radius);
    const dy = evalNoseDroopY(t, radius, droopScale);
    const z = -noseLen * t;
    for (let k = 0; k <= radialSegs; k++) {
      const phi = (k / radialSegs) * Math.PI * 2;
      positions.push(Math.sin(phi) * r, dy + Math.cos(phi) * r * yScale, z);
      uvs.push(k / radialSegs, t);
    }
  }

  for (let j = 0; j < axialSegs; j++) {
    for (let k = 0; k < radialSegs; k++) {
      const a = j * cols + k;
      const b = (j + 1) * cols + k;
      const c = j * cols + (k + 1);
      const d = (j + 1) * cols + (k + 1);
      indices.push(a, c, b, c, d, b);
    }
  }

  // Smooth rounded radome tip cap
  const tipCenterIdx = positions.length / 3;
  positions.push(0, evalNoseDroopY(1, radius, droopScale), -noseLen);
  uvs.push(0.5, 1);
  const lastRow = axialSegs * cols;
  for (let k = 0; k < radialSegs; k++) {
    indices.push(lastRow + k, lastRow + k + 1, tipCenterIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createAerodynamicTailGeometry(
  radius: number,
  tailLen: number,
  yScale: number,
  isBladeTail: boolean,
  radialSegs: number,
  axialSegs: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = radialSegs + 1;

  for (let j = 0; j <= axialSegs; j++) {
    const t = j / axialSegs;
    const r = radius * (1 - 0.84 * (t * t * (1.5 - 0.5 * t)));
    const dy = radius * 0.28 * t * t;
    const xScale = isBladeTail ? THREE.MathUtils.lerp(1.0, 0.56, t) : 1.0;
    const z = tailLen * t;
    for (let k = 0; k <= radialSegs; k++) {
      const phi = (k / radialSegs) * Math.PI * 2;
      positions.push(Math.sin(phi) * r * xScale, dy + Math.cos(phi) * r * yScale, z);
      uvs.push(k / radialSegs, 1 - t);
    }
  }

  for (let j = 0; j < axialSegs; j++) {
    for (let k = 0; k < radialSegs; k++) {
      const a = j * cols + k;
      const b = (j + 1) * cols + k;
      const c = j * cols + (k + 1);
      const d = (j + 1) * cols + (k + 1);
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCockpitCanopyGeometry(
  radius: number,
  spec: FuselageCurveSpec,
  tStart: number,
  tEnd: number,
  phiMax: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const tSegs = 6;
  const pSegs = 14;
  const cols = pSegs + 1;

  for (let j = 0; j <= tSegs; j++) {
    const u = j / tSegs;
    const t = THREE.MathUtils.lerp(tStart, tEnd, u);
    const r = evalNoseRadius(t, radius) + radius * 0.014;
    const dy = evalNoseDroopY(t, radius, spec.droopScale);
    const z = -spec.noseLen * t;
    const halfSpanPhi = phiMax * (1 - 0.14 * Math.pow(u * 2 - 1, 2));
    for (let k = 0; k <= pSegs; k++) {
      const v = k / pSegs;
      const phi = THREE.MathUtils.lerp(-halfSpanPhi, halfSpanPhi, v);
      positions.push(Math.sin(phi) * r, dy + Math.cos(phi) * r * spec.yScale, z);
    }
  }

  for (let j = 0; j < tSegs; j++) {
    for (let k = 0; k < pSegs; k++) {
      const a = j * cols + k;
      const b = (j + 1) * cols + k;
      const c = j * cols + (k + 1);
      const d = (j + 1) * cols + (k + 1);
      indices.push(a, c, b, c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function nacaHalfThickness(s: number, thickRatio: number): number {
  const c = Math.max(0, Math.min(1, s));
  return 5 * thickRatio * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1015 * c * c * c * c);
}

function createSweptWingGeometry(
  spanHalf: number,
  rootChord: number,
  tipChord: number,
  sweepBack: number,
  thickness: number,
  ringPts = 22,
  spanSegs = 8,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = ringPts + 1;

  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let j = 0; j <= spanSegs; j++) {
    const frac = j / spanSegs;
    const chord = THREE.MathUtils.lerp(rootChord, tipChord, frac);
    const tipFade = frac > 0.92 ? Math.cos(((frac - 0.92) / 0.08) * (Math.PI * 0.42)) : 1.0;
    const localThick = THREE.MathUtils.lerp(thickness, thickness * 0.55, frac) * tipFade;
    const x = spanHalf * frac;
    const sweepZ = sweepBack * frac;

    for (let k = 0; k <= ringPts; k++) {
      const theta = Math.PI + (k / ringPts) * Math.PI * 2;
      const s = 0.5 * (1 - Math.cos(theta));
      const sign = Math.sin(theta) >= 0 ? 1 : -1;
      const yt = nacaHalfThickness(s, localThick / Math.max(0.05, chord)) * chord;
      const camber = chord * 0.018 * 4 * s * (1 - s);
      const y = camber + (sign >= 0 ? yt : -yt * 0.65);
      const z = sweepZ + (s - 0.45) * chord;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      positions.push(x, y, z);
      uvs.push(frac, z);
    }
  }

  const zSpan = Math.max(0.001, maxZ - minZ);
  for (let i = 1; i < uvs.length; i += 2) {
    uvs[i] = (uvs[i] - minZ) / zSpan;
  }

  for (let j = 0; j < spanSegs; j++) {
    for (let k = 0; k < ringPts; k++) {
      const a = j * cols + k;
      const b = (j + 1) * cols + k;
      const c = j * cols + (k + 1);
      const d = (j + 1) * cols + (k + 1);
      indices.push(a, c, b, c, d, b);
    }
  }

  // Closed aerodynamic wingtip cap
  const tipCenterIdx = positions.length / 3;
  positions.push(spanHalf, 0, sweepBack + tipChord * 0.05);
  uvs.push(1, 0.5);
  const lastRow = spanSegs * cols;
  for (let k = 0; k < ringPts; k++) {
    indices.push(tipCenterIdx, lastRow + k, lastRow + k + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createTailFinGeometry(
  height: number,
  rootChord: number,
  tipChord: number,
  sweepBack: number,
  thickness: number,
  ringPts = 20,
  spanSegs = 6,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = ringPts + 1;

  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let j = 0; j <= spanSegs; j++) {
    const frac = j / spanSegs;
    const chord = THREE.MathUtils.lerp(rootChord, tipChord, frac);
    const tipFade = frac > 0.9 ? Math.cos(((frac - 0.9) / 0.1) * (Math.PI * 0.42)) : 1.0;
    const localThick = THREE.MathUtils.lerp(thickness, thickness * 0.5, frac) * tipFade;
    const y = height * frac;
    const sweepZ = sweepBack * frac - rootChord * 0.5;

    for (let k = 0; k <= ringPts; k++) {
      const theta = Math.PI + (k / ringPts) * Math.PI * 2;
      const s = 0.5 * (1 - Math.cos(theta));
      const sign = Math.sin(theta) >= 0 ? -1 : 1; // 0..PI -> port (-X), PI..2PI -> starboard (+X)
      const xt = nacaHalfThickness(s, localThick / Math.max(0.05, chord)) * chord * sign;
      const z = sweepZ + s * chord;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      positions.push(xt, y, z);
      uvs.push(z, frac);
    }
  }

  const zSpan = Math.max(0.001, maxZ - minZ);
  for (let i = 0; i < uvs.length; i += 2) {
    uvs[i] = (uvs[i] - minZ) / zSpan;
  }

  for (let j = 0; j < spanSegs; j++) {
    for (let k = 0; k < ringPts; k++) {
      const a = j * cols + k;
      const b = (j + 1) * cols + k;
      const c = j * cols + (k + 1);
      const d = (j + 1) * cols + (k + 1);
      indices.push(a, c, b, c, d, b);
    }
  }

  const tipCenterIdx = positions.length / 3;
  positions.push(0, height, sweepBack - rootChord * 0.5 + tipChord * 0.5);
  uvs.push(0.5, 1);
  const lastRow = spanSegs * cols;
  for (let k = 0; k < ringPts; k++) {
    indices.push(tipCenterIdx, lastRow + k + 1, lastRow + k);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWingletGeometry(height: number, chord: number, curved = false): THREE.BufferGeometry {
  const ringPts = 14;
  const spanSegs = curved ? 7 : 3;
  const positions: number[] = [];
  const indices: number[] = [];
  const cols = ringPts + 1;

  for (let j = 0; j <= spanSegs; j++) {
    const frac = j / spanSegs;
    const localChord = THREE.MathUtils.lerp(chord, chord * 0.44, frac);
    const localThick = THREE.MathUtils.lerp(0.032, 0.014, frac);
    const y = height * frac;
    const zOff = (curved ? Math.pow(frac, 1.35) : frac) * chord * 0.65 - chord * 0.45;
    const xCurve = curved ? -Math.pow(1 - frac, 2) * 0.02 : 0;

    for (let k = 0; k <= ringPts; k++) {
      const theta = Math.PI + (k / ringPts) * Math.PI * 2;
      const s = 0.5 * (1 - Math.cos(theta));
      const sign = Math.sin(theta) >= 0 ? -1 : 1;
      const xt = nacaHalfThickness(s, localThick / Math.max(0.04, localChord)) * localChord * sign;
      positions.push(xCurve + xt, y, zOff + s * localChord);
    }
  }

  for (let j = 0; j < spanSegs; j++) {
    for (let k = 0; k < ringPts; k++) {
      const a = j * cols + k;
      const b = (j + 1) * cols + k;
      const c = j * cols + (k + 1);
      const d = (j + 1) * cols + (k + 1);
      indices.push(a, c, b, c, d, b);
    }
  }

  const tipCenterIdx = positions.length / 3;
  positions.push(0, height, chord * 0.2 + chord * 0.22);
  const lastRow = spanSegs * cols;
  for (let k = 0; k < ringPts; k++) {
    indices.push(tipCenterIdx, lastRow + k + 1, lastRow + k);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createArrowWingtipFenceGeometry(height: number, chord: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-chord * 0.1, 0);
  shape.lineTo(chord * 0.55, height * 0.58);
  shape.lineTo(chord * 0.95, 0);
  shape.lineTo(chord * 0.6, -height * 0.42);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: false,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.011, 0, -chord * 0.45);
  return geo;
}

function createDorsalFilletGeometry(length: number, height: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.lineTo(length, height);
  shape.quadraticCurveTo(length * 0.45, height * 0.25, 0, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.032, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.016, 0, -length);
  return geo;
}

export interface SharedAircraftResources {
  quality: GraphicsQuality;
  liveryLibrary: AirlineLiveryLibrary;
  fuselageDefaultMat: THREE.MeshPhysicalMaterial;
  wingMat: THREE.MeshStandardMaterial;
  fanMat: THREE.MeshStandardMaterial;
  darkFanMat: THREE.MeshStandardMaterial;
  exhaustMat: THREE.MeshStandardMaterial;
  metalRingMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  cockpitMat: THREE.MeshPhysicalMaterial;
  banditMaskMat: THREE.MeshStandardMaterial;
  propDiscMat: THREE.MeshStandardMaterial;
  navRedMat: THREE.MeshStandardMaterial;
  navGreenMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  antiColRedMat: THREE.MeshStandardMaterial;
  hitBoxGeo: THREE.BoxGeometry;
  hitBoxMat: THREE.MeshBasicMaterial;
  shadowGeo: THREE.PlaneGeometry;
  shadowMat: THREE.MeshBasicMaterial;
  ringGeo: THREE.PlaneGeometry;
  selectedRingMat: THREE.MeshBasicMaterial;
  defaultRingMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createSharedAircraftResources(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): SharedAircraftResources {
  const shadowTex = createContactShadowTexture();
  const ringTex = createRadarRingTexture();
  const wingTex = createWingTexture(maxAnisotropy, quality, maxTexSize);
  const fanTex = createFanBladeTexture(maxAnisotropy, quality, maxTexSize);
  const liveryLibrary = new AirlineLiveryLibrary(maxAnisotropy, quality, maxTexSize);

  const fuselageDefaultMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.14,
    clearcoat: 0.8,
  });

  const wingMat = new THREE.MeshStandardMaterial({
    map: wingTex,
    color: 0xe2e8f0,
    roughness: 0.34,
    metalness: 0.34,
  });

  const fanMat = new THREE.MeshStandardMaterial({
    map: fanTex,
    roughness: 0.3,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });

  const darkFanMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.65,
    side: THREE.DoubleSide,
  });

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.86,
  });

  const metalRingMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.14,
    metalness: 0.94,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f131a,
    roughness: 0.88,
    metalness: 0.05,
  });

  const cockpitMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    roughness: 0.08,
    metalness: 0.3,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });

  const banditMaskMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.25,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });

  const propDiscMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.45,
    roughness: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const navRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 3.0,
  });

  const navGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 3.0,
  });

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 3.2,
  });

  const antiColRedMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xef4444,
    emissiveIntensity: 3.4,
  });

  const hitBoxGeo = new THREE.BoxGeometry(7.6, 3.4, 7.6);
  const hitBoxMat = new THREE.MeshBasicMaterial({ visible: false });

  const shadowGeo = new THREE.PlaneGeometry(5.5, 5.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });

  const ringGeo = new THREE.PlaneGeometry(7.5, 7.5);
  ringGeo.rotateX(-Math.PI / 2);

  const selectedRingMat = new THREE.MeshBasicMaterial({
    map: ringTex,
    color: 0x38bdf8,
    transparent: true,
    depthWrite: false,
    opacity: 0.95,
  });

  const defaultRingMat = new THREE.MeshBasicMaterial({
    map: ringTex,
    color: 0x94a3b8,
    transparent: true,
    depthWrite: false,
    opacity: 0.35,
  });

  return {
    quality,
    liveryLibrary,
    fuselageDefaultMat,
    wingMat,
    fanMat,
    darkFanMat,
    exhaustMat,
    metalRingMat,
    tireMat,
    cockpitMat,
    banditMaskMat,
    propDiscMat,
    navRedMat,
    navGreenMat,
    beaconMat,
    antiColRedMat,
    hitBoxGeo,
    hitBoxMat,
    shadowGeo,
    shadowMat,
    ringGeo,
    selectedRingMat,
    defaultRingMat,
    dispose: () => {
      liveryLibrary.dispose();
      shadowTex.dispose();
      ringTex.dispose();
      wingTex.dispose();
      fanTex.dispose();
      fuselageDefaultMat.dispose();
      wingMat.dispose();
      fanMat.dispose();
      darkFanMat.dispose();
      exhaustMat.dispose();
      metalRingMat.dispose();
      tireMat.dispose();
      cockpitMat.dispose();
      banditMaskMat.dispose();
      propDiscMat.dispose();
      navRedMat.dispose();
      navGreenMat.dispose();
      beaconMat.dispose();
      antiColRedMat.dispose();
      hitBoxGeo.dispose();
      hitBoxMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      ringGeo.dispose();
      selectedRingMat.dispose();
      defaultRingMat.dispose();
    },
  };
}

type AirframeProfile =
  | 'a380'
  | 'b747'
  | 'b777'
  | 'a340'
  | 'a330'
  | 'a350'
  | 'dreamliner'
  | 'widebody'
  | 'a320neo'
  | 'a320ceo'
  | 'b737max'
  | 'b737ng'
  | 'ejet'
  | 'narrowbody'
  | 'rear-jet'
  | 'turboprop'
  | 'light'
  | 'helicopter'
  | 'ground-vehicle';

const REAR_JET_TYPES = new Set([
  'CRJ2', 'CRJ7', 'CRJ9', 'CRJX', 'B712', 'MD82', 'MD83', 'MD87', 'MD88', 'MD90',
  'C25A', 'C25B', 'C25C', 'C500', 'C510', 'C525', 'C550', 'C560', 'C56X', 'C650', 'C680', 'C68A', 'C700', 'C750',
  'E50P', 'E55P', 'PC24', 'HDJT',
  'CL30', 'CL35', 'CL60', 'GL5T', 'GLEX', 'GLF4', 'GLF5', 'GLF6', 'G150', 'G280', 'GA5C', 'GA6C',
  'F900', 'F2TH', 'FA10', 'FA20', 'FA50', 'FA7X', 'FA8X',
  'LJ24', 'LJ25', 'LJ31', 'LJ35', 'LJ40', 'LJ45', 'LJ55', 'LJ60', 'LJ70', 'LJ75',
  'BE40', 'PRM1', 'HA4T', 'EA50', 'SF50',
]);

const TURBOPROP_TWIN_TYPES = new Set([
  'AT43', 'AT45', 'AT72', 'AT75', 'AT76',
  'DH8A', 'DH8B', 'DH8C', 'DH8D',
  'SF34', 'SB20', 'F50', 'E120', 'JS32', 'JS41', 'SW4',
  'BE20', 'BE30', 'BE58', 'BE9L', 'B350',
  'CN35', 'C295', 'DA42', 'DA62', 'D228', 'D328', 'P180', 'L410',
]);

const SINGLE_PROP_TYPES = new Set([
  'C150', 'C152', 'C172', 'C182', 'C206', 'C208', 'C210',
  'P28A', 'P28R', 'P28T', 'PA18', 'PA28', 'PA32', 'PA34', 'PA44', 'PA46',
  'DA20', 'DA40', 'SR20', 'SR22', 'PC12', 'TBM7', 'TBM8', 'TBM9',
  'M20P', 'M20T', 'BE33', 'BE35', 'BE36', 'RV7', 'RV8', 'RV10', 'DR40', 'TB20', 'FDCT', 'ULAC',
]);

function resolveAirframeProfile(typeCode: string | null, sizeClass: AircraftSizeClass): AirframeProfile {
  const t = (typeCode || '').toUpperCase().trim();
  if (sizeClass === 'ground-vehicle') return 'ground-vehicle';
  if (sizeClass === 'helicopter') return 'helicopter';
  if (t === 'A388') return 'a380';
  if (t === 'B744' || t === 'B748' || t === 'B74F') return 'b747';
  if (t === 'B772' || t === 'B773' || t === 'B77W' || t === 'B77L' || t === 'B778' || t === 'B779') return 'b777';
  if (t === 'A342' || t === 'A343' || t === 'A345' || t === 'A346') return 'a340';
  if (t === 'A332' || t === 'A333' || t === 'A338' || t === 'A339') return 'a330';
  if (t === 'A359' || t === 'A35K') return 'a350';
  if (t === 'B788' || t === 'B789' || t === 'B78X') return 'dreamliner';
  if (t === 'A19N' || t === 'A20N' || t === 'A21N' || t === 'BCS1' || t === 'BCS3') return 'a320neo';
  if (t === 'A318' || t === 'A319' || t === 'A320' || t === 'A321') return 'a320ceo';
  if (t === 'B37M' || t === 'B38M' || t === 'B39M' || t === 'B3XM') return 'b737max';
  if (t.startsWith('B73') || t === 'B752' || t === 'B753') return 'b737ng';
  if (t === 'E170' || t === 'E175' || t === 'E190' || t === 'E195' || t === 'E290' || t === 'E295') {
    return 'ejet';
  }
  if (REAR_JET_TYPES.has(t)) return 'rear-jet';
  if (TURBOPROP_TWIN_TYPES.has(t)) return 'turboprop';
  if (SINGLE_PROP_TYPES.has(t)) return 'light';
  if (sizeClass === 'widebody') return 'widebody';
  // Never stick a front nose propeller onto unconfirmed or small business jets!
  if (sizeClass === 'light') return 'rear-jet';
  return 'narrowbody';
}

function getDimensionsByProfile(profile: AirframeProfile, sizeClass: AircraftSizeClass, typeCode: string | null) {
  const t = (typeCode || '').toUpperCase().trim();
  const isStretch = t === 'A321' || t === 'A21N' || t === 'A35K' || t === 'A346' || t === 'B78X' || t === 'B77W' || t === 'B739' || t === 'B39M';
  const isShort = t === 'A318' || t === 'A319' || t === 'A19N' || t === 'B737' || t === 'B37M' || t === 'E170' || t === 'AT43' || t === 'AT45';
  const lenScale = isStretch ? 1.12 : isShort ? 0.88 : 1.0;

  switch (profile) {
    case 'a380':
      return { length: 7.3, radius: 0.44, wingSpanHalf: 3.98, wingChord: 1.78, tailH: 1.56 };
    case 'b747':
      return { length: 7.1, radius: 0.36, wingSpanHalf: 3.45, wingChord: 1.55, tailH: 1.38 };
    case 'b777':
      return { length: 6.75 * (t === 'B772' ? 0.92 : 1), radius: 0.36, wingSpanHalf: 3.3, wingChord: 1.46, tailH: 1.28 };
    case 'a340':
      return { length: 6.7 * lenScale, radius: 0.32, wingSpanHalf: 3.22, wingChord: 1.38, tailH: 1.22 };
    case 'a330':
      return { length: 6.1 * (t === 'A332' ? 0.94 : 1), radius: 0.32, wingSpanHalf: 3.05, wingChord: 1.32, tailH: 1.2 };
    case 'a350':
      return { length: 6.55 * lenScale, radius: 0.34, wingSpanHalf: 3.24, wingChord: 1.4, tailH: 1.24 };
    case 'dreamliner':
      return { length: 6.1 * lenScale, radius: 0.33, wingSpanHalf: 3.05, wingChord: 1.34, tailH: 1.18 };
    case 'widebody':
      return { length: 6.3, radius: 0.33, wingSpanHalf: 3.12, wingChord: 1.36, tailH: 1.22 };
    case 'a320neo':
    case 'a320ceo':
      return { length: 4.05 * lenScale, radius: 0.24, wingSpanHalf: 1.92, wingChord: 0.86, tailH: 0.84 };
    case 'b737max':
    case 'b737ng':
      return { length: 4.08 * lenScale, radius: 0.23, wingSpanHalf: 1.88, wingChord: 0.85, tailH: 0.86 };
    case 'ejet':
      return { length: 3.55 * lenScale, radius: 0.19, wingSpanHalf: 1.62, wingChord: 0.72, tailH: 0.7 };
    case 'rear-jet':
      return { length: 3.25, radius: 0.16, wingSpanHalf: 1.38, wingChord: 0.62, tailH: 0.66 };
    case 'turboprop':
      return { length: 2.9 * lenScale, radius: 0.17, wingSpanHalf: 1.42, wingChord: 0.48, tailH: 0.68 };
    case 'light':
      return { length: 1.45, radius: 0.11, wingSpanHalf: 0.88, wingChord: 0.32, tailH: 0.34 };
    case 'helicopter':
      return { length: 1.8, radius: 0.16, wingSpanHalf: 1.25, wingChord: 0.14, tailH: 0.35 };
    case 'ground-vehicle':
      return { length: 0.95, radius: 0.16, wingSpanHalf: 0.36, wingChord: 0.3, tailH: 0.28 };
    case 'narrowbody':
    default:
      if (sizeClass === 'regional') {
        return { length: 3.3, radius: 0.19, wingSpanHalf: 1.58, wingChord: 0.72, tailH: 0.68 };
      }
      return { length: 4.2, radius: 0.24, wingSpanHalf: 1.98, wingChord: 0.88, tailH: 0.85 };
  }
}

export interface AircraftInstance {
  id: string;
  data: LiveAircraft;
  container: THREE.Group;
  airframe: THREE.Group;
  gearGroup: THREE.Group;
  spinners: THREE.Object3D[];
  hitMesh: THREE.Mesh;
  groundMarker: THREE.Mesh;
  dropLine: THREE.Line;
  trailMesh: THREE.Mesh;
  trailPositions: THREE.Vector3[];
  trailDirty: boolean;
  lastTrailWidthScale: number;
  lastRawLat: number;
  lastRawLon: number;
  lastSeenSec: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  anchorTimeMs: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  velX: number;
  velY: number;
  velZ: number;
  targetTrackRad: number;
  targetHeadingRad: number;
  currentHeadingRad: number;
  targetRollRad: number;
  currentRollRad: number;
  targetPitchRad: number;
  currentPitchRad: number;
  dispose: () => void;
}

function addTurbofanNacelle(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  engRadius: number,
  engLen: number,
  cowlMat: THREE.Material,
  metalMat: THREE.Material,
  fanMat: THREE.Material,
  exhaustMat: THREE.Material,
  wingMountY: number,
  geometriesToDispose: THREE.BufferGeometry[],
  options?: { hasChevron?: boolean; flatBottom?: boolean; radialSegs?: number },
) {
  const radSegs = options?.radialSegs ?? 24;
  // Smooth Lathe outer cowling barrel with subtle aerodynamic waist bulge & aft taper
  const cowlPts = [
    new THREE.Vector2(engRadius * 0.90, -engLen * 0.46),
    new THREE.Vector2(engRadius * 1.00, -engLen * 0.34),
    new THREE.Vector2(engRadius * 1.04, -engLen * 0.08),
    new THREE.Vector2(engRadius * 0.98, engLen * 0.24),
    new THREE.Vector2(engRadius * 0.84, engLen * 0.50),
  ];
  const engGeo = new THREE.LatheGeometry(cowlPts, radSegs);
  engGeo.rotateX(Math.PI / 2);
  if (options?.flatBottom) {
    engGeo.scale(1.06, 0.9, 1); // Boeing 737 CFM "hamster-pouch" cowling profile
  }
  const eng = new THREE.Mesh(engGeo, cowlMat);
  eng.position.set(x, y, z);
  eng.castShadow = true;
  parent.add(eng);

  // Curved chrome intake lip wrapping smoothly from inner throat to cowl rim
  const lipPts = [
    new THREE.Vector2(engRadius * 0.84, -engLen * 0.38),
    new THREE.Vector2(engRadius * 0.87, -engLen * 0.48),
    new THREE.Vector2(engRadius * 0.94, -engLen * 0.51),
    new THREE.Vector2(engRadius * 1.00, -engLen * 0.47),
    new THREE.Vector2(engRadius * 0.99, -engLen * 0.38),
  ];
  const lipGeo = new THREE.LatheGeometry(lipPts, radSegs);
  lipGeo.rotateX(Math.PI / 2);
  if (options?.flatBottom) lipGeo.scale(1.06, 0.9, 1);
  const lip = new THREE.Mesh(lipGeo, metalMat);
  lip.position.set(x, y, z);
  parent.add(lip);

  // Detailed titanium radial fan disc + recessed spinner cone inside intake throat
  const fanGeo = new THREE.CircleGeometry(engRadius * 0.85, radSegs);
  fanGeo.rotateY(Math.PI);
  const fan = new THREE.Mesh(fanGeo, fanMat);
  fan.position.set(x, y, z - engLen * 0.41);
  parent.add(fan);

  const coneGeo = new THREE.ConeGeometry(engRadius * 0.2, engRadius * 0.24, 14);
  coneGeo.rotateX(-Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, metalMat);
  cone.position.set(x, y, z - engLen * 0.39);
  parent.add(cone);

  // Hot-core metallic exhaust nozzle at rear of nacelle
  const exhaustGeo = new THREE.ConeGeometry(engRadius * 0.62, engLen * 0.34, 18);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaust = new THREE.Mesh(exhaustGeo, exhaustMat);
  exhaust.position.set(x, y, z + engLen / 2 + engLen * 0.12);
  parent.add(exhaust);

  // Serrated sawtooth noise-reduction chevrons for Boeing 787 Dreamliner & 737 MAX
  if (options?.hasChevron) {
    const chevGeo = new THREE.CylinderGeometry(engRadius * 0.84, engRadius * 0.72, engLen * 0.18, 12, 1, true);
    chevGeo.rotateX(Math.PI / 2);
    const chev = new THREE.Mesh(chevGeo, exhaustMat);
    chev.position.set(x, y, z + engLen / 2 + engLen * 0.05);
    parent.add(chev);
    geometriesToDispose.push(chevGeo);
  }

  // Swept aerodynamic airfoil pylon fairing engine cleanly up into the wing
  const pylonH = Math.max(0.08, wingMountY - y);
  const pylonGeo = createTailFinGeometry(pylonH, engLen * 0.92, engLen * 0.72, engLen * 0.22, engRadius * 0.28, 12, 2);
  const pylon = new THREE.Mesh(pylonGeo, metalMat);
  pylon.position.set(x, y + engRadius * 0.35, z + engLen * 0.12);
  parent.add(pylon);

  geometriesToDispose.push(engGeo, lipGeo, fanGeo, coneGeo, exhaustGeo, pylonGeo);
}

function buildAirframeMesh(
  aircraft: LiveAircraft,
  shared: SharedAircraftResources,
): {
  airframe: THREE.Group;
  gearGroup: THREE.Group;
  spinners: THREE.Object3D[];
  geometriesToDispose: THREE.BufferGeometry[];
} {
  const airframe = new THREE.Group();
  const gearGroup = new THREE.Group();
  const spinners: THREE.Object3D[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];

  const profile = resolveAirframeProfile(aircraft.aircraftType, aircraft.sizeClass);
  const dims = getDimensionsByProfile(profile, aircraft.sizeClass, aircraft.aircraftType);
  const isDoubleDeck = profile === 'a380';
  const livery = shared.liveryLibrary.getMaterials(aircraft.callsign, aircraft.airlineColor, isDoubleDeck);

  if (profile === 'ground-vehicle') {
    const chassisGeo = new THREE.BoxGeometry(0.46, 0.16, 0.88);
    const chassis = new THREE.Mesh(chassisGeo, livery.tailMat);
    chassis.position.set(0, 0.14, 0);
    chassis.castShadow = true;

    const cabGeo = new THREE.BoxGeometry(0.42, 0.15, 0.42);
    const cab = new THREE.Mesh(cabGeo, shared.cockpitMat);
    cab.position.set(0, 0.28, -0.05);

    const lightbarGeo = new THREE.BoxGeometry(0.32, 0.06, 0.10);
    const lightbar = new THREE.Mesh(lightbarGeo, shared.beaconMat);
    lightbar.position.set(0, 0.38, -0.04);

    const wheelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const sx of [-0.24, 0.24]) {
      for (const sz of [-0.26, 0.26]) {
        const w = new THREE.Mesh(wheelGeo, shared.tireMat);
        w.position.set(sx, 0.08, sz);
        airframe.add(w);
      }
    }

    airframe.add(chassis, cab, lightbar);
    geometriesToDispose.push(chassisGeo, cabGeo, lightbarGeo, wheelGeo);
    airframe.add(gearGroup);
    return { airframe, gearGroup, spinners, geometriesToDispose };
  }

  if (profile === 'helicopter') {
    const bodyGeo = new THREE.CapsuleGeometry(dims.radius, dims.length * 0.45, 6, 12);
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, livery.tailMat);
    body.position.y = 0.24;
    body.castShadow = true;
    airframe.add(body);

    const canopyGeo = new THREE.SphereGeometry(dims.radius * 0.96, 12, 8);
    const canopy = new THREE.Mesh(canopyGeo, shared.cockpitMat);
    canopy.position.set(0, 0.25, -dims.length * 0.22);
    airframe.add(canopy);

    // Twin turboshaft cowling + landing skids
    const cowlingGeo = new THREE.BoxGeometry(dims.radius * 1.1, dims.radius * 0.65, dims.length * 0.32);
    const cowling = new THREE.Mesh(cowlingGeo, livery.engineMat);
    cowling.position.set(0, 0.39, 0.05);
    airframe.add(cowling);

    const skidGeo = new THREE.CylinderGeometry(0.018, 0.018, dims.length * 0.58, 6);
    skidGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const skid = new THREE.Mesh(skidGeo, shared.metalRingMat);
      skid.position.set(side * dims.radius * 1.1, 0.03, -0.05);
      airframe.add(skid);
    }

    const boomGeo = new THREE.CylinderGeometry(0.045, 0.075, dims.length * 0.65, 8);
    boomGeo.rotateX(Math.PI / 2);
    const boom = new THREE.Mesh(boomGeo, livery.fuselageMat);
    boom.position.set(0, 0.26, dims.length * 0.42);
    airframe.add(boom);

    const tailFinGeo = createTailFinGeometry(0.28, 0.22, 0.12, 0.1, 0.024);
    const tailFin = new THREE.Mesh(tailFinGeo, livery.tailMat);
    tailFin.position.set(0, 0.24, dims.length * 0.7);
    airframe.add(tailFin);

    const rotor = new THREE.Group();
    rotor.position.set(0, 0.48, 0);
    const bladeGeo = new THREE.BoxGeometry(dims.wingSpanHalf * 2, 0.02, 0.08);
    const blade1 = new THREE.Mesh(bladeGeo, shared.darkFanMat);
    const blade2 = new THREE.Mesh(bladeGeo, shared.darkFanMat);
    blade2.rotation.y = Math.PI / 2;
    rotor.add(blade1, blade2);
    airframe.add(rotor);
    spinners.push(rotor);
    geometriesToDispose.push(bodyGeo, canopyGeo, cowlingGeo, skidGeo, boomGeo, tailFinGeo, bladeGeo);

    airframe.add(gearGroup);
    return { airframe, gearGroup, spinners, geometriesToDispose };
  }

  // 1. Continuous Smooth Cylindrical Cabin + Aerodynamic Droop Nose + Swept APU Tailcone
  const isHigh = shared.quality === 'high';
  const isMed = shared.quality === 'medium';
  const fuseRadialSegs = isHigh ? 36 : isMed ? 28 : 20;
  const fuseAxialSegs = isHigh ? 18 : isMed ? 14 : 10;
  const airfoilRingPts = isHigh ? 26 : isMed ? 20 : 14;
  const wingSpanSegs = isHigh ? 9 : isMed ? 7 : 5;
  const nacRadialSegs = isHigh ? 28 : isMed ? 22 : 16;

  const gearClearance = profile === 'light' ? 0.12 : dims.radius * 0.85;
  const fuseCenterY = dims.radius + gearClearance;
  const fuseYScale = profile === 'a380' ? 1.16 : 1.0;

  const cylLen = dims.length * 0.64;
  const fuseGeo = new THREE.CylinderGeometry(dims.radius, dims.radius, cylLen, fuseRadialSegs, 1, true);
  fuseGeo.rotateX(-Math.PI / 2);
  if (fuseYScale !== 1.0) {
    fuseGeo.scale(1, fuseYScale, 1);
  }
  const fuse = new THREE.Mesh(fuseGeo, livery.fuselageMat);
  fuse.position.y = fuseCenterY;
  fuse.castShadow = true;
  airframe.add(fuse);
  geometriesToDispose.push(fuseGeo);

  // Boeing 747 Upper Deck Hump (with curved window strip accent)
  if (profile === 'b747') {
    const humpGeo = new THREE.CapsuleGeometry(dims.radius * 0.72, dims.length * 0.24, 10, 18);
    humpGeo.rotateX(-Math.PI / 2);
    const hump = new THREE.Mesh(humpGeo, livery.noseMat);
    hump.position.set(0, fuseCenterY + dims.radius * 0.56, -cylLen * 0.22);
    hump.castShadow = true;
    airframe.add(hump);

    const humpWinGeo = new THREE.BoxGeometry(dims.radius * 1.44, 0.032, dims.length * 0.18);
    const humpWin = new THREE.Mesh(humpWinGeo, shared.cockpitMat);
    humpWin.position.set(0, fuseCenterY + dims.radius * 0.62, -cylLen * 0.16);
    airframe.add(humpWin);
    geometriesToDispose.push(humpGeo, humpWinGeo);
  }

  // Seamless Droop-Camber Aerodynamic Nose Cone + Swept Tail Cone + APU Tailpipe Exhaust
  const noseLen = dims.radius * (profile === 'dreamliner' || profile === 'a350' ? 2.15 : 1.92);
  const droopScale = profile === 'dreamliner' || profile === 'a350' ? 0.20 : 0.16;
  const noseSpec: FuselageCurveSpec = { noseLen, yScale: fuseYScale, droopScale };

  const noseGeo = createAerodynamicNoseGeometry(
    dims.radius,
    noseLen,
    fuseYScale,
    droopScale,
    fuseRadialSegs,
    fuseAxialSegs,
  );
  const nose = new THREE.Mesh(noseGeo, livery.noseMat);
  nose.position.set(0, fuseCenterY, -cylLen / 2);
  nose.castShadow = true;
  airframe.add(nose);

  const tailLen = dims.length * 0.28;
  const tailConeGeo = createAerodynamicTailGeometry(
    dims.radius,
    tailLen,
    fuseYScale,
    profile === 'b777',
    fuseRadialSegs,
    fuseAxialSegs,
  );
  const tailCone = new THREE.Mesh(tailConeGeo, livery.noseMat);
  tailCone.position.set(0, fuseCenterY, cylLen / 2);
  tailCone.castShadow = true;
  airframe.add(tailCone);

  const apuGeo = new THREE.CylinderGeometry(dims.radius * 0.11, dims.radius * 0.16, 0.14, 12);
  apuGeo.rotateX(Math.PI / 2);
  const apu = new THREE.Mesh(apuGeo, shared.exhaustMat);
  apu.position.set(0, fuseCenterY + dims.radius * 0.28, cylLen / 2 + tailLen);
  airframe.add(apu);
  geometriesToDispose.push(noseGeo, tailConeGeo, apuGeo);

  // Flush Contoured Cockpit Windshield Canopy (+ A350 iconic black "Zorro" bandit mask)
  const visorPhiWidth = profile === 'a350' ? Math.PI * 0.42 : profile === 'dreamliner' ? Math.PI * 0.37 : Math.PI * 0.33;
  if (profile === 'b747') {
    const visorGeo = new THREE.SphereGeometry(
      dims.radius * 0.74,
      18,
      10,
      Math.PI * 1.5 - visorPhiWidth,
      visorPhiWidth * 2,
      Math.PI * 0.22,
      Math.PI * 0.18,
    );
    const visor = new THREE.Mesh(visorGeo, shared.cockpitMat);
    visor.position.set(0, fuseCenterY + dims.radius * 0.56, -cylLen * 0.31);
    airframe.add(visor);
    geometriesToDispose.push(visorGeo);
  } else {
    const visorGeo = createCockpitCanopyGeometry(
      dims.radius,
      noseSpec,
      profile === 'a350' ? 0.24 : 0.26,
      profile === 'a350' ? 0.49 : 0.46,
      visorPhiWidth,
    );
    const visor = new THREE.Mesh(visorGeo, profile === 'a350' ? shared.banditMaskMat : shared.cockpitMat);
    visor.position.set(0, fuseCenterY, -cylLen / 2);
    airframe.add(visor);
    geometriesToDispose.push(visorGeo);
  }

  // Smooth Belly Karman Wing-Box Fairing + Turboprop Main Gear Blister Sponsons + Dorsal SATCOM & VHF Antennas
  const bellyGeo = new THREE.CapsuleGeometry(dims.radius * 0.58, dims.wingChord * 0.95, 8, 16);
  bellyGeo.rotateX(Math.PI / 2);
  bellyGeo.scale(1.12, 0.50, 1);
  const belly = new THREE.Mesh(bellyGeo, livery.engineMat);
  belly.position.set(0, fuseCenterY - dims.radius * 0.72, 0.05);
  airframe.add(belly);

  if (profile === 'turboprop') {
    const sponsonGeo = new THREE.CapsuleGeometry(dims.radius * 0.42, dims.wingChord * 1.1, 6, 12);
    sponsonGeo.rotateX(Math.PI / 2);
    sponsonGeo.scale(0.8, 0.72, 1);
    for (const side of [-1, 1]) {
      const sp = new THREE.Mesh(sponsonGeo, livery.engineMat);
      sp.position.set(side * dims.radius * 0.88, fuseCenterY - dims.radius * 0.48, 0.08);
      airframe.add(sp);
    }
    geometriesToDispose.push(sponsonGeo);
  }

  const antGeo = new THREE.BoxGeometry(0.018, 0.09, 0.14);
  const ant = new THREE.Mesh(antGeo, shared.metalRingMat);
  ant.position.set(0, fuseCenterY + dims.radius * fuseYScale + 0.04, -0.45);
  airframe.add(ant);
  geometriesToDispose.push(bellyGeo, antGeo);

  if (profile !== 'light') {
    const satcomGeo = new THREE.CapsuleGeometry(dims.radius * 0.21, dims.radius * 0.52, 6, 12);
    satcomGeo.rotateX(Math.PI / 2);
    satcomGeo.scale(0.85, 0.42, 1);
    const satcom = new THREE.Mesh(satcomGeo, livery.noseMat);
    satcom.position.set(0, fuseCenterY + dims.radius * fuseYScale * 0.98, 0.35);
    airframe.add(satcom);

    const aftAnt = new THREE.Mesh(antGeo, shared.metalRingMat);
    aftAnt.position.set(0, fuseCenterY + dims.radius * fuseYScale + 0.035, cylLen * 0.25);
    airframe.add(aftAnt);
    geometriesToDispose.push(satcomGeo);
  }

  // 2. Smooth Lofted Cambered Airfoil Main Wings + Model-Accurate Dihedral Angle
  const isHighWing = profile === 'turboprop';
  const wingMountY = isHighWing ? fuseCenterY + dims.radius * 0.78 : fuseCenterY - dims.radius * 0.36;
  const wingSweep = profile === 'turboprop' ? dims.wingSpanHalf * 0.12 : dims.wingSpanHalf * 0.48;
  const wingDihedralRad = isHighWing
    ? 0.0
    : profile === 'dreamliner' || profile === 'a350'
      ? 0.082
      : profile === 'light'
        ? 0.03
        : 0.062;
  const wingYAt = (absX: number) => wingMountY + absX * Math.tan(wingDihedralRad);

  const wingGeo = createSweptWingGeometry(
    dims.wingSpanHalf,
    dims.wingChord,
    dims.wingChord * 0.32,
    wingSweep,
    0.055,
    airfoilRingPts,
    wingSpanSegs,
  );
  geometriesToDispose.push(wingGeo);

  const rightWing = new THREE.Mesh(wingGeo, shared.wingMat);
  rightWing.position.set(0, wingMountY, -0.05);
  rightWing.rotation.z = wingDihedralRad;
  rightWing.castShadow = true;
  airframe.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, shared.wingMat);
  leftWing.position.set(0, wingMountY, -0.05);
  leftWing.scale.x = -1;
  leftWing.rotation.z = -wingDihedralRad;
  leftWing.castShadow = true;
  airframe.add(leftWing);

  // Wing struts for Cessna-style light high-wing or general aviation
  if (profile === 'light') {
    const strutGeo = new THREE.CylinderGeometry(0.014, 0.014, dims.wingSpanHalf * 0.56, 6);
    geometriesToDispose.push(strutGeo);
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(strutGeo, shared.metalRingMat);
      strut.position.set(side * dims.wingSpanHalf * 0.32, wingMountY - 0.08, -0.04);
      strut.rotation.z = side * 1.15;
      airframe.add(strut);
    }
  }

  // Flap Track Fairings ("canoes" under swept jet wings)
  if (!isHighWing && profile !== 'light') {
    const canoeGeo = new THREE.CapsuleGeometry(0.032, dims.wingChord * 0.42, 4, 6);
    canoeGeo.rotateX(Math.PI / 2);
    geometriesToDispose.push(canoeGeo);
    for (const side of [-1, 1]) {
      for (const f of [0.32, 0.56, 0.76]) {
        const ax = dims.wingSpanHalf * f;
        const canoe = new THREE.Mesh(canoeGeo, livery.engineMat);
        canoe.position.set(
          side * ax,
          wingYAt(ax) - 0.04,
          wingSweep * f + dims.wingChord * 0.35,
        );
        airframe.add(canoe);
      }
    }
  }

  // Model-Specific Wingtips: Arrow Fences (A320ceo/A380), Split Scimitar (737 MAX), Raked (787/777/747), Curled Sharklets (A350/A320neo/A330/737NG)
  if (profile !== 'light' && profile !== 'turboprop') {
    const tipY = wingYAt(dims.wingSpanHalf);
    if (profile === 'a320ceo' || profile === 'a380') {
      const fenceGeo = createArrowWingtipFenceGeometry(dims.tailH * 0.24, dims.wingChord * 0.34);
      geometriesToDispose.push(fenceGeo);
      for (const side of [-1, 1]) {
        const fMesh = new THREE.Mesh(fenceGeo, livery.wingletMat);
        fMesh.position.set(side * dims.wingSpanHalf, tipY, wingSweep - 0.02);
        airframe.add(fMesh);
      }
    } else if (profile === 'b737max') {
      const upGeo = createWingletGeometry(dims.tailH * 0.34, dims.wingChord * 0.28, true);
      const downGeo = createWingletGeometry(dims.tailH * 0.19, dims.wingChord * 0.22, false);
      geometriesToDispose.push(upGeo, downGeo);
      for (const side of [-1, 1]) {
        const up = new THREE.Mesh(upGeo, livery.wingletMat);
        up.position.set(side * dims.wingSpanHalf, tipY, wingSweep - 0.02);
        up.rotation.z = side * -0.28;
        const dn = new THREE.Mesh(downGeo, livery.wingletMat);
        dn.position.set(side * dims.wingSpanHalf, tipY, wingSweep - 0.02);
        dn.rotation.z = side * -(Math.PI - 0.42);
        airframe.add(up, dn);
      }
    } else {
      const isRaked = profile === 'dreamliner' || profile === 'b747' || profile === 'b777';
      const isCurved = profile === 'a350' || profile === 'a320neo' || profile === 'a330' || profile === 'ejet';
      const wingletGeo = createWingletGeometry(
        dims.tailH * (isRaked ? 0.2 : profile === 'a350' ? 0.38 : 0.34),
        dims.wingChord * 0.3,
        isCurved,
      );
      geometriesToDispose.push(wingletGeo);
      for (const side of [-1, 1]) {
        const wl = new THREE.Mesh(wingletGeo, livery.wingletMat);
        wl.position.set(side * dims.wingSpanHalf, tipY - 0.01, wingSweep - 0.02);
        wl.rotation.z = side * (isRaked ? -1.08 : -0.26);
        airframe.add(wl);
      }
    }
  }

  // 3. Engines (4 engines for A380/B747/A340, Chevrons for 787/737MAX, Flat-bottomed CFM for 737, Aft pods for CRJ/Bizjets, Turboprops for ATR)
  const isQuad = profile === 'a380' || profile === 'b747' || profile === 'a340';
  const hasChevron = profile === 'dreamliner' || profile === 'b737max';
  const isFlatBottom = profile === 'b737ng' || profile === 'b737max';

  if (isQuad) {
    const engRadius = dims.radius * (profile === 'a340' ? 0.35 : 0.38);
    const engLen = dims.wingChord * 0.58;
    for (const side of [-1, 1]) {
      for (const frac of [0.33, 0.62]) {
        const ax = dims.wingSpanHalf * frac;
        const ex = side * ax;
        const ez = wingSweep * frac - 0.18;
        const wy = wingYAt(ax);
        const ey = wy - engRadius * 1.15;
        addTurbofanNacelle(
          airframe,
          ex,
          ey,
          ez,
          engRadius,
          engLen,
          livery.engineMat,
          shared.metalRingMat,
          shared.fanMat,
          shared.exhaustMat,
          wy,
          geometriesToDispose,
          { radialSegs: nacRadialSegs },
        );
      }
    }
  } else if (profile === 'rear-jet') {
    const engRadius = dims.radius * 0.52;
    const engLen = dims.wingChord * 0.85;
    const aftZ = cylLen * 0.42;
    for (const side of [-1, 1]) {
      addTurbofanNacelle(
        airframe,
        side * (dims.radius + engRadius * 1.15),
        fuseCenterY + dims.radius * 0.48,
        aftZ,
        engRadius,
        engLen,
        livery.engineMat,
        shared.metalRingMat,
        shared.fanMat,
        shared.exhaustMat,
        fuseCenterY + dims.radius * 0.48,
        geometriesToDispose,
        { radialSegs: nacRadialSegs },
      );
    }
  } else if (profile === 'turboprop') {
    const engRadius = dims.radius * 0.44;
    const engLen = dims.wingChord * 1.15;
    const propBladeGeo = new THREE.BoxGeometry(engRadius * 4.0, 0.036, 0.02);
    const propDiscGeo = new THREE.CircleGeometry(engRadius * 2.05, 16);
    const propTipGeo = new THREE.BoxGeometry(0.06, 0.04, 0.025);
    geometriesToDispose.push(propBladeGeo, propDiscGeo, propTipGeo);

    for (const side of [-1, 1]) {
      const ex = side * dims.wingSpanHalf * 0.34;
      addTurbofanNacelle(
        airframe,
        ex,
        wingMountY - 0.04,
        -0.14,
        engRadius,
        engLen,
        livery.engineMat,
        shared.metalRingMat,
        shared.darkFanMat,
        shared.exhaustMat,
        wingMountY,
        geometriesToDispose,
        { radialSegs: nacRadialSegs },
      );
      const propGroup = new THREE.Group();
      propGroup.position.set(ex, wingMountY - 0.04, -0.14 - engLen / 2 - 0.04);
      const b1 = new THREE.Mesh(propBladeGeo, shared.darkFanMat);
      const b2 = new THREE.Mesh(propBladeGeo, shared.darkFanMat);
      b2.rotation.z = Math.PI / 3;
      const b3 = new THREE.Mesh(propBladeGeo, shared.darkFanMat);
      b3.rotation.z = (Math.PI * 2) / 3;
      const tip1 = new THREE.Mesh(propTipGeo, shared.beaconMat);
      tip1.position.x = engRadius * 1.95;
      const tip2 = new THREE.Mesh(propTipGeo, shared.beaconMat);
      tip2.position.x = -engRadius * 1.95;
      const disc = new THREE.Mesh(propDiscGeo, shared.propDiscMat);
      propGroup.add(b1, b2, b3, tip1, tip2, disc);
      airframe.add(propGroup);
      spinners.push(propGroup);
    }
  } else if (profile === 'light') {
    const propBladeGeo = new THREE.BoxGeometry(0.46, 0.028, 0.015);
    const propDiscGeo = new THREE.CircleGeometry(0.24, 14);
    const noseProp = new THREE.Group();
    noseProp.position.set(0, fuseCenterY - dims.radius * 0.14, -cylLen / 2 - noseLen - 0.03);
    noseProp.add(new THREE.Mesh(propBladeGeo, shared.darkFanMat), new THREE.Mesh(propDiscGeo, shared.propDiscMat));
    airframe.add(noseProp);
    spinners.push(noseProp);
    geometriesToDispose.push(propBladeGeo, propDiscGeo);
  } else {
    const engRadius =
      dims.radius *
      (profile === 'b777'
        ? 0.54
        : profile === 'a350' || profile === 'dreamliner'
          ? 0.49
          : profile === 'a320neo' || profile === 'b737max'
            ? 0.48
            : 0.44);
    const engLen = dims.wingChord * 0.68;
    for (const side of [-1, 1]) {
      const frac = 0.36;
      const ax = dims.wingSpanHalf * frac;
      const ex = side * ax;
      const ez = wingSweep * frac - 0.16;
      const wy = wingYAt(ax);
      const ey = wy - engRadius * 1.1;
      addTurbofanNacelle(
        airframe,
        ex,
        ey,
        ez,
        engRadius,
        engLen,
        livery.engineMat,
        shared.metalRingMat,
        shared.fanMat,
        shared.exhaustMat,
        wy,
        geometriesToDispose,
        { hasChevron, flatBottom: isFlatBottom, radialSegs: nacRadialSegs },
      );
    }
  }

  // 4. Smooth Lofted Vertical Tail Fin + Optional Boeing Dorsal Fillet
  const tailZ = cylLen / 2 + tailLen * 0.52;
  const vStabGeo = createTailFinGeometry(
    dims.tailH,
    dims.wingChord * 0.80,
    dims.wingChord * 0.34,
    dims.tailH * 0.44,
    0.052,
    airfoilRingPts,
    Math.max(4, wingSpanSegs - 2),
  );
  geometriesToDispose.push(vStabGeo);
  const vStab = new THREE.Mesh(vStabGeo, livery.tailMat);
  vStab.position.set(0, fuseCenterY + dims.radius * 0.88, tailZ - 0.08);
  vStab.castShadow = true;
  airframe.add(vStab);

  if (
    profile === 'b737ng' ||
    profile === 'b737max' ||
    profile === 'b747' ||
    profile === 'b777' ||
    profile === 'ejet'
  ) {
    const filletGeo = createDorsalFilletGeometry(dims.wingChord * 0.65, dims.tailH * 0.28);
    const fillet = new THREE.Mesh(filletGeo, livery.noseMat);
    fillet.position.set(0, fuseCenterY + dims.radius * 0.88, tailZ - 0.08 - dims.wingChord * 0.38);
    airframe.add(fillet);
    geometriesToDispose.push(filletGeo);
  }

  // 5. Smooth Lofted Airfoil Horizontal Stabilizers (High T-Tail for CRJ / Turboprops, Low tail for rest)
  const isTTail = profile === 'rear-jet' || profile === 'turboprop';
  const hStabGeo = createSweptWingGeometry(
    dims.wingSpanHalf * 0.38,
    dims.wingChord * 0.52,
    dims.wingChord * 0.22,
    dims.wingSpanHalf * 0.18,
    0.036,
    Math.max(14, airfoilRingPts - 4),
    Math.max(4, wingSpanSegs - 3),
  );
  geometriesToDispose.push(hStabGeo);
  const hStabY = isTTail ? fuseCenterY + dims.radius * 0.88 + dims.tailH * 0.94 : fuseCenterY + dims.radius * 0.24;
  const hStabZ = isTTail ? tailZ + dims.tailH * 0.36 : tailZ;

  const hStabR = new THREE.Mesh(hStabGeo, shared.wingMat);
  hStabR.position.set(0, hStabY, hStabZ);
  airframe.add(hStabR);
  const hStabL = new THREE.Mesh(hStabGeo, shared.wingMat);
  hStabL.position.set(0, hStabY, hStabZ);
  hStabL.scale.x = -1;
  airframe.add(hStabL);

  // 6. Retractable Tricycle Landing Gear (2-wheel narrowbody, 4-wheel bogie, 6-wheel B777/A35K, centerline A340)
  const wheelR = Math.max(0.038, dims.radius * 0.24);
  const noseStrutH = Math.max(0.08, fuseCenterY - dims.radius * 0.72 - wheelR);
  const mainAttachY = isHighWing ? fuseCenterY - dims.radius * 0.62 : wingMountY;
  const mainStrutH = Math.max(0.1, mainAttachY - wheelR);

  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelR * 0.65, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.52, wheelR * 0.52, wheelR * 0.68, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const noseStrutGeo = new THREE.CylinderGeometry(wheelR * 0.24, wheelR * 0.2, noseStrutH, 6);
  const mainStrutGeo = new THREE.CylinderGeometry(wheelR * 0.28, wheelR * 0.24, mainStrutH, 6);
  geometriesToDispose.push(wheelGeo, hubGeo, noseStrutGeo, mainStrutGeo);

  // Nose landing gear
  const noseGearZ = -cylLen * 0.44;
  const noseStrut = new THREE.Mesh(noseStrutGeo, shared.metalRingMat);
  noseStrut.position.set(0, noseStrutH / 2 + wheelR, noseGearZ);
  gearGroup.add(noseStrut);
  const noseWheelSides = profile === 'light' ? [0] : [-1, 1];
  for (const ws of noseWheelSides) {
    const nw = new THREE.Mesh(wheelGeo, shared.tireMat);
    nw.position.set(ws * wheelR * 0.55, wheelR, noseGearZ);
    const nh = new THREE.Mesh(hubGeo, shared.metalRingMat);
    nh.position.copy(nw.position);
    gearGroup.add(nw, nh);
  }
  const taxiLamp = new THREE.Mesh(new THREE.SphereGeometry(wheelR * 0.35, 6, 6), shared.beaconMat);
  taxiLamp.position.set(0, noseStrutH * 0.55 + wheelR, noseGearZ - wheelR * 0.4);
  gearGroup.add(taxiLamp);
  geometriesToDispose.push(taxiLamp.geometry);

  // Main landing gear bogies
  const isSixWheel =
    profile === 'b777' || (profile === 'a350' && (aircraft.aircraftType || '').toUpperCase() === 'A35K');
  const isFourWheel =
    profile === 'a380' ||
    profile === 'b747' ||
    profile === 'a350' ||
    profile === 'a340' ||
    profile === 'a330' ||
    profile === 'dreamliner' ||
    profile === 'widebody';

  const zOffsets = isSixWheel
    ? [-wheelR * 1.4, 0, wheelR * 1.4]
    : isFourWheel
      ? [-wheelR * 1.05, wheelR * 1.05]
      : [0];

  const mainTrackX = isHighWing ? dims.radius * 1.15 : dims.radius * 1.45;
  for (const side of [-1, 1]) {
    const mStrut = new THREE.Mesh(mainStrutGeo, shared.metalRingMat);
    mStrut.position.set(side * mainTrackX, mainStrutH / 2 + wheelR, 0.12);
    gearGroup.add(mStrut);

    for (const wz of zOffsets) {
      for (const ws of profile === 'light' ? [0] : [-1, 1]) {
        const mw = new THREE.Mesh(wheelGeo, shared.tireMat);
        mw.position.set(side * mainTrackX + ws * wheelR * 0.62, wheelR, 0.12 + wz);
        const mh = new THREE.Mesh(hubGeo, shared.metalRingMat);
        mh.position.copy(mw.position);
        gearGroup.add(mw, mh);
      }
    }
  }

  // Centerline bogie for A340 & inner fuselage bogies for A380/B747
  if (profile === 'a340' || profile === 'a380' || profile === 'b747') {
    const centerXs = profile === 'a340' ? [0] : [-dims.radius * 0.55, dims.radius * 0.55];
    for (const cx of centerXs) {
      const cStrut = new THREE.Mesh(mainStrutGeo, shared.metalRingMat);
      cStrut.position.set(cx, mainStrutH / 2 + wheelR, 0.16);
      gearGroup.add(cStrut);
      for (const ws of [-1, 1]) {
        const mw = new THREE.Mesh(wheelGeo, shared.tireMat);
        mw.position.set(cx + ws * wheelR * 0.58, wheelR, 0.16);
        gearGroup.add(mw);
      }
    }
  }

  gearGroup.visible = aircraft.onGround || aircraft.altitudeAglFt < 1400;
  airframe.add(gearGroup);

  // 7. Wingtip Navigation Lights (aligned with dihedral wingtip) + Dorsal/Belly Beacons + Tail Strobe
  const navGeo = new THREE.SphereGeometry(0.06, 6, 6);
  geometriesToDispose.push(navGeo);
  const tipLightY = wingYAt(dims.wingSpanHalf) + 0.025;
  const portLight = new THREE.Mesh(navGeo, shared.navRedMat);
  portLight.position.set(-dims.wingSpanHalf, tipLightY, wingSweep - 0.05);
  airframe.add(portLight);

  const stbdLight = new THREE.Mesh(navGeo, shared.navGreenMat);
  stbdLight.position.set(dims.wingSpanHalf, tipLightY, wingSweep - 0.05);
  airframe.add(stbdLight);

  const dorsalBeacon = new THREE.Mesh(navGeo, shared.antiColRedMat);
  dorsalBeacon.position.set(0, fuseCenterY + dims.radius + 0.06, -0.05);
  airframe.add(dorsalBeacon);

  const bellyBeacon = new THREE.Mesh(navGeo, shared.antiColRedMat);
  bellyBeacon.position.set(0, fuseCenterY - dims.radius * 0.95, 0.1);
  airframe.add(bellyBeacon);

  const tailStrobe = new THREE.Mesh(navGeo, shared.beaconMat);
  tailStrobe.position.set(0, fuseCenterY + dims.radius * 0.28, cylLen / 2 + tailLen);
  airframe.add(tailStrobe);

  return { airframe, gearGroup, spinners, geometriesToDispose };
}

export function createAircraftInstance(
  aircraft: LiveAircraft,
  shared: SharedAircraftResources,
  parentGroup: THREE.Group,
  visibilityScale: number,
  showTrails: boolean,
  fetchAgeSec = 0,
): AircraftInstance {
  const container = new THREE.Group();
  const { airframe, gearGroup, spinners, geometriesToDispose } = buildAirframeMesh(aircraft, shared);

  const MAX_TRAIL_POINTS = 80;
  airframe.traverse((obj) => {
    obj.renderOrder = 20;
  });
  airframe.scale.setScalar(visibilityScale);
  container.add(airframe);

  const hitMesh = new THREE.Mesh(shared.hitBoxGeo, shared.hitBoxMat);
  hitMesh.layers.set(1);
  hitMesh.userData.aircraftId = aircraft.id;
  airframe.add(hitMesh);

  const groundMarker = new THREE.Mesh(
    aircraft.onGround ? shared.shadowGeo : shared.ringGeo,
    shared.defaultRingMat,
  );
  groundMarker.position.y = 0.17;
  groundMarker.renderOrder = 22;
  container.add(groundMarker);

  const dropBuf = new Float32Array(6);
  const dropAttr = new THREE.BufferAttribute(dropBuf, 3);
  dropAttr.setUsage(THREE.DynamicDrawUsage);
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', dropAttr);
  const dropMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.36,
  });
  const dropLine = new THREE.Line(dropGeo, dropMat);
  dropLine.renderOrder = 21;
  container.add(dropLine);

  const xz = latLonToXZ(aircraft.lat, aircraft.lon);
  const y = feetMslToWorldY(aircraft.altitudeFt, aircraft.onGround);

  const headingRad = THREE.MathUtils.degToRad(aircraft.headingDeg);
  const trackRad = THREE.MathUtils.degToRad(aircraft.trackDeg ?? aircraft.headingDeg);
  const speedUnitsPerSec = (aircraft.groundSpeedKt * 0.514444) / METERS_PER_UNIT;
  const vx = Math.sin(trackRad) * speedUnitsPerSec;
  const vz = -Math.cos(trackRad) * speedUnitsPerSec;
  const vy = aircraft.onGround ? 0 : (aircraft.verticalRateFpm * 0.00508) / METERS_PER_UNIT;

  const ageSec = THREE.MathUtils.clamp((aircraft.seenSec || 0) + fetchAgeSec, 0, 10);
  const startX = xz.x + vx * ageSec;
  const startZ = xz.z + vz * ageSec;
  const startY = Math.max(0, y + vy * ageSec);
  const initialPos = new THREE.Vector3(startX, startY, startZ);

  const trailPositions: THREE.Vector3[] = [];
  if (!aircraft.onGround && aircraft.groundSpeedKt > 35 && speedUnitsPerSec > 0.2) {
    const seedSteps = 14;
    const totalSeedSec = 22;
    for (let s = seedSteps; s >= 1; s--) {
      const backSec = (s / seedSteps) * totalSeedSec;
      trailPositions.push(
        new THREE.Vector3(
          startX - vx * backSec,
          Math.max(0.35, startY - vy * backSec),
          startZ - vz * backSec,
        ),
      );
    }
  }
  trailPositions.push(initialPos.clone());

  const maxVerts = MAX_TRAIL_POINTS * 2;
  const maxIndices = (MAX_TRAIL_POINTS - 1) * 6;
  const trailPosBuf = new Float32Array(maxVerts * 3);
  const trailColBuf = new Float32Array(maxVerts * 3);
  const trailIdxBuf = new Uint16Array(maxIndices);
  for (let i = 0; i < MAX_TRAIL_POINTS - 1; i++) {
    const v0 = i * 2;
    const v1 = v0 + 1;
    const v2 = v0 + 2;
    const v3 = v0 + 3;
    const base = i * 6;
    trailIdxBuf[base] = v0;
    trailIdxBuf[base + 1] = v1;
    trailIdxBuf[base + 2] = v2;
    trailIdxBuf[base + 3] = v1;
    trailIdxBuf[base + 4] = v3;
    trailIdxBuf[base + 5] = v2;
  }

  const trailPosAttr = new THREE.BufferAttribute(trailPosBuf, 3);
  trailPosAttr.setUsage(THREE.DynamicDrawUsage);
  const trailColAttr = new THREE.BufferAttribute(trailColBuf, 3);
  trailColAttr.setUsage(THREE.DynamicDrawUsage);

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', trailPosAttr);
  trailGeo.setAttribute('color', trailColAttr);
  trailGeo.setIndex(new THREE.BufferAttribute(trailIdxBuf, 1));
  trailGeo.setDrawRange(0, 0);

  const trailMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.visible = showTrails && (!aircraft.onGround || aircraft.groundSpeedKt > 40) && trailPositions.length >= 2;
  trailMesh.frustumCulled = false;
  trailMesh.renderOrder = 21;

  parentGroup.add(container);
  parentGroup.add(trailMesh);

  const rollRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(aircraft.rollDeg, -35, 35));
  const pitchRad = aircraft.onGround
    ? 0
    : THREE.MathUtils.clamp((aircraft.verticalRateFpm / 3000) * 0.16, -0.18, 0.22);

  airframe.position.set(startX, startY, startZ);
  airframe.rotation.order = 'YXZ';
  airframe.rotation.y = -headingRad;
  airframe.rotation.x = pitchRad;
  airframe.rotation.z = -rollRad;
  groundMarker.position.set(startX, 0.17, startZ);
  dropLine.position.set(startX, 0, startZ);

  const instance: AircraftInstance = {
    id: aircraft.id,
    data: aircraft,
    container,
    airframe,
    gearGroup,
    spinners,
    hitMesh,
    groundMarker,
    dropLine,
    trailMesh,
    trailPositions,
    trailDirty: trailPositions.length >= 2,
    lastTrailWidthScale: visibilityScale,
    lastRawLat: aircraft.lat,
    lastRawLon: aircraft.lon,
    lastSeenSec: aircraft.seenSec || 0,
    anchorX: xz.x,
    anchorY: y,
    anchorZ: xz.z,
    anchorTimeMs: performance.now() - ageSec * 1000,
    currentX: startX,
    currentY: startY,
    currentZ: startZ,
    velX: vx,
    velY: vy,
    velZ: vz,
    targetTrackRad: trackRad,
    targetHeadingRad: headingRad,
    currentHeadingRad: headingRad,
    targetRollRad: rollRad,
    currentRollRad: rollRad,
    targetPitchRad: pitchRad,
    currentPitchRad: pitchRad,
    dispose: () => {
      parentGroup.remove(container);
      parentGroup.remove(trailMesh);
      for (const g of geometriesToDispose) g.dispose();
      dropGeo.dispose();
      dropMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
    },
  };

  rebuildTrailRibbon(instance, visibilityScale);

  return instance;
}

function rebuildTrailRibbon(inst: AircraftInstance, visibilityScale: number): void {
  const count = inst.trailPositions.length;
  if (count < 2) {
    inst.trailMesh.geometry.setDrawRange(0, 0);
    return;
  }

  const posAttr = inst.trailMesh.geometry.attributes.position as THREE.BufferAttribute;
  const colAttr = inst.trailMesh.geometry.attributes.color as THREE.BufferAttribute;
  const baseColor = _trailColor.set(inst.data.airlineColor);
  const maxHalfW = (inst.data.sizeClass === 'widebody' ? 0.72 : 0.54) * Math.max(0.8, visibilityScale * 0.65);

  let prevNx = 1;
  let prevNz = 0;

  for (let i = 0; i < count; i++) {
    const p = inst.trailPositions[i];
    const pNext = i < count - 1 ? inst.trailPositions[i + 1] : inst.trailPositions[i];
    const pPrev = i > 0 ? inst.trailPositions[i - 1] : inst.trailPositions[i];
    const dx = pNext.x - pPrev.x;
    const dz = pNext.z - pPrev.z;
    const lenXZ = Math.hypot(dx, dz);
    if (lenXZ > 1e-4) {
      prevNx = -dz / lenXZ;
      prevNz = dx / lenXZ;
    }

    const t = i / Math.max(1, count - 1); // 0 = oldest tail, 1 = nose/aircraft
    const halfW = maxHalfW * (0.14 + 0.86 * t);

    const vIdx = i * 2;
    posAttr.setXYZ(vIdx, p.x + prevNx * halfW, p.y, p.z + prevNz * halfW);
    posAttr.setXYZ(vIdx + 1, p.x - prevNx * halfW, p.y, p.z - prevNz * halfW);

    // Bright icy-white highlight near aircraft fading smoothly through airline color toward tail
    const fade = 0.2 + 0.8 * t;
    const mixHighlight = t > 0.7 ? (t - 0.7) / 0.3 : 0;
    const r = THREE.MathUtils.lerp(baseColor.r, _trailHighlight.r, mixHighlight * 0.72) * fade;
    const g = THREE.MathUtils.lerp(baseColor.g, _trailHighlight.g, mixHighlight * 0.72) * fade;
    const b = THREE.MathUtils.lerp(baseColor.b, _trailHighlight.b, mixHighlight * 0.72) * fade;
    colAttr.setXYZ(vIdx, r, g, b);
    colAttr.setXYZ(vIdx + 1, r, g, b);
  }

  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  inst.trailMesh.geometry.setDrawRange(0, (count - 1) * 6);
  inst.trailDirty = false;
  inst.lastTrailWidthScale = visibilityScale;
}

export function updateAircraftTarget(
  inst: AircraftInstance,
  aircraft: LiveAircraft,
  fetchAgeSec = 0,
): void {
  inst.data = aircraft;
  const xz = latLonToXZ(aircraft.lat, aircraft.lon);
  const y = feetMslToWorldY(aircraft.altitudeFt, aircraft.onGround);

  inst.targetHeadingRad = THREE.MathUtils.degToRad(aircraft.headingDeg);
  inst.targetTrackRad = THREE.MathUtils.degToRad(aircraft.trackDeg ?? aircraft.headingDeg);
  inst.targetRollRad = aircraft.onGround
    ? 0
    : THREE.MathUtils.degToRad(THREE.MathUtils.clamp(aircraft.rollDeg, -35, 35));
  inst.targetPitchRad = aircraft.onGround
    ? 0
    : THREE.MathUtils.clamp((aircraft.verticalRateFpm / 3000) * 0.16, -0.18, 0.22);

  // Reset the dead-reckoning anchor when the transponder reports a new position or a fresh packet resets seenSec.
  const posChanged =
    Math.abs(aircraft.lat - inst.lastRawLat) > 1e-6 ||
    Math.abs(aircraft.lon - inst.lastRawLon) > 1e-6;
  const seenReset = inst.lastSeenSec - (aircraft.seenSec || 0) > 1.8;

  if (posChanged || (seenReset && aircraft.groundSpeedKt > 2)) {
    inst.lastRawLat = aircraft.lat;
    inst.lastRawLon = aircraft.lon;
    inst.anchorX = xz.x;
    inst.anchorZ = xz.z;
    inst.anchorY = y;
    const ageSec = THREE.MathUtils.clamp((aircraft.seenSec || 0) + fetchAgeSec, 0, 10);
    inst.anchorTimeMs = performance.now() - ageSec * 1000;
  } else if (Math.abs(y - inst.anchorY) > 0.08) {
    inst.anchorY = y;
  }
  inst.lastSeenSec = aircraft.seenSec || 0;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export function stepAircraftKinematics(
  inst: AircraftInstance,
  dt: number,
  isSelected: boolean,
  visibilityScale: number,
  showTrails: boolean,
  shared: SharedAircraftResources,
): void {
  const rawElapsed = Math.max(0, (performance.now() - inst.anchorTimeMs) / 1000);
  const linearWindow = inst.data.onGround ? 16 : 22;
  const tailWindow = inst.data.onGround ? 14 : 18;
  let effectiveElapsed = rawElapsed;
  let speedFactor = 1;
  if (rawElapsed > linearWindow) {
    const excess = rawElapsed - linearWindow;
    speedFactor = Math.exp(-excess / tailWindow);
    effectiveElapsed = linearWindow + tailWindow * (1 - speedFactor);
  }

  const baseSpeedUnitsPerSec = (inst.data.groundSpeedKt * 0.514444) / METERS_PER_UNIT;
  const baseVx = Math.sin(inst.targetTrackRad) * baseSpeedUnitsPerSec;
  const baseVz = -Math.cos(inst.targetTrackRad) * baseSpeedUnitsPerSec;
  const baseVy = inst.data.onGround ? 0 : (inst.data.verticalRateFpm * 0.00508) / METERS_PER_UNIT;

  // Taper velocity cleanly with d(effectiveElapsed)/dt so dead-reckoning never fights current position
  const targetVx = baseVx * speedFactor;
  const targetVz = baseVz * speedFactor;
  const targetVy = baseVy * speedFactor;

  inst.velX = THREE.MathUtils.damp(inst.velX, targetVx, 2.0, dt);
  inst.velZ = THREE.MathUtils.damp(inst.velZ, targetVz, 2.0, dt);
  inst.velY = THREE.MathUtils.damp(inst.velY, targetVy, 2.0, dt);

  inst.currentX += inst.velX * dt;
  inst.currentZ += inst.velZ * dt;
  inst.currentY = Math.max(0, inst.currentY + inst.velY * dt);

  const predictedX = inst.anchorX + baseVx * effectiveElapsed;
  const predictedZ = inst.anchorZ + baseVz * effectiveElapsed;
  const predictedY = Math.max(0, inst.anchorY + baseVy * effectiveElapsed);

  const errX = predictedX - inst.currentX;
  const errZ = predictedZ - inst.currentZ;
  const errY = predictedY - inst.currentY;
  const errSqXZ = errX * errX + errZ * errZ;

  if (errSqXZ > 3600) {
    inst.currentX = predictedX;
    inst.currentZ = predictedZ;
    inst.currentY = predictedY;
  } else if (inst.data.groundSpeedKt > 2 || errSqXZ > 0.16) {
    const corrXZ = 1 - Math.exp(-0.95 * dt);
    const corrY = 1 - Math.exp(-1.15 * dt);
    inst.currentX += errX * corrXZ;
    inst.currentZ += errZ * corrXZ;
    inst.currentY = Math.max(0, inst.currentY + errY * corrY);
  }

  inst.currentHeadingRad = dampAngle(inst.currentHeadingRad, inst.targetHeadingRad, 2.4, dt);
  inst.currentRollRad = THREE.MathUtils.damp(inst.currentRollRad, inst.targetRollRad, 2.4, dt);
  inst.currentPitchRad = THREE.MathUtils.damp(inst.currentPitchRad, inst.targetPitchRad, 2.4, dt);

  inst.airframe.position.set(inst.currentX, inst.currentY, inst.currentZ);
  inst.airframe.rotation.y = -inst.currentHeadingRad;
  inst.airframe.rotation.x = inst.currentPitchRad;
  inst.airframe.rotation.z = -inst.currentRollRad;
  inst.airframe.scale.setScalar(visibilityScale);
  inst.gearGroup.visible = inst.data.onGround || inst.data.altitudeAglFt < 1400;

  for (const sp of inst.spinners) {
    if (sp.children.length === 2) {
      sp.rotation.y += dt * 22;
    } else {
      sp.rotation.z += dt * 28;
    }
  }

  inst.groundMarker.position.set(inst.currentX, 0.17, inst.currentZ);
  inst.groundMarker.material = isSelected ? shared.selectedRingMat : shared.defaultRingMat;
  inst.groundMarker.scale.setScalar((isSelected ? 1.5 : 1.0) * Math.max(0.75, visibilityScale * 0.55));

  inst.dropLine.visible = !inst.data.onGround && inst.currentY > 0.5;
  if (inst.dropLine.visible) {
    inst.dropLine.position.set(inst.currentX, 0, inst.currentZ);
    const posAttr = inst.dropLine.geometry.attributes.position as THREE.BufferAttribute;
    posAttr.setXYZ(0, 0, 0.17, 0);
    posAttr.setXYZ(1, 0, inst.currentY, 0);
    posAttr.needsUpdate = true;
    const lineMat = inst.dropLine.material as THREE.LineBasicMaterial;
    lineMat.color.setHex(isSelected ? 0x38bdf8 : 0x64748b);
    lineMat.opacity = isSelected ? 0.85 : 0.32;
  }

  const trailEligible = !inst.data.onGround || inst.data.groundSpeedKt > 40;
  if (trailEligible) {
    const lastPt = inst.trailPositions[inst.trailPositions.length - 1];
    _tmpVec.set(inst.currentX, Math.max(0.28, inst.currentY), inst.currentZ);
    if (!lastPt || lastPt.distanceToSquared(_tmpVec) > 2.25) {
      if (inst.trailPositions.length >= MAX_TRAIL_POINTS) {
        const recycled = inst.trailPositions.shift()!;
        recycled.copy(_tmpVec);
        inst.trailPositions.push(recycled);
      } else {
        inst.trailPositions.push(_tmpVec.clone());
      }
      inst.trailDirty = true;
    }
    if (showTrails && (inst.trailDirty || Math.abs(inst.lastTrailWidthScale - visibilityScale) > 0.05)) {
      rebuildTrailRibbon(inst, visibilityScale);
    }
  }
  inst.trailMesh.visible = showTrails && trailEligible && inst.trailPositions.length >= 2;
}
