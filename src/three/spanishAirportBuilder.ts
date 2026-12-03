import * as THREE from 'three';
import type { AirportSpec, SpanishDetailConfig } from '../data/airports.ts';
import type { GraphicsQuality } from '../types/flight.ts';
import type {
  AirportLandmarkLabel,
  AirportSceneHandles,
  SkyDomeUniforms,
} from './airportBuilder.ts';
import { latLonToXZ, METERS_PER_UNIT } from './coordinates.ts';
import {
  createAirfieldInfieldTexture,
  createAirfieldSignsAtlasTexture,
  type AirfieldSignSpec,
  createApronTexture,
  createBambooWaveRoofTexture,
  createCorrugatedAluminumRoofTexture,
  createGateNumberAtlasTexture,
  createHangarDoorTexture,
  createParkingDeckTexture,
  createRoadTexture,
  createRunwayTexture,
  createTaxiwayCoreTexture,
  createTaxiwayTexture,
  createTerminalCurtainWallTexture,
  createTerrainMicroDetailTexture,
  createTerrainNormalTexture,
  createTerrainTexture,
} from './textures.ts';

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface RibbonAccumulator {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  vertexCount: number;
}

function createRibbonAccumulator(): RibbonAccumulator {
  return { positions: [], normals: [], uvs: [], indices: [], vertexCount: 0 };
}

function pushRibbonQuad(
  acc: RibbonAccumulator,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  width: number,
  y: number,
  uvRepeatLen = 20,
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;
  const nx = (-dz / len) * (width * 0.5);
  const nz = (dx / len) * (width * 0.5);
  const vRepeat = Math.max(0.25, len / uvRepeatLen);

  const base = acc.vertexCount;
  acc.positions.push(
    x1 - nx, y, z1 - nz,
    x1 + nx, y, z1 + nz,
    x2 + nx, y, z2 + nz,
    x2 - nx, y, z2 - nz,
  );
  acc.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
  acc.uvs.push(0, 0, 1, 0, 1, vRepeat, 0, vRepeat);
  acc.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  acc.vertexCount += 4;
}

