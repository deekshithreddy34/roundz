import { Link } from "react-router";
import { usePageMeta } from "../usePageMeta";
import { useAuth } from "../auth";
import { NavBar } from "../components/NavBar";
import { PhotoManager } from "../components/PhotoManager";
import { PhotoGallery } from "../components/PhotoGallery";
import { Portrait } from "../components/Art";
import { BioEditor } from "../components/BioEditor";
import { DeleteAccount } from "../components/DeleteAccount";
import { BlockedList } from "../components/BlockedList";
import { PlaceEditor } from "../components/PlaceEditor";
import { LocationEditor } from "../components/LocationEditor";

const labels: Record<string, string> = {
  WOMAN: "Woman",
  MAN: "Man",
  NON_BINARY: "Non-binary",
  WOMEN: "Women",
  MEN: "Men",
  EVERYONE: "Everyone",
};
const statusText: Record<string, string> = {
  APPROVED: "Approved member",
  PENDING: "In review",
  CHANGES_REQUESTED: "Photos need an update",
  REJECTED: "Not approved",
};

export default function Profile() {
  usePageMeta("profile");
  const { me, loading, refresh, logout } = useAuth();
  if (loading) return null;
  if (!me) {
    return (
      <div className="page-glow min-h-screen">
        <NavBar />
        <div className="card mx-auto mt-16 max-w-sm space-y-4 p-8 text-center">
          <h1 className="font-display text-3xl">Sign in first</h1>
          <Link to="/#join" className="btn-primary w-full">
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

  const name = me.firstName ?? "You";

  return (
    <div className="page-glow min-h-screen pb-28 md:pb-16">
      <NavBar />
      <main className="mx-auto max-w-5xl px-5 pt-8 sm:px-8">
        <div className="mb-8 space-y-1">
          <p className="eyebrow">Your profile</p>
          <h1 className="font-display text-5xl tracking-tight">{name}</h1>
          {me.username && <p className="font-mono text-sm text-muted">@{me.username}</p>}
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          {/* Preview */}
          <section className="space-y-4 lg:sticky lg:top-28">
            <p className="text-sm font-bold text-muted">How your round partner sees you</p>
            <div className="card p-2 shadow-[var(--shadow-lift)]">
              {me.photos.length > 0 ? (
                <PhotoGallery photos={me.photos.map((p) => p.url)} name={name} age={me.age} bio={me.bio} place={me.place}>
                  <p className="mt-1 text-sm text-white/85">Tap the sides to flip through</p>
                </PhotoGallery>
              ) : (
                <div className="relative overflow-hidden rounded-theme">
                  <Portrait seed={3} className="aspect-[4/5] w-full opacity-40" />
                  <p className="absolute inset-0 grid place-items-center p-8 text-center font-semibold text-muted">Add a photo to see your preview</p>
                </div>
              )}
            </div>
          </section>

          {/* Editing */}
          <section className="space-y-6">
            <div className="card p-6 sm:p-8">
              <h2 className="mb-5 font-display text-2xl">Photos</h2>
              <PhotoManager photos={me.photos} onChange={() => refresh()} />
              {me.status === "APPROVED" && me.photos.length < 3 && (
                <p className="mt-4 rounded-soft bg-pastel-2 p-4 text-sm font-medium">You need 3 photos to join a room.</p>
              )}
            </div>

            <div className="card p-6 sm:p-8">
              <h2 className="mb-5 font-display text-2xl">Bio</h2>
              <BioEditor bio={me.bio} onSaved={() => refresh()} />
            </div>

            <div className="card p-6 sm:p-8">
              <h2 className="mb-1 font-display text-2xl">Where you spend your days</h2>
              <p className="mb-5 text-sm text-muted">People from the same place are paired with you first.</p>
              <PlaceEditor place={me.place} onSaved={() => refresh()} />
            </div>

            <div className="card p-6 sm:p-8">
              <h2 className="mb-1 font-display text-2xl">Location</h2>
              <p className="mb-5 text-sm text-muted">Used to pair you with people nearby. Nobody sees where you are, only a rough distance like "under 5 km away".</p>
              <LocationEditor savedAt={me.locationAt} onSaved={() => refresh()} />
            </div>

            {me.status === "APPROVED" && (
              <div className="card p-6 sm:p-8">
                <h2 className="mb-1 font-display text-2xl">Blocked</h2>
                <p className="mb-3 text-sm text-muted">Unblocking lets you be paired again, and reopens a chat you had.</p>
                <BlockedList />
              </div>
            )}

            <div className="card divide-y divide-line p-0">
              {[
                ["Status", statusText[me.status] ?? me.status],
                ["I am a", me.gender ? labels[me.gender] : "—"],
                ["I'd like to meet", me.interestedIn ? labels[me.interestedIn] : "—"],
                ["Signed in as", me.email],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 px-6 py-4 text-sm">
                  <span className="text-muted">{k}</span>
                  <span className="truncate font-semibold">{v}</span>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4">
                <button onClick={logout} className="text-sm font-semibold text-accent hover:underline">
                  Sign out
                </button>
                <Link to="/privacy" className="text-sm text-muted hover:underline">Privacy</Link>
                <Link to="/terms" className="text-sm text-muted hover:underline">Terms</Link>
              </div>
              <div className="px-6 py-4">
                <DeleteAccount />
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
