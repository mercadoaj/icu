import { JOINT, type RawPoint } from "./geometry";
import type { Hand, SportId } from "./sports";

export const SAMPLE_LENGTH: Record<SportId, number> = {
  badminton: 24,
  tennis: 24,
  pickleball: 24,
  padel: 24,
  running: 20,
  cycling: 20,
};

type Pt = { x: number; y: number; z: number; v: number };

function blank(): Pt[] {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.4, z: 0, v: 0 }));
}

function put(pts: Pt[], index: number, x: number, y: number, z = 0) {
  pts[index] = { x, y, z, v: 1 };
}

function legSide(hip: Pt, kneeAngle: number, thighDeg: number): { knee: Pt; ankle: Pt; foot: Pt } {
  const thigh = 0.16;
  const shin = 0.16;
  const th = (thighDeg * Math.PI) / 180;
  const flex = ((180 - kneeAngle) * Math.PI) / 180;
  const knee: Pt = {
    x: hip.x + Math.sin(th) * thigh,
    y: hip.y + Math.cos(th) * thigh,
    z: hip.z,
    v: 1,
  };
  const ankle: Pt = {
    x: knee.x + Math.sin(th) * Math.cos(flex) * shin + Math.cos(th) * Math.sin(flex) * shin,
    y: knee.y + Math.cos(th) * Math.cos(flex) * shin - Math.sin(th) * Math.sin(flex) * shin,
    z: knee.z,
    v: 1,
  };
  const foot: Pt = { x: ankle.x + 0.03, y: ankle.y + 0.015, z: ankle.z, v: 1 };
  return { knee, ankle, foot };
}

function legFront(hip: Pt, kneeAngle: number, outward: number): { knee: Pt; ankle: Pt; foot: Pt } {
  const thigh = 0.16;
  const shin = 0.155;
  const flex = ((180 - kneeAngle) * Math.PI) / 180;
  const knee: Pt = { x: hip.x + outward * 0.02, y: hip.y + thigh, z: hip.z, v: 1 };
  const ankle: Pt = {
    x: knee.x + outward * 0.03,
    y: knee.y + Math.cos(flex) * shin,
    z: knee.z - Math.sin(flex) * shin,
    v: 1,
  };
  const foot: Pt = { x: ankle.x + outward * 0.02, y: ankle.y + 0.02, z: ankle.z, v: 1 };
  return { knee, ankle, foot };
}

function arm(
  shoulder: Pt,
  elbowAngle: number,
  elevationDeg: number,
  side: number,
): { elbow: Pt; wrist: Pt } {
  const upper = 0.11;
  const fore = 0.11;
  const el = (elevationDeg * Math.PI) / 180;
  const ux = Math.sin(el) * side;
  const uy = Math.cos(el);
  const elbow: Pt = {
    x: shoulder.x + ux * upper,
    y: shoulder.y + uy * upper,
    z: shoulder.z,
    v: 1,
  };
  const bend = ((180 - elbowAngle) * Math.PI) / 180;
  const fx = ux * Math.cos(bend) - uy * Math.sin(bend);
  const fy = ux * Math.sin(bend) + uy * Math.cos(bend);
  const wrist: Pt = { x: elbow.x + fx * fore, y: elbow.y + fy * fore, z: elbow.z, v: 1 };
  return { elbow, wrist };
}

function shoulders(midX: number, midY: number, width: number, twistDeg: number) {
  const rad = (twistDeg * Math.PI) / 180;
  const half = (width / 2) * Math.cos(rad);
  const z = (width / 2) * Math.sin(rad);
  const left: Pt = { x: midX - half, y: midY, z, v: 1 };
  const right: Pt = { x: midX + half, y: midY, z: -z, v: 1 };
  return { left, right, mid: { x: midX, y: midY, z: 0, v: 1 } };
}

type RacquetMix = "drives" | "smash" | "dink" | "volley";

function mixOf(sport: SportId): RacquetMix {
  if (sport === "badminton") return "smash";
  if (sport === "pickleball") return "dink";
  if (sport === "padel") return "volley";
  return "drives";
}

function pulse(u: number, width: number): number {
  const x = (u - 0.58) / width;
  return Math.exp(-x * x);
}

