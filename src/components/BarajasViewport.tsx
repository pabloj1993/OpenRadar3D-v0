import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AirportSpec } from '../data/airports.ts';
import { getAirportCameraPresets } from '../data/airports.ts';
import type { CameraPresetId, GraphicsQuality, LightingMode, LiveAircraft } from '../types/flight.ts';
import {
  createAircraftInstance,
  createSharedAircraftResources,
  stepAircraftKinematics,
  updateAircraftTarget,
  type AircraftInstance,
} from '../three/aircraftBuilder.ts';
import { buildBarajasAirport, type AirportSceneHandles } from '../three/airportBuilder.ts';
import { setActiveAirportGeo } from '../three/coordinates.ts';
import { buildGenericAirport } from '../three/genericAirportBuilder.ts';
import { buildSpanishAirport } from '../three/spanishAirportBuilder.ts';

interface BarajasViewportProps {
  airport: AirportSpec;
  flights: LiveAircraft[];
  flightsTimestamp: string | null;
  selectedFlightId: string | null;
  onSelectFlight: (id: string | null) => void;
  lightingMode: LightingMode;
  graphicsQuality: GraphicsQuality;
  visibilityScale: number;
  showTrails: boolean;
  showLabels: boolean;
  followSelected: boolean;
  onStopFollowing: () => void;
  cameraCommand: { presetId: CameraPresetId; seq: number } | null;
  focusFlightSeq: number;
  isActive?: boolean;
}

