import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { visionLandmarksToPoints } from "./landmarks";

describe("vision landmarks", () => {
  it("keeps 33 points and treats a missing pose as invisible", () => {
    const points = visionLandmarksToPoints(undefined);
    assert.equal(points.length, 33);
    assert.equal(points[0].visibility, 0);
    assert.equal(points[32].visibility, 0);
  });

  it("copies normalized coordinates and prefers visibility over presence", () => {
    const landmarks = Array.from({ length: 33 }, (_, index) => ({
      x: index / 100,
      y: 0.4,
      z: -0.1,
      visibility: 0.8,
      presence: 0.2,
    }));
    const points = visionLandmarksToPoints(landmarks);
    assert.equal(points[16].x, 0.16);
    assert.equal(points[16].y, 0.4);
    assert.equal(points[16].z, -0.1);
    assert.equal(points[16].visibility, 0.8);
  });
});
