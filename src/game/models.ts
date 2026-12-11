import * as THREE from 'three';
import { createPlateTexture } from './textures';
import { VehicleType } from './types';

export interface VehicleRig {
  group: THREE.Group;
  bodyTiltGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  headlightSpot: THREE.SpotLight | null;
  riderSeatAnchor: THREE.Object3D;
  plateMesh: THREE.Mesh | null;
  halfWidth: number;
  halfLength: number;
}

export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
}

function makeWheel(radius: number, width: number, rimColor = 0x9ca3af): THREE.Group {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1e,
    roughness: 0.88,
    metalness: 0.05,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.3,
    metalness: 0.8,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.04, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.7 }));
  wheel.add(hub);

  return wheel;
}

function addContactShadow(parent: THREE.Group, w: number, l: number, shadowTex: THREE.Texture) {
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.03;
  parent.add(plane);
}

export function createVehicleRig(
  type: VehicleType,
  bodyHex: number,
  plateText: string,
  shadowTex: THREE.Texture,
  enableSpotLight: boolean
): VehicleRig {
  const group = new THREE.Group();
  const bodyTiltGroup = new THREE.Group();
  group.add(bodyTiltGroup);

  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const matteTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d20,
    roughness: 0.82,
    metalness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.18,
    metalness: 0.92,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x172536,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.78,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xfff2b2,
    emissiveIntensity: 0.1,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });

  const riderSeatAnchor = new THREE.Object3D();
  let plateMesh: THREE.Mesh | null = null;
  let halfWidth = 0.95;
  let halfLength = 2.0;

  const plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.45 });

  if (type === 'thar') {
    halfWidth = 1.02;
    halfLength = 2.08;
    addContactShadow(group, 2.5, 4.7, shadowTex);

    // Lower chassis & bumper
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.34, 3.85), matteTrimMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = true;
    bodyTiltGroup.add(chassis);

    // Front rugged bumper
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.26, 0.28), matteTrimMat);
    frontBumper.position.set(0, 0.56, 2.0);
    frontBumper.castShadow = true;
    bodyTiltGroup.add(frontBumper);

    // Rear bumper
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 0.22), matteTrimMat);
    rearBumper.position.set(0, 0.56, -1.96);
    bodyTiltGroup.add(rearBumper);

    // Hood / bonnet (long boxy Thar hood)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.48, 1.38), paintMat);
    hood.position.set(0, 1.0, 1.18);
    hood.castShadow = true;
    hood.receiveShadow = true;
    bodyTiltGroup.add(hood);

    // Main tub body
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.58, 2.35), paintMat);
    lowerBody.position.set(0, 1.02, -0.66);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    bodyTiltGroup.add(lowerBody);

    // Flared black wheel-arch fenders (4x)
    const archPositions: [number, number][] = [
      [-0.92, 1.25],
      [0.92, 1.25],
      [-0.92, -1.2],
      [0.92, -1.2],
    ];
    archPositions.forEach(([ax, az]) => {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.92), matteTrimMat);
      arch.position.set(ax, 0.94, az);
      arch.castShadow = true;
      bodyTiltGroup.add(arch);
    });

    // Hardtop matte-black cabin roof + windshield frame
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.66, 2.02), matteTrimMat);
    cabin.position.set(0, 1.63, -0.62);
    cabin.castShadow = true;
    bodyTiltGroup.add(cabin);

    // Tinted windows
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.08), glassMat);
    windshield.position.set(0, 1.58, 0.44);
    windshield.rotation.x = -0.18;
    bodyTiltGroup.add(windshield);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.44, 1.56), glassMat);
    sideWin.position.set(0, 1.62, -0.62);
    bodyTiltGroup.add(sideWin);

    // Iconic 7-slot vertical front grille
    const grilleBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.08), paintMat);
    grilleBase.position.set(0, 1.0, 1.88);
    bodyTiltGroup.add(grilleBase);
    for (let s = -3; s <= 3; s++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.04), matteTrimMat);
      slot.position.set(s * 0.13, 1.0, 1.92);
      bodyTiltGroup.add(slot);
    }

    // Round headlights
    [-0.64, 0.64].forEach((hx) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 14), headlightMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(hx, 1.01, 1.89);
      bodyTiltGroup.add(lamp);
    });

    // Taillights
    [-0.74, 0.74].forEach((tx) => {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.06), taillightMat);
      tail.position.set(tx, 1.02, -1.86);
      bodyTiltGroup.add(tail);
    });

    // Tailgate-mounted spare off-road wheel
    const spare = makeWheel(0.41, 0.24, 0x374151);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.06, -1.98);
    bodyTiltGroup.add(spare);

    // License plates
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.13), plateMat);
    frontPlate.position.set(0, 0.56, 2.15);
    bodyTiltGroup.add(frontPlate);
    plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.13), plateMat);
    plateMesh.rotation.y = Math.PI;
    plateMesh.position.set(-0.55, 0.78, -1.87);
    bodyTiltGroup.add(plateMesh);

    // 4 Rugged Off-Road Wheels
    const wheelRadius = 0.43;
    const wheelData: [number, number, boolean][] = [
      [-0.92, 1.25, true],
      [0.92, 1.25, true],
      [-0.92, -1.2, false],
      [0.92, -1.2, false],
    ];
    wheelData.forEach(([wx, wz, isFront]) => {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelRadius, wz);
      const w = makeWheel(wheelRadius, 0.28, 0x4b5563);
      pivot.add(w);
      group.add(pivot);
      wheels.push(w);
      if (isFront) frontSteerPivots.push(pivot);
    });

    riderSeatAnchor.position.set(0.38, 0.95, -0.2);
    bodyTiltGroup.add(riderSeatAnchor);
  } else if (type === 'hatch') {
    halfWidth = 0.9;
    halfLength = 1.88;
    addContactShadow(group, 2.15, 4.1, shadowTex);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 3.56), paintMat);
    lower.position.set(0, 0.62, 0);
    lower.castShadow = true;
    lower.receiveShadow = true;
    bodyTiltGroup.add(lower);

    const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.24, 1.02), paintMat);
    hoodSlope.position.set(0, 0.88, 1.18);
    hoodSlope.rotation.x = 0.16;
    hoodSlope.castShadow = true;
    bodyTiltGroup.add(hoodSlope);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 1.85), paintMat);
    cabin.position.set(0, 1.14, -0.26);
    cabin.castShadow = true;
    bodyTiltGroup.add(cabin);

    const glassStrip = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 1.62), glassMat);
    glassStrip.position.set(0, 1.13, -0.24);
    bodyTiltGroup.add(glassStrip);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.44, 0.08), glassMat);
    windshield.position.set(0, 1.09, 0.72);
    windshield.rotation.x = -0.58;
    bodyTiltGroup.add(windshield);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.08), matteTrimMat);
    grille.position.set(0, 0.56, 1.79);
    bodyTiltGroup.add(grille);

    [-0.58, 0.58].forEach((hx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.08), headlightMat);
      lamp.position.set(hx, 0.68, 1.78);
      bodyTiltGroup.add(lamp);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), taillightMat);
      tail.position.set(hx, 0.72, -1.79);
      bodyTiltGroup.add(tail);
    });

    plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), plateMat);
    plateMesh.rotation.y = Math.PI;
    plateMesh.position.set(0, 0.46, -1.8);
    bodyTiltGroup.add(plateMesh);

    const wheelRadius = 0.33;
    const wheelData: [number, number, boolean][] = [
      [-0.82, 1.12, true],
      [0.82, 1.12, true],
      [-0.82, -1.12, false],
      [0.82, -1.12, false],
    ];
    wheelData.forEach(([wx, wz, isFront]) => {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelRadius, wz);
      const w = makeWheel(wheelRadius, 0.21, 0xd1d5db);
      pivot.add(w);
      group.add(pivot);
      wheels.push(w);
      if (isFront) frontSteerPivots.push(pivot);
    });

    riderSeatAnchor.position.set(0.32, 0.75, -0.15);
    bodyTiltGroup.add(riderSeatAnchor);
  } else if (type === 'auto') {
    // Classic Indian Auto-Rickshaw (3-wheeler)
    halfWidth = 0.74;
    halfLength = 1.42;
    addContactShadow(group, 1.65, 2.9, shadowTex);

    const yellowMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.35,
      clearcoat: 0.6,
    });
    const greenMat = new THREE.MeshPhysicalMaterial({
      color: bodyHex || 0x15803d,
      roughness: 0.38,
      clearcoat: 0.5,
    });

    // Floor pan
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 2.3), matteTrimMat);
    floor.position.set(0, 0.34, -0.05);
    floor.castShadow = true;
    bodyTiltGroup.add(floor);

    // Front yellow nose cowl
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 0.64), yellowMat);
    nose.position.set(0, 0.68, 0.92);
    nose.castShadow = true;
    bodyTiltGroup.add(nose);

    // Rear passenger tub
    const rearTub = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.62, 1.28), greenMat);
    rearTub.position.set(0, 0.68, -0.58);
    rearTub.castShadow = true;
    bodyTiltGroup.add(rearTub);

    // Windshield frame + glass
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.06), glassMat);
    shield.position.set(0, 1.24, 0.76);
    shield.rotation.x = -0.22;
    bodyTiltGroup.add(shield);

    // Canvas / rexine black canopy roof
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 1.98), matteTrimMat);
    canopy.position.set(0, 1.64, -0.22);
    canopy.castShadow = true;
    bodyTiltGroup.add(canopy);

    // Canopy pillars
    [
      [-0.58, -1.12],
      [0.58, -1.12],
      [-0.44, 0.68],
      [0.44, 0.68],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), matteTrimMat);
      post.position.set(px, 1.28, pz);
      bodyTiltGroup.add(post);
    });

    // Center single round headlamp
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.68, 1.25);
    bodyTiltGroup.add(lamp);

    [-0.46, 0.46].forEach((tx) => {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.05), taillightMat);
      tail.position.set(tx, 0.64, -1.23);
      bodyTiltGroup.add(tail);
    });

    plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.11), plateMat);
    plateMesh.rotation.y = Math.PI;
    plateMesh.position.set(0, 0.45, -1.23);
    bodyTiltGroup.add(plateMesh);

    const wr = 0.25;
    const frontPivot = new THREE.Group();
    frontPivot.position.set(0, wr, 1.02);
    const fw = makeWheel(wr, 0.14, 0x9ca3af);
    frontPivot.add(fw);
    group.add(frontPivot);
    wheels.push(fw);
    frontSteerPivots.push(frontPivot);

    [-0.62, 0.62].forEach((wx) => {
      const rw = makeWheel(wr, 0.16, 0x9ca3af);
      rw.position.set(wx, wr, -0.78);
      group.add(rw);
      wheels.push(rw);
    });

    riderSeatAnchor.position.set(0, 0.68, 0.26);
    bodyTiltGroup.add(riderSeatAnchor);
  } else {
    // Royal Enfield Bullet-style Cruiser Bike
    halfWidth = 0.45;
    halfLength = 1.15;
    addContactShadow(group, 0.95, 2.3, shadowTex);

    // Engine block & cradle
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.48), chromeMat);
    engine.position.set(0, 0.46, 0.02);
    engine.castShadow = true;
    bodyTiltGroup.add(engine);

    // Teardrop fuel tank
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.62), paintMat);
    tank.position.set(0, 0.82, 0.22);
    tank.castShadow = true;
    bodyTiltGroup.add(tank);

    // Leather seat
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.78 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.68), seatMat);
    seat.position.set(0, 0.76, -0.34);
    seat.castShadow = true;
    bodyTiltGroup.add(seat);

    // Chrome exhaust pipe
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.15, 10), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.21, 0.34, -0.34);
    bodyTiltGroup.add(exhaust);

    // Rear mudguard & taillight
    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.55), paintMat);
    rearFender.position.set(0, 0.58, -0.74);
    bodyTiltGroup.add(rearFender);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), taillightMat);
    tail.position.set(0, 0.62, -1.03);
    bodyTiltGroup.add(tail);

    // Front steering fork + handlebar + round headlamp
    const forkPivot = new THREE.Group();
    forkPivot.position.set(0, 0.34, 0.74);

    const forkBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.76, 8), chromeMat);
    forkBar.position.set(0, 0.34, -0.08);
    forkBar.rotation.x = -0.28;
    forkPivot.add(forkBar);

    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 8), chromeMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 0.7, -0.18);
    forkPivot.add(handleBar);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 12), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.58, 0.04);
    forkPivot.add(lamp);

    const fw = makeWheel(0.34, 0.11, 0xd1d5db);
    forkPivot.add(fw);
    wheels.push(fw);
    frontSteerPivots.push(forkPivot);
    bodyTiltGroup.add(forkPivot);

    const rw = makeWheel(0.33, 0.13, 0xd1d5db);
    rw.position.set(0, 0.33, -0.74);
    bodyTiltGroup.add(rw);
    wheels.push(rw);

    riderSeatAnchor.position.set(0, 0.78, -0.2);
    bodyTiltGroup.add(riderSeatAnchor);
  }

  let headlightSpot: THREE.SpotLight | null = null;
  if (enableSpotLight) {
    headlightSpot = new THREE.SpotLight(0xfff4d2, 0, 32, Math.PI / 5, 0.45, 1.5);
    headlightSpot.position.set(0, 1.0, halfLength - 0.1);
    headlightSpot.target.position.set(0, 0.2, halfLength + 14);
    bodyTiltGroup.add(headlightSpot);
    bodyTiltGroup.add(headlightSpot.target);
  }

  return {
    group,
    bodyTiltGroup,
    wheels,
    frontSteerPivots,
    headlightMat,
    taillightMat,
    headlightSpot,
    riderSeatAnchor,
    plateMesh,
    halfWidth,
    halfLength,
  };
}

