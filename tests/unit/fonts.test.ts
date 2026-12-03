import { describe, expect, it } from "vitest";
import { adobeFontsUrl, loadAdobeFonts } from "@/lib/fonts";

/** Just enough of a document for the loader. */
function fakeDocument() {
  const links: { rel: string; href: string; crossOrigin?: string }[] = [];
  const doc = {
    head: { append: (l: (typeof links)[number]) => links.push(l) },
    createElement: () => ({ rel: "", href: "" }),
    querySelector: (sel: string) => links.find((l) => sel === `link[href="${l.href}"]`) ?? null,
  };
  return { doc: doc as unknown as Document, links };
}

describe("adobeFontsUrl", () => {
  it("is the project's stylesheet", () => {
    expect(adobeFontsUrl("abc1def")).toBe("https://use.typekit.net/abc1def.css");
  });
  it.each([undefined, "", "ABC1DEF", "abc", "abc1def/../x", "a".repeat(13)])("is null for %s", (id) => {
    expect(adobeFontsUrl(id)).toBeNull();
  });
});

describe("loadAdobeFonts", () => {
  it("adds the stylesheet once, after connecting early to Adobe's servers", () => {
    const { doc, links } = fakeDocument();
    expect(loadAdobeFonts("abc1def", doc)).toBe(true);
    expect(links.map((l) => [l.rel, l.href])).toEqual([
      ["preconnect", "https://use.typekit.net"],
      ["preconnect", "https://p.typekit.net"],
      ["stylesheet", "https://use.typekit.net/abc1def.css"],
    ]);
    expect(loadAdobeFonts("abc1def", doc)).toBe(false);
    expect(links).toHaveLength(3);
  });

  it("does nothing without a project", () => {
    const { doc, links } = fakeDocument();
    expect(loadAdobeFonts(undefined, doc)).toBe(false);
    expect(links).toHaveLength(0);
  });
});
