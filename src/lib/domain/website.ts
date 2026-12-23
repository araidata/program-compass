/** A clean http(s) link, "" for blank input, or null when it is not a web address. */
export function normalizeWebsite(input: string): string | null {
  const text = input.trim();
  if (!text) return "";
  if (/\s/.test(text)) return null;
  // "host:port" is not a scheme; anything else before a colon is.
  const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text);
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (!/^[^.]+(\.[^.]+)+$/.test(url.hostname)) return null;
  return url.href.length > 500 ? null : url.href;
}

/** Host name for display, without "www."; blank when the link is unusable. */
export function websiteDomain(url: string) {
  const clean = normalizeWebsite(url);
  return clean ? new URL(clean).hostname.replace(/^www\./, "") : "";
}

/** Stable file key for a link's saved picture (FNV-1a, two 32-bit halves). */
export function websiteKey(url: string) {
  const half = (seed: number) => {
    let h = seed;
    for (let i = 0; i < url.length; i++)
      h = Math.imul(h ^ url.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, "0");
  };
  return half(0x811c9dc5) + half(0x9e3779b9);
}
