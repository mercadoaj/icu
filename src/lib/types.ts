import type { Hand, Source, SportId } from "./sports";

export type Cue = {
  id: string;
  title: string;
  detail: string;
  score: number;
};

export type Tendency = {
  id: string;
  title: string;
  detail: string;
  tone: "watch" | "good";
};

export type StyleRead = {
  id: string;
  name: string;
  summary: string;
  reasons: string[];
};

export type MatchRead = {
  headline: string;
  detail: string;
  rows: { label: string; value: string }[];
};

export type ReadPayload = {
  version: 1;
  sport: SportId;
  hand: Hand;
  source: Source;
  durationSec: number;
  formScore: number | null;
  formNote: string;
  cues: Cue[];
  style: StyleRead | null;
  match: MatchRead;
  tendencies: Tendency[];
  timeline: number[];
  formTimeline: number[];
  confidence: "low" | "ok" | "high";
  visibleRatio: number;
  viewHint: string;
  phaseLabel: string;
  versusLast: number | null;
};

export type Sample = {
  t: number;
  ok: boolean;
  view: "front" | "side" | "unknown";
  intensity: number;
  knee: number | null;
  kneeL: number | null;
  kneeR: number | null;
  kneeAsym: number | null;
  elbowDom: number | null;
  trunk: number | null;
  twist: number | null;
  stance: number | null;
  wristRel: number | null;
  offWristRel: number | null;
  hipX: number | null;
  footAhead: number | null;
  footY: number | null;
  torsoAngle: number | null;
  kneeExt: number | null;
  shrug: number | null;
  elbowMean: number | null;
  wristSpeed: number;
  domX: number | null;
  cycle: number | null;
  form: number | null;
};

export type SwingKind = "overhead" | "drive" | "low";
export type SwingSide = "forehand" | "backhand" | "center";

export type Swing = {
  t: number;
  kind: SwingKind;
  speed: number;
  twist: number | null;
  elbow: number | null;
  side: SwingSide;
  offWrist: number | null;
  knee: number | null;
};
