import {
  JOINT,
  angle,
  clamp,
  detectView,
  dist2,
  dist3,
  mid,
  seen,
  type LM,
  type View,
} from "./geometry";
import { familyOf, type Hand, type SportId } from "./sports";
import type { Sample } from "./types";

export type MeasureInput = {
  points: LM[] | null;
  previous: LM[] | null;
  dt: number;
  t: number;
  hand: Hand;
  sport: SportId;
};

function scoreBand(value: number, ideal: number, tolerance: number, floor = 25): number {
  const delta = Math.abs(value - ideal);
  if (delta <= tolerance) return clamp(100 - delta * (20 / tolerance), 80, 100);
  return clamp(100 - delta * 2.2, floor, 80);
}

export function frameForm(sport: SportId, sample: Omit<Sample, "form">): number | null {
  const family = familyOf(sport);
  const parts: number[] = [];
  if (family === "racquet") {
    if (sample.knee != null) parts.push(scoreBand(sample.knee, 150, 14, 30));
    if (sample.view === "front" && sample.stance != null) {
      parts.push(scoreBand(sample.stance, 1.25, 0.35, 35));
    }
    if (sample.trunk != null && sample.wristSpeed < 1.2) {
      parts.push(scoreBand(Math.abs(sample.trunk), 6, 8, 30));
    }
    if (sample.wristSpeed >= 2.4 && sample.wristRel != null && sample.wristRel > 0.48 && sample.elbowDom != null) {
      parts.push(sample.elbowDom >= 158 ? 92 : scoreBand(sample.elbowDom, 168, 10, 28));
    }
    if (
      sample.view === "front" &&
      sample.wristSpeed >= 2.4 &&
      sample.wristRel != null &&
      sample.wristRel <= 0.48 &&
      sample.wristRel >= -0.12 &&
      sample.twist != null
    ) {
      parts.push(sample.twist >= 18 ? 90 : clamp(40 + sample.twist * 2, 30, 78));
    }
  } else if (family === "run") {
    if (sample.trunk != null && sample.view === "side") parts.push(scoreBand(sample.trunk, 8, 6, 28));
    if (sample.elbowMean != null) parts.push(scoreBand(sample.elbowMean, 92, 18, 30));
    if (sample.footAhead != null && sample.footAhead > 0.05) {
      parts.push(clamp(100 - Math.max(0, sample.footAhead - 0.06) * 280, 20, 100));
    }
  } else {
    if (sample.elbowMean != null) parts.push(scoreBand(sample.elbowMean, 155, 18, 30));
    if (sample.shrug != null) parts.push(scoreBand(sample.shrug, 0.34, 0.08, 30));
    if (sample.kneeExt != null && sample.kneeExt >= 130) {
      parts.push(scoreBand(sample.kneeExt, 146, 10, 25));
    }
    if (sample.torsoAngle != null) parts.push(scoreBand(sample.torsoAngle, 42, 14, 40));
  }
  if (parts.length === 0) return null;
  return parts.reduce((sum, part) => sum + part, 0) / parts.length;
}

