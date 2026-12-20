import { describe, expect, it } from "vitest";

import { chartShade, contrast, readableTheme, themeVars, toRgb } from "#lib/events/theme.js";
import type { EventTheme } from "#lib/events/types.js";
import { SKY_PRESETS } from "#lib/posts/editor/draft.svelte.js";

const SAVIOUR: EventTheme = {
  sky: ["#5a1410", "#7a2a04"],
  accent: "#ed9338",
  accentSecondary: "#cc4031",
  star: "#f5c542",
};

const NIGHT_AND_LIGHT: EventTheme = {
  sky: ["#0e0f22", "#1c1a3c"],
  accent: "#f5c542",
  accentSecondary: "#ffe7a3",
  star: "#fde7a0",
};

const WHITE = toRgb("#ffffff");

function mutedText(ground: string): number {
  const [r, g, b] = toRgb(ground);
  const lift = (channel: number) => Math.round(channel + (255 - channel) * 0.58);
  return contrast([lift(r), lift(g), lift(b)], [r, g, b]);
}

describe("readableTheme", () => {
  it("leaves every preset and the night-and-light sky as picked", () => {
    for (const preset of SKY_PRESETS) expect(readableTheme(preset.theme)).toEqual(preset.theme);
    expect(readableTheme(NIGHT_AND_LIGHT)).toEqual(NIGHT_AND_LIGHT);
  });

  it("calms a dark but saturated sky without changing its hue family", () => {
    const saturated: EventTheme = { ...SAVIOUR, sky: ["#4c110e", "#471802"] };
    const shown = readableTheme(saturated);
    for (const [picked, drawn] of [[saturated.sky[0], shown.sky[0]], [saturated.sky[1], shown.sky[1]]]) {
      const [pr, pg, pb] = toRgb(picked);
      const [dr, dg, db] = toRgb(drawn);
      expect(dr - Math.max(dg, db)).toBeLessThan(pr - Math.max(pg, pb));
      expect(dr).toBeGreaterThanOrEqual(Math.max(dg, db));
    }
  });

  it("darkens a bright sky and lifts accents until text reads at 4.5:1", () => {
    const shown = readableTheme(SAVIOUR);
    expect(shown.sky[1]).not.toBe(SAVIOUR.sky[1]);
    for (const stop of shown.sky) {
      expect(mutedText(stop)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(toRgb(shown.accent), toRgb(stop))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(toRgb(shown.accentSecondary), toRgb(stop))).toBeGreaterThanOrEqual(4.5);
    }
    expect(shown.star).toBe(SAVIOUR.star);
  });

  it("turns a white sky into a night sky", () => {
    const shown = readableTheme({ ...SAVIOUR, sky: ["#ffffff", "#ffeeee"], accent: "#ffff00" });
    for (const stop of shown.sky) expect(contrast(WHITE, toRgb(stop))).toBeGreaterThan(12);
  });

  it("always draws whole hex colours", () => {
    const shown = readableTheme({
      sky: ["#491539", "#9ccb45"],
      accent: "#d23acc",
      accentSecondary: "#8f60b9",
      star: "#ffffff",
    });
    for (const colour of [...shown.sky, shown.accent, shown.accentSecondary]) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("is stable when applied again", () => {
    const once = readableTheme(SAVIOUR);
    expect(readableTheme(once)).toEqual(once);
  });

  it("passes half-typed colours through untouched", () => {
    const typing = { ...SAVIOUR, accent: "#ed9" };
    expect(readableTheme(typing)).toBe(typing);
  });

  it("shades chart bars at 3:1 on every sky, keeping a dim shade where it already reads", () => {
    for (const theme of [SAVIOUR, NIGHT_AND_LIGHT, ...SKY_PRESETS.map((preset) => preset.theme)]) {
      const shown = readableTheme(theme);
      const bar = toRgb(chartShade(shown));
      for (const stop of shown.sky) expect(contrast(bar, toRgb(stop))).toBeGreaterThanOrEqual(3);
      expect(contrast(bar, toRgb(shown.sky[1]))).toBeLessThan(contrast(toRgb(shown.accent), toRgb(shown.sky[1])));
    }
  });

  it("draws the readable colours", () => {
    const shown = readableTheme(SAVIOUR);
    expect(themeVars(SAVIOUR)).toContain(`--ev-sky-1:${shown.sky[1]}`);
    expect(themeVars(SAVIOUR)).toContain(`--ev-accent-2:${shown.accentSecondary}`);
  });
});
