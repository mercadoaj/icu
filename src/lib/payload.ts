import { isSport, SPORT_IDS, type Hand, type Source, type SportId } from "./sports";
import type { Cue, MatchRead, ReadPayload, StyleRead, Tendency } from "./types";

const HANDS: Hand[] = ["left", "right"];
const SOURCES: Source[] = ["camera", "file", "sample"];
const CONFIDENCE = ["low", "ok", "high"] as const;

export function parseReadPayload(input: unknown): { ok: true; value: ReadPayload } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Read was empty." };
  const raw = input as Record<string, unknown>;
  if (raw.version !== 1) return { ok: false, error: "This read is from a different version." };
  if (typeof raw.sport !== "string" || !isSport(raw.sport)) return { ok: false, error: "Unknown sport." };
  if (typeof raw.hand !== "string" || !HANDS.includes(raw.hand as Hand)) return { ok: false, error: "Unknown handedness." };
  if (typeof raw.source !== "string" || !SOURCES.includes(raw.source as Source)) {
    return { ok: false, error: "Unknown source." };
  }
  const durationSec = finite(raw.durationSec);
  if (durationSec == null || durationSec < 0 || durationSec > 7200) return { ok: false, error: "Duration is off." };
  const formScore = raw.formScore == null ? null : finite(raw.formScore);
  if (raw.formScore != null && (formScore == null || formScore < 0 || formScore > 100)) {
    return { ok: false, error: "Form score is off." };
  }
  const visibleRatio = finite(raw.visibleRatio);
  if (visibleRatio == null || visibleRatio < 0 || visibleRatio > 1) return { ok: false, error: "Visibility is off." };
  if (typeof raw.confidence !== "string" || !CONFIDENCE.includes(raw.confidence as ReadPayload["confidence"])) {
    return { ok: false, error: "Confidence is off." };
  }
  const formNote = text(raw.formNote, 400);
  const viewHint = text(raw.viewHint, 240);
  const phaseLabel = text(raw.phaseLabel, 80);
  if (!formNote || !viewHint || !phaseLabel) return { ok: false, error: "The read is missing its notes." };
  const cues = cuesOf(raw.cues);
  const tendencies = tendenciesOf(raw.tendencies);
  const style = styleOf(raw.style);
  const match = matchOf(raw.match);
  const timeline = series(raw.timeline);
  const formTimeline = series(raw.formTimeline);
  if (!cues || !tendencies || style === undefined || !match || !timeline || !formTimeline) {
    return { ok: false, error: "The read is missing a section." };
  }
  const versus = raw.versusLast == null ? null : finite(raw.versusLast);
  if (raw.versusLast != null && (versus == null || Math.abs(versus) > 100)) {
    return { ok: false, error: "Comparison is off." };
  }
  return {
    ok: true,
    value: {
      version: 1,
      sport: raw.sport as SportId,
      hand: raw.hand as Hand,
      source: raw.source as Source,
      durationSec,
      formScore,
      formNote,
      cues,
      style,
      match,
      tendencies,
      timeline,
      formTimeline,
      confidence: raw.confidence as ReadPayload["confidence"],
      visibleRatio,
      viewHint,
      phaseLabel,
      versusLast: versus,
    },
  };
}

export function parseThumbnail(input: unknown): string | null | undefined {
  if (input == null || input === "") return null;
  if (typeof input !== "string") return undefined;
  if (!input.startsWith("data:image/jpeg;base64,")) return undefined;
  if (input.length > 90_000) return undefined;
  return input;
}

export function cleanCaption(input: unknown): string | null {
  if (input == null) return "";
  if (typeof input !== "string") return null;
  const textValue = input.replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (textValue.length > 280) return null;
  return textValue;
}

export function sportList(): readonly SportId[] {
  return SPORT_IDS;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (!clean || clean.length > max) return null;
  return clean;
}

function series(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length > 64) return null;
  const numbers: number[] = [];
  for (const item of value) {
    const n = finite(item);
    if (n == null || n < 0 || n > 1) return null;
    numbers.push(n);
  }
  return numbers;
}

function cuesOf(value: unknown): Cue[] | null {
  if (!Array.isArray(value) || value.length > 4) return null;
  const cues: Cue[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const cue = item as Record<string, unknown>;
    const title = text(cue.title, 120);
    const detail = text(cue.detail, 400);
    const id = text(cue.id, 40);
    const score = finite(cue.score);
    if (!title || !detail || !id || score == null || score < 0 || score > 100) return null;
    cues.push({ id, title, detail, score });
  }
  return cues;
}

function tendenciesOf(value: unknown): Tendency[] | null {
  if (!Array.isArray(value) || value.length > 5) return null;
  const items: Tendency[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const title = text(row.title, 140);
    const detail = text(row.detail, 400);
    const id = text(row.id, 40);
    if (!title || !detail || !id) return null;
    if (row.tone !== "watch" && row.tone !== "good") return null;
    items.push({ id, title, detail, tone: row.tone });
  }
  return items;
}

function styleOf(value: unknown): StyleRead | null | undefined {
  if (value == null) return null;
  if (typeof value !== "object") return undefined;
  const row = value as Record<string, unknown>;
  const id = text(row.id, 40);
  const name = text(row.name, 80);
  const summary = text(row.summary, 400);
  if (!id || !name || !summary || !Array.isArray(row.reasons) || row.reasons.length > 6) return undefined;
  const reasons: string[] = [];
  for (const reason of row.reasons) {
    const line = text(reason, 180);
    if (!line) return undefined;
    reasons.push(line);
  }
  return { id, name, summary, reasons };
}

function matchOf(value: unknown): MatchRead | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const headline = text(row.headline, 180);
  const detail = text(row.detail, 500);
  if (!headline || !detail || !Array.isArray(row.rows) || row.rows.length > 12) return null;
  const rows: { label: string; value: string }[] = [];
  for (const item of row.rows) {
    if (!item || typeof item !== "object") return null;
    const pair = item as Record<string, unknown>;
    const label = text(pair.label, 40);
    const cell = text(pair.value, 40);
    if (!label || !cell) return null;
    rows.push({ label, value: cell });
  }
  return { headline, detail, rows };
}
