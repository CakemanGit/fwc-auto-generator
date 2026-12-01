import {
  CLICK_ARRAY_KEYS,
  DEFAULT_THRESHOLDS,
  THRESHOLD_ORDER,
  WINDOW_MAX,
  WINDOW_MIN,
  categoryForWindow,
  type ArrayLocation,
  type CategoryId,
  type ClickRecord,
  type Json,
  type Thresholds,
  type Tickrate,
  type WindowField,
} from "./types.ts";

export class MacroParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MacroParseError";
  }
}

export interface MacroFile {
  root: Json;
  location: ArrayLocation;
  clicks: ClickRecord[];
  label: string;
}

export interface AssignedClick {
  index: number;
  frame: number;
  delta: number;
  window: number;
  category: CategoryId;
  field: WindowField;
  pinned: boolean;
  /** Set only in Hold Only mode: true for a press, false for a release. */
  press?: boolean;
}

export interface AssignOptions {
  /** Measure frame gaps between presses only. Releases copy the previous press. */
  holdOnly?: boolean;
}

const TITLE_KEYS = ["name", "level", "title"] as const;
const MAX_CUTOFF = 2000;

export function isObject(value: Json): value is ClickRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function multiplierFor(tickrate: Tickrate): number {
  return tickrate === 480 ? 2 : 1;
}

export function parseMacro(text: string): MacroFile {
  const root = parseJsonText(text);
  const found = findClickArray(root);
  if (!found) {
    throw new MacroParseError(
      "No click array found. Expected a JSON array, or an object with frameWindows, actions, frames, clicks, inputs, or data.",
    );
  }

  const clickCount = found.array.filter(isObject).length;
  if (clickCount === 0) {
    throw new MacroParseError(
      found.array.length === 0
        ? "The click array is empty, so there is nothing to generate."
        : "The click array has no click objects.",
    );
  }

  const cloned = structuredClone(root);
  const clonedArray = arrayAt(cloned, found.location) ?? [];
  return {
    root: cloned,
    location: found.location,
    clicks: clonedArray.filter(isObject),
    label: found.location === "root" ? "root array" : found.location,
  };
}

