import * as THREE from 'three';

function createFuselageTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Clean pearl off-white fuselage body
  ctx.fillStyle = '#f7fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle deep ocean lower belly shading
  const belly = ctx.createLinearGradient(0, 140, 0, 256);
  belly.addColorStop(0, 'rgba(18, 59, 93, 0)');
  belly.addColorStop(1, 'rgba(18, 59, 93, 0.28)');
  ctx.fillStyle = belly;
  ctx.fillRect(0, 140, 512, 116);

  // Airline livery cheatline stripes (Sky Blue + Sunset Orange)
  ctx.fillStyle = '#123B5D';
  ctx.fillRect(0, 146, 512, 10);
  ctx.fillStyle = '#39A9DB';
  ctx.fillRect(0, 138, 512, 8);
  ctx.fillStyle = '#FF9F43';
  ctx.fillRect(0, 156, 512, 5);

  // Cabin passenger windows along both flanks
  ctx.fillStyle = '#172B3A';
  for (let i = 0; i < 24; i++) {
    const x = 90 + i * 14.5;
    // Left flank
    ctx.beginPath();
    ctx.roundRect(x, 112, 6, 9, 2.5);
    ctx.fill();
    // Right flank mirror on UV wrap
    ctx.beginPath();
    ctx.roundRect(x, 42, 6, 9, 2.5);
    ctx.fill();
  }

  // Subtle panel seam lines
  ctx.strokeStyle = 'rgba(23, 43, 58, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 64; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTailTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#123B5D');
  grad.addColorStop(0.55, '#1b5d8c');
  grad.addColorStop(1, '#39A9DB');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Sunset orange diagonal swoosh on vertical stabilizer
  ctx.fillStyle = '#FF9F43';
  ctx.beginPath();
  ctx.moveTo(0, 200);
  ctx.quadraticCurveTo(130, 145, 256, 40);
  ctx.lineTo(256, 86);
  ctx.quadraticCurveTo(140, 185, 0, 240);
  ctx.closePath();
  ctx.fill();

  // Soft cyan accent highlight stripe
  ctx.fillStyle = '#A5E8F5';
  ctx.beginPath();
  ctx.moveTo(0, 184);
  ctx.quadraticCurveTo(125, 130, 256, 22);
  ctx.lineTo(256, 36);
  ctx.quadraticCurveTo(125, 142, 0, 196);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface AirlinerRig {
  group: THREE.Group;
  dispose: () => void;
  navLights: THREE.Mesh[];
  fanRings: THREE.Mesh[];
}

/**
 * Composite 12+ part sculpted passenger airliner facing +Z.
 * Uses LatheGeometry fuselage, bevelled ExtrudeGeometry swept wings & winglets,
 * twin turbofan engine nacelles, cockpit glazing, tail livery, and navigation lights.
 */
