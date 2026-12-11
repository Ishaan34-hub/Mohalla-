import * as THREE from 'three';
import { createSignboardTexture, ProceduralTextureSet } from './textures';
import { InteractiveBuildingInfo, MapId, MissionDef } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface StreetLightHandle {
  bulbMat: THREE.MeshStandardMaterial;
  pointLight: THREE.PointLight | null;
}

export interface NeighborhoodWorld {
  root: THREE.Group;
  colliders: ColliderBox[];
  interactiveBuildings: InteractiveBuildingInfo[];
  streetLights: StreetLightHandle[];
  windowGlowMats: THREE.MeshStandardMaterial[];
  roadMat: THREE.MeshStandardMaterial;
  crossMat: THREE.MeshStandardMaterial;
  cloudGroups: THREE.Group[];
  missions: MissionDef[];
  worldBound: number;
  roadSpan: number;
  ewRoads: number[];
  nsRoads: number[];
  updateSignboards: (areaName: string, city: string) => void;
}

export const WORLD_BOUND = 92;

// Classic Mohalla road centerlines (10m wide roads: ±5m from centerline)
export const EW_ROADS = [-55, 0, 55];
export const NS_ROADS = [-65, 0, 65];

// Expanded Pune Dhayari 300m x 300m road grid
export const DHAYARI_EW_ROADS = [-110, -55, 0, 55, 115];
export const DHAYARI_NS_ROADS = [-120, -65, 0, 65, 120];

export function isOnRoad(
  x: number,
  z: number,
  ewRoads: number[] = EW_ROADS,
  nsRoads: number[] = NS_ROADS,
  roadSpan = 85
): boolean {
  for (const rz of ewRoads) {
    if (Math.abs(z - rz) <= 5.2 && Math.abs(x) <= roadSpan) return true;
  }
  for (const rx of nsRoads) {
    if (Math.abs(x - rx) <= 5.2 && Math.abs(z) <= roadSpan) return true;
  }
  return false;
}

