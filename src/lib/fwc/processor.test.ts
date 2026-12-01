import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { demoMacroText } from "./demo.ts";
import {
  assignClicks,
  buildReadyJson,
  categoryCounts,
  neighborDelta,
  parseMacro,
  readFrame,
  rollWindow,
  withThreshold,
} from "./processor.ts";
import { DEFAULT_THRESHOLDS, type ClickRecord, type Json } from "./types.ts";

function pair(delta: number, roll: number, multiplier = 1): number[] {
  const clicks: ClickRecord[] = [{ frame: 0 }, { frame: delta }];
  return assignClicks(clicks, DEFAULT_THRESHOLDS, multiplier, [roll, roll], {}).map(
    (row) => row.window,
  );
}

describe("readFrame", () => {
  it("prefers frame, then f, then time, including numeric strings", () => {
    assert.equal(readFrame({ frame: 0, f: 50 }), 0);
    assert.equal(readFrame({ frame: null, f: 4 }), 4);
    assert.equal(readFrame({ f: 12 }), 12);
    assert.equal(readFrame({ time: 9 }), 9);
    assert.equal(readFrame({ frame: "120" }), 120);
    assert.equal(readFrame({ frame: "nope" }), 0);
    assert.equal(readFrame({}), 0);
  });
});

describe("neighborDelta", () => {
  it("uses the only existing neighbor at the ends", () => {
    assert.equal(neighborDelta([0, 8, 400], 0), 8);
    assert.equal(neighborDelta([0, 8, 400], 1), 8);
    assert.equal(neighborDelta([0, 8, 400], 2), 392);
    assert.equal(neighborDelta([10], 0), Number.POSITIVE_INFINITY);
  });
});

describe("window bands", () => {
  it("maps 240 TPS boundaries into the specified window ranges", () => {
    assert.deepEqual(pair(14, 0), [0, 0]);
    assert.deepEqual(pair(15, 0), [1, 1]);
    assert.deepEqual(pair(15, 0.999), [2, 2]);
    assert.deepEqual(pair(24, 0.999), [2, 2]);
    assert.deepEqual(pair(25, 0), [3, 3]);
    assert.deepEqual(pair(40, 0.999), [4, 4]);
    assert.deepEqual(pair(41, 0), [5, 5]);
    assert.deepEqual(pair(41, 0.999), [9, 9]);
    assert.deepEqual(pair(70, 0.999), [9, 9]);
    assert.deepEqual(pair(71, 0), [10, 10]);
    assert.deepEqual(pair(71, 0.999), [19, 19]);
    assert.deepEqual(pair(120, 0.999), [19, 19]);
    assert.deepEqual(pair(121, 0), [20, 20]);
    assert.deepEqual(pair(121, 0.999), [34, 34]);
    assert.deepEqual(pair(200, 0.999), [34, 34]);
    assert.deepEqual(pair(201, 0), [35, 35]);
    assert.deepEqual(pair(201, 0.999), [49, 49]);
  });

  it("doubles every cutoff at 480 TPS", () => {
    assert.deepEqual(pair(28, 0, 2), [0, 0]);
    assert.deepEqual(pair(29, 0, 2), [1, 1]);
    assert.deepEqual(pair(48, 0.999, 2), [2, 2]);
    assert.deepEqual(pair(49, 0, 2), [3, 3]);
    assert.deepEqual(pair(80, 0.999, 2), [4, 4]);
    assert.deepEqual(pair(81, 0, 2), [5, 5]);
    assert.deepEqual(pair(140, 0.999, 2), [9, 9]);
    assert.deepEqual(pair(141, 0, 2), [10, 10]);
    assert.deepEqual(pair(240, 0.999, 2), [19, 19]);
    assert.deepEqual(pair(241, 0, 2), [20, 20]);
    assert.deepEqual(pair(400, 0.999, 2), [34, 34]);
    assert.deepEqual(pair(401, 0, 2), [35, 35]);
  });

  it("gives a lone click the widest window", () => {
    const [row] = assignClicks([{ frame: 10 }], DEFAULT_THRESHOLDS, 1, [0], {});
    assert.ok(row);
    assert.equal(row.delta, Number.POSITIVE_INFINITY);
    assert.equal(row.window, 35);
  });

  it("keeps a hand edit without changing the neighbor", () => {
    const rows = assignClicks(
      [{ frame: 0 }, { frame: 8 }],
      DEFAULT_THRESHOLDS,
      1,
      [0, 0],
      { 0: 49 },
    );
    assert.equal(rows[0]?.window, 49);
    assert.equal(rows[0]?.pinned, true);
    assert.equal(rows[0]?.category, "fifty");
    assert.equal(rows[1]?.window, 0);
    assert.equal(rows[1]?.pinned, false);
  });
});

