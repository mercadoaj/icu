import { readPoseVideo } from "@yosefsabag/mediapipe-pose";
import type { RawPoint } from "../lib/geometry";
import { landmarksToPoints } from "./points";

export async function readClip(
  path: string,
  _onProgress?: (done: number, total: number) => void,
): Promise<Array<{ t: number; points: RawPoint[] }>> {
  const frames = await readPoseVideo({
    path,
    sampleFrameRate: 8,
    poseModel: "lite",
    maxPoseCount: 1,
  });
  return frames.map((frame) => ({
    t: frame.timestampMs / 1000,
    points: landmarksToPoints(frame.landmarks),
  }));
}
