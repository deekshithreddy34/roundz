import { describe, expect, it } from "vitest";
import { bodyFor, headFor, robotsTxt, siteUrl, sitemapXml, structuredData } from "../seo/plugin";
import { FAQS, HERO } from "../src/content/site";

const base = "https://roundz.example";

describe("what search engines and link previews read", () => {
  it("uses Vercel's production domain, so a custom domain is picked up without a code change", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "roundz.in" })).toBe("https://roundz.in");
    expect(siteUrl({ SITE_URL: "https://www.roundz.in/" })).toBe("https://www.roundz.in");
    expect(siteUrl({})).toBe("https://www.roundz.club");
  });

  it("gives the home page a Hyderabad title, canonical link and a full-size share image", () => {
    const head = headFor("home", base);
    expect(head).toContain("<title>Roundz – slow dating in Hyderabad, one evening a week</title>");
    expect(head).toContain(`<link rel="canonical" href="${base}/" />`);
    expect(head).toContain(`<meta property="og:image" content="${base}/og-image.png" />`);
    expect(head).toContain(`<meta name="twitter:card" content="summary_large_image" />`);
    expect(head).toContain("application/ld+json");
  });

  it("gives Privacy and Terms their own title and canonical link, without the home page's FAQ data", () => {
    const head = headFor("privacy", base);
    expect(head).toContain("<title>Privacy · Roundz</title>");
    expect(head).toContain(`<link rel="canonical" href="${base}/privacy" />`);
    expect(head).not.toContain("application/ld+json");
  });

  it("describes Roundz as a Hyderabad organisation, with FAQ answers that match the page", () => {
    const graph = structuredData(base)["@graph"] as Record<string, any>[];
    const org = graph.find((n) => n["@type"] === "Organization")!;
    expect(org.areaServed.name).toBe("Hyderabad");
    const faq = graph.find((n) => n["@type"] === "FAQPage")!;
    expect(faq.mainEntity).toHaveLength(FAQS.length);
    expect(faq.mainEntity[0].acceptedAnswer.text).toBe(FAQS[0]!.a);
  });

  it("puts the home page's words in the HTML itself, escaped", () => {
    const body = bodyFor("home");
    expect(body).toContain(`<h1>${HERO.headline}</h1>`);
    for (const f of FAQS) expect(body).toContain(f.q);
    expect(body).not.toMatch(/<script/);
  });

  it("keeps crawlers out of the logged-in pages and points them at the sitemap", () => {
    const robots = robotsTxt(base);
    for (const p of ["/room", "/matches", "/chat/", "/profile", "/admin"]) expect(robots).toContain(`Disallow: ${p}`);
    expect(robots).toContain(`Sitemap: ${base}/sitemap.xml`);
    const map = sitemapXml(base);
    expect(map.match(/<loc>/g)).toHaveLength(3);
    expect(map).toContain(`<loc>${base}/privacy</loc>`);
  });
});
