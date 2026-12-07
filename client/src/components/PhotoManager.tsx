import { useRef, useState } from "react";
import { motion } from "motion/react";
import { api, uploadPhoto, type Photo } from "../api";
import { shrinkForUpload } from "../lib/image";
import { Camera, Check, Close, Lock, Plus } from "./Icons";

const SLOTS = 3;

const tips = [
  "Recent photos of just you, face clearly visible",
  "Good natural light, in focus",
  "No group shots, sunglasses or heavy filters",
];

/** Three photo slots. Upload, remove, and choose the main photo. */
export function PhotoManager({ photos, onChange }: { photos: Photo[]; onChange: (photos: Photo[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      onChange(await uploadPhoto(await shrinkForUpload(file)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    setError(null);
    try {
      onChange((await api<{ photos: Photo[] }>(`/me/photos/${id}`, { method: "DELETE" })).photos);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function makeMain(id: string) {
    setBusyId(id);
    try {
      const ids = [id, ...photos.filter((p) => p.id !== id).map((p) => p.id)];
      onChange((await api<{ photos: Photo[] }>("/me/photos/order", { method: "PUT", body: { ids } })).photos);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const count = photos.length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-bold">
          {count} of {SLOTS} added
        </p>
        <div className="flex w-28 gap-1" aria-hidden>
          {Array.from({ length: SLOTS }, (_, i) => (
            <span key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-line">
              <motion.span className="bg-grad absolute inset-0 origin-left" initial={false} animate={{ scaleX: i < count ? 1 : 0 }} transition={{ type: "spring", stiffness: 200, damping: 22 }} />
            </span>
          ))}
        </div>
      </div>

      {/* Main photo large on the left, two smaller on the right. */}
      <div className="grid grid-cols-3 grid-rows-2 gap-2.5">
        {Array.from({ length: SLOTS }, (_, i) => {
          const photo = photos[i];
          const main = i === 0;
          const place = main ? "col-span-2 row-span-2" : "";
          if (photo) {
            return (
              <motion.div
                layout
                key={photo.id}
                initial={{ opacity: 0, scale: 0.6, rotate: -6 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                whileHover={{ scale: 1.02 }}
                className={`group relative overflow-hidden rounded-[20px] bg-tint shadow-[var(--shadow-soft)] ${place} ${main ? "aspect-[4/5]" : ""}`}>
                <img src={photo.url} alt={`Your photo ${i + 1}`} className="absolute inset-0 size-full object-cover" />
                {main ? (
                  <span className="glass absolute bottom-2.5 left-2.5 rounded-full px-2.5 py-1 text-[11px] font-bold text-ink">★ Main photo</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => makeMain(photo.id)}
                    disabled={busyId !== null}
                    className="glass absolute inset-x-1.5 bottom-1.5 rounded-full py-1 text-[11px] font-bold text-ink transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                  >
                    Make main
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => remove(photo.id)}
                  disabled={busyId !== null}
                  aria-label={`Remove photo ${i + 1}`}
                  className="glass absolute right-2 top-2 grid size-7 place-items-center rounded-full text-ink shadow transition hover:scale-105"
                >
                  <Close className="size-3.5" />
                </button>
                {busyId === photo.id && <div className="absolute inset-0 bg-surface/50" />}
              </motion.div>
            );
          }
          const next = i === count;
          return (
            <motion.button
              layout
              key={`empty-${i}`}
              whileHover={next ? { scale: 1.02 } : undefined}
              whileTap={next ? { scale: 0.97 } : undefined}
              type="button"
              disabled={!next || uploading}
              onClick={() => input.current?.click()}
              className={`relative grid place-items-center rounded-[20px] border-2 border-dashed text-center transition ${place} ${main ? "aspect-[4/5]" : ""} ${
                next ? "border-accent/45 bg-tint text-accent hover:border-accent hover:bg-pastel-1/50" : "border-line bg-surface/50 text-muted/60"
              }`}
            >
              {uploading && next ? (
                <span className="size-7 animate-spin rounded-full border-[3px] border-accent border-t-transparent" aria-label="Uploading" />
              ) : (
                <span className="flex flex-col items-center gap-2 px-2 text-xs font-bold">
                  <motion.span
                    animate={next ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                    transition={next ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" } : undefined}
                    className={`grid place-items-center rounded-[4px] ${next ? "bg-grad text-white shadow-[var(--shadow-accent)]" : "bg-line"} ${main ? "size-12" : "size-9"}`}
                  >
                    {main ? <Camera className="size-5" /> : <Plus className="size-4" />}
                  </motion.span>
                  {main ? "Add your main photo" : "Add photo"}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onFile} tabIndex={-1} aria-hidden />

      {error && (
        <p role="alert" className="rounded-soft bg-tint px-4 py-3 text-sm font-medium text-accent">
          {error}
        </p>
      )}

      <div className="rounded-soft bg-pastel-3/50 p-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider">What gets approved</p>
        <ul className="space-y-1.5 text-sm">
          {tips.map((t) => (
            <li key={t} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-[#2f7a4f]" />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted">
        <Lock className="size-3.5 shrink-0" /> Only the person in your round, and people you match with, can see your photos.
      </p>
    </div>
  );
}
