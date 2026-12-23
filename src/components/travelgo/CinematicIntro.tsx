import { useEffect, useRef, useState } from 'react';
import { Plane, SkipForward } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildPassengerAirliner } from '../../lib/airplane3d.ts';

interface CinematicIntroProps {
  onComplete: () => void;
}

const INTRO_SKY_BG = '/src/assets/images/intro_sky_clouds_1797934204897.jpg';
const INTRO_DURATION_MS = 5400;

export function CinematicIntro({ onComplete }: CinematicIntroProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [phase, setPhase] = useState<'fly' | 'brand' | 'exit'>('fly');
  const [fallbackMode, setFallbackMode] = useState(false);

  const finishIntro = () => {
    setPhase('exit');
    window.setTimeout(() => onCompleteRef.current(), 520);
  };

  // Phase choreography + Escape/Enter skip shortcut
  useEffect(() => {
    const tBrand = window.setTimeout(() => setPhase('brand'), 1950);
    const tExit = window.setTimeout(() => setPhase('exit'), INTRO_DURATION_MS - 520);
    const tDone = window.setTimeout(() => onCompleteRef.current(), INTRO_DURATION_MS);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        window.clearTimeout(tBrand);
        window.clearTimeout(tExit);
        window.clearTimeout(tDone);
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(tBrand);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Three.js cinematic 3D passenger airplane flight scene
  useEffect(() => {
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
    let height = Math.max(320, container.clientHeight);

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
    renderer.toneMappingExposure = 1.16;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    const onContextRestored = () => setFallbackMode(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x1f6294, 0.032);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(0, 0.55, 8.8);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // Warm sunlight key + sky hemisphere fill + cool ocean rim light
    const sunKey = new THREE.DirectionalLight(0xfff1d6, 2.9);
    sunKey.position.set(9, 7, 6);
    scene.add(sunKey);

    const skyFill = new THREE.HemisphereLight(0xa5e8f5, 0x123b5d, 1.35);
    scene.add(skyFill);

    const rimLight = new THREE.DirectionalLight(0xff9f43, 1.25);
    rimLight.position.set(-7, 2, -5);
    scene.add(rimLight);

    // Large realistic 3D passenger airplane
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const airliner = buildPassengerAirliner(width < 640 ? 1.05 : 1.56, maxAniso);
    scene.add(airliner.group);

    // Layered volumetric-style drifting 3D cloud puffs
    const cloudGroup = new THREE.Group();
    const cloudGeo = new THREE.SphereGeometry(1, 14, 12);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf7fafc,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const clouds: { mesh: THREE.Mesh; speed: number; baseZ: number }[] = [];
    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(cloudGeo, cloudMat);
      const scaleX = 1.4 + (i % 5) * 0.65;
      const scaleY = 0.42 + (i % 3) * 0.22;
      const scaleZ = 0.9 + (i % 4) * 0.35;
      mesh.scale.set(scaleX, scaleY, scaleZ);
      const x = ((i * 5.7) % 24) - 12;
      const y = ((i % 4) - 2.1) * 1.45 - 0.6;
      const z = -2 - (i % 7) * 2.6;
      mesh.position.set(x, y, z);
      cloudGroup.add(mesh);
      clouds.push({ mesh, speed: 1.8 + (i % 5) * 0.45, baseZ: z });
    }
    scene.add(cloudGroup);

    // Smooth twin engine contrail ribbons behind the airliner (fixed-size buffers avoid resize errors)
    const MAX_TRAIL = 48;
    const trailLeftArr = new Float32Array(MAX_TRAIL * 3);
    const trailRightArr = new Float32Array(MAX_TRAIL * 3);
    const trailLeftAttr = new THREE.BufferAttribute(trailLeftArr, 3);
    const trailRightAttr = new THREE.BufferAttribute(trailRightArr, 3);
    trailLeftAttr.setUsage(THREE.DynamicDrawUsage);
    trailRightAttr.setUsage(THREE.DynamicDrawUsage);
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xf7fafc,
      transparent: true,
      opacity: 0.45,
    });
    const trailLeftGeo = new THREE.BufferGeometry();
    const trailRightGeo = new THREE.BufferGeometry();
    trailLeftGeo.setAttribute('position', trailLeftAttr);
    trailRightGeo.setAttribute('position', trailRightAttr);
    trailLeftGeo.setDrawRange(0, 0);
    trailRightGeo.setDrawRange(0, 0);
    let trailCount = 0;
    const trailLeft = new THREE.Line(trailLeftGeo, trailMat);
    const trailRight = new THREE.Line(trailRightGeo, trailMat);
    trailLeft.frustumCulled = false;
    trailRight.frustumCulled = false;
    scene.add(trailLeft, trailRight);

    // Cinematic spline sweeping from distant sky toward viewer, banking across center-frame, and climbing away
    const flightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-9.2, -1.35, -12.5),
      new THREE.Vector3(-3.8, -0.35, -4.2),
      new THREE.Vector3(-0.3, 0.25, 2.2),
      new THREE.Vector3(3.1, 0.95, 0.2),
      new THREE.Vector3(8.5, 2.1, -6.5),
    ]);

    const _pos = new THREE.Vector3();
    const _next = new THREE.Vector3();
    const _wingL = new THREE.Vector3();
    const _wingR = new THREE.Vector3();
    const _look = new THREE.Matrix4();
    const _up = new THREE.Vector3(0, 1, 0);

    let frameId = 0;
    let disposed = false;
    let paused = document.hidden;
    const startMs = performance.now();
    let pausedAt = 0;
    let pausedOffset = 0;

    const onVisibility = () => {
      if (document.hidden) {
        paused = true;
        pausedAt = performance.now();
      } else {
        if (pausedAt > 0) pausedOffset += performance.now() - pausedAt;
        paused = false;
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onResize = () => {
      if (!container) return;
      width = Math.max(320, container.clientWidth);
      height = Math.max(320, container.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      airliner.group.scale.setScalar(width < 640 ? 1.05 : 1.56);
    };
    window.addEventListener('resize', onResize);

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
      const elapsed = Math.max(0, performance.now() - startMs - pausedOffset);
      const rawT = Math.min(1, elapsed / INTRO_DURATION_MS);
      // Smooth cinematic ease-in-out curve
      const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      flightCurve.getPointAt(Math.min(0.995, t), _pos);
      flightCurve.getPointAt(Math.min(1, t + 0.012), _next);
      airliner.group.position.copy(_pos);

      // Orient aircraft nose along flight tangent with realistic banking roll
      _look.lookAt(_next, _pos, _up);
      airliner.group.quaternion.setFromRotationMatrix(_look);
      const bank = Math.sin(t * Math.PI * 1.45 - 0.35) * 0.42;
      airliner.group.rotateZ(bank);
      airliner.group.rotateX(-0.08 + t * 0.14);

      // Spin turbofan disks + pulse navigation strobes gently
      for (let i = 0; i < airliner.fanRings.length; i++) {
        airliner.fanRings[i].rotation.z += 0.25;
      }

      // Append engine contrail coordinates in-place without reallocating GPU buffers
      _wingL.set(-0.96, -0.28, -0.2).multiplyScalar(airliner.group.scale.x).applyQuaternion(airliner.group.quaternion).add(_pos);
      _wingR.set(0.96, -0.28, -0.2).multiplyScalar(airliner.group.scale.x).applyQuaternion(airliner.group.quaternion).add(_pos);
      if (trailCount < MAX_TRAIL) {
        trailLeftArr[trailCount * 3] = _wingL.x;
        trailLeftArr[trailCount * 3 + 1] = _wingL.y;
        trailLeftArr[trailCount * 3 + 2] = _wingL.z;
        trailRightArr[trailCount * 3] = _wingR.x;
        trailRightArr[trailCount * 3 + 1] = _wingR.y;
        trailRightArr[trailCount * 3 + 2] = _wingR.z;
        trailCount++;
      } else {
        trailLeftArr.copyWithin(0, 3);
        trailRightArr.copyWithin(0, 3);
        const lastIdx = (MAX_TRAIL - 1) * 3;
        trailLeftArr[lastIdx] = _wingL.x;
        trailLeftArr[lastIdx + 1] = _wingL.y;
        trailLeftArr[lastIdx + 2] = _wingL.z;
        trailRightArr[lastIdx] = _wingR.x;
        trailRightArr[lastIdx + 1] = _wingR.y;
        trailRightArr[lastIdx + 2] = _wingR.z;
      }
      trailLeftAttr.needsUpdate = true;
      trailRightAttr.needsUpdate = true;
      const drawCount = trailCount >= 2 ? trailCount : 0;
      trailLeftGeo.setDrawRange(0, drawCount);
      trailRightGeo.setDrawRange(0, drawCount);

      // Drift clouds backward behind the aircraft for sense of speed
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.mesh.position.x -= c.speed * 0.016;
        c.mesh.position.z = c.baseZ + t * 2.2;
        if (c.mesh.position.x < -14) c.mesh.position.x = 14;
      }

      // Subtle camera track
      camera.position.x = THREE.MathUtils.lerp(-0.4, 0.5, t);
      camera.position.y = THREE.MathUtils.lerp(0.35, 0.72, t);
      camera.lookAt(_pos.x * 0.22, _pos.y * 0.25 + 0.1, 0);

      renderer.render(scene, camera);

      if (rawT < 1) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      airliner.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      trailLeftGeo.dispose();
      trailRightGeo.dispose();
      trailMat.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      role="region"
      aria-label="TravelGo cinematic airplane introduction"
      className={`fixed inset-0 z-50 overflow-hidden bg-[#123B5D] transition-opacity duration-500 ${
        phase === 'exit' ? 'opacity-0 pointer-events-none scale-[1.03]' : 'opacity-100'
      }`}
      style={{ transitionProperty: 'opacity, transform' }}
    >
      {/* Sunlit blue sky & cumulus clouds aerial backdrop */}
      <img
        src={INTRO_SKY_BG}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="tg-intro-sky absolute inset-0 w-full h-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#123B5D]/55 via-[#39A9DB]/20 to-[#172B3A]/72"
      />

      {/* Sunlight rays overlay */}
      <div aria-hidden="true" className="tg-intro-sunrays pointer-events-none absolute inset-0" />

      {/* Three.js 3D passenger airplane canvas (isolated ref container) */}
      {!fallbackMode && (
        <div ref={mountRef} className="absolute inset-0 z-10 pointer-events-none" />
      )}

      {/* CSS 3D fallback visual when WebGL unavailable or reduced motion preferred */}
      {fallbackMode && (
        <div aria-hidden="true" className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="tg-fallback-plane flex items-center justify-center w-36 h-36 rounded-full bg-[#123B5D]/60 border border-[#A5E8F5]/45 shadow-2xl">
            <Plane className="w-20 h-20 text-[#F7FAFC] -rotate-12" />
          </div>
        </div>
      )}

      {/* Cinematic brand reveal */}
      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
        <div
          className={`transition-all duration-700 ease-out ${
            phase === 'brand' || phase === 'exit'
              ? 'opacity-100 translate-y-0 scale-100'
              : 'opacity-0 translate-y-8 scale-95'
          }`}
        >
          <div className="mx-auto mb-5 w-16 h-16 rounded-2xl bg-gradient-to-br from-[#39A9DB] to-[#123B5D] border border-[#A5E8F5]/55 flex items-center justify-center shadow-[0_20px_45px_-12px_rgba(18,59,93,0.9)]">
            <Plane className="w-8 h-8 text-[#F7FAFC] -rotate-12" />
          </div>
          <h1
            className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#F7FAFC] drop-shadow-[0_10px_28px_rgba(18,59,93,0.85)]"
            style={{ textWrap: 'balance' }}
          >
            Welcome to TravelGo
          </h1>
          <p className="mt-3 text-base sm:text-xl font-medium tracking-wide text-[#A5E8F5] drop-shadow-[0_4px_14px_rgba(18,59,93,0.85)]">
            Your journey begins here
          </p>
          <div className="mt-6 h-1 w-28 mx-auto rounded-full bg-gradient-to-r from-transparent via-[#FF9F43] to-transparent" />
        </div>
      </div>

      {/* Progress bar & accessible Skip Intro button */}
      <div className="absolute inset-x-0 bottom-0 z-30 flex items-center justify-between px-6 sm:px-10 py-6">
        <div className="w-40 sm:w-56 h-1 rounded-full bg-[#F7FAFC]/20 overflow-hidden" aria-hidden="true">
          <div className="tg-intro-progress h-full rounded-full bg-gradient-to-r from-[#A5E8F5] to-[#FF9F43]" />
        </div>
        <button
          type="button"
          onClick={finishIntro}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172B3A]/85 hover:bg-[#123B5D] border border-[#A5E8F5]/35 text-[#F7FAFC] text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Skip Intro</span>
          <SkipForward className="w-3.5 h-3.5 text-[#FF9F43]" />
        </button>
      </div>
    </div>
  );
}