function racquetAt(t: number, mix: RacquetMix): Pt[] {
  const pts = blank();
  const windows: Array<[number, number]> = [
    [2.4, 7.4],
    [9.0, 14.2],
    [15.8, 22.2],
  ];
  const inRally = windows.some(([start, end]) => t >= start && t < end);
  const period = 1.15;
  const index = Math.floor(t / period);
  const u = (t % period) / period;
  let kind: "overhead" | "drive" | "backhand" | "dink" | "volley" | "lob" = "drive";
  if (mix === "drives") kind = index % 5 === 4 ? "backhand" : "drive";
  if (mix === "smash") kind = index % 5 === 4 ? "dink" : "overhead";
  if (mix === "dink") kind = index % 8 === 7 ? "drive" : "dink";
  if (mix === "volley") kind = index % 6 === 5 ? "lob" : "volley";

  const late = t >= 16;
  const ready = {
    elevD: mix === "dink" ? 6 : 22,
    elbowD: mix === "dink" ? 118 : 152,
    elevO: 18,
    elbowO: 148,
    twist: 4,
    knee: late ? 176 : 156,
    reach: 1,
  };
  const target = { ...ready };
  let width = 0.14;
  if (kind === "overhead") {
    target.elevD = 164;
    target.elbowD = 170;
    target.elevO = 152;
    target.elbowO = 164;
    target.twist = 24;
    target.knee = late ? 170 : 144;
    width = 0.1;
  } else if (kind === "drive") {
    target.elevD = 96;
    target.elbowD = 140;
    target.twist = late ? 11 : 27;
    target.knee = late ? 170 : 144;
    target.elevO = 36;
    width = 0.12;
  } else if (kind === "backhand") {
    target.elevD = 86;
    target.elbowD = 134;
    target.twist = 7;
    target.reach = -1;
    target.knee = late ? 170 : 146;
    target.elevO = 28;
    width = 0.13;
  } else if (kind === "dink") {
    target.elevD = 50;
    target.elbowD = 100;
    target.twist = 6;
    target.knee = 138;
    target.elevO = 16;
    width = 0.09;
  } else if (kind === "volley") {
    target.elevD = 112;
    target.elbowD = 118;
    target.twist = 12;
    target.knee = 142;
    target.elevO = 36;
    width = 0.11;
  } else {
    target.elevD = 158;
    target.elbowD = 166;
    target.twist = 18;
    target.knee = 150;
    target.elevO = 150;
    width = 0.28;
  }

  const k = inRally ? pulse(u, width) : 0;
  const blend = (a: number, b: number) => a + (b - a) * k;
  const knee = blend(ready.knee, target.knee);
  const twist = blend(ready.twist, target.twist);
  const sh = shoulders(0.5, 0.34, 0.2, twist);
  put(pts, JOINT.lShoulder, sh.left.x, sh.left.y, sh.left.z);
  put(pts, JOINT.rShoulder, sh.right.x, sh.right.y, sh.right.z);
  const hipY = 0.54;
  const hipSpread = 0.07;
  const hipL: Pt = { x: 0.5 - hipSpread, y: hipY, z: 0, v: 1 };
  const hipR: Pt = { x: 0.5 + hipSpread, y: hipY, z: 0, v: 1 };
  put(pts, JOINT.lHip, hipL.x, hipL.y, hipL.z);
  put(pts, JOINT.rHip, hipR.x, hipR.y, hipR.z);
  const leftLeg = legFront(hipL, knee, -1);
  const rightLeg = legFront(hipR, knee, 1);
  put(pts, JOINT.lKnee, leftLeg.knee.x, leftLeg.knee.y, leftLeg.knee.z);
  put(pts, JOINT.rKnee, rightLeg.knee.x, rightLeg.knee.y, rightLeg.knee.z);
  put(pts, JOINT.lAnkle, leftLeg.ankle.x, leftLeg.ankle.y, leftLeg.ankle.z);
  put(pts, JOINT.rAnkle, rightLeg.ankle.x, rightLeg.ankle.y, rightLeg.ankle.z);
  put(pts, JOINT.lFoot, leftLeg.foot.x, leftLeg.foot.y, leftLeg.foot.z);
  put(pts, JOINT.rFoot, rightLeg.foot.x, rightLeg.foot.y, rightLeg.foot.z);

  const reach = k > 0.45 ? target.reach : 1;
  const rightArm = arm(sh.right, blend(ready.elbowD, target.elbowD), blend(ready.elevD, target.elevD), reach);
  const leftArm = arm(
    sh.left,
    blend(ready.elbowO, target.elbowO),
    blend(ready.elevO, target.elevO),
    -1,
  );
  put(pts, JOINT.rElbow, rightArm.elbow.x, rightArm.elbow.y, rightArm.elbow.z);
  put(pts, JOINT.rWrist, rightArm.wrist.x, rightArm.wrist.y, rightArm.wrist.z);
  put(pts, JOINT.lElbow, leftArm.elbow.x, leftArm.elbow.y, leftArm.elbow.z);
  put(pts, JOINT.lWrist, leftArm.wrist.x, leftArm.wrist.y, leftArm.wrist.z);
  put(pts, JOINT.nose, 0.5, 0.24, 0);
  put(pts, JOINT.lEar, 0.47, 0.26, 0);
  put(pts, JOINT.rEar, 0.53, 0.26, 0);
  return pts;
}

