import { mirrorLandmarks, toLandmarks, type RawPoint } from "./geometry";
import { measureFrame } from "./metrics";
import { buildPayload } from "./report";
import { SAMPLE_LENGTH, sampleAt } from "./samples";
import type { Hand, Source, SportId } from "./sports";
import type { ReadPayload, Sample, Swing } from "./types";

const SWING_SPEED = 2.55;

export class ReadEngine {
  private samples: Sample[] = [];
  private previous: ReturnType<typeof toLandmarks> = null;
  private previousT = 0;
  private swingFrames: Sample[] = [];
  private swings: Swing[] = [];
  private lastSwingT = -10;

  constructor(
    private sport: SportId,
    private hand: Hand,
    private source: Source,
  ) {}

  push(raw: RawPoint[] | null, t: number, mirror: boolean) {
    if (this.samples.length > 0 && t < this.samples[this.samples.length - 1].t) return;
    let points = toLandmarks(raw);
    if (points && mirror) points = mirrorLandmarks(points);
    const dt = this.previous ? t - this.previousT : 0;
    const sample = measureFrame({
      points,
      previous: this.previous,
      dt: dt > 0 ? dt : 0,
      t,
      hand: this.hand,
      sport: this.sport,
    });
    this.samples.push(sample);
    this.trackSwing(sample);
    if (points) {
      this.previous = points;
      this.previousT = t;
    }
    if (this.samples.length > 24000) {
      this.samples.splice(0, this.samples.length - 18000);
    }
  }

  payload(): ReadPayload {
    return buildPayload(this.sport, this.hand, this.source, this.samples, this.pendingSwings());
  }

  /** Swings so far, including one still in the air, without closing it. */
  private pendingSwings(): Swing[] {
    const frames = this.swingFrames;
    if (!frames.length) return this.swings;
    const peak = frames.reduce((best, frame) => (frame.wristSpeed > best.wristSpeed ? frame : best));
    if (peak.wristSpeed < SWING_SPEED || peak.t - this.lastSwingT < 0.34) return this.swings;
    const contact = frames.reduce((best, frame) =>
      (frame.wristRel ?? -9) > (best.wristRel ?? -9) ? frame : best,
    );
    return [...this.swings, toSwing(contact, peak.wristSpeed)];
  }

  private trackSwing(sample: Sample) {
    if (sample.ok && sample.wristSpeed >= 1.8) {
      this.swingFrames.push(sample);
      return;
    }
    this.commitSwing();
  }

  private commitSwing() {
    const frames = this.swingFrames;
    if (!frames.length) return;
    this.swingFrames = [];
    const peak = frames.reduce((best, frame) => (frame.wristSpeed > best.wristSpeed ? frame : best));
    if (peak.wristSpeed < SWING_SPEED || peak.t - this.lastSwingT < 0.34) return;
    const contact = frames.reduce((best, frame) =>
      (frame.wristRel ?? -9) > (best.wristRel ?? -9) ? frame : best,
    );
    this.swings.push(toSwing(contact, peak.wristSpeed));
    this.lastSwingT = peak.t;
  }
}

function toSwing(sample: Sample, speed: number): Swing {
  const rel = sample.wristRel ?? 0;
  const kind = rel > 0.4 ? "overhead" : rel > -0.55 ? "drive" : "low";
  const dx = sample.domX ?? 0;
  const side = dx > 0.12 ? "forehand" : dx < -0.08 ? "backhand" : "center";
  return {
    t: sample.t,
    kind,
    speed,
    twist: sample.twist,
    elbow: sample.elbowDom,
    side,
    offWrist: sample.offWristRel,
    knee: sample.knee,
  };
}

let cachedDemo: ReadPayload | null = null;

export function demoTennis(): ReadPayload {
  cachedDemo ??= runSample("tennis", "right", sampleAt, SAMPLE_LENGTH.tennis);
  return cachedDemo;
}

export function runSample(sport: SportId, hand: Hand, at: (sport: SportId, t: number, hand: Hand) => RawPoint[], seconds: number): ReadPayload {
  const engine = new ReadEngine(sport, hand, "sample");
  const step = 1 / 20;
  for (let t = 0; t <= seconds; t += step) {
    engine.push(at(sport, t, hand), Math.round(t * 1000) / 1000, false);
  }
  return engine.payload();
}
