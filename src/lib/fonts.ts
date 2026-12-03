/**
 * Proxima Nova is licensed through Adobe Fonts, which serves it only from
 * its own servers: a web project's stylesheet at use.typekit.net. Until it
 * loads (or offline, or with no project set) the system font shows.
 */

/** The stylesheet for an Adobe Fonts web project, or null for an ID that can't be one. */
export function adobeFontsUrl(project: string | undefined): string | null {
  if (!project || !/^[a-z0-9]{5,12}$/.test(project)) return null;
  return `https://use.typekit.net/${project}.css`;
}

/** Adds the project's stylesheet to the page once. */
export function loadAdobeFonts(project: string | undefined, doc: Document = document): boolean {
  const href = adobeFontsUrl(project);
  if (!href || doc.querySelector(`link[href="${href}"]`)) return false;
  for (const origin of ["https://use.typekit.net", "https://p.typekit.net"]) {
    const pre = doc.createElement("link");
    pre.rel = "preconnect";
    pre.href = origin;
    pre.crossOrigin = "anonymous";
    doc.head.append(pre);
  }
  const link = doc.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  doc.head.append(link);
  return true;
}