export function createCharacterRig(
  shirtHex: number,
  pantsHex: number,
  skinHex = 0xc68b59,
  withSunglasses = true
): CharacterRig {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.22), pantsMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.09;
  hips.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.24), shirtMat);
  chest.position.y = 0.25;
  chest.castShadow = true;
  torso.add(chest);

  const head = new THREE.Group();
  head.position.y = 0.54;
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.25, 0.23), skinMat);
  cranium.position.y = 0.14;
  cranium.castShadow = true;
  head.add(cranium);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.1, 0.245), hairMat);
  hair.position.set(0, 0.24, -0.01);
  head.add(hair);

  if (withSunglasses) {
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.05, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 })
    );
    shades.position.set(0, 0.16, 0.12);
    head.add(shades);
  }

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.27, 0.45, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.12), shirtMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    arm.add(upper);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.1), skinMat);
    forearm.position.y = -0.39;
    forearm.castShadow = true;
    arm.add(forearm);
    torso.add(arm);
    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.1, -0.04, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.15), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    leg.add(knee);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.13), pantsMat);
    shin.position.y = -0.19;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.23), shoeMat);
    shoe.position.set(0, -0.41, 0.04);
    shoe.castShadow = true;
    knee.add(shoe);

    hips.add(leg);
    return { leg, knee };
  };

  const left = makeLeg(-1);
  const right = makeLeg(1);

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg: left.leg,
    rightLeg: right.leg,
    leftKnee: left.knee,
    rightKnee: right.knee,
  };
}
