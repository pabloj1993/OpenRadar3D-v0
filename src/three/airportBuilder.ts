import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsQuality } from '../types/flight.ts';
import {
  BARAJAS_APRONS,
  BARAJAS_HANGARS,
  BARAJAS_PARKING_STANDS,
  BARAJAS_TAXIWAYS,
  BARAJAS_TERMINALS,
} from './barajasMapData.ts';
import {
  BARAJAS_RUNWAYS,
  latLonToXZ,
  METERS_PER_UNIT,
} from './coordinates.ts';
import {
  createAirfieldInfieldTexture,
  createAirfieldSignsAtlasTexture,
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
  createTerminalSignAtlasTexture,
  createTerrainMicroDetailTexture,
  createTerrainNormalTexture,
  createTerrainTexture,
  type AirfieldSignSpec,
} from './textures.ts';

export interface AirportLandmarkLabel {
  id: string;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  z: number;
  category: 'terminal' | 'runway' | 'facility' | 'city';
}

export interface SkyDomeUniforms {
  uZenithColor: THREE.IUniform<THREE.Color>;
  uMidColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunGlow: THREE.IUniform<number>;
  uStarIntensity: THREE.IUniform<number>;
}

export interface AirportSceneHandles {
  root: THREE.Group;
  radarSpinner: THREE.Object3D;
  extraSpinners: THREE.Object3D[];
  beaconMeshes: THREE.Mesh[];
  nightEmissiveMaterials: THREE.MeshStandardMaterial[];
  terminalGlassMaterial: THREE.MeshPhysicalMaterial;
  landmarks: AirportLandmarkLabel[];
  skyUniforms: SkyDomeUniforms;
  runwayLightMaterials: {
    white: THREE.MeshStandardMaterial;
    green: THREE.MeshStandardMaterial;
    red: THREE.MeshStandardMaterial;
    blue: THREE.MeshStandardMaterial;
    amber: THREE.MeshStandardMaterial;
  };
  dispose: () => void;
}

interface PolylineRibbonSpec {
  pts: Array<{ x: number; z: number }>;
  halfWidth: number;
  y: number;
  addCaps?: boolean;
  uvRepeatLength?: number;
}

function latLonPtsToXZ(pts: Array<[number, number]>): Array<{ x: number; z: number }> {
  return pts.map(([lat, lon]) => latLonToXZ(lat, lon));
}

function closestPointOnPolygon(
  px: number,
  pz: number,
  poly: Array<{ x: number; z: number }>,
): { x: number; z: number; dist: number } {
  let bestD = Infinity;
  let bx = px;
  let bz = pz;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l2 = dx * dx + dz * dz;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2));
    const cx = a.x + t * dx;
    const cz = a.z + t * dz;
    const d = Math.hypot(px - cx, pz - cz);
    if (d < bestD) {
      bestD = d;
      bx = cx;
      bz = cz;
    }
  }
  return { x: bx, z: bz, dist: bestD };
}

function buildMergedPolylineRibbon(specs: PolylineRibbonSpec[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    au: number,
    av: number,
    bx: number,
    by: number,
    bz: number,
    bu: number,
    bv: number,
    cx: number,
    cy: number,
    cz: number,
    cu: number,
    cv: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  const capSegs = 8;

  for (const spec of specs) {
    const { pts, halfWidth, y, addCaps = true, uvRepeatLength = 14 } = spec;
    if (pts.length < 2) continue;

    let vAccum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.001) continue;

      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;

      const ax = p0.x - nx * halfWidth;
      const az = p0.z - nz * halfWidth;
      const bx = p0.x + nx * halfWidth;
      const bz = p0.z + nz * halfWidth;
      const cx = p1.x + nx * halfWidth;
      const cz = p1.z + nz * halfWidth;
      const dxp = p1.x - nx * halfWidth;
      const dzp = p1.z - nz * halfWidth;

      const v0 = vAccum;
      const v1 = vAccum + len / uvRepeatLength;
      vAccum = v1;

      pushTri(ax, y, az, 0, v0, bx, y, bz, 1, v0, dxp, y, dzp, 0, v1);
      pushTri(bx, y, bz, 1, v0, cx, y, cz, 1, v1, dxp, y, dzp, 0, v1);
    }

    if (addCaps) {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        for (let k = 0; k < capSegs; k++) {
          const a0 = (k / capSegs) * Math.PI * 2;
          const a1 = ((k + 1) / capSegs) * Math.PI * 2;
          const x0 = p.x + Math.cos(a0) * halfWidth;
          const z0 = p.z - Math.sin(a0) * halfWidth;
          const x1 = p.x + Math.cos(a1) * halfWidth;
          const z1 = p.z - Math.sin(a1) * halfWidth;
          pushTri(p.x, y, p.z, 0.5, 0.5, x0, y, z0, 0.5, 0.5, x1, y, z1, 0.5, 0.5);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

function buildPolygonShape(ptsLatLon: Array<[number, number]>): THREE.Shape {
  const xz = latLonPtsToXZ(ptsLatLon);
  const shape = new THREE.Shape();
  xz.forEach((p, idx) => {
    if (idx === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();
  return shape;
}

function buildExtrudedPolygonGeo(ptsLatLon: Array<[number, number]>, height: number): THREE.BufferGeometry {
  const shape = buildPolygonShape(ptsLatLon);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function normalizeExtrudedUVs(
  geo: THREE.BufferGeometry,
  height: number,
  roofScale = 0.18,
  wallScaleU = 0.28,
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  let minY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    if (py < minY) minY = py;
  }
  const invH = height > 0.001 ? 1 / height : 1;
  for (let i = 0; i < pos.count; i++) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.7) {
      uv.setXY(i, pos.getX(i) * roofScale, pos.getZ(i) * roofScale);
    } else {
      uv.setXY(i, uv.getX(i) * wallScaleU, Math.max(0, Math.min(1, (pos.getY(i) - minY) * invH)));
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function createUndulatingWaveRoofGeometry(
  lengthZ: number,
  widthX: number,
  wavesCount: number,
  amplitude: number,
): THREE.BufferGeometry {
  const segZ = wavesCount * 10;
  const segX = 14;
  const geo = new THREE.PlaneGeometry(widthX, lengthZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const normZ = (z + lengthZ / 2) / lengthZ;
    const normX = x / (widthX / 2);
    const longWave = Math.sin(normZ * wavesCount * Math.PI * 2) * amplitude;
    const wingCurve = Math.cos(normX * Math.PI * 0.5) * (amplitude * 0.65);
    const edgeLift = Math.abs(normX) > 0.72 ? (Math.abs(normX) - 0.72) * 0.7 : 0;
    pos.setY(i, longWave + wingCurve + edgeLift);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildRibbonSegment(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  width: number,
  mat: THREE.Material,
  y = 0.045,
  uvRepeatLength = 16,
): THREE.Mesh {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);
  const geo = new THREE.PlaneGeometry(width, len);
  geo.rotateX(-Math.PI / 2);

  const uv = geo.attributes.uv;
  const repeatV = Math.max(1, len / uvRepeatLength);
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, uv.getY(i) * repeatV);
  }
  uv.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  mesh.rotation.y = angle;
  mesh.receiveShadow = true;
  return mesh;
}

function addT4WaveRoofAndColumns(
  group: THREE.Group,
  centerX: number,
  centerZ: number,
  lengthZ: number,
  widthX: number,
  wavesCount: number,
  roofTexture: THREE.Texture,
  fasciaMat: THREE.MeshStandardMaterial,
  skylightMat: THREE.Material,
  colRows: number,
  roofY = 1.92,
  amplitude = 0.22,
  coolPalette = false,
) {
  const waveGeo = createUndulatingWaveRoofGeometry(lengthZ, widthX, wavesCount, amplitude);
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTexture,
    color: 0xebd8b7,
    roughness: 0.44,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const waveRoof = new THREE.Mesh(waveGeo, roofMat);
  waveRoof.position.set(centerX, roofY, centerZ);
  waveRoof.castShadow = true;
  waveRoof.receiveShadow = true;
  group.add(waveRoof);

  // Sculpted white steel fascia edge beams
  const westFascia = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, lengthZ), fasciaMat);
  westFascia.position.set(centerX - widthX / 2, roofY, centerZ);
  group.add(westFascia);

  const eastFascia = westFascia.clone();
  eastFascia.position.x = centerX + widthX / 2;
  group.add(eastFascia);

  // Transverse white steel structural roof arch ribs + circular skylights ("lucernarios")
  const ribCount = Math.max(3, wavesCount);
  const ribGeo = new THREE.BoxGeometry(widthX + 0.35, 0.09, 0.14);
  const ribInst = new THREE.InstancedMesh(ribGeo, fasciaMat, ribCount);
  const skylightGeo = new THREE.CylinderGeometry(Math.min(widthX * 0.14, 0.65), Math.min(widthX * 0.16, 0.72), 0.12, 12);
  const skyInst = new THREE.InstancedMesh(skylightGeo, skylightMat, ribCount);
  const dummy = new THREE.Object3D();

  for (let r = 0; r < ribCount; r++) {
    const t = (r + 0.5) / ribCount;
    const z = centerZ - lengthZ / 2 + t * lengthZ;
    const normZ = (z - (centerZ - lengthZ / 2)) / lengthZ;
    const waveY = Math.sin(normZ * wavesCount * Math.PI * 2) * amplitude;
    dummy.position.set(centerX, roofY + waveY + amplitude * 0.62, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribInst.setMatrixAt(r, dummy.matrix);

    dummy.position.set(centerX, roofY + waveY + amplitude * 0.72, z);
    skyInst.setMatrixAt(r, dummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  skyInst.instanceMatrix.needsUpdate = true;
  ribInst.computeBoundingSphere();
  skyInst.computeBoundingSphere();
  group.add(ribInst, skyInst);

  // Iconic Madrid-Barajas 3-part V/Y-Shaped Rainbow Steel Trees ("Árboles estructurales")
  const baseGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.56, 8);
  const armGeo = new THREE.CylinderGeometry(0.065, 0.085, 1.15, 7);
  const colMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.58 });
  const bases = new THREE.InstancedMesh(baseGeo, fasciaMat, colRows * 2);
  const arms = new THREE.InstancedMesh(armGeo, colMat, colRows * 4);
  const color = new THREE.Color();
  const stops = coolPalette
    ? [
        new THREE.Color('#0EA5E9'),
        new THREE.Color('#2563EB'),
        new THREE.Color('#6366F1'),
        new THREE.Color('#A855F7'),
        new THREE.Color('#EC4899'),
        new THREE.Color('#F97316'),
      ]
    : [
        new THREE.Color('#EAB308'),
        new THREE.Color('#F97316'),
        new THREE.Color('#EF4444'),
        new THREE.Color('#EC4899'),
        new THREE.Color('#6366F1'),
        new THREE.Color('#2563EB'),
      ];

  let bIdx = 0;
  let aIdx = 0;
  for (let i = 0; i < colRows; i++) {
    const t = i / Math.max(1, colRows - 1);
    const z = centerZ - lengthZ / 2 + 1.5 + t * Math.max(1, lengthZ - 3.0);
    const seg = t * (stops.length - 1);
    const sIdx = Math.min(stops.length - 2, Math.floor(seg));
    color.copy(stops[sIdx]).lerp(stops[sIdx + 1], seg - sIdx);

    for (const side of [-1, 1]) {
      const px = centerX + side * (widthX * 0.42);
      dummy.position.set(px, 0.62, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bases.setMatrixAt(bIdx++, dummy.matrix);

      for (const splay of [-1, 1]) {
        dummy.position.set(px + side * 0.08, 1.38, z + splay * 0.26);
        dummy.rotation.set(splay * 0.42, 0, side * -0.14);
        dummy.updateMatrix();
        arms.setMatrixAt(aIdx, dummy.matrix);
        arms.setColorAt(aIdx, color);
        aIdx++;
      }
    }
  }
  bases.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  if (arms.instanceColor) arms.instanceColor.needsUpdate = true;
  bases.computeBoundingSphere();
  arms.computeBoundingSphere();
  group.add(bases, arms);

  // Curtain-wall vertical mullions + horizontal brise-soleil transom rails
  const mullionCount = Math.max(4, Math.floor(lengthZ / 3.8));
  const mullionGeo = new THREE.BoxGeometry(0.10, 1.32, 0.10);
  const mullions = new THREE.InstancedMesh(mullionGeo, fasciaMat, mullionCount * 2);
  let mIdx = 0;
  for (let i = 0; i < mullionCount; i++) {
    const z = centerZ - lengthZ / 2 + 1.2 + (i * Math.max(0.5, lengthZ - 2.4)) / Math.max(1, mullionCount - 1);
    for (const side of [-1, 1]) {
      dummy.position.set(centerX + side * (widthX * 0.44), 1.04, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mullions.setMatrixAt(mIdx++, dummy.matrix);
    }
  }
  mullions.instanceMatrix.needsUpdate = true;
  mullions.computeBoundingSphere();
  group.add(mullions);

  for (const side of [-1, 1]) {
    const transom = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, lengthZ - 1.2), fasciaMat);
    transom.position.set(centerX + side * (widthX * 0.44), 1.08, centerZ);
    group.add(transom);
  }
}

function addClassicTerminalArchitecture(
  group: THREE.Group,
  ptsLatLon: Array<[number, number]>,
  height: number,
  plinthMat: THREE.MeshStandardMaterial,
  curtainMat: THREE.MeshPhysicalMaterial,
  aluRoofMat: THREE.MeshStandardMaterial,
  frameMat: THREE.MeshStandardMaterial,
  louverMat: THREE.MeshStandardMaterial,
  warmCoreMat: THREE.MeshStandardMaterial,
) {
  const plinthH = height * 0.34;
  const glassH = height * 0.56;
  const roofH = height * 0.14;

  const baseGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(ptsLatLon, plinthH), plinthH, 0.16, 0.2);
  const base = new THREE.Mesh(baseGeo, plinthMat);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Subtle warm-lit interior concourse glow strip aligned inside glass envelope
  const coreGeo = buildExtrudedPolygonGeo(ptsLatLon, glassH * 0.42);
  coreGeo.scale(0.992, 1, 0.992);
  const core = new THREE.Mesh(coreGeo, warmCoreMat);
  core.position.y = plinthH + glassH * 0.28;
  group.add(core);

  const glassGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(ptsLatLon, glassH), glassH, 0.18, 0.32);
  const glass = new THREE.Mesh(glassGeo, curtainMat);
  glass.position.y = plinthH;
  glass.castShadow = true;
  group.add(glass);

  const roofGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(ptsLatLon, roofH), roofH, 0.18, 0.25);
  const roofCap = new THREE.Mesh(roofGeo, aluRoofMat);
  roofCap.position.y = plinthH + glassH;
  roofCap.castShadow = true;
  roofCap.receiveShadow = true;
  group.add(roofCap);

  // Polygon-edge architectural pilasters, horizontal brise-soleil louvers & roof coping rim
  const xz = latLonPtsToXZ(ptsLatLon);
  const pilasterSpecs: Array<{ x: number; z: number; yaw: number }> = [];
  const louverSpecs: Array<{ x: number; z: number; len: number; yaw: number }> = [];

  for (let i = 0; i < xz.length; i++) {
    const a = xz[i];
    const b = xz[(i + 1) % xz.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const edgeLen = Math.hypot(dx, dz);
    if (edgeLen < 1.1) continue;
    const ux = dx / edgeLen;
    const uz = dz / edgeLen;
    const yaw = -Math.atan2(dz, dx);

    if (edgeLen >= 2.2) {
      louverSpecs.push({
        x: (a.x + b.x) * 0.5,
        z: (a.z + b.z) * 0.5,
        len: edgeLen - 0.18,
        yaw,
      });
    }
    const steps = Math.max(1, Math.floor(edgeLen / 1.8));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      pilasterSpecs.push({
        x: a.x + ux * (edgeLen * t),
        z: a.z + uz * (edgeLen * t),
        yaw,
      });
    }
  }

  const dummy = new THREE.Object3D();
  if (pilasterSpecs.length > 0) {
    const pilGeo = new THREE.BoxGeometry(0.11, glassH + 0.16, 0.14);
    const pilInst = new THREE.InstancedMesh(pilGeo, frameMat, pilasterSpecs.length);
    pilasterSpecs.forEach((p, idx) => {
      dummy.position.set(p.x, plinthH + glassH * 0.5, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pilInst.setMatrixAt(idx, dummy.matrix);
    });
    pilInst.instanceMatrix.needsUpdate = true;
    pilInst.computeBoundingSphere();
    group.add(pilInst);
  }

  if (louverSpecs.length > 0) {
    const briseGeo = new THREE.BoxGeometry(1, 0.06, 0.24);
    const copingGeo = new THREE.BoxGeometry(1, 0.11, 0.18);
    const briseInst = new THREE.InstancedMesh(briseGeo, louverMat, louverSpecs.length * 2);
    const copingInst = new THREE.InstancedMesh(copingGeo, frameMat, louverSpecs.length);
    louverSpecs.forEach((l, idx) => {
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(l.len, 1, 1);
      dummy.position.set(l.x, plinthH + glassH * 0.45, l.z);
      dummy.updateMatrix();
      briseInst.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(l.x, plinthH + glassH * 0.88, l.z);
      dummy.updateMatrix();
      briseInst.setMatrixAt(idx * 2 + 1, dummy.matrix);

      dummy.position.set(l.x, plinthH + glassH + roofH + 0.04, l.z);
      dummy.updateMatrix();
      copingInst.setMatrixAt(idx, dummy.matrix);
    });
    briseInst.instanceMatrix.needsUpdate = true;
    copingInst.instanceMatrix.needsUpdate = true;
    briseInst.computeBoundingSphere();
    copingInst.computeBoundingSphere();
    group.add(briseInst, copingInst);
  }
}

function buildControlTower(
  x: number,
  z: number,
  heightUnits: number,
  concreteMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshPhysicalMaterial,
  warmCabMat: THREE.MeshStandardMaterial,
  isNorthMain: boolean,
): { group: THREE.Group; radarSpinner: THREE.Object3D; beacon: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const precastWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf2,
    roughness: 0.56,
    metalness: 0.1,
  });
  const concreteRibMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.62,
    metalness: 0.12,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    roughness: 0.24,
    metalness: 0.72,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.65,
  });
  const louverMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.55,
    metalness: 0.45,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 3.5,
    roughness: 0.2,
  });

  if (isNorthMain) {
    // Iconic Madrid-Barajas Torre Norte (T4, 71 m):
    // 1. Multi-wing technical podium base with ribbon glazing and rooftop HVAC modules
    const podiumMain = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.95, 4.4), precastWhiteMat);
    podiumMain.position.set(0, 0.475, 0);
    podiumMain.castShadow = true;
    podiumMain.receiveShadow = true;
    group.add(podiumMain);

    const podiumGlass = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.34, 4.48), darkTrimMat);
    podiumGlass.position.set(0, 0.56, 0);
    group.add(podiumGlass);

    const podiumWing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.72, 6.2), concreteRibMat);
    podiumWing.position.set(-0.6, 0.36, 0.45);
    podiumWing.castShadow = true;
    podiumWing.receiveShadow = true;
    group.add(podiumWing);

    const hvacUnit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 1.1), metalMat);
    hvacUnit.position.set(1.5, 1.09, -0.8);
    group.add(hvacUnit);

    // 2. Sculpted flared concrete pedestal collar emerging from the podium
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.55, 0.95, 20), concreteRibMat);
    pedestal.scale.set(1.25, 1, 0.92);
    pedestal.position.y = 0.95 + 0.475;
    pedestal.castShadow = true;
    group.add(pedestal);

    // 3. Tall elliptical tapered precast concrete shaft ("Fuste", reaching ~5.45 units)
    const shaftBaseY = 1.9;
    const shaftH = Math.max(2.6, heightUnits - 3.35);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 1.02, shaftH, 24), precastWhiteMat);
    shaft.scale.set(1.26, 1, 0.88);
    shaft.position.y = shaftBaseY + shaftH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Horizontal precast segment joint bands along the shaft
    const bandCount = 5;
    for (let b = 1; b <= bandCount; b++) {
      const t = b / (bandCount + 1);
      const rBand = THREE.MathUtils.lerp(1.02, 0.66, t) + 0.025;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rBand, rBand + 0.01, 0.06, 24), darkTrimMat);
      band.scale.set(1.26, 1, 0.88);
      band.position.y = shaftBaseY + shaftH * t;
      group.add(band);
    }

    // 4 external vertical structural concrete fins/buttresses + central glazed panoramic lift spine
    for (const [rx, rz] of [
      [-1.08, 0],
      [1.08, 0],
      [0, -0.78],
    ]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(rx !== 0 ? 0.22 : 0.34, shaftH + 0.25, rz !== 0 ? 0.22 : 0.36), concreteRibMat);
      fin.position.set(rx * 0.92, shaftBaseY + shaftH / 2, rz * 0.92);
      fin.castShadow = true;
      group.add(fin);
    }

    const liftCore = new THREE.Mesh(new THREE.BoxGeometry(0.46, shaftH + 0.4, 0.28), glassMat);
    liftCore.position.set(0, shaftBaseY + shaftH / 2, 0.82);
    group.add(liftCore);

    const liftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.54, shaftH + 0.4, 0.12), darkTrimMat);
    liftFrame.position.set(0, shaftBaseY + shaftH / 2, 0.72);
    group.add(liftFrame);

    // 4. Cantilevered Technical Equipment Ring ("Anillo técnico") below the control cab
    const ringY = shaftBaseY + shaftH;
    const subCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 0.82, 0.56, 24), concreteRibMat);
    subCollar.scale.set(1.12, 1, 0.98);
    subCollar.position.y = ringY + 0.28;
    subCollar.castShadow = true;
    group.add(subCollar);

    const techDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.50, 0.44, 24), louverMat);
    techDrum.scale.set(1.12, 1, 0.98);
    techDrum.position.y = ringY + 0.74;
    techDrum.castShadow = true;
    group.add(techDrum);

    const techLip = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.60, 0.14, 24), precastWhiteMat);
    techLip.scale.set(1.12, 1, 0.98);
    techLip.position.y = ringY + 1.02;
    group.add(techLip);

    // 5. Structural flared support struts + Perimeter Maintenance Catwalk Deck
    const cabBaseY = ringY + 1.09;
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.64, 0.14), metalMat);
      strut.position.set(Math.cos(a) * 1.48, cabBaseY - 0.18, Math.sin(a) * 1.32);
      strut.rotation.y = -a;
      strut.rotation.z = -0.52;
      group.add(strut);
    }

    const catwalkDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 1.82, 0.14, 16), precastWhiteMat);
    catwalkDeck.position.y = cabBaseY + 0.06;
    catwalkDeck.castShadow = true;
    group.add(catwalkDeck);

    // Perimeter catwalk safety handrail posts + ring
    const railRing = new THREE.Mesh(new THREE.TorusGeometry(2.06, 0.032, 6, 24), metalMat);
    railRing.rotation.x = Math.PI / 2;
    railRing.position.y = cabBaseY + 0.34;
    group.add(railRing);

    for (let p = 0; p < 12; p++) {
      const a = (p / 12) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), metalMat);
      post.position.set(Math.cos(a) * 2.06, cabBaseY + 0.2, Math.sin(a) * 2.06);
      group.add(post);
    }

    // 6. Iconic Outward-Canted 12-Sided Panoramic Glass Cab ("Fanal") with Mullions & Lit ATC Interior
    const cabCore = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.32, 0.72, 12), warmCabMat);
    cabCore.position.y = cabBaseY + 0.48;
    group.add(cabCore);

    const cabGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.96, 1.60, 0.88, 12), glassMat);
    cabGlass.position.y = cabBaseY + 0.56;
    group.add(cabGlass);

    for (let m = 0; m < 12; m++) {
      const a = (m / 12) * Math.PI * 2;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.90, 0.08), darkTrimMat);
      mullion.position.set(Math.cos(a) * 1.77, cabBaseY + 0.56, Math.sin(a) * 1.77);
      mullion.rotation.y = -a;
      mullion.rotation.z = -0.22;
      group.add(mullion);
    }

    // 7. Signature Broad Flat-Brimmed Overhanging Sunshade Canopy ("Visera") + Penthouse
    const roofY = cabBaseY + 1.02;
    const sunshadeCanopy = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 2.18, 0.18, 16), precastWhiteMat);
    sunshadeCanopy.position.y = roofY + 0.09;
    sunshadeCanopy.castShadow = true;
    group.add(sunshadeCanopy);

    const roofFascia = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.07, 16), darkTrimMat);
    roofFascia.position.y = roofY + 0.14;
    group.add(roofFascia);

    const penthouse = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.28, 12), concreteRibMat);
    penthouse.position.y = roofY + 0.30;
    group.add(penthouse);

    // Twin communication masts & red beacons
    for (const side of [-0.72, 0.72]) {
      const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.95, 6), metalMat);
      whip.position.set(side, roofY + 0.76, -0.45);
      group.add(whip);
    }

    const radarSpinner = new THREE.Group();
    radarSpinner.position.y = roofY + 0.62;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.54, 8), metalMat);
    radarSpinner.add(mast);

    const radarBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.24, 0.20),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.5 }),
    );
    radarBar.position.y = 0.32;
    radarSpinner.add(radarBar);
    group.add(radarSpinner);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), beaconMat);
    beacon.position.set(0, roofY + 1.12, 0);
    group.add(beacon);

    return { group, radarSpinner, beacon };
  }

  // Classic Barajas Torre Sur (T1-T2-T3, ~50 m): octagonal fluted concrete shaft + mushroom equipment ring
  const baseBldg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.25, 4.2), precastWhiteMat);
  baseBldg.position.y = 0.625;
  baseBldg.castShadow = true;
  baseBldg.receiveShadow = true;
  group.add(baseBldg);

  const shaftH = Math.max(2.0, heightUnits - 1.9);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, shaftH, 8), concreteRibMat);
  shaft.position.y = 1.25 + shaftH / 2;
  shaft.castShadow = true;
  group.add(shaft);

  const collarY = 1.25 + shaftH;
  const subCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 0.72, 0.65, 8), precastWhiteMat);
  subCollar.position.y = collarY + 0.325;
  subCollar.castShadow = true;
  group.add(subCollar);

  const equipBand = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.44, 0.38, 12), louverMat);
  equipBand.position.y = collarY + 0.80;
  group.add(equipBand);

  const cabDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.54, 0.14, 12), precastWhiteMat);
  cabDeck.position.y = collarY + 1.06;
  group.add(cabDeck);

  const cabCore = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.08, 0.72, 8), warmCabMat);
  cabCore.position.y = collarY + 1.46;
  group.add(cabCore);

  const cabGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.28, 0.84, 8), glassMat);
  cabGlass.position.y = collarY + 1.52;
  group.add(cabGlass);

  for (let m = 0; m < 8; m++) {
    const a = (m / 8) * Math.PI * 2;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.86, 0.08), darkTrimMat);
    mullion.position.set(Math.cos(a) * 1.42, collarY + 1.52, Math.sin(a) * 1.42);
    mullion.rotation.y = -a;
    mullion.rotation.z = -0.22;
    group.add(mullion);
  }

  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.76, 0.18, 12), precastWhiteMat);
  roof.position.y = collarY + 2.02;
  roof.castShadow = true;
  group.add(roof);

  const radarSpinner = new THREE.Group();
  radarSpinner.position.y = collarY + 2.38;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.5, 8), metalMat);
  radarSpinner.add(mast);

  const radarBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.22, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.5 }),
  );
  radarBar.position.y = 0.28;
  radarSpinner.add(radarBar);
  group.add(radarSpinner);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), beaconMat);
  beacon.position.set(0, collarY + 2.82, 0);
  group.add(beacon);

  return { group, radarSpinner, beacon };
}