function finalizeRibbonGeometry(acc: RibbonAccumulator): THREE.BufferGeometry | null {
  if (acc.vertexCount === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geo.setIndex(acc.indices);
  geo.computeBoundingSphere();
  return geo;
}

function buildLightPointsMesh(
  positions: THREE.Vector3[],
  material: THREE.MeshStandardMaterial,
  size = 0.24,
): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(size, size * 0.65, size);
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, positions.length));
  const dummy = new THREE.Object3D();
  if (positions.length === 0) {
    dummy.position.set(0, -100, 0);
    dummy.scale.set(0.001, 0.001, 0.001);
    dummy.updateMatrix();
    mesh.setMatrixAt(0, dummy.matrix);
  } else {
    positions.forEach((p, idx) => {
      dummy.position.copy(p);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function createTerminalFacadeSignTexture(
  iata: string,
  title: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 14, 128);
  ctx.fillRect(498, 0, 14, 128);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 54px "Space Grotesk", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(iata.toUpperCase(), 34, 64);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 28px "Inter", system-ui, sans-serif';
  const cleanTitle = title.length > 22 ? `${title.slice(0, 21)}…` : title;
  ctx.fillText(cleanTitle.toUpperCase(), 168, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

interface ResolvedRunway {
  id: string;
  labelA: string;
  labelB: string;
  start: THREE.Vector2;
  end: THREE.Vector2;
  center: THREE.Vector2;
  dirX: number;
  dirZ: number;
  perpX: number;
  perpZ: number;
  lengthUnits: number;
  lengthMeters: number;
  widthUnits: number;
  angle: number;
}

export function buildSpanishAirport(
  spec: AirportSpec,
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): AirportSceneHandles {
  const detail: SpanishDetailConfig = spec.spanishDetail ?? {
    tier: 'medium',
    roofStyle: 'corrugated',
    terminalSide: 1,
    jetwayCount: 6,
    pierCount: 1,
    hangarCount: 2,
    parkingDecks: 1,
    cityBearingDeg: 45,
  };

  const rand = createPrng(hashString(spec.icao));
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const beaconMeshes: THREE.Mesh[] = [];
  const nightEmissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const extraSpinners: THREE.Object3D[] = [];
  const landmarks: AirportLandmarkLabel[] = [];

  // 0. Atmospheric Sky Dome matching BarajasViewport Day / Ocaso / Noche modes
  const skyUniforms: SkyDomeUniforms = {
    uZenithColor: { value: new THREE.Color(0x0b1736) },
    uMidColor: { value: new THREE.Color(0x4b78b8) },
    uHorizonColor: { value: new THREE.Color(0x3a6ea5) },
    uSunColor: { value: new THREE.Color(0xffedd5) },
    uSunDir: { value: new THREE.Vector3(-0.6, 0.5, 0.4).normalize() },
    uSunGlow: { value: 0.45 },
    uStarIntensity: { value: 0.0 },
  };
  const skyGeo = new THREE.SphereGeometry(5200, 48, 28);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uSunGlow;
      uniform float uStarIntensity;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float lowBand = smoothstep(0.0, 0.28, h);
        float highBand = smoothstep(0.18, 0.85, h);
        vec3 col = mix(uHorizonColor, uMidColor, lowBand);
        col = mix(col, uZenithColor, highBand);

        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunCos, 6.0) * 0.46 * uSunGlow + pow(sunCos, 42.0) * 0.52 * uSunGlow;
        float disc = smoothstep(0.9991, 0.99965, sunCos) * uSunGlow;
        col += uSunColor * (halo + disc * 1.4);

        if (uStarIntensity > 0.01 && dir.y > 0.06) {
          vec2 grid = floor(dir.xz / max(dir.y + 0.35, 0.25) * 145.0);
          float rnd = hash21(grid);
          if (rnd > 0.992) {
            float twinkle = (rnd - 0.992) / 0.008;
            col += vec3(0.85, 0.92, 1.0) * twinkle * uStarIntensity * smoothstep(0.06, 0.38, dir.y);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -10;
  skyDome.userData.isGroundLayer = true;
  root.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // Resolve all official runways in local XZ coordinates first
  const resolvedRunways: ResolvedRunway[] = spec.runways.map((rwy) => {
    const s = latLonToXZ(rwy.startLat, rwy.startLon, spec.lat, spec.lon);
    const e = latLonToXZ(rwy.endLat, rwy.endLon, spec.lat, spec.lon);
    const dx = e.x - s.x;
    const dz = e.z - s.z;
    const lengthUnits = Math.hypot(dx, dz) || 1;
    const dirX = dx / lengthUnits;
    const dirZ = dz / lengthUnits;
    return {
      id: rwy.id,
      labelA: rwy.labelA,
      labelB: rwy.labelB,
      start: new THREE.Vector2(s.x, s.z),
      end: new THREE.Vector2(e.x, e.z),
      center: new THREE.Vector2((s.x + e.x) * 0.5, (s.z + e.z) * 0.5),
      dirX,
      dirZ,
      perpX: -dirZ,
      perpZ: dirX,
      lengthUnits,
      lengthMeters: lengthUnits * METERS_PER_UNIT,
      widthUnits: rwy.widthMeters / METERS_PER_UNIT,
      angle: Math.atan2(dx, dz),
    };
  });

  const primary = resolvedRunways[0];
  const primaryAngle = primary ? primary.angle : 0;

  // Helper: check if world point (x, z) lies inside any runway safety corridor
  const isInsideAnyRunwayCorridor = (
    x: number,
    z: number,
    extraHalfW = 12,
    extraEndLen = 18,
    ignoreIdx = -1,
  ): boolean => {
    for (let i = 0; i < resolvedRunways.length; i++) {
      if (i === ignoreIdx) continue;
      const r = resolvedRunways[i];
      const rx = x - r.center.x;
      const rz = z - r.center.y;
      const along = rx * r.dirX + rz * r.dirZ;
      const across = rx * r.perpX + rz * r.perpZ;
      if (
        Math.abs(along) <= r.lengthUnits * 0.5 + extraEndLen &&
        Math.abs(across) <= r.widthUnits * 0.5 + extraHalfW
      ) {
        return true;
      }
    }
    return false;
  };

  // Compute bounding box of runways for airfield infield turf & coastline clearance
  let minX = -120;
  let maxX = 120;
  let minZ = -120;
  let maxZ = 120;
  for (const r of resolvedRunways) {
    minX = Math.min(minX, r.start.x, r.end.x);
    maxX = Math.max(maxX, r.start.x, r.end.x);
    minZ = Math.min(minZ, r.start.y, r.end.y);
    maxZ = Math.max(maxZ, r.start.y, r.end.y);
  }

  // 1. Multi-Scale PBR Terrain + Coastal Sea Plane + Airfield Infield Turf + Range Rings
  const terrainTex = createTerrainTexture(maxAnisotropy, quality, maxTexSize);
  disposables.push(terrainTex);

  let terrainDetailTex: THREE.CanvasTexture | null = null;
  let terrainNormalTex: THREE.CanvasTexture | null = null;
  if (quality !== 'low') {
    terrainDetailTex = createTerrainMicroDetailTexture(maxAnisotropy, quality, maxTexSize);
    terrainNormalTex = createTerrainNormalTexture(maxAnisotropy, quality, maxTexSize);
    disposables.push(terrainDetailTex, terrainNormalTex);
  }

  const terrainSegs = quality === 'high' ? 128 : quality === 'low' ? 64 : 96;
  const terrainGeo = new THREE.CircleGeometry(5600, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  if (terrainNormalTex) terrainGeo.computeTangents();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    ...(terrainNormalTex
      ? {
          normalMap: terrainNormalTex,
          normalScale: new THREE.Vector2(
            quality === 'high' ? 1.15 : 0.72,
            quality === 'high' ? 1.15 : 0.72,
          ),
        }
      : {}),
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });

  if (terrainDetailTex) {
    const detailScale = quality === 'high' ? 16.0 : 9.0;
    const detailBlend = quality === 'high' ? 0.72 : 0.52;
    terrainMat.customProgramCacheKey = () => `spanish-terrain-${quality}`;
    terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDetailMap = { value: terrainDetailTex };
      shader.uniforms.uDetailScale = { value: detailScale };
      shader.uniforms.uDetailBlend = { value: detailBlend };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          `#include <map_pars_fragment>
          uniform sampler2D uDetailMap;
          uniform float uDetailScale;
          uniform float uDetailBlend;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          #ifdef USE_MAP
            vec3 detailSample = texture2D(uDetailMap, vMapUv * uDetailScale).rgb;
            diffuseColor.rgb *= mix(vec3(1.0), detailSample * 1.84, uDetailBlend);
          #endif`,
        );
    };
  }

  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  terrain.renderOrder = 0;
  terrain.userData.isGroundLayer = true;
  root.add(terrain);
  disposables.push(terrainGeo, terrainMat);

  // Coastal Mediterranean / Atlantic sea plane for coastal & island airports
  let seaDirX = 0;
  let seaDirZ = 0;
  let seaStartDist = Infinity;
  if (typeof detail.coastalBearingDeg === 'number') {
    const rad = (detail.coastalBearingDeg * Math.PI) / 180;
    seaDirX = Math.sin(rad);
    seaDirZ = -Math.cos(rad);
    // Find furthest runway or terminal projection along sea direction so water never floods asphalt
    let maxProj = 90;
    for (const r of resolvedRunways) {
      maxProj = Math.max(
        maxProj,
        r.start.x * seaDirX + r.start.y * seaDirZ,
        r.end.x * seaDirX + r.end.y * seaDirZ,
      );
    }
    const termCheck = latLonToXZ(
      spec.terminalCenterLatLon[0],
      spec.terminalCenterLatLon[1],
      spec.lat,
      spec.lon,
    );
    maxProj = Math.max(maxProj, termCheck.x * seaDirX + termCheck.z * seaDirZ + 55);
    seaStartDist = maxProj + 62;

    const seaDepth = 4800;
    const seaWidth = 9600;
    const seaGeo = new THREE.PlaneGeometry(seaWidth, seaDepth);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x0b4c6f,
      roughness: 0.18,
      metalness: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const seaMesh = new THREE.Mesh(seaGeo, seaMat);
    const seaCenterDist = seaStartDist + seaDepth * 0.5;
    seaMesh.position.set(seaDirX * seaCenterDist, 0.01, seaDirZ * seaCenterDist);
    seaMesh.rotation.y = Math.atan2(seaDirX, seaDirZ);
    seaMesh.receiveShadow = true;
    seaMesh.renderOrder = 1;
    seaMesh.userData.isGroundLayer = true;
    root.add(seaMesh);

    const beachGeo = new THREE.PlaneGeometry(seaWidth, 26);
    beachGeo.rotateX(-Math.PI / 2);
    const beachMat = new THREE.MeshStandardMaterial({
      color: 0xc9b48a,
      roughness: 0.9,
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const beachMesh = new THREE.Mesh(beachGeo, beachMat);
    beachMesh.position.set(seaDirX * (seaStartDist - 8), 0.012, seaDirZ * (seaStartDist - 8));
    beachMesh.rotation.y = Math.atan2(seaDirX, seaDirZ);
    beachMesh.renderOrder = 1;
    beachMesh.userData.isGroundLayer = true;
    root.add(beachMesh);
    disposables.push(seaGeo, seaMat, beachGeo, beachMat);
  }

  // Airfield infield turf polygon spanning runway + terminal complex
  const infieldTex = createAirfieldInfieldTexture(maxAnisotropy, quality, maxTexSize);
  infieldTex.repeat.set(8, 8);
  const infieldW = Math.max(240, maxX - minX + 190);
  const infieldD = Math.max(240, maxZ - minZ + 190);
  const infieldGeo = new THREE.PlaneGeometry(infieldW, infieldD);
  infieldGeo.rotateX(-Math.PI / 2);
  const infieldMat = new THREE.MeshStandardMaterial({
    map: infieldTex,
    roughness: 0.92,
    metalness: 0.02,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const infieldMesh = new THREE.Mesh(infieldGeo, infieldMat);
  infieldMesh.position.set((minX + maxX) * 0.5, 0.018, (minZ + maxZ) * 0.5);
  infieldMesh.receiveShadow = true;
  infieldMesh.renderOrder = 2;
  infieldMesh.userData.isGroundLayer = true;
  root.add(infieldMesh);
  disposables.push(infieldTex, infieldGeo, infieldMat);

  // Subtle Radar Range Rings (5, 10, 15, 25 NM)
  const nmInUnits = 1852 / METERS_PER_UNIT;
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(ringMat);
  for (const nm of [5, 10, 15, 25]) {
    const r = nm * nmInUnits;
    const ringGeo = new THREE.RingGeometry(r - 0.65, r + 0.65, 128);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.14;
    ring.renderOrder = 11;
    ring.userData.isGroundLayer = true;
    root.add(ring);
    disposables.push(ringGeo);
  }

  // 2. Shared Barajas-Grade Architectural & Airfield PBR Materials
  const apronTex = createApronTexture(maxAnisotropy, quality, maxTexSize);
  apronTex.repeat.set(6, 4);
  const curtainTex = createTerminalCurtainWallTexture(maxAnisotropy, quality, maxTexSize);
  curtainTex.repeat.set(4, 1);
  const waveRoofTex = createBambooWaveRoofTexture(maxAnisotropy, quality, maxTexSize);
  waveRoofTex.repeat.set(5, 2);
  const corrugatedRoofTex = createCorrugatedAluminumRoofTexture(maxAnisotropy, quality, maxTexSize);
  corrugatedRoofTex.repeat.set(6, 3);
  const parkingTex = createParkingDeckTexture(maxAnisotropy, quality, maxTexSize);
  parkingTex.repeat.set(3, 2);
  const hangarDoorTex = createHangarDoorTexture(maxAnisotropy, quality, maxTexSize);
  const roadTex = createRoadTexture(maxAnisotropy, quality, maxTexSize);
  const taxiShoulderTex = createTaxiwayTexture(maxAnisotropy, quality, maxTexSize);
  const taxiCoreTex = createTaxiwayCoreTexture(maxAnisotropy, quality, maxTexSize);
  disposables.push(
    apronTex,
    curtainTex,
    waveRoofTex,
    corrugatedRoofTex,
    parkingTex,
    hangarDoorTex,
    roadTex,
    taxiShoulderTex,
    taxiCoreTex,
  );

  const apronMat = new THREE.MeshStandardMaterial({
    map: apronTex,
    color: 0xd0d8e2,
    roughness: 0.85,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.74,
    metalness: 0.08,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.8,
    metalness: 0.14,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.36,
    metalness: 0.72,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.65,
  });
  const whiteMetalMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.44,
    metalness: 0.35,
  });
  const redSafetyMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.5,
    metalness: 0.15,
  });
  const yellowPaintMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.65,
    metalness: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const blackBorderMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
    metalness: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const terminalGlassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.66,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const warmInteriorMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.48,
  });
  const curtainMat = new THREE.MeshStandardMaterial({
    map: curtainTex,
    emissive: 0xfde68a,
    emissiveMap: curtainTex,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.35,
  });
  const floodLampMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });
  const waveRoofMat = new THREE.MeshStandardMaterial({
    map: waveRoofTex,
    color: 0xf5e6c8,
    roughness: 0.42,
    metalness: 0.26,
  });
  const corrugatedRoofMat = new THREE.MeshStandardMaterial({
    map: corrugatedRoofTex,
    color: 0xdbe4ee,
    roughness: 0.36,
    metalness: 0.58,
  });
  const parkingMat = new THREE.MeshStandardMaterial({
    map: parkingTex,
    color: 0xcbd5e1,
    roughness: 0.78,
    metalness: 0.1,
  });
  const hangarDoorMat = new THREE.MeshStandardMaterial({
    map: hangarDoorTex,
    color: 0xe2e8f0,
    roughness: 0.55,
    metalness: 0.42,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    color: 0xb8c0cc,
    roughness: 0.88,
    metalness: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const taxiShoulderMat = new THREE.MeshStandardMaterial({
    map: taxiShoulderTex,
    roughness: 0.86,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const taxiCoreMat = new THREE.MeshStandardMaterial({
    map: taxiCoreTex,
    roughness: 0.8,
    metalness: 0.06,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const jetwayMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.48,
    metalness: 0.32,
  });

  nightEmissiveMaterials.push(warmInteriorMat, curtainMat, floodLampMat);
  disposables.push(
    apronMat,
    concreteMat,
    darkConcreteMat,
    steelMat,
    darkSteelMat,
    whiteMetalMat,
    redSafetyMat,
    yellowPaintMat,
    blackBorderMat,
    terminalGlassMaterial,
    warmInteriorMat,
    curtainMat,
    floodLampMat,
    waveRoofMat,
    corrugatedRoofMat,
    parkingMat,
    hangarDoorMat,
    roadMat,
    taxiShoulderMat,
    taxiCoreMat,
    jetwayMat,
  );

  // Light accumulators
  const whiteLightPositions: THREE.Vector3[] = [];
  const greenLightPositions: THREE.Vector3[] = [];
  const redLightPositions: THREE.Vector3[] = [];
  const blueLightPositions: THREE.Vector3[] = [];
  const amberLightPositions: THREE.Vector3[] = [];

  // Two-pass taxiway ribbon accumulators
  const twyShoulderAcc = createRibbonAccumulator();
  const twyCoreAcc = createRibbonAccumulator();
  const twyBorderAcc = createRibbonAccumulator();
  const twyYellowAcc = createRibbonAccumulator();
  const holdShortAcc = createRibbonAccumulator();
  const roadAcc = createRibbonAccumulator();

  const addTaxiwaySegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width = 3.0,
    addLights = true,
  ) => {
    pushRibbonQuad(twyShoulderAcc, x1, z1, x2, z2, width * 1.24, 0.072, 18);
    pushRibbonQuad(twyCoreAcc, x1, z1, x2, z2, width, 0.076, 18);
    pushRibbonQuad(twyBorderAcc, x1, z1, x2, z2, 0.28, 0.084, 18);
    pushRibbonQuad(twyYellowAcc, x1, z1, x2, z2, 0.14, 0.09, 18);

    if (!addLights) return;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 3) return;
    const nx = (-dz / len) * (width * 0.52);
    const nz = (dx / len) * (width * 0.52);
    const steps = Math.max(2, Math.floor(len / (quality === 'low' ? 12 : 7.5)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const cx = x1 + dx * t;
      const cz = z1 + dz * t;
      greenLightPositions.push(new THREE.Vector3(cx, 0.13, cz));
      if (i % 2 === 0) {
        blueLightPositions.push(new THREE.Vector3(cx + nx, 0.17, cz + nz));
        blueLightPositions.push(new THREE.Vector3(cx - nx, 0.17, cz - nz));
      }
    }
  };

  const addHoldShortAt = (
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    width = 3.0,
  ) => {
    const px = -dirZ;
    const pz = dirX;
    // Double yellow hold-short bar
    pushRibbonQuad(
      holdShortAcc,
      x - px * width * 0.48 - dirX * 0.25,
      z - pz * width * 0.48 - dirZ * 0.25,
      x + px * width * 0.48 - dirX * 0.25,
      z + pz * width * 0.48 - dirZ * 0.25,
      0.26,
      0.094,
      6,
    );
    pushRibbonQuad(
      holdShortAcc,
      x - px * width * 0.48 + dirX * 0.22,
      z - pz * width * 0.48 + dirZ * 0.22,
      x + px * width * 0.48 + dirX * 0.22,
      z + pz * width * 0.48 + dirZ * 0.22,
      0.22,
      0.094,
      6,
    );
    // Red inset stopbar lights across hold-short
    for (let k = -2; k <= 2; k++) {
      const off = k * (width * 0.18);
      redLightPositions.push(new THREE.Vector3(x + px * off, 0.14, z + pz * off));
    }
    // Amber wig-wag runway guard lights on both sides
    amberLightPositions.push(new THREE.Vector3(x + px * (width * 0.65), 0.26, z + pz * (width * 0.65)));
    amberLightPositions.push(new THREE.Vector3(x - px * (width * 0.65), 0.26, z - pz * (width * 0.65)));
  };

  // Compute safe Terminal Anchor (oriented parallel to primary runway on terminalSide)
  const rawTerm = latLonToXZ(
    spec.terminalCenterLatLon[0],
    spec.terminalCenterLatLon[1],
    spec.lat,
    spec.lon,
  );
  const termCenter = new THREE.Vector2(rawTerm.x, rawTerm.z);
  const termSide = detail.terminalSide;
  if (primary) {
    // Ensure terminal anchor sits safely outside ALL runways (at least 30 units from primary centerline)
    const relX = termCenter.x - primary.center.x;
    const relZ = termCenter.y - primary.center.y;
    const acrossPrimary = relX * primary.perpX + relZ * primary.perpZ;
    const minAcross = detail.tier === 'hub' ? 42 : detail.tier === 'major' ? 36 : 30;
    if (Math.abs(acrossPrimary) < minAcross) {
      const delta = (minAcross - Math.abs(acrossPrimary)) * termSide;
      termCenter.x += primary.perpX * delta;
      termCenter.y += primary.perpZ * delta;
    }
    // Nudge further if a secondary runway crosses near the terminal
    for (let attempt = 0; attempt < 5; attempt++) {
      if (!isInsideAnyRunwayCorridor(termCenter.x, termCenter.y, 26, 20)) break;
      termCenter.x += primary.perpX * 14 * termSide;
      termCenter.y += primary.perpZ * 14 * termSide;
    }
  }

  // 3. Official Runways + Parallel Taxiways + Rapid Exits + ALS + PAPI + ILS + Windsocks
  const papiMatWhite = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2.5,
  });
  const papiMatRed = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.8,
  });
  const papiBoxGeo = new THREE.BoxGeometry(0.45, 0.26, 0.45);
  const alsPostGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6);
  const alsBarGeo = new THREE.BoxGeometry(4.4, 0.14, 0.16);
  const ilsShelterGeo = new THREE.BoxGeometry(1.8, 1.2, 1.5);
  const ilsAntennaGeo = new THREE.BoxGeometry(8.2, 0.75, 0.22);
  const gsTowerGeo = new THREE.CylinderGeometry(0.18, 0.42, 4.6, 6);
  const sockPoleGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6);
  const sockConeGeo = new THREE.ConeGeometry(0.32, 1.5, 8, 1, true);
  sockConeGeo.rotateZ(-Math.PI / 2);
  const orangeSockMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  disposables.push(
    papiMatWhite,
    papiMatRed,
    papiBoxGeo,
    alsPostGeo,
    alsBarGeo,
    ilsShelterGeo,
    ilsAntennaGeo,
    gsTowerGeo,
    sockPoleGeo,
    sockConeGeo,
    orangeSockMat,
  );

  // Airfield signs atlas for taxiway intersections
  const signSpecs: AirfieldSignSpec[] = resolvedRunways.slice(0, 3).map((r, idx) => ({
    id: `rwy-${idx}`,
    text: `${r.labelA}-${r.labelB}`,
    kind: 'mandatory',
  }));
  signSpecs.push(
    { id: 'twy-a', text: 'A', kind: 'location' },
    { id: 'twy-b', text: 'B', kind: 'location' },
    { id: 'apron', text: 'PLATAFORMA', kind: 'direction' },
  );
  const signsAtlas = createAirfieldSignsAtlasTexture(signSpecs, maxAnisotropy, quality, maxTexSize);
  const signMat = new THREE.MeshStandardMaterial({
    map: signsAtlas.texture,
    emissive: 0xffffff,
    emissiveMap: signsAtlas.texture,
    emissiveIntensity: 0.7,
    roughness: 0.4,
  });
  nightEmissiveMaterials.push(signMat);
  disposables.push(signsAtlas.texture, signMat);

  const addAirfieldSign = (x: number, z: number, rotY: number, signId: string) => {
    const uvRect = signsAtlas.getUVRect(signId);
    if (!uvRect) return;
    const geo = new THREE.BoxGeometry(1.5, 0.55, 0.16);
    const uvAttr = geo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      uvAttr.setXY(i, uvRect.u0 + u * (uvRect.u1 - uvRect.u0), uvRect.v0 + v * (uvRect.v1 - uvRect.v0));
    }
    const mesh = new THREE.Mesh(geo, signMat);
    mesh.position.set(x, 0.42, z);
    mesh.rotation.y = rotY;
    root.add(mesh);
    disposables.push(geo);
  };

  resolvedRunways.forEach((rwy, rwyIdx) => {
    const rwyTex = createRunwayTexture(
      rwy.labelA,
      rwy.labelB,
      rwy.lengthUnits,
      0,
      0,
      maxAnisotropy,
      quality,
      maxTexSize,
    );
    disposables.push(rwyTex);

    const rwyGeo = new THREE.PlaneGeometry(rwy.widthUnits, rwy.lengthUnits);
    rwyGeo.rotateX(-Math.PI / 2);
    const rwyMat = new THREE.MeshStandardMaterial({
      map: rwyTex,
      roughness: 0.78,
      metalness: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    const rwyMesh = new THREE.Mesh(rwyGeo, rwyMat);
    rwyMesh.position.set(rwy.center.x, 0.12, rwy.center.y);
    rwyMesh.rotation.y = rwy.angle;
    rwyMesh.receiveShadow = true;
    rwyMesh.renderOrder = 10;
    rwyMesh.userData.isGroundLayer = true;
    root.add(rwyMesh);
    disposables.push(rwyGeo, rwyMat);

    landmarks.push({
      id: `rwy-${rwy.id}`,
      label: `Pista ${rwy.labelA}/${rwy.labelB}`,
      sublabel: `${Math.round(rwy.lengthMeters)} m`,
      x: rwy.center.x,
      y: 2.5,
      z: rwy.center.y,
      category: 'runway',
    });

    // Choose safe side for this runway's parallel taxiway (prefer toward terminalCenter)
    const toTermDot =
      (termCenter.x - rwy.center.x) * rwy.perpX + (termCenter.y - rwy.center.y) * rwy.perpZ;
    const preferredSide = toTermDot >= 0 ? 1 : -1;
    const twyDist = rwy.widthUnits * 0.5 + (detail.tier === 'regional' ? 9.5 : 12.5);
    const testMidX = rwy.center.x + rwy.perpX * twyDist * preferredSide;
    const testMidZ = rwy.center.y + rwy.perpZ * twyDist * preferredSide;
    const twySide = isInsideAnyRunwayCorridor(testMidX, testMidZ, 5, 6, rwyIdx)
      ? -preferredSide
      : preferredSide;

    const twyStartX = rwy.start.x + rwy.perpX * twyDist * twySide;
    const twyStartZ = rwy.start.y + rwy.perpZ * twyDist * twySide;
    const twyEndX = rwy.end.x + rwy.perpX * twyDist * twySide;
    const twyEndZ = rwy.end.y + rwy.perpZ * twyDist * twySide;

    // Parallel taxiway spine
    addTaxiwaySegment(twyStartX, twyStartZ, twyEndX, twyEndZ, detail.tier === 'regional' ? 2.2 : 2.8, true);

    // Threshold connectors at both ends
    const endInset = Math.min(4.5, rwy.lengthUnits * 0.04);
    for (const endFraction of [endInset / rwy.lengthUnits, 1 - endInset / rwy.lengthUnits]) {
      const rx = rwy.start.x + (rwy.end.x - rwy.start.x) * endFraction;
      const rz = rwy.start.y + (rwy.end.y - rwy.start.y) * endFraction;
      const tx = rx + rwy.perpX * twyDist * twySide;
      const tz = rz + rwy.perpZ * twyDist * twySide;
      if (!isInsideAnyRunwayCorridor((rx + tx) * 0.5, (rz + tz) * 0.5, 2, 2, rwyIdx)) {
        addTaxiwaySegment(rx, rz, tx, tz, 2.4, true);
        const holdX = rx + rwy.perpX * (rwy.widthUnits * 0.5 + 4.4) * twySide;
        const holdZ = rz + rwy.perpZ * (rwy.widthUnits * 0.5 + 4.4) * twySide;
        addHoldShortAt(holdX, holdZ, rwy.perpX * twySide, rwy.perpZ * twySide, 2.5);
        addAirfieldSign(
          holdX + rwy.dirX * 2.2,
          holdZ + rwy.dirZ * 2.2,
          rwy.angle + (twySide > 0 ? Math.PI / 2 : -Math.PI / 2),
          `rwy-${Math.min(rwyIdx, 2)}`,
        );
      }
    }

    // Angled 30-degree rapid exit turnoffs (RET)
    const exitFractions =
      detail.tier === 'hub' || detail.tier === 'major'
        ? [0.24, 0.42, 0.58, 0.76]
        : detail.tier === 'medium'
          ? [0.3, 0.7]
          : [0.5];
    for (const frac of exitFractions) {
      const dirSign = frac < 0.5 ? 1 : -1;
      const rx = rwy.start.x + (rwy.end.x - rwy.start.x) * frac;
      const rz = rwy.start.y + (rwy.end.y - rwy.start.y) * frac;
      const tx = rx + rwy.perpX * twyDist * twySide + rwy.dirX * (twyDist * 0.85) * dirSign;
      const tz = rz + rwy.perpZ * twyDist * twySide + rwy.dirZ * (twyDist * 0.85) * dirSign;
      if (!isInsideAnyRunwayCorridor((rx + tx) * 0.5, (rz + tz) * 0.5, 3, 3, rwyIdx)) {
        addTaxiwaySegment(rx, rz, tx, tz, 2.35, true);
        const holdX = rx + (tx - rx) * 0.46;
        const holdZ = rz + (tz - rz) * 0.46;
        const hLen = Math.hypot(tx - rx, tz - rz) || 1;
        addHoldShortAt(holdX, holdZ, (tx - rx) / hLen, (tz - rz) / hLen, 2.4);
      }
    }

    // Connect primary parallel taxiway directly into apron front
    if (rwyIdx === 0) {
      const alongTerm =
        (termCenter.x - rwy.start.x) * rwy.dirX + (termCenter.y - rwy.start.y) * rwy.dirZ;
      const clampedAlong = Math.max(
        rwy.lengthUnits * 0.16,
        Math.min(rwy.lengthUnits * 0.84, alongTerm),
      );
      const apronOffsets = detail.tier === 'regional' ? [-12, 12] : [-28, 0, 28];
      for (const off of apronOffsets) {
        const a = Math.max(
          rwy.lengthUnits * 0.1,
          Math.min(rwy.lengthUnits * 0.9, clampedAlong + off),
        );
        const px = rwy.start.x + rwy.dirX * a + rwy.perpX * twyDist * twySide;
        const pz = rwy.start.y + rwy.dirZ * a + rwy.perpZ * twyDist * twySide;
        const targetDist =
          (termCenter.x - rwy.center.x) * rwy.perpX + (termCenter.y - rwy.center.y) * rwy.perpZ;
        const apronEdgeDist = targetDist - Math.sign(targetDist || 1) * 14;
        const ax = rwy.start.x + rwy.dirX * a + rwy.perpX * apronEdgeDist;
        const az = rwy.start.y + rwy.dirZ * a + rwy.perpZ * apronEdgeDist;
        if (!isInsideAnyRunwayCorridor((px + ax) * 0.5, (pz + az) * 0.5, 3, 3, 0)) {
          addTaxiwaySegment(px, pz, ax, az, 2.6, true);
        }
      }
    }

    // PAPI 4-light arrays at both ends (left of approach path)
    const papiDistFromEnd = Math.min(34, rwy.lengthUnits * 0.22);
    for (let p = 0; p < 4; p++) {
      const papiA = new THREE.Mesh(papiBoxGeo, p < 2 ? papiMatWhite : papiMatRed);
      papiA.position.set(
        rwy.start.x + rwy.dirX * papiDistFromEnd - rwy.perpX * (rwy.widthUnits * 0.72 + p * 0.85),
        0.19,
        rwy.start.y + rwy.dirZ * papiDistFromEnd - rwy.perpZ * (rwy.widthUnits * 0.72 + p * 0.85),
      );
      root.add(papiA);

      const papiB = new THREE.Mesh(papiBoxGeo, p < 2 ? papiMatWhite : papiMatRed);
      papiB.position.set(
        rwy.end.x - rwy.dirX * papiDistFromEnd + rwy.perpX * (rwy.widthUnits * 0.72 + p * 0.85),
        0.19,
        rwy.end.y - rwy.dirZ * papiDistFromEnd + rwy.perpZ * (rwy.widthUnits * 0.72 + p * 0.85),
      );
      root.add(papiB);
    }

    // ALS Approach Lighting System gantries + ILS Localizer & Glide Slope on primary & major runways
    if (rwyIdx < 2) {
      const alsBars = quality === 'low' ? 5 : 8;
      for (const endSign of [-1, 1]) {
        const basePos = endSign === -1 ? rwy.start : rwy.end;
        for (let b = 1; b <= alsBars; b++) {
          const dist = b * 8.5;
          const gx = basePos.x + rwy.dirX * endSign * dist;
          const gz = basePos.y + rwy.dirZ * endSign * dist;
          if (isInsideAnyRunwayCorridor(gx, gz, 4, 4, rwyIdx)) continue;

          // Center white approach lights + crossbar
          whiteLightPositions.push(new THREE.Vector3(gx, 0.95, gz));
          if (b === 3 || b === 6) {
            const bar = new THREE.Mesh(alsBarGeo, steelMat);
            bar.position.set(gx, 0.82, gz);
            bar.rotation.y = rwy.angle;
            root.add(bar);
            for (const side of [-1.8, -0.9, 0.9, 1.8]) {
              whiteLightPositions.push(
                new THREE.Vector3(gx + rwy.perpX * side, 0.98, gz + rwy.perpZ * side),
              );
            }
          }
          if (b === 1 || b === 2) {
            redLightPositions.push(
              new THREE.Vector3(gx + rwy.perpX * 1.4, 0.72, gz + rwy.perpZ * 1.4),
            );
            redLightPositions.push(
              new THREE.Vector3(gx - rwy.perpX * 1.4, 0.72, gz - rwy.perpZ * 1.4),
            );
          }
          if (quality !== 'low') {
            const post = new THREE.Mesh(alsPostGeo, steelMat);
            post.position.set(gx, 0.45, gz);
            root.add(post);
          }
        }

        // ILS Localizer array & shelter
        const locX = basePos.x + rwy.dirX * endSign * 14;
        const locZ = basePos.y + rwy.dirZ * endSign * 14;
        if (!isInsideAnyRunwayCorridor(locX, locZ, 2, 2, rwyIdx)) {
          const locBar = new THREE.Mesh(ilsAntennaGeo, redSafetyMat);
          locBar.position.set(locX, 0.85, locZ);
          locBar.rotation.y = rwy.angle;
          root.add(locBar);

          const shelter = new THREE.Mesh(ilsShelterGeo, whiteMetalMat);
          shelter.position.set(locX + rwy.perpX * 6.5, 0.6, locZ + rwy.perpZ * 6.5);
          shelter.rotation.y = rwy.angle;
          root.add(shelter);
        }
      }

      // ILS Glide Slope tower & Windsocks
      const gsX = rwy.start.x + rwy.dirX * (rwy.lengthUnits * 0.16) - rwy.perpX * (rwy.widthUnits * 0.5 + 11) * twySide;
      const gsZ = rwy.start.y + rwy.dirZ * (rwy.lengthUnits * 0.16) - rwy.perpZ * (rwy.widthUnits * 0.5 + 11) * twySide;
      if (!isInsideAnyRunwayCorridor(gsX, gsZ, 3, 3, rwyIdx)) {
        const gsTower = new THREE.Mesh(gsTowerGeo, redSafetyMat);
        gsTower.position.set(gsX, 2.3, gsZ);
        root.add(gsTower);
      }

      for (const endPos of [rwy.start, rwy.end]) {
        const wx = endPos.x - rwy.perpX * (rwy.widthUnits * 0.5 + 6.5) * twySide;
        const wz = endPos.y - rwy.perpZ * (rwy.widthUnits * 0.5 + 6.5) * twySide;
        if (!isInsideAnyRunwayCorridor(wx, wz, 2, 2, rwyIdx)) {
          const pole = new THREE.Mesh(sockPoleGeo, whiteMetalMat);
          pole.position.set(wx, 1.3, wz);
          const cone = new THREE.Mesh(sockConeGeo, orangeSockMat);
          cone.position.set(wx + 0.72, 2.45, wz);
          root.add(pole, cone);
        }
      }
    }

    // Runway Edge, Centerline & Threshold Lighting
    const steps = Math.max(14, Math.floor(rwy.lengthUnits / (quality === 'low' ? 10 : 6.5)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = rwy.start.x + (rwy.end.x - rwy.start.x) * t;
      const cz = rwy.start.y + (rwy.end.y - rwy.start.y) * t;
      const isLast = t < 0.14 || t > 0.86;
      const list = isLast ? amberLightPositions : whiteLightPositions;
      list.push(
        new THREE.Vector3(cx + rwy.perpX * (rwy.widthUnits * 0.48), 0.18, cz + rwy.perpZ * (rwy.widthUnits * 0.48)),
      );
      list.push(
        new THREE.Vector3(cx - rwy.perpX * (rwy.widthUnits * 0.48), 0.18, cz - rwy.perpZ * (rwy.widthUnits * 0.48)),
      );
      if (i % 2 === 0) {
        (t < 0.08 || t > 0.92 ? redLightPositions : whiteLightPositions).push(
          new THREE.Vector3(cx, 0.14, cz),
        );
      }
    }

    for (let k = -4; k <= 4; k++) {
      const off = k * (rwy.widthUnits * 0.1);
      greenLightPositions.push(new THREE.Vector3(rwy.start.x + rwy.perpX * off, 0.2, rwy.start.y + rwy.perpZ * off));
      redLightPositions.push(new THREE.Vector3(rwy.end.x + rwy.perpX * off, 0.2, rwy.end.y + rwy.perpZ * off));
    }
  });

  // 4. Composite Multi-Part Spanish Terminal Complex + Apron + Jetways + Parking + Access Roads
  const tierScale =
    detail.tier === 'hub' ? 1.15 : detail.tier === 'major' ? 0.92 : detail.tier === 'medium' ? 0.68 : 0.48;
  const termLen = Math.round(78 * tierScale);
  const termDepth = Math.round(14 * tierScale);
  const termHeight = detail.tier === 'hub' ? 4.4 : detail.tier === 'major' ? 3.8 : detail.tier === 'medium' ? 3.1 : 2.5;
  const apronLen = Math.round(termLen * 1.55);
  const apronDepth = Math.round(44 * tierScale + 10);

  // Local terminal coordinate system:
  // Local +Z aligns along primary runway direction (primaryAngle),
  // Local +X points toward the airside apron/runway (so -termSide maps cleanly!)
  const terminalGroup = new THREE.Group();
  terminalGroup.position.set(termCenter.x, 0, termCenter.y);
  // Rotate so local +Z is along primary runway, and local -X points toward the runway (airside)
  const airsideSign = termSide >= 0 ? -1 : 1;
  terminalGroup.rotation.y = primaryAngle;

  // Concrete Apron Slab (airside of terminal)
  const apronCenterX = airsideSign * (apronDepth * 0.42);
  const apronGeo = new THREE.PlaneGeometry(apronDepth, apronLen);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.position.set(apronCenterX, 0.06, 0);
  apronMesh.receiveShadow = true;
  apronMesh.renderOrder = 4;
  apronMesh.userData.isGroundLayer = true;
  terminalGroup.add(apronMesh);
  disposables.push(apronGeo);

  // Painted Stand Lead-In Lines & Gate Numbers on Apron
  const standCount = Math.max(4, detail.jetwayCount + (detail.tier === 'regional' ? 3 : 4));
  const gateLabels = Array.from({ length: standCount }, (_, idx) => `${idx + 1}`);
  const gateAtlas = createGateNumberAtlasTexture(gateLabels, maxAnisotropy, quality, maxTexSize);
  const gateNumMat = new THREE.MeshStandardMaterial({
    map: gateAtlas.texture,
    transparent: true,
    roughness: 0.75,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  disposables.push(gateAtlas.texture, gateNumMat);

  const standLineAcc = createRibbonAccumulator();
  const standStartZ = -apronLen * 0.42;
  const standStepZ = (apronLen * 0.84) / Math.max(1, standCount - 1);
  const gateLabelGeoBase = new THREE.PlaneGeometry(2.1, 2.1);
  gateLabelGeoBase.rotateX(-Math.PI / 2);
  disposables.push(gateLabelGeoBase);

  for (let i = 0; i < standCount; i++) {
    const sz = standCount === 1 ? 0 : standStartZ + i * standStepZ;
    const xNear = airsideSign * (termDepth * 0.55 + 4.5);
    const xFar = airsideSign * (apronDepth * 0.82);
    pushRibbonQuad(standLineAcc, xNear, sz, xFar, sz, 0.16, 0.095, 10);
    // Nose-wheel stop bar
    const stopX = airsideSign * (termDepth * 0.55 + 7.2);
    pushRibbonQuad(standLineAcc, stopX, sz - 1.2, stopX, sz + 1.2, 0.24, 0.096, 4);

    // Painted gate number decal
    const uvRect = gateAtlas.getUVRect(gateLabels[i]);
    if (uvRect) {
      const gGeo = gateLabelGeoBase.clone();
      const uvAttr = gGeo.attributes.uv;
      for (let v = 0; v < uvAttr.count; v++) {
        uvAttr.setXY(
          v,
          uvRect.u0 + uvAttr.getX(v) * (uvRect.u1 - uvRect.u0),
          uvRect.v0 + uvAttr.getY(v) * (uvRect.v1 - uvRect.v0),
        );
      }
      const gMesh = new THREE.Mesh(gGeo, gateNumMat);
      gMesh.position.set(airsideSign * (termDepth * 0.55 + 5.2), 0.097, sz + 1.6);
      gMesh.renderOrder = 9;
      gMesh.userData.isGroundLayer = true;
      terminalGroup.add(gMesh);
      disposables.push(gGeo);
    }
  }

  const standLinesGeo = finalizeRibbonGeometry(standLineAcc);
  if (standLinesGeo) {
    const standLinesMesh = new THREE.Mesh(standLinesGeo, yellowPaintMat);
    standLinesMesh.renderOrder = 9;
    standLinesMesh.userData.isGroundLayer = true;
    terminalGroup.add(standLinesMesh);
    disposables.push(standLinesGeo);
  }

  // Main Terminal Processor (Multi-Level Composite Structure)
  const podiumGeo = new THREE.BoxGeometry(termDepth + 2.2, 0.9, termLen + 2.5);
  const podium = new THREE.Mesh(podiumGeo, concreteMat);
  podium.position.set(0, 0.45, 0);
  podium.castShadow = true;
  podium.receiveShadow = true;
  terminalGroup.add(podium);

  const processorGeo = new THREE.BoxGeometry(termDepth, termHeight, termLen);
  const processor = new THREE.Mesh(processorGeo, curtainMat);
  processor.position.set(0, 0.9 + termHeight * 0.5, 0);
  processor.castShadow = true;
  processor.receiveShadow = true;
  terminalGroup.add(processor);

  // Glowing interior core visible through glazed clerestory
  const coreGeo = new THREE.BoxGeometry(termDepth * 0.84, termHeight * 0.72, termLen * 0.94);
  const core = new THREE.Mesh(coreGeo, warmInteriorMat);
  core.position.set(0, 0.9 + termHeight * 0.48, 0);
  terminalGroup.add(core);
  disposables.push(podiumGeo, processorGeo, coreGeo);

  // Distinctive Architectural Roof (Wave / Corrugated Wing / Arched Glass Vault)
  const roofY = 0.9 + termHeight + 0.28;
  if (detail.roofStyle === 'wave') {
    const waveSegs = 28;
    const waveGeo = new THREE.BoxGeometry(termDepth + 5.4, 0.42, termLen + 6.0, 4, 1, waveSegs);
    const pos = waveGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const wave = Math.sin((z / termLen) * Math.PI * 6) * 0.58;
      pos.setY(i, y + wave);
    }
    waveGeo.computeVertexNormals();
    const waveRoof = new THREE.Mesh(waveGeo, waveRoofMat);
    waveRoof.position.set(0, roofY + 0.35, 0);
    waveRoof.castShadow = true;
    terminalGroup.add(waveRoof);
    disposables.push(waveGeo);

    // Signature tilted steel Y-columns along airside & landside eaves
    const colGeo = new THREE.CylinderGeometry(0.16, 0.22, termHeight + 1.1, 6);
    disposables.push(colGeo);
    const colPairs = Math.max(4, Math.floor(termLen / 11));
    for (let c = 0; c <= colPairs; c++) {
      const cz = -termLen * 0.46 + (c / colPairs) * termLen * 0.92;
      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(colGeo, steelMat);
        col.position.set(side * (termDepth * 0.5 + 1.4), (termHeight + 1.1) * 0.5, cz);
        col.rotation.z = -side * 0.14;
        terminalGroup.add(col);
      }
    }
  } else if (detail.roofStyle === 'glass-vault') {
    const roofDeckGeo = new THREE.BoxGeometry(termDepth + 3.6, 0.36, termLen + 3.8);
    const roofDeck = new THREE.Mesh(roofDeckGeo, corrugatedRoofMat);
    roofDeck.position.set(0, roofY, 0);
    roofDeck.castShadow = true;
    terminalGroup.add(roofDeck);

    const vaultGeo = new THREE.CylinderGeometry(
      termDepth * 0.34,
      termDepth * 0.34,
      termLen * 0.88,
      16,
      1,
      false,
      0,
      Math.PI,
    );
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.rotateY(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, terminalGlassMaterial);
    vault.position.set(0, roofY + 0.12, 0);
    terminalGroup.add(vault);

    const ribGeo = new THREE.TorusGeometry(termDepth * 0.35, 0.14, 6, 16, Math.PI);
    const ribs = Math.max(5, Math.floor(termLen / 10));
    for (let r = 0; r <= ribs; r++) {
      const rz = -termLen * 0.42 + (r / ribs) * termLen * 0.84;
      const rib = new THREE.Mesh(ribGeo, steelMat);
      rib.position.set(0, roofY + 0.12, rz);
      terminalGroup.add(rib);
    }
    disposables.push(roofDeckGeo, vaultGeo, ribGeo);
  } else {
    // Sculpted silver corrugated-aluminum cantilevered wing roof (BCN T1 / AGP T3 / LPA style)
    const wingGeo = new THREE.BoxGeometry(termDepth + 5.2, 0.5, termLen + 5.0);
    const wing = new THREE.Mesh(wingGeo, corrugatedRoofMat);
    wing.position.set(airsideSign * 0.8, roofY + 0.15, 0);
    wing.castShadow = true;
    terminalGroup.add(wing);

    const skyStripGeo = new THREE.BoxGeometry(termDepth * 0.28, 0.42, termLen * 0.82);
    const skyStrip = new THREE.Mesh(skyStripGeo, terminalGlassMaterial);
    skyStrip.position.set(0, roofY + 0.46, 0);
    terminalGroup.add(skyStrip);
    disposables.push(wingGeo, skyStripGeo);
  }

  // Rooftop HVAC Chiller Units & Technical Penthouses
  const hvacGeo = new THREE.BoxGeometry(2.2, 0.75, 3.6);
  disposables.push(hvacGeo);
  const hvacCount = Math.max(2, Math.floor(termLen / 18));
  for (let h = 0; h < hvacCount; h++) {
    const hz = -termLen * 0.36 + (h / Math.max(1, hvacCount - 1)) * termLen * 0.72;
    const hvac = new THREE.Mesh(hvacGeo, darkSteelMat);
    hvac.position.set(-airsideSign * (termDepth * 0.22), roofY + 0.68, hz);
    terminalGroup.add(hvac);
  }

  // Terminal Facade Illuminated Name Sign
  const facadeSignTex = createTerminalFacadeSignTexture(spec.iata, spec.terminalLabel, maxAnisotropy);
  const facadeSignMat = new THREE.MeshStandardMaterial({
    map: facadeSignTex,
    emissive: 0xffffff,
    emissiveMap: facadeSignTex,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  nightEmissiveMaterials.push(facadeSignMat);
  const facadeSignGeo = new THREE.PlaneGeometry(Math.min(18, termLen * 0.42), 2.1);
  const facadeSign = new THREE.Mesh(facadeSignGeo, facadeSignMat);
  facadeSign.position.set(airsideSign * (termDepth * 0.5 + 0.12), roofY - 0.55, 0);
  facadeSign.rotation.y = airsideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
  terminalGroup.add(facadeSign);
  disposables.push(facadeSignTex, facadeSignMat, facadeSignGeo);

  // Landside Departure Viaduct Canopy
  const landsideX = -airsideSign * (termDepth * 0.5 + 3.4);
  const canopyGeo = new THREE.BoxGeometry(5.6, 0.28, termLen * 0.86);
  const canopy = new THREE.Mesh(canopyGeo, corrugatedRoofMat);
  canopy.position.set(landsideX, 2.35, 0);
  canopy.castShadow = true;
  terminalGroup.add(canopy);
  disposables.push(canopyGeo);

  // Concourse Piers extending along airside apron
  const pierLen = Math.round(11 + tierScale * 11);
  const pierGeo = new THREE.BoxGeometry(pierLen, termHeight * 0.68, 4.6);
  const pierRoofGeo = new THREE.BoxGeometry(pierLen + 0.8, 0.28, 5.2);
  disposables.push(pierGeo, pierRoofGeo);

  const pierCount = Math.max(1, detail.pierCount);
  for (let p = 0; p < pierCount; p++) {
    const frac = pierCount === 1 ? 0.5 : p / (pierCount - 1);
    const pz = -termLen * 0.34 + frac * termLen * 0.68;
    const px = airsideSign * (termDepth * 0.5 + pierLen * 0.46);
    const pier = new THREE.Mesh(pierGeo, curtainMat);
    pier.position.set(px, termHeight * 0.34 + 0.4, pz);
    pier.castShadow = true;
    const pRoof = new THREE.Mesh(pierRoofGeo, corrugatedRoofMat);
    pRoof.position.set(px, termHeight * 0.68 + 0.54, pz);
    terminalGroup.add(pier, pRoof);
  }

  // Articulated Passenger Boarding Bridges (Jetways)
  if (detail.jetwayCount > 0) {
    const rotundaGeo = new THREE.CylinderGeometry(0.95, 1.05, 2.5, 10);
    const tunnelGeo = new THREE.BoxGeometry(5.8, 0.95, 1.15);
    const legGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.75, 6);
    const cabGeo = new THREE.BoxGeometry(1.4, 1.05, 1.4);
    disposables.push(rotundaGeo, tunnelGeo, legGeo, cabGeo);

    const jCount = detail.jetwayCount;
    const jStart = -termLen * 0.44;
    const jSpan = termLen * 0.88;
    for (let j = 0; j < jCount; j++) {
      const jz = jCount === 1 ? 0 : jStart + (j / (jCount - 1)) * jSpan;
      const jGroup = new THREE.Group();
      jGroup.position.set(airsideSign * (termDepth * 0.5 + 0.8), 0, jz);

      const rotunda = new THREE.Mesh(rotundaGeo, concreteMat);
      rotunda.position.set(0, 1.25, 0);
      jGroup.add(rotunda);

      const bridgePivot = new THREE.Group();
      bridgePivot.position.set(0, 1.85, 0);
      bridgePivot.rotation.y = (j % 2 === 0 ? 1 : -1) * 0.24;

      const tunnel = new THREE.Mesh(tunnelGeo, jetwayMat);
      tunnel.position.set(airsideSign * 3.1, 0, 0);
      tunnel.castShadow = true;
      bridgePivot.add(tunnel);

      const leg = new THREE.Mesh(legGeo, darkSteelMat);
      leg.position.set(airsideSign * 5.2, -0.95, 0);
      bridgePivot.add(leg);

      const cab = new THREE.Mesh(cabGeo, darkSteelMat);
      cab.position.set(airsideSign * 6.1, 0, 0);
      bridgePivot.add(cab);

      jGroup.add(bridgePivot);
      terminalGroup.add(jGroup);
    }
  }

  // Apron High-Mast Floodlights & Ground Support Equipment (GSE)
  const mastPoleGeo = new THREE.CylinderGeometry(0.14, 0.24, 6.2, 6);
  const mastHeadGeo = new THREE.BoxGeometry(1.6, 0.35, 0.65);
  const gseVehicleGeo = new THREE.BoxGeometry(1.3, 0.65, 2.2);
  disposables.push(mastPoleGeo, mastHeadGeo, gseVehicleGeo);

  const mastCount = Math.max(3, Math.floor(apronLen / 28));
  for (let m = 0; m < mastCount; m++) {
    const mz = -apronLen * 0.44 + (m / Math.max(1, mastCount - 1)) * apronLen * 0.88;
    const mx = airsideSign * (termDepth * 0.5 + 2.4);
    const pole = new THREE.Mesh(mastPoleGeo, steelMat);
    pole.position.set(mx, 3.1, mz);
    const head = new THREE.Mesh(mastHeadGeo, floodLampMat);
    head.position.set(mx + airsideSign * 0.4, 6.25, mz);
    terminalGroup.add(pole, head);

    // Parked GSE pushback/baggage tug near alternating stands
    if (m % 2 === 0) {
      const gse = new THREE.Mesh(gseVehicleGeo, m % 4 === 0 ? whiteMetalMat : yellowPaintMat);
      gse.position.set(airsideSign * (termDepth * 0.5 + 8.5), 0.35, mz + 2.8);
      gse.rotation.y = rand() * Math.PI;
      terminalGroup.add(gse);
    }
  }

  // Landside Multi-Storey Parking Decks
  const parkXBase = -airsideSign * (termDepth * 0.5 + 16);
  const parkCount = Math.max(1, detail.parkingDecks);
  const parkLen = Math.min(28, (termLen * 0.86) / parkCount - 3);
  const parkGeo = new THREE.BoxGeometry(12.5, detail.tier === 'regional' ? 2.1 : 3.4, parkLen);
  const parkCapGeo = new THREE.BoxGeometry(12.9, 0.28, parkLen + 0.4);
  disposables.push(parkGeo, parkCapGeo);

  for (let pk = 0; pk < parkCount; pk++) {
    const pkZ =
      parkCount === 1
        ? 0
        : -termLen * 0.36 + (pk / (parkCount - 1)) * termLen * 0.72;
    const deck = new THREE.Mesh(parkGeo, parkingMat);
    deck.position.set(parkXBase, (detail.tier === 'regional' ? 2.1 : 3.4) * 0.5, pkZ);
    deck.castShadow = true;
    deck.receiveShadow = true;
    const cap = new THREE.Mesh(parkCapGeo, concreteMat);
    cap.position.set(parkXBase, detail.tier === 'regional' ? 2.2 : 3.55, pkZ);
    terminalGroup.add(deck, cap);
  }

  // Landside Access Highway, Departure Forecourt Loop & Entrance Roundabout
  const roadLocalAcc = createRibbonAccumulator();
  const roadForecourtX = -airsideSign * (termDepth * 0.5 + 6.4);
  const highwayX = -airsideSign * (termDepth * 0.5 + 29);
  pushRibbonQuad(roadLocalAcc, roadForecourtX, -termLen * 0.65, roadForecourtX, termLen * 0.65, 4.4, 0.036, 14);
  pushRibbonQuad(roadLocalAcc, highwayX, -termLen * 1.15, highwayX, termLen * 1.15, 6.0, 0.035, 16);
  pushRibbonQuad(roadLocalAcc, roadForecourtX, -termLen * 0.52, highwayX, -termLen * 0.65, 3.8, 0.036, 14);
  pushRibbonQuad(roadLocalAcc, roadForecourtX, termLen * 0.52, highwayX, termLen * 0.65, 3.8, 0.036, 14);
  const localRoadGeo = finalizeRibbonGeometry(roadLocalAcc);
  if (localRoadGeo) {
    const localRoadMesh = new THREE.Mesh(localRoadGeo, roadMat);
    localRoadMesh.renderOrder = 3;
    localRoadMesh.userData.isGroundLayer = true;
    terminalGroup.add(localRoadMesh);
    disposables.push(localRoadGeo);
  }

  // Roundabout circle on access road
  const rbOuterGeo = new THREE.RingGeometry(4.2, 8.2, 28);
  rbOuterGeo.rotateX(-Math.PI / 2);
  const rbMesh = new THREE.Mesh(rbOuterGeo, roadMat);
  rbMesh.position.set(highwayX, 0.038, 0);
  rbMesh.renderOrder = 3;
  rbMesh.userData.isGroundLayer = true;
  const rbIslandGeo = new THREE.CylinderGeometry(4.1, 4.3, 0.35, 24);
  const rbIslandMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.9 });
  const rbIsland = new THREE.Mesh(rbIslandGeo, rbIslandMat);
  rbIsland.position.set(highwayX, 0.18, 0);
  terminalGroup.add(rbMesh, rbIsland);
  disposables.push(rbOuterGeo, rbIslandGeo, rbIslandMat);

  // 5. Airfield Support Facilities (Maintenance Hangars, Air Cargo, SSEI Fire Station, Jet-A1 Fuel Farm)
  const hangarBaseZ = apronLen * 0.52 + 12;
  const hangarX = airsideSign * 6;
  const hangarBodyGeo = new THREE.BoxGeometry(11.5, 4.6, 10.2);
  const hangarRoofGeo = new THREE.CylinderGeometry(5.1, 5.1, 11.7, 12, 1, false, 0, Math.PI);
  hangarRoofGeo.rotateZ(Math.PI / 2);
  const hangarDoorGeo = new THREE.PlaneGeometry(9.6, 4.1);
  disposables.push(hangarBodyGeo, hangarRoofGeo, hangarDoorGeo);

  const hangarCount = Math.max(1, detail.hangarCount);
  for (let h = 0; h < hangarCount; h++) {
    const hz = hangarBaseZ + h * 13.5;
    const body = new THREE.Mesh(hangarBodyGeo, whiteMetalMat);
    body.position.set(hangarX, 2.3, hz);
    body.castShadow = true;
    body.receiveShadow = true;

    const hRoof = new THREE.Mesh(hangarRoofGeo, corrugatedRoofMat);
    hRoof.position.set(hangarX, 4.55, hz);
    hRoof.castShadow = true;

    const door = new THREE.Mesh(hangarDoorGeo, hangarDoorMat);
    door.position.set(hangarX + airsideSign * 5.8, 2.08, hz);
    door.rotation.y = airsideSign > 0 ? Math.PI / 2 : -Math.PI / 2;

    terminalGroup.add(body, hRoof, door);
  }

  // Hangar Apron Pad
  const hangarPadGeo = new THREE.PlaneGeometry(24, hangarCount * 14 + 8);
  hangarPadGeo.rotateX(-Math.PI / 2);
  const hangarPad = new THREE.Mesh(hangarPadGeo, apronMat);
  hangarPad.position.set(hangarX + airsideSign * 8, 0.058, hangarBaseZ + (hangarCount - 1) * 6.75);
  hangarPad.renderOrder = 4;
  hangarPad.userData.isGroundLayer = true;
  terminalGroup.add(hangarPad);
  disposables.push(hangarPadGeo);

  // Air Cargo Terminal (opposite wing of apron)
  const cargoZ = -apronLen * 0.52 - 14;
  const cargoGeo = new THREE.BoxGeometry(12, 3.2, 18);
  const cargoMesh = new THREE.Mesh(cargoGeo, concreteMat);
  cargoMesh.position.set(hangarX, 1.6, cargoZ);
  cargoMesh.castShadow = true;
  const cargoRoofGeo = new THREE.BoxGeometry(12.6, 0.35, 18.6);
  const cargoRoof = new THREE.Mesh(cargoRoofGeo, darkSteelMat);
  cargoRoof.position.set(hangarX, 3.32, cargoZ);
  terminalGroup.add(cargoMesh, cargoRoof);
  disposables.push(cargoGeo, cargoRoofGeo);

  // SSEI Airport Fire Station (Red Bays + Hose Tower)
  const fireZ = cargoZ - 17;
  const fireBodyGeo = new THREE.BoxGeometry(9.5, 2.8, 11.5);
  const fireBody = new THREE.Mesh(fireBodyGeo, whiteMetalMat);
  fireBody.position.set(hangarX, 1.4, fireZ);
  fireBody.castShadow = true;
  const fireStripeGeo = new THREE.BoxGeometry(9.7, 0.55, 11.7);
  const fireStripe = new THREE.Mesh(fireStripeGeo, redSafetyMat);
  fireStripe.position.set(hangarX, 2.55, fireZ);
  const fireDoorGeo = new THREE.BoxGeometry(0.2, 1.9, 1.8);
  for (let b = -1; b <= 1; b++) {
    const bay = new THREE.Mesh(fireDoorGeo, redSafetyMat);
    bay.position.set(hangarX + airsideSign * 4.8, 0.95, fireZ + b * 3.1);
    terminalGroup.add(bay);
  }
  terminalGroup.add(fireBody, fireStripe);
  disposables.push(fireBodyGeo, fireStripeGeo, fireDoorGeo);

  // Jet-A1 Fuel Farm (White Cylindrical Storage Tanks + Containment Bund)
  const fuelX = -airsideSign * (termDepth * 0.5 + 16);
  const fuelZ = cargoZ - 4;
  const bundGeo = new THREE.BoxGeometry(15, 0.55, 14);
  const bund = new THREE.Mesh(bundGeo, darkConcreteMat);
  bund.position.set(fuelX, 0.28, fuelZ);
  terminalGroup.add(bund);
  const tankGeo = new THREE.CylinderGeometry(2.1, 2.1, 3.1, 16);
  const tankCount = detail.tier === 'hub' || detail.tier === 'major' ? 4 : 2;
  for (let t = 0; t < tankCount; t++) {
    const tx = fuelX + (t % 2 === 0 ? -3.2 : 3.2);
    const tz = fuelZ + (t < 2 ? -3.0 : 3.0);
    const tank = new THREE.Mesh(tankGeo, whiteMetalMat);
    tank.position.set(tx, 1.95, tz);
    tank.castShadow = true;
    terminalGroup.add(tank);
  }
  disposables.push(bundGeo, tankGeo);

  root.add(terminalGroup);

  landmarks.push({
    id: 'terminal-main',
    label: spec.terminalLabel,
    sublabel: `${spec.iata} · ${detail.jetwayCount > 0 ? `${detail.jetwayCount} pasarelas` : 'Plataforma'}`,
    x: termCenter.x,
    y: termHeight + 3.2,
    z: termCenter.y,
    category: 'terminal',
  });

  // Finalize merged taxiway & hold-short ribbons
  const addMergedRibbon = (
    acc: RibbonAccumulator,
    mat: THREE.Material,
    renderOrder: number,
  ) => {
    const geo = finalizeRibbonGeometry(acc);
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = renderOrder;
    mesh.userData.isGroundLayer = true;
    root.add(mesh);
    disposables.push(geo);
  };
  addMergedRibbon(twyShoulderAcc, taxiShoulderMat, 5);
  addMergedRibbon(twyCoreAcc, taxiCoreMat, 6);
  addMergedRibbon(twyBorderAcc, blackBorderMat, 7);
  addMergedRibbon(twyYellowAcc, yellowPaintMat, 8);
  addMergedRibbon(holdShortAcc, yellowPaintMat, 9);
  addMergedRibbon(roadAcc, roadMat, 3);

  // 6. Composite Architectural ATC Control Tower + Rotating SMR Radar + VOR/Approach Radar Tower
  const rawTower = latLonToXZ(spec.towerLatLon[0], spec.towerLatLon[1], spec.lat, spec.lon);
  let towerX = rawTower.x;
  let towerZ = rawTower.z;
  if (isInsideAnyRunwayCorridor(towerX, towerZ, 12, 12) && primary) {
    towerX = termCenter.x - primary.perpX * 16 * termSide + primary.dirX * (termLen * 0.42);
    towerZ = termCenter.y - primary.perpZ * 16 * termSide + primary.dirZ * (termLen * 0.42);
  }

  const towerScale =
    detail.tier === 'hub' ? 1.25 : detail.tier === 'major' ? 1.08 : detail.tier === 'medium' ? 0.92 : 0.78;
  const shaftH = 9.5 * towerScale;

  const towerGroup = new THREE.Group();
  towerGroup.position.set(towerX, 0, towerZ);

  const towerBaseGeo = new THREE.CylinderGeometry(3.2, 3.8, 1.4, 8);
  const towerBase = new THREE.Mesh(towerBaseGeo, darkConcreteMat);
  towerBase.position.y = 0.7;
  towerBase.castShadow = true;
  towerGroup.add(towerBase);

  const shaftGeo = new THREE.CylinderGeometry(1.18 * towerScale, 1.95 * towerScale, shaftH, 12);
  const shaft = new THREE.Mesh(shaftGeo, concreteMat);
  shaft.position.y = 1.4 + shaftH * 0.5;
  shaft.castShadow = true;
  towerGroup.add(shaft);

  // Architectural vertical ribs around ATC shaft
  const ribColGeo = new THREE.BoxGeometry(0.28, shaftH * 0.92, 0.35);
  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(ribColGeo, steelMat);
    rib.position.set(
      Math.cos(a) * (1.55 * towerScale),
      1.4 + shaftH * 0.48,
      Math.sin(a) * (1.55 * towerScale),
    );
    rib.rotation.y = -a;
    towerGroup.add(rib);
  }

  const galleryY = 1.4 + shaftH + 0.25;
  const galleryGeo = new THREE.CylinderGeometry(2.65 * towerScale, 2.2 * towerScale, 0.55, 12);
  const gallery = new THREE.Mesh(galleryGeo, darkConcreteMat);
  gallery.position.y = galleryY;
  towerGroup.add(gallery);

  const cabY = galleryY + 1.05;
  const cabGeo = new THREE.CylinderGeometry(2.85 * towerScale, 2.05 * towerScale, 1.65, 12);
  const cab = new THREE.Mesh(cabGeo, terminalGlassMaterial);
  cab.position.y = cabY;
  towerGroup.add(cab);

  const cabCoreGeo = new THREE.CylinderGeometry(2.3 * towerScale, 1.72 * towerScale, 1.3, 12);
  const cabCore = new THREE.Mesh(cabCoreGeo, warmInteriorMat);
  cabCore.position.y = cabY - 0.05;
  towerGroup.add(cabCore);

  const capGeo = new THREE.CylinderGeometry(3.15 * towerScale, 2.95 * towerScale, 0.42, 12);
  const cap = new THREE.Mesh(capGeo, whiteMetalMat);
  cap.position.y = cabY + 1.02;
  cap.castShadow = true;
  towerGroup.add(cap);

  // Animated rotating SMR Surface Movement Radar on top of ATC Tower
  const radarSpinner = new THREE.Group();
  radarSpinner.position.y = cabY + 1.85;
  const mastGeo = new THREE.CylinderGeometry(0.15, 0.2, 1.15, 8);
  const mast = new THREE.Mesh(mastGeo, steelMat);
  const dishGeo = new THREE.BoxGeometry(2.7 * towerScale, 0.58, 0.36);
  const dish = new THREE.Mesh(dishGeo, whiteMetalMat);
  dish.position.y = 0.6;
  radarSpinner.add(mast, dish);
  towerGroup.add(radarSpinner);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.5,
  });
  const beaconGeo = new THREE.SphereGeometry(0.26, 10, 10);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, cabY + 2.75, 0);
  towerGroup.add(beacon);
  beaconMeshes.push(beacon);

  root.add(towerGroup);
  disposables.push(
    towerBaseGeo,
    shaftGeo,
    ribColGeo,
    galleryGeo,
    cabGeo,
    cabCoreGeo,
    capGeo,
    mastGeo,
    dishGeo,
    beaconMat,
    beaconGeo,
  );

  landmarks.push({
    id: 'tower-atc',
    label: 'Torre de Control ATC',
    x: towerX,
    y: cabY + 3.8,
    z: towerZ,
    category: 'facility',
  });

  // Secondary Approach / VOR Surveillance Radar Tower with Spinning Dish
  const cityBearing = detail.cityBearingDeg ?? 45;
  const approachRadarAngle = ((cityBearing + 125) * Math.PI) / 180;
  let vorX = Math.sin(approachRadarAngle) * 125;
  let vorZ = -Math.cos(approachRadarAngle) * 125;
  if (isInsideAnyRunwayCorridor(vorX, vorZ, 18, 18)) {
    vorX = towerX + 34;
    vorZ = towerZ - 26;
  }
  const vorGroup = new THREE.Group();
  vorGroup.position.set(vorX, 0, vorZ);
  const vorLegsGeo = new THREE.CylinderGeometry(1.1, 2.2, 7.2, 6);
  const vorLegs = new THREE.Mesh(vorLegsGeo, redSafetyMat);
  vorLegs.position.y = 3.6;
  const vorDeckGeo = new THREE.CylinderGeometry(1.9, 1.9, 0.4, 12);
  const vorDeck = new THREE.Mesh(vorDeckGeo, whiteMetalMat);
  vorDeck.position.y = 7.3;
  const vorSpinner = new THREE.Group();
  vorSpinner.position.y = 8.2;
  const vorDishGeo = new THREE.BoxGeometry(4.2, 1.15, 0.35);
  const vorDish = new THREE.Mesh(vorDishGeo, whiteMetalMat);
  vorSpinner.add(vorDish);
  extraSpinners.push(vorSpinner);
  const vorBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  vorBeacon.position.set(0, 9.25, 0);
  beaconMeshes.push(vorBeacon);
  vorGroup.add(vorLegs, vorDeck, vorSpinner, vorBeacon);
  root.add(vorGroup);
  disposables.push(vorLegsGeo, vorDeckGeo, vorDishGeo);

  // 7. Surrounding Spanish Urban Blocks & Mediterranean Trees/Shrubs (InstancedMesh)
  const isPointClearForEnvironment = (x: number, z: number, minPad = 24): boolean => {
    if (isInsideAnyRunwayCorridor(x, z, minPad, minPad + 16)) return false;
    // Keep clear of terminal complex & parking/hangars
    const distTerm = Math.hypot(x - termCenter.x, z - termCenter.y);
    if (distTerm < Math.max(apronLen * 0.65, 68)) return false;
    // Keep clear of coastal water
    if (seaStartDist < Infinity) {
      const seaProj = x * seaDirX + z * seaDirZ;
      if (seaProj > seaStartDist - 22) return false;
    }
    return true;
  };

  // Distant Spanish urban/industrial blocks along cityBearingDeg
  const cityRad = (cityBearing * Math.PI) / 180;
  const cityDirX = Math.sin(cityRad);
  const cityDirZ = -Math.cos(cityRad);
  const cityCount = quality === 'low' ? 65 : quality === 'high' ? 170 : 120;
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.06,
  });
  const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, cityCount);
  bldgInst.castShadow = quality === 'high';
  bldgInst.receiveShadow = true;

  const palette = [
    new THREE.Color(0xd6c7b2),
    new THREE.Color(0xc8b29a),
    new THREE.Color(0xdbe2ea),
    new THREE.Color(0xbfa388),
    new THREE.Color(0xa6b4c4),
    new THREE.Color(0xc27a5b),
  ];
  const dummy = new THREE.Object3D();
  let placedBuildings = 0;

  for (let attempt = 0; attempt < cityCount * 5 && placedBuildings < cityCount; attempt++) {
    const spreadAngle = (rand() - 0.5) * 1.45;
    const dist = 210 + rand() * 540;
    const bx = (cityDirX * Math.cos(spreadAngle) - cityDirZ * Math.sin(spreadAngle)) * dist;
    const bz = (cityDirX * Math.sin(spreadAngle) + cityDirZ * Math.cos(spreadAngle)) * dist;
    if (!isPointClearForEnvironment(bx, bz, 36)) continue;

    const w = 6 + rand() * 14;
    const d = 6 + rand() * 14;
    const h = 3.2 + rand() * (detail.tier === 'hub' ? 14 : 9);
    dummy.position.set(bx, h * 0.5, bz);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(placedBuildings, dummy.matrix);
    bldgInst.setColorAt(placedBuildings, palette[Math.floor(rand() * palette.length)]);
    placedBuildings++;
  }
  bldgInst.count = placedBuildings;
  bldgInst.instanceMatrix.needsUpdate = true;
  if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
  bldgInst.computeBoundingSphere();
  root.add(bldgInst);
  disposables.push(bldgGeo, bldgMat);

  // Instanced Mediterranean Pines & Broadleaf Trees around airport perimeter
  const treeCount = quality === 'low' ? 120 : quality === 'high' ? 320 : 210;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.5, 5);
  trunkGeo.translate(0, 0.75, 0);
  const treeCanopyGeo = new THREE.DodecahedronGeometry(1.45, 0);
  treeCanopyGeo.translate(0, 2.35, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(treeCanopyGeo, canopyMat, treeCount);

  const treeColors = [
    new THREE.Color(0x2f5a2e),
    new THREE.Color(0x3f6b35),
    new THREE.Color(0x4c773a),
    new THREE.Color(0x284b29),
  ];

  let placedTrees = 0;
  for (let attempt = 0; attempt < treeCount * 6 && placedTrees < treeCount; attempt++) {
    const angle = rand() * Math.PI * 2;
    const radius = 85 + rand() * 360;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    if (!isPointClearForEnvironment(tx, tz, 22)) continue;

    const sc = 0.75 + rand() * 1.15;
    dummy.position.set(tx, 0, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.4), sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);
    canopyInst.setMatrixAt(placedTrees, dummy.matrix);
    canopyInst.setColorAt(placedTrees, treeColors[Math.floor(rand() * treeColors.length)]);
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  canopyInst.count = placedTrees;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  root.add(trunkInst, canopyInst);
  disposables.push(trunkGeo, treeCanopyGeo, trunkMat, canopyMat);

  // 8. Instanced Airfield & Runway Lights
  const runwayLightMaterials = {
    white: new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 2.2 }),
    green: new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 2.2 }),
    red: new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xef4444, emissiveIntensity: 2.4 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x3b82f6, emissiveIntensity: 1.9 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 2.2 }),
  };

  const lightGroups = [
    buildLightPointsMesh(whiteLightPositions, runwayLightMaterials.white),
    buildLightPointsMesh(greenLightPositions, runwayLightMaterials.green),
    buildLightPointsMesh(redLightPositions, runwayLightMaterials.red),
    buildLightPointsMesh(blueLightPositions, runwayLightMaterials.blue),
    buildLightPointsMesh(amberLightPositions, runwayLightMaterials.amber),
  ];
  for (const lg of lightGroups) {
    lg.userData.isGroundLayer = true;
    lg.renderOrder = 12;
    root.add(lg);
    disposables.push(lg.geometry);
  }
  disposables.push(
    runwayLightMaterials.white,
    runwayLightMaterials.green,
    runwayLightMaterials.red,
    runwayLightMaterials.blue,
    runwayLightMaterials.amber,
  );

  // 9. Strict RenderOrder Pass so ground ribbons/decals never bleed through 3D structures
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData.isGroundLayer) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    mesh.renderOrder = mat && (mat as THREE.Material).transparent ? 24 : 20;
  });

  return {
    root,
    radarSpinner,
    extraSpinners,
    beaconMeshes,
    nightEmissiveMaterials,
    terminalGlassMaterial,
    landmarks,
    skyUniforms,
    runwayLightMaterials,
    dispose: () => {
      const seen = new Set<object>();
      const safeDispose = (item: { dispose: () => void } | null | undefined) => {
        if (item && !seen.has(item)) {
          seen.add(item);
          item.dispose();
        }
      };
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) safeDispose(m.geometry);
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => safeDispose(mat));
        } else if (m.material) {
          safeDispose(m.material);
        }
      });
      for (const d of disposables) safeDispose(d);
    },
  };
}
