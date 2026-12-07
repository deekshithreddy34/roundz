import { useEffect, useState } from "react";
import { RollingNumber } from "./motion";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

/** Big flip-clock style countdown to a session, or a "Live now" badge while it runs. */
export function Countdown({ startsAt, endsAt, size = "md" }: { startsAt: string; endsAt: string; size?: "md" | "lg" }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();

  if (now >= start && now < end) {
    return (
      <p className="inline-flex items-center gap-2.5 rounded-[4px] border border-accent/40 bg-tint px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-accent" role="status">
        <span className="relative grid size-2.5 place-items-center">
          <span className="animate-radar absolute inset-0 rounded-full bg-accent" />
          <span className="relative size-2.5 rounded-full bg-accent" />
        </span>
        Live now
      </p>
    );
  }

  const p = parts(start - now);
  const cells: [number, string][] = [
    [p.days, "Days"],
    [p.hours, "Hours"],
    [p.minutes, "Mins"],
    [p.seconds, "Secs"],
  ];
  const big = size === "lg";

  return (
    <div className="flex items-start gap-1.5 sm:gap-2" aria-label="Time until the next session" role="timer">
      {cells.map(([value, label], i) => (
        <div key={label} className="flex items-start gap-1.5 sm:gap-2">
          <div className="text-center">
            <div
              className={`card grid place-items-center font-display tabular-nums shadow-[var(--shadow-soft)] ring-1 ring-line ${
                big ? "h-20 w-[4.5rem] text-4xl sm:h-24 sm:w-20 sm:text-5xl" : "h-14 w-14 text-2xl sm:h-16 sm:w-16 sm:text-3xl"
              }`}
            >
              <RollingNumber value={String(value).padStart(2, "0")} />
            </div>
            <div className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">{label}</div>
          </div>
          {i < cells.length - 1 && <span className={`font-display text-muted/40 ${big ? "pt-5 text-3xl sm:pt-6" : "pt-3 text-xl sm:pt-4"}`}>:</span>}
        </div>
      ))}
    </div>
  );
}
