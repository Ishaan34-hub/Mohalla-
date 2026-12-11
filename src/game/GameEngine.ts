import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ProceduralAudioEngine } from './audio';
import { CharacterRig, createCharacterRig, createVehicleRig, VehicleRig } from './models';
import { createProceduralTextureSet, ProceduralTextureSet } from './textures';
import {
  ActiveMissionState,
  ControlInputs,
  GameHudState,
  GameSettings,
  InteractiveBuildingInfo,
  MinimapEntity,
  MissionDef,
  ScreenMode,
  VehicleType,
} from './types';
import {
  buildIndianNeighborhood,
  ColliderBox,
  NeighborhoodWorld,
} from './world';

interface DriveableVehicle {
  id: string;
  name: string;
  type: VehicleType;
  rig: VehicleRig;
  x: number;
  z: number;
  heading: number;
  speed: number; // m/s signed
  steerAngle: number;
  maxSpeed: number;
  accel: number;
  health: number;
}

interface TrafficAgent {
  rig: VehicleRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
  targetSpeed: number;
  waypoints: [number, number][];
  wpIndex: number;
  honkCooldown: number;
}

interface PedestrianAgent {
  rig: CharacterRig;
  x: number;
  z: number;
  heading: number;
  walkPhase: number;
  waypoints: [number, number][];
  wpIndex: number;
  speed: number;
}

// Pre-allocated scratch math objects (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();

