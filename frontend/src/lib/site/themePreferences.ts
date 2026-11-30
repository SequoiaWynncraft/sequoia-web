import { CONFIGURED_DEFAULT_THEME } from "#lib/config/public.js";

export const THEME_COOKIE = "seq_theme";

export const THEME_MAX_AGE = 60 * 60 * 24 * 365;

export interface Theme {
  id: string;
  label: string;
  description: string;
  /** Homepage hero art, a filename under `static/assets/images/`. */
  heroImage: string;
  /**
   * Size the hero to the art's 16:9 shape, so a normal desktop window shows the
   * whole image (the page scrolls a little further) instead of cropping it to the
   * viewport. Narrow screens still crop the sides.
   */
  heroFullImage?: boolean;
  /** The art carries its own wordmark, so the homepage hides the gold title over it. */
  heroHideTitle?: boolean;
  /** Leave out the gold sparks that drift up over the homepage hero. */
  heroHideSparks?: boolean;
  /** Leave out the dark vignette that frames the homepage hero, so the art shows at full brightness. */
  heroHideVignette?: boolean;
  /** Let snow fall over the homepage hero. */
  heroSnow?: boolean;
  /** A narrower copy for phones, and the full image's width so the browser can choose. */
  heroSmall?: { src: string; width: number; fullWidth: number };
  /**
   * Figures cut out of the art, drawn over the bottom fade so they stay sharp to the
   * edge. Transparent everywhere else, at the same size as `heroImage` so they line up;
   * `small` matches `heroSmall`.
   */
  heroForeground?: { src: string; small?: string };
  /** A few hundred bytes of the art, inlined so the first paint already has its colours. */
  heroPreview?: string;
  /** Not offered to visitors yet; still usable as the configured default. */
  hidden?: boolean;
}

export const THEMES: readonly Theme[] = [
  {
    id: "gaz-purple",
    label: "Tna purple (classic)",
    description:
      "The original Sequoia look: near-black forest surfaces, enchanted gold, and Fruma at dusk.",
    heroImage: "fruma_banner.avif",
    heroSmall: { src: "fruma_banner-960.avif", width: 960, fullWidth: 1920 },
    heroPreview: "data:image/webp;base64,UklGRgQBAABXRUJQVlA4IPgAAABwBgCdASogABIAPu1mqk2ppaQiMAgBMB2JaAC32DAI7/wCHBXAOukUlGc11u+64EBKka2z0mkwmfK7V8QA/tzYdANiK3FBlJYm1KdSNrb7wLbmY0k7nrpeSPro8Kg39igGIvZuJw3IimIKaomWkGe6t+nCn+26hI+2yJzWygAGCRyMqlwJ0b3TpzTrtjlxha/JhPN8X02hbI4qIAwiqVVMOMG4RebNUXCX++QdJhEMKsNYMi3APk1/n9JpCDF125bLnP7TurOyC+fjqI7HIbP4Qywn9CILEL1JFXV43xiSWKLBkVobXxleylpFVvhAo/mNtYbm74QAAA==",
  },
  {
    id: "autumn",
    label: "Autumn",
    description:
      "Sunlit amber under a red maple canopy: warm umber surfaces, maple terracotta, and a misty horizon.",
    heroImage: "autumn_banner.avif",
    heroSmall: { src: "autumn_banner-600.avif", width: 600, fullWidth: 1200 },
    heroPreview: "data:image/webp;base64,UklGRiABAABXRUJQVlA4IBQBAAAwBwCdASogACUAPuVap02pJSOiNVv4ASAciWQAnTOBBvYj6J8jijRGFXt8xMYCSIPQDBfNOv4Dqdf+nEygw9NaKkAA/ujKfAhF/fulH3oWa7gXvVzOOmzO5lPN7V8O7TzzWW5qXWdiqE2wwW3XtwBMxlpyb+uqvU9AzmuNn9Wl+2Esb5uYqZKH9Vz1FeW1GYb7vRIVDnLqDwzvazU31tOk/L4kpPuNkZ2353BUP+6FsS1d/FUaFIJPN6iaAP0VuoBVtNgrUJnSpVgASxlLsKxD9qJqHXnDElQ9IS6kUMizVpifZOQiTHgWDh/+OPiA87Fz8cop626+8f22HWWPYML3jXnh5YaG6hx163jU121XzcJEwAA=",
    hidden: true,
  },
  {
    id: "winter",
    label: "Winter",
    description:
      "Christmas night at the guild tree: the classic midnight palette under string lights and fresh snow.",
    heroImage: "winter_scene.avif",
    heroSmall: { src: "winter_scene-1280.avif", width: 1280, fullWidth: 2000 },
    heroForeground: { src: "winter_figures.avif", small: "winter_figures-1280.avif" },
    heroPreview: "data:image/webp;base64,UklGRvIAAABXRUJQVlA4IOYAAABQBgCdASogABIAPu1qr1AppaSiqAqpMB2JYwCACJXd/21VugA2bDNgBRY214QETgiaveo+1T/63M5LAAD+9CzPBz9urc9k99fZE8uANJUArSZ4OaE6T/y6Gy40f5iOLdQN92et/bcuyqfV5UIXSCXFoSxH3h1VsCg1Tdavi2rWb8BkinC3JE2klITZUSrIwoT4mJXQ+hKH5NH1NVdq/wBBaMCFIa5IrXYupRNHheNPh8jOPAhn4VIz53ISn5yHhr/JUIEuF4TXuJe+I33eCvUxVjVR7JBQCVtDbdllOk8PfiLil3qgAA==",
    heroFullImage: true,
    heroHideTitle: true,
    heroHideSparks: true,
    heroHideVignette: true,
    heroSnow: true,
    hidden: true,
  },
];

export const FALLBACK_THEME_ID = "gaz-purple";

export const DEFAULT_THEME_ID = THEMES.some((theme) => theme.id === CONFIGURED_DEFAULT_THEME)
  ? CONFIGURED_DEFAULT_THEME
  : FALLBACK_THEME_ID;

export const SELECTABLE_THEMES: readonly Theme[] = THEMES.filter(
  (theme) => !theme.hidden || theme.id === DEFAULT_THEME_ID,
);

/**
 * Read the cookie into a theme id. An unknown value - a forged cookie, or a
 * theme that has since been retired or hidden - falls back to the default.
 */
export function parseThemeId(raw: string | null | undefined): string {
  const id = raw?.trim();
  return SELECTABLE_THEMES.some((theme) => theme.id === id) ? (id as string) : DEFAULT_THEME_ID;
}

/** The theme for an id, falling back to the default so callers never handle a miss. */
export function themeById(id: string | null | undefined): Theme {
  const wanted = parseThemeId(id);
  return (
    THEMES.find((theme) => theme.id === wanted) ??
    (THEMES.find((theme) => theme.id === FALLBACK_THEME_ID) as Theme)
  );
}
