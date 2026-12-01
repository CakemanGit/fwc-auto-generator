import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type RefObject } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileJson,
  Github,
  RefreshCw,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { DEMO_FILENAME, demoMacroText } from "@/lib/fwc/demo";
import {
  assignClicks,
  buildReadyFwc,
  buildReadyJson,
  categoryCounts,
  createRolls,
  formatFrames,
  isFwcBinary,
  macroTitle,
  multiplierFor,
  parseFwcBinary,
  parseMacro,
  sameThresholds,
  withThreshold,
  type AssignedClick,
  type MacroFile,
} from "@/lib/fwc/processor";
import {
  CATEGORIES,
  categoryById,
  DEFAULT_THRESHOLDS,
  PREVIEW_LIMIT,
  WINDOW_MAX,
  WINDOW_MIN,
  type CategoryId,
  type ClickRecord,
  type Thresholds,
  type Tickrate,
} from "@/lib/fwc/types";

const SLIDER_MAX = 600;
const DOWNLOAD_NAME = "ready_for_gd.json";

const THRESHOLD_META: { key: keyof Thresholds; category: CategoryId }[] = [
  { key: "fp", category: "fp" },
  { key: "third", category: "third" },
  { key: "fifth", category: "fifth" },
  { key: "tenth", category: "tenth" },
  { key: "twentieth", category: "twentieth" },
  { key: "thirtyfifth", category: "thirtyfifth" },
];

