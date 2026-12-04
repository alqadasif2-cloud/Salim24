import React, { useEffect, useRef, useState } from "./samiReactShim.ts";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createBullMaterials } from "./bull3d/bullMaterials.ts";
import { buildGoldenBull3D, BullLegRig, BullRig3D } from "./bull3d/bullGeometry.ts";
import { createBullEffects } from "./bull3d/bullEffects.ts";

export type BullAssetStatus = "pending" | "ready" | "error";

interface GoldenBullMotionProps {
  bullSrc: string;
  status: BullAssetStatus;
  active: boolean;
  heroRef: React.RefObject<HTMLElement | null>;
  settingsRef: React.RefObject<HTMLButtonElement | null>;
  profileRef: React.RefObject<HTMLDivElement | null>;
  onError?: () => void;
  fallbackSvg?: React.ReactNode;
}

interface DeviceProbe {
  hasWebgl2: boolean;
  isSoftwareGl: boolean;
  isCompatGpu: boolean;
  isAndroid: boolean;
  prefersReduced: boolean;
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function detectDeviceCapabilities(): DeviceProbe {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      hasWebgl2: false,
      isSoftwareGl: false,
      isCompatGpu: false,
      isAndroid: false,
      prefersReduced: false,
    };
  }

  const ua = (navigator.userAgent || "").toLowerCase();
  const isAndroid = ua.includes("android");
  const docEl = document.documentElement;
  const profile = (window as any).__samiDeviceProfile || {};
  const isCompatGpu =
    Boolean(profile.isLegacyAndroid) ||
    Boolean(profile.needsGpuSafeBlurReduction) ||
    Boolean(profile.isLowRam) ||
    Boolean(profile.isLegacyMaliOrLowGpu) ||
    docEl.classList.contains("sami-legacy-android") ||
    docEl.classList.contains("sami-gpu-safe");

  let prefersReduced = false;
  try {
    prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    prefersReduced = false;
  }

  let hasWebgl2 = false;
  let isSoftwareGl = false;

  try {
    const probeCanvas = document.createElement("canvas");
    const gl = probeCanvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      failIfMajorPerformanceCaveat: false,
    }) as WebGL2RenderingContext | null;

    if (gl) {
      hasWebgl2 = true;
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        const rendererStr = String(
          gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "",
        ).toLowerCase();
        isSoftwareGl =
          /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic/.test(
            rendererStr,
          );
      }
      const loseExt = gl.getExtension("WEBGL_lose_context");
      loseExt?.loseContext();
    }
    probeCanvas.width = 1;
    probeCanvas.height = 1;
  } catch {
    hasWebgl2 = false;
  }

  return { hasWebgl2, isSoftwareGl, isCompatGpu, isAndroid, prefersReduced };
}

/**
 * Software-rasterizer safe frame pacing for SwiftShader / llvmpipe, standard rAF on real GPUs.
 */
