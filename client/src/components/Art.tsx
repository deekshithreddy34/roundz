/**
 * Illustrations and small data visuals. All drawn in SVG from theme colours,
 * so they restyle with each weekly theme. No real people anywhere.
 */
import { Heart } from "./Icons";

const SKIN = ["#f7d7bf", "#ebb994", "#cf9670", "#a56d4c", "#73492f"];
const HAIR = ["#2b1d24", "#5b3a26", "#8c5b3a", "#c98a45", "#3a2b4d"];
const SHIRT = ["var(--accent)", "#7ea9de", "#f0b54a", "#6db38b", "#9b85e0", "var(--accent-2)"];
const BG = ["var(--color-pastel-1)", "var(--color-pastel-2)", "var(--color-pastel-3)", "var(--color-pastel-4)"];
type HairStyle = "short" | "bun" | "curly" | "long" | "wavy";
const STYLES: HairStyle[] = ["long", "short", "bun", "curly", "wavy"];

/** An illustrated person, picked deterministically from a seed. 4:5 by default. */
export function Portrait({ seed = 0, className = "", round = false }: { seed?: number; className?: string; round?: boolean }) {
  const skin = SKIN[seed % SKIN.length]!;
  const hair = HAIR[(seed * 3 + 1) % HAIR.length]!;
  const shirt = SHIRT[(seed * 7 + 2) % SHIRT.length]!;
  const bg = BG[(seed * 5 + 3) % BG.length]!;
  const style = STYLES[(seed * 2 + Math.floor(seed / 3)) % STYLES.length]!;

  return (
    <svg viewBox={round ? "20 40 160 160" : "0 0 200 250"} className={className} aria-hidden preserveAspectRatio="xMidYMid slice">
      <rect x="0" y="0" width="200" height="250" fill={bg} />
      <circle cx="160" cy="40" r="46" fill="#fff" opacity="0.35" />
      <circle cx="30" cy="200" r="34" fill="#fff" opacity="0.25" />
      {/* hair behind the head */}
      {style === "long" && <path d="M52 112c0-38 22-60 48-60s48 22 48 60v62c-14 8-30 10-48 10s-34-2-48-10Z" fill={hair} />}
      {style === "wavy" && <path d="M54 110c0-36 20-58 46-58s46 22 46 58c4 18 8 34 0 50-10 8-26 6-30-4H84c-4 10-20 12-30 4-8-16-4-32 0-50Z" fill={hair} />}
      {/* body */}
      <path d="M26 250c4-46 34-70 74-70s70 24 74 70Z" fill={shirt} />
      <path d="M86 176c4 10 24 10 28 0" stroke="#fff" strokeOpacity="0.35" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="88" y="140" width="24" height="40" rx="11" fill={skin} />
      <rect x="88" y="140" width="24" height="16" rx="8" fill="#000" opacity="0.07" />
      {/* head */}
      <ellipse cx="100" cy="110" rx="37" ry="43" fill={skin} />
      {/* hair in front */}
      {style === "short" && <path d="M62 108c-4-34 16-52 40-52 26 0 42 18 36 50-6-14-22-24-42-22-14 2-26 10-34 24Z" fill={hair} />}
      {style === "bun" && (
        <>
          <circle cx="100" cy="56" r="17" fill={hair} />
          <path d="M63 104c0-28 16-44 37-44s37 16 37 44c-10-18-24-26-37-26s-27 8-37 26Z" fill={hair} />
        </>
      )}
      {style === "curly" &&
        [[70, 86], [80, 72], [94, 64], [108, 64], [122, 72], [132, 86], [64, 100], [136, 100]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="13" fill={hair} />
        ))}
      {(style === "long" || style === "wavy") && <path d="M63 106c2-30 18-46 40-46 20 0 34 14 35 40-14-4-30-14-38-28-6 16-20 28-37 34Z" fill={hair} />}
      {/* face */}
      <path d="M83 113q5-5 10 0M107 113q5-5 10 0" stroke="#2b1d24" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M92 128q8 7 16 0" stroke="#2b1d24" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="80" cy="124" r="6" fill="#ff7a8a" opacity="0.28" />
      <circle cx="120" cy="124" r="6" fill="#ff7a8a" opacity="0.28" />
    </svg>
  );
}