export function Generator() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [tickrate, setTickrate] = useState<Tickrate>(240);
  const [thresholds, setThresholds] = useState<Thresholds>(DEFAULT_THRESHOLDS);
  const [macro, setMacro] = useState<MacroFile | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rolls, setRolls] = useState<number[]>([]);
  const [overrides, setOverrides] = useState<Record<number, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rawFwc, setRawFwc] = useState<ArrayBuffer | null>(null);
  const [holdOnly, setHoldOnly] = useState(false);

  const multiplier = multiplierFor(tickrate);
  const ready = macro !== null;

  const assigned = useMemo(() => {
    if (!macro) return [];
    return assignClicks(macro.clicks, thresholds, multiplier, rolls, overrides, {
      holdOnly,
    });
  }, [macro, thresholds, multiplier, rolls, overrides, holdOnly]);

  const counts = useMemo(
    () => categoryCounts(assigned.map((row) => row.window)),
    [assigned],
  );

  const outputText = useMemo(() => {
    if (!macro) return "";
    const json = buildReadyJson(
      macro.root,
      macro.location,
      assigned.map((row) => row.window),
    );
    return `${JSON.stringify(json, null, 2)}\n`;
  }, [macro, assigned]);

  const pinnedCount = assigned.filter((row) => row.pinned).length;
  const title = macro ? macroTitle(macro.root) : null;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function loadText(text: string, name: string) {
    try {
      const next = parseMacro(text);
      setMacro(next);
      setFileName(name);
      setRolls(createRolls(next.clicks.length));
      setOverrides({});
      setError(null);
      toast.success(`Loaded ${next.clicks.length} clicks from ${next.label}`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not read that file.";
      setError(message);
      toast.error(message);
    }
  }

   function onFile(file: File) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".fwc")) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const buf = reader.result as ArrayBuffer;
          if (isFwcBinary(buf)) {
            const next = parseFwcBinary(buf);
            setRawFwc(buf);
            setMacro(next);
            setFileName(file.name);
            setRolls(createRolls(next.clicks.length));
            setOverrides({});
            setError(null);
            toast.success(`Loaded ${next.clicks.length} clicks from ${file.name}`);
          } else {
            const text = new TextDecoder().decode(buf);
            setRawFwc(null);
            loadText(text, file.name);
          }
        } catch (caught) {
          const message = caught instanceof Error ? caught.message : "Could not read .fwc file.";
          setError(message);
          toast.error(message);
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    const looksJson = lower.endsWith(".json") || file.type.includes("json") || file.type === "";
    if (!looksJson) {
      const message = "Only .fwc and .json macro files are supported.";
      setError(message);
      toast.error(message);
      return;
    }
    setRawFwc(null);
    const reader = new FileReader();
    reader.onload = () => loadText(String(reader.result ?? ""), file.name);
    reader.onerror = () => {
      const message = "Could not read that file.";
      setError(message);
      toast.error(message);
    };
    reader.readAsText(file);
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onFile(file);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  }

  function regenerate() {
    if (!macro) return;
    setRolls(createRolls(macro.clicks.length));
    setOverrides({});
    toast.success("Windows regenerated");
  }

  function editWindow(index: number, raw: number) {
    if (!Number.isFinite(raw)) return;
    const window = Math.min(WINDOW_MAX, Math.max(WINDOW_MIN, Math.round(raw)));
    setOverrides((current) => ({ ...current, [index]: window }));
  }

  function resetWindow(index: number) {
    setOverrides((current) => {
      const next = { ...current };
      delete next[index];
      return next;
    });
  }

    function download() {
    if (!macro) return;
    if (rawFwc) {
      const bytes = buildReadyFwc(rawFwc, assigned.map((row) => row.window));
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      const blob = new Blob([copy], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "ready_for_gd.fwc";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Downloaded ready_for_gd.fwc");
      return;
    }
    if (!outputText) return;
    const blob = new Blob([outputText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = DOWNLOAD_NAME;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Downloaded ready_for_gd.json");
  }

  async function copyJson() {
    if (!outputText) return;
    try {
      await writeClipboard(outputText);
      setCopied(true);
      toast.success("JSON copied");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not copy JSON.";
      toast.error(message);
    }
  }

  return (
    <div className="min-h-dvh">
      <Toaster theme="dark" position="top-center" />
      <header className="sticky top-0 z-20 border-b border-line bg-bg">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Mark />
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-wide sm:text-2xl">FWC Auto Generator</h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                <span className="rounded-full border border-accent px-2 py-0.5 text-xs font-semibold tracking-wide text-accent">
                  by CakemanHD
                </span>
                <span>Frame windows for Geometry Dash macros</span>
              </p>
            </div>
          </div>
          <TickrateSwitch tickrate={tickrate} onChange={setTickrate} />
        </div>
        <div className="frame-ruler" aria-hidden="true" />
      </header>

      <main className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-4 px-4 py-5 pb-28 sm:px-6">
        <Dropzone
          dragOver={dragOver}
          fileName={fileName}
          title={title}
          macro={macro}
          inputRef={inputRef}
          onBrowse={() => inputRef.current?.click()}
          onDemo={() => loadText(demoMacroText(), DEMO_FILENAME)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            setDragOver(false);
          }}
          onDrop={onDrop}
          onInputChange={onInputChange}
        />

        {!macro ? <Steps /> : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-primary/50 bg-primary/10 px-4 py-3 text-sm"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p className="min-w-0 flex-1">{error}</p>
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-fg"
              aria-label="Dismiss error"
              onClick={() => setError(null)}
            >
              <X className="size-4" />
            </button>
          </div>
        ) : null}

        <ThresholdCard
          thresholds={thresholds}
          multiplier={multiplier}
          tickrate={tickrate}
          holdOnly={holdOnly}
          onHoldOnly={setHoldOnly}
          onChange={(key, value) => setThresholds((current) => withThreshold(current, key, value))}
          onReset={() => setThresholds(DEFAULT_THRESHOLDS)}
        />

        <StatsGrid counts={counts} total={assigned.length} />

        <PreviewTable
          rows={assigned}
          onEdit={editWindow}
          onReset={resetWindow}
          onRegenerate={regenerate}
          ready={ready}
          pinnedCount={pinnedCount}
          holdOnly={holdOnly}
        />

        <ExportBar
          ready={ready}
          clickCount={assigned.length}
          fieldLine={macro ? describeFields(macro.clicks) : ""}
          copied={copied}
          onDownload={download}
          onCopy={() => void copyJson()}
        />

        <footer className="flex flex-col items-start justify-between gap-3 border-t border-line pt-5 text-sm text-muted sm:flex-row sm:items-center">
          <p>© 2026 CakemanHD</p>
          <a
            className="inline-flex h-11 items-center gap-2 text-fg underline-offset-4 hover:text-primary hover:underline"
            href="https://github.com/CakemanGit"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Github className="size-4" aria-hidden="true" />
            github.com/CakemanGit
          </a>
        </footer>
      </main>
    </div>
  );
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-11 shrink-0 text-primary" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <rect x="7" y="7" width="18" height="18" rx="3" fill="var(--color-bg)" />
      <rect x="11" y="14.5" width="10" height="3" rx="1.5" fill="var(--color-accent)" />
    </svg>
  );
}

