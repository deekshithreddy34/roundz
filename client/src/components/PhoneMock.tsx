import { Portrait, Ring, Twinkle } from "./Art";
import { Close, Heart } from "./Icons";

/** Hero illustration: a fanned stack of profile cards with floating stickers. Illustrated people only. */
export function HeroCollage() {
  return (
    <div className="relative mx-auto aspect-[5/6] w-full max-w-[460px]" aria-hidden>
      {/* soft halo */}
      <div className="absolute inset-[8%] rounded-full bg-grad opacity-20 blur-3xl" />

      {/* back cards */}
      <div className="absolute left-[2%] top-[12%] w-[46%] -rotate-[9deg] overflow-hidden rounded-[28px] shadow-[var(--shadow-lift)] ring-4 ring-surface">
        <Portrait seed={4} className="aspect-[4/5] w-full" />
      </div>
      <div className="absolute right-[2%] top-[8%] w-[46%] rotate-[8deg] overflow-hidden rounded-[28px] shadow-[var(--shadow-lift)] ring-4 ring-surface">
        <Portrait seed={7} className="aspect-[4/5] w-full" />
      </div>

      {/* front card */}
      <div className="absolute left-1/2 top-[4%] w-[62%] -translate-x-1/2 rounded-[32px] bg-surface p-2 shadow-[var(--shadow-lift)]">
        <div className="relative overflow-hidden rounded-[26px]">
          <Portrait seed={1} className="aspect-[4/5] w-full" />
          <div className="absolute inset-x-3 top-3 flex gap-1">
            <span className="h-1 flex-1 rounded-full bg-white" />
            <span className="h-1 flex-1 rounded-full bg-white/50" />
            <span className="h-1 flex-1 rounded-full bg-white/50" />
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 via-black/25 to-transparent p-4 pt-16 text-white">
            <p className="font-display text-2xl">Ananya</p>
            <p className="mt-1 text-[11px] leading-snug text-white/90">“Weekend baker, weekday overthinker. Tell me your comfort movie.”</p>
          </div>
        </div>
        <div className="flex items-center justify-center gap-4 pb-1 pt-3">
          <span className="grid size-11 place-items-center rounded-full bg-surface text-pass shadow-[var(--shadow-soft)] ring-1 ring-line">
            <Close className="size-5" />
          </span>
          <span className="bg-love grid size-14 place-items-center rounded-full text-white shadow-[var(--shadow-love)]">
            <Heart className="size-6" filled />
          </span>
        </div>
      </div>

      {/* stickers */}
      <div className="sticker animate-float absolute -left-1 top-[3%] [--r:-4deg] sm:-left-8 sm:top-[20%]">
        <Ring value={0.4} size={34} stroke={4}>
          <span className="text-[9px] font-bold tabular-nums">0:24</span>
        </Ring>
        Decide privately
      </div>
      <div className="sticker animate-float absolute -right-1 top-[60%] [--r:5deg] sm:top-[34%] [animation-delay:1.4s] sm:-right-8">
        Letters open together
      </div>
      <div className="sticker animate-float absolute bottom-[3%] left-1/2 -translate-x-1/2 [animation-delay:0.7s]">
        <span className="flex -space-x-2">
          <span className="size-7 overflow-hidden rounded-full ring-2 ring-surface">
            <Portrait seed={1} round className="size-full" />
          </span>
          <span className="size-7 overflow-hidden rounded-full ring-2 ring-surface">
            <Portrait seed={12} round className="size-full" />
          </span>
        </span>
        It's mutual.
        <Heart className="size-4 text-like" filled />
      </div>

      <Twinkle className="absolute right-[18%] top-0 size-6 text-accent-2" />
      <Twinkle className="absolute bottom-[22%] left-[8%] size-4 text-accent" />
      <Twinkle className="absolute bottom-[14%] right-[10%] size-5 text-[#f0b54a]" />
    </div>
  );
}