const _projVec = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function BarajasViewport({
  airport: activeAirport,
  flights,
  flightsTimestamp,
  selectedFlightId,
  onSelectFlight,
  lightingMode,
  graphicsQuality,
  visibilityScale,
  showTrails,
  showLabels,
  followSelected,
  onStopFollowing,
  cameraCommand,
  focusFlightSeq,
  isActive = true,
}: BarajasViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsLayerRef = useRef<HTMLDivElement | null>(null);
  const landmarksLayerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const lastAirportIcaoRef = useRef<string>(activeAirport.icao);

  const stateRef = useRef({
    flights,
    flightsTimestamp,
    selectedFlightId,
    lightingMode,
    visibilityScale,
    showTrails,
    showLabels,
    followSelected,
    isActive,
  });
  stateRef.current = {
    flights,
    flightsTimestamp,
    selectedFlightId,
    lightingMode,
    visibilityScale,
    showTrails,
    showLabels,
    followSelected,
    isActive,
  };

  const callbacksRef = useRef({ onSelectFlight, onStopFollowing });
  callbacksRef.current = { onSelectFlight, onStopFollowing };

  const syncFlightsRef = useRef<((list: LiveAircraft[], timestamp: string | null) => void) | null>(null);
  const applyLightingRef = useRef<((mode: LightingMode) => void) | null>(null);
  const cameraPoseRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    pos: new THREE.Vector3(-420, 310, 440),
    target: new THREE.Vector3(0, 0, -25),
  });
  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(-420, 310, 440),
    target: new THREE.Vector3(0, 0, -25),
  });

  const aircraftMapRef = useRef<Map<string, AircraftInstance>>(new Map());

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isLowQuality = graphicsQuality === 'low';
    const isHighQuality = graphicsQuality === 'high';

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isLowQuality,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const targetPixelRatio = isSoftwareGl
      ? 1
      : isLowQuality
        ? 1
        : isHighQuality
          ? Math.min(window.devicePixelRatio, 2.5)
          : Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(targetPixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl && !isLowQuality;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    const preventContextMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener('contextmenu', preventContextMenu);
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x0b1220, 0.00021);

    let envTex: THREE.Texture | null = null;
    if (!isLowQuality) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();
    }

    if (lastAirportIcaoRef.current !== activeAirport.icao) {
      const overviewPreset = getAirportCameraPresets(activeAirport)[0];
      if (overviewPreset) {
        cameraPoseRef.current.pos.set(...overviewPreset.position);
        cameraPoseRef.current.target.set(...overviewPreset.target);
      }
      cameraTransitionRef.current.active = false;
      lastAirportIcaoRef.current = activeAirport.icao;
    }

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.75, 9500);
    camera.position.copy(cameraPoseRef.current.pos);

    // Map-style controls: LEFT click drag moves/pans the map horizontally; RIGHT click drag rotates 3D view; Wheel zooms!
    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(cameraPoseRef.current.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.screenSpacePanning = false;
    controls.panSpeed = 1.25;
    controls.rotateSpeed = 0.78;
    controls.zoomSpeed = 1.28;
    controls.minDistance = 2.2;
    controls.maxDistance = 3800;
    controls.maxPolarAngle = Math.PI / 2 - 0.012;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };

    controls.addEventListener('start', () => {
      cameraTransitionRef.current.active = false;
      if (stateRef.current.followSelected) {
        callbacksRef.current.onStopFollowing();
      }
    });

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffedd5, 1.9);
    sunLight.position.set(-420, 340, 260);
    sunLight.castShadow = !isSoftwareGl && !isLowQuality;
    const shadowSize = isHighQuality ? 4096 : 2048;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 40;
    sunLight.shadow.camera.far = 1800;
    const d = isHighQuality ? 560 : 540;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.48);
    rimLight.position.set(360, 180, -420);
    scene.add(rimLight);

    const hwMaxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const effectiveAnisotropy = isLowQuality
      ? Math.min(2, hwMaxAnisotropy)
      : isHighQuality
        ? hwMaxAnisotropy
        : Math.min(8, hwMaxAnisotropy);
    const maxTexSize = renderer.capabilities.maxTextureSize;

    setActiveAirportGeo(activeAirport.lat, activeAirport.lon, activeAirport.elevationFt);

    const airport: AirportSceneHandles =
      activeAirport.icao === 'LEMD'
        ? buildBarajasAirport(effectiveAnisotropy, graphicsQuality, maxTexSize)
        : activeAirport.sceneType === 'detailed-es-3d'
          ? buildSpanishAirport(activeAirport, effectiveAnisotropy, graphicsQuality, maxTexSize)
          : buildGenericAirport(activeAirport, effectiveAnisotropy, graphicsQuality, maxTexSize);
    scene.add(airport.root);

    const aircraftGroup = new THREE.Group();
    scene.add(aircraftGroup);
    const sharedAircraft = createSharedAircraftResources(
      effectiveAnisotropy,
      graphicsQuality,
      maxTexSize,
    );
    const aircraftMap = aircraftMapRef.current;

    // DOM label pools
    const labelElements = new Map<string, HTMLButtonElement>();
    const landmarkElements = new Map<string, HTMLDivElement>();

    if (landmarksLayerRef.current) {
      for (const lm of airport.landmarks) {
        const el = document.createElement('div');
        el.className =
          'pointer-events-none absolute top-0 left-0 -translate-x-1/2 -translate-y-full px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap border';
        el.style.backgroundColor = 'rgba(11, 16, 27, 0.78)';
        el.style.borderColor =
          lm.category === 'runway'
            ? 'rgba(250, 204, 21, 0.35)'
            : lm.category === 'terminal'
              ? 'rgba(148, 163, 184, 0.32)'
              : 'rgba(100, 116, 139, 0.25)';
        el.style.color =
          lm.category === 'runway'
            ? '#fde047'
            : lm.category === 'terminal'
              ? '#f8fafc'
              : '#cbd5e1';
        el.textContent = lm.sublabel ? `${lm.label} · ${lm.sublabel}` : lm.label;
        landmarksLayerRef.current.appendChild(el);
        landmarkElements.set(lm.id, el);
      }
    }

    const applyLighting = (mode: LightingMode) => {
      const sky = airport.skyUniforms;
      if (mode === 'day') {
        scene.background = new THREE.Color(0x93c5fd);
        scene.fog = new THREE.FogExp2(0xbad6f2, 0.00011);
        scene.environmentIntensity = 1.15;
        hemiLight.color.setHex(0xe0f2fe);
        hemiLight.groundColor.setHex(0x78716c);
        hemiLight.intensity = 1.08;
        sunLight.color.setHex(0xfffbeb);
        sunLight.intensity = 3.15;
        sunLight.position.set(-280, 620, 240);
        rimLight.color.setHex(0x93c5fd);
        rimLight.intensity = 0.35;
        renderer.toneMappingExposure = 1.06;

        sky.uZenithColor.value.setHex(0x1d4ed8);
        sky.uMidColor.value.setHex(0x5ca4f6);
        sky.uHorizonColor.value.setHex(0xbae6fd);
        sky.uSunColor.value.setHex(0xfffbeb);
        sky.uSunDir.value.copy(sunLight.position).normalize();
        sky.uSunGlow.value = 0.72;
        sky.uStarIntensity.value = 0.0;

        for (const m of airport.nightEmissiveMaterials) m.emissiveIntensity = 0.06;
        airport.runwayLightMaterials.white.emissiveIntensity = 0.45;
        airport.runwayLightMaterials.green.emissiveIntensity = 0.45;
        airport.runwayLightMaterials.red.emissiveIntensity = 0.55;
        airport.runwayLightMaterials.blue.emissiveIntensity = 0.35;
        airport.runwayLightMaterials.amber.emissiveIntensity = 0.45;
      } else if (mode === 'dusk') {
        scene.background = new THREE.Color(0xe88a2e);
        scene.fog = new THREE.FogExp2(0xe68b38, 0.00013);
        scene.environmentIntensity = 0.58;
        hemiLight.color.setHex(0xfcd39a);
        hemiLight.groundColor.setHex(0x573b1f);
        hemiLight.intensity = 0.72;
        sunLight.color.setHex(0xffa845);
        sunLight.intensity = 2.65;
        sunLight.position.set(-760, 72, 180);
        rimLight.color.setHex(0xf59e0b);
        rimLight.intensity = 0.5;
        renderer.toneMappingExposure = 1.12;

        sky.uZenithColor.value.setHex(0x224175);
        sky.uMidColor.value.setHex(0xf38b22);
        sky.uHorizonColor.value.setHex(0xffa438);
        sky.uSunColor.value.setHex(0xffd27a);
        sky.uSunDir.value.copy(sunLight.position).normalize();
        sky.uSunGlow.value = 1.35;
        sky.uStarIntensity.value = 0.15;

        for (const m of airport.nightEmissiveMaterials) m.emissiveIntensity = 1.35;
        airport.runwayLightMaterials.white.emissiveIntensity = 2.6;
        airport.runwayLightMaterials.green.emissiveIntensity = 2.5;
        airport.runwayLightMaterials.red.emissiveIntensity = 2.9;
        airport.runwayLightMaterials.blue.emissiveIntensity = 2.1;
        airport.runwayLightMaterials.amber.emissiveIntensity = 2.6;
      } else {
        scene.background = new THREE.Color(0x030712);
        scene.fog = new THREE.FogExp2(0x030712, 0.00024);
        scene.environmentIntensity = 0.09;
        hemiLight.color.setHex(0x1e293b);
        hemiLight.groundColor.setHex(0x04070f);
        hemiLight.intensity = 0.28;
        sunLight.color.setHex(0x60a5fa);
        sunLight.intensity = 0.45;
        sunLight.position.set(340, 460, -300);
        rimLight.color.setHex(0x38bdf8);
        rimLight.intensity = 0.22;
        renderer.toneMappingExposure = 1.22;

        sky.uZenithColor.value.setHex(0x020617);
        sky.uMidColor.value.setHex(0x081124);
        sky.uHorizonColor.value.setHex(0x0f172a);
        sky.uSunColor.value.setHex(0x60a5fa);
        sky.uSunDir.value.copy(sunLight.position).normalize();
        sky.uSunGlow.value = 0.0;
        sky.uStarIntensity.value = 1.0;

        for (const m of airport.nightEmissiveMaterials) m.emissiveIntensity = 2.35;
        airport.runwayLightMaterials.white.emissiveIntensity = 4.2;
        airport.runwayLightMaterials.green.emissiveIntensity = 4.0;
        airport.runwayLightMaterials.red.emissiveIntensity = 4.6;
        airport.runwayLightMaterials.blue.emissiveIntensity = 3.4;
        airport.runwayLightMaterials.amber.emissiveIntensity = 4.0;
      }
    };
    applyLightingRef.current = applyLighting;
    applyLighting(stateRef.current.lightingMode);

    const syncFlights = (incoming: LiveAircraft[], _timestamp: string | null) => {
      setActiveAirportGeo(activeAirport.lat, activeAirport.lon, activeAirport.elevationFt);
      const fetchAgeSec = 0.25;

      const incomingIds = new Set(incoming.map((f) => f.id));

      for (const [id, inst] of aircraftMap.entries()) {
        if (!incomingIds.has(id)) {
          inst.dispose();
          aircraftMap.delete(id);
          const lbl = labelElements.get(id);
          if (lbl) {
            lbl.remove();
            labelElements.delete(id);
          }
        }
      }

      for (const flight of incoming) {
        const existing = aircraftMap.get(flight.id);
        if (existing) {
          updateAircraftTarget(existing, flight, fetchAgeSec);
        } else {
          const created = createAircraftInstance(
            flight,
            sharedAircraft,
            aircraftGroup,
            stateRef.current.visibilityScale,
            stateRef.current.showTrails,
            fetchAgeSec,
          );
          // Also make ground ring clickable on Layer 1
          created.groundMarker.layers.set(1);
          created.groundMarker.userData.aircraftId = flight.id;
          aircraftMap.set(flight.id, created);
        }
      }
    };
    syncFlightsRef.current = syncFlights;
    syncFlights(stateRef.current.flights, stateRef.current.flightsTimestamp);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0, button: 0 };
    let lastHoverCheck = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY, button: ev.button };
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (pointerDownPos.button !== 0) return;
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return; // Panning map, not clicking an aircraft
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(aircraftGroup.children, true);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.aircraftId as string | undefined;
        if (hitId) {
          callbacksRef.current.onSelectFlight(hitId);
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 65) return;
      lastHoverCheck = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(aircraftGroup.children, true);
      canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    const timer = new THREE.Timer();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const curState = stateRef.current;
      if (!curState.isActive) {
        timer.update();
        frameId = window.setTimeout(tick, 200);
        return;
      }
      timer.update();
      const dt = Math.min(0.1, Math.max(0.0005, timer.getDelta()));
      const elapsed = timer.getElapsed();

      airport.radarSpinner.rotation.y += dt * 1.65;
      for (const sp of airport.extraSpinners) {
        sp.rotation.y += dt * 2.1;
      }
      const beaconPulse = 1.6 + Math.sin(elapsed * 3.1) * 1.4;
      for (const b of airport.beaconMeshes) {
        (b.material as THREE.MeshStandardMaterial).emissiveIntensity = beaconPulse;
      }

      for (const inst of aircraftMap.values()) {
        stepAircraftKinematics(
          inst,
          dt,
          inst.id === curState.selectedFlightId,
          curState.visibilityScale,
          curState.showTrails,
          sharedAircraft,
        );
      }

      if (curState.followSelected && curState.selectedFlightId) {
        const targetInst = aircraftMap.get(curState.selectedFlightId);
        if (targetInst) {
          _desiredTarget.set(targetInst.currentX, targetInst.currentY, targetInst.currentZ);
          const backX = -Math.sin(targetInst.currentHeadingRad) * 18;
          const backZ = Math.cos(targetInst.currentHeadingRad) * 18;
          _desiredCamPos.set(
            targetInst.currentX + backX + 8,
            targetInst.currentY + 8.5,
            targetInst.currentZ + backZ + 8,
          );
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 3.8, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 3.8, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 3.8, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 4.5, dt);
        }
      } else if (cameraTransitionRef.current.active) {
        const dest = cameraTransitionRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, dest.pos.x, 4.6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, dest.pos.y, 4.6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, dest.pos.z, 4.6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, dest.target.x, 4.6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, dest.target.y, 4.6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, dest.target.z, 4.6, dt);

        if (
          camera.position.distanceToSquared(dest.pos) < 0.8 &&
          controls.target.distanceToSquared(dest.target) < 0.8
        ) {
          dest.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const cw = container.clientWidth || window.innerWidth;
      const ch = container.clientHeight || window.innerHeight;
      const showLabelsNow = curState.showLabels;

      // Project airport landmark labels (T4, T4S, T1-T3, Pistas, Torres)
      if (landmarksLayerRef.current) {
        for (const lm of airport.landmarks) {
          const el = landmarkElements.get(lm.id);
          if (!el) continue;
          if (!showLabelsNow) {
            el.style.display = 'none';
            continue;
          }
          _projVec.set(lm.x, lm.y, lm.z);
          _projVec.project(camera);
          if (_projVec.z > 1 || _projVec.z < -1) {
            el.style.display = 'none';
            continue;
          }
          const camDist = camera.position.distanceTo(_projVec.set(lm.x, lm.y, lm.z));
          if (camDist > 2200) {
            el.style.display = 'none';
            continue;
          }
          _projVec.project(camera);
          const sx = (_projVec.x * 0.5 + 0.5) * cw;
          const sy = (-_projVec.y * 0.5 + 0.5) * ch;
          if (sx < 40 || sx > cw - 40 || sy < 50 || sy > ch - 85) {
            el.style.display = 'none';
            continue;
          }
          el.style.display = 'block';
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        }
      }

      // Project clickable aircraft callsign markers
      if (labelsLayerRef.current) {
        for (const inst of aircraftMap.values()) {
          const isSelected = inst.id === curState.selectedFlightId;
          let lbl = labelElements.get(inst.id);

          if (!showLabelsNow && !isSelected) {
            if (lbl) lbl.style.display = 'none';
            continue;
          }

          _projVec.set(inst.currentX, inst.currentY + 2.3 * curState.visibilityScale, inst.currentZ);
          _projVec.project(camera);

          if (_projVec.z > 1 || _projVec.z < -1) {
            if (lbl) lbl.style.display = 'none';
            continue;
          }

          const sx = (_projVec.x * 0.5 + 0.5) * cw;
          const sy = (-_projVec.y * 0.5 + 0.5) * ch;
          if (sx < -40 || sx > cw + 40 || sy < 40 || sy > ch - 70) {
            if (lbl) lbl.style.display = 'none';
            continue;
          }

          const camDist = camera.position.distanceTo(inst.airframe.position);
          if (!isSelected && camDist > 2100) {
            if (lbl) lbl.style.display = 'none';
            continue;
          }

          if (!lbl) {
            lbl = document.createElement('button');
            lbl.type = 'button';
            lbl.className =
              'pointer-events-auto absolute top-0 left-0 -translate-x-1/2 -translate-y-full px-2 py-0.5 rounded text-[11px] font-mono-tabular whitespace-nowrap border transition-colors cursor-pointer shadow-md';
            lbl.addEventListener('pointerdown', (e) => e.stopPropagation());
            lbl.addEventListener('pointerup', (e) => e.stopPropagation());
            lbl.addEventListener('click', (e) => {
              e.stopPropagation();
              callbacksRef.current.onSelectFlight(inst.id);
            });
            labelsLayerRef.current.appendChild(lbl);
            labelElements.set(inst.id, lbl);
          }

          const altText = inst.data.onGround
            ? 'GND'
            : `${Math.round(inst.data.altitudeFt / 100).toString().padStart(3, '0')}`;
          const displayFlight = inst.data.flightNumber || inst.data.callsign;
          const modelShort = inst.data.aircraftType ? ` · ${inst.data.aircraftType}` : '';
          const desiredText = `${displayFlight}${modelShort} · FL${altText}`;
          if (lbl.textContent !== desiredText) {
            lbl.textContent = desiredText;
          }

          lbl.style.display = 'block';
          lbl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          if (isSelected) {
            lbl.style.backgroundColor = 'rgba(14, 165, 233, 0.96)';
            lbl.style.borderColor = 'rgba(224, 242, 254, 0.95)';
            lbl.style.color = '#ffffff';
            lbl.style.zIndex = '28';
          } else {
            lbl.style.backgroundColor = 'rgba(9, 13, 22, 0.88)';
            lbl.style.borderColor = inst.data.airlineColor;
            lbl.style.color = '#f1f5f9';
            lbl.style.zIndex = '16';
          }
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cameraPoseRef.current.pos.copy(camera.position);
      cameraPoseRef.current.target.copy(controls.target);

      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      timer.dispose();
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('contextmenu', preventContextMenu);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      for (const inst of aircraftMap.values()) inst.dispose();
      aircraftMap.clear();
      for (const lbl of labelElements.values()) lbl.remove();
      labelElements.clear();
      for (const el of landmarkElements.values()) el.remove();
      landmarkElements.clear();
      sharedAircraft.dispose();
      airport.dispose();
      envTex?.dispose();
      controls.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [graphicsQuality, activeAirport.icao]);

  useEffect(() => {
    syncFlightsRef.current?.(flights, flightsTimestamp);
  }, [flights, flightsTimestamp]);

  useEffect(() => {
    applyLightingRef.current?.(lightingMode);
  }, [lightingMode]);

  useEffect(() => {
    if (!cameraCommand) return;
    const preset = getAirportCameraPresets(activeAirport).find((p) => p.id === cameraCommand.presetId);
    if (!preset) return;
    cameraTransitionRef.current.pos.set(...preset.position);
    cameraTransitionRef.current.target.set(...preset.target);
    cameraTransitionRef.current.active = true;
  }, [cameraCommand, activeAirport]);

  useEffect(() => {
    if (!focusFlightSeq || !selectedFlightId) return;
    const inst = aircraftMapRef.current.get(selectedFlightId);
    if (!inst) return;
    cameraTransitionRef.current.target.set(inst.currentX, inst.currentY, inst.currentZ);
    cameraTransitionRef.current.pos.set(
      inst.currentX + 12,
      Math.max(4.5, inst.currentY + 6.5),
      inst.currentZ + 14,
    );
    cameraTransitionRef.current.active = true;
  }, [focusFlightSeq, selectedFlightId]);

  if (contextLost) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#070B12] text-slate-200 p-8">
        <div className="max-w-md border border-white/10 bg-[#0B101B] rounded-xl p-6 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-white">
            Contexto WebGL suspendido
          </h2>
          <p className="text-sm text-slate-400">
            El navegador suspendió temporalmente la aceleración gráfica 3D para {activeAirport.shortName}.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-sm font-medium bg-sky-500 text-white rounded-lg hover:bg-sky-400 transition-colors cursor-pointer"
          >
            Recargar visor 3D
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />
      <div
        ref={landmarksLayerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      />
      <div
        ref={labelsLayerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      />
    </div>
  );
}
