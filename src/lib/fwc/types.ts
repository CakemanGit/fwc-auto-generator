export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };

export type ClickRecord = { [key: string]: Json };

export const CLICK_ARRAY_KEYS = ["frameWindows", "actions", "frames", "clicks", "inputs", "data"] as const;

export type ClickArrayKey = (typeof CLICK_ARRAY_KEYS)[number];

export type ArrayLocation = "root" | ClickArrayKey;

export type Tickrate = 240 | 480;

export type CategoryId =
  | "fp"
  | "third"
  | "fifth"
  | "tenth"
  | "twentieth"
  | "thirtyfifth"
  | "fifty";

export type WindowField = "window" | "frameWindow" | "tolerance";

export interface Category {
  id: CategoryId;
  label: string;
  windows: string;
  min: number;
  max: number;
  barClass: string;
  badgeClass: string;
  textClass: string;
}

export const CATEGORIES: readonly Category[] = [
  {
    id: "fp",
    label: "1/1 FP",
    windows: "0",
    min: 0,
    max: 0,
    barClass: "bg-cat-fp",
    badgeClass: "bg-cat-fp text-bg",
    textClass: "text-cat-fp",
  },
  {
    id: "third",
    label: "1/3",
    windows: "1–2",
    min: 1,
    max: 2,
    barClass: "bg-cat-third",
    badgeClass: "bg-cat-third text-bg",
    textClass: "text-cat-third",
  },
  {
    id: "fifth",
    label: "1/5",
    windows: "3–4",
    min: 3,
    max: 4,
    barClass: "bg-cat-fifth",
    badgeClass: "bg-cat-fifth text-bg",
    textClass: "text-cat-fifth",
  },
  {
    id: "tenth",
    label: "1/10",
    windows: "5–9",
    min: 5,
    max: 9,
    barClass: "bg-cat-tenth",
    badgeClass: "bg-cat-tenth text-bg",
    textClass: "text-cat-tenth",
  },
  {
    id: "twentieth",
    label: "1/20",
    windows: "10–19",
    min: 10,
    max: 19,
    barClass: "bg-cat-twentieth",
    badgeClass: "bg-cat-twentieth text-bg",
    textClass: "text-cat-twentieth",
  },
  {
    id: "thirtyfifth",
    label: "1/35",
    windows: "20–34",
    min: 20,
    max: 34,
    barClass: "bg-cat-thirtyfifth",
    badgeClass: "bg-cat-thirtyfifth text-fg",
    textClass: "text-cat-thirtyfifth",
  },
  {
    id: "fifty",
    label: "1/50",
    windows: "35–49",
    min: 35,
    max: 49,
    barClass: "bg-cat-fifty",
    badgeClass: "bg-cat-fifty text-bg",
    textClass: "text-cat-fifty",
  },
];

export interface Thresholds {
  fp: number;
  third: number;
  fifth: number;
  tenth: number;
  twentieth: number;
  thirtyfifth: number;
}

export const THRESHOLD_ORDER = [
  "fp",
  "third",
  "fifth",
  "tenth",
  "twentieth",
  "thirtyfifth",
] as const satisfies readonly (keyof Thresholds)[];

export const DEFAULT_THRESHOLDS: Thresholds = {
  fp: 14,
  third: 24,
  fifth: 40,
  tenth: 70,
  twentieth: 120,
  thirtyfifth: 200,
};

export const PREVIEW_LIMIT = 50;

export const WINDOW_MIN = 0;

export const WINDOW_MAX = 49;

export function categoryById(id: CategoryId): Category {
  const found = CATEGORIES.find((category) => category.id === id);
  if (!found) throw new Error(`Unknown category: ${id}`);
  return found;
}

export function categoryForWindow(window: number): CategoryId {
  if (window <= 0) return "fp";
  if (window <= 2) return "third";
  if (window <= 4) return "fifth";
  if (window <= 9) return "tenth";
  if (window <= 19) return "twentieth";
  if (window <= 34) return "thirtyfifth";
  return "fifty";
}
