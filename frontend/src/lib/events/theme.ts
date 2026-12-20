import type { EventTheme } from "./types";

type Rgb = readonly [number, number, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const SITE_ABYSS: Rgb = [21, 15, 13];
const BODY_ALPHA = 0.8;
const MUTED_ALPHA = 0.58;
const GLOW = 0.11;
const TEXT_CONTRAST = 4.5;
const MARK_CONTRAST = 3;
const CHART_SHADE = 0.45;
const NIGHT_SKY = 0.02;
const CALM_SKY = 0.065;
const HEX = /^#[0-9a-f]{6}$/i;

export function themeVars(theme: EventTheme): string {
  const shown = readableTheme(theme);
  return [
    `--ev-sky-0:${shown.sky[0]}`,
    `--ev-sky-1:${shown.sky[1]}`,
    `--ev-accent:${shown.accent}`,
    `--ev-accent-2:${shown.accentSecondary}`,
    `--ev-star:${shown.star}`,
    `--ev-chart:${chartShade(shown)}`,
    `--text-body:rgb(255 255 255 / ${BODY_ALPHA})`,
    `--text-muted:rgb(255 255 255 / ${MUTED_ALPHA})`,
  ].join(";");
}

export function readableTheme(theme: EventTheme): EventTheme {
  if (![...theme.sky, theme.accent, theme.accentSecondary].every((colour) => HEX.test(colour))) return theme;
  let sky: [Rgb, Rgb] = [toRgb(theme.sky[0]), toRgb(theme.sky[1])];
  let accent = toRgb(theme.accent);
  let accentSecondary = toRgb(theme.accentSecondary);
  for (let pass = 0; pass < 3; pass += 1) {
    const glow = accent;
    const night = (stop: Rgb) => luminance(stop) <= NIGHT_SKY && grounds([stop, stop], glow).every(textReads);
    const settle = (stop: Rgb) => toward(toward(stop, grey(stop), calm), BLACK, night);
    sky = [settle(sky[0]), settle(sky[1])];
    accent = lighten(accent, (colour) => grounds(sky, colour).every((ground) => reads(colour, ground)));
    accentSecondary = lighten(accentSecondary, (colour) =>
      grounds(sky, accent).every((ground) => reads(colour, ground)),
    );
  }
  return {
    sky: [toHex(sky[0]), toHex(sky[1])],
    accent: toHex(accent),
    accentSecondary: toHex(accentSecondary),
    star: theme.star,
  };
}

export function chartShade(theme: EventTheme): string {
  if (![...theme.sky, theme.accent].every((colour) => HEX.test(colour))) return theme.accent;
  const sky: [Rgb, Rgb] = [toRgb(theme.sky[0]), toRgb(theme.sky[1])];
  const accent = toRgb(theme.accent);
  const shade = round(mix(sky[1], accent, CHART_SHADE));
  const seen = (colour: Rgb) => grounds(sky, accent).every((ground) => contrast(colour, ground) >= MARK_CONTRAST);
  return toHex(toward(shade, accent, seen));
}

function grounds(sky: readonly [Rgb, Rgb], glow: Rgb): Rgb[] {
  const stops = [0, 0.25, 0.5, 0.75, 1].map((at) => mix(sky[0], sky[1], at));
  return [...stops, ...stops.map((stop) => mix(stop, glow, GLOW)), SITE_ABYSS];
}

function calm(stop: Rgb): boolean {
  return chroma(stop) <= CALM_SKY;
}

function grey(colour: Rgb): Rgb {
  const light = luminance(colour);
  const value = light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055;
  return channels(() => value * 255);
}

function chroma(colour: Rgb): number {
  const [r, g, b] = channels((index) => linear(colour[index]));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return Math.hypot(
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  );
}

function textReads(ground: Rgb): boolean {
  return reads(mix(ground, WHITE, MUTED_ALPHA), ground);
}

function reads(text: Rgb, ground: Rgb): boolean {
  return contrast(text, ground) >= TEXT_CONTRAST;
}

function lighten(colour: Rgb, ok: (colour: Rgb) => boolean): Rgb {
  const peak = Math.max(...colour, 1);
  const brightest = channels((index) => Math.round((colour[index] * 255) / peak));
  const brighter = toward(colour, brightest, ok);
  return ok(brighter) ? brighter : toward(brightest, WHITE, ok);
}

function toward(colour: Rgb, target: Rgb, ok: (colour: Rgb) => boolean): Rgb {
  if (ok(colour)) return colour;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (ok(round(mix(colour, target, middle)))) high = middle;
    else low = middle;
  }
  return round(mix(colour, target, high));
}

export function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

function luminance(colour: Rgb): number {
  const [r, g, b] = channels((index) => linear(colour[index]));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return channels((index) => from[index] + (to[index] - from[index]) * amount);
}

function round(colour: Rgb): Rgb {
  return channels((index) => Math.round(colour[index]));
}

export function toRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function channels(value: (index: 0 | 1 | 2) => number): Rgb {
  return [value(0), value(1), value(2)];
}

function toHex(colour: Rgb): string {
  return `#${colour.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}