export function macroTitle(root: Json): string | null {
  if (!isObject(root)) return null;
  for (const key of TITLE_KEYS) {
    const value = root[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function readFrame(click: ClickRecord): number {
  return coerceFrame(click.timePosition ?? click.frame ?? click.f ?? click.time ?? 0);
}

export function windowFieldFor(click: ClickRecord): WindowField {
  if ("window" in click) return "window";
  if ("frameWindow" in click) return "frameWindow";
  if ("tolerance" in click) return "tolerance";
  return "window";
}

/** Distance to the nearer array neighbor. A missing side is ignored, not treated as zero. */
export function neighborDelta(frames: readonly number[], index: number): number {
  const current = frames[index] ?? 0;
  let best = Number.POSITIVE_INFINITY;
  if (index > 0) best = Math.min(best, Math.abs(current - (frames[index - 1] ?? 0)));
  if (index < frames.length - 1) {
    best = Math.min(best, Math.abs((frames[index + 1] ?? 0) - current));
  }
  return best;
}

export function withThreshold(
  current: Thresholds,
  key: keyof Thresholds,
  raw: number,
): Thresholds {
  if (!Number.isFinite(raw)) return current;
  const next: Thresholds = { ...current, [key]: clampInt(raw, 0, MAX_CUTOFF) };
  const index = THRESHOLD_ORDER.indexOf(key);

  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const lower = THRESHOLD_ORDER[cursor];
    const higher = THRESHOLD_ORDER[cursor + 1];
    if (!lower || !higher) continue;
    if (next[lower] >= next[higher]) next[lower] = Math.max(0, next[higher] - 1);
  }

  for (let cursor = index + 1; cursor < THRESHOLD_ORDER.length; cursor += 1) {
    const higher = THRESHOLD_ORDER[cursor];
    const lower = THRESHOLD_ORDER[cursor - 1];
    if (!lower || !higher) continue;
    if (next[higher] <= next[lower]) next[higher] = Math.min(MAX_CUTOFF, next[lower] + 1);
  }

  return next;
}

export function sameThresholds(left: Thresholds, right: Thresholds): boolean {
  return THRESHOLD_ORDER.every((key) => left[key] === right[key]);
}

export function rollWindow(roll: number, min: number, max: number): number {
  if (!Number.isFinite(roll) || max <= min) return min;
  const span = max - min + 1;
  const scaled = Math.min(Math.max(roll, 0), 1) * span;
  const index = Math.min(span - 1, Math.floor(scaled));
  return min + index;
}

export function createRolls(count: number, random: () => number = Math.random): number[] {
  return Array.from({ length: count }, () => random());
}

export function assignClicks(
  clicks: readonly ClickRecord[],
  thresholds: Thresholds,
  multiplier: number,
  rolls: readonly number[],
  overrides: Readonly<Record<number, number>>,
  options?: AssignOptions,
): AssignedClick[] {
  if (options?.holdOnly) {
    return assignHoldOnly(clicks, thresholds, multiplier, rolls, overrides);
  }

  const frames = clicks.map(readFrame);
  const scale = multiplier > 0 && Number.isFinite(multiplier) ? multiplier : 1;

  return clicks.map((click, index) => {
    const frame = frames[index] ?? 0;
    const delta = neighborDelta(frames, index);
    const bucket = bucketForDelta(delta, thresholds, scale);
    const generated = rollWindow(rolls[index] ?? 0, bucket.min, bucket.max);
    const override = overrideAt(overrides, index);
    const window = clampWindow(override ?? generated);
    return {
      index,
      frame,
      delta,
      window,
      category: categoryForWindow(window),
      field: windowFieldFor(click),
      pinned: override !== undefined,
    };
  });
}

function isExplicitPress(click: ClickRecord): boolean {
  return click.isHold === true || click.hold === true || click.down === true;
}

function playerOf(click: ClickRecord): "p1" | "p2" {
  return click.isPlayer2 === true || click.player2 === true ? "p2" : "p1";
}

/**
 * A file with any true isHold / hold / down flag uses those as presses.
 * Otherwise even events per player are presses and odd events are releases.
 */
function pressFlags(clicks: readonly ClickRecord[]): boolean[] {
  if (clicks.some(isExplicitPress)) return clicks.map(isExplicitPress);
  const seen = { p1: 0, p2: 0 };
  return clicks.map((click) => {
    const player = playerOf(click);
    const ordinal = seen[player];
    seen[player] += 1;
    return ordinal % 2 === 0;
  });
}

function assignHoldOnly(
  clicks: readonly ClickRecord[],
  thresholds: Thresholds,
  multiplier: number,
  rolls: readonly number[],
  overrides: Readonly<Record<number, number>>,
): AssignedClick[] {
  const frames = clicks.map(readFrame);
  const scale = multiplier > 0 && Number.isFinite(multiplier) ? multiplier : 1;
  const presses = pressFlags(clicks);
  const groups: Record<"p1" | "p2", number[]> = { p1: [], p2: [] };
  for (let index = 0; index < clicks.length; index += 1) {
    const click = clicks[index];
    if (presses[index] && click) groups[playerOf(click)].push(index);
  }

  const decided = new Map<number, { delta: number; window: number; pinned: boolean }>();
  for (const player of ["p1", "p2"] as const) {
    const indices = groups[player];
    const pressFrames = indices.map((index) => frames[index] ?? 0);
    indices.forEach((index, local) => {
      const delta = neighborDelta(pressFrames, local);
      const bucket = bucketForDelta(delta, thresholds, scale);
      const generated = rollWindow(rolls[index] ?? 0, bucket.min, bucket.max);
      const override = overrideAt(overrides, index);
      decided.set(index, {
        delta,
        window: clampWindow(override ?? generated),
        pinned: override !== undefined,
      });
    });
  }

  const widest = bucketForDelta(Number.POSITIVE_INFINITY, thresholds, scale);
  const lastPress: { p1?: number; p2?: number } = {};

  return clicks.map((click, index) => {
    const frame = frames[index] ?? 0;
    const player = playerOf(click);
    if (presses[index]) {
      lastPress[player] = index;
      const row = decided.get(index);
      const window = row?.window ?? 0;
      return {
        index,
        frame,
        delta: row?.delta ?? Number.POSITIVE_INFINITY,
        window,
        category: categoryForWindow(window),
        field: windowFieldFor(click),
        pinned: row?.pinned ?? false,
        press: true,
      };
    }

    const previous = lastPress[player];
    const copied = previous === undefined ? undefined : decided.get(previous);
    const override = overrideAt(overrides, index);
    const generated =
      copied?.window ?? clampWindow(rollWindow(rolls[index] ?? 0, widest.min, widest.max));
    const window = clampWindow(override ?? generated);
    return {
      index,
      frame,
      delta: copied?.delta ?? Number.POSITIVE_INFINITY,
      window,
      category: categoryForWindow(window),
      field: windowFieldFor(click),
      pinned: override !== undefined,
      press: false,
    };
  });
}

export function categoryCounts(windows: readonly number[]): Record<CategoryId, number> {
  const counts: Record<CategoryId, number> = {
    fp: 0,
    third: 0,
    fifth: 0,
    tenth: 0,
    twentieth: 0,
    thirtyfifth: 0,
    fifty: 0,
  };
  for (const window of windows) counts[categoryForWindow(window)] += 1;
  return counts;
}

export function buildReadyJson(
  root: Json,
  location: ArrayLocation,
  windows: readonly number[],
): Json {
  const clone = structuredClone(root);
  const array = arrayAt(clone, location);
  if (!array) throw new MacroParseError("Could not find the click array while exporting.");

  let cursor = 0;
  for (const item of array) {
    if (!isObject(item)) continue;
    writeWindow(item, clampWindow(windows[cursor] ?? 0));
    cursor += 1;
  }
  return clone;
}

export function formatFrames(value: number): string {
  if (!Number.isFinite(value)) return "∞";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2);
}

export function defaults(): Thresholds {
  return { ...DEFAULT_THRESHOLDS };
}

function parseJsonText(text: string): Json {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed) throw new MacroParseError("That file is empty.");
  try {
    return JSON.parse(trimmed) as Json;
  } catch {
    throw new MacroParseError("That file is not valid JSON.");
  }
}

