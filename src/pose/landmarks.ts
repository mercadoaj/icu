import type { RawPoint } from "../lib/geometry";

export type VisionLandmark = {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
  presence?: number;
};

/** Map a MediaPipe pose, in landmark order, onto the 33 points the read engine expects. */
export function visionLandmarksToPoints(landmarks: VisionLandmark[] | undefined): RawPoint[] {
  return Array.from({ length: 33 }, (_, index) => {
    const point = landmarks?.[index];
    if (!point) return { x: 0, y: 0, z: 0, visibility: 0 };
    return {
      x: point.x,
      y: point.y,
      z: point.z ?? 0,
      visibility: point.visibility ?? point.presence ?? 0,
    };
  });
}
