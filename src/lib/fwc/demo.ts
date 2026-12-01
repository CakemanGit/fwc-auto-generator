import type { Json } from "./types.ts";

export const DEMO_FILENAME = "demo_macro.json";

export function demoMacroText(): string {
  return JSON.stringify(buildDemo(), null, 2);
}

function buildDemo(): Json {
  const clicks: Json[] = [];
  let frame = 48;
  let index = 0;

  const pushPair = (gap: number) => {
    clicks.push(makeClick(frame, index));
    index += 1;
    frame += gap;
    clicks.push(makeClick(frame, index));
    index += 1;
    frame += 360;
  };

  const pushSingle = () => {
    clicks.push(makeClick(frame, index));
    index += 1;
    frame += 360;
  };

  for (let count = 0; count < 4; count += 1) pushPair(8);
  for (let count = 0; count < 3; count += 1) pushPair(18);
  for (let count = 0; count < 3; count += 1) pushPair(32);
  for (let count = 0; count < 4; count += 1) pushPair(55);
  for (let count = 0; count < 4; count += 1) pushPair(90);
  for (let count = 0; count < 4; count += 1) pushPair(160);
  for (let count = 0; count < 12; count += 1) pushSingle();

  return {
    name: "FWC Demo Macro",
    level: "Bloodbath",
    levelId: 10565740,
    fps: 240,
    source: "Frame Window Counter (hyper-5)",
    author: "CakemanHD",
    notes: "Synthetic demo so the generator can be tried without a real export.",
    actions: clicks,
  };
}

function makeClick(frame: number, index: number): Json {
  const kind = index % 6;
  if (kind === 1) return { f: frame, frameWindow: 0, enabled: false, player2: false };
  if (kind === 2) return { time: frame, tolerance: 3, active: false, hold: true };
  if (kind === 3) {
    return { frame, window: 0, active: false, enabled: false, player2: true };
  }
  if (kind === 4) return { frame, hold: true, player2: false };
  if (kind === 5) return { frame, window: 12, active: true };
  return { frame, hold: false };
}
