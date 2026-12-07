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

/* The illustration's fixed print colours: navy ink, cream paper, teal and mustard. */
const PRINT_INK = "#1f2b4d";
const PRINT_PAPER = "#fffaf0";
const PRINT_TEAL = "#5fb8a8";
const PRINT_MUSTARD = "#f2b33d";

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

/** A glossy 3D heart that turns slowly and beats now and then. */
function SpinningHeart({ color }: { color: string }) {
  const geometry = useHeartGeometry(5);
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.rotation.y = t * 0.8;
    const b = t % 1.8;
    const pulse = b < 0.15 ? Math.sin((b / 0.15) * Math.PI) * 0.08 : b > 0.3 && b < 0.45 ? Math.sin(((b - 0.3) / 0.15) * Math.PI) * 0.05 : 0;
    ref.current.scale.setScalar(1 + pulse);
  });
  return (
    <mesh ref={ref} geometry={geometry}>
      <HeartMaterial color={color} />
    </mesh>
  );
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
 * A seat drawn once into a canvas texture: the person's portrait in a story-style circle with a
 * glowing gradient ring, and their name on a glass pill. Plain WebGL sprites instead of DOM overlays.
 */
function useSeatTexture(filled: boolean, you: boolean, seed: number, ink: string, love: string, name: string) {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    const W = 256;
    const H = 300;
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
    const cx = W / 2, cy = 120, r = 92;
    if (!filled) {
      // an open seat: a faint dashed circle waiting for someone
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(255,255,255,0.32)";
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.font = "600 64px Geist, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+", cx, cy + 2);
      finish();
      return () => {
        cancelled = true;
      };
    }
    const svg = renderToStaticMarkup(<Portrait seed={seed} />).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="250"');
    const img = new Image();
    const draw = () => {
      // flat printed look: an ink outline, a coloured ring, a cream gap, then the portrait
      ctx.fillStyle = PRINT_INK;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = you ? love : ink;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PRINT_PAPER;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, cx - r, cy - r * 0.95, r * 2, r * 2.5);
      ctx.restore();
      // name on a paper pill with an inked edge
      const label = you ? "you" : name;
      ctx.font = "700 34px 'DM Sans', system-ui, sans-serif";
      const tw = ctx.measureText(label).width + 36;
      ctx.fillStyle = you ? love : PRINT_PAPER;
      ctx.strokeStyle = PRINT_INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, H - 62, tw, 50, 25);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = you ? PRINT_PAPER : PRINT_INK;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, cx, H - 36);
      finish();
    };
    img.onload = () => {
      (document.fonts?.load("700 34px 'DM Sans'") ?? Promise.resolve()).catch(() => {}).finally(draw);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return () => {
      cancelled = true;
    };
  }, [filled, you, seed, ink, love, name]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function Seat({ i, filled, you, seed, ring, love }: { i: number; filled: boolean; you: boolean; seed: number; ring: string; love: string }) {
  const [x, , z] = seatPos(i);
  const texture = useSeatTexture(filled, you, seed, ring, love, NAMES[i % NAMES.length]!);
  return (
    <group position={[x, 0, z]}>
      <Float speed={2} rotationIntensity={0} floatIntensity={0.6} floatingRange={[0.05, 0.25]}>
        {texture && (
          <sprite position={[0, 0.62, 0]} scale={[0.78, 0.91, 1]}>
            <spriteMaterial map={texture} transparent depthWrite={false} />
          </sprite>
        )}
      </Float>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]}>
        <ringGeometry args={[0.22, 0.3, 40]} />
        <meshBasicMaterial color={filled ? PRINT_INK : PRINT_PAPER} transparent opacity={filled ? 0.9 : 0.5} />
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
        {/* the table: a flat painted teal top with a thick navy edge and a mustard centre, like the illustration */}
        <mesh position={[0, -0.09, 0]}>
          <cylinderGeometry args={[R + 0.82, R + 0.82, 0.16, 96]} />
          <meshStandardMaterial color={PRINT_INK} roughness={0.9} metalness={0} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2}>
          <circleGeometry args={[R + 0.75, 96]} />
          <meshStandardMaterial color={PRINT_TEAL} roughness={0.85} metalness={0} envMapIntensity={0.2} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, 0]}>
          <circleGeometry args={[1.5, 64]} />
          <meshStandardMaterial color={PRINT_MUSTARD} roughness={0.85} metalness={0} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, 0]}>
          <torusGeometry args={[R, 0.02, 12, 200]} />
          <meshBasicMaterial color={PRINT_PAPER} transparent opacity={0.85} />
        </mesh>
        {Array.from({ length: SEATS }, (_, i) => (
          <Seat key={i} i={i} filled={i < filled} you={you && i === 0} seed={i * 7 + 3} ring={color} love={heartColor} />
        ))}
        {Array.from({ length: Math.min(pairs, Math.floor((filled - (you ? 1 : 0)) / 2)) }, (_, p) => (
          <Thread key={p} a={p * 2 + (you ? 1 : 0)} b={p * 2 + (you ? 2 : 1)} color={heartColor} />
        ))}
      </group>
      <Float speed={1.6} rotationIntensity={0.15} floatIntensity={0.8}>
        <group position={[0, 1.55, 0]} scale={1.15}>
          <SpinningHeart color={heartColor} />
        </group>
      </Float>
      <ContactShadows position={[0, -0.17, 0]} opacity={0.35} scale={7} blur={2.2} far={3} color={PRINT_INK} />
      <Sparkles count={50} scale={[8, 3.5, 8]} position={[0, 1.4, 0]} size={3} speed={0.3} color={PRINT_PAPER} opacity={0.9} />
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
