/**
 * WebGL scenes (Three.js via React Three Fiber). Loaded lazily from ./index.tsx,
 * so pages that don't show 3D never download it.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Float, Lightformer, QuadraticBezierLine, Sparkles } from "@react-three/drei";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import { Portrait } from "../Art";

/* ---------- shared ---------- */

/** Extruded, bevelled heart, centred on the origin, about 1 unit wide. */
function useHeartGeometry(depth = 5) {
  return useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(5, 5);
    s.bezierCurveTo(5, 5, 4, 0, 0, 0);
    s.bezierCurveTo(-6, 0, -6, 7, -6, 7);
    s.bezierCurveTo(-6, 11, -3, 15.4, 5, 19);
    s.bezierCurveTo(12, 15.4, 16, 11, 16, 7);
    s.bezierCurveTo(16, 7, 16, 0, 10, 0);
    s.bezierCurveTo(7, 0, 5, 5, 5, 5);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSegments: 12, steps: 1, bevelSize: 2.2, bevelThickness: 2.6, curveSegments: 48 });
    g.center();
    g.rotateZ(Math.PI);
    g.scale(0.06, 0.06, 0.06);
    g.computeVertexNormals();
    return g;
  }, [depth]);
}

function Lights({ color }: { color: string }) {
  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 6, 5]} intensity={1.4} />
      {/* Studio lighting made of light panels, so no HDR file is downloaded. */}
      <Environment resolution={256}>
        <group rotation={[-Math.PI / 3, 0, 1]}>
          <Lightformer form="circle" intensity={4} rotation-x={Math.PI / 2} position={[0, 5, -9]} scale={3} />
          <Lightformer form="circle" intensity={2} rotation-y={Math.PI / 2} position={[-5, 1, -1]} scale={3} />
          <Lightformer form="rect" intensity={2} rotation-y={-Math.PI / 2} position={[6, -1, 0]} scale={[10, 2, 1]} />
          <Lightformer form="ring" color={color} intensity={5} rotation-y={Math.PI / 2} position={[10, 10, 0]} scale={10} />
        </group>
      </Environment>
    </>
  );
}

function HeartMaterial({ color }: { color: string }) {
  return (
    <meshPhysicalMaterial
      color={color}
      emissive={color}
      emissiveIntensity={0.18}
      roughness={0.16}
      metalness={0.05}
      clearcoat={1}
      clearcoatRoughness={0.08}
      iridescence={0.45}
      iridescenceIOR={1.4}
      sheen={0.6}
      sheenColor="#ffffff"
    />
  );
}

function WaxMaterial({ color }: { color: string }) {
  return <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.12} roughness={0.42} metalness={0} clearcoat={0.7} clearcoatRoughness={0.35} sheen={0.4} sheenColor="#ffd6e0" />;
}

/** A wax seal: a slightly irregular puddle of wax, a pressed ring, and a raised heart. Faces +z. */
function useSealGeometry() {
  return useMemo(() => {
    const shape = new THREE.Shape();
    const N = 96;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = 1 + Math.sin(a * 5 + 0.7) * 0.045 + Math.sin(a * 11 + 2.1) * 0.03 + Math.sin(a * 23) * 0.012;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    const disc = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSegments: 10, bevelSize: 0.12, bevelThickness: 0.14, curveSegments: 96 });
    disc.center();
    disc.computeVertexNormals();
    return disc;
  }, []);
}

function WaxSeal3D({ color, beat = true }: { color: string; beat?: boolean }) {
  const disc = useSealGeometry();
  const heart = useHeartGeometry(2);
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.rotation.y = Math.sin(t * 0.5) * 0.45;
    ref.current.rotation.x = -0.35 + Math.sin(t * 0.7) * 0.08;
    if (beat) {
      const b = t % 1.8;
      const pulse = b < 0.15 ? Math.sin((b / 0.15) * Math.PI) * 0.05 : b > 0.3 && b < 0.45 ? Math.sin(((b - 0.3) / 0.15) * Math.PI) * 0.035 : 0;
      ref.current.scale.setScalar(1 + pulse);
    }
  });
  return (
    <group ref={ref}>
      <mesh geometry={disc}>
        <WaxMaterial color={color} />
      </mesh>
      {/* the ring left by the stamp */}
      <mesh position={[0, 0, 0.2]}>
        <torusGeometry args={[0.72, 0.035, 16, 120]} />
        <WaxMaterial color={color} />
      </mesh>
      {/* the pressed heart */}
      <mesh geometry={heart} position={[0, -0.02, 0.2]} scale={0.62}>
        <WaxMaterial color={color} />
      </mesh>
    </group>
  );
}

