/** A small mounted print; falls back to the first initial. */
export function Avatar({ name, src, size = "size-12" }: { name: string; src?: string | null; size?: string }) {
  return (
    <span className={`${size} block shrink-0 rounded-[4px] bg-surface p-[3px] shadow-[var(--shadow-soft)] ring-1 ring-line`}>
      {src ? (
        <img src={src} alt="" className="size-full rounded-[2px] object-cover" />
      ) : (
        <span aria-hidden className="grid size-full place-items-center rounded-[2px] bg-tint font-display text-accent ring-2 ring-surface">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}