export function measureFrame(input: MeasureInput): Sample {
  const { points, previous, dt, t, hand, sport } = input;
  const blank: Sample = {
    t,
    ok: false,
    view: "unknown",
    intensity: 0,
      knee: null,
      kneeL: null,
      kneeR: null,
      kneeAsym: null,
    elbowDom: null,
    trunk: null,
    twist: null,
    stance: null,
    wristRel: null,
    offWristRel: null,
    hipX: null,
    footAhead: null,
    footY: null,
    torsoAngle: null,
    kneeExt: null,
    shrug: null,
    elbowMean: null,
    wristSpeed: 0,
    domX: null,
    cycle: null,
    form: null,
  };
  if (!points) return blank;

  const ls = points[JOINT.lShoulder];
  const rs = points[JOINT.rShoulder];
  const lh = points[JOINT.lHip];
  const rh = points[JOINT.rHip];
  const nose = points[JOINT.nose];
  if (!seen(ls) || !seen(rs) || !seen(lh) || !seen(rh)) return blank;

  const view: View = detectView(points);
  const shoulder = mid(ls, rs);
  const hip = mid(lh, rh);
  const torso = Math.max(0.05, dist2(shoulder, hip));
  const domShoulder = hand === "right" ? rs : ls;
  const offShoulder = hand === "right" ? ls : rs;
  const domElbow = hand === "right" ? points[JOINT.rElbow] : points[JOINT.lElbow];
  const offElbow = hand === "right" ? points[JOINT.lElbow] : points[JOINT.rElbow];
  const domWrist = hand === "right" ? points[JOINT.rWrist] : points[JOINT.lWrist];
  const offWrist = hand === "right" ? points[JOINT.lWrist] : points[JOINT.rWrist];
  const lk = points[JOINT.lKnee];
  const rk = points[JOINT.rKnee];
  const la = points[JOINT.lAnkle];
  const ra = points[JOINT.rAnkle];

  let knee: number | null = null;
  let kneeL: number | null = null;
  let kneeR: number | null = null;
  let kneeAsym: number | null = null;
  let kneeExt: number | null = null;
  let domKnee: number | null = null;
  if (seen(lk) && seen(rk) && seen(la) && seen(ra)) {
    kneeL = angle(lh, lk, la);
    kneeR = angle(rh, rk, ra);
    knee = (kneeL + kneeR) / 2;
    kneeAsym = Math.abs(kneeL - kneeR);
    kneeExt = Math.max(kneeL, kneeR);
    domKnee = hand === "right" ? kneeR : kneeL;
  }

  let elbowDom: number | null = null;
  let elbowOff: number | null = null;
  if (seen(domElbow) && seen(domWrist) && seen(domShoulder)) {
    elbowDom = angle(domShoulder, domElbow, domWrist);
  }
  if (seen(offElbow) && seen(offWrist) && seen(offShoulder)) {
    elbowOff = angle(offShoulder, offElbow, offWrist);
  }
  const elbowMean =
    elbowDom != null && elbowOff != null ? (elbowDom + elbowOff) / 2 : (elbowDom ?? elbowOff);

  const facing = seen(nose) && Math.abs(nose.x - hip.x) > 0.012 ? Math.sign(nose.x - hip.x) : 1;
  const trunk = (Math.atan2((shoulder.x - hip.x) * facing, hip.y - shoulder.y) * 180) / Math.PI;

  let twist: number | null = null;
  if (view === "front") {
    const shoulder3 = dist3(ls, rs);
    const shoulder2 = dist2(ls, rs);
    if (shoulder3 > 0.02) {
      const ratio = clamp(shoulder2 / shoulder3, 0, 1);
      twist = (Math.acos(ratio) * 180) / Math.PI;
    }
  }

  let stance: number | null = null;
  if (view === "front" && seen(la) && seen(ra)) {
    const shoulderWidth = Math.max(0.02, dist2(ls, rs));
    stance = dist2(la, ra) / shoulderWidth;
  }

  const wristRel = seen(domWrist) ? (shoulder.y - domWrist.y) / torso : null;
  const offWristRel = seen(offWrist) ? (shoulder.y - offWrist.y) / torso : null;
  const domX = seen(domWrist) ? (domWrist.x - shoulder.x) / torso * (hand === "right" ? 1 : -1) : null;

  let wristSpeed = 0;
  let intensity = 0;
  if (previous && dt >= 0.016 && dt <= 0.45) {
    const prevShoulder = mid(previous[JOINT.lShoulder], previous[JOINT.rShoulder]);
    const prevHip = mid(previous[JOINT.lHip], previous[JOINT.rHip]);
    const prevTorso = Math.max(0.05, dist2(prevShoulder, prevHip));
    const scale = (torso + prevTorso) / 2;
    const prevWrist = hand === "right" ? previous[JOINT.rWrist] : previous[JOINT.lWrist];
    if (seen(domWrist) && seen(prevWrist)) {
      wristSpeed = dist2(domWrist, prevWrist) / scale / dt;
    }
    intensity = dist2(hip, prevHip) / scale / dt;
  }

  let footAhead: number | null = null;
  let footY: number | null = null;
  if (view === "side" && seen(la) && seen(ra)) {
    const lower = la.y >= ra.y ? la : ra;
    footY = lower.y;
    footAhead = ((lower.x - hip.x) * facing) / torso;
  }

  let torsoAngle: number | null = null;
  if (view === "side") {
    torsoAngle =
      (Math.atan2(Math.abs(hip.y - shoulder.y), Math.abs(shoulder.x - hip.x)) * 180) / Math.PI;
  }

  let shrug: number | null = null;
  const le = points[JOINT.lEar];
  const re = points[JOINT.rEar];
  const shrugParts: number[] = [];
  if (seen(le)) shrugParts.push(dist2(le, ls) / torso);
  if (seen(re)) shrugParts.push(dist2(re, rs) / torso);
  if (shrugParts.length > 0) {
    shrug = shrugParts.reduce((sum, part) => sum + part, 0) / shrugParts.length;
  }

  const cycle = familyOf(sport) === "run" ? hip.y : familyOf(sport) === "ride" ? domKnee : null;

  const partial: Omit<Sample, "form"> = {
    t,
    ok: true,
    view,
    intensity,
    knee,
    kneeL,
    kneeR,
    kneeAsym,
    elbowDom,
    trunk,
    twist,
    stance,
    wristRel,
    offWristRel,
    hipX: hip.x,
    footAhead,
    footY,
    torsoAngle,
    kneeExt,
    shrug,
    elbowMean,
    wristSpeed,
    domX,
    cycle,
  };
  return { ...partial, form: frameForm(sport, partial) };
}