function runAt(t: number): Pt[] {
  const pts = blank();
  const stepHz = 176 / 60;
  const phase = t * stepHz * Math.PI * 2;
  const late = t >= 13.5;
  const bias = late ? 28 : -10;
  const kneeA = 118 + 46 * Math.cos(phase);
  const kneeB = 118 + 46 * Math.cos(phase + Math.PI);
  const thighA = bias + 30 * Math.sin(phase);
  const thighB = bias + 30 * Math.sin(phase + Math.PI);
  const bounce = 0.011 * Math.sin(phase);
  const hipX = 0.46;
  const hipY = 0.52 + bounce;
  const lean = 0.045;
  const shoulder: Pt = { x: hipX + lean, y: hipY - 0.2, z: 0, v: 1 };
  const hip: Pt = { x: hipX, y: hipY, z: 0, v: 1 };
  const width = 0.018;
  put(pts, JOINT.lShoulder, shoulder.x, shoulder.y, -width);
  put(pts, JOINT.rShoulder, shoulder.x + 0.004, shoulder.y, width);
  put(pts, JOINT.lHip, hip.x, hip.y, -0.012);
  put(pts, JOINT.rHip, hip.x + 0.004, hip.y, 0.012);
  const near = legSide({ ...hip, z: 0.012, v: 1 }, kneeA, thighA);
  const far = legSide({ ...hip, x: hip.x + 0.004, z: -0.012, v: 1 }, kneeB, thighB);
  put(pts, JOINT.rKnee, near.knee.x, near.knee.y, near.knee.z);
  put(pts, JOINT.rAnkle, near.ankle.x, near.ankle.y, near.ankle.z);
  put(pts, JOINT.rFoot, near.foot.x, near.foot.y, near.foot.z);
  put(pts, JOINT.lKnee, far.knee.x, far.knee.y, far.knee.z);
  put(pts, JOINT.lAnkle, far.ankle.x, far.ankle.y, far.ankle.z);
  put(pts, JOINT.lFoot, far.foot.x, far.foot.y, far.foot.z);
  const armPhase = phase + Math.PI;
  const right = arm(
    { ...shoulder, z: width, v: 1 },
    96,
    28 + 18 * Math.sin(armPhase),
    1,
  );
  const left = arm(shoulder, 94, 28 + 18 * Math.sin(armPhase + Math.PI), -1);
  put(pts, JOINT.rElbow, right.elbow.x, right.elbow.y, right.elbow.z);
  put(pts, JOINT.rWrist, right.wrist.x, right.wrist.y, right.wrist.z);
  put(pts, JOINT.lElbow, left.elbow.x, left.elbow.y, left.elbow.z);
  put(pts, JOINT.lWrist, left.wrist.x, left.wrist.y, left.wrist.z);
  put(pts, JOINT.nose, hipX + 0.08, shoulder.y - 0.07, 0);
  put(pts, JOINT.lEar, hipX + 0.05, shoulder.y - 0.04, -0.01);
  put(pts, JOINT.rEar, hipX + 0.055, shoulder.y - 0.04, 0.01);
  return pts;
}

