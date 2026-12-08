import { useState } from "react";
import { placeLead, type Place } from "../api";

/**
 * A photo card like dating apps use: tap the left or right side to move between photos,
 * with progress bars at the top and the name over a soft gradient.
 */
export function PhotoGallery({
  photos, name, age, bio, place, distance, children,
}: {
  photos: string[];
  name: string;
  /** Shown after the name, "Meera, 24". */
  age?: number | null;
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
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-theme bg-tint">
      {current ? (
        <img key={current} src={current} alt={`${name}, photo ${i + 1} of ${count}`} draggable={false} className="size-full select-none object-cover" />
      ) : (
        <div className="grid size-full place-items-center font-display text-7xl text-accent/40">{name.slice(0, 1)}</div>
      )}

      {count > 1 && (
        <>
          <div className="absolute inset-x-3 top-3 flex gap-1.5" aria-hidden>
            {photos.map((p, n) => (
              <span key={p} className={`h-1 flex-1 rounded-full ${n === i ? "bg-white" : "bg-white/45"}`} />
            ))}
          </div>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() => setI((v) => Math.max(0, v - 1))}
            className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize"
          />
          <button
            type="button"
            aria-label="Next photo"
            onClick={() => setI((v) => Math.min(count - 1, v + 1))}
            className="absolute inset-y-0 right-0 w-1/3 cursor-e-resize"
          />
        </>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent px-5 pb-5 pt-20 text-white">
        <p className="font-display text-3xl">
          {name}
          {age != null && <span className="font-normal text-white/85">, {age}</span>}
        </p>
        {children}
      </div>
    </div>
    {(place || distance) && (
      <div className="flex flex-wrap gap-1.5 px-2 pt-3">
        {place && (
          <span className="rounded-[3px] border border-line px-2 py-1 text-xs">
            <span className="text-muted">{placeLead[place.kind]}</span> <span className="font-semibold">{place.name}</span>
          </span>
        )}
        {distance && <span className="rounded-[3px] border border-line px-2 py-1 text-xs text-muted">{distance}</span>}
      </div>
    )}
    {bio && (
      <div className="px-2 pt-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">About {name}</p>
        <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed">{bio}</p>
      </div>
    )}
    </div>
  );
}
