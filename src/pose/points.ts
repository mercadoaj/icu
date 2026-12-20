import { LANDMARK_NAMES, type NamedLandmarks } from "@yosefsabag/mediapipe-pose";
import type { RawPoint } from "../lib/geometry";

export function landmarksToPoints(landmarks: NamedLandmarks): RawPoint[] {
  return LANDMARK_NAMES.map((name) => {
    const point = landmarks[name];
    if (!point) return { x: 0, y: 0, z: 0, visibility: 0 };
    return { x: point.x, y: point.y, z: point.z, visibility: point.visibility };
  });
}
