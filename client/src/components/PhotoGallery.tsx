import { useState } from "react";
import { motion } from "motion/react";
import { placeLead, type Place } from "../api";

/**
 * A full-bleed photo card like the best dating apps: tap the left or right side to move between
 * photos, story-style progress bars on top, and the name with glass chips over a deep gradient.
 */
export function PhotoGallery({
  photos, name, bio, place, distance, children,
}: {
  photos: string[];
  name: string;
  bio?: string | null;
  place?: Place | null;
  distance?: string | null;
  children?: React.ReactNode;
}) {
  const [i, setI] = useState(0);
  const count = photos.length;
  const current = photos[Math.min(i, count - 1)];

  return (
    <div>
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-theme bg-tint shadow-[var(--shadow-lift)]">
        {current ? (
            <motion.img
              key={current}
              src={current}
              alt={`${name}, photo ${i + 1} of ${count}`}
              draggable={false}
              initial={{ opacity: 0.4, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 size-full select-none object-cover"
            />
          ) : (
            <div className="bg-love grid size-full place-items-center font-display text-8xl text-white/90">{name.slice(0, 1)}</div>
          )}

        {count > 1 && (
          <>
            <div className="absolute inset-x-3 top-3 flex gap-1.5" aria-hidden>
              {photos.map((p, n) => (
                <span key={p} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30 backdrop-blur">
                  <motion.span className="block h-full rounded-full bg-white" initial={false} animate={{ width: n <= i ? "100%" : "0%" }} transition={{ duration: 0.35 }} />
                </span>
              ))}
            </div>
            <button type="button" aria-label="Previous photo" onClick={() => setI((v) => Math.max(0, v - 1))} className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize" />
            <button type="button" aria-label="Next photo" onClick={() => setI((v) => Math.min(count - 1, v + 1))} className="absolute inset-y-0 right-0 w-1/3 cursor-e-resize" />
          </>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-5 pb-5 pt-24 text-white">
          <p className="text-[2rem] font-bold leading-none tracking-tight">{name}</p>
          {(place || distance) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {place && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs backdrop-blur-md">
                  <span className="text-white/75">{placeLead[place.kind]}</span> <span className="font-semibold">{place.name}</span>
                </span>
              )}
              {distance && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs backdrop-blur-md">
                  <span className="size-1.5 rounded-full bg-[var(--glow-2)] shadow-[0_0_8px_var(--glow-2)]" aria-hidden />
                  {distance}
                </span>
              )}
            </div>
          )}
          {children}
        </div>
      </div>
      {bio && (
        <div className="px-2 pt-4">
          <p className="eyebrow">About {name}</p>
          <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{bio}</p>
        </div>
      )}
    </div>
  );
}