function createFrameScheduler(
  isSoftwareGl: boolean,
  renderer: THREE.WebGLRenderer | null,
) {
  let rafId = 0;
  let timerId = 0;
  let stopped = false;

  const schedule = (fn: (now: number) => void) => {
    if (stopped) return;
    if (isSoftwareGl && renderer) {
      const gl = renderer.getContext();
      const sync = (gl as WebGL2RenderingContext).fenceSync(
        (gl as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
        0,
      );
      if (sync) {
        const pollFence = () => {
          if (stopped) return;
          const status = (gl as WebGL2RenderingContext).clientWaitSync(sync, 0, 0);
          if (status === (gl as WebGL2RenderingContext).TIMEOUT_EXPIRED) {
            timerId = window.setTimeout(pollFence, 4);
          } else {
            (gl as WebGL2RenderingContext).deleteSync(sync);
            timerId = window.setTimeout(() => fn(performance.now()), 0);
          }
        };
        timerId = window.setTimeout(pollFence, 4);
        return;
      }
    }
    const raf =
      window.requestAnimationFrame || (window as any).webkitRequestAnimationFrame;
    if (typeof raf === "function") {
      rafId = raf(fn);
    } else {
      timerId = window.setTimeout(() => fn(performance.now()), 16);
    }
  };

  const cancel = () => {
    stopped = true;
    if (rafId) {
      const caf =
        window.cancelAnimationFrame || (window as any).webkitCancelAnimationFrame;
      caf?.(rafId);
      rafId = 0;
    }
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
  };

  return { schedule, cancel };
}

/**
 * Maps a viewport pixel coordinate (px, py) and world depth Z to exact 3D world space.
 */
function screenToWorldAtZ(
  px: number,
  py: number,
  vpW: number,
  vpH: number,
  zTarget: number,
  camera: THREE.PerspectiveCamera,
): THREE.Vector3 {
  const ndcX = (px / Math.max(1, vpW)) * 2 - 1;
  const ndcY = -(py / Math.max(1, vpH)) * 2 + 1;
  const pt = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
  const dir = pt.sub(camera.position).normalize();
  const dz = Math.abs(dir.z) > 1e-4 ? dir.z : -1;
  const t = (zTarget - camera.position.z) / dz;
  return camera.position.clone().addScaledVector(dir, t);
}

/**
 * Computes exact ground-plane intersection at depth Z keeping horizontal floor Y = groundY.
 */
function screenXAtGroundZ(
  px: number,
  groundY: number,
  vpW: number,
  vpH: number,
  zTarget: number,
  camera: THREE.PerspectiveCamera,
): THREE.Vector3 {
  const probe = screenToWorldAtZ(px, vpH * 0.5, vpW, vpH, zTarget, camera);
  return new THREE.Vector3(probe.x, groundY, zTarget);
}

/**
 * Applies realistic 4-beat rotary gallop joint angles to the 3D articulated bull rig.
 */
function applyBullKinematics(
  rig: BullRig3D,
  stridePhase: number,
  speedNorm: number,
  leanRoll: number,
  turnHeadLook: number,
  breathePhase: number,
  isCoilPhase: boolean,
  coilAmount: number,
) {
  const env = clamp01(speedNorm);
  const s = env;

  // Standing calm breathing + proud stance when settled
  const idleBreath = Math.sin(breathePhase) * 0.014 * (1 - s * 0.7);
  const idleHeadSway = Math.sin(breathePhase * 0.65) * 0.032 * (1 - s);

  // Torso pitch & bounce during gallop vs coil crouch before burst
  const gallopBounce =
    (Math.pow(Math.abs(Math.sin(stridePhase)), 0.72) * 0.145 - 0.025) * s;
  const coilDip = isCoilPhase ? -0.055 * coilAmount : 0;
  rig.bodyPivot.position.y = 0.78 + gallopBounce + coilDip + idleBreath;

  const gallopPitch = Math.cos(stridePhase) * 0.115 * s;
  const coilPitch = isCoilPhase ? -0.08 * coilAmount : 0;
  rig.bodyPivot.rotation.z = gallopPitch + coilPitch;

  // Muscular spine flex on rear haunches (gather vs full-stretch propulsion)
  rig.rearSpinePivot.rotation.z = Math.cos(stridePhase + 0.45) * 0.13 * s;
  rig.rearSpinePivot.rotation.y = turnHeadLook * 0.18;

  // Subtle muscular chest breath expansion
  const muscleScale = 1 + Math.sin(stridePhase * 2) * 0.022 * s + idleBreath * 0.4;
  rig.bodyPivot.scale.set(1 + 0.028 * s, muscleScale, 1 + 0.015 * s);

  // 4-Beat Rotary Gallop Leg Kinematics (upper, lower knee/hock, hoof fetlock)
  const applyForeLeg = (leg: BullLegRig, phaseOffset: number, stanceBend: number) => {
    const p = stridePhase + phaseOffset;
    const sinP = Math.sin(p);
    const cosP = Math.cos(p);
    const swing = sinP * 0.68 * s;
    const kneeFlex = Math.max(0, cosP + 0.18) * 0.92 * s;
    const hoofSnap = (Math.max(0, cosP) * 0.55 - Math.max(0, -sinP) * 0.25) * s;

    leg.upperPivot.rotation.z = swing + stanceBend * (1 - s);
    leg.lowerPivot.rotation.z = -kneeFlex - stanceBend * 0.6 * (1 - s);
    leg.hoofPivot.rotation.z = hoofSnap;
  };

  const applyHindLeg = (leg: BullLegRig, phaseOffset: number, stanceBend: number) => {
    const p = stridePhase + phaseOffset;
    const sinP = Math.sin(p);
    const cosP = Math.cos(p);
    const swing = sinP * 0.66 * s - (isCoilPhase ? 0.14 * coilAmount : 0);
    const hockFlex = Math.max(0, cosP + 0.1) * 0.78 * s;
    const hoofSnap = (-Math.max(0, cosP) * 0.42 + Math.max(0, sinP) * 0.22) * s;

    leg.upperPivot.rotation.z = swing + stanceBend * (1 - s);
    leg.lowerPivot.rotation.z = hockFlex - stanceBend * 0.5 * (1 - s);
    leg.hoofPivot.rotation.z = hoofSnap;
  };

  applyForeLeg(rig.legs.frontLeft, 0.0, 0.06);
  applyForeLeg(rig.legs.frontRight, 0.88, -0.05);
  applyHindLeg(rig.legs.backLeft, Math.PI + 0.32, -0.05);
  applyHindLeg(rig.legs.backRight, Math.PI + 1.24, 0.06);

  // Neck & charging head: dips low when accelerating, looks naturally into turns
  const headCounterPitch = -Math.cos(stridePhase - 0.35) * 0.08 * s;
  rig.neckPivot.rotation.z = -0.14 * s + headCounterPitch * 0.55 - 0.04 * (1 - s);
  rig.neckPivot.rotation.y = turnHeadLook * 0.62 + idleHeadSway * 0.5;
  rig.neckPivot.rotation.x = -leanRoll * 0.35;

  rig.headPivot.rotation.z = -0.12 * s + headCounterPitch * 0.5 + (isCoilPhase ? -0.16 * coilAmount : 0);
  rig.headPivot.rotation.y = turnHeadLook * 0.48 + idleHeadSway * 0.6;

  // Ears pin slightly back at top sprint speed, alert at rest
  rig.earL.rotation.y = -0.45 - 0.25 * s;
  rig.earR.rotation.y = 0.45 + 0.25 * s;

  // Fluid 2-segment whip tail
  const tailWave = Math.sin(stridePhase * 1.15 - 1.1);
  rig.tailBasePivot.rotation.z = (0.28 + tailWave * 0.32) * s + Math.sin(breathePhase * 0.9) * 0.04;
  rig.tailBasePivot.rotation.y = Math.cos(stridePhase * 0.9) * 0.24 * s - turnHeadLook * 0.3;
  rig.tailMidPivot.rotation.z = (0.35 + Math.sin(stridePhase * 1.15 - 2.0) * 0.45) * s;
}

export function GoldenBullMotion({
  bullSrc,
  status,
  active,
  heroRef,
  settingsRef,
  profileRef,
  onError,
  fallbackSvg,
}: GoldenBullMotionProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const activeRef = useRef(active);
  const [fallbackMode, setFallbackMode] = useState(false);

  // Fallback refs (used ONLY if WebGL2 context is unavailable on a very old device)
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const heroEl = heroRef.current;
    const viewportEl = viewportRef.current;
    const settingsEl = settingsRef.current;
    const profileEl = profileRef.current;
    if (!heroEl || !viewportEl || !settingsEl) return;

    const probe = detectDeviceCapabilities();

    // If WebGL2 is unavailable on hardware/webview, run crisp perspective 2D curved fallback
    if (!probe.hasWebgl2) {
      setFallbackMode(true);
      return;
    }

    let cancelled = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let roomEnv: RoomEnvironment | null = null;
    let materials: ReturnType<typeof createBullMaterials> | null = null;
    let bullRig: BullRig3D | null = null;
    let effects: ReturnType<typeof createBullEffects> | null = null;
    let scheduler: ReturnType<typeof createFrameScheduler> | null = null;
    let canvasEl: HTMLCanvasElement | null = null;

    try {
      const pixelRatio = probe.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, probe.isCompatGpu ? 1.5 : 2);

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !probe.isSoftwareGl,
        powerPreference: "high-performance",
        stencil: false,
      });
      renderer.setPixelRatio(pixelRatio);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.24;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);

      canvasEl = renderer.domElement;
      canvasEl.className = "hp-bull3d-canvas";
      canvasEl.setAttribute("aria-hidden", "true");
      viewportEl.innerHTML = "";
      viewportEl.appendChild(canvasEl);

      const scene = new THREE.Scene();

      // Mandatory RoomEnvironment IBL reflections for metallic 24k gold bull
      pmrem = new THREE.PMREMGenerator(renderer);
      roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      roomEnv = null;
      pmrem.dispose();
      pmrem = null;

      // Sculptural Three-Point + Dynamic Orbiting Gold Lighting
      const keyLight = new THREE.DirectionalLight(0xffe4a0, 3.1);
      keyLight.position.set(4.2, 7.6, 5.2);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xffcb52, 2.2);
      rimLight.position.set(-5.0, 4.2, -5.6);
      scene.add(rimLight);

      const fillLight = new THREE.HemisphereLight(0x90b8f8, 0x3b1f06, 0.85);
      scene.add(fillLight);

      // Moving specular point light shifts reflections across horns & flanks as bull runs 360°
      const dynamicLight = new THREE.PointLight(0xfff0b8, 3.4, 18, 1.4);
      dynamicLight.position.set(-2.5, 2.6, 2.2);
      scene.add(dynamicLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy?.() || 4;
      materials = createBullMaterials(maxAniso);
      bullRig = buildGoldenBull3D(materials);
      bullRig.root.rotation.order = "YXZ";
      scene.add(bullRig.root);

      effects = createBullEffects();
      scene.add(effects.group);

      const camera = new THREE.PerspectiveCamera(32, 2, 0.2, 60);
      const baseCamPos = new THREE.Vector3(0, 1.95, 11.2);
      const baseCamLook = new THREE.Vector3(0, 0.35, 0);
      camera.position.copy(baseCamPos);
      camera.lookAt(baseCamLook);
      camera.updateMatrixWorld();

      // Pre-warm shaders before first gallop frame on hardware GPUs
      if (!probe.isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Dynamic responsive path & resting geometry behind Settings button
      interface StageMetrics {
        vpW: number;
        vpH: number;
        restPos: THREE.Vector3;
        restScale: number;
        restYaw: number;
        curve: THREE.CatmullRomCurve3;
      }

      let metrics: StageMetrics | null = null;
      const REST_YAW = -0.14; // Proud right-facing 3/4 stance peeking from behind settings circle

      const rebuildStageMetrics = (): StageMetrics | null => {
        if (!viewportEl || !settingsEl || !renderer) return null;
        const vpRect = viewportEl.getBoundingClientRect();
        const sRect = settingsEl.getBoundingClientRect();
        if (vpRect.width < 40 || vpRect.height < 40 || sRect.width < 16) {
          return null;
        }

        const vpW = vpRect.width;
        const vpH = vpRect.height;
        renderer.setSize(vpW, vpH, false);
        camera.aspect = vpW / vpH;
        camera.position.copy(baseCamPos);
        camera.lookAt(baseCamLook);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();

        const pxPerWorldUnit =
          vpH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * baseCamPos.z);

        // Size the 3D bull relative to Settings button so circle occludes ~45-50% of torso cleanly
        const desiredTorsoHeightPx = sRect.height * 1.18;
        const restScale = THREE.MathUtils.clamp(
          desiredTorsoHeightPx / pxPerWorldUnit,
          1.22,
          2.05,
        );

        const btnCX = sRect.left + sRect.width * 0.5 - vpRect.left;
        const btnCY = sRect.top + sRect.height * 0.5 - vpRect.top;

        // Place torso center slightly right of button center (~32% button width)
        // -> rear haunches/tail sit behind left half of button; chest, neck, head, horns, front legs emerge cleanly right!
        const targetTorsoScreenX = btnCX + sRect.width * 0.32;
        const targetGroundScreenY = btnCY + 0.74 * restScale * pxPerWorldUnit;
        const restWorld = screenToWorldAtZ(
          targetTorsoScreenX,
          targetGroundScreenY,
          vpW,
          vpH,
          0,
          camera,
        );
        const groundY = restWorld.y;
        const restPos = new THREE.Vector3(restWorld.x, groundY, 0);

        // Compute safe profile card boundary on top-right so horizon run stays cleanly visible
        let pLeft = vpW * 0.64;
        if (profileEl) {
          const pRect = profileEl.getBoundingClientRect();
          if (pRect.width > 20) {
            pLeft = Math.max(vpW * 0.45, pRect.left - vpRect.left - 8);
          }
        }

        // Smooth wide 3D counter-clockwise depth circle starting & ending behind Settings button
        const rightFarPx = Math.min(vpW * 0.74, pLeft - 10);
        const points: THREE.Vector3[] = [
          restPos.clone(), // P0: tucked behind Settings button
          screenXAtGroundZ(Math.max(btnCX + sRect.width * 1.4, vpW * 0.27), groundY, vpW, vpH, 1.05, camera), // P1: stride outward right-forward
          screenXAtGroundZ(Math.min(vpW * 0.56, pLeft * 0.88), groundY, vpW, vpH, 0.35, camera), // P2: surge right before curving back
          screenXAtGroundZ(rightFarPx, groundY, vpW, vpH, -4.4, camera), // P3: dive into 3D scene depth (-Z)
          screenXAtGroundZ(vpW * 0.48, groundY, vpW, vpH, -8.8, camera), // P4: far circular back curve
          screenXAtGroundZ(vpW * 0.22, groundY, vpW, vpH, -5.2, camera), // P5: sweep around left depth arc
          screenXAtGroundZ(vpW * 0.33, groundY, vpW, vpH, 2.25, camera), // P6: approach close foreground (largest 3D perspective)
          screenXAtGroundZ(Math.max(btnCX + sRect.width * 1.15, vpW * 0.19), groundY, vpW, vpH, 1.0, camera), // P7: curl gently left toward Settings
          restPos.clone(), // P8: settle smoothly back behind Settings button
        ];

        const curve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.5);
        return { vpW, vpH, restPos, restScale, restYaw: REST_YAW, curve };
      };

      const renderRestingFrame = (m: StageMetrics) => {
        if (!bullRig || !effects || !renderer) return;
        bullRig.root.position.copy(m.restPos);
        bullRig.root.scale.setScalar(m.restScale);
        bullRig.root.rotation.set(0, m.restYaw, 0);
        applyBullKinematics(bullRig, 0, 0, 0, 0, 0.2, false, 0);
        bullRig.root.updateMatrixWorld(true);

        dynamicLight.position.set(m.restPos.x + 1.8, m.restPos.y + 2.4, 2.6);
        camera.position.copy(baseCamPos);
        camera.lookAt(baseCamLook);
        effects.update(0.016, m.restPos, m.restYaw, 0, m.restScale, 0, 0.26, 0.92, pixelRatio);
        renderer.render(scene, camera);
      };

      metrics = rebuildStageMetrics();

      const onResize = () => {
        const next = rebuildStageMetrics();
        if (next) {
          metrics = next;
          if (completedRef.current) {
            renderRestingFrame(next);
          }
        }
      };
      window.addEventListener("resize", onResize, { passive: true });
      window.addEventListener("orientationchange", onResize, { passive: true });

      // Respect desktop reduced-motion or already-played state by presenting crisp 3D resting bull cleanly
      if (completedRef.current || (probe.prefersReduced && !probe.isAndroid)) {
        if (metrics) renderRestingFrame(metrics);
        completedRef.current = true;
        return () => {
          cancelled = true;
          window.removeEventListener("resize", onResize);
          window.removeEventListener("orientationchange", onResize);
          bullRig?.dispose();
          materials?.dispose();
          effects?.dispose();
          envRT?.dispose();
          roomEnv?.dispose();
          pmrem?.dispose();
          renderer?.dispose();
          if (canvasEl && canvasEl.parentNode) canvasEl.parentNode.removeChild(canvasEl);
        };
      }

      // Animation timeline (seconds): plays once automatically on each fresh open of Homepage
      const T_COIL_END = 0.36;
      const T_ORBIT_END = 6.35;
      const T_SETTLE_END = 6.95;
      const T_EFFECTS_FADE = 7.45;

      let simTime = 0;
      let lastTs = 0;
      let stridePhase = 0;
      let smoothedYaw = REST_YAW;
      let smoothedRoll = 0;
      let tremorImpulse = 0;

      // Track last sign of leg sin(phase) for authentic ground hoof-strike dust/spark emission
      const prevSin = [0, 0, 0, 0];
      const legOffsets = [0, 0.88, Math.PI + 0.32, Math.PI + 1.24];
      const tempHoofPos = new THREE.Vector3();
      const tempPos = new THREE.Vector3();
      const tempTan = new THREE.Vector3();
      const tempTanPrev = new THREE.Vector3();
      const tempTanNext = new THREE.Vector3();
      const tempTrailPos = new THREE.Vector3();

      const reduceDensity = probe.isCompatGpu || probe.isSoftwareGl || probe.prefersReduced;
      const tremorScale = probe.prefersReduced ? 0 : probe.isCompatGpu ? 0.55 : 1;

      scheduler = createFrameScheduler(probe.isSoftwareGl, renderer);

      const tick = (ts: number) => {
        if (cancelled || !renderer || !bullRig || !effects) return;

        if (!activeRef.current) {
          lastTs = 0;
          window.setTimeout(() => {
            if (!cancelled) scheduler?.schedule(tick);
          }, 80);
          return;
        }

        if (!metrics || simTime < 0.12) {
          const updated = rebuildStageMetrics();
          if (updated) metrics = updated;
        }
        if (!metrics) {
          scheduler?.schedule(tick);
          return;
        }

        const dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
        lastTs = ts;
        simTime += dt;
        const t = simTime;

        // Finish cleanly after trail/dust fade out -> leave crisp resting 3D frame and stop GPU loop
        if (t >= T_EFFECTS_FADE) {
          renderRestingFrame(metrics);
          completedRef.current = true;
          scheduler?.cancel();
          return;
        }

        const m = metrics;
        let speedNorm = 0;
        let isCoil = false;
        let coilAmt = 0;
        let targetYaw = m.restYaw;
        let targetRoll = 0;
        let headLook = 0;

        if (t < T_COIL_END) {
          // 1. Gather coiled energy behind Settings icon before bursting out
          const u = smoothstep(0, T_COIL_END, t);
          isCoil = true;
          coilAmt = Math.sin(u * Math.PI);
          speedNorm = smoothstep(0.4, 1, u) * 0.25;
          tempPos.copy(m.restPos);
          tempPos.x -= coilAmt * 0.14;
          targetYaw = m.restYaw + 0.08 * coilAmt;
        } else if (t < T_ORBIT_END) {
          // 2. Full 3D circular gallop into depth and curving return
          const rawU = (t - T_COIL_END) / (T_ORBIT_END - T_COIL_END);
          // Smooth launch acceleration + natural deceleration back behind Settings button
          const u =
            rawU < 0.12
              ? (rawU * rawU) / (0.12 * 1.88)
              : rawU > 0.86
                ? 1 - Math.pow((1 - rawU) / 0.14, 2) * (0.14 / 1.88)
                : (rawU - 0.06) / 0.94;
          const sCurve = clamp01(u);

          m.curve.getPointAt(sCurve, tempPos);
          m.curve.getTangentAt(sCurve, tempTan);

          const curveYaw = Math.atan2(-tempTan.z, tempTan.x);

          // Blend smoothly from resting yaw at departure & approach back behind Settings button
          const departBlend = smoothstep(0.0, 0.08, rawU);
          const returnBlend = smoothstep(0.86, 0.99, rawU);
          targetYaw = lerpAngle(m.restYaw, curveYaw, departBlend);
          targetYaw = lerpAngle(targetYaw, m.restYaw, returnBlend);

          // Speed envelope & stride cadence
          const accelEnv = smoothstep(0.0, 0.11, rawU);
          const decelEnv = 1 - smoothstep(0.84, 1.0, rawU);
          speedNorm = clamp01(accelEnv * decelEnv * 1.08);

          // Angular turn curvature -> authentic inward body lean (banking) & head look-ahead
          const sPrev = Math.max(0, sCurve - 0.018);
          const sNext = Math.min(1, sCurve + 0.018);
          m.curve.getTangentAt(sPrev, tempTanPrev);
          m.curve.getTangentAt(sNext, tempTanNext);
          const yawPrev = Math.atan2(-tempTanPrev.z, tempTanPrev.x);
          const yawNext = Math.atan2(-tempTanNext.z, tempTanNext.x);
          const dYaw = shortestAngleDiff(yawPrev, yawNext);
          const turnRate = dYaw / 0.036;

          targetRoll = THREE.MathUtils.clamp(-turnRate * 0.085 * speedNorm, -0.34, 0.34);
          headLook = THREE.MathUtils.clamp(turnRate * 0.16 * speedNorm, -0.5, 0.5);
        } else if (t < T_SETTLE_END) {
          // 3. Calm dignified settle into resting stance behind Settings icon
          const u = smoothstep(T_ORBIT_END, T_SETTLE_END, t);
          tempPos.copy(m.restPos);
          targetYaw = lerpAngle(smoothedYaw, m.restYaw, u);
          speedNorm = (1 - u) * 0.08;
        } else {
          tempPos.copy(m.restPos);
          targetYaw = m.restYaw;
          speedNorm = 0;
        }

        // Smooth angular interpolation prevents sudden snaps
        const yawFollowRate = Math.min(1, dt * 10.5);
        smoothedYaw = lerpAngle(smoothedYaw, targetYaw, yawFollowRate);
        smoothedRoll = THREE.MathUtils.lerp(smoothedRoll, targetRoll, Math.min(1, dt * 8.5));

        stridePhase += dt * (4.0 + speedNorm * 13.8);

        bullRig.root.position.copy(tempPos);
        bullRig.root.scale.setScalar(m.restScale);
        bullRig.root.rotation.set(smoothedRoll, smoothedYaw, 0);

        applyBullKinematics(
          bullRig,
          stridePhase,
          speedNorm,
          smoothedRoll,
          headLook,
          t * 1.6,
          isCoil,
          coilAmt,
        );
        bullRig.root.updateMatrixWorld(true);

        // Emit 3D hoof dust puffs & golden sparks at real hoof strike moments
        if (speedNorm > 0.22 && t < T_ORBIT_END - 0.15) {
          const legRigs: BullLegRig[] = [
            bullRig.legs.frontLeft,
            bullRig.legs.frontRight,
            bullRig.legs.backLeft,
            bullRig.legs.backRight,
          ];
          const backwardX = -Math.cos(smoothedYaw);
          const backwardZ = Math.sin(smoothedYaw);

          for (let i = 0; i < 4; i++) {
            const p = stridePhase + legOffsets[i];
            const sVal = Math.sin(p);
            const cVal = Math.cos(p);
            // Detect bottom hoof plant (crossing 0 downward while extended)
            if (prevSin[i] > 0 && sVal <= 0 && cVal < 0.2) {
              legRigs[i].hoofPivot.getWorldPosition(tempHoofPos);
              effects.spawnHoofDust(
                tempHoofPos.x,
                m.restPos.y,
                tempHoofPos.z,
                backwardX * 1.4 * speedNorm,
                0.22,
                backwardZ * 1.4 * speedNorm,
                0.85 * speedNorm,
                reduceDensity,
              );
              effects.spawnSparks(
                tempHoofPos.x,
                m.restPos.y + 0.04,
                tempHoofPos.z,
                backwardX * 1.8 * speedNorm,
                0.55,
                backwardZ * 1.8 * speedNorm,
                reduceDensity ? 2 : 4,
              );
              if (i >= 2) {
                tremorImpulse = Math.max(tremorImpulse, 0.72 * speedNorm * tremorScale);
              }
            }
            prevSin[i] = sVal;
          }

          // Continuous shoulder motion light ribbon trail
          tempTrailPos.set(
            tempPos.x - Math.cos(smoothedYaw) * 0.28 * m.restScale,
            tempPos.y + 0.78 * m.restScale,
            tempPos.z + Math.sin(smoothedYaw) * 0.28 * m.restScale,
          );
          effects.pushTrailPoint(tempTrailPos.x, tempTrailPos.y, tempTrailPos.z, speedNorm);
        }

        // Dynamic orbiting specular highlight tracks around the bull for shifting golden reflections
        dynamicLight.position.set(
          tempPos.x + Math.cos(smoothedYaw + 0.65) * 2.6,
          tempPos.y + 2.3 + Math.sin(t * 2.2) * 0.35,
          tempPos.z - Math.sin(smoothedYaw + 0.65) * 2.6 + 1.4,
        );
        dynamicLight.intensity = 3.1 + speedNorm * 1.25;

        // Subtle synchronized camera ground-strike micro-tremor (inside 3D scene only, zero DOM impact)
        if (tremorImpulse > 0.015 && tremorScale > 0) {
          camera.position.set(
            baseCamPos.x + Math.cos(t * 48) * 0.018 * tremorImpulse,
            baseCamPos.y + Math.sin(t * 62) * 0.026 * tremorImpulse,
            baseCamPos.z,
          );
          tremorImpulse *= Math.pow(0.015, dt);
        } else {
          camera.position.copy(baseCamPos);
        }
        camera.lookAt(baseCamLook);

        const airborneLift = Math.max(0, bullRig.bodyPivot.position.y - 0.78);
        const auraStrength = 0.24 + speedNorm * 0.28;
        const particleFade =
          t > T_SETTLE_END
            ? 1 - smoothstep(T_SETTLE_END, T_EFFECTS_FADE, t)
            : 1;
        effects.update(
          dt,
          tempPos,
          smoothedYaw,
          bullRig.bodyPivot.rotation.z,
          m.restScale,
          airborneLift,
          auraStrength * Math.max(0.7, particleFade),
          0.95,
          pixelRatio,
        );

        renderer.render(scene, camera);

        if (t >= T_SETTLE_END && !completedRef.current) {
          completedRef.current = true;
        }

        scheduler?.schedule(tick);
      };

      // Brief 60ms settle lets initial hero/settings DOM layout finalize before launch
      const startTimer = window.setTimeout(() => {
        if (!cancelled) {
          metrics = rebuildStageMetrics() || metrics;
          scheduler?.schedule(tick);
        }
      }, 60);

      return () => {
        cancelled = true;
        window.clearTimeout(startTimer);
        scheduler?.cancel();
        window.removeEventListener("resize", onResize);
        window.removeEventListener("orientationchange", onResize);
        bullRig?.dispose();
        materials?.dispose();
        effects?.dispose();
        envRT?.dispose();
        roomEnv?.dispose();
        pmrem?.dispose();
        renderer?.dispose();
        if (canvasEl && canvasEl.parentNode) {
          canvasEl.parentNode.removeChild(canvasEl);
        }
      };
    } catch {
      // Clean graceful fallback if WebGL initialization fails unexpectedly on exotic WebView
      bullRig?.dispose();
      materials?.dispose();
      effects?.dispose();
      envRT?.dispose();
      roomEnv?.dispose();
      pmrem?.dispose();
      renderer?.dispose();
      if (canvasEl && canvasEl.parentNode) {
        canvasEl.parentNode.removeChild(canvasEl);
      }
      setFallbackMode(true);
      return;
    }
  }, [heroRef, settingsRef, profileRef]);

  // 2D Perspective-Scaled Fallback ONLY if WebGL2 is completely unsupported on device
  useEffect(() => {
    if (!fallbackMode || status !== "ready") return;
    if (typeof window === "undefined") return;

    const canvas = fallbackCanvasRef.current;
    const viewportEl = viewportRef.current;
    const settingsEl = settingsRef.current;
    if (!canvas || !viewportEl || !settingsEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cancelled = false;
    let rafId = 0;

    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onerror = () => onError?.();
    img.onload = () => {
      if (cancelled) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      let simT = 0;
      let lastTs = 0;
      const DUR = 5.4;

      const draw = (ts: number) => {
        if (cancelled) return;
        const dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
        lastTs = ts;
        simT = completedRef.current ? DUR : simT + dt;

        const vpRect = viewportEl.getBoundingClientRect();
        const sRect = settingsEl.getBoundingClientRect();
        if (vpRect.width < 30 || vpRect.height < 30) {
          rafId = requestAnimationFrame(draw);
          return;
        }
        canvas.width = Math.round(vpRect.width * dpr);
        canvas.height = Math.round(vpRect.height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vpRect.width, vpRect.height);

        const btnCX = sRect.left + sRect.width * 0.5 - vpRect.left;
        const btnCY = sRect.top + sRect.height * 0.5 - vpRect.top;
        const baseW = sRect.height * 2.1;
        const baseH = baseW * (477 / 640);
        const restCX = btnCX + sRect.width * 0.34;
        const restCY = btnCY + 2;

        const u = clamp01(simT / DUR);
        const theta = u * Math.PI * 2;
        const depth = Math.sin(theta); // >0 away into background, <0 foreground
        const persp = 1 - depth * 0.38;
        const env = Math.sin(u * Math.PI);
        const cx = restCX + (0.5 * vpRect.width - restCX) * (1 - Math.cos(theta)) * 0.55;
        const cy = restCY - depth * 18 + Math.abs(Math.sin(simT * 9)) * -3 * env;
        const w = baseW * persp;
        const h = baseH * persp;
        const dir = Math.cos(theta) >= 0 ? 1 : -1;

        // Soft ground shadow
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.beginPath();
        ctx.ellipse(cx, cy + h * 0.44, w * 0.34, h * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(cx, cy);
        ctx.scale(dir, 1);
        ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();

        if (simT < DUR) {
          rafId = requestAnimationFrame(draw);
        } else {
          completedRef.current = true;
        }
      };
      rafId = requestAnimationFrame(draw);
    };
    img.src = bullSrc;

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [fallbackMode, status, bullSrc, settingsRef, onError]);

  return (
    <div ref={viewportRef} className="hp-bull3d-viewport" aria-hidden="true">
      {fallbackMode && status !== "error" ? (
        <canvas ref={fallbackCanvasRef} className="hp-bull3d-canvas" aria-hidden="true" />
      ) : fallbackMode && status === "error" ? (
        <div className="hp-bull3d-fallback">{fallbackSvg}</div>
      ) : null}
    </div>
  );
}
