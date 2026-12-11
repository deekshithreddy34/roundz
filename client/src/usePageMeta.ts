import { useEffect } from "react";
import { PAGES } from "./content/site";

/** Sets the tab title (and description, where the page has one) while a page is open. */
export function usePageMeta(page: keyof typeof PAGES) {
  useEffect(() => {
    const meta: { title: string; description?: string } = PAGES[page];
    document.title = meta.title;
    if (meta.description) document.querySelector('meta[name="description"]')?.setAttribute("content", meta.description);
  }, [page]);
}