describe("rollWindow", () => {
  it("spans the inclusive range", () => {
    assert.equal(rollWindow(0, 5, 9), 5);
    assert.equal(rollWindow(0.999, 35, 49), 49);
    assert.equal(rollWindow(1, 1, 2), 2);
  });
});

describe("withThreshold", () => {
  it("pushes later cutoffs so the bands stay ordered", () => {
    const next = withThreshold(DEFAULT_THRESHOLDS, "fp", 100);
    assert.deepEqual(
      [next.fp, next.third, next.fifth, next.tenth, next.twentieth, next.thirtyfifth],
      [100, 101, 102, 103, 120, 200],
    );
  });
});

describe("parseMacro and export", () => {
  it("rejects invalid JSON and objects without a click array", () => {
    assert.throws(() => parseMacro("{"), /not valid JSON/);
    assert.throws(() => parseMacro('{"meta":1}'), /No click array/);
    assert.throws(() => parseMacro("[]"), /empty/);
    assert.throws(() => parseMacro("[1,2,3]"), /no click objects/);
  });

  it("prefers the first populated key and keeps unrelated items", () => {
    const macro = parseMacro(
      JSON.stringify({
        actions: [],
        frames: [1, 2],
        clicks: [{ frame: 5, hold: true }, "skip", { f: 15, frameWindow: 4, enabled: false }],
      }),
    );
    assert.equal(macro.location, "clicks");
    assert.equal(macro.clicks.length, 2);
    assert.equal(macro.clicks[1] && readFrame(macro.clicks[1]), 15);

    const output = buildReadyJson(
      macro.root,
      macro.location,
      [0, 7],
    );
    assert.equal(macro.clicks[1]?.enabled, false);
    assert.ok(isRecord(output));
    const clicks = output.clicks;
    assert.ok(Array.isArray(clicks));
    assert.equal(clicks[1], "skip");
    const first = clicks[0];
    const second = clicks[2];
    assert.ok(isRecord(first));
    assert.ok(isRecord(second));
    assert.equal(first.window, 0);
    assert.equal(first.hold, true);
    assert.equal("frameWindow" in first, false);
    assert.equal(second.frameWindow, 7);
    assert.equal(second.enabled, true);
    assert.equal("window" in second, false);
  });

  it("updates window before frameWindow or tolerance and forces existing flags", () => {
    const macro = parseMacro(
      JSON.stringify([
        { frame: 1, active: false, hold: true },
        { frame: 20, frameWindow: 4, enabled: 0 },
        { frame: 40, tolerance: 1, window: 2, active: false },
      ]),
    );
    const output = buildReadyJson(macro.root, macro.location, [9, 3, 1]);
    assert.ok(Array.isArray(output));
    const [added, framed, both] = output;
    assert.ok(isRecord(added) && isRecord(framed) && isRecord(both));
    assert.equal(added.window, 9);
    assert.equal(added.active, true);
    assert.equal(added.hold, true);
    assert.equal("enabled" in added, false);
    assert.equal(framed.frameWindow, 3);
    assert.equal(framed.enabled, true);
    assert.equal("window" in framed, false);
    assert.equal(both.window, 1);
    assert.equal(both.tolerance, 1);
    assert.equal(both.active, true);
    assert.equal(macro.clicks[0]?.active, false);
  });

  it("loads the demo through the same parser and hits every category at 240 TPS", () => {
    const macro = parseMacro(demoMacroText());
    assert.equal(macro.label, "actions");
    assert.equal(macro.clicks.length, 56);
    assert.ok(isRecord(macro.root));
    assert.equal(macro.root.name, "FWC Demo Macro");
    assert.equal(macro.root.levelId, 10565740);

    const rolls = macro.clicks.map(() => 0);
    const rows = assignClicks(macro.clicks, DEFAULT_THRESHOLDS, 1, rolls, {});
    assert.deepEqual(categoryCounts(rows.map((row) => row.window)), {
      fp: 8,
      third: 6,
      fifth: 6,
      tenth: 8,
      twentieth: 8,
      thirtyfifth: 8,
      fifty: 12,
    });

    const output = buildReadyJson(
      macro.root,
      macro.location,
      rows.map((row) => row.window),
    );
    assert.ok(isRecord(output));
    assert.equal(output.author, "CakemanHD");
    assert.equal(output.notes, "Synthetic demo so the generator can be tried without a real export.");
    const actions = output.actions;
    assert.ok(Array.isArray(actions));
    const sample = actions[1];
    assert.ok(isRecord(sample));
    assert.equal(sample.enabled, true);
    assert.equal("window" in sample, false);
    assert.equal(typeof sample.frameWindow, "number");
  });
});

function isRecord(value: Json): value is { [key: string]: Json } {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