function TickrateSwitch({
  tickrate,
  onChange,
}: {
  tickrate: Tickrate;
  onChange: (tickrate: Tickrate) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Physics tickrate"
      className="grid w-full grid-cols-2 rounded-xl border border-line bg-surface p-1 sm:w-64"
    >
      {([240, 480] as const).map((rate) => {
        const selected = tickrate === rate;
        return (
          <button
            key={rate}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(rate)}
            className={`h-11 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              selected ? "bg-primary text-bg" : "text-muted hover:text-fg"
            }`}
          >
            {rate} TPS
          </button>
        );
      })}
    </div>
  );
}

function Dropzone({
  dragOver,
  fileName,
  title,
  macro,
  inputRef,
  onBrowse,
  onDemo,
  onDragOver,
  onDragLeave,
  onDrop,
  onInputChange,
}: {
  dragOver: boolean;
  fileName: string | null;
  title: string | null;
  macro: MacroFile | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onBrowse: () => void;
  onDemo: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onInputChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <section
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`rounded-xl border border-dashed px-4 py-5 sm:px-5 ${
        dragOver ? "border-primary bg-primary/10" : "border-line bg-surface"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".fwc,.json,application/json"
        className="sr-only"
        onChange={onInputChange}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-raised text-primary">
            {macro ? <FileJson className="size-5" /> : <Upload className="size-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">
              {macro ? fileName : "Drop a macro JSON"}
            </h2>
            <p className="text-sm text-muted">
              {macro
                ? `${macro.clicks.length} clicks · ${macro.label}${title ? ` · ${title}` : ""}`
                : "Root array, or actions, frames, clicks, inputs, data. hyper-5 / NaNDL exports."}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onBrowse}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line bg-raised px-4 text-sm font-semibold hover:border-muted"
          >
            <Upload className="size-4" aria-hidden="true" />
            Choose file
          </button>
          <button
            type="button"
            onClick={onDemo}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-accent/60 px-4 text-sm font-semibold text-accent hover:bg-accent/10"
          >
            <FileJson className="size-4" aria-hidden="true" />
            Load Demo JSON
          </button>
        </div>
      </div>
    </section>
  );
}

function Steps() {
  const steps = ["Load a macro", "Set the cutoffs", "Download the ready file"];
  return (
    <ol className="grid gap-2 sm:grid-cols-3">
      {steps.map((step, index) => (
        <li
          key={step}
          className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm"
        >
          <span className="grid size-8 place-items-center rounded-full bg-raised font-mono text-xs text-primary">
            {index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}

function ThresholdCard({
  thresholds,
  multiplier,
  tickrate,
  holdOnly,
  onHoldOnly,
  onChange,
  onReset,
}: {
  thresholds: Thresholds;
  multiplier: number;
  tickrate: Tickrate;
  holdOnly: boolean;
  onHoldOnly: (value: boolean) => void;
  onChange: (key: keyof Thresholds, value: number) => void;
  onReset: () => void;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Thresholds</h2>
          <p className="max-w-2xl text-sm text-muted">
            Base cutoffs are 240 TPS frames. 480 TPS multiplies each one by 2.{" "}
            {holdOnly
              ? "Hold Only measures the gap between presses of the same player. Releases keep the window of the press before them."
              : "A click uses the smaller gap to the previous or next entry."}
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          disabled={sameThresholds(thresholds, DEFAULT_THRESHOLDS)}
          className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-sm font-semibold text-muted enabled:hover:text-fg disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={holdOnly}
        onClick={() => onHoldOnly(!holdOnly)}
        className="mt-4 flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-bg px-4 py-3 text-left"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Hold Only</span>
          <span className="mt-0.5 block text-sm text-muted">
            Measure frame delta only between button presses, ignoring release events
          </span>
        </span>
        <span
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
            holdOnly ? "bg-primary" : "bg-raised"
          }`}
          aria-hidden="true"
        >
          <span
            className={`absolute top-0.5 size-6 rounded-full bg-fg shadow transition-transform ${
              holdOnly ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </span>
      </button>

      {tickrate === 480 ? (
        <p className="mt-3 text-sm font-medium text-accent">
          480 TPS is on. Comparison uses double the base cutoffs.
        </p>
      ) : null}

      <div className="mt-4 flex flex-col gap-3">
        {THRESHOLD_META.map(({ key, category }) => {
          const meta = categoryById(category);
          const base = thresholds[key];
          const live = base * multiplier;
          return (
            <div
              key={key}
              className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)_auto]"
            >
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${meta.textClass}`}>{meta.label}</p>
                <p className="font-mono text-xs text-muted">windows {meta.windows}</p>
              </div>
              <input
                className="fwc-range"
                type="range"
                min={0}
                max={SLIDER_MAX}
                step={1}
                value={Math.min(base, SLIDER_MAX)}
                aria-label={`${meta.label} cutoff`}
                aria-valuetext={`${live} frames`}
                onChange={(event) => onChange(key, Number(event.target.value))}
              />
              <div className="flex h-11 items-center justify-between gap-2 rounded-lg border border-line bg-bg pl-3 pr-1 sm:justify-end">
                <span className="font-mono text-sm text-muted">≤</span>
                <input
                  className="h-11 w-16 bg-transparent text-center font-mono text-sm tabular-nums"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={SLIDER_MAX}
                  aria-label={`${meta.label} base cutoff`}
                  value={base}
                  onChange={(event) => {
                    if (event.target.value === "") return;
                    onChange(key, Number(event.target.value));
                  }}
                />
                {multiplier === 2 ? (
                  <span className="pr-2 font-mono text-xs tabular-nums text-accent">×2 {live}</span>
                ) : (
                  <span className="sr-only">frames</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-4 border-t border-line pt-3 text-sm text-muted">
        Anything above the last cutoff is{" "}
        <span className="font-semibold text-cat-fifty">1/50</span>, windows 35–49.
        {multiplier === 2
          ? " The box stays on the 240 base. The violet number is the live cutoff."
          : " The box is the cutoff in frames."}
      </p>
    </section>
  );
}

function StatsGrid({
  counts,
  total,
}: {
  counts: Record<CategoryId, number>;
  total: number;
}) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Distribution</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {CATEGORIES.map((category, index) => {
          const count = counts[category.id];
          const share = total === 0 ? 0 : Math.round((count / total) * 100);
          return (
            <article
              key={category.id}
              aria-label={`${category.label}: ${count}`}
              data-cat={category.id}
              className={`overflow-hidden rounded-xl border border-line bg-surface ${
                index === CATEGORIES.length - 1 ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              <div className={`h-1 ${category.barClass}`} />
              <div className="p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold">{category.label}</p>
                  <p className="font-mono text-xs text-muted">{category.windows}</p>
                </div>
                <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${category.textClass}`}>
                  {count}
                </p>
                <p className="font-mono text-xs tabular-nums text-muted">{share}%</p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-raised">
                  <div className={`h-full ${category.barClass}`} style={{ width: `${share}%` }} />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function PreviewTable({
  rows,
  onEdit,
  onReset,
  onRegenerate,
  ready,
  pinnedCount,
  holdOnly,
}: {
  rows: AssignedClick[];
  onEdit: (index: number, value: number) => void;
  onReset: (index: number) => void;
  onRegenerate: () => void;
  ready: boolean;
  pinnedCount: number;
  holdOnly: boolean;
}) {
  const visible = rows.slice(0, PREVIEW_LIMIT);
  const hidden = Math.max(0, rows.length - visible.length);

  return (
    <section className="rounded-xl border border-line bg-surface">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="text-lg font-semibold">Preview</h2>
          <p className="text-sm text-muted">
            {rows.length === 0
              ? "The first 50 clicks will land here."
              : `First ${visible.length} of ${rows.length}. Edits are written into the download.`}
            {pinnedCount > 0 ? ` ${pinnedCount} hand edit${pinnedCount === 1 ? "" : "s"} kept.` : ""}
            {holdOnly && rows.length > 0
              ? " Releases stay in the file and copy the previous press."
              : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onRegenerate}
          disabled={!ready}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold enabled:hover:border-accent enabled:hover:text-accent disabled:opacity-40"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Regenerate
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
          <FileJson className="size-8 text-muted" aria-hidden="true" />
          <p className="font-medium">No clicks yet</p>
          <p className="max-w-sm text-sm text-muted">
            Load a macro or the demo. Every click is included in the file, even past this preview.
          </p>
        </div>
      ) : (
        <div className="max-h-[32rem] overflow-auto">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <caption className="sr-only">Generated frame windows</caption>
            <thead className="sticky top-0 bg-raised text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">№</th>
                <th scope="col" className="px-3 py-3 font-medium">Frame</th>
                <th scope="col" className="px-3 py-3 font-medium" title="Frames to the nearer neighbor">
                  Delta
                </th>
                <th scope="col" className="px-3 py-3 font-medium">Window</th>
                <th scope="col" className="px-4 py-3 font-medium">Category</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const category = categoryById(row.category);
                return (
                  <tr key={row.index} className={row.pinned ? "bg-accent/10" : "odd:bg-bg/40"}>
                    <td className="px-4 py-2 font-mono tabular-nums text-muted">{row.index + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-mono tabular-nums">{formatFrames(row.frame)}</div>
                      {row.press === undefined ? null : (
                        <div className={`text-xs ${row.press ? "text-accent" : "text-muted"}`}>
                          {row.press ? "Hold" : "Release"}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums">{formatFrames(row.delta)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        <input
                          className={`h-11 w-16 rounded-lg border bg-bg text-center font-mono text-sm tabular-nums ${
                            row.pinned ? "border-accent" : "border-line"
                          }`}
                          type="number"
                          inputMode="numeric"
                          min={WINDOW_MIN}
                          max={WINDOW_MAX}
                          aria-label={`Window for click ${row.index + 1}`}
                          value={row.window}
                          onChange={(event) => onEdit(row.index, Number(event.target.value))}
                        />
                        {row.pinned ? (
                          <button
                            type="button"
                            className="grid size-11 place-items-center rounded-lg text-muted hover:text-fg"
                            aria-label={`Reset click ${row.index + 1}`}
                            onClick={() => onReset(row.index)}
                          >
                            <Undo2 className="size-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-semibold ${category.badgeClass}`}
                      >
                        {category.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {hidden > 0 ? (
        <p className="border-t border-line px-4 py-3 text-sm text-muted sm:px-5">
          {hidden} more clicks are in the download and not shown here.
        </p>
      ) : null}
    </section>
  );
}

function ExportBar({
  ready,
  clickCount,
  fieldLine,
  copied,
  onDownload,
  onCopy,
}: {
  ready: boolean;
  clickCount: number;
  fieldLine: string;
  copied: boolean;
  onDownload: () => void;
  onCopy: () => void;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-semibold">Export</h2>
      <p className="mt-1 text-sm text-muted">
        {ready
          ? `${clickCount} clicks. Writes ${fieldLine}. Existing active and enabled flags are forced on.`
          : "Load a macro to export ready_for_gd.json."}
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onDownload}
          disabled={!ready}
          className="glow-primary inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-bg disabled:opacity-40 disabled:shadow-none"
        >
          <Download className="size-4" aria-hidden="true" />
          Download ready_for_gd.json
        </button>
        <button
          type="button"
          onClick={onCopy}
          disabled={!ready}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-line px-5 text-sm font-semibold enabled:hover:border-muted disabled:opacity-40"
        >
          {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied ? "Copied" : "Copy JSON"}
        </button>
      </div>
    </section>
  );
}

function describeFields(clicks: readonly ClickRecord[]): string {
  let windowCount = 0;
  let frameWindow = 0;
  let tolerance = 0;
  let added = 0;
  for (const click of clicks) {
    if ("window" in click) windowCount += 1;
    else if ("frameWindow" in click) frameWindow += 1;
    else if ("tolerance" in click) tolerance += 1;
    else added += 1;
  }
  const parts: string[] = [];
  if (windowCount) parts.push(`window × ${windowCount}`);
  if (frameWindow) parts.push(`frameWindow × ${frameWindow}`);
  if (tolerance) parts.push(`tolerance × ${tolerance}`);
  if (added) parts.push(`new window × ${added}`);
  return parts.join(", ") || "window";
}

async function writeClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) throw new Error("Could not copy JSON.");
  }
}