export function buildBarajasAirport(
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

  // 0. Atmospheric Sky Dome (Dramatic gradient, golden-orange sunset glow & night starfield)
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

  // 1. Castilian Plateau Terrain with Multi-Scale Micro-Detail & Normal Map (Zero Blur at Close Zoom)
  const terrainTex = createTerrainTexture(maxAnisotropy, quality, maxTexSize);
  disposables.push(terrainTex);

  let terrainDetailTex: THREE.CanvasTexture | null = null;
  let terrainNormalTex: THREE.CanvasTexture | null = null;
  if (quality !== 'low') {
    terrainDetailTex = createTerrainMicroDetailTexture(maxAnisotropy, quality, maxTexSize);
    terrainNormalTex = createTerrainNormalTexture(maxAnisotropy, quality, maxTexSize);
    disposables.push(terrainDetailTex, terrainNormalTex);
  }

  const terrainSegs = quality === 'high' ? 144 : quality === 'low' ? 64 : 96;
  const terrainGeo = new THREE.CircleGeometry(5600, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  if (terrainNormalTex) {
    terrainGeo.computeTangents();
  }

  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    ...(terrainNormalTex
      ? {
          normalMap: terrainNormalTex,
          normalScale: new THREE.Vector2(quality === 'high' ? 1.25 : 0.75, quality === 'high' ? 1.25 : 0.75),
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
    const detailBlend = quality === 'high' ? 0.78 : 0.55;
    terrainMat.customProgramCacheKey = () => `barajas-terrain-${quality}`;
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
  terrain.position.y = 0;
  terrain.receiveShadow = true;
  terrain.renderOrder = 0;
  terrain.userData.isGroundLayer = true;
  root.add(terrain);
  disposables.push(terrainGeo, terrainMat);

  // 1b. Dedicated High-Resolution Barajas Airfield Infield Turf Polygon (between runways & terminals)
  const infieldTex = createAirfieldInfieldTexture(maxAnisotropy, quality, maxTexSize);
  disposables.push(infieldTex);
  const airfieldBoundaryLatLon: Array<[number, number]> = [
    [40.537, -3.588],
    [40.538, -3.552],
    [40.502, -3.548],
    [40.471, -3.524],
    [40.451, -3.542],
    [40.454, -3.582],
    [40.486, -3.602],
  ];
  const infieldShape = buildPolygonShape(airfieldBoundaryLatLon);
  const infieldGeo = new THREE.ShapeGeometry(infieldShape);
  infieldGeo.rotateX(-Math.PI / 2);
  const infieldPos = infieldGeo.attributes.position;
  const infieldUv = infieldGeo.attributes.uv;
  for (let i = 0; i < infieldPos.count; i++) {
    infieldUv.setXY(i, (infieldPos.getX(i) + 300) / 560, (infieldPos.getZ(i) + 300) / 560);
  }
  infieldUv.needsUpdate = true;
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
  infieldMesh.position.y = 0.015;
  infieldMesh.receiveShadow = true;
  infieldMesh.renderOrder = 1;
  infieldMesh.userData.isGroundLayer = true;
  root.add(infieldMesh);
  disposables.push(infieldGeo, infieldMat);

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

  // 2. Paracuellos de Jarama Eastern Ridge
  const ridgePos = latLonToXZ(40.505, -3.505);
  const ridgeGeo = new THREE.BoxGeometry(110, 8.5, 420);
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x242d24, roughness: 0.95 });
  const ridgeMesh = new THREE.Mesh(ridgeGeo, ridgeMat);
  ridgeMesh.position.set(ridgePos.x, 3.8, ridgePos.z);
  ridgeMesh.rotation.y = 0.14;
  ridgeMesh.receiveShadow = true;
  root.add(ridgeMesh);
  disposables.push(ridgeGeo, ridgeMat);

  // 3. Jarama River East of the Runways
  const riverPoints = [
    latLonToXZ(40.585, -3.52),
    latLonToXZ(40.535, -3.532),
    latLonToXZ(40.505, -3.528),
    latLonToXZ(40.478, -3.516),
    latLonToXZ(40.445, -3.508),
    latLonToXZ(40.395, -3.518),
  ].map((p) => new THREE.Vector3(p.x, 0.025, p.z));
  const riverCurve = new THREE.CatmullRomCurve3(riverPoints);
  const riverGeo = new THREE.TubeGeometry(riverCurve, 72, 4.6, 6, false);
  riverGeo.scale(1, 0.03, 1);
  const riverMat = new THREE.MeshStandardMaterial({
    color: 0x163c54,
    roughness: 0.16,
    metalness: 0.58,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.renderOrder = 2;
  riverMesh.userData.isGroundLayer = true;
  root.add(riverMesh);
  disposables.push(riverGeo, riverMat);

  // 4. Highway Network (M-12, M-14, M-11, A-2, R-2) with Shoulder + Core Layers (Zero Intersection Flicker!)
  const roadTex = createRoadTexture(maxAnisotropy, quality, maxTexSize);
  disposables.push(roadTex);
  const roadShoulderMat = new THREE.MeshStandardMaterial({
    color: 0x191e26,
    roughness: 0.88,
    metalness: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.85,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  disposables.push(roadShoulderMat, roadMat);

  const highwayChains: Array<{ pts: Array<[number, number]>; width: number }> = [
    // M-12 North-South axis west of T4 and T1-T3
    {
      pts: [
        [40.555, -3.625],
        [40.495, -3.604],
        [40.472, -3.606],
        [40.453, -3.605],
      ],
      width: 3.8,
    },
    // M-14 Terminal T1-T3 main highway approach to A-2
    {
      pts: [
        [40.4632, -3.5762],
        [40.4582, -3.5855],
        [40.453, -3.605],
        [40.448, -3.655],
      ],
      width: 3.5,
    },
    // A-2 Southern corridor (stays south of runways)
    {
      pts: [
        [40.446, -3.68],
        [40.447, -3.58],
        [40.451, -3.48],
      ],
      width: 4.4,
    },
    // M-11 West approach to T4 Entrance Roundabout
    {
      pts: [
        [40.4915, -3.5968],
        [40.483, -3.68],
      ],
      width: 3.4,
    },
    // R-2 / M-50 North perimeter corridor
    {
      pts: [
        [40.548, -3.62],
        [40.558, -3.52],
      ],
      width: 3.6,
    },
    // T4 Landside Forecourt Road (between P4 Parking and T4 Viaduct) & Entrance Loop
    {
      pts: [
        [40.495, -3.604],
        [40.4915, -3.5968],
        [40.4945, -3.5948],
        [40.4946, -3.5941],
        [40.4882, -3.5941],
        [40.4882, -3.5957],
        [40.4915, -3.5968],
      ],
      width: 2.3,
    },
    // T4 Parking P4 West Perimeter Loop & Connector to M-12 South
    {
      pts: [
        [40.4945, -3.5948],
        [40.4945, -3.5958],
        [40.4882, -3.5957],
        [40.476, -3.596],
        [40.466, -3.59],
        [40.4632, -3.5762],
      ],
      width: 2.2,
    },
    // Pabellón de Estado & Aviación Ejecutiva (PE) Access Road
    {
      pts: [
        [40.4945, -3.5958],
        [40.4998, -3.5942],
        [40.5008, -3.5892],
        [40.498, -3.5892],
      ],
      width: 1.9,
    },
    // Terminals T1 · T2 · T3 Curb Boulevard (passes under T2 skybridges & services Zona Industrial Hangars)
    {
      pts: [
        [40.4632, -3.5762],
        [40.4618, -3.5748],
        [40.4658, -3.5724],
        [40.4686, -3.5721],
        [40.4718, -3.5724],
        [40.4742, -3.575],
        [40.4785, -3.5785],
        [40.4818, -3.5802],
      ],
      width: 2.4,
    },
    // Parking P2 West Access Loop
    {
      pts: [
        [40.4658, -3.5724],
        [40.466, -3.574],
        [40.4695, -3.5738],
        [40.4705, -3.5722],
      ],
      width: 1.85,
    },
    // Centro de Carga Aérea & Globalia Hangars Access Corridor
    {
      pts: [
        [40.453, -3.605],
        [40.454, -3.572],
        [40.4565, -3.57],
      ],
      width: 2.3,
    },
    {
      pts: [
        [40.454, -3.572],
        [40.4548, -3.562],
        [40.4565, -3.5605],
      ],
      width: 2.1,
    },
    // Carretera de La Muñoza (East MRO Access Road serving Iberia La Muñoza Hangars)
    {
      pts: [
        [40.451, -3.528],
        [40.459, -3.53],
        [40.465, -3.5325],
        [40.467, -3.5355],
      ],
      width: 2.3,
    },
  ];
  const roadShoulderSpecs: PolylineRibbonSpec[] = [];
  const roadCoreSpecs: PolylineRibbonSpec[] = [];
  for (const chain of highwayChains) {
    const pts = latLonPtsToXZ(chain.pts);
    roadShoulderSpecs.push({
      pts,
      halfWidth: chain.width * 0.56,
      y: 0.038,
      addCaps: true,
      uvRepeatLength: 18,
    });
    roadCoreSpecs.push({
      pts,
      halfWidth: chain.width * 0.5,
      y: 0.042,
      addCaps: true,
      uvRepeatLength: 18,
    });
  }
  const roadShoulderGeo = buildMergedPolylineRibbon(roadShoulderSpecs);
  const roadShoulderMesh = new THREE.Mesh(roadShoulderGeo, roadShoulderMat);
  roadShoulderMesh.receiveShadow = true;
  roadShoulderMesh.renderOrder = 3;
  roadShoulderMesh.userData.isGroundLayer = true;
  root.add(roadShoulderMesh);

  const roadCoreGeo = buildMergedPolylineRibbon(roadCoreSpecs);
  const roadCoreMesh = new THREE.Mesh(roadCoreGeo, roadMat);
  roadCoreMesh.receiveShadow = true;
  roadCoreMesh.renderOrder = 3;
  roadCoreMesh.userData.isGroundLayer = true;
  root.add(roadCoreMesh);
  disposables.push(roadShoulderGeo, roadCoreGeo);

  // Landscaped Terminal Access Roundabouts ("Glorietas") & Boulevard Streetlight Masts
  const roundaboutIslandMat = new THREE.MeshStandardMaterial({ color: 0x2f4328, roughness: 0.92 });
  const roundaboutCurbMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 });
  const streetLampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const streetLampPoleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  nightEmissiveMaterials.push(streetLampHeadMat);
  disposables.push(roundaboutIslandMat, roundaboutCurbMat, streetLampHeadMat, streetLampPoleMat);

  for (const [rlat, rlon, rad] of [
    [40.4915, -3.5968, 3.2], // Glorieta Acceso T4
    [40.4632, -3.5762, 3.0], // Glorieta Acceso T1-T2
    [40.4582, -3.5855, 3.1], // Glorieta M-14 / Carga
  ]) {
    const rp = latLonToXZ(rlat, rlon);
    const roadRing = new THREE.Mesh(new THREE.RingGeometry(rad * 0.56, rad, 28), roadShoulderMat);
    roadRing.rotation.x = -Math.PI / 2;
    roadRing.position.set(rp.x, 0.045, rp.z);
    roadRing.renderOrder = 3;
    roadRing.userData.isGroundLayer = true;
    const curb = new THREE.Mesh(new THREE.RingGeometry(rad * 0.48, rad * 0.56, 28), roundaboutCurbMat);
    curb.rotation.x = -Math.PI / 2;
    curb.position.set(rp.x, 0.048, rp.z);
    curb.renderOrder = 3;
    curb.userData.isGroundLayer = true;
    const island = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.48, 24), roundaboutIslandMat);
    island.rotation.x = -Math.PI / 2;
    island.position.set(rp.x, 0.05, rp.z);
    island.renderOrder = 3;
    island.userData.isGroundLayer = true;
    root.add(roadRing, curb, island);
  }

  const lampSpots: Array<{ x: number; z: number }> = [];
  for (const chain of highwayChains.slice(5)) {
    const pts = latLonPtsToXZ(chain.pts);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      const steps = Math.max(1, Math.floor(segLen / 9.5));
      const px = (-dz / (segLen || 1)) * (chain.width * 0.62);
      const pz = (dx / (segLen || 1)) * (chain.width * 0.62);
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const side = s % 2 === 0 ? 1 : -1;
        lampSpots.push({ x: a.x + dx * t + px * side, z: a.z + dz * t + pz * side });
      }
    }
  }
  if (lampSpots.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.95, 6);
    const bulbGeo = new THREE.BoxGeometry(0.24, 0.07, 0.14);
    const poleInst = new THREE.InstancedMesh(poleGeo, streetLampPoleMat, lampSpots.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, streetLampHeadMat, lampSpots.length);
    const lDummy = new THREE.Object3D();
    lampSpots.forEach((lp, idx) => {
      lDummy.position.set(lp.x, 0.48, lp.z);
      lDummy.rotation.set(0, 0, 0);
      lDummy.updateMatrix();
      poleInst.setMatrixAt(idx, lDummy.matrix);
      lDummy.position.set(lp.x, 0.98, lp.z);
      lDummy.updateMatrix();
      bulbInst.setMatrixAt(idx, lDummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    root.add(poleInst, bulbInst);
    disposables.push(poleGeo, bulbGeo);
  }

  const m12BridgePos = latLonToXZ(40.492, -3.604);
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.6 });
  const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.48, 8.2, 10), pylonMat);
  pylon.position.set(m12BridgePos.x, 4.1, m12BridgePos.z);
  pylon.rotation.z = -0.2;
  pylon.castShadow = true;
  root.add(pylon);
  disposables.push(pylon.geometry, pylonMat);

  const cablePts: THREE.Vector3[] = [];
  const pylonTop = new THREE.Vector3(m12BridgePos.x + 1.5, 7.9, m12BridgePos.z);
  for (let c = -5; c <= 5; c++) {
    if (c === 0) continue;
    cablePts.push(pylonTop, new THREE.Vector3(m12BridgePos.x + c * 0.4, 0.15, m12BridgePos.z + c * 2.1));
  }
  const cableGeo = new THREE.BufferGeometry().setFromPoints(cablePts);
  const cableMat = new THREE.LineBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.72 });
  root.add(new THREE.LineSegments(cableGeo, cableMat));
  disposables.push(cableGeo, cableMat);

  // 5. Madrid Skyline (Cuatro Torres + Caleido)
  const skylineWindowMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x93c5fd,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.8,
  });
  nightEmissiveMaterials.push(skylineWindowMat);
  disposables.push(skylineWindowMat);

  const ctbaBase = latLonToXZ(40.4775, -3.688);
  const ctbaGroup = new THREE.Group();
  ctbaGroup.position.set(ctbaBase.x, 0, ctbaBase.z);
  for (const t of [
    { dz: -32, h: 25.0, w: 5.0 },
    { dz: -10, h: 24.8, w: 4.8 },
    { dz: 12, h: 23.6, w: 4.8 },
    { dz: 34, h: 22.4, w: 5.2 },
    { dz: 56, h: 19.5, w: 5.5 },
  ]) {
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w), skylineWindowMat);
    tMesh.position.set(0, t.h / 2, t.dz);
    ctbaGroup.add(tMesh);
  }
  root.add(ctbaGroup);
  landmarks.push({
    id: 'madrid-ctba',
    label: 'Madrid · Cuatro Torres',
    x: ctbaBase.x,
    y: 28,
    z: ctbaBase.z,
    category: 'city',
  });

  // 6. Surrounding Urban Districts (InstancedMesh)
  const urbanGeo = new THREE.BoxGeometry(1, 1, 1);
  const urbanMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.1 });
  const urbanZones = [
    { lat: 40.474, lon: -3.583, count: 85, spreadX: 65, spreadZ: 55, baseY: 0, maxH: 2.6 },
    { lat: 40.486, lon: -3.628, count: 110, spreadX: 115, spreadZ: 130, baseY: 0, maxH: 4.5 },
    { lat: 40.505, lon: -3.505, count: 75, spreadX: 70, spreadZ: 170, baseY: 8.0, maxH: 2.2 },
    { lat: 40.542, lon: -3.628, count: 95, spreadX: 120, spreadZ: 90, baseY: 0, maxH: 4.2 },
    { lat: 40.445, lon: -3.575, count: 70, spreadX: 95, spreadZ: 45, baseY: 0, maxH: 3.0 },
  ];
  const totalUrban = urbanZones.reduce((acc, z) => acc + z.count, 0);
  const urbanInst = new THREE.InstancedMesh(urbanGeo, urbanMat, totalUrban);
  const uDummy = new THREE.Object3D();
  const uColor = new THREE.Color();
  let uIdx = 0;
  for (const zone of urbanZones) {
    const center = latLonToXZ(zone.lat, zone.lon);
    for (let i = 0; i < zone.count; i++) {
      const seed1 = Math.sin((uIdx + 1) * 12.9898) * 43758.5453;
      const seed2 = Math.sin((uIdx + 1) * 78.233) * 43758.5453;
      const rx = (seed1 - Math.floor(seed1) - 0.5) * zone.spreadX;
      const rz = (seed2 - Math.floor(seed2) - 0.5) * zone.spreadZ;
      const h = 1.0 + ((seed1 * 7) % 1) * zone.maxH;
      const w = 2.6 + ((seed2 * 5) % 1) * 3.8;
      const d = 2.6 + ((seed1 * 3) % 1) * 3.8;
      uDummy.position.set(center.x + rx, zone.baseY + h / 2, center.z + rz);
      uDummy.scale.set(w, h, d);
      uDummy.rotation.y = ((seed1 * 11) % 1) * 0.4;
      uDummy.updateMatrix();
      urbanInst.setMatrixAt(uIdx, uDummy.matrix);
      const shade = 0.24 + ((seed2 * 13) % 1) * 0.16;
      uColor.setRGB(shade, shade * 1.04, shade * 1.12);
      urbanInst.setColorAt(uIdx, uColor);
      uIdx++;
    }
  }
  urbanInst.instanceMatrix.needsUpdate = true;
  if (urbanInst.instanceColor) urbanInst.instanceColor.needsUpdate = true;
  urbanInst.computeBoundingSphere();
  root.add(urbanInst);
  disposables.push(urbanGeo, urbanMat);

  const paracuellosPos = latLonToXZ(40.505, -3.505);
  landmarks.push({
    id: 'paracuellos',
    label: 'Paracuellos de Jarama',
    x: paracuellosPos.x,
    y: 13,
    z: paracuellosPos.z,
    category: 'city',
  });

  // 7. Landscaped Boulevard Trees, Perimeter Pine/Olive Groves & Ornamental Shrubs
  // Precompute dense airside exclusion points so NO vegetation ever intrudes on runways, taxiways, or aprons
  const exclusionPts: Array<{ x: number; z: number; minDistSq: number }> = [];
  for (const twy of BARAJAS_TAXIWAYS) {
    for (let i = 0; i < twy.p.length; i += Math.max(1, Math.floor(twy.p.length / 4))) {
      const p = latLonToXZ(twy.p[i][0], twy.p[i][1]);
      exclusionPts.push({ x: p.x, z: p.z, minDistSq: 10 * 10 });
    }
  }
  for (const poly of BARAJAS_APRONS) {
    for (let i = 0; i < poly.length; i += Math.max(1, Math.floor(poly.length / 8))) {
      const p = latLonToXZ(poly[i][0], poly[i][1]);
      exclusionPts.push({ x: p.x, z: p.z, minDistSq: 12 * 12 });
    }
  }
  for (const rwy of BARAJAS_RUNWAYS) {
    const a = latLonToXZ(rwy.startLat, rwy.startLon);
    const b = latLonToXZ(rwy.endLat, rwy.endLon);
    for (let s = -2; s <= 18; s++) {
      const t = s / 16;
      exclusionPts.push({
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        minDistSq: 26 * 26,
      });
    }
  }
  const isClearLandscaping = (x: number, z: number): boolean => {
    for (let i = 0; i < exclusionPts.length; i++) {
      const ep = exclusionPts[i];
      const dx = x - ep.x;
      const dz = z - ep.z;
      if (dx * dx + dz * dz < ep.minDistSq) return false;
    }
    return true;
  };

  const vegMult = quality === 'high' ? 1.85 : quality === 'low' ? 0.5 : 1.0;

  // Deterministic pseudo-random helper
  const hash01 = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  const pineSpots: Array<{ x: number; z: number; scale: number; rot: number; tint: number }> = [];
  const broadleafSpots: Array<{ x: number; z: number; scale: number; rot: number; tint: number }> = [];
  const shrubSpots: Array<{ x: number; z: number; sx: number; sy: number; sz: number; rot: number; hue: number }> = [];

  // (a) Valdebebas Park, Jarama Riverbank & Paracuellos perimeter groves
  const perimeterCount = Math.round(320 * vegMult);
  const treeCenterValde = latLonToXZ(40.488, -3.612);
  const treeCenterJarama = latLonToXZ(40.485, -3.523);
  const treeCenterNorth = latLonToXZ(40.532, -3.606);
  for (let i = 0; i < perimeterCount; i++) {
    const f1 = hash01(i * 3 + 1);
    const f2 = hash01(i * 3 + 2);
    const f3 = hash01(i * 3 + 3);
    const base =
      i % 3 === 0 ? treeCenterValde : i % 3 === 1 ? treeCenterJarama : treeCenterNorth;
    const tx = base.x + (f1 - 0.5) * 95;
    const tz = base.z + (f2 - 0.5) * 440;
    if (!isClearLandscaping(tx, tz)) continue;
    const scale = 0.72 + f3 * 0.58;
    if (i % 2 === 0) {
      pineSpots.push({ x: tx, z: tz, scale, rot: f1 * Math.PI * 2, tint: f3 });
    } else {
      broadleafSpots.push({ x: tx, z: tz, scale, rot: f2 * Math.PI * 2, tint: f3 });
    }
  }

  // (b) Terminal T4 West boulevard (between processor & parking modules) + T4 approach medians
  const boulevardTreeCount = Math.round(70 * vegMult);
  for (let i = 0; i < boulevardTreeCount; i++) {
    const f1 = hash01(900 + i * 2);
    const f2 = hash01(901 + i * 2);
    const tx = -230.2 + (f1 - 0.5) * 3.0;
    const tz = -59 + (i / Math.max(1, boulevardTreeCount - 1)) * 45;
    if (!isClearLandscaping(tx, tz)) continue;
    broadleafSpots.push({ x: tx, z: tz, scale: 0.48 + f2 * 0.24, rot: f1 * Math.PI, tint: f2 });
  }

  // (c) Terminal T1-T2-T3 landside forecourt & Parking P2 landscaped avenues
  const t123TreeCount = Math.round(55 * vegMult);
  for (let i = 0; i < t123TreeCount; i++) {
    const f1 = hash01(1400 + i * 3);
    const f2 = hash01(1401 + i * 3);
    const tx = -45.5 + (f1 - 0.5) * 6.5;
    const tz = 190 + (i / Math.max(1, t123TreeCount - 1)) * 98;
    if (!isClearLandscaping(tx, tz)) continue;
    if (i % 3 === 0) {
      pineSpots.push({ x: tx, z: tz, scale: 0.45 + f2 * 0.22, rot: f1 * Math.PI, tint: f2 });
    } else {
      broadleafSpots.push({ x: tx, z: tz, scale: 0.46 + f2 * 0.24, rot: f1 * Math.PI, tint: f2 });
    }
  }

  // (d) Ornamental landscaped shrubs & hedges along T4, T1/T2/T3 landside, and road medians
  const shrubClusters = [
    { minX: -231.5, maxX: -228.5, minZ: -60, maxZ: -14, count: Math.round(130 * vegMult) },
    { minX: -242.5, maxX: -240.0, minZ: -60, maxZ: -12, count: Math.round(80 * vegMult) },
    { minX: -48.5, maxX: -42.5, minZ: 185, maxZ: 288, count: Math.round(120 * vegMult) },
    { minX: -66.0, maxX: -54.0, minZ: 245, maxZ: 292, count: Math.round(70 * vegMult) },
    { minX: -19.0, maxX: -13.0, minZ: -95, maxZ: -45, count: Math.round(45 * vegMult) },
  ];
  let shSeed = 2200;
  for (const cl of shrubClusters) {
    for (let i = 0; i < cl.count; i++) {
      const f1 = hash01(shSeed++);
      const f2 = hash01(shSeed++);
      const f3 = hash01(shSeed++);
      const sxp = cl.minX + f1 * (cl.maxX - cl.minX);
      const szp = cl.minZ + f2 * (cl.maxZ - cl.minZ);
      if (!isClearLandscaping(sxp, szp)) continue;
      shrubSpots.push({
        x: sxp,
        z: szp,
        sx: 0.42 + f3 * 0.36,
        sy: 0.28 + f1 * 0.22,
        sz: 0.42 + f2 * 0.36,
        rot: f1 * Math.PI * 2,
        hue: f3,
      });
    }
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92, metalness: 0.02 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
  disposables.push(trunkMat, foliageMat);

  if (pineSpots.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.11, 0.19, 1.0, 6);
    const pLowGeo = new THREE.ConeGeometry(0.88, 1.45, 7);
    const pTopGeo = new THREE.ConeGeometry(0.62, 1.25, 7);
    const pTrunkInst = new THREE.InstancedMesh(pTrunkGeo, trunkMat, pineSpots.length);
    const pLowInst = new THREE.InstancedMesh(pLowGeo, foliageMat, pineSpots.length);
    const pTopInst = new THREE.InstancedMesh(pTopGeo, foliageMat, pineSpots.length);

    pineSpots.forEach((p, idx) => {
      uDummy.position.set(p.x, 0.5 * p.scale, p.z);
      uDummy.scale.set(p.scale, p.scale, p.scale);
      uDummy.rotation.set(0, p.rot, 0);
      uDummy.updateMatrix();
      pTrunkInst.setMatrixAt(idx, uDummy.matrix);

      uDummy.position.set(p.x, 1.32 * p.scale, p.z);
      uDummy.updateMatrix();
      pLowInst.setMatrixAt(idx, uDummy.matrix);

      uDummy.position.set(p.x, 2.02 * p.scale, p.z);
      uDummy.updateMatrix();
      pTopInst.setMatrixAt(idx, uDummy.matrix);

      uColor.setHSL(0.30 + p.tint * 0.05, 0.36, 0.17 + p.tint * 0.07);
      pLowInst.setColorAt(idx, uColor);
      uColor.offsetHSL(0, 0.02, 0.03);
      pTopInst.setColorAt(idx, uColor);
    });

    for (const inst of [pTrunkInst, pLowInst, pTopInst]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = quality !== 'low';
      inst.computeBoundingSphere();
      root.add(inst);
    }
    disposables.push(pTrunkGeo, pLowGeo, pTopGeo);
  }

  if (broadleafSpots.length > 0) {
    const bTrunkGeo = new THREE.CylinderGeometry(0.1, 0.17, 0.9, 6);
    const bCrownGeo = new THREE.IcosahedronGeometry(0.78, 1);
    bCrownGeo.scale(1.12, 0.78, 1.05);
    const bTrunkInst = new THREE.InstancedMesh(bTrunkGeo, trunkMat, broadleafSpots.length);
    const bCrownInst = new THREE.InstancedMesh(bCrownGeo, foliageMat, broadleafSpots.length);

    broadleafSpots.forEach((b, idx) => {
      uDummy.position.set(b.x, 0.45 * b.scale, b.z);
      uDummy.scale.set(b.scale, b.scale, b.scale);
      uDummy.rotation.set(0, b.rot, 0);
      uDummy.updateMatrix();
      bTrunkInst.setMatrixAt(idx, uDummy.matrix);

      uDummy.position.set(b.x, 1.25 * b.scale, b.z);
      uDummy.updateMatrix();
      bCrownInst.setMatrixAt(idx, uDummy.matrix);

      uColor.setHSL(0.26 + b.tint * 0.06, 0.34, 0.21 + b.tint * 0.08);
      bCrownInst.setColorAt(idx, uColor);
    });

    for (const inst of [bTrunkInst, bCrownInst]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = quality !== 'low';
      inst.computeBoundingSphere();
      root.add(inst);
    }
    disposables.push(bTrunkGeo, bCrownGeo);
  }

  if (shrubSpots.length > 0) {
    const shrubGeo = new THREE.DodecahedronGeometry(0.48, 1);
    const shrubInst = new THREE.InstancedMesh(shrubGeo, foliageMat, shrubSpots.length);
    shrubSpots.forEach((sh, idx) => {
      uDummy.position.set(sh.x, 0.48 * sh.sy, sh.z);
      uDummy.scale.set(sh.sx, sh.sy, sh.sz);
      uDummy.rotation.set(0, sh.rot, 0);
      uDummy.updateMatrix();
      shrubInst.setMatrixAt(idx, uDummy.matrix);

      uColor.setHSL(0.27 + sh.hue * 0.08, 0.42, 0.22 + sh.hue * 0.09);
      shrubInst.setColorAt(idx, uColor);
    });
    shrubInst.instanceMatrix.needsUpdate = true;
    if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
    shrubInst.computeBoundingSphere();
    root.add(shrubInst);
    disposables.push(shrubGeo);
  }

  // 8. Shared Airfield Materials (Ordered depthWrite:false ground stack eliminates 100% of Z-fighting!)
  const apronTex = createApronTexture(maxAnisotropy, quality, maxTexSize);
  const taxiwayTex = createTaxiwayTexture(maxAnisotropy, quality, maxTexSize);
  const taxiCoreTex = createTaxiwayCoreTexture(maxAnisotropy, quality, maxTexSize);
  disposables.push(apronTex, taxiwayTex, taxiCoreTex);

  const apronMat = new THREE.MeshStandardMaterial({
    map: apronTex,
    color: 0xcbd5e1,
    roughness: 0.84,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const taxiShoulderMat = new THREE.MeshStandardMaterial({
    map: taxiwayTex,
    roughness: 0.84,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const taxiCoreMat = new THREE.MeshStandardMaterial({
    map: taxiCoreTex,
    roughness: 0.84,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const centerlineBorderMat = new THREE.MeshBasicMaterial({
    color: 0x0b0f17,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const centerlineYellowMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const standLineMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.72, metalness: 0.08 });
  const terminalGlassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.14,
    metalness: 0.16,
    transparent: true,
    opacity: 0.64,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const warmInteriorMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.5,
  });
  nightEmissiveMaterials.push(warmInteriorMat);
  disposables.push(
    apronMat,
    taxiShoulderMat,
    taxiCoreMat,
    centerlineBorderMat,
    centerlineYellowMat,
    standLineMat,
    concreteMat,
    terminalGlassMaterial,
    warmInteriorMat,
  );

  // 9. ALL 24 Real Barajas Concrete Apron Polygons (merged into 1 draw call!)
  const apronGeos: THREE.BufferGeometry[] = [];
  for (const poly of BARAJAS_APRONS) {
    const shape = buildPolygonShape(poly);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / 16, pos.getZ(i) / 16);
    }
    uv.needsUpdate = true;
    apronGeos.push(geo);
  }
  const mergedApronGeo = mergeGeometries(apronGeos, false);
  apronGeos.forEach((g) => g.dispose());
  if (mergedApronGeo) {
    const apronMesh = new THREE.Mesh(mergedApronGeo, apronMat);
    apronMesh.position.y = 0.06;
    apronMesh.receiveShadow = true;
    apronMesh.renderOrder = 4;
    apronMesh.userData.isGroundLayer = true;
    root.add(apronMesh);
    disposables.push(mergedApronGeo);
  }

  // 10. ALL 756 Real Barajas Taxiways & Taxilanes (Two-pass Shoulder+Core prevents intersection edge striping & flicker!)
  const taxiShoulderSpecs: PolylineRibbonSpec[] = [];
  const taxiCoreSpecs: PolylineRibbonSpec[] = [];
  const taxiCenterBorderSpecs: PolylineRibbonSpec[] = [];
  const taxiCenterYellowSpecs: PolylineRibbonSpec[] = [];
  const standLineSpecs: PolylineRibbonSpec[] = [];

  const blueLightPositions: THREE.Vector3[] = [];
  const greenLightPositions: THREE.Vector3[] = [];
  const whiteLightPositions: THREE.Vector3[] = [];
  const redLightPositions: THREE.Vector3[] = [];
  const amberLightPositions: THREE.Vector3[] = [];

  const rwyGeometryCache = BARAJAS_RUNWAYS.map((rwy) => {
    const s = latLonToXZ(rwy.startLat, rwy.startLon);
    const e = latLonToXZ(rwy.endLat, rwy.endLon);
    const dx = e.x - s.x;
    const dz = e.z - s.z;
    const len = Math.hypot(dx, dz) || 1;
    const w = rwy.widthMeters / METERS_PER_UNIT;
    return {
      title: `${rwy.labelA}-${rwy.labelB}`,
      sx: s.x,
      sz: s.z,
      dirX: dx / len,
      dirZ: dz / len,
      len,
      halfW: w * 0.5,
      hasStartApproach: rwy.labelA === '18R' || rwy.labelA === '18L',
      hasEndApproach: rwy.labelB === '32R' || rwy.labelB === '32L',
    };
  });

  const isInsideRunwayArea = (x: number, z: number, padHalfW = 1.12): boolean => {
    for (const rg of rwyGeometryCache) {
      const vx = x - rg.sx;
      const vz = z - rg.sz;
      const along = vx * rg.dirX + vz * rg.dirZ;
      if (along < -1.5 || along > rg.len + 1.5) continue;
      const perpDist = Math.abs(-vx * rg.dirZ + vz * rg.dirX);
      if (perpDist < rg.halfW * padHalfW) return true;
    }
    return false;
  };

  for (const twy of BARAJAS_TAXIWAYS) {
    const pts = latLonPtsToXZ(twy.p);
    if (pts.length < 2) continue;

    // Clamp anomalous >30m OSM taxiway widths so taxiways never mimic overlapping 60m runways
    const effectiveWidthM = Math.min(twy.w, 30);
    const halfW = (effectiveWidthM / METERS_PER_UNIT) * 0.5;
    const isLane = twy.l === 1;
    taxiShoulderSpecs.push({ pts, halfWidth: halfW, y: 0.072, addCaps: true, uvRepeatLength: 14 });
    taxiCoreSpecs.push({ pts, halfWidth: halfW * 0.85, y: 0.076, addCaps: true, uvRepeatLength: 14 });
    taxiCenterBorderSpecs.push({ pts, halfWidth: isLane ? 0.052 : 0.075, y: 0.084, addCaps: true });
    taxiCenterYellowSpecs.push({ pts, halfWidth: isLane ? 0.028 : 0.042, y: 0.09, addCaps: true });

    // Sample taxiway centerline (green inset) and edge (blue stake) lights on main taxiways outside runways
    if (!isLane && twy.w <= 35) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1.2) continue;
        const perpX = (-dz / len) * (halfW * 0.96);
        const perpZ = (dx / len) * (halfW * 0.96);
        const steps = Math.max(1, Math.floor(len / 5.2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const cx = a.x + dx * t;
          const cz = a.z + dz * t;
          if (isInsideRunwayArea(cx, cz, 1.08)) continue;
          greenLightPositions.push(new THREE.Vector3(cx, 0.105, cz));
          if (s % 2 === 0) {
            const ex1 = cx + perpX;
            const ez1 = cz + perpZ;
            const ex2 = cx - perpX;
            const ez2 = cz - perpZ;
            if (!isInsideRunwayArea(ex1, ez1, 1.18)) {
              blueLightPositions.push(new THREE.Vector3(ex1, 0.115, ez1));
            }
            if (!isInsideRunwayArea(ex2, ez2, 1.18)) {
              blueLightPositions.push(new THREE.Vector3(ex2, 0.115, ez2));
            }
          }
        }
      }
    }
  }

  for (const st of BARAJAS_PARKING_STANDS) {
    const pts = latLonPtsToXZ(st.p);
    if (pts.length >= 2) {
      standLineSpecs.push({ pts, halfWidth: 0.038, y: 0.095, addCaps: true });
    }
  }

  const taxiShoulderGeo = buildMergedPolylineRibbon(taxiShoulderSpecs);
  const taxiShoulderMesh = new THREE.Mesh(taxiShoulderGeo, taxiShoulderMat);
  taxiShoulderMesh.receiveShadow = true;
  taxiShoulderMesh.renderOrder = 5;
  taxiShoulderMesh.userData.isGroundLayer = true;
  root.add(taxiShoulderMesh);
  disposables.push(taxiShoulderGeo);

  const taxiCoreGeo = buildMergedPolylineRibbon(taxiCoreSpecs);
  const taxiCoreMesh = new THREE.Mesh(taxiCoreGeo, taxiCoreMat);
  taxiCoreMesh.receiveShadow = true;
  taxiCoreMesh.renderOrder = 6;
  taxiCoreMesh.userData.isGroundLayer = true;
  root.add(taxiCoreMesh);
  disposables.push(taxiCoreGeo);

  const taxiBorderGeo = buildMergedPolylineRibbon(taxiCenterBorderSpecs);
  const taxiBorderMesh = new THREE.Mesh(taxiBorderGeo, centerlineBorderMat);
  taxiBorderMesh.renderOrder = 7;
  taxiBorderMesh.userData.isGroundLayer = true;
  root.add(taxiBorderMesh);
  disposables.push(taxiBorderGeo);

  const taxiYellowGeo = buildMergedPolylineRibbon(taxiCenterYellowSpecs);
  const taxiYellowMesh = new THREE.Mesh(taxiYellowGeo, centerlineYellowMat);
  taxiYellowMesh.renderOrder = 8;
  taxiYellowMesh.userData.isGroundLayer = true;
  root.add(taxiYellowMesh);
  disposables.push(taxiYellowGeo);

  const standLineGeo = buildMergedPolylineRibbon(standLineSpecs);
  const standLineMesh = new THREE.Mesh(standLineGeo, standLineMat);
  standLineMesh.renderOrder = 9;
  standLineMesh.userData.isGroundLayer = true;
  root.add(standLineMesh);
  disposables.push(standLineGeo);

  // 11. Build All 4 Official Barajas Runways + PAPI + ALS + ILS Arrays + Windsocks
  const papiMatWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.5 });
  const papiMatRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.8 });
  const papiBoxGeo = new THREE.BoxGeometry(0.45, 0.25, 0.45);
  const ilsRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
  const ilsWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const windsockMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.35 });
  disposables.push(papiMatWhite, papiMatRed, papiBoxGeo, ilsRedMat, ilsWhiteMat, windsockMat);

  for (const rwy of BARAJAS_RUNWAYS) {
    const start = latLonToXZ(rwy.startLat, rwy.startLon);
    const end = latLonToXZ(rwy.endLat, rwy.endLon);
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const lengthUnits = Math.hypot(dx, dz);
    const lengthMeters = lengthUnits * METERS_PER_UNIT;
    const widthUnits = rwy.widthMeters / METERS_PER_UNIT;
    const angle = Math.atan2(dx, dz);

    const dispStartRatio = (rwy.displacedStartMeters || 0) / lengthMeters;
    const dispEndRatio = (rwy.displacedEndMeters || 0) / lengthMeters;

    const rwyTex = createRunwayTexture(
      rwy.labelA,
      rwy.labelB,
      lengthUnits,
      dispStartRatio,
      dispEndRatio,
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

    landmarks.push({
      id: `rwy-${rwy.id}`,
      label: `Pista ${rwy.labelA}/${rwy.labelB}`,
      sublabel: `${Math.round(lengthMeters)} m`,
      x: (start.x + end.x) / 2,
      y: 2.5,
      z: (start.z + end.z) / 2,
      category: 'runway',
    });

    const dirX = dx / lengthUnits;
    const dirZ = dz / lengthUnits;
    const perpX = -dirZ;
    const perpZ = dirX;

    // PAPI 4-light indicators
    for (let p = 0; p < 4; p++) {
      const papiMesh = new THREE.Mesh(papiBoxGeo, p < 2 ? papiMatWhite : papiMatRed);
      papiMesh.position.set(
        end.x - dirX * (35 + dispEndRatio * lengthUnits) + perpX * (widthUnits * 0.72 + p * 0.9),
        0.18,
        end.z - dirZ * (35 + dispEndRatio * lengthUnits) + perpZ * (widthUnits * 0.72 + p * 0.9),
      );
      root.add(papiMesh);
    }

    // Runway edge & centerline lights
    const steps = Math.floor(lengthUnits / 8);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = start.x + dx * t;
      const cz = start.z + dz * t;
      const isLastSection = t < 0.14 || t > 0.86;
      const targetList = isLastSection ? amberLightPositions : whiteLightPositions;
      targetList.push(new THREE.Vector3(cx + perpX * (widthUnits * 0.46), 0.18, cz + perpZ * (widthUnits * 0.46)));
      targetList.push(new THREE.Vector3(cx - perpX * (widthUnits * 0.46), 0.18, cz - perpZ * (widthUnits * 0.46)));
      whiteLightPositions.push(new THREE.Vector3(cx, 0.14, cz));
    }

    for (let k = -3; k <= 3; k++) {
      const off = k * (widthUnits * 0.12);
      greenLightPositions.push(
        new THREE.Vector3(start.x + dx * dispStartRatio + perpX * off, 0.2, start.z + dz * dispStartRatio + perpZ * off),
      );
      redLightPositions.push(
        new THREE.Vector3(start.x + dx * (1 - dispEndRatio) + perpX * off, 0.2, start.z + dz * (1 - dispEndRatio) + perpZ * off),
      );
    }

    // ALS Approach Lighting Steel Gantries & ILS Localizers ONLY on outer perimeter landing thresholds
    // (18R/18L North ends and 32R/32L Southeast ends) so interior ends (36R/14L & 36L/14R) never overlap taxiways or adjacent runways!
    const hasStartApproach = rwy.labelA === '18R' || rwy.labelA === '18L';
    const hasEndApproach = rwy.labelB === '32R' || rwy.labelB === '32L';
    const approachEnds: Array<{ bx0: number; bz0: number; outX: number; outZ: number }> = [];
    if (hasStartApproach) {
      approachEnds.push({ bx0: start.x, bz0: start.z, outX: -dirX, outZ: -dirZ });
    }
    if (hasEndApproach) {
      approachEnds.push({ bx0: end.x, bz0: end.z, outX: dirX, outZ: dirZ });
    }

    const alsSteelMat = ilsWhiteMat;
    for (const appEnd of approachEnds) {
      for (let a = 1; a <= 9; a++) {
        const dist = a * 6.5;
        const bx = appEnd.bx0 + appEnd.outX * dist;
        const bz = appEnd.bz0 + appEnd.outZ * dist;
        whiteLightPositions.push(new THREE.Vector3(bx, 0.32, bz));
        const barW = a === 4 || a === 7 ? 5.2 : 1.6;
        const crossbar = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.07, 0.09), alsSteelMat);
        crossbar.position.set(bx, 0.22, bz);
        crossbar.rotation.y = angle;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.07), alsSteelMat);
        legL.position.set(bx + perpX * (barW * 0.42), 0.11, bz + perpZ * (barW * 0.42));
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.07), alsSteelMat);
        legR.position.set(bx - perpX * (barW * 0.42), 0.11, bz - perpZ * (barW * 0.42));
        root.add(crossbar, legL, legR);
        if (a === 4 || a === 7) {
          for (let b = -2; b <= 2; b++) {
            if (b === 0) continue;
            whiteLightPositions.push(
              new THREE.Vector3(bx + perpX * b * 1.1, 0.32, bz + perpZ * b * 1.1),
            );
          }
        }
      }

      const locX = appEnd.bx0 + appEnd.outX * 14;
      const locZ = appEnd.bz0 + appEnd.outZ * 14;
      const locBar = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.42, 0.3), ilsRedMat);
      locBar.position.set(locX, 0.36, locZ);
      locBar.rotation.y = angle;
      const locShelter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.8), ilsWhiteMat);
      locShelter.position.set(locX + appEnd.outX * 1.2, 0.24, locZ + appEnd.outZ * 1.2);
      locShelter.rotation.y = angle;
      root.add(locBar, locShelter);
    }

    // ILS Glide Slope (GP) Red/White Lattice Towers flanking touchdown zones
    for (const gpDist of [lengthUnits * 0.14, lengthUnits * 0.86]) {
      const gx = start.x + dirX * gpDist + perpX * (widthUnits * 1.45);
      const gz = start.z + dirZ * gpDist + perpZ * (widthUnits * 1.45);
      const gpLow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 0.32), ilsRedMat);
      gpLow.position.set(gx, 0.45, gz);
      const gpMid = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.28), ilsWhiteMat);
      gpMid.position.set(gx, 1.35, gz);
      const gpTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.7, 0.24), ilsRedMat);
      gpTop.position.set(gx, 2.15, gz);
      const gpDish = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.2), ilsWhiteMat);
      gpDish.position.set(gx, 1.85, gz);
      gpDish.rotation.y = angle;
      const gpCabin = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 0.75), ilsWhiteMat);
      gpCabin.position.set(gx + perpX * 1.1, 0.25, gz + perpZ * 1.1);
      gpCabin.rotation.y = angle;
      root.add(gpLow, gpMid, gpTop, gpDish, gpCabin);
    }

    const sockX = end.x - dirX * 28 + perpX * 8.5;
    const sockZ = end.z - dirZ * 28 + perpZ * 8.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.4, 6), ilsWhiteMat);
    pole.position.set(sockX, 0.7, sockZ);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 8), windsockMat);
    sock.rotation.z = Math.PI / 2 - 0.25;
    sock.position.set(sockX + 0.42, 1.32, sockZ);
    root.add(pole, sock);
  }

  // 11b. Technical Airfield Equipment: Hold-Short Stopbars, Wig-Wags, Illuminated ICAO Signs, Perimeter Buoys/Cones, SMR Radars, AWOS & Blast Deflectors
  const holdShortSpots: Array<{
    x: number;
    z: number;
    tx: number;
    tz: number;
    halfW: number;
    rwyTitle: string;
  }> = [];

  for (const twy of BARAJAS_TAXIWAYS) {
    if (twy.l === 1 || twy.p.length < 2) continue;
    const pts = latLonPtsToXZ(twy.p);
    const twyHalfW = (twy.w / METERS_PER_UNIT) * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segDx = b.x - a.x;
      const segDz = b.z - a.z;
      const segLen = Math.hypot(segDx, segDz);
      if (segLen < 0.8) continue;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const tx = segDx / segLen;
      const tz = segDz / segLen;

      for (const rg of rwyGeometryCache) {
        const vx = mx - rg.sx;
        const vz = mz - rg.sz;
        const along = vx * rg.dirX + vz * rg.dirZ;
        if (along < -2 || along > rg.len + 2) continue;
        const perpDist = Math.abs(-vx * rg.dirZ + vz * rg.dirX);
        // Taxiways crossing the runway hold line zone (~1.4x..2.3x runway half-width from centerline)
        if (perpDist > rg.halfW * 1.28 && perpDist < rg.halfW * 2.25) {
          const dup = holdShortSpots.some((h) => Math.hypot(h.x - mx, h.z - mz) < 4.5);
          if (!dup) {
            holdShortSpots.push({
              x: mx,
              z: mz,
              tx,
              tz,
              halfW: twyHalfW,
              rwyTitle: rg.title,
            });
          }
          break;
        }
      }
    }
  }

  // Painted yellow/black Hold-Short markings + Stopbar red inset lights + Runway Guard Wig-Wags
  if (holdShortSpots.length > 0) {
    const holdYellowGeo = new THREE.BoxGeometry(1, 0.015, 0.14);
    const holdYellowInst = new THREE.InstancedMesh(holdYellowGeo, centerlineYellowMat, holdShortSpots.length * 2);
    const hDummy = new THREE.Object3D();
    holdShortSpots.forEach((hs, idx) => {
      const px = -hs.tz;
      const pz = hs.tx;
      const yaw = Math.atan2(hs.tz, hs.tx);
      for (let line = 0; line < 2; line++) {
        const off = (line === 0 ? -0.18 : 0.18);
        hDummy.position.set(hs.x + hs.tx * off, 0.098, hs.z + hs.tz * off);
        hDummy.rotation.set(0, -yaw, 0);
        hDummy.scale.set(hs.halfW * 1.9, 1, 1);
        hDummy.updateMatrix();
        holdYellowInst.setMatrixAt(idx * 2 + line, hDummy.matrix);
      }
      // Red Stopbar inset lights across taxiway throat + Amber Runway Guard Wig-Wags on shoulders
      for (let k = -2; k <= 2; k++) {
        const sOff = k * (hs.halfW * 0.34);
        redLightPositions.push(new THREE.Vector3(hs.x + px * sOff, 0.115, hs.z + pz * sOff));
      }
      amberLightPositions.push(
        new THREE.Vector3(hs.x + px * (hs.halfW * 1.06), 0.18, hs.z + pz * (hs.halfW * 1.06)),
        new THREE.Vector3(hs.x - px * (hs.halfW * 1.06), 0.18, hs.z - pz * (hs.halfW * 1.06)),
      );
    });
    holdYellowInst.instanceMatrix.needsUpdate = true;
    holdYellowInst.computeBoundingSphere();
    holdYellowInst.renderOrder = 9;
    holdYellowInst.userData.isGroundLayer = true;
    root.add(holdYellowInst);
    disposables.push(holdYellowGeo);
  }

  // Raised dark-slate stake posts beneath every blue taxiway edge lamp
  if (blueLightPositions.length > 0) {
    const stakeGeo = new THREE.CylinderGeometry(0.03, 0.045, 0.11, 6);
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    const stakeInst = new THREE.InstancedMesh(stakeGeo, stakeMat, blueLightPositions.length);
    const sDummy = new THREE.Object3D();
    blueLightPositions.forEach((p, idx) => {
      sDummy.position.set(p.x, 0.055, p.z);
      sDummy.updateMatrix();
      stakeInst.setMatrixAt(idx, sDummy.matrix);
    });
    stakeInst.instanceMatrix.needsUpdate = true;
    stakeInst.computeBoundingSphere();
    root.add(stakeInst);
    disposables.push(stakeGeo, stakeMat);
  }

  // Illuminated ICAO Airfield Guidance & Mandatory Hold-Short Signs (Red/White + Black/Yellow + Yellow/Black)
  const signSpecs: AirfieldSignSpec[] = [
    { id: '18L-36R', text: '18L-36R', kind: 'mandatory' },
    { id: '18R-36L', text: '18R-36L', kind: 'mandatory' },
    { id: '14L-32R', text: '14L-32R', kind: 'mandatory' },
    { id: '14R-32L', text: '14R-32L', kind: 'mandatory' },
    { id: 'CAT3', text: 'CAT III', kind: 'mandatory' },
    { id: 'M1', text: 'M1', kind: 'location' },
    { id: 'M4', text: 'M4', kind: 'location' },
    { id: 'A3', text: 'A3', kind: 'location' },
    { id: 'B2', text: 'B2', kind: 'location' },
    { id: 'K1', text: 'K1', kind: 'location' },
    { id: 'Z4', text: 'Z4', kind: 'location' },
    { id: 'G2', text: 'G2', kind: 'direction' },
    { id: 'E1', text: 'E1', kind: 'direction' },
    { id: 'P4', text: 'P4', kind: 'direction' },
    { id: 'W1', text: 'W1', kind: 'direction' },
    { id: 'Y2', text: 'Y2', kind: 'direction' },
  ];
  const signAtlas = createAirfieldSignsAtlasTexture(signSpecs, maxAnisotropy, quality, maxTexSize);
  disposables.push(signAtlas.texture);

  const signBoardPlacements: Array<{ x: number; z: number; yaw: number; specId: string }> = [];
  for (const hs of holdShortSpots) {
    const px = -hs.tz;
    const pz = hs.tx;
    const yaw = Math.atan2(hs.tz, hs.tx);
    signBoardPlacements.push({
      x: hs.x + px * (hs.halfW * 1.18),
      z: hs.z + pz * (hs.halfW * 1.18),
      yaw: -yaw,
      specId: hs.rwyTitle,
    });
  }
  const twyLocationIds = ['M1', 'M4', 'A3', 'B2', 'K1', 'Z4', 'G2', 'E1', 'P4', 'W1', 'Y2'];
  let twySignCounter = 0;
  for (let i = 0; i < BARAJAS_TAXIWAYS.length; i += 6) {
    const twy = BARAJAS_TAXIWAYS[i];
    if (twy.l === 1 || twy.p.length < 2) continue;
    const pts = latLonPtsToXZ(twy.p);
    const a = pts[0];
    const b = pts[Math.min(pts.length - 1, 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const halfW = (twy.w / METERS_PER_UNIT) * 0.5;
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const px = -dz / len;
    const pz = dx / len;
    const sx = mx + px * (halfW * 1.24);
    const sz = mz + pz * (halfW * 1.24);
    if (!isClearLandscaping(sx, sz)) continue; // Avoid sitting inside another taxiway
    signBoardPlacements.push({
      x: sx,
      z: sz,
      yaw: -Math.atan2(dz, dx),
      specId: twyLocationIds[twySignCounter % twyLocationIds.length],
    });
    twySignCounter++;
  }

  if (signBoardPlacements.length > 0) {
    const sPos: number[] = [];
    const sNorm: number[] = [];
    const sUv: number[] = [];
    const sHalfW = 0.52;
    const sHalfH = 0.22;
    const sCenterY = 0.34;
    const postGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.24, 6);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const postInst = new THREE.InstancedMesh(postGeo, postMat, signBoardPlacements.length * 2);
    const pDummy = new THREE.Object3D();

    signBoardPlacements.forEach((sb, idx) => {
      const rect = signAtlas.getUVRect(sb.specId) ?? signAtlas.getUVRect('M1')!;
      const cosY = Math.cos(sb.yaw);
      const sinY = Math.sin(sb.yaw);
      const rx = cosY * sHalfW;
      const rz = -sinY * sHalfW;
      const nx = sinY;
      const nz = cosY;

      for (const face of [1, -1]) {
        const fx = sb.x + nx * 0.04 * face;
        const fz = sb.z + nz * 0.04 * face;
        const ax = fx - rx * face;
        const az = fz - rz * face;
        const bx = fx + rx * face;
        const bz = fz + rz * face;
        const y0 = sCenterY - sHalfH;
        const y1 = sCenterY + sHalfH;
        sPos.push(
          ax, y0, az, bx, y0, bz, ax, y1, az,
          bx, y0, bz, bx, y1, bz, ax, y1, az,
        );
        for (let k = 0; k < 6; k++) sNorm.push(nx * face, 0, nz * face);
        sUv.push(rect.u0, rect.v0, rect.u1, rect.v0, rect.u0, rect.v1, rect.u1, rect.v0, rect.u1, rect.v1, rect.u0, rect.v1);
      }

      for (const side of [-1, 1]) {
        pDummy.position.set(sb.x + cosY * side * 0.28, 0.12, sb.z - sinY * side * 0.28);
        pDummy.updateMatrix();
        postInst.setMatrixAt(idx * 2 + (side === -1 ? 0 : 1), pDummy.matrix);
      }
    });

    postInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    root.add(postInst);

    const signGeo = new THREE.BufferGeometry();
    signGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    signGeo.setAttribute('normal', new THREE.Float32BufferAttribute(sNorm, 3));
    signGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
    signGeo.computeBoundingSphere();
    const signMat = new THREE.MeshStandardMaterial({
      map: signAtlas.texture,
      emissiveMap: signAtlas.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    nightEmissiveMaterials.push(signMat);
    root.add(new THREE.Mesh(signGeo, signMat));
    disposables.push(postGeo, postMat, signGeo, signMat);
  }

  // Orange/White Perimeter Marker Buoys ("Boyas / Balizas") & Safety Cones around Runways, Riverbank & Fuel Farm
  const buoySpots: Array<{ x: number; z: number; scale: number; kind: 'buoy' | 'cone' }> = [];
  for (const rg of rwyGeometryCache) {
    const px = -rg.dirZ;
    const pz = rg.dirX;
    // Runway safety overrun / blast-pad perimeter buoys & cones ONLY on outer perimeter ends
    const overrunOffsets: number[] = [];
    if (rg.hasStartApproach) overrunOffsets.push(-6, -12, -19);
    if (rg.hasEndApproach) overrunOffsets.push(rg.len + 6, rg.len + 12, rg.len + 19);
    for (const endOff of overrunOffsets) {
      for (const side of [-1, 1]) {
        const bx = rg.sx + rg.dirX * endOff + px * (rg.halfW * 1.15 * side);
        const bz = rg.sz + rg.dirZ * endOff + pz * (rg.halfW * 1.15 * side);
        if (isInsideRunwayArea(bx, bz, 1.05)) continue;
        buoySpots.push({
          x: bx,
          z: bz,
          scale: 1.0,
          kind: Math.abs(endOff) > rg.len || endOff < 0 ? 'buoy' : 'cone',
        });
      }
    }
    // Side distance-remaining markers & safety cones (skip if overlapping adjacent runway)
    for (let s = 1; s <= 7; s++) {
      const frac = s / 8;
      const sx = rg.sx + rg.dirX * (rg.len * frac) + px * (rg.halfW * 1.32);
      const sz = rg.sz + rg.dirZ * (rg.len * frac) + pz * (rg.halfW * 1.32);
      if (isInsideRunwayArea(sx, sz, 1.05)) continue;
      buoySpots.push({
        x: sx,
        z: sz,
        scale: 0.9,
        kind: s % 2 === 0 ? 'buoy' : 'cone',
      });
    }
  }
  // Jarama River & Airfield Perimeter Hazard Buoys
  for (let i = 0; i < 18; i++) {
    const pt = riverCurve.getPoint(i / 17);
    buoySpots.push({ x: pt.x - 5.2, z: pt.z, scale: 1.35, kind: 'buoy' });
  }
  const buoyGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const buoyCapGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.14, 10);
  const coneGeo = new THREE.ConeGeometry(0.19, 0.44, 8);
  const orangeSafetyMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.25,
    roughness: 0.38,
  });
  nightEmissiveMaterials.push(orangeSafetyMat);
  const bOnly = buoySpots.filter((b) => b.kind === 'buoy');
  const cOnly = buoySpots.filter((b) => b.kind === 'cone');
  const bDummy = new THREE.Object3D();

  if (bOnly.length > 0) {
    const buoyInst = new THREE.InstancedMesh(buoyGeo, orangeSafetyMat, bOnly.length);
    const buoyWhiteInst = new THREE.InstancedMesh(buoyCapGeo, ilsWhiteMat, bOnly.length);
    bOnly.forEach((b, idx) => {
      bDummy.position.set(b.x, 0.24 * b.scale, b.z);
      bDummy.scale.setScalar(b.scale);
      bDummy.updateMatrix();
      buoyInst.setMatrixAt(idx, bDummy.matrix);
      bDummy.position.set(b.x, 0.12 * b.scale, b.z);
      bDummy.updateMatrix();
      buoyWhiteInst.setMatrixAt(idx, bDummy.matrix);
    });
    buoyInst.instanceMatrix.needsUpdate = true;
    buoyWhiteInst.instanceMatrix.needsUpdate = true;
    buoyInst.computeBoundingSphere();
    buoyWhiteInst.computeBoundingSphere();
    root.add(buoyInst, buoyWhiteInst);
  }
  if (cOnly.length > 0) {
    const coneInst = new THREE.InstancedMesh(coneGeo, orangeSafetyMat, cOnly.length);
    cOnly.forEach((c, idx) => {
      bDummy.position.set(c.x, 0.22 * c.scale, c.z);
      bDummy.scale.setScalar(c.scale);
      bDummy.updateMatrix();
      coneInst.setMatrixAt(idx, bDummy.matrix);
    });
    coneInst.instanceMatrix.needsUpdate = true;
    coneInst.computeBoundingSphere();
    root.add(coneInst);
  }
  disposables.push(buoyGeo, buoyCapGeo, coneGeo, orangeSafetyMat);

  // Surface Movement Radar (SMR / ASDE-X) Lattice Towers + AWOS Weather Stations + Jet Blast Deflectors
  const smrLocations = [
    latLonToXZ(40.5025, -3.571),
    latLonToXZ(40.464, -3.562),
  ];
  const smrMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.65 });
  const smrRadomeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });
  disposables.push(smrMat, smrRadomeMat);
  for (const sp of smrLocations) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 4.4, 8), smrMat);
    mast.position.set(sp.x, 2.2, sp.z);
    mast.castShadow = true;
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.5, 0.22, 10), smrMat);
    platform.position.set(sp.x, 4.45, sp.z);
    const spinner = new THREE.Group();
    spinner.position.set(sp.x, 4.82, sp.z);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.34, 0.26), smrRadomeMat);
    spinner.add(bar);
    extraSpinners.push(spinner);
    const obsLight = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), papiMatRed);
    obsLight.position.set(sp.x, 5.15, sp.z);
    beaconMeshes.push(obsLight);
    root.add(mast, platform, spinner, obsLight);
  }

  // AWOS / RVR Meteorological & Visibility Sensor Masts near runway midpoints
  const awosLocations = [
    latLonToXZ(40.511, -3.562),
    latLonToXZ(40.491, -3.575),
    latLonToXZ(40.463, -3.548),
    latLonToXZ(40.471, -3.556),
  ];
  for (const ap of awosLocations) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.9, 6), ilsWhiteMat);
    mast.position.set(ap.x, 0.95, ap.z);
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), ilsWhiteMat);
    crossArm.position.set(ap.x, 1.78, ap.z);
    const rvrDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.55, 8), ilsWhiteMat);
    rvrDrum.rotation.z = Math.PI / 2;
    rvrDrum.position.set(ap.x, 1.25, ap.z);
    root.add(mast, crossArm, rvrDrum);
  }

  // Jet Blast Deflectors behind Cargo & Engine Run-up Zones
  const jbdPos = latLonToXZ(40.4562, -3.5735);
  const jbdMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
  disposables.push(jbdMat);
  for (let j = 0; j < 2; j++) {
    const jbd = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.85, 0.25), jbdMat);
    jbd.position.set(jbdPos.x + j * 8.5, 0.42, jbdPos.z);
    jbd.rotation.x = -0.38;
    jbd.rotation.y = 0.65;
    jbd.castShadow = true;
    root.add(jbd);
  }

  const makeLightInstanced = (positions: THREE.Vector3[], colorHex: number, size: number, flatInset = false) => {
    const geo = new THREE.SphereGeometry(size, 6, 6);
    if (flatInset) geo.scale(1, 0.45, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const inst = new THREE.InstancedMesh(geo, mat, Math.max(1, positions.length));
    const dummy = new THREE.Object3D();
    positions.forEach((p, idx) => {
      dummy.position.copy(p);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.count = positions.length;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
    disposables.push(geo, mat);
    return mat;
  };

  const runwayLightMaterials = {
    white: makeLightInstanced(whiteLightPositions, 0xf8fafc, 0.105, true),
    green: makeLightInstanced(greenLightPositions, 0x22c55e, 0.062, true),
    red: makeLightInstanced(redLightPositions, 0xef4444, 0.105, true),
    blue: makeLightInstanced(blueLightPositions, 0x38bdf8, 0.052, false),
    amber: makeLightInstanced(amberLightPositions, 0xf59e0b, 0.095, false),
  };

  // 12. Real Extruded Terminal T4 & T4S + Iconic Undulating Bamboo Wave Roofs, V/Y Rainbow Trees, Viaduct & Skybridges
  const roofTex = createBambooWaveRoofTexture(maxAnisotropy, quality, maxTexSize);
  const aluRoofTex = createCorrugatedAluminumRoofTexture(maxAnisotropy, quality, maxTexSize);
  const curtainWallTex = createTerminalCurtainWallTexture(maxAnisotropy, quality, maxTexSize);
  const parkingDeckTex = createParkingDeckTexture(maxAnisotropy, quality, maxTexSize);
  const terminalSignAtlas = createTerminalSignAtlasTexture(maxAnisotropy, quality, maxTexSize);

  const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28, metalness: 0.65 });
  const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 });
  const curtainWallMat = new THREE.MeshPhysicalMaterial({
    map: curtainWallTex,
    color: 0xdbeafe,
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0.84,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const skylightGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.32,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.82,
    clearcoat: 1.0,
  });
  const parkingMat = new THREE.MeshStandardMaterial({ map: parkingDeckTex, color: 0xf8fafc, roughness: 0.68, metalness: 0.12 });
  const hvacMetalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.62 });
  const terminalSignMat = new THREE.MeshStandardMaterial({
    map: terminalSignAtlas.texture,
    emissiveMap: terminalSignAtlas.texture,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
  });
  nightEmissiveMaterials.push(skylightGlassMat, terminalSignMat);
  disposables.push(
    roofTex,
    aluRoofTex,
    curtainWallTex,
    parkingDeckTex,
    terminalSignAtlas.texture,
    fasciaMat,
    darkFrameMat,
    curtainWallMat,
    skylightGlassMat,
    parkingMat,
    hvacMetalMat,
    terminalSignMat,
  );

  const addTerminalRooftopSign = (id: string, x: number, y: number, z: number, yaw: number, w = 2.6, h = 1.1) => {
    const rect = terminalSignAtlas.getUVRect(id);
    if (!rect) return;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), terminalSignMat);
    const uvAttr = board.geometry.attributes.uv;
    uvAttr.setXY(0, rect.u0, rect.v1);
    uvAttr.setXY(1, rect.u1, rect.v1);
    uvAttr.setXY(2, rect.u0, rect.v0);
    uvAttr.setXY(3, rect.u1, rect.v0);
    uvAttr.needsUpdate = true;
    board.position.set(x, y, z);
    board.rotation.y = yaw;
    root.add(board);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.14, 0.12), darkFrameMat);
    backing.position.set(x - Math.sin(yaw) * 0.08, y, z - Math.cos(yaw) * 0.08);
    backing.rotation.y = yaw;
    root.add(backing);
  };

  // T4 real polygon hull (concrete departures plinth + warm-lit concourse core + curtain wall)
  const t4PlinthGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.t4, 0.46), 0.46, 0.16, 0.2);
  const t4PlinthMesh = new THREE.Mesh(t4PlinthGeo, concreteMat);
  t4PlinthMesh.castShadow = true;
  t4PlinthMesh.receiveShadow = true;
  root.add(t4PlinthMesh);

  const t4HullGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.t4, 1.24), 1.24, 0.18, 0.3);
  const t4HullMesh = new THREE.Mesh(t4HullGeo, curtainWallMat);
  t4HullMesh.position.y = 0.46;
  t4HullMesh.castShadow = true;
  t4HullMesh.receiveShadow = true;
  root.add(t4HullMesh);

  // Warm illuminated interior concourse cores inside T4 processor & pier
  const t4CorePier = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.65, 112), warmInteriorMat);
  t4CorePier.position.set(-203.05, 1.02, -35.0);
  const t4CoreHall = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.68, 34.0), warmInteriorMat);
  t4CoreHall.position.set(-217.2, 1.05, -36.7);
  root.add(t4CorePier, t4CoreHall);

  const t4RoofGroup = new THREE.Group();
  // Main North-South concourse spine (x: -207.55..-198.55, z: -92..+22)
  addT4WaveRoofAndColumns(t4RoofGroup, -203.05, -35.0, 114, 9.2, 18, roofTex, fasciaMat, skylightGlassMat, 28, 1.94, 0.24, false);
  // 3 stepped parallel gull-wing roof bays over T4 Processor Hall separated by 2 sunlit glazed skylight canyons!
  addT4WaveRoofAndColumns(t4RoofGroup, -210.4, -36.7, 37.4, 5.8, 6, roofTex, fasciaMat, skylightGlassMat, 10, 1.96, 0.22, false);
  addT4WaveRoofAndColumns(t4RoofGroup, -217.2, -36.7, 37.4, 5.8, 6, roofTex, fasciaMat, skylightGlassMat, 10, 2.04, 0.24, false);
  addT4WaveRoofAndColumns(t4RoofGroup, -224.0, -36.7, 37.4, 5.8, 6, roofTex, fasciaMat, skylightGlassMat, 10, 1.96, 0.22, false);
  for (const canyonX of [-213.8, -220.6]) {
    const canyonSky = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 36.2), skylightGlassMat);
    canyonSky.position.set(canyonX, 1.98, -36.7);
    t4RoofGroup.add(canyonSky);
  }
  root.add(t4RoofGroup);

  // T4 Elevated Landside Departures Viaduct + Cantilevered Drop-off Canopy + 3 Pedestrian Skybridges to P4
  const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 52), concreteMat);
  viaductDeck.position.set(-228.5, 0.72, -36.5);
  viaductDeck.castShadow = true;
  viaductDeck.receiveShadow = true;
  root.add(viaductDeck);

  const viaductRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 52), fasciaMat);
  viaductRail.position.set(-229.6, 0.90, -36.5);
  root.add(viaductRail);

  const dropOffCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.10, 38), skylightGlassMat);
  dropOffCanopy.position.set(-227.6, 1.62, -36.7);
  dropOffCanopy.rotation.z = -0.08;
  root.add(dropOffCanopy);

  for (let p = 0; p < 9; p++) {
    const pz = -59 + p * 5.6;
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.72, 8), concreteMat);
    pier.position.set(-228.5, 0.36, pz);
    root.add(pier);
  }

  // 3 elevated glazed pedestrian skybridges spanning from T4 check-in across viaduct into Parking P4
  for (const sbZ of [-52.8, -36.0, -19.2]) {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.52, 1.4), skylightGlassMat);
    bridge.position.set(-229.4, 1.18, sbZ);
    const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.10, 1.55), fasciaMat);
    bridgeRoof.position.set(-229.4, 1.48, sbZ);
    root.add(bridge, bridgeRoof);
  }

  addTerminalRooftopSign('T4', -226.95, 2.38, -36.7, -Math.PI / 2, 3.2, 1.25);
  addTerminalRooftopSign('T4', -198.4, 2.38, -35.0, Math.PI / 2, 3.2, 1.25);

  const t4LabelPos = latLonToXZ(40.4914, -3.5916);
  landmarks.push({
    id: 't4',
    label: 'Terminal T4',
    sublabel: 'Iberia · Oneworld',
    x: t4LabelPos.x,
    y: 4.5,
    z: t4LabelPos.z,
    category: 'terminal',
  });

  // T4 Multi-Story Parking Modules (P4, Modules A-F) with banded concrete decks, glazed elevator cores & solar pergolas
  for (let m = 0; m < 6; m++) {
    const pz = -57 + m * 8.4;
    const pGeo = new THREE.BoxGeometry(8.6, 1.50, 5.9);
    normalizeExtrudedUVs(pGeo, 1.50, 0.16, 0.22);
    const pMod = new THREE.Mesh(pGeo, parkingMat);
    pMod.position.set(-236.0, 0.75, pz);
    pMod.castShadow = true;
    pMod.receiveShadow = true;
    root.add(pMod);

    // Rooftop perimeter parapet + central glazed elevator tower + solar shade pergola
    const pRoofCap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.12, 6.1), concreteMat);
    pRoofCap.position.set(-236.0, 1.54, pz);
    const elevCore = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.88, 1.4), skylightGlassMat);
    elevCore.position.set(-232.3, 0.94, pz);
    const solarCanopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 4.2), darkFrameMat);
    solarCanopy.position.set(-236.5, 1.72, pz);
    root.add(pRoofCap, elevCore, solarCanopy);
  }

  // T4S Satellite real polygon hull + warm core + cool-spectrum V/Y wave roof + central lounges
  const t4sPlinthGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.t4s, 0.46), 0.46, 0.16, 0.2);
  root.add(new THREE.Mesh(t4sPlinthGeo, concreteMat));

  const t4sHullGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.t4s, 1.24), 1.24, 0.18, 0.3);
  const t4sHullMesh = new THREE.Mesh(t4sHullGeo, curtainWallMat);
  t4sHullMesh.position.y = 0.46;
  t4sHullMesh.castShadow = true;
  t4sHullMesh.receiveShadow = true;
  root.add(t4sHullMesh);

  const t4sCore = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.65, 91), warmInteriorMat);
  t4sCore.position.set(-4.95, 1.02, -72.3);
  root.add(t4sCore);

  const t4sCenter = latLonToXZ(40.4945, -3.5672);
  const t4sRoofGroup = new THREE.Group();
  const t4sMainRoof = new THREE.Group();
  addT4WaveRoofAndColumns(t4sMainRoof, 0, 0, 95, 7.3, 16, roofTex, fasciaMat, skylightGlassMat, 24, 1.94, 0.24, true);
  t4sMainRoof.position.set(-4.97, 0, -72.3);
  t4sMainRoof.rotation.y = 0.0053;
  t4sRoofGroup.add(t4sMainRoof);
  addT4WaveRoofAndColumns(t4sRoofGroup, 2.05, -71.88, 13.7, 7.2, 3, roofTex, fasciaMat, skylightGlassMat, 4, 2.02, 0.24, true);
  root.add(t4sRoofGroup);

  addTerminalRooftopSign('T4S', -8.85, 2.38, -72.3, -Math.PI / 2, 3.0, 1.2);
  addTerminalRooftopSign('T4S', 5.8, 2.38, -71.88, Math.PI / 2, 3.0, 1.2);

  landmarks.push({
    id: 't4s',
    label: 'Satélite T4S',
    sublabel: 'Largo Radio',
    x: t4sCenter.x,
    y: 4.5,
    z: t4sCenter.z,
    category: 'terminal',
  });

  // Pabellón de Estado (VIP Royal Terminal: limestone plinth, bronze glass pavilion, cantilevered canopy & portico)
  const estadoPlinth = new THREE.Mesh(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.estado, 0.36), concreteMat);
  const estadoGlass = new THREE.Mesh(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.estado, 0.68), curtainWallMat);
  estadoGlass.position.y = 0.36;
  const estadoRoof = new THREE.Mesh(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.estado, 0.18), fasciaMat);
  estadoRoof.position.y = 1.04;
  estadoRoof.scale.set(1.003, 1, 1.003);
  estadoPlinth.castShadow = true;
  estadoRoof.castShadow = true;
  const estadoCenter = latLonToXZ(40.5004, -3.58645);
  const estadoCore = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 6.2), warmInteriorMat);
  estadoCore.position.set(estadoCenter.x, 0.68, estadoCenter.z);
  root.add(estadoPlinth, estadoCore, estadoGlass, estadoRoof);

  // 13. Real Extruded Terminals T1, T2, T3 + Dique Norte + Dique Sur + Parking P2
  const roofAluMat = new THREE.MeshStandardMaterial({
    map: aluRoofTex,
    color: 0xcbd5e1,
    roughness: 0.38,
    metalness: 0.48,
  });
  const facadeWarmMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.62, metalness: 0.1 });
  const louverSunMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.55 });
  disposables.push(roofAluMat, facadeWarmMat, louverSunMat);

  for (const [key, label, h, posLat, posLon] of [
    ['t1', 'Terminal T1', 1.65, 40.4626, -3.5728],
    ['t2', 'Terminal T2', 1.72, 40.4686, -3.571],
    ['t3', 'Terminal T3', 1.62, 40.4715, -3.5709],
  ] as const) {
    addClassicTerminalArchitecture(
      root,
      BARAJAS_TERMINALS[key],
      h,
      facadeWarmMat,
      curtainWallMat,
      roofAluMat,
      fasciaMat,
      louverSunMat,
      warmInteriorMat,
    );

    const lp = latLonToXZ(posLat, posLon);
    landmarks.push({
      id: `terminal-${key}`,
      label,
      x: lp.x,
      y: h + 2.6,
      z: lp.z,
      category: 'terminal',
    });
  }

  // T2 Airside Concourse Pier bridging T1 <-> T2 <-> T3 so T13..T21 dock solidly to the terminal
  const t2PierPts: Array<[number, number]> = [
    [40.4653, -3.5712],
    [40.4655, -3.5688],
    [40.4702, -3.5691],
    [40.4702, -3.5714],
  ];
  addClassicTerminalArchitecture(
    root,
    t2PierPts,
    1.62,
    facadeWarmMat,
    curtainWallMat,
    roofAluMat,
    fasciaMat,
    louverSunMat,
    warmInteriorMat,
  );

  // Characteristic Barrel-Vault Skylight Monitors, Landside Drop-off Canopies, Skybridges & HVAC Chillers for T1, T2, T3
  const addBarrelSkylightSpine = (x: number, y: number, z: number, len: number, radius: number, yaw = 0) => {
    const barrelGeo = new THREE.CylinderGeometry(radius, radius, len, 12, 1, false, 0, Math.PI);
    barrelGeo.rotateZ(Math.PI / 2);
    barrelGeo.rotateY(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, skylightGlassMat);
    barrel.position.set(x, y, z);
    barrel.rotation.y = yaw;
    root.add(barrel);

    const frameRings = Math.max(3, Math.floor(len / 3.4));
    for (let r = 0; r < frameRings; r++) {
      const off = -len * 0.45 + (r / Math.max(1, frameRings - 1)) * (len * 0.9);
      const rib = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.04, 0.045, 6, 12, Math.PI), fasciaMat);
      rib.position.set(x + Math.sin(yaw) * off, y, z + Math.cos(yaw) * off);
      rib.rotation.y = yaw;
      root.add(rib);
    }
  };

  // T1 Main N-S Hall barrel skylight + Dique Sur diagonal skylight + T1 Landside Curved Drop-Off Canopy
  addBarrelSkylightSpine(-22.8, 1.72, 261.5, 19.5, 1.15, -0.18);
  addBarrelSkylightSpine(-71.8, 1.72, 300.6, 22.0, 0.95, -0.78);
  const t1DropCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.10, 15.0), fasciaMat);
  t1DropCanopy.position.set(-31.8, 1.25, 265.0);
  t1DropCanopy.rotation.y = -0.34;
  root.add(t1DropCanopy);
  addTerminalRooftopSign('T1', -30.4, 2.08, 263.5, -Math.PI / 2 - 0.3, 2.6, 1.05);

  // T2 + T2 Pier central barrel-vault skylight + T2 Landside Circular Entrance Canopy + 2 Skybridges to Parking P2
  addBarrelSkylightSpine(-32.2, 1.74, 224.0, 36.0, 1.15, 0.04);
  const t2RotundaCanopy = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.14, 16), fasciaMat);
  t2RotundaCanopy.position.set(-39.6, 1.28, 219.2);
  root.add(t2RotundaCanopy);
  for (const sbZ of [217.0, 221.4]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.48, 1.15), skylightGlassMat);
    sb.position.set(-40.6, 1.16, sbZ);
    const sbRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.09, 1.3), fasciaMat);
    sbRoof.position.set(-40.6, 1.43, sbZ);
    root.add(sb, sbRoof);
  }
  addTerminalRooftopSign('T2', -38.8, 2.12, 219.2, -Math.PI / 2, 2.6, 1.05);

  // T3 & Dique Norte tilted sawtooth skylights + rooftop HVAC bank
  addBarrelSkylightSpine(-33.1, 1.68, 176.5, 20.0, 0.78, -0.08);
  addBarrelSkylightSpine(-33.5, 1.70, 191.5, 7.6, 0.95, 0);
  addTerminalRooftopSign('T3', -39.3, 2.04, 191.8, -Math.PI / 2, 2.6, 1.05);

  // Rooftop HVAC chiller penthouses across T1, T2, T3, T4, T4S
  for (const [hx, hy, hz, hw, hd] of [
    [-23.8, 1.84, 254.0, 1.8, 2.6],
    [-24.2, 1.84, 270.0, 1.8, 2.6],
    [-31.5, 1.84, 236.0, 1.6, 2.8],
    [-33.8, 1.84, 197.5, 1.5, 2.2],
    [-216.0, 2.22, -48.0, 2.4, 3.2],
    [-216.0, 2.22, -25.0, 2.4, 3.2],
    [-5.0, 2.20, -96.0, 2.0, 3.0],
    [-5.0, 2.20, -46.0, 2.0, 3.0],
  ]) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.34, hd), hvacMetalMat);
    hvac.position.set(hx, hy, hz);
    const fanGrid = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.8, 0.08, hd * 0.8), darkFrameMat);
    fanGrid.position.set(hx, hy + 0.19, hz);
    root.add(hvac, fanGrid);
  }

  // Parking P2: banded multi-level decks + roof coping + twin spiral vehicle ramp drums + solar pergolas
  const p2Geo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.p2, 1.52), 1.52, 0.16, 0.24);
  const p2Mesh = new THREE.Mesh(p2Geo, parkingMat);
  p2Mesh.castShadow = true;
  p2Mesh.receiveShadow = true;
  root.add(p2Mesh);

  const p2TopCap = new THREE.Mesh(buildExtrudedPolygonGeo(BARAJAS_TERMINALS.p2, 0.10), concreteMat);
  p2TopCap.position.y = 1.52;
  root.add(p2TopCap);

  for (const [rx, rz] of [
    [-52.6, 212.2],
    [-53.0, 225.8],
  ]) {
    const spiralRamp = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 1.56, 16), parkingMat);
    spiralRamp.position.set(rx, 0.78, rz);
    spiralRamp.castShadow = true;
    const rampCap = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.10, 16), concreteMat);
    rampCap.position.set(rx, 1.58, rz);
    root.add(spiralRamp, rampCap);
  }
  const p2Solar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 13.2), darkFrameMat);
  p2Solar.position.set(-47.6, 1.72, 219.2);
  root.add(p2Solar);

  // 14. Articulated Boarding Bridges ("Fingers") Solidly Connected to Terminal Walls + Gate Numbers
  interface ConnectedFinger {
    anchorX: number;
    anchorZ: number;
    ux: number;
    uz: number;
    preLen: number;
    rotundaX: number;
    rotundaZ: number;
    tunnelLen: number;
    angleY: number;
    ref: string;
  }

  const terminalPolysXZ = [
    latLonPtsToXZ(BARAJAS_TERMINALS.t4),
    latLonPtsToXZ(BARAJAS_TERMINALS.t4s),
    latLonPtsToXZ(BARAJAS_TERMINALS.t1),
    latLonPtsToXZ(t2PierPts),
    latLonPtsToXZ(BARAJAS_TERMINALS.t3),
  ];

  const fingers: ConnectedFinger[] = [];
  const gseSpots: Array<{ x: number; z: number; yaw: number; type: 'fuel' | 'catering' | 'tug' | 'fire' }> = [];
  const standPlaques: Array<{ x: number; z: number; ux: number; uz: number; ref: string }> = [];

  for (const stand of BARAJAS_PARKING_STANDS) {
    if (stand.p.length < 2) continue;
    const ref = stand.r.trim();
    const xzA = latLonToXZ(stand.p[0][0], stand.p[0][1]);
    const xzB = latLonToXZ(stand.p[stand.p.length - 1][0], stand.p[stand.p.length - 1][1]);

    // Check which endpoint is closer to any terminal facade
    let bestA = { x: xzA.x, z: xzA.z, dist: Infinity };
    let bestB = { x: xzB.x, z: xzB.z, dist: Infinity };
    for (const poly of terminalPolysXZ) {
      const ca = closestPointOnPolygon(xzA.x, xzA.z, poly);
      if (ca.dist < bestA.dist) bestA = ca;
      const cb = closestPointOnPolygon(xzB.x, xzB.z, poly);
      if (cb.dist < bestB.dist) bestB = cb;
    }

    const aCloser = bestA.dist < bestB.dist;
    const noseXZ = aCloser ? xzA : xzB;
    const tailXZ = aCloser ? xzB : xzA;
    const wallHit = aCloser ? bestA : bestB;

    // Collect painted stand number at nose-stop for ALL numbered stands
    if (ref) {
      const sdx = noseXZ.x - tailXZ.x;
      const sdz = noseXZ.z - tailXZ.z;
      const slen = Math.hypot(sdx, sdz) || 1;
      const sux = sdx / slen;
      const suz = sdz / slen;
      const dupStand = standPlaques.some(
        (p) => Math.hypot(p.x - noseXZ.x, p.z - noseXZ.z) < 0.7,
      );
      if (!dupStand) {
        standPlaques.push({
          x: noseXZ.x - sux * 0.45,
          z: noseXZ.z - suz * 0.45,
          ux: sux,
          uz: suz,
          ref,
        });
      }
    }

    // Only build boarding fingers for actual contact gates within 58m of a terminal wall
    const isContactRef =
      /^T\d+$/.test(ref) || /^3(2[0-9]|[3-8]\d|9[0-4])$/.test(ref) || /^5\d\d$/.test(ref);
    if (!isContactRef || wallHit.dist > 5.8) continue;

    // Avoid overlapping fingers on paired widebody/narrowbody slots sharing the same pier point
    const tooClose = fingers.some(
      (f) => Math.hypot(f.anchorX - wallHit.x, f.anchorZ - wallHit.z) < 1.1,
    );
    if (tooClose) continue;

    let dx = noseXZ.x - wallHit.x;
    let dz = noseXZ.z - wallHit.z;
    let span = Math.hypot(dx, dz);
    if (span < 0.35) {
      dx = noseXZ.x - tailXZ.x;
      dz = noseXZ.z - tailXZ.z;
      const tlen = Math.hypot(dx, dz) || 1;
      dx = -dx / tlen;
      dz = -dz / tlen;
      span = 1.8;
    }
    const ux = dx / span;
    const uz = dz / span;

    // Anchor 0.45 units INSIDE the terminal wall so there is zero gap
    const anchorX = wallHit.x - ux * 0.45;
    const anchorZ = wallHit.z - uz * 0.45;
    const totalReach = Math.max(2.2, span + 0.25);
    const preLen = Math.max(0.85, totalReach > 2.8 ? totalReach * 0.42 : 0.85);
    const rotundaX = anchorX + ux * preLen;
    const rotundaZ = anchorZ + uz * preLen;
    const tunnelLen = Math.max(1.15, totalReach - preLen);
    const angleY = Math.atan2(-uz, ux);

    fingers.push({
      anchorX,
      anchorZ,
      ux,
      uz,
      preLen,
      rotundaX,
      rotundaZ,
      tunnelLen,
      angleY,
      ref,
    });

    if (fingers.length % 2 === 0) {
      gseSpots.push({
        x: rotundaX + ux * (tunnelLen * 0.6) - uz * 1.3,
        z: rotundaZ + uz * (tunnelLen * 0.6) + ux * 1.3,
        yaw: Math.atan2(ux, uz),
        type: fingers.length % 4 === 0 ? 'fuel' : 'catering',
      });
    }
  }

  // Boarding bridges scaled realistically to aircraft cabin door height (0.56..0.75) & fuselage width (0.48..0.68)
  const preBridgeGeo = new THREE.BoxGeometry(1, 0.34, 0.30);
  const pierColGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.70, 8);
  const rotundaGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.62, 10);
  const tunnelGeo = new THREE.BoxGeometry(1, 0.30, 0.26);
  const legGeo = new THREE.CylinderGeometry(0.07, 0.10, 0.66, 8);
  const bellowsGeo = new THREE.BoxGeometry(0.36, 0.36, 0.32);
  const fingerBodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.45 });
  const fingerGlassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.55 });
  const fingerRubberMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  if (fingers.length > 0) {
    const preInst = new THREE.InstancedMesh(preBridgeGeo, fingerBodyMat, fingers.length);
    const pierColInst = new THREE.InstancedMesh(pierColGeo, fingerBodyMat, fingers.length);
    const rotundaInst = new THREE.InstancedMesh(rotundaGeo, fingerBodyMat, fingers.length);
    const tunnelInst = new THREE.InstancedMesh(tunnelGeo, fingerGlassMat, fingers.length);
    const legInst = new THREE.InstancedMesh(legGeo, fingerBodyMat, fingers.length);
    const bellowsInst = new THREE.InstancedMesh(bellowsGeo, fingerRubberMat, fingers.length);

    const fDummy = new THREE.Object3D();
    fingers.forEach((f, idx) => {
      // 1. Fixed pre-bridge corridor embedded inside terminal wall -> rotunda
      fDummy.position.set(
        f.anchorX + f.ux * (f.preLen * 0.5),
        0.72,
        f.anchorZ + f.uz * (f.preLen * 0.5),
      );
      fDummy.rotation.set(0, f.angleY, 0);
      fDummy.scale.set(f.preLen + 0.12, 1, 1);
      fDummy.updateMatrix();
      preInst.setMatrixAt(idx, fDummy.matrix);

      // 2. Rotunda support column + rotunda drum
      fDummy.position.set(f.rotundaX, 0.35, f.rotundaZ);
      fDummy.scale.set(1, 1, 1);
      fDummy.updateMatrix();
      pierColInst.setMatrixAt(idx, fDummy.matrix);

      fDummy.position.set(f.rotundaX, 0.70, f.rotundaZ);
      fDummy.updateMatrix();
      rotundaInst.setMatrixAt(idx, fDummy.matrix);

      // 3. Telescoping glazed tunnel angled slightly toward aircraft L1 door
      const tunnelYaw = f.angleY + 0.12;
      const tDirX = Math.cos(tunnelYaw);
      const tDirZ = -Math.sin(tunnelYaw);
      fDummy.position.set(
        f.rotundaX + tDirX * (f.tunnelLen * 0.5),
        0.68,
        f.rotundaZ + tDirZ * (f.tunnelLen * 0.5),
      );
      fDummy.rotation.set(0, tunnelYaw, 0);
      fDummy.scale.set(f.tunnelLen, 1, 1);
      fDummy.updateMatrix();
      tunnelInst.setMatrixAt(idx, fDummy.matrix);

      // 4. Steerable bogie leg supporting tunnel tip
      fDummy.position.set(
        f.rotundaX + tDirX * (f.tunnelLen * 0.8),
        0.33,
        f.rotundaZ + tDirZ * (f.tunnelLen * 0.8),
      );
      fDummy.scale.set(1, 1, 1);
      fDummy.updateMatrix();
      legInst.setMatrixAt(idx, fDummy.matrix);

      // 5. Black rubber docking bellows at aircraft door
      fDummy.position.set(
        f.rotundaX + tDirX * (f.tunnelLen + 0.16),
        0.66,
        f.rotundaZ + tDirZ * (f.tunnelLen + 0.16),
      );
      fDummy.rotation.set(0, tunnelYaw + 0.18, 0);
      fDummy.updateMatrix();
      bellowsInst.setMatrixAt(idx, fDummy.matrix);
    });

    for (const inst of [preInst, pierColInst, rotundaInst, tunnelInst, legInst, bellowsInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = true;
      root.add(inst);
    }
  }
  disposables.push(
    preBridgeGeo,
    pierColGeo,
    rotundaGeo,
    tunnelGeo,
    legGeo,
    bellowsGeo,
    fingerBodyMat,
    fingerGlassMat,
    fingerRubberMat,
  );

  // 14b. Gate & Stand Number Signage (Painted on Apron + Illuminated Terminal Gate Plaques)
  const allGateLabels = [
    ...standPlaques.map((s) => s.ref),
    ...fingers.map((f) => f.ref),
  ];
  if (allGateLabels.length > 0) {
    const gateAtlas = createGateNumberAtlasTexture(allGateLabels, maxAnisotropy, quality, maxTexSize);
    disposables.push(gateAtlas.texture);

    const buildGateSignGeo = (mode: 'apron' | 'terminal'): THREE.BufferGeometry => {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];

      const addQuad = (
        cx: number,
        cy: number,
        cz: number,
        rx: number,
        ry: number,
        rz: number,
        ux: number,
        uy: number,
        uz: number,
        nx: number,
        ny: number,
        nz: number,
        rect: { u0: number; u1: number; v0: number; v1: number },
      ) => {
        const blx = cx - rx - ux;
        const bly = cy - ry - uy;
        const blz = cz - rz - uz;
        const brx = cx + rx - ux;
        const bry = cy + ry - uy;
        const brz = cz + rz - uz;
        const trx = cx + rx + ux;
        const try_ = cy + ry + uy;
        const trz = cz + rz + uz;
        const tlx = cx - rx + ux;
        const tly = cy - ry + uy;
        const tlz = cz - rz + uz;

        positions.push(
          blx, bly, blz, brx, bry, brz, tlx, tly, tlz,
          brx, bry, brz, trx, try_, trz, tlx, tly, tlz,
        );
        for (let k = 0; k < 6; k++) normals.push(nx, ny, nz);
        uvs.push(
          rect.u0, rect.v0, rect.u1, rect.v0, rect.u0, rect.v1,
          rect.u1, rect.v0, rect.u1, rect.v1, rect.u0, rect.v1,
        );
      };

      if (mode === 'apron') {
        const hw = 0.56;
        const hh = 0.34;
        for (const s of standPlaques) {
          const rect = gateAtlas.getUVRect(s.ref);
          if (!rect) continue;
          // Upright reading toward stand direction
          const upX = s.ux * hh;
          const upZ = s.uz * hh;
          const rightX = -s.uz * hw;
          const rightZ = s.ux * hw;
          addQuad(s.x, 0.104, s.z, rightX, 0, rightZ, upX, 0, upZ, 0, 1, 0, rect);
        }
      } else {
        const hw = 0.42;
        const hh = 0.22;
        const tiltCos = Math.cos(Math.PI / 4);
        const tiltSin = Math.sin(Math.PI / 4);
        for (const f of fingers) {
          const rect = gateAtlas.getUVRect(f.ref);
          if (!rect) continue;
          // Mounted cleanly above finger rotunda facing outward into the apron, clear of terminal eaves
          const cx = f.rotundaX + f.ux * 0.12;
          const cz = f.rotundaZ + f.uz * 0.12;
          const rightX = f.uz * hw;
          const rightZ = -f.ux * hw;
          const upX = -f.ux * tiltCos * hh;
          const upY = tiltSin * hh;
          const upZ = -f.uz * tiltCos * hh;
          addQuad(
            cx,
            1.24,
            cz,
            rightX,
            0,
            rightZ,
            upX,
            upY,
            upZ,
            f.ux * tiltSin,
            tiltCos,
            f.uz * tiltSin,
            rect,
          );
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeBoundingSphere();
      return geo;
    };

    const apronSignMat = new THREE.MeshBasicMaterial({
      map: gateAtlas.texture,
      transparent: false,
      alphaTest: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const terminalSignMat = new THREE.MeshStandardMaterial({
      map: gateAtlas.texture,
      emissiveMap: gateAtlas.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      transparent: true,
      alphaTest: 0.1,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });

    const apronSignGeo = buildGateSignGeo('apron');
    const terminalSignGeo = buildGateSignGeo('terminal');
    const apronSignMesh = new THREE.Mesh(apronSignGeo, apronSignMat);
    apronSignMesh.renderOrder = 9;
    apronSignMesh.userData.isGroundLayer = true;
    root.add(apronSignMesh);
    root.add(new THREE.Mesh(terminalSignGeo, terminalSignMat));
    disposables.push(apronSignMat, terminalSignMat, apronSignGeo, terminalSignGeo);
  }

  // 15. Apron Floodlight Masts
  const mastGeo = new THREE.CylinderGeometry(0.1, 0.18, 4.2, 6);
  const mastHeadGeo = new THREE.BoxGeometry(0.9, 0.25, 0.45);
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
  const mastHeadMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 2.0 });
  nightEmissiveMaterials.push(mastHeadMat);
  disposables.push(mastGeo, mastHeadGeo, mastMat, mastHeadMat);

  const floodCoords = [
    latLonToXZ(40.495, -3.588),
    latLonToXZ(40.491, -3.588),
    latLonToXZ(40.487, -3.588),
    latLonToXZ(40.497, -3.5655),
    latLonToXZ(40.492, -3.5655),
    latLonToXZ(40.497, -3.569),
    latLonToXZ(40.492, -3.569),
    latLonToXZ(40.471, -3.568),
    latLonToXZ(40.466, -3.568),
    latLonToXZ(40.461, -3.568),
  ];
  for (const fc of floodCoords) {
    const m = new THREE.Mesh(mastGeo, mastMat);
    m.position.set(fc.x, 2.1, fc.z);
    const head = new THREE.Mesh(mastHeadGeo, mastHeadMat);
    head.position.set(fc.x, 4.25, fc.z);
    root.add(m, head);
  }

  // 16. Fire Stations (Real Bomberos AENA + North SSEI) & 3-Part GSE Fleet
  const fireSouthPos = latLonToXZ(40.47414, -3.5726);
  const fireNorthPos = latLonToXZ(40.5065, -3.566);
  const fireStationMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const fireRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.25 });
  disposables.push(fireStationMat, fireRedMat);

  for (const fs of [fireNorthPos, fireSouthPos]) {
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.35, 3.6), fireStationMat);
    bldg.position.set(fs.x, 0.68, fs.z);
    bldg.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.28, 3.7), fireRedMat);
    stripe.position.set(fs.x, 1.15, fs.z);
    root.add(bldg, stripe);
    gseSpots.push({ x: fs.x - 1.5, z: fs.z + 2.8, yaw: 0, type: 'fire' });
    gseSpots.push({ x: fs.x + 1.5, z: fs.z + 2.8, yaw: 0, type: 'fire' });
  }

  if (gseSpots.length > 0) {
    const gseChassisGeo = new THREE.BoxGeometry(0.48, 0.14, 0.96);
    const gseBodyGeo = new THREE.BoxGeometry(0.44, 0.34, 0.68);
    const gseCabGeo = new THREE.BoxGeometry(0.42, 0.28, 0.28);
    const gseChassisMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    const gseBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.22 });
    const gseCabMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.45 });

    const gseChassisInst = new THREE.InstancedMesh(gseChassisGeo, gseChassisMat, gseSpots.length);
    const gseInst = new THREE.InstancedMesh(gseBodyGeo, gseBodyMat, gseSpots.length);
    const gseCabInst = new THREE.InstancedMesh(gseCabGeo, gseCabMat, gseSpots.length);

    const gDummy = new THREE.Object3D();
    const gColor = new THREE.Color();
    gseSpots.forEach((g, idx) => {
      const sx = g.type === 'fire' ? 1.35 : g.type === 'tug' ? 0.8 : 1.0;
      const sy = g.type === 'catering' ? 1.45 : 1.0;
      const sz = g.type === 'fuel' ? 1.45 : g.type === 'tug' ? 0.72 : 1.1;

      gDummy.position.set(g.x, 0.1, g.z);
      gDummy.rotation.set(0, g.yaw, 0);
      gDummy.scale.set(sx, 1, sz);
      gDummy.updateMatrix();
      gseChassisInst.setMatrixAt(idx, gDummy.matrix);

      const forwardX = Math.sin(g.yaw);
      const forwardZ = Math.cos(g.yaw);
      gDummy.position.set(g.x - forwardX * 0.1 * sz, 0.28 * sy, g.z - forwardZ * 0.1 * sz);
      gDummy.scale.set(sx, sy, sz);
      gDummy.updateMatrix();
      gseInst.setMatrixAt(idx, gDummy.matrix);
      gColor.setHex(
        g.type === 'fire' ? 0xdc2626 : g.type === 'fuel' ? 0xf8fafc : g.type === 'catering' ? 0xfacc15 : 0x64748b,
      );
      gseInst.setColorAt(idx, gColor);

      gDummy.position.set(g.x + forwardX * 0.34 * sz, 0.26, g.z + forwardZ * 0.34 * sz);
      gDummy.scale.set(sx * 0.94, 1, sz * 0.9);
      gDummy.updateMatrix();
      gseCabInst.setMatrixAt(idx, gDummy.matrix);
    });

    for (const inst of [gseChassisInst, gseInst, gseCabInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    }
    if (gseInst.instanceColor) gseInst.instanceColor.needsUpdate = true;
    disposables.push(gseChassisGeo, gseBodyGeo, gseCabGeo, gseChassisMat, gseBodyMat, gseCabMat);
  }

  // 17. All Madrid-Barajas Hangar Complexes (Iberia La Muñoza, Zona Industrial Norte, Aviación Ejecutiva, Globalia) + Centro de Carga Aérea
  const hangarDoorTex = createHangarDoorTexture(maxAnisotropy, quality, maxTexSize);
  const hangarBodyMat = new THREE.MeshStandardMaterial({
    map: aluRoofTex,
    color: 0xdbe2ea,
    roughness: 0.42,
    metalness: 0.45,
  });
  const hangarDoorMat = new THREE.MeshStandardMaterial({
    map: hangarDoorTex,
    emissiveMap: hangarDoorTex,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.35,
    roughness: 0.48,
    metalness: 0.4,
  });
  const iberiaStripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.25 });
  const globaliaStripeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.28 });
  const execStripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.35 });
  nightEmissiveMaterials.push(hangarDoorMat);
  disposables.push(hangarDoorTex, hangarBodyMat, hangarDoorMat, iberiaStripeMat, globaliaStripeMat, execStripeMat);

  const addDetailedHangarBox = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    yaw: number,
    stripeMat: THREE.MeshStandardMaterial,
    doorSide: 'north' | 'south' | 'east' | 'west' = 'west',
  ) => {
    const hg = new THREE.Group();
    hg.position.set(cx, 0, cz);
    hg.rotation.y = yaw;

    // Main corrugated steel hangar bay shell
    const bodyGeo = new THREE.BoxGeometry(w, h, d);
    normalizeExtrudedUVs(bodyGeo, h, 0.16, 0.25);
    const body = new THREE.Mesh(bodyGeo, hangarBodyMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    hg.add(body);

    // Operator livery header fascia stripe around top eaves
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h * 0.14, d + 0.14), stripeMat);
    stripe.position.y = h * 0.90;
    hg.add(stripe);

    // Signature curved barrel-vault corrugated steel hangar roof + ridge skylight
    const alongZ = d >= w;
    const span = alongZ ? w : d;
    const len = alongZ ? d : w;
    const vaultR = span * 0.5;
    const vaultGeo = new THREE.CylinderGeometry(vaultR, vaultR, len * 0.98, 12, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    if (alongZ) vaultGeo.rotateY(Math.PI / 2);
    vaultGeo.scale(1, 0.28, 1);
    const vault = new THREE.Mesh(vaultGeo, roofAluMat);
    vault.position.y = h;
    vault.castShadow = true;
    hg.add(vault);

    const ridgeSkylight = new THREE.Mesh(
      new THREE.BoxGeometry(alongZ ? span * 0.22 : len * 0.85, 0.12, alongZ ? len * 0.85 : span * 0.22),
      skylightGlassMat,
    );
    ridgeSkylight.position.y = h + vaultR * 0.28 + 0.04;
    hg.add(ridgeSkylight);

    // Giant segmented sliding hangar doors facing apron side
    const doorW = (doorSide === 'north' || doorSide === 'south' ? w : d) * 0.82;
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW, h * 0.78, 0.14), hangarDoorMat);
    if (doorSide === 'west') {
      doorMesh.position.set(-w / 2 - 0.06, h * 0.39, 0);
      doorMesh.rotation.y = Math.PI / 2;
    } else if (doorSide === 'east') {
      doorMesh.position.set(w / 2 + 0.06, h * 0.39, 0);
      doorMesh.rotation.y = Math.PI / 2;
    } else if (doorSide === 'north') {
      doorMesh.position.set(0, h * 0.39, -d / 2 - 0.06);
    } else {
      doorMesh.position.set(0, h * 0.39, d / 2 + 0.06);
    }
    hg.add(doorMesh);

    root.add(hg);
  };

  // Build architectural arched roofs, structural pilasters & sliding doors on ALL 8 real OSM BARAJAS_HANGARS polygons
  for (let i = 0; i < BARAJAS_HANGARS.length; i++) {
    const h = BARAJAS_HANGARS[i];
    const xz = latLonPtsToXZ(h.p);
    const height = h.n === 'Iberia La Muñoza' ? 3.2 : 2.6;

    const hGeo = normalizeExtrudedUVs(buildExtrudedPolygonGeo(h.p, height), height, 0.16, 0.25);
    const hMesh = new THREE.Mesh(hGeo, hangarBodyMat);
    hMesh.castShadow = true;
    hMesh.receiveShadow = true;
    root.add(hMesh);

    // Find longest edge to orient arched roof and sliding doors accurately along the hangar axis
    let bestEdgeLen = 0;
    let bestUx = 1;
    let bestUz = 0;
    let bestEdgeMid = { x: xz[0].x, z: xz[0].z, yaw: 0 };
    for (let e = 0; e < xz.length; e++) {
      const a = xz[e];
      const b = xz[(e + 1) % xz.length];
      const edx = b.x - a.x;
      const edz = b.z - a.z;
      const elen = Math.hypot(edx, edz);
      if (elen > bestEdgeLen) {
        bestEdgeLen = elen;
        bestUx = edx / elen;
        bestUz = edz / elen;
        bestEdgeMid = {
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          yaw: -Math.atan2(edz, edx),
        };
      }
    }

    // Compute Oriented Bounding Box (OBB) along longest axis for a tight, exact arched roof vault
    const perpX = -bestUz;
    const perpZ = bestUx;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const pt of xz) {
      const u = pt.x * bestUx + pt.z * bestUz;
      const v = pt.x * perpX + pt.z * perpZ;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const midU = (minU + maxU) * 0.5;
    const midV = (minV + maxV) * 0.5;
    const obbCx = midU * bestUx + midV * perpX;
    const obbCz = midU * bestUz + midV * perpZ;
    const localLen = Math.max(2, maxU - minU);
    const localWidth = Math.max(2, maxV - minV);

    // Operator livery header band along polygon eaves
    const isIberia = obbCx > 200;
    const isGlobalia = h.n === 'Globalia';
    const stripeMat = isIberia ? iberiaStripeMat : isGlobalia ? globaliaStripeMat : execStripeMat;
    const eavesBand = new THREE.Mesh(buildExtrudedPolygonGeo(h.p, 0.28), stripeMat);
    eavesBand.position.y = height - 0.24;
    eavesBand.scale.set(1.001, 1, 1.001);
    root.add(eavesBand);

    // Arched corrugated hangar roof dome tightly fitted to OBB
    const domeGeo = new THREE.CylinderGeometry(
      localWidth * 0.44,
      localWidth * 0.46,
      localLen * 0.90,
      12,
      1,
      false,
      0,
      Math.PI,
    );
    domeGeo.rotateZ(Math.PI / 2);
    domeGeo.scale(1, 0.28, 1);
    const dome = new THREE.Mesh(domeGeo, roofAluMat);
    dome.position.set(obbCx, height, obbCz);
    dome.rotation.y = bestEdgeMid.yaw;
    dome.castShadow = true;
    root.add(dome);

    if (bestEdgeLen > 3.0) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(bestEdgeLen * 0.78, height * 0.76, 0.22), hangarDoorMat);
      door.position.set(bestEdgeMid.x, height * 0.38, bestEdgeMid.z);
      door.rotation.y = bestEdgeMid.yaw;
      root.add(door);
    }
  }

  // Additional Real Barajas Hangar Bays (Iberia La Muñoza H1 & H2, Zona Industrial Norte, Aviación Ejecutiva PE, Globalia Hangar 2)
  const laMunH1 = latLonToXZ(40.4665, -3.5366);
  const laMunH2 = latLonToXZ(40.4658, -3.5356);
  addDetailedHangarBox(laMunH1.x, laMunH1.z, 10.5, 12.5, 2.9, -Math.PI / 4, iberiaStripeMat, 'west');
  addDetailedHangarBox(laMunH2.x, laMunH2.z, 10.5, 12.5, 2.9, -Math.PI / 4, iberiaStripeMat, 'west');

  const zIndN1 = latLonToXZ(40.4816, -3.5782);
  const zIndN2 = latLonToXZ(40.4823, -3.5772);
  addDetailedHangarBox(zIndN1.x, zIndN1.z, 9.2, 11.5, 2.5, 0.68, globaliaStripeMat, 'east');
  addDetailedHangarBox(zIndN2.x, zIndN2.z, 8.8, 10.5, 2.5, 0.68, execStripeMat, 'east');

  const execW1 = latLonToXZ(40.4992, -3.5892);
  const execW2 = latLonToXZ(40.4982, -3.5892);
  addDetailedHangarBox(execW1.x, execW1.z, 7.6, 8.8, 2.3, 0, execStripeMat, 'east');
  addDetailedHangarBox(execW2.x, execW2.z, 7.6, 8.8, 2.3, 0, execStripeMat, 'east');

  const glob2 = latLonToXZ(40.4562, -3.5590);
  addDetailedHangarBox(glob2.x, glob2.z, 13.5, 10.5, 2.8, 0, globaliaStripeMat, 'north');

  // Hangar Complex Landmarks
  const laMunLabelPos = latLonToXZ(40.4622, -3.5335);
  landmarks.push(
    {
      id: 'lamunoza',
      label: 'Iberia La Muñoza',
      sublabel: 'Hangares 1–6',
      x: laMunLabelPos.x,
      y: 6.2,
      z: laMunLabelPos.z,
      category: 'facility',
    },
    {
      id: 'zona-industrial',
      label: 'Hangares Norte',
      sublabel: 'Zona Industrial',
      x: zIndN1.x + 12,
      y: 5.5,
      z: zIndN1.z + 28,
      category: 'facility',
    },
    {
      id: 'aviacion-ejecutiva',
      label: 'Aviación Ejecutiva',
      sublabel: 'Hangares PE',
      x: execW1.x,
      y: 5.0,
      z: (execW1.z + execW2.z) * 0.5,
      category: 'facility',
    },
    {
      id: 'globalia-hangar',
      label: 'Hangar Globalia',
      sublabel: 'Mantenimiento',
      x: glob2.x,
      y: 5.5,
      z: glob2.z - 8,
      category: 'facility',
    },
  );

  // Centro de Carga Aérea (Detailed Logistics Hangars & Air Cargo Docks South of T1)
  const cargoPos = latLonToXZ(40.4555, -3.568);
  for (let c = 0; c < 4; c++) {
    const wx = cargoPos.x + (c % 2) * 14;
    const wz = cargoPos.z + Math.floor(c / 2) * 10;
    addDetailedHangarBox(wx, wz, 10.2, 6.6, 1.95, 0, c % 2 === 0 ? execStripeMat : globaliaStripeMat, 'north');
  }
  landmarks.push({
    id: 'cargo',
    label: 'Centro de Carga Aérea',
    x: cargoPos.x + 6,
    y: 4.5,
    z: cargoPos.z + 4,
    category: 'facility',
  });

  // Exolum Fuel Farm
  const fuelPos = latLonToXZ(40.4785, -3.566);
  const tankGeo = new THREE.CylinderGeometry(2.1, 2.1, 1.9, 18);
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.25 });
  disposables.push(tankGeo, tankMat);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const tank = new THREE.Mesh(tankGeo, tankMat);
      tank.position.set(fuelPos.x + c * 5.2, 0.95, fuelPos.z + r * 5.2);
      tank.castShadow = true;
      root.add(tank);
    }
  }

  // Barajas VOR/DME Navigation Beacon
  const vorPos = latLonToXZ(40.499, -3.583);
  const vorBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.0, 0.55, 16), concreteMat);
  vorBase.position.set(vorPos.x, 0.28, vorPos.z);
  const vorDome = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.05, 14), ilsWhiteMat);
  vorDome.position.set(vorPos.x, 1.05, vorPos.z);
  root.add(vorBase, vorDome);

  // 18. North & South Control Towers at Real Barajas Locations
  const northTowerPos = latLonToXZ(40.4917, -3.5692);
  const northTower = buildControlTower(
    northTowerPos.x,
    northTowerPos.z,
    7.1,
    concreteMat,
    terminalGlassMaterial,
    warmInteriorMat,
    true,
  );
  root.add(northTower.group);
  beaconMeshes.push(northTower.beacon);
  landmarks.push({
    id: 'tower-north',
    label: 'Torre Norte',
    sublabel: '71 m',
    x: northTowerPos.x,
    y: 10.5,
    z: northTowerPos.z,
    category: 'facility',
  });

  const southTowerPos = latLonToXZ(40.4688, -3.5691);
  const southTower = buildControlTower(
    southTowerPos.x,
    southTowerPos.z,
    5.0,
    concreteMat,
    terminalGlassMaterial,
    warmInteriorMat,
    false,
  );
  root.add(southTower.group);
  beaconMeshes.push(southTower.beacon);
  landmarks.push({
    id: 'tower-south',
    label: 'Torre Sur',
    x: southTowerPos.x,
    y: 8.5,
    z: southTowerPos.z,
    category: 'facility',
  });

  extraSpinners.push(southTower.radarSpinner);

  // Ensure all 3D buildings, towers, bridges, vegetation & lights render after flat ground layers
  root.traverse((obj) => {
    if (obj.userData.isGroundLayer) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(obj as THREE.LineSegments).isLineSegments) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    obj.renderOrder = mat && mat.transparent ? 24 : 20;
  });

  return {
    root,
    radarSpinner: northTower.radarSpinner,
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