export function buildPassengerAirliner(scale = 1, maxAnisotropy = 4): AirlinerRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const fuselageTex = createFuselageTexture();
  fuselageTex.anisotropy = maxAnisotropy;
  const tailTex = createTailTexture();
  tailTex.anisotropy = maxAnisotropy;
  disposables.push(fuselageTex, tailTex);

  // Distinct PBR materials with >= 0.25 roughness/metalness contrast
  const fuselageMat = new THREE.MeshPhysicalMaterial({
    map: fuselageTex,
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xe6eef5,
    roughness: 0.34,
    metalness: 0.25,
  });
  const liveryOceanMat = new THREE.MeshStandardMaterial({
    color: 0x123b5d,
    roughness: 0.28,
    metalness: 0.35,
  });
  const tailMat = new THREE.MeshPhysicalMaterial({
    map: tailTex,
    roughness: 0.26,
    metalness: 0.2,
    clearcoat: 0.75,
  });
  const orangeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xff9f43,
    roughness: 0.28,
    metalness: 0.22,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.16,
    metalness: 0.92,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x172b3a,
    roughness: 0.45,
    metalness: 0.82,
  });
  const cockpitMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1f33,
    roughness: 0.08,
    metalness: 0.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const whiteStrobeMat = new THREE.MeshBasicMaterial({ color: 0xfff7ed });
  const exhaustGlowMat = new THREE.MeshBasicMaterial({
    color: 0xa5e8f5,
    transparent: true,
    opacity: 0.55,
  });

  disposables.push(
    fuselageMat,
    wingMat,
    liveryOceanMat,
    tailMat,
    orangeTrimMat,
    chromeMat,
    darkMetalMat,
    cockpitMat,
    redLightMat,
    greenLightMat,
    whiteStrobeMat,
    exhaustGlowMat
  );

  // 1. Sculpted passenger fuselage using LatheGeometry (oriented along +Z after rotation)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -2.15),
    new THREE.Vector2(0.04, -2.02),
    new THREE.Vector2(0.11, -1.72),
    new THREE.Vector2(0.21, -1.25),
    new THREE.Vector2(0.275, -0.78),
    new THREE.Vector2(0.295, -0.2),
    new THREE.Vector2(0.295, 0.88),
    new THREE.Vector2(0.28, 1.24),
    new THREE.Vector2(0.23, 1.54),
    new THREE.Vector2(0.14, 1.78),
    new THREE.Vector2(0.06, 1.92),
    new THREE.Vector2(0.0, 1.98),
  ];
  const fuselageGeo = new THREE.LatheGeometry(profile, 36);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, fuselageMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  group.add(fuselage);
  disposables.push(fuselageGeo);

  // 2. Wraparound cockpit glazing canopy
  const cockpitGeo = new THREE.SphereGeometry(0.22, 20, 14, 0, Math.PI, 0, Math.PI * 0.45);
  const cockpit = new THREE.Mesh(cockpitGeo, cockpitMat);
  cockpit.scale.set(1.06, 0.62, 1.28);
  cockpit.position.set(0, 0.145, 1.38);
  cockpit.rotation.x = 0.28;
  group.add(cockpit);
  disposables.push(cockpitGeo);

  // 3. Belly wing-root aerodynamic fairing
  const fairingGeo = new THREE.CapsuleGeometry(0.24, 0.92, 10, 16);
  fairingGeo.rotateX(Math.PI / 2);
  const fairing = new THREE.Mesh(fairingGeo, wingMat);
  fairing.scale.set(1.22, 0.56, 1.0);
  fairing.position.set(0, -0.17, 0.08);
  group.add(fairing);
  disposables.push(fairingGeo);

  // 4. Swept bevelled main wings (port & starboard)
  const buildWing = (side: 1 | -1) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.62);
    shape.lineTo(side * 2.55, -0.82);
    shape.lineTo(side * 2.48, -1.04);
    shape.lineTo(0, -0.26);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);
    const wing = new THREE.Mesh(geo, wingMat);
    wing.position.set(0, -0.09, 0.05);
    wing.rotation.z = side * 0.085; // subtle upward dihedral
    wing.castShadow = true;
    wing.receiveShadow = true;
    group.add(wing);
    disposables.push(geo);

    // 5. Upturned blended winglet
    const wlShape = new THREE.Shape();
    wlShape.moveTo(0, 0);
    wlShape.lineTo(0.24, -0.14);
    wlShape.lineTo(0.18, 0.42);
    wlShape.lineTo(0.05, 0.42);
    wlShape.closePath();
    const wlGeo = new THREE.ExtrudeGeometry(wlShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const winglet = new THREE.Mesh(wlGeo, orangeTrimMat);
    winglet.rotation.y = side * (Math.PI / 2);
    winglet.rotation.x = side * 0.14;
    winglet.position.set(side * 2.5, 0.14, -0.88);
    group.add(winglet);
    disposables.push(wlGeo);

    // 6. Wingtip leading-edge navigation light
    const lightGeo = new THREE.SphereGeometry(0.042, 10, 10);
    const navLight = new THREE.Mesh(lightGeo, side === 1 ? greenLightMat : redLightMat);
    navLight.position.set(side * 2.54, 0.14, -0.82);
    group.add(navLight);
    disposables.push(lightGeo);
    return navLight;
  };

  const portNav = buildWing(-1);
  const stbdNav = buildWing(1);

  // 7. Twin under-wing turbofan engine pods + pylons + chrome intake lip + spinning fan
  const fanRings: THREE.Mesh[] = [];
  const pylonGeo = new THREE.BoxGeometry(0.06, 0.18, 0.48);
  const nacelleGeo = new THREE.CylinderGeometry(0.165, 0.15, 0.62, 22);
  nacelleGeo.rotateX(Math.PI / 2);
  const lipGeo = new THREE.TorusGeometry(0.155, 0.022, 10, 24);
  const fanGeo = new THREE.CylinderGeometry(0.138, 0.138, 0.04, 16);
  fanGeo.rotateX(Math.PI / 2);
  const exhaustGeo = new THREE.ConeGeometry(0.09, 0.24, 14);
  exhaustGeo.rotateX(-Math.PI / 2);
  const coreGlowGeo = new THREE.CircleGeometry(0.085, 16);
  disposables.push(pylonGeo, nacelleGeo, lipGeo, fanGeo, exhaustGeo, coreGlowGeo);

  ([-1, 1] as const).forEach((side) => {
    const x = side * 0.96;
    const pylon = new THREE.Mesh(pylonGeo, wingMat);
    pylon.position.set(x, -0.14, 0.18);
    group.add(pylon);

    const nacelle = new THREE.Mesh(nacelleGeo, liveryOceanMat);
    nacelle.position.set(x, -0.28, 0.22);
    nacelle.castShadow = true;
    group.add(nacelle);

    const intakeLip = new THREE.Mesh(lipGeo, chromeMat);
    intakeLip.position.set(x, -0.28, 0.525);
    group.add(intakeLip);

    const fanDisk = new THREE.Mesh(fanGeo, darkMetalMat);
    fanDisk.position.set(x, -0.28, 0.48);
    group.add(fanDisk);
    fanRings.push(fanDisk);

    const cone = new THREE.Mesh(exhaustGeo, darkMetalMat);
    cone.position.set(x, -0.28, -0.19);
    group.add(cone);

    const glow = new THREE.Mesh(coreGlowGeo, exhaustGlowMat);
    glow.rotation.y = Math.PI;
    glow.position.set(x, -0.28, -0.12);
    group.add(glow);
  });

  // 8. Vertical tail stabilizer with TravelGo sky/ocean/sunset livery
  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(0, 0);
  vTailShape.lineTo(0.86, 0);
  vTailShape.lineTo(0.32, 0.98);
  vTailShape.lineTo(0.04, 0.98);
  vTailShape.closePath();
  const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, {
    depth: 0.046,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  vTailGeo.center();
  // Normalize UVs nicely onto tail texture
  const posAttr = vTailGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    uvArr[i * 2] = (posAttr.getX(i) + 0.45) / 0.9;
    uvArr[i * 2 + 1] = (posAttr.getY(i) + 0.5) / 1.0;
  }
  vTailGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  const vTail = new THREE.Mesh(vTailGeo, tailMat);
  vTail.rotation.y = -Math.PI / 2;
  vTail.position.set(0, 0.54, -1.62);
  vTail.castShadow = true;
  group.add(vTail);
  disposables.push(vTailGeo);

  // 9. Swept horizontal tailplanes (port & starboard)
  ([-1, 1] as const).forEach((side) => {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, 0.24);
    hShape.lineTo(side * 1.02, -0.32);
    hShape.lineTo(side * 0.96, -0.46);
    hShape.lineTo(0, -0.18);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    hGeo.rotateX(-Math.PI / 2);
    const hTail = new THREE.Mesh(hGeo, wingMat);
    hTail.position.set(0, 0.06, -1.62);
    hTail.rotation.z = side * 0.06;
    group.add(hTail);
    disposables.push(hGeo);
  });

  // 10. Anti-collision dorsal & tail beacon strobes
  const strobeGeo = new THREE.SphereGeometry(0.036, 10, 10);
  const topBeacon = new THREE.Mesh(strobeGeo, whiteStrobeMat);
  topBeacon.position.set(0, 1.04, -1.86);
  group.add(topBeacon);
  const bellyBeacon = new THREE.Mesh(strobeGeo, redLightMat);
  bellyBeacon.position.set(0, -0.31, -0.3);
  group.add(bellyBeacon);
  disposables.push(strobeGeo);

  group.scale.setScalar(scale);

  return {
    group,
    navLights: [portNav, stbdNav, topBeacon, bellyBeacon],
    fanRings,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
