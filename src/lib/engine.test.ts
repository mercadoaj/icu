import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { demoTennis, runSample } from "./engine";
import { angle, peakRatePerMin, type LM } from "./geometry";
import { parseReadPayload } from "./payload";
import { canPost } from "./report";
import { SAMPLE_LENGTH, sampleAt } from "./samples";
import { SPORT_IDS } from "./sports";

const point = (x: number, y: number, z = 0): LM => ({ x, y, z, v: 1 });

describe("geometry", () => {
  it("measures a right angle and a straight line", () => {
    assert.equal(Math.round(angle(point(1, 0), point(0, 0), point(0, 1))), 90);
    assert.equal(Math.round(angle(point(1, 0), point(0, 0), point(-1, 0))), 180);
  });

  it("counts a 176-step sine wave", () => {
    const values: number[] = [];
    const times: number[] = [];
    for (let t = 0; t <= 8; t += 0.05) {
      times.push(t);
      values.push(Math.sin(((2 * Math.PI * 176) / 60) * t));
    }
    const rate = peakRatePerMin(values, times, 0.2, 0.2);
    assert.ok(rate != null && rate > 168 && rate < 184, `cadence ${rate}`);
  });
});

describe("sample athletes", () => {
  const reads = Object.fromEntries(SPORT_IDS.map((sport) => [sport, runSample(sport, "right", sampleAt, SAMPLE_LENGTH[sport])]));

  it("names a style for each sport", () => {
    assert.equal(reads.badminton.style?.id, "jump-smash");
    assert.equal(reads.tennis.style?.id, "baseline");
    assert.equal(reads.pickleball.style?.id, "dinker");
    assert.equal(reads.padel.style?.id, "net");
    assert.equal(reads.running.style?.id, "metronome");
    assert.equal(reads.cycling.style?.id, "spinner");
  });

  it("keeps the four reads populated", () => {
    for (const sport of SPORT_IDS) {
      const read = reads[sport];
      assert.ok(read.formScore != null && read.formScore > 50);
      assert.ok(read.match.headline.length > 0);
      assert.ok(read.tendencies.length > 0);
      assert.equal(canPost(read), null);
    }
    assert.ok(reads.tennis.tendencies.some((item) => item.id === "late-backhand"));
    assert.ok(reads.running.tendencies.some((item) => item.id === "overstride-late"));
    assert.ok(reads.tennis.match.rows.some((row) => row.label === "Rallies" && row.value === "3"));
  });

  it("keeps running and cycling cadence in range", () => {
    const run = reads.running.match.rows.find((row) => row.label === "Cadence")?.value ?? "";
    const ride = reads.cycling.match.rows.find((row) => row.label === "Cadence")?.value ?? "";
    assert.ok(Number.parseInt(run, 10) > 168 && Number.parseInt(run, 10) < 186);
    assert.ok(Number.parseInt(ride, 10) > 85 && Number.parseInt(ride, 10) < 105);
  });

  it("reads a left-handed tennis sample as the same style", () => {
    const left = runSample("tennis", "left", sampleAt, SAMPLE_LENGTH.tennis);
    assert.equal(left.style?.id, "baseline");
  });
});

describe("stored reads", () => {
  it("accepts a real sample payload and rejects a bad sport", () => {
    const parsed = parseReadPayload(demoTennis());
    assert.equal(parsed.ok, true);
    const bad = parseReadPayload({ ...demoTennis(), sport: "golf" });
    assert.equal(bad.ok, false);
  });

  it("refuses a read that is too short to post", () => {
    const thin = { ...demoTennis(), durationSec: 1, visibleRatio: 0.1, formScore: null, style: null };
    assert.ok(canPost(thin));
  });
});