/** Pointer position over the whole window, -1..1, for parallax that works outside the canvas too. */
function useWindowPointer() {
  const p = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      p.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      p.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);
  return p;
}

function CameraRig({ base = [0, 3.9, 9.2] as [number, number, number], strength = 0.9 }) {
  const pointer = useWindowPointer();
  const { camera } = useThree();
  useFrame((_, dt) => {
    const k = 1 - Math.pow(0.02, dt);
    camera.position.x += (base[0] + pointer.current.x * strength - camera.position.x) * k;
    camera.position.y += (base[1] + pointer.current.y * strength * 0.5 - camera.position.y) * k;
    camera.lookAt(0, 0.55, 0);
  });
  return null;
}

/* ---------- room ---------- */

const SEATS = 10;
const R = 2.6;

function seatPos(i: number): [number, number, number] {
  const a = (i / SEATS) * Math.PI * 2 + Math.PI / 2;
  return [Math.cos(a) * R, 0, Math.sin(a) * R];
}

function Thread({ a, b, color }: { a: number; b: number; color: string }) {
  const ref = useRef<any>(null);
  const [pa, pb] = [seatPos(a), seatPos(b)];
  const mid: [number, number, number] = [(pa[0] + pb[0]) * 0.25, 1.1, (pa[2] + pb[2]) * 0.25];
  useFrame((_, dt) => {
    if (ref.current?.material) ref.current.material.dashOffset -= dt * 1.2;
  });
  return <QuadraticBezierLine ref={ref} start={[pa[0], 0.35, pa[2]]} end={[pb[0], 0.35, pb[2]]} mid={mid} color={color} lineWidth={2} dashed dashScale={6} dashSize={1} gapSize={0.6} transparent opacity={0.85} />;
}

const NAMES = ["you", "Ananya", "Kabir", "Meera", "Arjun", "Tara", "Dev", "Zoya", "Neel", "Riya"];

/**
 * A seat drawn once into a canvas texture: an envelope addressed by hand, with the person's
 * portrait as the stamp and a postmark over it. Plain WebGL sprites instead of DOM overlays.
 */
