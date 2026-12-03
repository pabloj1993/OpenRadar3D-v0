import * as THREE from 'three';
import type { AirportSpec } from '../data/airports.ts';
import type { GraphicsQuality } from '../types/flight.ts';
import type {
  AirportLandmarkLabel,
  AirportSceneHandles,
  SkyDomeUniforms,
} from './airportBuilder.ts';
import { latLonToXZ, METERS_PER_UNIT } from './coordinates.ts';
import {
  createApronTexture,
  createRunwayTexture,
  createTerminalCurtainWallTexture,
  createTerrainMicroDetailTexture,
  createTerrainNormalTexture,
  createTerrainTexture,
} from './textures.ts';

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

export function buildGenericAirport(
  spec: AirportSpec,
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): AirportSceneHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const beaconMeshes: THREE.Mesh[] = [];
  const nightEmissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const extraSpinners: THREE.Object3D[] = [];
  const landmarks: AirportLandmarkLabel[] = [];

  // 0. Atmospheric Sky Dome matching BarajasViewport lighting modes
  const skyUniforms: SkyDomeUniforms = {
    uZenithColor: { value: new THREE.Color(0x0b1736) },
    uMidColor: { value: new THREE.Color(0x4b78b8) },
    uHorizonColor: { value: new THREE.Color(0x3a6ea5) },
    uSunColor: { value: new THREE.Color(0xffedd5) },
    uSunDir: { value: new THREE.Vector3(-0.6, 0.5, 0.4).normalize() },
    uSunGlow: { value: 0.45 },
    uStarIntensity: { value: 0.0 },
  };
  const skyGeo = new THREE.SphereGeometry(5200, 40, 24);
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

  // 1. Terrain Plane + Radar Range Rings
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
          normalScale: new THREE.Vector2(quality === 'high' ? 1.15 : 0.7, quality === 'high' ? 1.15 : 0.7),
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
    terrainMat.customProgramCacheKey = () => `generic-terrain-${quality}`;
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

  // Subtle radar range rings (5, 10, 15, 25 NM)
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

  // 2. Shared Architectural & Airfield Materials
  const apronTex = createApronTexture(maxAnisotropy, quality, maxTexSize);
  const curtainTex = createTerminalCurtainWallTexture(maxAnisotropy, quality, maxTexSize);
  disposables.push(apronTex, curtainTex);

  const apronMat = new THREE.MeshStandardMaterial({
    map: apronTex,
    color: 0xcbd5e1,
    roughness: 0.85,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.72,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.48,
    metalness: 0.42,
  });
  const terminalGlassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.14,
    metalness: 0.16,
    transparent: true,
    opacity: 0.66,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const warmInteriorMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.5,
  });
  const curtainMat = new THREE.MeshStandardMaterial({
    map: curtainTex,
    emissive: 0xfde68a,
    emissiveMap: curtainTex,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.35,
  });
  nightEmissiveMaterials.push(warmInteriorMat, curtainMat);
  disposables.push(apronMat, concreteMat, roofMat, terminalGlassMaterial, warmInteriorMat, curtainMat);

  // 3. Official Runways + Edge/Threshold/PAPI Lighting
  const whiteLightPositions: THREE.Vector3[] = [];
  const greenLightPositions: THREE.Vector3[] = [];
  const redLightPositions: THREE.Vector3[] = [];
  const blueLightPositions: THREE.Vector3[] = [];
  const amberLightPositions: THREE.Vector3[] = [];

  const papiMatWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.5 });
  const papiMatRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.8 });
  const papiBoxGeo = new THREE.BoxGeometry(0.45, 0.25, 0.45);
  disposables.push(papiMatWhite, papiMatRed, papiBoxGeo);

  let primaryAngle = 0;
  spec.runways.forEach((rwy, rwyIdx) => {
    const start = latLonToXZ(rwy.startLat, rwy.startLon, spec.lat, spec.lon);
    const end = latLonToXZ(rwy.endLat, rwy.endLon, spec.lat, spec.lon);
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const lengthUnits = Math.hypot(dx, dz) || 1;
    const lengthMeters = lengthUnits * METERS_PER_UNIT;
    const widthUnits = rwy.widthMeters / METERS_PER_UNIT;
    const angle = Math.atan2(dx, dz);
    if (rwyIdx === 0) primaryAngle = angle;

    const rwyTex = createRunwayTexture(
      rwy.labelA,
      rwy.labelB,
      lengthUnits,
      0,
      0,
      maxAnisotropy,
      quality,
      maxTexSize,
    );
    disposables.push(rwyTex);

    const rwyGeo = new THREE.PlaneGeometry(widthUnits, lengthUnits);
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
    rwyMesh.position.set((start.x + end.x) / 2, 0.12, (start.z + end.z) / 2);
    rwyMesh.rotation.y = angle;
    rwyMesh.receiveShadow = true;
    rwyMesh.renderOrder = 10;
    rwyMesh.userData.isGroundLayer = true;
    root.add(rwyMesh);
    disposables.push(rwyGeo, rwyMat);

    // Parallel Taxiway Ribbon adjacent to each runway
    const dirX = dx / lengthUnits;
    const dirZ = dz / lengthUnits;
    const perpX = -dirZ;
    const perpZ = dirX;

    const twyGeo = new THREE.PlaneGeometry(2.4, lengthUnits * 0.96);
    twyGeo.rotateX(-Math.PI / 2);
    const twyMesh = new THREE.Mesh(twyGeo, apronMat);
    const twyOffset = widthUnits * 2.4;
    twyMesh.position.set(
      (start.x + end.x) / 2 + perpX * twyOffset,
      0.08,
      (start.z + end.z) / 2 + perpZ * twyOffset,
    );
    twyMesh.rotation.y = angle;
    twyMesh.renderOrder = 5;
    twyMesh.userData.isGroundLayer = true;
    root.add(twyMesh);
    disposables.push(twyGeo);

    landmarks.push({
      id: `rwy-${rwy.id}`,
      label: `Pista ${rwy.labelA}/${rwy.labelB}`,
      sublabel: `${Math.round(lengthMeters)} m`,
      x: (start.x + end.x) / 2,
      y: 2.5,
      z: (start.z + end.z) / 2,
      category: 'runway',
    });

    // PAPI 4-light bars
    for (let p = 0; p < 4; p++) {
      const papiMesh = new THREE.Mesh(papiBoxGeo, p < 2 ? papiMatWhite : papiMatRed);
      papiMesh.position.set(
        end.x - dirX * 35 + perpX * (widthUnits * 0.72 + p * 0.9),
        0.18,
        end.z - dirZ * 35 + perpZ * (widthUnits * 0.72 + p * 0.9),
      );
      root.add(papiMesh);
    }

    // Edge & Centerline lights
    const steps = Math.max(12, Math.floor(lengthUnits / 8));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = start.x + dx * t;
      const cz = start.z + dz * t;
      const isLast = t < 0.14 || t > 0.86;
      const list = isLast ? amberLightPositions : whiteLightPositions;
      list.push(new THREE.Vector3(cx + perpX * (widthUnits * 0.46), 0.18, cz + perpZ * (widthUnits * 0.46)));
      list.push(new THREE.Vector3(cx - perpX * (widthUnits * 0.46), 0.18, cz - perpZ * (widthUnits * 0.46)));
      whiteLightPositions.push(new THREE.Vector3(cx, 0.14, cz));
    }

    for (let k = -3; k <= 3; k++) {
      const off = k * (widthUnits * 0.12);
      greenLightPositions.push(new THREE.Vector3(start.x + perpX * off, 0.2, start.z + perpZ * off));
      redLightPositions.push(new THREE.Vector3(end.x + perpX * off, 0.2, end.z + perpZ * off));
    }
  });

  // 4. Main Terminal Complex & Concrete Apron
  const termCenter = latLonToXZ(
    spec.terminalCenterLatLon[0],
    spec.terminalCenterLatLon[1],
    spec.lat,
    spec.lon,
  );
  const terminalGroup = new THREE.Group();
  terminalGroup.position.set(termCenter.x, 0, termCenter.z);
  terminalGroup.rotation.y = primaryAngle;

  const apronSlabGeo = new THREE.PlaneGeometry(88, 42);
  apronSlabGeo.rotateX(-Math.PI / 2);
  const apronSlab = new THREE.Mesh(apronSlabGeo, apronMat);
  apronSlab.position.y = 0.06;
  apronSlab.receiveShadow = true;
  apronSlab.renderOrder = 4;
  apronSlab.userData.isGroundLayer = true;
  terminalGroup.add(apronSlab);
  disposables.push(apronSlabGeo);

  const concourseGeo = new THREE.BoxGeometry(58, 3.2, 11);
  const concourse = new THREE.Mesh(concourseGeo, curtainMat);
  concourse.position.set(0, 1.6, 0);
  concourse.castShadow = true;
  concourse.receiveShadow = true;
  terminalGroup.add(concourse);
  disposables.push(concourseGeo);

  const roofGeo = new THREE.BoxGeometry(61, 0.45, 13.5);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 3.4, 0);
  roof.castShadow = true;
  terminalGroup.add(roof);
  disposables.push(roofGeo);

  const pierGeo = new THREE.BoxGeometry(24, 2.3, 6.2);
  for (const offsetZ of [-12, 12]) {
    const pier = new THREE.Mesh(pierGeo, curtainMat);
    pier.position.set(0, 1.15, offsetZ);
    pier.castShadow = true;
    terminalGroup.add(pier);
  }
  disposables.push(pierGeo);

  root.add(terminalGroup);
  landmarks.push({
    id: 'terminal-main',
    label: spec.terminalLabel,
    x: termCenter.x,
    y: 5.5,
    z: termCenter.z,
    category: 'terminal',
  });

  // 5. Control Tower with Animated Radar Spinner & Beacon
  const towerCenter = latLonToXZ(spec.towerLatLon[0], spec.towerLatLon[1], spec.lat, spec.lon);
  const towerGroup = new THREE.Group();
  towerGroup.position.set(towerCenter.x, 0, towerCenter.z);

  const shaftGeo = new THREE.CylinderGeometry(1.15, 1.85, 9.2, 12);
  const shaft = new THREE.Mesh(shaftGeo, concreteMat);
  shaft.position.y = 4.6;
  shaft.castShadow = true;
  towerGroup.add(shaft);

  const cabGeo = new THREE.CylinderGeometry(2.6, 1.8, 1.45, 12);
  const cab = new THREE.Mesh(cabGeo, terminalGlassMaterial);
  cab.position.y = 9.8;
  towerGroup.add(cab);

  const cabCoreGeo = new THREE.CylinderGeometry(2.15, 1.55, 1.15, 12);
  const cabCore = new THREE.Mesh(cabCoreGeo, warmInteriorMat);
  cabCore.position.y = 9.75;
  towerGroup.add(cabCore);

  const capGeo = new THREE.CylinderGeometry(2.85, 2.85, 0.35, 12);
  const cap = new THREE.Mesh(capGeo, concreteMat);
  cap.position.y = 10.7;
  towerGroup.add(cap);

  const radarSpinner = new THREE.Group();
  radarSpinner.position.y = 11.45;
  const mastGeo = new THREE.CylinderGeometry(0.14, 0.18, 1.0, 8);
  const mast = new THREE.Mesh(mastGeo, concreteMat);
  const dishGeo = new THREE.BoxGeometry(2.4, 0.55, 0.35);
  const dish = new THREE.Mesh(dishGeo, concreteMat);
  dish.position.y = 0.55;
  radarSpinner.add(mast, dish);
  towerGroup.add(radarSpinner);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.5,
  });
  const beaconGeo = new THREE.SphereGeometry(0.24, 10, 10);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, 12.25, 0);
  towerGroup.add(beacon);
  beaconMeshes.push(beacon);

  root.add(towerGroup);
  disposables.push(shaftGeo, cabGeo, cabCoreGeo, capGeo, mastGeo, dishGeo, beaconMat, beaconGeo);

  landmarks.push({
    id: 'tower-atc',
    label: 'Torre de Control ATC',
    x: towerCenter.x,
    y: 13.5,
    z: towerCenter.z,
    category: 'facility',
  });

  // 6. Instanced Runway Light Meshes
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