function findClickArray(root: Json): { location: ArrayLocation; array: Json[] } | null {
  const candidates: { location: ArrayLocation; array: Json[] }[] = [];
  if (Array.isArray(root)) candidates.push({ location: "root", array: root });
  else if (isObject(root)) {
    for (const key of CLICK_ARRAY_KEYS) {
      const value = root[key];
      if (Array.isArray(value)) candidates.push({ location: key, array: value });
    }
  }

  const usable = candidates.find((candidate) => candidate.array.some(isObject));
  return usable ?? candidates[0] ?? null;
}

function arrayAt(root: Json, location: ArrayLocation): Json[] | null {
  if (location === "root") return Array.isArray(root) ? root : null;
  if (!isObject(root)) return null;
  const value = root[location];
  return Array.isArray(value) ? value : null;
}

function coerceFrame(raw: Json): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed !== "") {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function bucketForDelta(
  delta: number,
  thresholds: Thresholds,
  multiplier: number,
): { min: number; max: number } {
  const fp = thresholds.fp * multiplier;
  const third = thresholds.third * multiplier;
  const fifth = thresholds.fifth * multiplier;
  const tenth = thresholds.tenth * multiplier;
  const twentieth = thresholds.twentieth * multiplier;
  const thirtyfifth = thresholds.thirtyfifth * multiplier;

  if (delta <= fp) return { min: 0, max: 0 };
  if (delta <= third) return { min: 1, max: 2 };
  if (delta <= fifth) return { min: 3, max: 4 };
  if (delta <= tenth) return { min: 5, max: 9 };
  if (delta <= twentieth) return { min: 10, max: 19 };
  if (delta <= thirtyfifth) return { min: 20, max: 34 };
  return { min: 35, max: 49 };
}

function writeWindow(click: ClickRecord, value: number): void {
  if ("window" in click) click.window = value;
  else if ("frameWindow" in click) click.frameWindow = value;
  else if ("tolerance" in click) click.tolerance = value;
  else click.window = value;

  if ("active" in click) click.active = true;
  if ("enabled" in click) click.enabled = true;
}

function overrideAt(
  overrides: Readonly<Record<number, number>>,
  index: number,
): number | undefined {
  if (!Object.prototype.hasOwnProperty.call(overrides, index)) return undefined;
  const value = overrides[index];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function clampWindow(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return clampInt(value, WINDOW_MIN, WINDOW_MAX);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function isFwcBinary(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 14) return false;
  const view = new Uint8Array(buffer, 0, 4);
  return view[0] === 0x46 && view[1] === 0x57 && view[2] === 0x43 && view[3] === 0x32;
}

function findFwcOffsets(buffer: ArrayBuffer): number[] {
  const bytes = new Uint8Array(buffer);
  const offsets: number[] = [];
  for (let i = 22; i + 8 <= bytes.length; i += 1) {
    if (
      bytes.at(i) === 0x00 &&
      bytes.at(i + 1) === 0x00 &&
      bytes.at(i + 2) === 0x00 &&
      bytes.at(i + 3) === 0x00 &&
      bytes.at(i + 4) === 0x00 &&
      bytes.at(i + 5) === 0x00 &&
      bytes.at(i + 6) === 0xf0 &&
      bytes.at(i + 7) === 0x3f
    ) {
      offsets.push(i - 8);
      i += 15;
    }
  }
  return offsets;
}

export function parseFwcBinary(buffer: ArrayBuffer): MacroFile {
  if (!isFwcBinary(buffer)) {
    throw new MacroParseError("Invalid binary FWC2 signature.");
  }
  const view = new DataView(buffer);
  const clicks: ClickRecord[] = [];
  for (let offset = 16; offset + 17 <= buffer.byteLength; offset += 17) {
    const timePosition = view.getUint32(offset, true);
    const frameWindow = view.getFloat64(offset + 4, true);
    const flags = view.getUint8(offset + 12);
    clicks.push({
      timePosition,
      frameWindow,
      isPlayer2: (flags & 1) !== 0,
      isHold: (flags & 2) !== 0,
    });
  }
  if (clicks.length === 0) {
    throw new MacroParseError("The .fwc file contains no inputs.");
  }
  return {
    root: { format: "fwc2-binary", frameWindows: clicks },
    location: "frameWindows",
    clicks,
    label: "binary FWC2",
  };
}

export function buildReadyFwc(originalBuffer: ArrayBuffer, windows: readonly number[]): Uint8Array {
  const copy = originalBuffer.slice(0);
  const view = new DataView(copy);
  let cursor = 0;
  for (let offset = 16; offset + 17 <= copy.byteLength; offset += 17) {
    const win = clampWindow(windows[cursor] ?? 0) + 1;
    view.setFloat64(offset + 4, win, true);
    cursor += 1;
  }
  return new Uint8Array(copy);
}