export function buildIndianNeighborhood(
  textures: ProceduralTextureSet,
  areaName: string,
  city: string,
  maxAniso: number,
  isSoftwareGl: boolean,
  mapId: MapId = 'pune_dhayari'
): NeighborhoodWorld {
  const isDhayari = mapId === 'pune_dhayari';
  const worldBound = isDhayari ? 150 : WORLD_BOUND;
  const roadSpan = isDhayari ? 140 : 85;
  const ewRoads = isDhayari ? DHAYARI_EW_ROADS : EW_ROADS;
  const nsRoads = isDhayari ? DHAYARI_NS_ROADS : NS_ROADS;

  const root = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const streetLights: StreetLightHandle[] = [];
  const windowGlowMats: THREE.MeshStandardMaterial[] = [];
  const cloudGroups: THREE.Group[] = [];

  const registerCollider = (cx: number, cz: number, w: number, d: number, label?: string) => {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      label,
    });
  };

  // 1. Extended Ground Terrain (720m x 720m so no void edges across 300m map)
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.indianSoilGrass,
    roughness: 0.94,
    metalness: 0.0,
  });
  const groundSize = isDhayari ? 720 : 520;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  // Distant green hillocks around perimeter (taller Sahyadri range for Pune Dhayari / DSK Vishwa)
  const hillMat = new THREE.MeshStandardMaterial({ color: isDhayari ? 0x3b5832 : 0x455f39, roughness: 0.96 });
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const dist = (isDhayari ? 235 : 165) + (i % 3) * 28;
    const isSW = isDhayari && angle > 0.8 && angle < 3.4;
    const hHeight = isSW ? 42 + (i % 3) * 14 : 22 + (i % 3) * 8;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(46 + (i % 4) * 16, hHeight, 9),
      hillMat
    );
    hill.position.set(Math.cos(angle) * dist, hHeight * 0.36, Math.sin(angle) * dist);
    hill.scale.set(1.6, 0.75, 1.4);
    root.add(hill);
  }

  // 2. Road Network & Intersections
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltRoad,
    roughnessMap: textures.asphaltRoughness,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.03,
    roughness: 0.86,
    metalness: 0.04,
  });

  const crossMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltCross,
    roughnessMap: textures.asphaltRoughness,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.03,
    roughness: 0.86,
    metalness: 0.04,
  });

  // East-West Roads (segments between intersections)
  const ewSegments: [number, number][] = isDhayari
    ? [
        [-140, -125],
        [-115, -70],
        [-60, -5],
        [5, 60],
        [70, 115],
        [125, 140],
      ]
    : [
        [-85, -70],
        [-60, -5],
        [5, 60],
        [70, 85],
      ];

  ewRoads.forEach((rz) => {
    ewSegments.forEach(([x0, x1]) => {
      if (!isDhayari && Math.abs(rz) === 55 && (x0 < -75 || x1 > 75)) return;
      const len = x1 - x0;
      const tex = textures.asphaltRoad.clone();
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.max(1, Math.round(len / 12)));
      const mat = roadMat.clone();
      mat.map = tex;
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(10, len), mat);
      seg.rotation.x = -Math.PI / 2;
      seg.rotation.z = Math.PI / 2;
      seg.position.set((x0 + x1) * 0.5, 0.025, rz);
      seg.receiveShadow = true;
      root.add(seg);
    });
  });

  // North-South Roads
  const nsSegments: [number, number][] = isDhayari
    ? [
        [-140, -115],
        [-105, -60],
        [-50, -5],
        [5, 50],
        [60, 110],
        [120, 140],
      ]
    : [
        [-85, -60],
        [-50, -5],
        [5, 50],
        [60, 85],
      ];

  nsRoads.forEach((rx) => {
    nsSegments.forEach(([z0, z1]) => {
      if (!isDhayari && Math.abs(rx) === 65 && (z0 < -60 || z1 > 60)) return;
      const len = z1 - z0;
      const tex = textures.asphaltRoad.clone();
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.max(1, Math.round(len / 12)));
      const mat = roadMat.clone();
      mat.map = tex;
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(10, len), mat);
      seg.rotation.x = -Math.PI / 2;
      seg.position.set(rx, 0.025, (z0 + z1) * 0.5);
      seg.receiveShadow = true;
      root.add(seg);
    });
  });

  // Road Intersections
  nsRoads.forEach((ix) => {
    ewRoads.forEach((iz) => {
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(10.1, 10.1), crossMat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(ix, 0.03, iz);
      tile.receiveShadow = true;
      root.add(tile);
    });
  });

  // Speed breakers on main roads
  const sbMat = new THREE.MeshStandardMaterial({ map: textures.speedBreaker, roughness: 0.7 });
  const speedBreakerLocations: [number, number, boolean][] = [
    [-26, 0, true],
    [28, 0, true],
    [0, -28, false],
    [0, 28, false],
  ];
  speedBreakerLocations.forEach(([sx, sz, isEW]) => {
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 9.6, 8, 1, false, 0, Math.PI), sbMat);
    bump.rotation.z = Math.PI / 2;
    if (isEW) bump.rotation.y = Math.PI / 2;
    bump.position.set(sx, 0.02, sz);
    bump.receiveShadow = true;
    root.add(bump);
  });

  // 3. Raised Indian Paver-Block Sidewalks for the Central & Outer Neighborhood Blocks
  const blockRects: [number, number, number, number][] = [
    [-32.5, -27.5, 55, 45], // NW block
    [32.5, -27.5, 55, 45],  // NE block
    [-32.5, 27.5, 55, 45],  // SW block
    [32.5, 27.5, 55, 45],   // SE block
    ...(isDhayari
      ? ([
          [-32.5, -82.5, 55, 45],
          [32.5, -82.5, 55, 45],
          [-92.5, -27.5, 45, 45],
          [92.5, -27.5, 45, 45],
          [-92.5, 27.5, 45, 45],
          [92.5, 27.5, 45, 45],
          [-32.5, 92.5, 55, 34],
          [32.5, 92.5, 55, 34],
        ] as [number, number, number, number][])
      : []),
  ];
  blockRects.forEach(([bx, bz, bw, bd]) => {
    const paverTex = textures.paverWalk.clone();
    paverTex.needsUpdate = true;
    paverTex.repeat.set(Math.round(bw / 6), Math.round(bd / 6));
    const walkMat = new THREE.MeshStandardMaterial({
      map: paverTex,
      bumpMap: textures.paverBump,
      bumpScale: 0.02,
      roughness: 0.88,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.14, bd), walkMat);
    slab.position.set(bx, 0.05, bz);
    slab.receiveShadow = true;
    root.add(slab);
  });

  // Shared materials for buildings
  const plasterMats = [
    new THREE.MeshStandardMaterial({ map: textures.plasterCream, bumpMap: textures.plasterBump, bumpScale: 0.02, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ map: textures.plasterOchre, bumpMap: textures.plasterBump, bumpScale: 0.02, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ map: textures.plasterTerracotta, bumpMap: textures.plasterBump, bumpScale: 0.02, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ map: textures.plasterMint, bumpMap: textures.plasterBump, bumpScale: 0.02, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ map: textures.plasterSky, bumpMap: textures.plasterBump, bumpScale: 0.02, roughness: 0.88 }),
  ];
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickWall,
    bumpMap: textures.brickBump,
    bumpScale: 0.03,
    roughness: 0.9,
  });
  const tinMat = new THREE.MeshStandardMaterial({
    map: textures.corrugatedTin,
    roughness: 0.45,
    metalness: 0.45,
  });
  const roofTileMat = new THREE.MeshStandardMaterial({
    map: textures.roofTile,
    roughness: 0.82,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8b867d, roughness: 0.92 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.5, metalness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.82 });

  const makeWindowMat = () => {
    const m = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xffc864,
      emissiveIntensity: 0.05,
      roughness: 0.25,
      metalness: 0.3,
    });
    windowGlowMats.push(m);
    return m;
  };
  const sharedWinMat = makeWindowMat();

  // Dynamic signboard textures
  let kiranaSignTex = createSignboardTexture(
    isDhayari ? 'PUNE MISAL & CHAI HOUSE' : 'SHARMA KIRANA & CHAI',
    isDhayari ? 'DHAYARI PHATA · SPECIAL KATADA MISAL' : `${areaName.toUpperCase()} · FRESH MASALA CHAI`,
    '#fef3c7',
    '#9a3412',
    '#d97706',
    maxAniso
  );
  let garageSignTex = createSignboardTexture(
    isDhayari ? 'SAHYADRI 4x4 & AUTO' : 'BHARAT AUTO WORKS',
    isDhayari ? 'SINHAGAD RD, DHAYARI · MH-12' : `${city.toUpperCase()} · 4x4 SUV & BIKE SERVICE`,
    '#1e293b',
    '#facc15',
    '#dc2626',
    maxAniso
  );
  let mandirArchTex = createSignboardTexture(
    isDhayari ? 'DHAYARI GAON CHOWK' : `${areaName.toUpperCase()} CHOWK`,
    isDhayari ? 'SHRI DHAYARESHWAR MANDIR · PUNE' : 'SHRI MOHALLA MANDIR · EST. 1978',
    '#7c2d12',
    '#fde68a',
    '#f59e0b',
    maxAniso
  );

  const kiranaSignMat = new THREE.MeshStandardMaterial({ map: kiranaSignTex, roughness: 0.45 });
  const garageSignMat = new THREE.MeshStandardMaterial({ map: garageSignTex, roughness: 0.4 });
  const mandirArchMat = new THREE.MeshStandardMaterial({ map: mandirArchTex, roughness: 0.55 });

  // =========================================================================
  // HERO BUILDING 1: SHARMA KIRANA & CHAI CORNER (NW Block: x=-20, z=-15)
  // =========================================================================
  {
    const g = new THREE.Group();
    g.position.set(-20, 0.12, -16);

    // Ground floor shop block
    const groundFloor = new THREE.Mesh(new THREE.BoxGeometry(11, 3.6, 8.2), plasterMats[0]);
    groundFloor.position.y = 1.8;
    groundFloor.castShadow = true;
    groundFloor.receiveShadow = true;
    g.add(groundFloor);

    // Upper floor residential flat
    const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.3, 7.8), plasterMats[1]);
    upperFloor.position.set(0, 5.25, -0.1);
    upperFloor.castShadow = true;
    upperFloor.receiveShadow = true;
    g.add(upperFloor);

    // Roof parapet + Sintex black water tank + TV dish
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.65, 8.1), concreteMat);
    parapet.position.set(0, 7.15, -0.1);
    parapet.castShadow = true;
    g.add(parapet);

    const waterTank = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.35, 14), darkMetalMat);
    waterTank.position.set(-3.2, 8.05, -2.1);
    waterTank.castShadow = true;
    g.add(waterTank);

    // Balcony slab + iron railing facing Bazaar Road (+Z)
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 1.5), concreteMat);
    balcony.position.set(0, 3.65, 4.4);
    balcony.castShadow = true;
    g.add(balcony);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.85, 0.08), darkMetalMat);
    rail.position.set(0, 4.18, 5.1);
    g.add(rail);

    // Corrugated tin shop awning
    const awning = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.12, 2.7), tinMat);
    awning.position.set(0, 3.15, 5.15);
    awning.rotation.x = 0.2;
    awning.castShadow = true;
    g.add(awning);

    // Shopfront signboard
    const sign = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.15, 0.16), kiranaSignMat);
    sign.position.set(0, 3.68, 4.25);
    g.add(sign);

    // Rolling shutter + warm open shop doorway
    const doorway = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 0.12), sharedWinMat);
    doorway.position.set(-1.8, 1.3, 4.12);
    g.add(doorway);

    // Chai tapri counter + stools + crates outside
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.05, 0.9), woodMat);
    counter.position.set(2.5, 0.52, 4.8);
    counter.castShadow = true;
    g.add(counter);

    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.36, 10), new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.25 }));
    kettle.position.set(2.1, 1.22, 4.8);
    g.add(kettle);

    [-2.4, -1.2, 2.4, 3.6].forEach((sx) => {
      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.45, 8),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 })
      );
      stool.position.set(sx, 0.22, 6.2);
      stool.castShadow = true;
      g.add(stool);
    });

    // Upper floor windows
    [-3.1, 0, 3.1].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 0.12), sharedWinMat);
      win.position.set(wx, 5.35, 3.82);
      g.add(win);
    });

    root.add(g);
    registerCollider(-20, -16, 11.4, 8.6, 'Sharma Kirana & Chai');
  }

  // =========================================================================
  // HERO BUILDING 2: BHARAT AUTO WORKS & PETROL BUNK (NE Block: x=26, z=-18)
  // =========================================================================
  {
    const g = new THREE.Group();
    g.position.set(26, 0.12, -18);

    // Garage workshop building
    const garageBody = new THREE.Mesh(new THREE.BoxGeometry(13.5, 4.4, 7.6), brickMat);
    garageBody.position.set(0, 2.2, -3.5);
    garageBody.castShadow = true;
    garageBody.receiveShadow = true;
    g.add(garageBody);

    // Corrugated workshop roof
    const garageRoof = new THREE.Mesh(new THREE.BoxGeometry(14.1, 0.28, 8.2), tinMat);
    garageRoof.position.set(0, 4.5, -3.5);
    garageRoof.castShadow = true;
    g.add(garageRoof);

    // Open garage bay shutter
    const bay = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.2, 0.14), darkMetalMat);
    bay.position.set(-2.6, 1.6, 0.32);
    g.add(bay);

    const officeWin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.6, 0.14), sharedWinMat);
    officeWin.position.set(3.2, 2.2, 0.32);
    g.add(officeWin);

    // Petrol / Service Forecourt Canopy (+Z side)
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });
    const canopyTrim = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });

    const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.48, 6.2), canopyMat);
    canopyTop.position.set(0, 4.1, 4.4);
    canopyTop.castShadow = true;
    g.add(canopyTop);

    const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.18, 6.3), canopyTrim);
    canopyStripe.position.set(0, 3.84, 4.4);
    g.add(canopyStripe);

    // Canopy steel pillars
    [-4.8, 4.8].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.9, 10), darkMetalMat);
      pillar.position.set(px, 1.95, 4.4);
      pillar.castShadow = true;
      g.add(pillar);
    });

    // Twin Fuel Dispensers
    [-1.8, 1.8].forEach((fx) => {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.55), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }));
      pump.position.set(fx, 0.85, 4.4);
      pump.castShadow = true;
      g.add(pump);
    });

    // Garage Signboard
    const sign = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 0.2), garageSignMat);
    sign.position.set(0, 4.95, 7.35);
    g.add(sign);

    // Stacked spare tires & oil drums
    for (let t = 0; t < 3; t++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 14), darkMetalMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(-5.8, 0.14 + t * 0.24, 0.9);
      g.add(tire);
    }
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.95, 12),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5, metalness: 0.4 })
    );
    drum.position.set(5.4, 0.47, 1.1);
    drum.castShadow = true;
    g.add(drum);

    root.add(g);
    registerCollider(26, -21.5, 13.8, 7.8, 'Bharat Auto Works');
    registerCollider(21.2, -13.6, 0.8, 0.8, 'Canopy Pillar');
    registerCollider(30.8, -13.6, 0.8, 0.8, 'Canopy Pillar');
  }

  // =========================================================================
  // HERO BUILDING 3: MOHALLA MANDIR & HERITAGE CHOWK (SW Block: x=-25, z=23)
  // =========================================================================
  {
    const g = new THREE.Group();
    g.position.set(-25, 0.12, 23);

    const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.86 });
    const saffronMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.88 });

    // Raised stepped stone plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.65, 12.5), sandstoneMat);
    plinth.position.y = 0.32;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    g.add(plinth);

    const innerFloor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.15, 10.6), marbleMat);
    innerFloor.position.y = 0.7;
    innerFloor.receiveShadow = true;
    g.add(innerFloor);

    // Sanctum chamber
    const sanctum = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.2, 6.4), sandstoneMat);
    sanctum.position.set(0, 2.85, -1.2);
    sanctum.castShadow = true;
    sanctum.receiveShadow = true;
    g.add(sanctum);

    // Stepped Shikhar spire
    const tier1 = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.6, 4), saffronMat);
    tier1.rotation.y = Math.PI / 4;
    tier1.position.set(0, 6.2, -1.2);
    tier1.castShadow = true;
    g.add(tier1);

    const tier2 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.5, 4), sandstoneMat);
    tier2.rotation.y = Math.PI / 4;
    tier2.position.set(0, 7.8, -1.2);
    tier2.castShadow = true;
    g.add(tier2);

    // Golden Kalash finial + flag pole
    const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), goldMat);
    kalash.position.set(0, 9.2, -1.2);
    g.add(kalash);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), goldMat);
    pole.position.set(0, 10.1, -1.2);
    g.add(pole);

    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.04), saffronMat);
    flag.position.set(0.45, 10.7, -1.2);
    g.add(flag);

    // Carved entrance porch pillars facing North (+Z is +23, wait -Z faces Bazaar Road at z=0!)
    // Let's face the entrance archway East toward Chowk Avenue (+X) and North toward Bazaar (-Z)
    [-2.4, 2.4].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 3.8, 8), marbleMat);
      pillar.position.set(px, 2.6, -5.2);
      pillar.castShadow = true;
      g.add(pillar);
    });

    const archSign = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.1, 0.25), mandirArchMat);
    archSign.position.set(0, 4.7, -5.2);
    archSign.rotation.y = Math.PI;
    g.add(archSign);

    // Warm inner shrine glow
    const shrineGlow = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 2.8, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.75 })
    );
    shrineGlow.position.set(0, 2.2, -4.42);
    g.add(shrineGlow);

    root.add(g);
    registerCollider(-25, 23, 13.6, 12.6, 'Mohalla Mandir Chowk');
  }

  // =========================================================================
  // ADDITIONAL INDIAN HOUSES & SHOPS (Neighborhood Density)
  // =========================================================================
  interface HouseSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    plasterIdx: number;
    rotY?: number;
    tiledRoof?: boolean;
    twoStorey?: boolean;
  }

  const houses: HouseSpec[] = [
    { x: -45, z: -32, w: 12, d: 9, h: 6.2, plasterIdx: 2, twoStorey: true },
    { x: -44, z: -15, w: 10, d: 8, h: 3.8, plasterIdx: 3, tiledRoof: true },
    { x: 45, z: -34, w: 13, d: 9.5, h: 6.6, plasterIdx: 4, twoStorey: true },
    { x: -46, z: 33, w: 12, d: 9, h: 4.1, plasterIdx: 1, tiledRoof: true },
    { x: 22, z: 18, w: 11, d: 8.5, h: 6.4, plasterIdx: 0, twoStorey: true },
    { x: 44, z: 18, w: 11, d: 8.5, h: 3.9, plasterIdx: 2, tiledRoof: true },
    { x: 42, z: 35, w: 12.5, d: 9, h: 6.5, plasterIdx: 3, twoStorey: true },
    { x: 20, z: 36, w: 10, d: 8, h: 3.8, plasterIdx: 4, tiledRoof: true },
    // Outer ring shops & houses framing the street corridors
    { x: -25, z: -74, w: 14, d: 9, h: 6.4, plasterIdx: 1, twoStorey: true },
    { x: 24, z: -74, w: 14, d: 9, h: 6.2, plasterIdx: 2, twoStorey: true },
    { x: -24, z: 82, w: 14, d: 9, h: 6.5, plasterIdx: 4, twoStorey: true },
    { x: 25, z: 82, w: 14, d: 9, h: 6.1, plasterIdx: 0, twoStorey: true },
    { x: -82, z: -24, w: 10, d: 14, h: 6.3, plasterIdx: 2, twoStorey: true },
    { x: 82, z: 24, w: 10, d: 14, h: 6.3, plasterIdx: 3, twoStorey: true },
    ...(isDhayari
      ? ([
          // Expanded Pune Dhayari outer sectors: Raikar Mala, Benkar Vasti & DSK Vishwa South
          { x: -94, z: -78, w: 14, d: 10, h: 9.2, plasterIdx: 0, twoStorey: true },
          { x: 94, z: -78, w: 14, d: 10, h: 8.8, plasterIdx: 4, twoStorey: true },
          { x: -94, z: 28, w: 12, d: 10, h: 6.5, plasterIdx: 1, twoStorey: true },
          { x: 96, z: -24, w: 12, d: 10, h: 6.8, plasterIdx: 2, twoStorey: true },
          { x: -34, z: -96, w: 15, d: 9, h: 8.4, plasterIdx: 3, twoStorey: true },
          { x: 34, z: -96, w: 15, d: 9, h: 8.0, plasterIdx: 0, twoStorey: true },
          { x: -92, z: 94, w: 14, d: 10, h: 6.4, plasterIdx: 4, twoStorey: true },
          { x: 92, z: 94, w: 14, d: 10, h: 6.6, plasterIdx: 1, twoStorey: true },
          { x: -36, z: 132, w: 14, d: 9, h: 8.6, plasterIdx: 2, twoStorey: true },
          { x: 36, z: 132, w: 14, d: 9, h: 8.2, plasterIdx: 3, twoStorey: true },
          { x: -136, z: -26, w: 10, d: 14, h: 6.2, plasterIdx: 0, twoStorey: true },
          { x: 136, z: 28, w: 10, d: 14, h: 6.4, plasterIdx: 1, twoStorey: true },
        ] as HouseSpec[])
      : []),
  ];

  houses.forEach((h, idx) => {
    const hg = new THREE.Group();
    hg.position.set(h.x, 0.08, h.z);
    if (h.rotY) hg.rotation.y = h.rotY;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), plasterMats[h.plasterIdx % plasterMats.length]);
    wall.position.y = h.h * 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    hg.add(wall);

    if (h.tiledRoof) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(h.w, h.d) * 0.74, 2.2, 4), roofTileMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = h.h + 1.05;
      roof.castShadow = true;
      hg.add(roof);
    } else {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.3, 0.55, h.d + 0.3), concreteMat);
      parapet.position.y = h.h + 0.25;
      hg.add(parapet);
    }

    // Compound wall in front
    const compWall = new THREE.Mesh(new THREE.BoxGeometry(h.w + 1.8, 0.9, 0.28), concreteMat);
    compWall.position.set(0, 0.45, h.d * 0.5 + 1.1);
    compWall.castShadow = true;
    hg.add(compWall);

    // Windows (front & back)
    const floors = h.twoStorey ? [1.9, 4.7] : [1.9];
    floors.forEach((fy) => {
      [-h.w * 0.26, h.w * 0.26].forEach((wx) => {
        const winF = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.12), sharedWinMat);
        winF.position.set(wx, fy, h.d * 0.5 + 0.02);
        hg.add(winF);

        const winB = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.12), sharedWinMat);
        winB.position.set(wx, fy, -h.d * 0.5 - 0.02);
        hg.add(winB);
      });
    });

    // Small roof water tank on some houses
    if (idx % 2 === 0 && !h.tiledRoof) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.0, 10), darkMetalMat);
      tank.position.set(h.w * 0.25, h.h + 0.85, 0);
      hg.add(tank);
    }

    root.add(hg);
    registerCollider(h.x, h.z, h.w + 0.4, h.d + 0.4, `House ${idx + 1}`);
  });

  // =========================================================================
  // 4. INDIAN TREES (Instanced / Composite Neem, Banyan & Coconut Palms)
  // =========================================================================
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
  const neemPositions: [number, number, number][] = [
    [-34, -40, 1.25], [-12, -38, 1.05], [14, -40, 1.15], [38, -14, 1.0],
    [-14, 14, 1.35], [-40, 16, 1.1], [14, 42, 1.1], [52, 42, 1.2],
    [-56, -48, 1.1], [56, -48, 1.1], [-56, 48, 1.15], [56, 48, 1.1],
    [-78, 12, 1.25], [78, -14, 1.2], [-78, -58, 1.3], [78, 58, 1.3],
  ];
  // Add lush perimeter grove ring so no horizon feels bare
  const groveCount = isDhayari ? 48 : 36;
  const groveBaseRad = isDhayari ? 156 : 98;
  for (let i = 0; i < groveCount; i++) {
    const a = (i / groveCount) * Math.PI * 2;
    const rad = groveBaseRad + (i % 3) * 16;
    neemPositions.push([Math.cos(a) * rad, Math.sin(a) * rad, 1.3 + (i % 4) * 0.25]);
  }
  if (isDhayari) {
    neemPositions.push(
      [-92, -40, 1.2], [92, -40, 1.2], [-92, 42, 1.15], [92, 42, 1.25],
      [-45, 96, 1.2], [45, 96, 1.2], [-104, 102, 1.3], [104, 102, 1.25]
    );
  }

  // Instanced Neem canopies & trunks for Android-friendly draw calls
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 4.2, 7);
  trunkGeo.translate(0, 2.1, 0);
  const canopyGeo = new THREE.DodecahedronGeometry(2.6, 1);
  canopyGeo.translate(0, 5.2, 0);

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x3f7033, roughness: 0.88 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, neemPositions.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, foliageMat, neemPositions.length);
  trunkInst.castShadow = !isSoftwareGl;
  canopyInst.castShadow = !isSoftwareGl;
  canopyInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  neemPositions.forEach(([tx, tz, sc], i) => {
    dummy.position.set(tx, 0, tz);
    dummy.rotation.y = (i * 1.7) % (Math.PI * 2);
    dummy.scale.set(sc, sc * (0.9 + (i % 3) * 0.1), sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    canopyInst.setMatrixAt(i, dummy.matrix);

    cColor.setHSL(0.28 + (i % 5) * 0.012, 0.42, 0.28 + (i % 4) * 0.03);
    canopyInst.setColorAt(i, cColor);

    if (Math.abs(tx) < worldBound - 2 && Math.abs(tz) < worldBound - 2) {
      registerCollider(tx, tz, 1.1, 1.1, 'Tree');
    }
  });
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  root.add(trunkInst, canopyInst);

  // Coconut Palm Trees along main intersections
  const palmPositions: [number, number][] = [
    [-9, -9], [9, -9], [-9, 9], [9, 9],
    [-58, -9], [58, 9], [-9, -48], [9, 48],
  ];
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.8, side: THREE.DoubleSide });
  palmPositions.forEach(([px, pz]) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0.08, pz);
    const pTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 6.8, 7), trunkMat);
    pTrunk.position.y = 3.4;
    pTrunk.rotation.z = 0.06;
    pTrunk.castShadow = true;
    pg.add(pTrunk);

    for (let f = 0; f < 6; f++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 4), frondMat);
      frond.position.set(-0.2, 6.8, 0);
      frond.rotation.z = Math.PI * 0.62;
      frond.rotation.y = (f / 6) * Math.PI * 2;
      pg.add(frond);
    }
    root.add(pg);
    registerCollider(px, pz, 0.7, 0.7, 'Palm Tree');
  });

  // =========================================================================
  // 5. STREETLIGHTS (Sodium/Warm LED lamps along main roads)
  // =========================================================================
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.6 });
  const lightPositions: [number, number, number][] = [
    [-38, -6.2, 0], [-14, -6.2, 0], [14, -6.2, 0], [42, -6.2, 0],
    [-38, 6.2, Math.PI], [14, 6.2, Math.PI], [42, 6.2, Math.PI],
    [-6.2, -34, Math.PI / 2], [6.2, -16, -Math.PI / 2],
    [-6.2, 16, Math.PI / 2], [6.2, 34, -Math.PI / 2],
    ...(isDhayari
      ? ([
          [-92, -6.2, 0], [92, -6.2, 0],
          [-92, 6.2, Math.PI], [92, 6.2, Math.PI],
          [-6.2, -88, Math.PI / 2], [6.2, 88, -Math.PI / 2],
          [-44, 108.8, 0], [44, 108.8, 0],
        ] as [number, number, number][])
      : []),
  ];

  lightPositions.forEach(([lx, lz, rotY], idx) => {
    const sg = new THREE.Group();
    sg.position.set(lx, 0.08, lz);
    sg.rotation.y = rotY;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 5.4, 8), poleMat);
    pole.position.y = 2.7;
    pole.castShadow = true;
    sg.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.3), poleMat);
    arm.position.set(0, 5.3, 0.6);
    sg.add(arm);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xffa73b,
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.45), bulbMat);
    bulb.position.set(0, 5.2, 1.15);
    sg.add(bulb);

    // Keep real PointLights limited to 4 key chowk poles for mobile performance
    let pointLight: THREE.PointLight | null = null;
    if (idx % 3 === 0) {
      pointLight = new THREE.PointLight(0xffb35c, 0, 22, 1.8);
      pointLight.position.set(0, 4.9, 1.15);
      sg.add(pointLight);
    }

    root.add(sg);
    streetLights.push({ bulbMat, pointLight });
    registerCollider(lx, lz, 0.45, 0.45, 'Streetlight');
  });

  // =========================================================================
  // 6. DRIFTING 3D CLOUD CLUSTERS IN SKY
  // =========================================================================
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: 0.88,
  });
  for (let c = 0; c < 14; c++) {
    const cg = new THREE.Group();
    const angle = (c / 14) * Math.PI * 2;
    const dist = 65 + (c % 4) * 32;
    cg.position.set(Math.cos(angle) * dist, 56 + (c % 3) * 10, Math.sin(angle) * dist);
    for (let p = 0; p < 4; p++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(4.5 + (p % 2) * 2.5, 1), cloudMat);
      puff.position.set((p - 1.5) * 4.2, (p % 2) * 1.4, (p % 3) * 1.8);
      puff.scale.set(1.4, 0.65, 1.1);
      cg.add(puff);
    }
    root.add(cg);
    cloudGroups.push(cg);
  }

  // =========================================================================
  // 6B. PUNE DHAYARI EXCLUSIVE LANDMARKS (Gantry Arch, Mutha Canal, PMPML Stop)
  // =========================================================================
  if (isDhayari) {
    // 1. Dhayari Phata Highway Gantry Arch across Sinhagad Rd (z = 0, x = -11)
    const gantry = new THREE.Group();
    gantry.position.set(-11, 0.08, 0);
    [-6.1, 6.1].forEach((gz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 6.2, 10), darkMetalMat);
      col.position.set(0, 3.1, gz);
      col.castShadow = true;
      gantry.add(col);
      registerCollider(-11, gz, 0.7, 0.7, 'Dhayari Phata Arch');
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 13.0), darkMetalMat);
    beam.position.set(0, 6.0, 0);
    beam.castShadow = true;
    gantry.add(beam);

    const gantrySignTex = createSignboardTexture(
      'DHAYARI PHATA · SINHAGAD RD',
      '← DSK VISHWA  |  BENKAR VASTI  |  NARHE →',
      '#065f46',
      '#ffffff',
      '#fbbf24',
      maxAniso
    );
    const gantryMat = new THREE.MeshStandardMaterial({ map: gantrySignTex, roughness: 0.38 });
    const gantryBoard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.65, 10.6), gantryMat);
    gantryBoard.rotation.y = Math.PI / 2;
    gantryBoard.position.set(0, 6.3, 0);
    gantry.add(gantryBoard);
    root.add(gantry);

    // 2. Mutha Right Bank Canal along South edge (z = 67) + Bridges on all 5 NS Roads
    const canalWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0e7490,
      roughness: 0.14,
      metalness: 0.16,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    });
    const canalWater = new THREE.Mesh(new THREE.PlaneGeometry(460, 7.6), canalWaterMat);
    canalWater.rotation.x = -Math.PI / 2;
    canalWater.position.set(0, 0.015, 67);
    root.add(canalWater);

    // Canal Concrete Embankment Walls segmented neatly between the 5 road bridges
    const wallSegments: [number, number][] = [
      [-155, -126],
      [-114, -71],
      [-59, -6],
      [6, 59],
      [71, 114],
      [126, 155],
    ];
    [63.0, 71.0].forEach((cz) => {
      wallSegments.forEach(([x0, x1]) => {
        const w = x1 - x0;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.65, 0.55), concreteMat);
        wall.position.set((x0 + x1) * 0.5, 0.32, cz);
        wall.castShadow = true;
        wall.receiveShadow = true;
        root.add(wall);
      });
    });

    // Canal Bridge Decks & Guardrails across all 5 NS avenues
    nsRoads.forEach((bridgeX) => {
      const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.35, 9.2), concreteMat);
      bridgeDeck.position.set(bridgeX, 0.08, 67);
      bridgeDeck.receiveShadow = true;
      root.add(bridgeDeck);
      [-5.4, 5.4].forEach((offsetX) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 1.05, 9.4),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 })
        );
        rail.position.set(bridgeX + offsetX, 0.65, 67);
        rail.castShadow = true;
        root.add(rail);
        registerCollider(bridgeX + offsetX, 67, 0.5, 9.4, 'Canal Bridge Rail');
      });
    });

    // 3. PMPML Dhayari Gaon City Bus Stop Shelter (x = 12, z = 7.2)
    const stop = new THREE.Group();
    stop.position.set(12, 0.12, 7.2);
    const pmpmlRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const stopRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 2.2), pmpmlRed);
    stopRoof.position.set(0, 2.65, 0);
    stopRoof.castShadow = true;
    stop.add(stopRoof);

    const stopBack = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.3, 0.14), plasterMats[0]);
    stopBack.position.set(0, 1.25, 0.95);
    stopBack.castShadow = true;
    stop.add(stopBack);

    const stopSignTex = createSignboardTexture(
      'PMPML · DHAYARI GAON',
      'ROUTE 50: SHANIWARWADA ↔ DHAYARI PHATA',
      '#dc2626',
      '#ffffff',
      '#facc15',
      maxAniso
    );
    const stopBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.7, 0.14),
      new THREE.MeshStandardMaterial({ map: stopSignTex, roughness: 0.4 })
    );
    stopBoard.position.set(0, 2.95, -0.95);
    stop.add(stopBoard);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 0.65), darkMetalMat);
    bench.position.set(0, 0.35, 0.35);
    stop.add(bench);

    root.add(stop);
    registerCollider(12, 7.8, 5.6, 1.8, 'PMPML Bus Stop');
  }

  // =========================================================================
  // 7. INTERACTIVE BUILDINGS & MISSIONS
  // =========================================================================
  const interactiveBuildings: InteractiveBuildingInfo[] = isDhayari
    ? [
        {
          id: 'kirana',
          name: 'Pune Misal & Chai House',
          category: 'Dhayari Phata Tapri',
          description: 'Have spicy Kolhapuri-Pune Misal & cutting chai (+Health & Stamina).',
          x: -20,
          z: -9.5,
          actionLabel: 'Order Misal & Chai (₹20)',
          actionType: 'heal_chai',
        },
        {
          id: 'garage',
          name: 'Sahyadri 4x4 & Auto Works',
          category: 'Sinhagad Rd Garage',
          description: 'Service your Thar SUV or launch the Sinhagad Rd 4x4 Speed Trial.',
          x: 26,
          z: -10.5,
          actionLabel: 'Service Vehicle / Start SUV Run',
          actionType: 'repair_vehicle',
          missionId: 'thar_trial',
        },
        {
          id: 'mandir',
          name: 'Shri Dhayareswar Mandir',
          category: 'Dhayari Gaon Chowk',
          description: 'Accept neighborhood delivery, PMPML route, and patrol missions.',
          x: -25,
          z: 14.5,
          actionLabel: 'Accept Dhayari Mission',
          actionType: 'start_mission',
          missionId: 'chai_express',
        },
      ]
    : [
        {
          id: 'kirana',
          name: 'Sharma Kirana & Chai',
          category: 'Shop & Tea Stall',
          description: 'Sip fresh cutting masala chai (+Health & Stamina) or run parcel deliveries.',
          x: -20,
          z: -9.5,
          actionLabel: 'Drink Masala Chai (₹20)',
          actionType: 'heal_chai',
        },
        {
          id: 'garage',
          name: 'Bharat Auto Works',
          category: '4x4 Garage & Fuel Bunk',
          description: 'Repair & polish your vehicle, or start the Thar Off-Road Time Trial.',
          x: 26,
          z: -10.5,
          actionLabel: 'Repair Vehicle / Start SUV Trial',
          actionType: 'repair_vehicle',
          missionId: 'thar_trial',
        },
        {
          id: 'mandir',
          name: 'Mohalla Mandir Chowk',
          category: 'Community Heritage Chowk',
          description: 'Start neighborhood patrol, delivery, and passenger missions from the Chowk.',
          x: -25,
          z: 14.5,
          actionLabel: 'Accept Chowk Mission',
          actionType: 'start_mission',
          missionId: 'chai_express',
        },
      ];

  const missions: MissionDef[] = isDhayari
    ? [
        {
          id: 'chai_express',
          title: 'Dhayari Misal & Parcel Express',
          subtitle: 'Deliver hot misal pav & parcels from Dhayari Phata to local homes.',
          giver: 'Kulkarni Kaka',
          reward: 900,
          timeLimitSec: 95,
          steps: [
            { label: 'Deliver to DSK Vishwa Lane', x: -42, z: 45, radius: 4.5 },
            { label: 'Deliver to Benkar Vasti', x: 42, z: 28, radius: 4.5 },
            { label: 'Deliver to Raikar Mala Flats', x: 42, z: -45, radius: 4.5 },
          ],
        },
        {
          id: 'thar_trial',
          title: 'Sinhagad Rd Thar 4x4 Run',
          subtitle: 'Drive the Sherpa 4x4 Thar across Dhayari Phata, Mutha Canal & DSK Vishwa!',
          giver: 'Omkar Mechanic',
          reward: 1800,
          timeLimitSec: 95,
          requiredVehicle: 'thar',
          steps: [
            { label: 'Pass Dhayari Phata Arch', x: -11, z: 0, radius: 5.5 },
            { label: 'Turn at West Narhe Gate', x: -120, z: 0, radius: 6.0 },
            { label: 'Cross Mutha Canal & DSK Link', x: 0, z: 115, radius: 6.0 },
            { label: 'Finish at East Sinhagad Rd', x: 120, z: -55, radius: 6.0 },
          ],
        },
        {
          id: 'auto_shuttle',
          title: 'PMPML Bus Stop Shuttle',
          subtitle: 'Pick up commuters from Dhayari Gaon Stop & drop at Sahyadri Garage.',
          giver: 'Suresh Auto',
          reward: 1250,
          timeLimitSec: 85,
          steps: [
            { label: 'Pick up at Dhayari Gaon Bus Stop', x: 12, z: 2, radius: 5.2 },
            { label: 'Via Raikar Mala North Link', x: 0, z: -110, radius: 5.5 },
            { label: 'Drop at Sahyadri 4x4 Works', x: 26, z: -8, radius: 5.5 },
          ],
        },
        {
          id: 'night_patrol',
          title: 'Dhayari 300m Perimeter Patrol',
          subtitle: 'Patrol all four outer Dhayari junctions from Raikar Mala to DSK Vishwa.',
          giver: 'Patil Sir',
          reward: 1650,
          timeLimitSec: 110,
          steps: [
            { label: 'NW Raikar Mala Junction', x: -120, z: -110, radius: 6.0 },
            { label: 'NE Vadgaon Link Junction', x: 120, z: -110, radius: 6.0 },
            { label: 'SE DSK Canal Junction', x: 120, z: 115, radius: 6.0 },
            { label: 'SW Narhe South Junction', x: -120, z: 115, radius: 6.0 },
          ],
        },
      ]
    : [
        {
          id: 'chai_express',
          title: 'Chai & Kirana Express',
          subtitle: 'Deliver hot chai & groceries to 3 homes across the neighborhood.',
          giver: 'Sharma Ji',
          reward: 850,
          timeLimitSec: 95,
          steps: [
            { label: 'Deliver to South Colony Bungalow', x: -42, z: 45, radius: 4.5 },
            { label: 'Deliver to East Mohalla Villa', x: 42, z: 28, radius: 4.5 },
            { label: 'Deliver to North Lane Flats', x: 42, z: -45, radius: 4.5 },
          ],
        },
        {
          id: 'thar_trial',
          title: 'Thar Sherpa Chowk Run',
          subtitle: 'Take the Sherpa 4x4 SUV through all neighborhood speed checkpoints!',
          giver: 'Raju Mechanic',
          reward: 1500,
          timeLimitSec: 75,
          requiredVehicle: 'thar',
          steps: [
            { label: 'Checkpoint 1: Bazaar Main Crossing', x: 0, z: 0, radius: 5.5 },
            { label: 'Checkpoint 2: West Market Turn', x: -65, z: 0, radius: 5.5 },
            { label: 'Checkpoint 3: South Colony Stretch', x: 0, z: 55, radius: 5.5 },
            { label: 'Checkpoint 4: East Garage Finish', x: 65, z: -25, radius: 5.5 },
          ],
        },
        {
          id: 'auto_shuttle',
          title: 'Auto-Rickshaw Rush Hour',
          subtitle: 'Pick up passengers from Mandir Chowk and drop them at Bharat Garage.',
          giver: 'Pappu Auto',
          reward: 1100,
          timeLimitSec: 80,
          steps: [
            { label: 'Pick up passenger near Mandir Chowk', x: -12, z: 12, radius: 5.0 },
            { label: 'Drop at North Lane Gate', x: 0, z: -55, radius: 5.0 },
            { label: 'Final Stop: Bharat Auto Works', x: 26, z: -8, radius: 5.5 },
          ],
        },
        {
          id: 'night_patrol',
          title: 'Mohalla Perimeter Patrol',
          subtitle: 'Cruise around all four corner junctions to secure the neighborhood.',
          giver: 'Chowkidar Singh',
          reward: 1300,
          timeLimitSec: 90,
          steps: [
            { label: 'NW Temple Junction', x: -65, z: -55, radius: 5.5 },
            { label: 'NE Garage Junction', x: 65, z: -55, radius: 5.5 },
            { label: 'SE Colony Junction', x: 65, z: 55, radius: 5.5 },
            { label: 'SW Market Junction', x: -65, z: 55, radius: 5.5 },
          ],
        },
      ];

  const updateSignboards = (newArea: string, newCity: string) => {
    kiranaSignTex.dispose();
    garageSignTex.dispose();
    mandirArchTex.dispose();

    kiranaSignTex = createSignboardTexture(
      isDhayari ? 'PUNE MISAL & CHAI HOUSE' : 'SHARMA KIRANA & CHAI',
      `${newArea.toUpperCase()} · FRESH MASALA CHAI`,
      '#fef3c7',
      '#9a3412',
      '#d97706',
      maxAniso
    );
    garageSignTex = createSignboardTexture(
      isDhayari ? 'SAHYADRI 4x4 & AUTO' : 'BHARAT AUTO WORKS',
      `${newCity.toUpperCase()} · 4x4 SUV & BIKE SERVICE`,
      '#1e293b',
      '#facc15',
      '#dc2626',
      maxAniso
    );
    mandirArchTex = createSignboardTexture(
      `${newArea.toUpperCase()} CHOWK`,
      isDhayari ? 'SHRI DHAYARESHWAR MANDIR · PUNE' : 'SHRI MOHALLA MANDIR · EST. 1978',
      '#7c2d12',
      '#fde68a',
      '#f59e0b',
      maxAniso
    );

    kiranaSignMat.map = kiranaSignTex;
    kiranaSignMat.needsUpdate = true;
    garageSignMat.map = garageSignTex;
    garageSignMat.needsUpdate = true;
    mandirArchMat.map = mandirArchTex;
    mandirArchMat.needsUpdate = true;
  };

  return {
    root,
    colliders,
    interactiveBuildings,
    streetLights,
    windowGlowMats,
    roadMat,
    crossMat,
    cloudGroups,
    missions,
    worldBound,
    roadSpan,
    ewRoads,
    nsRoads,
    updateSignboards,
  };
}
