import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildPassengerAirliner } from '../../lib/airplane3d.ts';

interface HoloFlight3DProps {
  active?: boolean;
}

// Reusable math helpers outside render loop (zero per-frame GC)
const _pos = new THREE.Vector3();
const _next = new THREE.Vector3();
const _look = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _engL = new THREE.Vector3();
const _engR = new THREE.Vector3();

function createHologramMaterial(timeUniform: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: timeUniform,
      uColorCore: { value: new THREE.Color(0x39a9db) },
      uColorRim: { value: new THREE.Color(0xa5e8f5) },
      uColorAccent: { value: new THREE.Color(0xff9f43) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorCore;
      uniform vec3 uColorRim;
      uniform vec3 uColorAccent;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewPos);
        float fresnel = pow(1.0 - abs(dot(n, v)), 2.15);

        // Moving horizontal hologram scanlines
        float scan = 0.55 + 0.45 * sin(vWorldPos.y * 26.0 - uTime * 5.2);
        // Subtle sweep band gliding across the hull
        float sweep = smoothstep(0.0, 0.35, 1.0 - abs(fract(vWorldPos.x * 0.14 - uTime * 0.32) - 0.5) * 2.0);
        float flicker = 0.9 + 0.1 * sin(uTime * 19.0);

        vec3 base = mix(uColorCore, uColorRim, fresnel);
        vec3 finalColor = mix(base, uColorAccent, sweep * 0.32);
        float alpha = (0.16 + fresnel * 0.72) * (0.72 + scan * 0.28) * flicker;
        gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

export function HoloFlight3D({ active = true }: HoloFlight3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    if (!active) return;
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setFallbackMode(true);
      return;
    }

    // Detect software WebGL strictly for rendering cost pacing
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2');
    if (!probeGl) {
      setFallbackMode(true);
      return;
    }
    const debugExt = probeGl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = String(probeGl.getParameter(debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : probeGl.RENDERER));
    probeGl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr);

    let width = Math.max(320, container.clientWidth);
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
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 9.6);

    const timeUniform = { value: 0 };
    const holoMat = createHologramMaterial(timeUniform);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xa5e8f5,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beaconOrangeMat = new THREE.MeshBasicMaterial({
      color: 0xff9f43,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });

    // Build large sculpted passenger airliner converted into a dual-layer 3D hologram
    const airlinerScale = width < 640 ? 0.92 : 1.48;
    const airlinerRig = buildPassengerAirliner(airlinerScale, 1);
    const holoPlane = airlinerRig.group;
    const extraDisposables: { dispose: () => void }[] = [];

    const meshesToWire: THREE.Mesh[] = [];
    holoPlane.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.material = holoMat;
        meshesToWire.push(m);
      }
    });
    // Add crisp holographic wireframe lattice overlay & orange engine core rings
    meshesToWire.forEach((m) => {
      const wMesh = new THREE.Mesh(m.geometry, wireMat);
      wMesh.position.copy(m.position);
      wMesh.rotation.copy(m.rotation);
      wMesh.scale.copy(m.scale).multiplyScalar(1.008);
      if (m.parent) m.parent.add(wMesh);
    });
    // Highlight nav lights / beacons in sunset orange glow
    airlinerRig.navLights.forEach((nl) => {
      nl.material = beaconOrangeMat;
    });
    scene.add(holoPlane);

    // Takeoff-to-cruise 3D spline: starts low-left on runway guide, pitches up into takeoff, surges close toward viewer (zoom-in), then climbs far away (zoom-out)
    const flightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-9.2, -3.1, -1.8),
      new THREE.Vector3(-5.2, -2.1, 0.8),
      new THREE.Vector3(-0.8, 0.45, 4.3),
      new THREE.Vector3(3.8, 1.85, 1.6),
      new THREE.Vector3(9.6, 3.6, -5.8),
    ]);

    // Glowing holographic runway takeoff guide rails at the lower-left origin
    const railMat = new THREE.LineBasicMaterial({
      color: 0xa5e8f5,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    });
    const railLeftGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-10.8, -3.55, -2.7),
      new THREE.Vector3(-4.2, -2.65, 0.9),
    ]);
    const railRightGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-10.2, -3.55, -1.3),
      new THREE.Vector3(-3.6, -2.65, 2.3),
    ]);
    scene.add(new THREE.Line(railLeftGeo, railMat), new THREE.Line(railRightGeo, railMat));
    extraDisposables.push(railMat, railLeftGeo, railRightGeo);

    // Centerline dashed takeoff runway markers
    const tickGeo = new THREE.PlaneGeometry(0.42, 0.06);
    tickGeo.rotateX(-Math.PI / 2);
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0xff9f43,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(-10.1 + f * 6.0, -3.45 + f * 0.82, -2.0 + f * 3.4);
      tick.rotation.y = -0.5;
      scene.add(tick);
    }
    extraDisposables.push(tickGeo, tickMat);

    // Glowing holographic trajectory tube along the takeoff arc
    const arcGeo = new THREE.TubeGeometry(flightCurve, 80, 0.036, 6, false);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0x39a9db,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    scene.add(arcMesh);
    extraDisposables.push(arcGeo, arcMat);

    // Subtle floating holographic waypoint rings along the climb corridor
    const ringGeo = new THREE.TorusGeometry(0.82, 0.024, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa5e8f5,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const waypointRings: THREE.Mesh[] = [];
    [0.24, 0.52, 0.8].forEach((tPos) => {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      flightCurve.getPointAt(tPos, _pos);
      flightCurve.getPointAt(Math.min(1, tPos + 0.02), _next);
      ring.position.copy(_pos);
      ring.lookAt(_next);
      scene.add(ring);
      waypointRings.push(ring);
    });
    extraDisposables.push(ringGeo, ringMat);

    // Glowing holographic contrail particle stream trailing twin engines (fixed-size buffers avoid resize errors)
    const MAX_TRAIL = 46;
    const trailLeftArr = new Float32Array(MAX_TRAIL * 3);
    const trailRightArr = new Float32Array(MAX_TRAIL * 3);
    const trailLeftAttr = new THREE.BufferAttribute(trailLeftArr, 3);
    const trailRightAttr = new THREE.BufferAttribute(trailRightArr, 3);
    trailLeftAttr.setUsage(THREE.DynamicDrawUsage);
    trailRightAttr.setUsage(THREE.DynamicDrawUsage);
    const trailGeoL = new THREE.BufferGeometry();
    const trailGeoR = new THREE.BufferGeometry();
    trailGeoL.setAttribute('position', trailLeftAttr);
    trailGeoR.setAttribute('position', trailRightAttr);
    trailGeoL.setDrawRange(0, 0);
    trailGeoR.setDrawRange(0, 0);
    let trailCount = 0;
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xff9f43,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });
    const trailL = new THREE.Line(trailGeoL, trailMat);
    const trailR = new THREE.Line(trailGeoR, trailMat);
    trailL.frustumCulled = false;
    trailR.frustumCulled = false;
    scene.add(trailL, trailR);
    extraDisposables.push(trailGeoL, trailGeoR, trailMat);

    // Ambient holographic telemetry specks via InstancedMesh
    const speckCount = 64;
    const speckGeo = new THREE.OctahedronGeometry(0.032, 0);
    const speckMat = new THREE.MeshBasicMaterial({
      color: 0xa5e8f5,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    });
    const specks = new THREE.InstancedMesh(speckGeo, speckMat, speckCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < speckCount; i++) {
      const u = (i * 0.6180339) % 1;
      const v = i / speckCount - 0.5;
      flightCurve.getPointAt(u, _pos);
      dummy.position.set(
        _pos.x + Math.sin(i * 3.1) * 2.1,
        _pos.y + v * 3.2,
        _pos.z + Math.cos(i * 2.7) * 1.4
      );
      dummy.scale.setScalar(0.6 + (i % 3) * 0.35);
      dummy.updateMatrix();
      specks.setMatrixAt(i, dummy.matrix);
    }
    specks.computeBoundingSphere();
    scene.add(specks);
    extraDisposables.push(speckGeo, speckMat);

    const onResize = () => {
      if (!container) return;
      width = Math.max(320, container.clientWidth);
      height = Math.max(280, container.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      holoPlane.scale.setScalar(width < 640 ? 0.92 : 1.48);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let paused = document.hidden;
    let lastTime = performance.now();
    let flightT = 0.04;

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        lastTime = performance.now();
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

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

      timeUniform.value += dt;

      // Advance along takeoff -> zoom-in close pass -> climb-out zoom-out loop
      flightT += dt * 0.125;
      if (flightT >= 1) {
        flightT = 0;
        trailCount = 0;
        trailGeoL.setDrawRange(0, 0);
        trailGeoR.setDrawRange(0, 0);
      }

      // Ease speed for realistic takeoff acceleration
      const easedT = Math.min(0.992, Math.pow(flightT, 0.88));
      flightCurve.getPointAt(easedT, _pos);
      flightCurve.getPointAt(Math.min(1, easedT + 0.015), _next);
      holoPlane.position.copy(_pos);

      _look.lookAt(_next, _pos, _up);
      holoPlane.quaternion.setFromRotationMatrix(_look);

      // Pitch nose up during takeoff rotation + gentle banking roll on climb-out
      const takeoffPitch = easedT < 0.45 ? Math.sin((easedT / 0.45) * Math.PI) * 0.22 : 0.08;
      holoPlane.rotateX(-takeoffPitch);
      holoPlane.rotateZ(Math.sin(easedT * Math.PI * 1.9 - 0.35) * 0.32);

      // Synchronized dynamic zoom-in / zoom-out camera + FOV choreography
      const zoomWave = Math.sin(easedT * Math.PI); // 0 -> 1 (closest zoom-in) -> 0 (zoom-out)
      const baseScale = width < 640 ? 0.92 : 1.48;
      holoPlane.scale.setScalar(baseScale * (0.86 + zoomWave * 0.34));
      camera.position.z = THREE.MathUtils.lerp(10.8, 7.6, zoomWave);
      camera.position.x = THREE.MathUtils.lerp(-0.45, 0.45, easedT);
      camera.fov = THREE.MathUtils.lerp(46, 36, zoomWave);
      camera.updateProjectionMatrix();

      // Update orange holographic engine contrails in-place without reallocating GPU buffers
      _engL.set(-0.96, -0.28, -0.2).multiplyScalar(holoPlane.scale.x).applyQuaternion(holoPlane.quaternion).add(_pos);
      _engR.set(0.96, -0.28, -0.2).multiplyScalar(holoPlane.scale.x).applyQuaternion(holoPlane.quaternion).add(_pos);
      if (trailCount < MAX_TRAIL) {
        trailLeftArr[trailCount * 3] = _engL.x;
        trailLeftArr[trailCount * 3 + 1] = _engL.y;
        trailLeftArr[trailCount * 3 + 2] = _engL.z;
        trailRightArr[trailCount * 3] = _engR.x;
        trailRightArr[trailCount * 3 + 1] = _engR.y;
        trailRightArr[trailCount * 3 + 2] = _engR.z;
        trailCount++;
      } else {
        trailLeftArr.copyWithin(0, 3);
        trailRightArr.copyWithin(0, 3);
        const lastIdx = (MAX_TRAIL - 1) * 3;
        trailLeftArr[lastIdx] = _engL.x;
        trailLeftArr[lastIdx + 1] = _engL.y;
        trailLeftArr[lastIdx + 2] = _engL.z;
        trailRightArr[lastIdx] = _engR.x;
        trailRightArr[lastIdx + 1] = _engR.y;
        trailRightArr[lastIdx + 2] = _engR.z;
      }
      trailLeftAttr.needsUpdate = true;
      trailRightAttr.needsUpdate = true;
      const drawCount = trailCount >= 2 ? trailCount : 0;
      trailGeoL.setDrawRange(0, drawCount);
      trailGeoR.setDrawRange(0, drawCount);

      // Gently spin waypoint hologram rings and pulse takeoff centerline
      for (let i = 0; i < waypointRings.length; i++) {
        waypointRings[i].rotation.z += dt * (0.5 + i * 0.16);
      }
      tickMat.opacity = 0.35 + 0.35 * Math.sin(timeUniform.value * 4.5);

      const edgeFade = Math.sin(easedT * Math.PI);
      arcMat.opacity = 0.24 + edgeFade * 0.2;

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
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      airlinerRig.dispose();
      holoMat.dispose();
      wireMat.dispose();
      beaconOrangeMat.dispose();
      extraDisposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [active]);

  if (!active) return null;

  if (fallbackMode) {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-[5]">
        <svg viewBox="0 0 1200 420" preserveAspectRatio="none" className="w-full h-full opacity-55">
          <path
            d="M -20 300 Q 380 40 760 190 T 1240 90"
            fill="none"
            stroke="#A5E8F5"
            strokeWidth="2"
            strokeDasharray="8 10"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[6] overflow-hidden"
    />
  );
}
