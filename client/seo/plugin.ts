import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { CITY, FAQS, HERO, PAGES, ROUND_STEPS, SITE_NAME } from "../src/content/site";

/**
 * Search engines and link previews (WhatsApp, Instagram, X) read the HTML before any JavaScript runs,
 * and the app draws everything with JavaScript. So at build time this:
 * - fills index.html's head with the title, description, canonical link, preview tags and structured data;
 * - puts the home page's words inside <div id="root">, which React replaces the moment it starts;
 * - writes privacy.html and terms.html with their own titles, plus robots.txt and sitemap.xml.
 */

/** The public address. Vercel provides the production domain at build time, so a custom domain is picked up on its own. */
export function siteUrl(env = process.env) {
  const raw = env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://www.roundz.club");
  return raw.replace(/\/+$/, "");
}

const PUBLIC_PATHS = { home: "/", privacy: "/privacy", terms: "/terms" } as const;
type PublicPage = keyof typeof PUBLIC_PATHS;

/** Logged-in pages: no reason for search engines to crawl them. */
export const PRIVATE_PATHS = ["/room", "/matches", "/chat/", "/profile", "/admin", "/theme-preview/"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function headFor(page: PublicPage, base: string) {
  const { title, description } = PAGES[page];
  const url = `${base}${PUBLIC_PATHS[page]}`;
  const image = `${base}/og-image.png`;
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${SITE_NAME}: Write a letter. Then decide. Now in ${CITY}." />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ];
  if (page === "home") tags.push(`<script type="application/ld+json">${JSON.stringify(structuredData(base)).replace(/</g, "\\u003c")}</script>`);
  return tags.join("\n    ");
}

/** What Roundz is, for Google: the organisation, the site, and the FAQ (which must match the page word for word). */
export function structuredData(base: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${base}/#org`,
        name: SITE_NAME,
        url: `${base}/`,
        logo: `${base}/icon-512.png`,
        areaServed: { "@type": "City", name: CITY },
        address: { "@type": "PostalAddress", addressLocality: CITY, addressRegion: "Telangana", addressCountry: "IN" },
      },
      { "@type": "WebSite", "@id": `${base}/#site`, name: SITE_NAME, url: `${base}/`, inLanguage: "en-IN", publisher: { "@id": `${base}/#org` } },
      {
        "@type": "FAQPage",
        mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

const STATIC_STYLE = `<style>.seo-static{max-width:42rem;margin:0 auto;padding:4rem 1.5rem;font-family:Georgia,serif;color:#22303c;line-height:1.6}.seo-static h1{font-size:2.6rem;line-height:1.1;font-weight:400;margin:.5rem 0 1rem}.seo-static h2{font-size:1.4rem;font-weight:400;margin:2.2rem 0 .6rem}.seo-static p,.seo-static li,.seo-static dd{color:#4b5963}.seo-static small{font-family:monospace;letter-spacing:.12em;text-transform:uppercase;color:#5d6b75}.seo-static a{color:#2f5d7c}.seo-static dt{font-weight:600;margin-top:1rem}.seo-static dd{margin:0}</style>`;

/** Readable page text for crawlers, shown for a split second before the app takes over. */
export function bodyFor(page: PublicPage) {
  let inner: string;
  if (page === "home") {
    inner = [
      `<small>${esc(HERO.eyebrow)}</small>`,
      `<h1>${esc(HERO.headline)}</h1>`,
      `<p>${esc(HERO.intro)}</p>`,
      `<p><a href="/#join">Request an invitation</a></p>`,
      `<h2>How a round works</h2>`,
      `<ol>${ROUND_STEPS.map((s) => `<li><strong>${esc(s.title)}.</strong> ${esc(s.body)}</li>`).join("")}</ol>`,
      `<h2>Questions</h2>`,
      `<dl>${FAQS.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl>`,
      `<p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>`,
    ].join("");
  } else {
    const { title, description } = PAGES[page];
    inner = `<small>${SITE_NAME}</small><h1>${esc(title.replace(` · ${SITE_NAME}`, ""))}</h1><p>${esc(description)}</p><p><a href="/">${SITE_NAME} home</a></p>`;
  }
  return `${STATIC_STYLE}<main class="seo-static">${inner}</main>`;
}

export function robotsTxt(base: string) {
  return ["User-agent: *", "Allow: /", ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`), "", `Sitemap: ${base}/sitemap.xml`, ""].join("\n");
}

export function sitemapXml(base: string) {
  const urls = Object.values(PUBLIC_PATHS).map((p) => `  <url><loc>${base}${p}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

const HEAD_RE = /<!--seo:head-->[\s\S]*?<!--\/seo:head-->/;
const BODY_RE = /<!--seo:body-->[\s\S]*?<!--\/seo:body-->/;
const fill = (html: string, page: PublicPage, base: string) =>
  html
    .replace(HEAD_RE, `<!--seo:head-->\n    ${headFor(page, base)}\n    <!--/seo:head-->`)
    .replace(BODY_RE, `<!--seo:body-->${bodyFor(page)}<!--/seo:body-->`);

export function seo(): Plugin {
  const base = siteUrl();
  let outDir = "dist";
  return {
    name: "roundz-seo",
    configResolved(c) {
      outDir = join(c.root, c.build.outDir);
    },
    transformIndexHtml: (html) => fill(html, "home", base),
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt(base) });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemapXml(base) });
    },
    // The finished index.html (with the built script and style tags) becomes the base for the other public pages.
    closeBundle() {
      let html: string;
      try {
        html = readFileSync(join(outDir, "index.html"), "utf8");
      } catch {
        return;
      }
      for (const page of ["privacy", "terms"] as const) writeFileSync(join(outDir, `${page}.html`), fill(html, page, base));
    },
  };
}
