/** Per-viewer display preference only; never application data. */
export const THEME_COOKIE = "pc-theme";
export type ThemePreference = "light" | "dark" | "system";

export function parseTheme(value: string | undefined | null): ThemePreference {
  return value === "dark" || value === "system" ? value : "light";
}

/**
 * Runs before first paint so "system" resolves without a flash. Explicit
 * light/dark are already rendered on <html> by the server from the cookie.
 */
export const themeBootScript = `(function(){try{var d=document.documentElement;if(d.dataset.themePreference!=="system")return;var m=window.matchMedia("(prefers-color-scheme: dark)");var a=function(){d.dataset.theme=m.matches?"dark":"light"};a();m.addEventListener("change",a)}catch(e){}})();`;