function rideAt(t: number): Pt[] {
  const pts = blank();
  const rpm = 96;
  const ang = t * (rpm / 60) * Math.PI * 2;
  const kneeR = 110 + 38 * Math.cos(ang);
  const kneeL = 110 + 38 * Math.cos(ang + Math.PI);
  const thighR = 8 + 26 * Math.sin(ang);
  const thighL = 8 + 26 * Math.sin(ang + Math.PI);
  const hip: Pt = { x: 0.56, y: 0.52, z: 0, v: 1 };
  const shoulder: Pt = { x: 0.4, y: 0.376, z: 0, v: 1 };
  put(pts, JOINT.lHip, hip.x, hip.y, -0.01);
  put(pts, JOINT.rHip, hip.x + 0.006, hip.y, 0.01);
  put(pts, JOINT.lShoulder, shoulder.x, shoulder.y, -0.012);
  put(pts, JOINT.rShoulder, shoulder.x + 0.008, shoulder.y, 0.012);
  const near = legSide({ ...hip, x: hip.x + 0.006, z: 0.01, v: 1 }, kneeR, thighR);
  const far = legSide({ ...hip, z: -0.01, v: 1 }, kneeL, thighL);
  put(pts, JOINT.rKnee, near.knee.x, near.knee.y, near.knee.z);
  put(pts, JOINT.rAnkle, near.ankle.x, near.ankle.y, near.ankle.z);
  put(pts, JOINT.rFoot, near.foot.x, near.foot.y, near.foot.z);
  put(pts, JOINT.lKnee, far.knee.x, far.knee.y, far.knee.z);
  put(pts, JOINT.lAnkle, far.ankle.x, far.ankle.y, far.ankle.z);
  put(pts, JOINT.lFoot, far.foot.x, far.foot.y, far.foot.z);
  const right = arm({ ...shoulder, x: shoulder.x + 0.008, z: 0.012, v: 1 }, 156, 70, 1);
  const left = arm(shoulder, 154, 68, -1);
  put(pts, JOINT.rElbow, right.elbow.x, right.elbow.y, right.elbow.z);
  put(pts, JOINT.rWrist, right.wrist.x, right.wrist.y, right.wrist.z);
  put(pts, JOINT.lElbow, left.elbow.x, left.elbow.y, left.elbow.z);
  put(pts, JOINT.lWrist, left.wrist.x, left.wrist.y, left.wrist.z);
  put(pts, JOINT.nose, shoulder.x - 0.02, shoulder.y - 0.07, 0);
  put(pts, JOINT.rEar, shoulder.x + 0.01, shoulder.y - 0.045, 0.01);
  put(pts, JOINT.lEar, shoulder.x + 0.005, shoulder.y - 0.045, -0.01);
  return pts;
}

const SIDE_PAIRS: Array<[number, number]> = [
  [1, 4],
  [2, 5],
  [3, 6],
  [7, 8],
  [9, 10],
  [11, 12],
  [13, 14],
  [15, 16],
  [17, 18],
  [19, 20],
  [21, 22],
  [23, 24],
  [25, 26],
  [27, 28],
  [29, 30],
  [31, 32],
];

export function sampleAt(sport: SportId, t: number, hand: Hand): RawPoint[] {
  const pts = sport === "running" ? runAt(t) : sport === "cycling" ? rideAt(t) : racquetAt(t, mixOf(sport));
  const body = hand === "left" ? swapSides(pts) : pts;
  return body.map((p) =>
    hand === "left"
      ? { x: 1 - p.x, y: p.y, z: -p.z, visibility: p.v }
      : { x: p.x, y: p.y, z: p.z, visibility: p.v },
  );
}

function swapSides(pts: Pt[]): Pt[] {
  const next = pts.map((p) => ({ ...p }));
  for (const [left, right] of SIDE_PAIRS) {
    next[left] = pts[right];
    next[right] = pts[left];
  }
  return next;
}