function useSeatTexture(filled: boolean, you: boolean, seed: number, ink: string, name: string) {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    const W = 320;
    const H = 220;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    let cancelled = false;
    const finish = () => {
      if (cancelled) return;
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      setTexture((old) => {
        old?.dispose();
        return t;
      });
    };
    const x = 10, y = 10, w = W - 20, h = H - 20;
    if (!filled) {
      // an empty place: a pencilled outline of an envelope
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(34,48,60,0.28)";
      ctx.fillStyle = "rgba(251,248,241,0.35)";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(W / 2, y + h * 0.52);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      finish();
      return () => {
        cancelled = true;
      };
    }
    const svg = renderToStaticMarkup(<Portrait seed={seed} />).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="250"');
    const img = new Image();
    const draw = () => {
      // envelope
      ctx.save();
      ctx.shadowColor = "rgba(40,30,15,0.28)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = "#fbf8f1";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();
      ctx.restore();
      if (you) {
        ctx.lineWidth = 5;
        ctx.strokeStyle = ink;
        ctx.beginPath();
        ctx.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, 4);
        ctx.stroke();
      }
      // folds
      ctx.strokeStyle = "rgba(34,48,60,0.13)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w * 0.4, y + h * 0.45);
      ctx.moveTo(x + w, y + h);
      ctx.lineTo(x + w * 0.6, y + h * 0.45);
      ctx.stroke();
      // stamp with perforated edge
      const sx = x + w - 86, sy = y + 16, sw = 66, sh = 80;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(sx, sy, sw, sh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx + 5, sy + 5, sw - 10, sh - 10);
      ctx.clip();
      ctx.drawImage(img, sx + 5, sy + 5, sw - 10, (sw - 10) * 1.25);
      ctx.restore();
      ctx.globalCompositeOperation = "destination-out";
      for (let i = 0; i <= 8; i++) {
        for (const [px, py] of [[sx + (i * sw) / 8, sy], [sx + (i * sw) / 8, sy + sh], [sx, sy + (i * sh) / 8], [sx + sw, sy + (i * sh) / 8]]) {
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = "source-over";
      // postmark
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx - 6, sy + 44, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      for (const dy of [-10, 0, 10]) {
        for (let k = 0; k <= 40; k++) {
          const px = sx - 40 + k * 2.2;
          const py = sy + 44 + dy + Math.sin(k * 0.6) * 3;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      // handwritten address
      ctx.fillStyle = "#22303c";
      ctx.font = "600 44px Caveat, 'Segoe Print', cursive";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(you ? "you" : name, x + 26, y + h - 52);
      ctx.strokeStyle = "rgba(34,48,60,0.22)";
      ctx.lineWidth = 1.5;
      for (const ly of [h - 40, h - 18]) {
        ctx.beginPath();
        ctx.moveTo(x + 24, y + ly);
        ctx.lineTo(x + w * 0.62, y + ly);
        ctx.stroke();
      }
      finish();
    };
    img.onload = () => {
      // Wait for the handwriting font so the address isn't drawn in a fallback face.
      (document.fonts?.load("600 44px Caveat") ?? Promise.resolve()).catch(() => {}).finally(draw);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return () => {
      cancelled = true;
    };
  }, [filled, you, seed, ink, name]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function Seat({ i, filled, you, seed, ring }: { i: number; filled: boolean; you: boolean; seed: number; ring: string }) {
  const [x, , z] = seatPos(i);
  const texture = useSeatTexture(filled, you, seed, ring, NAMES[i % NAMES.length]!);
  return (
    <group position={[x, 0, z]}>
      <Float speed={2} rotationIntensity={0} floatIntensity={0.6} floatingRange={[0.05, 0.25]}>
        {texture && (
          <sprite position={[0, 0.5, 0]} scale={[1.02, 0.7, 1]}>
            <spriteMaterial map={texture} transparent depthWrite={false} />
          </sprite>
        )}
      </Float>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]}>
        <ringGeometry args={[0.22, 0.3, 40]} />
        <meshBasicMaterial color={filled ? "#ffffff" : "#000000"} transparent opacity={filled ? 0.7 : 0.08} />
      </mesh>
    </group>
  );
}

function Room({ color, heart: heartColor, filled, pairs, you }: { color: string; heart: string; filled: number; pairs: number; you: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.06;
  });
  return (
    <>
      <group ref={group}>
        {/* the table */}
        <mesh rotation-x={-Math.PI / 2}>
          <circleGeometry args={[R + 0.75, 96]} />
          <meshBasicMaterial color="#fbf8f1" transparent opacity={0.55} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, 0]}>
          <torusGeometry args={[R, 0.012, 12, 200]} />
          <meshBasicMaterial color={color} transparent opacity={0.35} />
        </mesh>
        {Array.from({ length: SEATS }, (_, i) => (
          <Seat key={i} i={i} filled={i < filled} you={you && i === 0} seed={i * 7 + 3} ring={color} />
        ))}
        {Array.from({ length: Math.min(pairs, Math.floor((filled - (you ? 1 : 0)) / 2)) }, (_, p) => (
          <Thread key={p} a={p * 2 + (you ? 1 : 0)} b={p * 2 + (you ? 2 : 1)} color={heartColor} />
        ))}
      </group>
      <Float speed={1.6} rotationIntensity={0.15} floatIntensity={0.8}>
        <group position={[0, 1.25, 0]} scale={0.78}>
          <WaxSeal3D color={heartColor} />
        </group>
      </Float>
      <ContactShadows position={[0, 0.001, 0]} opacity={0.35} scale={6} blur={2.6} far={3} color={color} />
      <Sparkles count={50} scale={[8, 3.5, 8]} position={[0, 1.4, 0]} size={1.6} speed={0.25} color={color} opacity={0.35} />
    </>
  );
}

export default function RoomScene({
  color,
  heart,
  filled = 8,
  pairs = 3,
  you = false,
  active = true,
}: {
  color: string;
  heart: string;
  filled?: number;
  pairs?: number;
  you?: boolean;
  active?: boolean;
}) {
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, 2]}
      camera={{ position: [0, 3.9, 9.2], fov: 44 }}
      flat
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ background: "transparent" }}
    >
      <Lights color={heart} />
      <CameraRig />
      <Room color={color} heart={heart} filled={filled} pairs={pairs} you={you} />
    </Canvas>
  );
}