/** Circular countdown / progress ring. `value` runs 0 to 1. */
export function Ring({
  value,
  size = 64,
  stroke = 6,
  urgent = false,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  urgent?: boolean;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={`ring-${size}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-tint)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={urgent ? "var(--accent)" : `url(#ring-${size})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 300ms linear" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/**
 * A room drawn as a table of 10 seats. Filled seats are people in the room;
 * `pairs` connects neighbouring seats to show rounds in progress.
 */
export function RoomOrbit({
  filled,
  pairs = 0,
  you = false,
  label,
  className = "",
}: {
  filled: number;
  pairs?: number;
  you?: boolean;
  label?: React.ReactNode;
  className?: string;
}) {
  const seats = 10;
  const R = 128;
  const pos = (i: number) => {
    const a = (i / seats) * Math.PI * 2 - Math.PI / 2;
    return { x: 160 + R * Math.cos(a), y: 160 + R * Math.sin(a) };
  };
  return (
    <div className={`relative aspect-square w-full ${className}`}>
      <svg viewBox="0 0 320 320" className="absolute inset-0 size-full" aria-hidden>
        <circle cx="160" cy="160" r={R} fill="none" stroke="var(--color-line)" strokeWidth="1.5" strokeDasharray="3 7" />
        <circle cx="160" cy="160" r="74" fill="var(--color-tint)" />
        <circle cx="160" cy="160" r="74" fill="none" stroke="var(--accent)" strokeOpacity="0.15" strokeWidth="10" />
        {Array.from({ length: pairs }, (_, p) => {
          const a = pos(p * 2 + 1);
          const b = pos(p * 2 + 2);
          return (
            <path
              key={p}
              d={`M${a.x} ${a.y} Q160 160 ${b.x} ${b.y}`}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeDasharray="6 6"
              className="animate-dash"
              opacity="0.7"
            />
          );
        })}
      </svg>
      {Array.from({ length: seats }, (_, i) => {
        const { x, y } = pos(i);
        const isYou = you && i === 0;
        const taken = i < filled;
        return (
          <div
            key={i}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${(x / 320) * 100}%`, top: `${(y / 320) * 100}%`, width: "17%" }}
          >
            {taken ? (
              <div className={`relative aspect-square overflow-hidden rounded-full shadow-[var(--shadow-soft)] ring-[3px] ${isYou ? "ring-accent" : "ring-surface"}`}>
                <Portrait seed={i * 7 + 3} round className="size-full" />
              </div>
            ) : (
              <div className="aspect-square rounded-full border-2 border-dashed border-line bg-surface/60" />
            )}
            {isYou && <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-accent px-1.5 py-px text-[9px] font-bold uppercase text-accent-ink">You</span>}
          </div>
        );
      })}
      <div className="absolute inset-0 grid place-items-center text-center">{label}</div>
    </div>
  );
}

/** Hearts drifting down the screen for the match moment. */
export function HeartRain({ count = 22 }: { count?: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const left = (i * 37) % 100;
        const size = 14 + ((i * 13) % 22);
        return (
          <span
            key={i}
            className="heart-fall absolute top-0 opacity-0"
            style={
              {
                left: `${left}%`,
                "--delay": `${(i % 8) * 0.25}s`,
                "--dur": `${3.2 + (i % 5) * 0.6}s`,
                "--spin": `${i % 2 ? 220 : -200}deg`,
                color: i % 3 === 0 ? "var(--like-2)" : i % 3 === 1 ? "var(--like)" : "color-mix(in srgb, var(--like) 30%, #fff)",
              } as React.CSSProperties
            }
          >
            <span className="block" style={{ width: size, height: size }}>
              <Heart filled className="size-full" />
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** Four-point sparkle for decoration. */
export function Twinkle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 0c1 6 4 10 12 12-8 2-11 6-12 12-1-6-4-10-12-12 8-2 11-6 12-12Z" fill="currentColor" />
    </svg>
  );
}
