export type LM = { x: number; y: number; z: number; v: number };

export type RawPoint = { x: number; y: number; z?: number; visibility?: number };

export const JOINT = {
  nose: 0,
  lEar: 7,
  rEar: 8,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
  lAnkle: 27,
  rAnkle: 28,
  lFoot: 31,
  rFoot: 32,
} as const;

export type View = "front" | "side" | "unknown";

export function toLandmarks(raw: RawPoint[] | null | undefined): LM[] | null {
  if (!raw || raw.length < 33) return null;
  return raw.slice(0, 33).map((p) => ({
    x: p.x,
    y: p.y,
    z: p.z ?? 0,
    v: p.visibility ?? 1,
  }));
}

export function mirrorLandmarks(points: LM[]): LM[] {
  return points.map((p) => ({ ...p, x: 1 - p.x, z: -p.z }));
}

/** Interior angle at b, in degrees, using x, y, and z. */
export function angle(a: LM, b: LM, c: LM): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const abz = a.z - b.z;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const cbz = c.z - b.z;
  const dot = abx * cbx + aby * cby + abz * cbz;
  const mag = Math.hypot(abx, aby, abz) * Math.hypot(cbx, cby, cbz);
  if (mag < 1e-6) return 180;
  const cos = Math.min(1, Math.max(-1, dot / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function dist2(a: LM, b: LM): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function dist3(a: LM, b: LM): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function mid(a: LM, b: LM): LM {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    v: Math.min(a.v, b.v),
  };
}

export function seen(p: LM | undefined, min = 0.45): p is LM {
  return !!p && p.v >= min && Number.isFinite(p.x) && Number.isFinite(p.y);
}

export function detectView(pts: LM[]): View {
  const nose = pts[JOINT.nose];
  const ls = pts[JOINT.lShoulder];
  const rs = pts[JOINT.rShoulder];
  const la = pts[JOINT.lAnkle];
  const ra = pts[JOINT.rAnkle];
  if (!seen(nose) || !seen(ls) || !seen(rs) || !seen(la) || !seen(ra)) return "unknown";
  const shoulder = dist2(ls, rs);
  const height = Math.abs(nose.y - (la.y + ra.y) / 2);
  if (height < 0.08) return "unknown";
  const ratio = shoulder / height;
  if (ratio >= 0.18) return "front";
  if (ratio <= 0.11) return "side";
  return "front";
}

/**
 * Peaks per minute. `minRise` is measured from the valley since the previous
 * accepted peak, so a fine sample rate does not hide a smooth wave.
 */
export function peakRatePerMin(
  values: number[],
  times: number[],
  minRise: number,
  minGapSec: number,
): number | null {
  if (values.length < 6 || times.length !== values.length) return null;
  const duration = times[times.length - 1] - times[0];
  if (duration < 3) return null;
  let peaks = 0;
  let lastPeakT = -1e9;
  let valley = values[0];
  for (let i = 1; i < values.length - 1; i++) {
    const v = values[i];
    if (v < valley) valley = v;
    const isPeak = v >= values[i - 1] && v > values[i + 1];
    if (!isPeak) continue;
    if (v - valley < minRise) continue;
    if (times[i] - lastPeakT < minGapSec) continue;
    peaks += 1;
    lastPeakT = times[i];
    valley = v;
  }
  if (peaks < 2) return null;
  return (peaks / duration) * 60;
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const midIndex = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return (sorted[midIndex - 1] + sorted[midIndex]) / 2;
  return sorted[midIndex];
}

export function std(values: number[]): number | null {
  if (values.length < 2) return null;
  const avg = mean(values);
  if (avg == null) return null;
  const variance = values.reduce((sum, v) => sum + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
