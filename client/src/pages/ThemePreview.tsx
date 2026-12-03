import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { api, type Theme } from "../api";
import { useSessionTheme } from "../theme";
import Landing from "./Landing";

/** Shows the landing page in a theme before its session goes live. */
export default function ThemePreview() {
  const { id } = useParams();
  const { setPreview } = useSessionTheme();
  const [theme, setTheme] = useState<Theme | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Theme>(`/themes/${id}`)
      .then((t) => {
        setTheme(t);
        setPreview(t);
      })
      .catch((e) => setError(e.message));
    return () => setPreview(null);
  }, [id, setPreview]);

  if (error) return <p className="p-8">{error}</p>;
  if (!theme) return null;

  return (
    <>
      <div className="sticky top-0 z-10 bg-accent px-4 py-2 text-center text-sm font-semibold text-accent-ink">
        Previewing theme: {theme.name}
      </div>
      <Landing />
    </>
  );
}