function shortestAngleDiff(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;
  private world: NeighborhoodWorld;
  public audio: ProceduralAudioEngine;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyMat: THREE.ShaderMaterial;
  private starPoints: THREE.Points;
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainCount = 650;

  private playerRig: CharacterRig;
  private playerX = -10;
  private playerY = 0.12;
  private playerZ = -7.8;
  private playerVy = 0;
  private playerHeading = Math.PI * 0.15;
  private playerWalkPhase = 0;
  private footstepTimer = 0;
  private playerHealth = 100;
  private playerStamina = 100;
  private playerCash = 500;
  private missionsCompleted = 0;

  private camYaw = 0.25;
  private camPitch = 0.34;
  private camPos = new THREE.Vector3(-12, 4, -14);
  private camLook = new THREE.Vector3(-10, 1.4, -7.8);
  private menuOrbitAngle = 0.4;

  private vehicles: DriveableVehicle[] = [];
  private activeVehicle: DriveableVehicle | null = null;
  private traffic: TrafficAgent[] = [];
  private pedestrians: PedestrianAgent[] = [];

  private buildingRings: THREE.Mesh[] = [];
  private missionBeacon: THREE.Group;
  private missionRingMat: THREE.MeshBasicMaterial;
  private activeMission: ActiveMissionState | null = null;
  private missionBanner: GameHudState['missionBanner'] = null;
  private bannerTimer = 0;

  private settings: GameSettings;
  private screenMode: ScreenMode = 'menu';
  private inputs: ControlInputs = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jump: false,
    accelerate: false,
    brake: false,
    steer: 0,
    horn: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
  };
  private hornWasDown = false;
  private jumpWasDown = false;

  private timeNormalized = 0.46; // Starts around bright late morning / midday
  private lightningFlash = 0;
  private hudEmitAccum = 0;
  private fpsSamples = 0;
  private fpsTimer = 0;
  private currentFps = 60;

  private frameId = 0;
  private lastTimestamp = performance.now();
  private lastRenderTimestamp = performance.now();
  private disposed = false;
  private onHudUpdate: (hud: GameHudState) => void;
  private onContextLostCb: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (hud: GameHudState) => void,
    onContextLost: (lost: boolean) => void
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onHudUpdate = onHudUpdate;
    this.onContextLostCb = onContextLost;
    this.audio = new ProceduralAudioEngine();

    // Software WebGL probe
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && initialSettings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialSettings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.applyQualityPixelRatio();
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xbfd8eb, 0.0052);

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      420
    );

    // Studio Environment Reflection (RoomEnvironment) for realistic car clearcoat & chrome
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = initialSettings.graphicsQuality === 'high' ? 1.15 : 0.78;
    pmrem.dispose();

    // Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x9bd1ff, 0x7c5b3e, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.9);
    this.sunLight.position.set(45, 72, 35);
    this.sunLight.castShadow = true;
    const initialShadowSize =
      !this.isSoftwareGl && initialSettings.graphicsQuality === 'high' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = initialSettings.graphicsQuality === 'high' ? 66 : 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 1.6;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2563eb) },
        bottomColor: { value: new THREE.Color(0xc7e0f4) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
        sunColor: { value: new THREE.Color(0xfff3c4) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.4, 0.0, 1.0);
          vec3 sky = mix(bottomColor, topColor, pow(h, 0.65));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          sky += sunColor * pow(sunDot, 220.0) * 1.4;
          sky += sunColor * pow(sunDot, 16.0) * 0.22;
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 16), this.skyMat);
    this.scene.add(skyDome);

    // Night Stars
    const starGeo = new THREE.BufferGeometry();
    const starVerts = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 285;
      starVerts[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starVerts[i * 3 + 1] = Math.cos(phi) * r + 15;
      starVerts[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starVerts, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, transparent: true, opacity: 0 })
    );
    this.scene.add(this.starPoints);

    // Rain particle system
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 48;
      const ry = Math.random() * 26;
      const rz = (Math.random() - 0.5) * 48;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.14;
      this.rainPositions[i * 6 + 4] = ry - 0.85;
      this.rainPositions[i * 6 + 5] = rz - 0.08;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.45 })
    );
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Procedural Textures & World (1024px PBR on High Graphics)
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const useHighResTex = !this.isSoftwareGl && initialSettings.graphicsQuality === 'high';
    this.textures = createProceduralTextureSet(maxAniso, useHighResTex);
    this.world = buildIndianNeighborhood(
      this.textures,
      initialSettings.areaName,
      initialSettings.city,
      maxAniso,
      this.isSoftwareGl,
      initialSettings.mapId
    );
    this.scene.add(this.world.root);

    // Interactive Building Floor Rings
    this.world.interactiveBuildings.forEach((b) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.45, 1.8, 28),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.82,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(b.x, 0.16, b.z);
      this.scene.add(ring);
      this.buildingRings.push(ring);
    });

    // Active Mission Beacon
    this.missionBeacon = new THREE.Group();
    this.missionRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const mRing = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.0, 32), this.missionRingMat);
    mRing.rotation.x = -Math.PI / 2;
    mRing.position.y = 0.18;
    const mBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.1, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mBeam.position.y = 12;
    this.missionBeacon.add(mRing, mBeam);
    this.missionBeacon.visible = false;
    this.scene.add(this.missionBeacon);

    // Player Character
    this.playerRig = createCharacterRig(0xea580c, 0x1e293b, 0xc68b59, true);
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerHeading;
    this.scene.add(this.playerRig.root);

    // Driveable Vehicles
    this.spawnVehicles(initialSettings.platePrefix);

    // Traffic & Pedestrians
    this.spawnTraffic(initialSettings.platePrefix);
    this.spawnPedestrians();

    // Apply initial settings
    this.applySettings(initialSettings);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostCb(true);
  };

  private handleContextRestored = () => {
    this.onContextLostCb(false);
  };

  private spawnVehicles(platePrefix: string) {
    const specs: {
      id: string;
      name: string;
      type: VehicleType;
      color: number;
      x: number;
      z: number;
      heading: number;
      maxSpeed: number;
      accel: number;
      plateSuffix: string;
    }[] = [
      {
        id: 'thar_red',
        name: 'Sherpa 4x4 (Thar)',
        type: 'thar',
        color: 0xb91c1c,
        x: 18.5,
        z: -7.5,
        heading: -Math.PI * 0.5,
        maxSpeed: 28,
        accel: 13.5,
        plateSuffix: 'TH 4004',
      },
      {
        id: 'thar_olive',
        name: 'Sherpa 4x4 Olive',
        type: 'thar',
        color: 0x3f6212,
        x: -10.5,
        z: -7.5,
        heading: Math.PI * 0.5,
        maxSpeed: 28,
        accel: 13.5,
        plateSuffix: 'AK 7711',
      },
      {
        id: 'bike_bullet',
        name: 'Toofan 350 Cruiser',
        type: 'bike',
        color: 0x111827,
        x: -15.5,
        z: -8.2,
        heading: Math.PI * 0.35,
        maxSpeed: 31,
        accel: 16.5,
        plateSuffix: 'RE 0350',
      },
      {
        id: 'auto_tuk',
        name: 'Mohalla Auto-Rickshaw',
        type: 'auto',
        color: 0x15803d,
        x: -14,
        z: 7.5,
        heading: Math.PI * 0.5,
        maxSpeed: 19,
        accel: 11,
        plateSuffix: 'AU 2098',
      },
      {
        id: 'hatch_blue',
        name: 'Vayu City Hatch',
        type: 'hatch',
        color: 0x1d4ed8,
        x: 16,
        z: 48.2,
        heading: -Math.PI * 0.5,
        maxSpeed: 26,
        accel: 13,
        plateSuffix: 'VX 9921',
      },
    ];

    specs.forEach((s) => {
      const rig = createVehicleRig(s.type, s.color, `${platePrefix} ${s.plateSuffix}`, this.textures.contactShadow, !this.isSoftwareGl);
      rig.group.position.set(s.x, 0.03, s.z);
      rig.group.rotation.y = s.heading;
      this.scene.add(rig.group);
      this.vehicles.push({
        id: s.id,
        name: s.name,
        type: s.type,
        rig,
        x: s.x,
        z: s.z,
        heading: s.heading,
        speed: 0,
        steerAngle: 0,
        maxSpeed: s.maxSpeed,
        accel: s.accel,
        health: 100,
      });
    });
  }

  private spawnTraffic(platePrefix: string) {
    // 4 AI cars driving left-hand-drive loops along the neighborhood grid
    const loopOuter: [number, number][] = [
      [-62.5, -52.5],
      [62.5, -52.5],
      [62.5, 52.5],
      [-62.5, 52.5],
    ];
    const loopInner: [number, number][] = [
      [-2.5, -52.5],
      [62.5, -52.5],
      [62.5, 2.5],
      [-2.5, 2.5],
    ];
    const loopCross: [number, number][] = [
      [2.5, 52.5],
      [-62.5, 52.5],
      [-62.5, -2.5],
      [2.5, -2.5],
    ];

    const loopOuterDhayari: [number, number][] = [
      [-117.5, -107.5],
      [117.5, -107.5],
      [117.5, 112.5],
      [-117.5, 112.5],
    ];

    const configs: { type: VehicleType; color: number; loop: [number, number][]; startIdx: number; speed: number }[] = [
      { type: 'hatch', color: 0xe2e8f0, loop: loopOuter, startIdx: 0, speed: 9.5 },
      { type: 'auto', color: 0x166534, loop: loopOuter, startIdx: 2, speed: 7.5 },
      { type: 'thar', color: 0x1e293b, loop: loopInner, startIdx: 1, speed: 10.5 },
      { type: 'bike', color: 0x991b1b, loop: loopCross, startIdx: 0, speed: 11 },
      ...(this.settings.mapId === 'pune_dhayari'
        ? ([
            { type: 'thar', color: 0xb45309, loop: loopOuterDhayari, startIdx: 0, speed: 11.2 },
            { type: 'auto', color: 0x15803d, loop: loopOuterDhayari, startIdx: 2, speed: 8.2 },
          ] as { type: VehicleType; color: number; loop: [number, number][]; startIdx: number; speed: number }[])
        : []),
    ];

    configs.forEach((cfg, idx) => {
      const rig = createVehicleRig(
        cfg.type,
        cfg.color,
        `${platePrefix} TR ${110 + idx}`,
        this.textures.contactShadow,
        !this.isSoftwareGl && this.settings.graphicsQuality === 'high'
      );
      const p = cfg.loop[cfg.startIdx];
      const nextP = cfg.loop[(cfg.startIdx + 1) % cfg.loop.length];
      const heading = Math.atan2(nextP[0] - p[0], nextP[1] - p[1]);
      rig.group.position.set(p[0], 0.03, p[1]);
      rig.group.rotation.y = heading;
      this.scene.add(rig.group);
      this.traffic.push({
        rig,
        x: p[0],
        z: p[1],
        heading,
        speed: cfg.speed,
        targetSpeed: cfg.speed,
        waypoints: cfg.loop,
        wpIndex: (cfg.startIdx + 1) % cfg.loop.length,
        honkCooldown: 0,
      });
    });
  }

  private spawnPedestrians() {
    const shirtPalette = [0xf59e0b, 0x0ea5e9, 0x10b981, 0xe11d48, 0xf8fafc, 0x8b5cf6];
    const pantsPalette = [0x1e293b, 0x334155, 0x451a03, 0x1f2937];
    const paths: [number, number][][] = [
      [[-54, -7], [-8, -7], [-8, -46], [-54, -46]],
      [[8, -7], [54, -7], [54, -46], [8, -46]],
      [[-54, 7], [-8, 7], [-8, 46], [-54, 46]],
      [[8, 7], [54, 7], [54, 46], [8, 46]],
      [[-32, -8], [-8, -8], [-8, 18], [-32, 18]],
    ];

    for (let i = 0; i < 10; i++) {
      const path = paths[i % paths.length];
      const startIdx = i % path.length;
      const p = path[startIdx];
      const rig = createCharacterRig(
        shirtPalette[i % shirtPalette.length],
        pantsPalette[i % pantsPalette.length],
        0xb97a4b,
        i % 3 === 0
      );
      rig.root.position.set(p[0], 0.12, p[1]);
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: p[0],
        z: p[1],
        heading: 0,
        walkPhase: Math.random() * Math.PI * 2,
        waypoints: path,
        wpIndex: (startIdx + 1) % path.length,
        speed: 1.45 + (i % 3) * 0.25,
      });
    }
  }

  public getMissions(): MissionDef[] {
    return this.world.missions;
  }

  public applySettings(next: GameSettings) {
    const mapChanged = next.mapId !== this.settings.mapId;
    const areaChanged = next.areaName !== this.settings.areaName || next.city !== this.settings.city;
    const qualityChanged = next.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = { ...next };

    if (mapChanged) {
      this.scene.remove(this.world.root);
      this.world.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.world = buildIndianNeighborhood(
        this.textures,
        next.areaName,
        next.city,
        maxAniso,
        this.isSoftwareGl,
        next.mapId
      );
      this.scene.add(this.world.root);
      this.buildingRings.forEach((ring, i) => {
        const b = this.world.interactiveBuildings[i];
        if (b) ring.position.set(b.x, 0.16, b.z);
      });
      this.activeMission = null;
      this.missionBeacon.visible = false;

      // Refresh traffic loops for new map layout
      this.traffic.forEach((t) => this.scene.remove(t.rig.group));
      this.traffic = [];
      this.spawnTraffic(next.platePrefix);
    }

    this.applyQualityPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && next.shadowsEnabled;

    if (qualityChanged && !this.isSoftwareGl) {
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      const targetShadowSize =
        next.graphicsQuality === 'high' ? 2048 : next.graphicsQuality === 'medium' ? 1024 : 512;
      this.sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
      const d = next.graphicsQuality === 'high' ? 66 : 52;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.scene.environmentIntensity = next.graphicsQuality === 'high' ? 1.15 : 0.78;
    }

    if (next.timePreset === 'dawn') this.timeNormalized = 0.26;
    else if (next.timePreset === 'noon') this.timeNormalized = 0.5;
    else if (next.timePreset === 'golden') this.timeNormalized = 0.72;
    else if (next.timePreset === 'night') this.timeNormalized = 0.96;

    this.rainLines.visible = next.weather === 'rain';
    // Wet roads during monsoon rain!
    const wetRoughness = next.weather === 'rain' ? 0.28 : 0.86;
    const wetMetal = next.weather === 'rain' ? 0.22 : 0.04;
    this.world.roadMat.roughness = wetRoughness;
    this.world.roadMat.metalness = wetMetal;
    this.world.crossMat.roughness = wetRoughness;
    this.world.crossMat.metalness = wetMetal;

    if (!mapChanged && areaChanged) {
      this.world.updateSignboards(next.areaName, next.city);
    }

    this.audio.applySettings(next);
  }

  private applyQualityPixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr =
      this.settings.graphicsQuality === 'low'
        ? 1.0
        : this.settings.graphicsQuality === 'medium'
          ? 1.35
          : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(maxDpr);
  }

  public setScreenMode(mode: ScreenMode) {
    this.screenMode = mode;
    if (mode === 'playing') {
      this.audio.unlock();
      this.audio.applySettings(this.settings);
    } else {
      this.audio.updateEngine(false, null, 0);
    }
  }

  public setInputs(partial: Partial<ControlInputs>) {
    Object.assign(this.inputs, partial);
  }

  public addLookDelta(dx: number, dy: number) {
    this.inputs.lookDeltaX += dx;
    this.inputs.lookDeltaY += dy;
  }

  public triggerEnterExitVehicle() {
    if (this.screenMode !== 'playing') return;
    this.audio.unlock();

    if (this.activeVehicle) {
      // Exit vehicle to left side
      const v = this.activeVehicle;
      const sideX = v.x - Math.cos(v.heading) * (v.rig.halfWidth + 1.0);
      const sideZ = v.z + Math.sin(v.heading) * (v.rig.halfWidth + 1.0);
      const resolved = this.resolveCollisions(sideX, sideZ, 0.45);
      this.playerX = resolved.x;
      this.playerZ = resolved.z;
      this.playerY = 0.12;
      this.playerVy = 0;

      // Re-attach player to scene root
      this.scene.add(this.playerRig.root);
      this.playerRig.root.visible = true;
      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.root.rotation.set(0, v.heading, 0);
      this.playerHeading = v.heading;

      this.activeVehicle = null;
      this.audio.playDoorThunk();
      this.audio.updateEngine(false, null, 0);
      return;
    }

    const nearest = this.findNearestVehicle(4.2);
    if (nearest) {
      this.activeVehicle = nearest;
      if (nearest.type === 'bike' || nearest.type === 'auto') {
        nearest.rig.riderSeatAnchor.add(this.playerRig.root);
        this.playerRig.root.position.set(0, -0.58, 0);
        this.playerRig.root.rotation.set(0, 0, 0);
        this.playerRig.root.visible = true;
      } else {
        this.playerRig.root.visible = false;
      }
      this.audio.playDoorThunk();
    }
  }

  public triggerInteract() {
    if (this.screenMode !== 'playing') return;
    this.audio.unlock();

    const nearby = this.findNearestBuilding();
    if (!nearby) return;

    if (nearby.actionType === 'heal_chai') {
      if (this.playerCash >= 20) {
        this.playerCash -= 20;
        this.playerHealth = 100;
        this.playerStamina = 100;
        this.audio.playChime('chai');
        this.showBanner('Masala Chai Enjoyed', 'Health & Stamina restored to 100%', 'complete');
      } else {
        this.showBanner('Not Enough Cash', 'Need ₹20 for Masala Chai', 'fail');
      }
    } else if (nearby.actionType === 'repair_vehicle') {
      if (this.activeVehicle) {
        this.activeVehicle.health = 100;
        this.audio.playChime('chai');
        this.showBanner('Vehicle Serviced', `${this.activeVehicle.name} repaired at Bharat Auto`, 'complete');
      } else {
        this.startMissionById(nearby.missionId || 'thar_trial');
      }
    } else if (nearby.actionType === 'start_mission') {
      if (this.activeMission) {
        this.showBanner('Mission In Progress', this.activeMission.mission.title, 'start');
      } else {
        const nextIdx = this.missionsCompleted % this.world.missions.length;
        this.startMissionById(this.world.missions[nextIdx].id);
      }
    }
  }

  public startMissionById(missionId: string) {
    const m = this.world.missions.find((x) => x.id === missionId) || this.world.missions[0];
    this.activeMission = {
      mission: m,
      stepIndex: 0,
      timeRemaining: m.timeLimitSec,
    };
    this.audio.playChime('checkpoint');
    this.showBanner(m.title, m.subtitle, 'start');
  }

  public abandonMission() {
    if (this.activeMission) {
      this.activeMission = null;
      this.missionBeacon.visible = false;
      this.showBanner('Mission Cancelled', 'Free-roam resumed in the Mohalla', 'fail');
    }
  }

  public resetPlayerPosition() {
    if (this.activeVehicle) {
      this.triggerEnterExitVehicle();
    }
    this.playerX = -10;
    this.playerY = 0.12;
    this.playerZ = -7.8;
    this.playerVy = 0;
  }

  private showBanner(title: string, subtitle: string, kind: 'start' | 'complete' | 'fail') {
    this.missionBanner = { title, subtitle, kind };
    this.bannerTimer = 3.8;
  }

  private findNearestVehicle(maxDist: number): DriveableVehicle | null {
    let best: DriveableVehicle | null = null;
    let bestD = maxDist * maxDist;
    for (const v of this.vehicles) {
      const dx = v.x - this.playerX;
      const dz = v.z - this.playerZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD) {
        bestD = d2;
        best = v;
      }
    }
    return best;
  }

  private findNearestBuilding(): InteractiveBuildingInfo | null {
    const px = this.activeVehicle ? this.activeVehicle.x : this.playerX;
    const pz = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
    for (const b of this.world.interactiveBuildings) {
      const dx = b.x - px;
      const dz = b.z - pz;
      if (dx * dx + dz * dz < 16) return b;
    }
    return null;
  }

  private resolveCollisions(nx: number, nz: number, radius: number): { x: number; z: number; hit: boolean } {
    const bound = this.world.worldBound;
    let x = THREE.MathUtils.clamp(nx, -bound, bound);
    let z = THREE.MathUtils.clamp(nz, -bound, bound);
    let hit = nx !== x || nz !== z;

    const colliders: ColliderBox[] = this.world.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const closestX = THREE.MathUtils.clamp(x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(z, c.minZ, c.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          // Inside box: push out along shortest axis
          const dl = Math.abs(x - c.minX);
          const dr = Math.abs(c.maxX - x);
          const dt = Math.abs(z - c.minZ);
          const db = Math.abs(c.maxZ - z);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) x = c.minX - radius;
          else if (m === dr) x = c.maxX + radius;
          else if (m === dt) z = c.minZ - radius;
          else z = c.maxZ + radius;
        }
      }
    }

    return { x, z, hit };
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyQualityPixelRatio();
  };

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();

    if (!this.isSoftwareGl && this.settings.targetFps < 60) {
      const targetInterval = 1000 / this.settings.targetFps;
      const elapsedSinceRender = now - this.lastRenderTimestamp;
      if (elapsedSinceRender < targetInterval - 1.5) {
        this.scheduleNextFrame();
        return;
      }
      this.lastRenderTimestamp = now - (elapsedSinceRender % targetInterval);
    } else {
      this.lastRenderTimestamp = now;
    }

    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    // FPS tracking
    this.fpsSamples++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsTimer);
      this.fpsSamples = 0;
      this.fpsTimer = 0;
    }

    if (this.screenMode !== 'paused' && this.screenMode !== 'exited') {
      this.updateSkyAndWeather(dt);
      this.updateTraffic(dt);
      this.updatePedestrians(dt);
    }

    if (this.screenMode === 'playing') {
      this.updatePlayerAndVehicles(dt);
      this.updateMissions(dt);
      this.updateGameCamera(dt);
    } else if (
      this.screenMode === 'menu' ||
      this.screenMode === 'downloading' ||
      this.screenMode === 'loading'
    ) {
      this.updateMenuCamera(dt);
    }

    // Animate interactive building floor rings
    const pulseScale = 1 + Math.sin(now * 0.004) * 0.08;
    for (let i = 0; i < this.buildingRings.length; i++) {
      this.buildingRings[i].scale.set(pulseScale, pulseScale, 1);
    }

    this.renderer.render(this.scene, this.camera);

    // Emit HUD state at ~15Hz to keep React ultra-fast on Android
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private updateSkyAndWeather(dt: number) {
    if (this.settings.timePreset === 'cycle') {
      // Full 24h cycle in ~2.5 minutes at 1x speed
      this.timeNormalized = (this.timeNormalized + dt * 0.0065 * this.settings.dayCycleSpeed) % 1;
    }

    // Sun angle: 0.25 = sunrise, 0.5 = noon overhead, 0.75 = sunset, 0/1 = midnight
    const sunAngle = (this.timeNormalized - 0.25) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 0.85;
    const sunZ = 0.35;

    const focusX = this.activeVehicle ? this.activeVehicle.x : this.playerX;
    const focusZ = this.activeVehicle ? this.activeVehicle.z : this.playerZ;

    this.sunLight.position.set(focusX + sunX * 65, Math.max(8, sunY * 75), focusZ + sunZ * 65);
    this.sunLight.target.position.set(focusX, 0, focusZ);
    this.sunLight.target.updateMatrixWorld();

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.15) / 0.55, 0, 1);
    const goldenFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.08) * 4.2, 0, 1);
    const isRain = this.settings.weather === 'rain';
    const isHaze = this.settings.weather === 'haze';

    // Sky & Fog colors
    const nightTop = _c1.setHex(0x070d1d);
    const dayTop = _c2.setHex(isRain ? 0x475569 : 0x1d4ed8);
    this.skyMat.uniforms.topColor.value.copy(nightTop).lerp(dayTop, dayFactor);

    const nightBot = _c1.setHex(0x131d33);
    const dayBot = _c2.setHex(isRain ? 0x64748b : isHaze ? 0xd9a773 : 0xbfe0f7);
    this.skyMat.uniforms.bottomColor.value.copy(nightBot).lerp(dayBot, dayFactor);
    if (goldenFactor > 0.05 && !isRain) {
      this.skyMat.uniforms.bottomColor.value.lerp(_c1.setHex(0xf97316), goldenFactor * 0.55);
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
    } else if (isRain && Math.random() < dt * 0.14) {
      this.lightningFlash = 1.0;
    }

    this.skyMat.uniforms.sunDir.value.set(sunX, sunY, sunZ).normalize();
    this.skyMat.uniforms.sunColor.value
      .setHex(goldenFactor > 0.3 ? 0xff9e44 : 0xfff5d6)
      .multiplyScalar(dayFactor);

    this.sunLight.intensity = (0.28 + dayFactor * 1.75) * (isRain ? 0.55 : 1) + this.lightningFlash * 2.2;
    this.sunLight.color.setHex(goldenFactor > 0.25 ? 0xffb26b : dayFactor > 0.2 ? 0xfff3d6 : 0x64748b);
    this.hemiLight.intensity = 0.28 + dayFactor * 0.52;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.skyMat.uniforms.bottomColor.value);
      this.scene.fog.density = isRain ? 0.011 : isHaze ? 0.0125 : 0.0046;
    }

    // Night stars & streetlamps
    const starMat = this.starPoints.material as THREE.PointsMaterial;
    starMat.opacity = isRain ? 0 : THREE.MathUtils.clamp((1 - dayFactor) * 0.9, 0, 0.9);

    const nightLightsOn = dayFactor < 0.35 || isRain;
    const lampEmissive = nightLightsOn ? 1.8 : 0.08;
    const lampLightIntensity = nightLightsOn ? 7.5 : 0;
    for (let i = 0; i < this.world.streetLights.length; i++) {
      const sl = this.world.streetLights[i];
      sl.bulbMat.emissiveIntensity = lampEmissive;
      if (sl.pointLight) sl.pointLight.intensity = lampLightIntensity;
    }
    for (let i = 0; i < this.world.windowGlowMats.length; i++) {
      this.world.windowGlowMats[i].emissiveIntensity = nightLightsOn ? 0.85 : 0.05;
    }

    // Drift clouds gently
    for (let i = 0; i < this.world.cloudGroups.length; i++) {
      const cg = this.world.cloudGroups[i];
      cg.position.x += dt * (1.1 + (i % 3) * 0.35);
      if (cg.position.x > 160) cg.position.x = -160;
    }

    // Update monsoon rain lines around camera
    if (this.rainLines.visible) {
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      const arr = this.rainPositions;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        arr[idx + 1] -= dt * 26;
        arr[idx + 4] -= dt * 26;
        arr[idx] -= dt * 2.4;
        arr[idx + 3] -= dt * 2.4;
        if (arr[idx + 1] < 0) {
          const rx = cx + (Math.random() - 0.5) * 44;
          const ry = 18 + Math.random() * 10;
          const rz = cz + (Math.random() - 0.5) * 44;
          arr[idx] = rx;
          arr[idx + 1] = ry;
          arr[idx + 2] = rz;
          arr[idx + 3] = rx - 0.16;
          arr[idx + 4] = ry - 0.95;
          arr[idx + 5] = rz - 0.08;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }
  }

  private updatePlayerAndVehicles(dt: number) {
    // Camera look from pointer / touch drag
    if (this.inputs.lookDeltaX !== 0 || this.inputs.lookDeltaY !== 0) {
      const sens = 0.0042 * this.settings.cameraSensitivity;
      this.camYaw -= this.inputs.lookDeltaX * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + this.inputs.lookDeltaY * sens, -0.15, 0.92);
      this.inputs.lookDeltaX = 0;
      this.inputs.lookDeltaY = 0;
    }

    const isNight = this.timeNormalized < 0.24 || this.timeNormalized > 0.74 || this.settings.weather === 'rain';

    // Update headlights on all driveable vehicles
    for (const v of this.vehicles) {
      const active = v === this.activeVehicle;
      const lightsOn = isNight || active;
      v.rig.headlightMat.emissiveIntensity = lightsOn ? 1.6 : 0.1;
      if (v.rig.headlightSpot) {
        v.rig.headlightSpot.intensity = lightsOn && active ? 18 : 0;
      }
      v.rig.taillightMat.emissiveIntensity = active && this.inputs.brake ? 2.2 : lightsOn ? 0.75 : 0.15;
    }

    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const throttle = this.inputs.accelerate ? 1 : this.inputs.moveY > 0.15 ? this.inputs.moveY : 0;
      const reverseOrBrake = this.inputs.brake ? 1 : this.inputs.moveY < -0.15 ? -this.inputs.moveY : 0;
      const steerInput = Math.abs(this.inputs.steer) > 0.05 ? this.inputs.steer : -this.inputs.moveX;

      if (throttle > 0) {
        v.speed += v.accel * throttle * dt;
      } else if (reverseOrBrake > 0) {
        if (v.speed > 0.8) {
          v.speed -= v.accel * 1.9 * reverseOrBrake * dt;
        } else {
          v.speed -= v.accel * 0.65 * reverseOrBrake * dt;
        }
      } else {
        // Rolling friction
        const drag = Math.sign(v.speed) * Math.min(Math.abs(v.speed), 5.2 * dt);
        v.speed -= drag;
      }

      v.speed = THREE.MathUtils.clamp(v.speed, -v.maxSpeed * 0.38, v.maxSpeed);

      // Steering
      const targetSteer = steerInput * 0.48;
      v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 9, dt);

      if (Math.abs(v.speed) > 0.25) {
        const turnDir = v.speed >= 0 ? 1 : -1;
        const speedFactor = THREE.MathUtils.clamp(Math.abs(v.speed) / 8, 0.25, 1.0);
        const turnRate = (v.type === 'bike' ? 2.5 : v.type === 'auto' ? 2.6 : 2.05) * speedFactor;
        v.heading += v.steerAngle * turnDir * turnRate * dt;
      }

      const nextX = v.x + Math.sin(v.heading) * v.speed * dt;
      const nextZ = v.z + Math.cos(v.heading) * v.speed * dt;

      const resolved = this.resolveCollisions(nextX, nextZ, v.rig.halfWidth + 0.15);
      if (resolved.hit && Math.abs(v.speed) > 3.5) {
        this.audio.playCollision(Math.abs(v.speed) / v.maxSpeed);
        v.speed *= -0.25;
        v.health = Math.max(10, v.health - 4);
      } else if (resolved.hit) {
        v.speed *= 0.35;
      }
      v.x = resolved.x;
      v.z = resolved.z;

      // Sync player coords to vehicle for minimap & triggers
      this.playerX = v.x;
      this.playerZ = v.z;
      this.playerHeading = v.heading;

      // Visual transforms: wheel spin, front steering, body roll/pitch
      v.rig.group.position.set(v.x, 0.03, v.z);
      v.rig.group.rotation.y = v.heading;

      const rollTarget = v.type === 'bike'
        ? -v.steerAngle * Math.min(1, Math.abs(v.speed) / 14) * 0.72
        : v.steerAngle * Math.min(1, Math.abs(v.speed) / 18) * 0.14;
      const pitchTarget = (throttle > 0 ? -0.028 : reverseOrBrake > 0 ? 0.035 : 0);
      v.rig.bodyTiltGroup.rotation.z = THREE.MathUtils.damp(v.rig.bodyTiltGroup.rotation.z, rollTarget, 8, dt);
      v.rig.bodyTiltGroup.rotation.x = THREE.MathUtils.damp(v.rig.bodyTiltGroup.rotation.x, pitchTarget, 8, dt);

      for (const piv of v.rig.frontSteerPivots) {
        piv.rotation.y = v.steerAngle;
      }
      const wheelSpin = v.speed * dt * 2.4;
      for (const w of v.rig.wheels) {
        w.rotation.x += wheelSpin;
      }

      // Seated pose if visible on bike/auto
      if (v.type === 'bike' || v.type === 'auto') {
        this.playerRig.leftLeg.rotation.x = -0.85;
        this.playerRig.rightLeg.rotation.x = -0.85;
        this.playerRig.leftKnee.rotation.x = 1.1;
        this.playerRig.rightKnee.rotation.x = 1.1;
        this.playerRig.leftArm.rotation.x = -0.75;
        this.playerRig.rightArm.rotation.x = -0.75;
        this.playerRig.torso.rotation.x = 0.18;
      }

      if (this.inputs.horn && !this.hornWasDown) {
        this.audio.playHorn(v.type);
      }
      this.hornWasDown = this.inputs.horn;

      this.audio.updateEngine(true, v.type, Math.abs(v.speed) / v.maxSpeed);

      // Gentle auto-align camera behind vehicle when moving and not actively dragging
      if (Math.abs(v.speed) > 2.5) {
        const behindYaw = v.heading + Math.PI;
        const diff = shortestAngleDiff(this.camYaw, behindYaw);
        this.camYaw += diff * Math.min(1, dt * 1.9);
      }
    } else {
      // ON-FOOT THIRD-PERSON CONTROLLER
      this.audio.updateEngine(false, null, 0);

      const ix = this.inputs.moveX;
      const iy = this.inputs.moveY;
      const moveMag = Math.min(1, Math.hypot(ix, iy));

      const wantsSprint = this.inputs.sprint && moveMag > 0.1 && this.playerStamina > 4;
      if (wantsSprint) {
        this.playerStamina = Math.max(0, this.playerStamina - dt * 22);
      } else {
        this.playerStamina = Math.min(100, this.playerStamina + dt * 15);
      }

      const moveSpeed = wantsSprint ? 8.2 : 4.2;

      if (moveMag > 0.08) {
        // Camera-relative movement direction
        const forwardX = -Math.sin(this.camYaw);
        const forwardZ = -Math.cos(this.camYaw);
        const rightX = Math.cos(this.camYaw);
        const rightZ = -Math.sin(this.camYaw);

        const dirX = forwardX * iy + rightX * ix;
        const dirZ = forwardZ * iy + rightZ * ix;
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len;
        const nz = dirZ / len;

        const targetHeading = Math.atan2(nx, nz);
        this.playerHeading += shortestAngleDiff(this.playerHeading, targetHeading) * Math.min(1, dt * 12);

        const stepX = this.playerX + nx * moveSpeed * moveMag * dt;
        const stepZ = this.playerZ + nz * moveSpeed * moveMag * dt;
        const resolved = this.resolveCollisions(stepX, stepZ, 0.42);
        this.playerX = resolved.x;
        this.playerZ = resolved.z;

        // Walk/Run cycle animation
        const animSpeed = wantsSprint ? 13 : 8.2;
        this.playerWalkPhase += dt * animSpeed * moveMag;
        this.footstepTimer += dt * animSpeed * moveMag;
        if (this.footstepTimer > Math.PI && this.playerY <= 0.14) {
          this.footstepTimer = 0;
          this.audio.playFootstep(wantsSprint);
        }

        const swing = Math.sin(this.playerWalkPhase) * (wantsSprint ? 0.92 : 0.62);
        this.playerRig.leftLeg.rotation.x = swing;
        this.playerRig.rightLeg.rotation.x = -swing;
        this.playerRig.leftKnee.rotation.x = Math.max(0, -Math.sin(this.playerWalkPhase) * 0.65);
        this.playerRig.rightKnee.rotation.x = Math.max(0, Math.sin(this.playerWalkPhase) * 0.65);
        this.playerRig.leftArm.rotation.x = -swing * 0.78;
        this.playerRig.rightArm.rotation.x = swing * 0.78;
        this.playerRig.torso.rotation.x = wantsSprint ? 0.16 : 0.05;
        this.playerRig.hips.position.y = 0.92 + Math.abs(Math.cos(this.playerWalkPhase)) * 0.04;
      } else {
        // Idle return to neutral
        this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 10, dt);
        this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 10, dt);
        this.playerRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.leftKnee.rotation.x, 0, 10, dt);
        this.playerRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.rightKnee.rotation.x, 0, 10, dt);
        this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, 0, 10, dt);
        this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, 0, 10, dt);
        this.playerRig.torso.rotation.x = THREE.MathUtils.damp(this.playerRig.torso.rotation.x, 0, 10, dt);
        this.playerRig.hips.position.y = 0.92 + Math.sin(performance.now() * 0.0025) * 0.012;
      }

      // Ground height (raised sidewalks vs roads)
      const onRoad =
        this.world.ewRoads.some((rz) => Math.abs(this.playerZ - rz) <= 5.1) ||
        this.world.nsRoads.some((rx) => Math.abs(this.playerX - rx) <= 5.1);
      const groundY = onRoad ? 0.03 : 0.12;

      if (this.inputs.jump && !this.jumpWasDown && this.playerY <= groundY + 0.04) {
        this.playerVy = 7.4;
        this.audio.playJump();
      }
      this.jumpWasDown = this.inputs.jump;

      this.playerVy -= 20.5 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVy = 0;
      }

      if (this.playerY > groundY + 0.15) {
        // Airborne pose
        this.playerRig.leftLeg.rotation.x = -0.35;
        this.playerRig.rightLeg.rotation.x = 0.25;
        this.playerRig.leftArm.rotation.x = -0.45;
        this.playerRig.rightArm.rotation.x = -0.45;
      }

      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.root.rotation.y = this.playerHeading;
    }
  }

  private updateTraffic(dt: number) {
    const isNight = this.timeNormalized < 0.24 || this.timeNormalized > 0.74 || this.settings.weather === 'rain';

    for (const t of this.traffic) {
      t.honkCooldown = Math.max(0, t.honkCooldown - dt);
      t.rig.headlightMat.emissiveIntensity = isNight ? 1.5 : 0.1;

      const wp = t.waypoints[t.wpIndex];
      const dx = wp[0] - t.x;
      const dz = wp[1] - t.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 2.6) {
        t.wpIndex = (t.wpIndex + 1) % t.waypoints.length;
      }

      const desiredHeading = Math.atan2(dx, dz);
      t.heading += shortestAngleDiff(t.heading, desiredHeading) * Math.min(1, dt * 4.5);

      // Obstacle detection ahead (player or player's vehicle)
      const fwdX = Math.sin(t.heading);
      const fwdZ = Math.cos(t.heading);
      const relPX = this.playerX - t.x;
      const relPZ = this.playerZ - t.z;
      const aheadDot = relPX * fwdX + relPZ * fwdZ;
      const sideDist = Math.abs(relPX * fwdZ - relPZ * fwdX);

      let blocked = aheadDot > 0 && aheadDot < 9.5 && sideDist < 2.6;

      // Also avoid overlapping parked driveable vehicles
      if (!blocked) {
        for (const pv of this.vehicles) {
          if (pv === this.activeVehicle) continue;
          const vx = pv.x - t.x;
          const vz = pv.z - t.z;
          const vd = vx * fwdX + vz * fwdZ;
          const vs = Math.abs(vx * fwdZ - vz * fwdX);
          if (vd > 0 && vd < 7.5 && vs < 2.3) {
            blocked = true;
            break;
          }
        }
      }

      if (blocked) {
        t.speed = THREE.MathUtils.damp(t.speed, 0, 7, dt);
        if (aheadDot > 0 && aheadDot < 8 && sideDist < 2.2 && t.honkCooldown <= 0 && this.screenMode === 'playing') {
          this.audio.playHorn('auto');
          t.honkCooldown = 3.5;
        }
      } else {
        t.speed = THREE.MathUtils.damp(t.speed, t.targetSpeed, 2.5, dt);
      }

      t.x += Math.sin(t.heading) * t.speed * dt;
      t.z += Math.cos(t.heading) * t.speed * dt;
      t.rig.group.position.set(t.x, 0.03, t.z);
      t.rig.group.rotation.y = t.heading;

      const spin = t.speed * dt * 2.4;
      for (const w of t.rig.wheels) {
        w.rotation.x += spin;
      }
    }
  }

  private updatePedestrians(dt: number) {
    for (const p of this.pedestrians) {
      const wp = p.waypoints[p.wpIndex];
      const dx = wp[0] - p.x;
      const dz = wp[1] - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) {
        p.wpIndex = (p.wpIndex + 1) % p.waypoints.length;
      }
      const targetHeading = Math.atan2(dx, dz);
      p.heading += shortestAngleDiff(p.heading, targetHeading) * Math.min(1, dt * 6);

      // Pause briefly if player vehicle is very close
      const pd = Math.hypot(this.playerX - p.x, this.playerZ - p.z);
      const speed = pd < 3.2 && this.activeVehicle && Math.abs(this.activeVehicle.speed) > 2 ? 0.2 : p.speed;

      p.x += Math.sin(p.heading) * speed * dt;
      p.z += Math.cos(p.heading) * speed * dt;
      p.walkPhase += dt * speed * 4.2;

      const swing = Math.sin(p.walkPhase) * 0.52 * (speed > 0.5 ? 1 : 0);
      p.rig.leftLeg.rotation.x = swing;
      p.rig.rightLeg.rotation.x = -swing;
      p.rig.leftArm.rotation.x = -swing * 0.7;
      p.rig.rightArm.rotation.x = swing * 0.7;
      p.rig.root.position.set(p.x, 0.12, p.z);
      p.rig.root.rotation.y = p.heading;
    }
  }

  private updateMissions(dt: number) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.missionBanner = null;
      }
    }

    if (!this.activeMission) {
      this.missionBeacon.visible = false;
      return;
    }

    this.activeMission.timeRemaining -= dt;
    if (this.activeMission.timeRemaining <= 0) {
      this.showBanner('Time Up', `${this.activeMission.mission.title} failed — try again!`, 'fail');
      this.activeMission = null;
      this.missionBeacon.visible = false;
      return;
    }

    const step = this.activeMission.mission.steps[this.activeMission.stepIndex];
    this.missionBeacon.visible = true;
    this.missionBeacon.position.set(step.x, 0, step.z);
    this.missionBeacon.rotation.y += dt * 1.4;

    const px = this.activeVehicle ? this.activeVehicle.x : this.playerX;
    const pz = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
    const dist = Math.hypot(px - step.x, pz - step.z);

    if (dist <= step.radius) {
      // Check required vehicle for Thar trial if specified
      if (
        this.activeMission.mission.requiredVehicle &&
        (!this.activeVehicle || this.activeVehicle.type !== this.activeMission.mission.requiredVehicle)
      ) {
        this.showBanner('SUV Required', 'Drive a Sherpa 4x4 (Thar) through this checkpoint!', 'fail');
        return;
      }

      if (this.activeMission.stepIndex + 1 < this.activeMission.mission.steps.length) {
        this.activeMission.stepIndex += 1;
        this.audio.playChime('checkpoint');
      } else {
        const reward = this.activeMission.mission.reward;
        this.playerCash += reward;
        this.missionsCompleted += 1;
        this.audio.playChime('complete');
        this.showBanner('Mission Passed!', `+₹${reward} earned in ${this.settings.areaName}`, 'complete');
        this.activeMission = null;
        this.missionBeacon.visible = false;
      }
    }
  }

  private updateGameCamera(dt: number) {
    const isDriving = Boolean(this.activeVehicle);
    const dist = isDriving ? (this.activeVehicle?.type === 'bike' ? 5.6 : 7.4) : 4.4;
    const heightOffset = isDriving ? 2.1 : 1.55;

    const targetX = this.activeVehicle ? this.activeVehicle.x : this.playerX;
    const targetY = (this.activeVehicle ? 0.4 : this.playerY) + heightOffset;
    const targetZ = this.activeVehicle ? this.activeVehicle.z : this.playerZ;

    const horiz = Math.cos(this.camPitch) * dist;
    const desiredCamX = targetX + Math.sin(this.camYaw) * horiz;
    const desiredCamY = targetY + Math.sin(this.camPitch) * dist + 0.5;
    const desiredCamZ = targetZ + Math.cos(this.camYaw) * horiz;

    _v1.set(desiredCamX, Math.max(1.2, desiredCamY), desiredCamZ);
    _v2.set(targetX, targetY, targetZ);

    const lambda = isDriving ? 9.5 : 12.0;
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _v1.x, lambda, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _v1.y, lambda, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _v1.z, lambda, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _v2.x, 14, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _v2.y, 14, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _v2.z, 14, dt);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Subtle speed FOV widening
    const speedRatio = this.activeVehicle ? Math.abs(this.activeVehicle.speed) / this.activeVehicle.maxSpeed : 0;
    const targetFov = 62 + speedRatio * 12;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateMenuCamera(dt: number) {
    this.menuOrbitAngle += dt * 0.11;
    const r = 42;
    const cx = Math.cos(this.menuOrbitAngle) * r;
    const cz = Math.sin(this.menuOrbitAngle) * r;
    this.camera.position.set(cx, 17.5 + Math.sin(this.menuOrbitAngle * 1.5) * 2.5, cz);
    this.camera.lookAt(0, 3.2, 0);
  }

  private getTimeLabel(t: number): string {
    const minsTotal = Math.floor(t * 24 * 60);
    const hrs = Math.floor(minsTotal / 60) % 24;
    const mins = minsTotal % 60;
    const period = hrs >= 12 ? 'PM' : 'AM';
    const h12 = hrs % 12 === 0 ? 12 : hrs % 12;
    return `${h12}:${mins.toString().padStart(2, '0')} ${period}`;
  }

  private emitHud() {
    const nearbyV = this.activeVehicle ? null : this.findNearestVehicle(4.2);
    const nearbyB = this.findNearestBuilding();

    const minimapEntities: MinimapEntity[] = [];
    for (const b of this.world.interactiveBuildings) {
      minimapEntities.push({ x: b.x, z: b.z, type: 'building', color: '#f59e0b', label: b.name });
    }
    for (const v of this.vehicles) {
      if (v !== this.activeVehicle) {
        minimapEntities.push({ x: v.x, z: v.z, type: 'vehicle', color: v.type === 'thar' ? '#ef4444' : '#38bdf8' });
      }
    }
    for (const t of this.traffic) {
      minimapEntities.push({ x: t.x, z: t.z, type: 'traffic', color: '#cbd5e1' });
    }
    if (this.activeMission) {
      const step = this.activeMission.mission.steps[this.activeMission.stepIndex];
      minimapEntities.push({ x: step.x, z: step.z, type: 'mission', color: '#22c55e' });
    }

    const v = this.activeVehicle;
    const speedKmh = v ? Math.round(Math.abs(v.speed) * 3.6) : 0;
    const gear = v ? (v.speed < -0.4 ? 'R' : speedKmh < 2 ? 'N' : `${Math.min(5, Math.ceil(speedKmh / 20))}`) : 'N';

    this.onHudUpdate({
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerHeading: this.playerHeading,
      cameraHeading: this.camYaw,
      health: this.playerHealth,
      stamina: this.playerStamina,
      cash: this.playerCash,
      missionsCompleted: this.missionsCompleted,
      inVehicle: v
        ? {
            id: v.id,
            name: v.name,
            type: v.type,
            speedKmh,
            gear,
            rpmRatio: Math.min(1, Math.abs(v.speed) / v.maxSpeed),
            headlightsOn: this.timeNormalized < 0.24 || this.timeNormalized > 0.74 || this.settings.weather === 'rain',
            health: v.health,
          }
        : null,
      nearbyVehicle: nearbyV ? { id: nearbyV.id, name: nearbyV.name, type: nearbyV.type } : null,
      nearbyBuilding: nearbyB,
      activeMission: this.activeMission ? { ...this.activeMission } : null,
      missionBanner: this.missionBanner,
      timeOfDayLabel: this.getTimeLabel(this.timeNormalized),
      timeNormalized: this.timeNormalized,
      fps: this.currentFps,
      minimapEntities,
      isRunning: this.inputs.sprint,
      worldBound: this.world.worldBound,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.audio.dispose();
    this.textures.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
