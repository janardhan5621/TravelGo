import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildPassengerAirliner } from '../../lib/airplane3d.ts';

interface HubPoint {
  name: string;
  lat: number;
  lon: number;
  color: number;
}

const HUBS: HubPoint[] = [
  { name: 'Santorini', lat: 36.4, lon: 25.4, color: 0x39a9db },
  { name: 'Amalfi', lat: 40.6, lon: 14.6, color: 0xff9f43 },
  { name: 'Swiss Alps', lat: 46.7, lon: 7.9, color: 0xa5e8f5 },
  { name: 'Kerala', lat: 9.5, lon: 76.5, color: 0x34d399 },
  { name: 'Bali', lat: -8.5, lon: 115.3, color: 0x2dd4bf },
  { name: 'Kyoto', lat: 35.0, lon: 135.8, color: 0xff9f43 },
];

const ROUTE_PAIRS: [number, number][] = [
  [0, 1],
  [1, 2],
  [0, 3],
  [3, 4],
  [4, 5],
  [2, 5],
];

// Reusable math helpers outside animation loop (zero per-frame GC)
const _vPos = new THREE.Vector3();
const _vNext = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _mat = new THREE.Matrix4();

function latLonToVec3(lat: number, lon: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

function createEarthTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich TravelGo ocean gradient
  const ocean = ctx.createLinearGradient(0, 0, 0, 512);
  ocean.addColorStop(0, '#123B5D');
  ocean.addColorStop(0.28, '#174f78');
  ocean.addColorStop(0.5, '#1d6998');
  ocean.addColorStop(0.75, '#14587b');
  ocean.addColorStop(1, '#123B5D');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle bathymetry graticule
  ctx.strokeStyle = 'rgba(165, 232, 245, 0.1)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Stylized procedural continent silhouettes (equirectangular projection)
  const landColor = '#0f766e';
  const coastalGlow = 'rgba(165, 232, 245, 0.25)';

  const drawPoly = (pts: [number, number][]) => {
    ctx.beginPath();
    pts.forEach(([lon, lat], i) => {
      const x = ((lon + 180) / 360) * 1024;
      const y = ((90 - lat) / 180) * 512;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.shadowColor = coastalGlow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = landColor;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(165, 232, 245, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };

  drawPoly([[-168, 65], [-140, 70], [-95, 72], [-78, 62], [-60, 52], [-68, 44], [-80, 32], [-82, 24], [-97, 22], [-88, 15], [-79, 9], [-85, 10], [-105, 20], [-118, 32], [-125, 48], [-140, 58]]);
  drawPoly([[-54, 70], [-38, 80], [-20, 78], [-22, 65], [-44, 60]]);
  drawPoly([[-78, 9], [-62, 10], [-48, 2], [-35, -8], [-40, -22], [-53, -34], [-65, -45], [-70, -54], [-75, -40], [-72, -18], [-80, -5]]);
  drawPoly([[-10, 36], [0, 38], [8, 44], [2, 50], [-8, 53], [-5, 58], [10, 57], [15, 68], [30, 70], [42, 66], [42, 52], [32, 46], [26, 40], [18, 40], [12, 45], [5, 42]]);
  drawPoly([[-16, 15], [-12, 32], [10, 36], [25, 32], [34, 30], [43, 12], [51, 10], [40, -10], [34, -26], [24, -34], [16, -34], [12, -18], [9, 2], [0, 5], [-10, 6]]);
  drawPoly([[32, 46], [42, 66], [70, 72], [115, 73], [155, 68], [170, 62], [150, 50], [140, 42], [130, 34], [122, 24], [108, 20], [102, 8], [98, 16], [88, 22], [78, 8], [68, 22], [58, 22], [48, 30], [36, 36]]);
  drawPoly([[130, 31], [136, 34], [141, 38], [145, 44], [141, 45], [137, 39], [132, 34]]);
  drawPoly([[96, 5], [106, -6], [118, -8], [126, -7], [118, -4], [104, -2]]);
  drawPoly([[114, -22], [128, -14], [142, -12], [152, -24], [148, -36], [136, -35], [120, -34], [114, -28]]);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createCloudTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  for (let i = 0; i < 42; i++) {
    const x = (i * 89) % 512;
    const y = 26 + ((i * 53) % 204);
    const rx = 26 + (i % 5) * 14;
    const ry = 8 + (i % 3) * 5;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    grad.addColorStop(0, 'rgba(247, 250, 252, 0.36)');
    grad.addColorStop(1, 'rgba(247, 250, 252, 0)');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function HeroGlobe3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setFallbackMode(true);
      return;
    }

    // Detect software WebGL via renderer string only for cost scaling
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2');
    if (!probeGl) {
      setFallbackMode(true);
      return;
    }
    const debugExt = probeGl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(probeGl.getParameter(debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : probeGl.RENDERER));
    probeGl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);

    let width = Math.max(280, container.clientWidth);
    let height = Math.max(280, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackMode(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 5.4);

    // Mandatory studio RoomEnvironment for PBR reflections on ocean & aircraft
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // Warm/cool 3-point lighting rig
    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.3);
    keyLight.position.set(5, 4, 5);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0c4a6e, 1.0);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const GLOBE_RADIUS = 1.62;

    // Ocean & Continent Earth sphere
    const earthTex = createEarthTexture(maxAniso);
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 48, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.48,
      metalness: 0.18,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    // Subtle cloud layer
    const cloudTex = createCloudTexture(maxAniso);
    const cloudGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.035, 36, 36);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      roughness: 0.9,
      metalness: 0.0,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    globeGroup.add(cloudMesh);

    // Atmospheric Fresnel glow shader
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.15, 36, 36);
    const atmoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.66 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
          gl_FragColor = vec4(0.22, 0.74, 0.97, 1.0) * intensity * 1.1;
        }
      `,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    globeGroup.add(atmoMesh);

    // Destination pins & glowing halos
    const pinGeo = new THREE.SphereGeometry(0.042, 12, 12);
    const ringGeo = new THREE.RingGeometry(0.055, 0.075, 20);
    const hubVectors = HUBS.map((hub) => {
      const pos = latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS + 0.015);
      const pin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: hub.color }));
      pin.position.copy(pos);
      globeGroup.add(pin);

      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: hub.color, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
      );
      ring.position.copy(pos).multiplyScalar(1.004);
      ring.lookAt(pos.clone().multiplyScalar(2));
      globeGroup.add(ring);
      return pos;
    });

    // Great-circle flight route curves
    const routeCurves: THREE.QuadraticBezierCurve3[] = ROUTE_PAIRS.map(([aIdx, bIdx]) => {
      const start = hubVectors[aIdx];
      const end = hubVectors[bIdx];
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const arcHeight = GLOBE_RADIUS + Math.min(0.68, start.distanceTo(end) * 0.34);
      mid.normalize().multiplyScalar(arcHeight);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.011, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.78,
      });
      globeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
      return curve;
    });

    // Animated pulse beacons traveling along great-circle flight routes
    const pulseGeo = new THREE.SphereGeometry(0.024, 10, 10);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const routePulses = routeCurves.map((curve, idx) => {
      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      globeGroup.add(pulse);
      return { mesh: pulse, curve, offset: idx / routeCurves.length };
    });

    // Sculpted passenger airliner gliding along a closed orbital flight curve
    const orbitPts: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      orbitPts.push(hubVectors[i].clone().normalize().multiplyScalar(GLOBE_RADIUS + 0.42));
    }
    const flightPath = new THREE.CatmullRomCurve3(orbitPts, true);
    const airlinerRig = buildPassengerAirliner(0.145, maxAniso);
    const airplane = airlinerRig.group;
    globeGroup.add(airplane);

    // Subtle trailing contrail orbs behind the airplane
    const trailGeo = new THREE.SphereGeometry(0.014, 8, 8);
    const trailDots = Array.from({ length: 8 }, (_, idx) => {
      const dot = new THREE.Mesh(
        trailGeo,
        new THREE.MeshBasicMaterial({
          color: 0xa5e8f5,
          transparent: true,
          opacity: 0.55 - idx * 0.06,
        })
      );
      globeGroup.add(dot);
      return dot;
    });

    // Ambient distant star dust via InstancedMesh
    const starCount = 120;
    const starGeo = new THREE.SphereGeometry(0.018, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xa5e8f5, transparent: true, opacity: 0.65 });
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const starDummy = new THREE.Object3D();
    for (let i = 0; i < starCount; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const phi = Math.acos(1 - 2 * ((i + 0.5) / starCount));
      const r = 3.2 + (i % 5) * 0.45;
      starDummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) * 0.75,
        r * Math.sin(phi) * Math.sin(theta) - 1.2
      );
      starDummy.scale.setScalar(0.6 + (i % 4) * 0.25);
      starDummy.updateMatrix();
      stars.setMatrixAt(i, starDummy.matrix);
    }
    stars.computeBoundingSphere();
    scene.add(stars);

    globeGroup.rotation.y = -1.65;
    globeGroup.rotation.x = 0.28;

    let pointerX = 0;
    let pointerY = 0;
    let dragging = false;
    let lastDragX = 0;
    let dragVelocityY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (dragging) {
        const dx = e.clientX - lastDragX;
        dragVelocityY = dx * 0.008;
        globeGroup.rotation.y += dragVelocityY;
        lastDragX = e.clientX;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastDragX = e.clientX;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      width = Math.max(260, container.clientWidth);
      height = Math.max(260, container.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let paused = document.hidden;
    let lastTime = performance.now();
    let flightT = 0;

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        lastTime = performance.now();
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || paused) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed || paused) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!dragging) {
        dragVelocityY = THREE.MathUtils.damp(dragVelocityY, 0, 4, dt);
        globeGroup.rotation.y += (0.14 + dragVelocityY) * dt;
      }
      cloudMesh.rotation.y += 0.05 * dt;

      const targetRotX = THREE.MathUtils.clamp(0.28 + pointerY * 0.18, -0.35, 0.72);
      const targetCamX = pointerX * 0.32;
      globeGroup.rotation.x = THREE.MathUtils.damp(globeGroup.rotation.x, targetRotX, 4.5, dt);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.5, dt);
      camera.lookAt(0, 0, 0);

      stars.rotation.y += 0.012 * dt;

      for (let i = 0; i < routePulses.length; i++) {
        const rp = routePulses[i];
        const t = (flightT * 1.45 + rp.offset) % 1;
        rp.curve.getPointAt(t, _vPos);
        rp.mesh.position.copy(_vPos);
      }

      flightT = (flightT + dt * 0.075) % 1;
      flightPath.getPointAt(flightT, _vPos);
      flightPath.getPointAt((flightT + 0.01) % 1, _vNext);
      airplane.position.copy(_vPos);

      _vUp.copy(_vPos).normalize();
      _vFwd.subVectors(_vNext, _vPos).normalize();
      _vRight.crossVectors(_vUp, _vFwd).normalize();
      _vUp.crossVectors(_vFwd, _vRight).normalize();
      _mat.makeBasis(_vRight, _vUp, _vFwd);
      airplane.quaternion.setFromRotationMatrix(_mat);
      airplane.rotateZ(Math.sin(flightT * Math.PI * 6) * 0.16);

      for (let i = 0; i < trailDots.length; i++) {
        const tTrail = (flightT - (i + 1) * 0.011 + 1) % 1;
        flightPath.getPointAt(tTrail, _vPos);
        trailDots[i].position.copy(_vPos);
      }

      if (routeCurves.length === 0) return;

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);

      airlinerRig.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else if (mesh.material) mesh.material.dispose();
        }
      });
      earthTex.dispose();
      cloudTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackMode) {
    return (
      <div className="relative w-full h-full min-h-[340px] flex items-center justify-center">
        <div className="w-64 h-64 sm:w-80 sm:h-80 rounded-full bg-gradient-to-br from-sky-400 via-cyan-600 to-slate-900 shadow-2xl border border-sky-300/40 relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.28),transparent_60%)]" />
          <div className="absolute inset-6 rounded-full border border-sky-200/25" />
          <div className="absolute inset-14 rounded-full border border-sky-200/20" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full min-h-[340px] lg:min-h-[440px] cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D rotating Earth globe showing TravelGo flight routes"
    />
  );
}
