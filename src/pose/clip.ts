import type { RawPoint } from "../lib/geometry";

export async function readClip(_path: string): Promise<Array<{ t: number; points: RawPoint[] }>> {
  throw new Error("Clip reading runs in the Android and iOS app.");
}
