/**
 * Stationery: the visual vocabulary of the product.
 * Intros are letters, they travel in envelopes, rounds are stamps, and a mutual yes is a wax seal.
 */
import type { ReactNode } from "react";
import { motion } from "motion/react";
import { Heart } from "./Icons";

const paperEase = [0.3, 0.7, 0.2, 1] as const;

/** A pink wax seal pressed with a heart. The one place the love colour lives. */
export function WaxSeal({ size = 56, className = "", children, press = false }: { size?: number; className?: string; children?: ReactNode; press?: boolean }) {
  const body = (
    <span className={`wax ${className}`} style={{ width: size, height: size }} aria-hidden>
      {children ?? (
        <span className="relative z-[1] grid" style={{ width: size * 0.38, height: size * 0.38 }}>
          <Heart filled className="size-full drop-shadow-[0_-1px_0_rgb(0_0_0/0.25)]" />
        </span>
      )}
    </span>
  );
  if (!press) return body;
  // Pressed onto the page: drops from above, squashes, settles.
  return (
    <motion.span
      className="inline-grid"
      initial={{ scale: 2.6, opacity: 0, rotate: -25 }}
      animate={{ scale: [2.6, 0.86, 1.04, 1], opacity: 1, rotate: [-25, 4, -2, 0] }}
      transition={{ duration: 0.7, times: [0, 0.55, 0.8, 1], ease: "easeOut" }}
    >
      {body}
    </motion.span>
  );
}

/** A postage stamp with a perforated edge. Put a portrait, photo or number inside. */
export function Stamp({ children, className = "", rotate = 0, label }: { children: ReactNode; className?: string; rotate?: number; label?: string }) {
  return (
    <span className={`stamp relative ${className}`} style={{ rotate: `${rotate}deg` }}>
      <span className="block overflow-hidden rounded-[calc(var(--radius)*0.45)]">{children}</span>
      {label && <span className="absolute bottom-2 right-2 font-mono text-[9px] font-medium uppercase tracking-widest text-white mix-blend-difference">{label}</span>}
    </span>
  );
}

/** A round cancellation mark, inked in the week's colour, with wavy lines trailing off. */
export function Postmark({ top, middle, bottom, className = "", size = 84, waves = true }: { top: string; middle: string; bottom?: string; className?: string; size?: number; waves?: boolean }) {
  return (
    <span className={`inline-flex items-center text-accent ${className}`} style={{ opacity: 0.82 }} aria-hidden>
      <span className="postmark shrink-0" style={{ width: size, height: size }}>
        <span>
          <span className="block">{top}</span>
          <span className="my-0.5 block border-y border-current py-0.5 text-[0.7rem] font-medium">{middle}</span>
          {bottom && <span className="block">{bottom}</span>}
        </span>
      </span>
      {waves && (
        <svg width={size * 1.2} height={size * 0.5} viewBox="0 0 100 40" fill="none" stroke="currentColor" strokeWidth="1.6" className="-ml-1">
          {[8, 20, 32].map((y) => (
            <path key={y} d={`M0 ${y} q6.25 -6 12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0`} />
          ))}
        </svg>
      )}
    </span>
  );
}

/**
 * An envelope that can open: the flap folds back in 3D and the letter slides out.
 * `letter` is what's inside; `front` is written on the outside (address, stamp).
 */
export function Envelope({
  open = false,
  sealed = true,
  letter,
  front,
  className = "",
  tint = "var(--surface)",
}: {
  open?: boolean;
  sealed?: boolean;
  letter?: ReactNode;
  front?: ReactNode;
  className?: string;
  tint?: string;
}) {
  const paper = `color-mix(in srgb, ${tint} 92%, var(--text))`;
  return (
    <div className={`relative aspect-[8/5] [perspective:1200px] ${className}`}>
      {/* back of the envelope */}
      <div className="absolute inset-0 rounded-xl" style={{ background: paper, boxShadow: "var(--shadow-lift)" }} />
      {/* the letter */}
      {letter && (
        <motion.div
          className="absolute inset-x-[6%] top-[6%] bottom-[6%] z-[1]"
          initial={false}
          animate={{ y: open ? "-62%" : "0%" }}
          transition={{ duration: 0.8, ease: paperEase, delay: open ? 0.35 : 0 }}
        >
          {letter}
        </motion.div>
      )}
      {/* front pocket: the two side folds and the bottom fold */}
      <div
        className="absolute inset-0 z-[2] rounded-xl"
        style={{
          background: `linear-gradient(160deg, ${tint}, ${paper})`,
          backgroundImage: "var(--grain)",
          backgroundColor: tint,
          clipPath: "polygon(0 0, 50% 54%, 100% 0, 100% 100%, 0 100%)",
          boxShadow: "inset 0 -1px 0 rgb(0 0 0 / 0.05)",
        }}
      />
      <svg className="pointer-events-none absolute inset-0 z-[2] size-full" viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 0 L80 54 L160 0 M0 100 L62 42 M160 100 L98 42" stroke="rgb(0 0 0 / 0.08)" strokeWidth="0.6" fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      {front && <div className="absolute inset-0 z-[3]">{front}</div>}
      {/* the flap */}
      <motion.div
        className="absolute inset-x-0 top-0 h-[62%] origin-top [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateX: open ? 178 : 0, zIndex: open ? 0 : 4 }}
        transition={{ rotateX: { duration: 0.6, ease: paperEase }, zIndex: { delay: open ? 0.25 : 0.3 } }}
      >
        <div
          className="absolute inset-0 [backface-visibility:hidden]"
          style={{ background: tint, backgroundImage: "var(--grain)", clipPath: "polygon(0 0, 100% 0, 50% 100%)", filter: "drop-shadow(0 2px 2px rgb(0 0 0 / 0.08))" }}
        />
        <div className="absolute inset-0 [transform:rotateX(180deg)] [backface-visibility:hidden]" style={{ background: paper, clipPath: "polygon(0 0, 100% 0, 50% 100%)" }} />
        {sealed && (
          <motion.div
            className="absolute left-1/2 top-full -translate-x-1/2 -translate-y-1/2 [backface-visibility:hidden]"
            initial={false}
            animate={{ scale: open ? 0 : 1, opacity: open ? 0 : 1 }}
            transition={{ duration: 0.25 }}
          >
            <WaxSeal size={44} />
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}

/** A sheet of writing paper. `ruled` draws the lines. */
export function Letter({ children, className = "", ruled = false }: { children: ReactNode; className?: string; ruled?: boolean }) {
  return <div className={`${ruled ? "ruled" : "card"} relative rounded-xl shadow-[var(--shadow-soft)] ${className}`}>{children}</div>;
}