/* ---------- match burst ---------- */

function Burst({ color, color2 }: { color: string; color2: string }) {
  const big = useRef<THREE.Group>(null);
  const inst = useRef<THREE.InstancedMesh>(null);
  const geometry = useHeartGeometry(4);
  const N = 46;
  const parts = useMemo(
    () =>
      Array.from({ length: N }, () => {
        const a = Math.random() * Math.PI * 2;
        const up = Math.random() * 2 - 0.4;
        const sp = 3 + Math.random() * 4;
        return { v: new THREE.Vector3(Math.cos(a) * sp, up * sp * 0.8 + 2, Math.sin(a) * sp * 0.4 + 1), spin: (Math.random() - 0.5) * 8, s: 0.25 + Math.random() * 0.35 };
      }),
    [],
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colors = useMemo(() => {
    const c1 = new THREE.Color(color);
    const c2 = new THREE.Color(color2);
    return parts.map((_, i) => (i % 3 === 0 ? c2 : i % 3 === 1 ? c1 : new THREE.Color("#ffffff").lerp(c1, 0.35)));
  }, [color, color2, parts]);

  useEffect(() => {
    if (!inst.current) return;
    colors.forEach((c, i) => inst.current!.setColorAt(i, c));
    inst.current.instanceColor!.needsUpdate = true;
  }, [colors]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (big.current) {
      // Spring in, pump twice, then pop: the burst launches from it and the text underneath stays clear.
      const k = Math.min(1, t / 0.55);
      const grow = 1 - Math.pow(1 - k, 3);
      const pump = 1 + Math.max(0, Math.sin((t - 0.55) * 11)) * 0.12 * (t > 0.55 && t < 1.15 ? 1 : 0);
      const pop = t < 1.15 ? 1 : Math.max(0, 1 - (t - 1.15) / 0.18);
      big.current.scale.setScalar(1.05 * (1 + (1 - grow) * 1.6) * Math.min(1, t / 0.12) * pump * (t < 1.15 ? 1 : 1 + (1 - pop) * 0.4) * pop);
      big.current.visible = pop > 0;
    }
    if (inst.current) {
      parts.forEach((p, i) => {
        const tt = Math.max(0, t - 1.15);
        dummy.position.set(p.v.x * tt, p.v.y * tt - 4.9 * tt * tt * 0.45, p.v.z * tt);
        dummy.rotation.set(0, 0, p.spin * tt);
        const life = tt === 0 ? 0 : Math.max(0, 1 - tt / 2.8);
        dummy.scale.setScalar(p.s * life);
        dummy.updateMatrix();
        inst.current!.setMatrixAt(i, dummy.matrix);
      });
      inst.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <group ref={big} scale={0}>
        <WaxSeal3D color={color} beat={false} />
      </group>
      <instancedMesh ref={inst} args={[geometry, undefined, N]}>
        <meshPhysicalMaterial roughness={0.25} clearcoat={1} />
      </instancedMesh>
    </>
  );
}

export function HeartBurst({ color, color2 }: { color: string; color2: string }) {
  return (
    <Canvas flat dpr={[1, 2]} camera={{ position: [0, 0, 7], fov: 40 }} gl={{ alpha: true, antialias: true }} style={{ background: "transparent" }}>
      <Lights color={color} />
      <Burst color={color} color2={color2} />
    </Canvas>
  );
}

/* ---------- small spinning heart (for empty states and badges) ---------- */

function Spinner({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  const geometry = useHeartGeometry();
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.9;
  });
  return (
    <Float speed={2.5} floatIntensity={1.2} rotationIntensity={0.3}>
      <mesh ref={ref} geometry={geometry} scale={2.3}>
        <HeartMaterial color={color} />
      </mesh>
    </Float>
  );
}

export function HeartSpin({ color }: { color: string }) {
  return (
    <Canvas flat dpr={[1, 2]} camera={{ position: [0, 0, 5], fov: 40 }} gl={{ alpha: true, antialias: true }} style={{ background: "transparent" }}>
      <Lights color={color} />
      <Spinner color={color} />
    </Canvas>
  );
}
