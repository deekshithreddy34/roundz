import type { ReactNode } from "react";

/*
  The Roundz illustration: a big heart made of mosaic tiles, a couple holding hands in front of it,
  clouds, a few loose tiles and two little phones. Original flat artwork drawn as SVG, so it is sharp
  at any size and weighs almost nothing.

  The colours are the illustration's own (they are artwork, not interface), except the heart's main
  red, which follows the week's "like" colour.
*/

const NAVY = "#1f2b4d";
const CREAM = "#fffaf0";
const TEAL = "#5fb8a8";
const MUSTARD = "#f2b33d";
const ORANGE = "#f29a3a";
const BUTTER = "#f6d27a";
const SKIN = "#f2c6a0";
const LIKE = "var(--like, #e5483b)";
const LIKE_DARK = "color-mix(in srgb, var(--like, #e5483b) 85%, #000)";

type Tile = { x: number; y: number; fill: string; d: number };

/** Tiles inside the heart curve (x² + y² − 1)³ − x²y³ ≤ 0, with seeded colours so it never changes. */
const tiles: Tile[] = (() => {
  const palette = [LIKE, LIKE, LIKE, LIKE, LIKE, LIKE_DARK, NAVY, ORANGE, BUTTER, CREAM, TEAL];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const s = 15, cx = 180, cy = 176, k = 128;
  const out: Tile[] = [];
  for (let gy = 0; gy < 360; gy += s) {
    for (let gx = 0; gx < 360; gx += s) {
      const x = (gx + s / 2 - cx) / k;
      const y = -(gy + s / 2 - cy) / k + 0.15;
      const v = (x * x + y * y - 1) ** 3 - x * x * y * y * y;
      if (v <= 0) out.push({ x: gx, y: gy, fill: palette[Math.floor(rnd() * palette.length)]!, d: Math.round((gy / 360) * 500 + rnd() * 300) });
    }
  }
  return out;
})();

const loose = [
  { x: 30, y: 60, s: 18, fill: NAVY }, { x: 56, y: 40, s: 12, fill: ORANGE },
  { x: 318, y: 150, s: 14, fill: LIKE }, { x: 300, y: 40, s: 10, fill: TEAL },
  { x: 20, y: 190, s: 12, fill: BUTTER }, { x: 330, y: 250, s: 16, fill: NAVY },
];

function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={CREAM}>
      <circle cx="16" cy="10" r="16" />
      <circle cx="38" cy="0" r="21" />
      <circle cx="62" cy="12" r="14" />
      <rect x="0" y="10" width="76" height="16" rx="8" />
    </g>
  );
}

function Couple() {
  return (
    <g>
      {/* him */}
      <path d="M152 214h16l2 108h-12l-6-80-6 80h-12z" fill={NAVY} />
      <path d="M134 322h20v8h-24z M160 322h20v8h-20z" fill={CREAM} />
      <path d="M134 132c0-8 6-12 14-12h12c8 0 14 4 14 12l4 84h-48z" fill={TEAL} />
      <path d="M134 136l-10 68c-1 5 6 6 7 1l11-58z" fill={TEAL} />
      <path d="M172 136l14 58 4 4-6 5-6-6-12-50z" fill={TEAL} />
      <circle cx="187" cy="202" r="6" fill={SKIN} />
      <rect x="148" y="108" width="12" height="14" fill={SKIN} />
      <ellipse cx="154" cy="96" rx="15" ry="17" fill={SKIN} />
      <path d="M139 94c-2-14 8-22 18-20 9 1 14 8 12 16-6-6-16-6-30 4z" fill={NAVY} />
      {/* her */}
      <path d="M210 262l2 58h-8l-2-58z M222 262l2 58h-8l-2-58z" fill={SKIN} />
      <path d="M200 318h14v8h-18z M214 318h14v8h-14z" fill={NAVY} />
      <path d="M200 180h30l22 86h-74z" fill={TEAL} />
      <path d="M200 140c0-6 5-10 11-10h10c6 0 11 4 11 10l-2 42h-28z" fill={MUSTARD} />
      <path d="M201 146l-12 50 6 3 12-46z" fill={MUSTARD} />
      <circle cx="192" cy="202" r="5.5" fill={SKIN} />
      <rect x="210" y="118" width="11" height="14" fill={SKIN} />
      <ellipse cx="216" cy="106" rx="14" ry="16" fill={SKIN} />
      <path d="M200 104c0-16 10-22 18-21 10 1 15 9 14 20l2 46c-6 4-12 4-14 0l-2-34c-6 2-12 0-16-6l-2 20c-4 2-6 0-6-4z" fill={NAVY} />
    </g>
  );
}

/**
 * The mosaic heart. Square; give it a width with className. `couple` adds the two people holding
 * hands, `animate` lets the tiles drop in one by one, and children are layered on top (photos on the
 * match screen, for example).
 */
export function MosaicHeart({
  couple = true,
  animate = true,
  className = "",
  label = "A couple holding hands in front of a heart made of colourful tiles",
  children,
}: {
  couple?: boolean;
  animate?: boolean;
  className?: string;
  label?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`relative aspect-square ${className}`}>
      <svg viewBox="0 0 360 360" className="size-full" role={label ? "img" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
        {tiles.map((t) => (
          <rect
            key={`${t.x}-${t.y}`}
            x={t.x}
            y={t.y}
            width={14}
            height={14}
            className={animate ? "tile-in" : undefined}
            style={{ fill: t.fill, ...(animate ? { "--d": `${t.d}ms` } : {}) } as React.CSSProperties}
          />
        ))}
        {loose.map((p) => (
          <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width={p.s} height={p.s} style={{ fill: p.fill }} />
        ))}
        <Cloud x={28} y={252} />
        <Cloud x={280} y={88} scale={0.8} />
        <Cloud x={264} y={292} scale={0.78} />
        {/* two little phones, one showing a heart */}
        <rect x="52" y="106" width="30" height="52" rx="6" fill={NAVY} />
        <rect x="56" y="112" width="22" height="36" rx="3" fill={CREAM} />
        <rect x="60" y="118" width="14" height="4" rx="2" style={{ fill: LIKE }} />
        <rect x="60" y="126" width="10" height="4" rx="2" fill={TEAL} />
        <rect x="288" y="182" width="28" height="48" rx="6" fill={NAVY} />
        <rect x="292" y="188" width="20" height="32" rx="3" fill={CREAM} />
        <path d="M302 208c-4-3-7-5-7-8a3.5 3.5 0 0 1 7-1 3.5 3.5 0 0 1 7 1c0 3-3 5-7 8z" style={{ fill: LIKE }} />
        {couple && <Couple />}
      </svg>
      {children}
    </div>
  );
}

/** A small flat empty-state picture: one cloud, a few tiles and a heart. For "nothing here yet" screens. */
export function LittleHeart({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden="true">
      <rect x="10" y="14" width="10" height="10" fill={TEAL} />
      <rect x="98" y="20" width="8" height="8" fill={ORANGE} />
      <rect x="92" y="70" width="10" height="10" fill={NAVY} />
      <g transform="translate(6 56) scale(0.55)"><Cloud x={0} y={10} /></g>
      <path d="M60 84S30 66 24 48c-5-14 4-28 18-28 8 0 14 5 18 11 4-6 10-11 18-11 14 0 23 14 18 28-6 18-36 36-36 36z" style={{ fill: LIKE }} stroke={NAVY} strokeWidth="3" />
      <path d="M38 40c2-6 6-9 11-9" fill="none" stroke={CREAM} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
