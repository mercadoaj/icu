import type { RawPoint } from "../lib/geometry";
import { visionLandmarksToPoints, type VisionLandmark } from "./landmarks";

const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs";
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

const SAMPLE_FPS = 8;
const MAX_SECONDS = 120;

type Landmarker = {
  detectForVideo: (image: CanvasImageSource, timestamp: number) => { landmarks: VisionLandmark[][] };
};

type VisionFileset = unknown;

type VisionModule = {
  FilesetResolver: { forVisionTasks: (path: string) => Promise<VisionFileset> };
  PoseLandmarker: {
    createFromOptions: (
      fileset: VisionFileset,
      options: {
        baseOptions: { modelAssetPath: string; delegate: "CPU" | "GPU" };
        runningMode: "VIDEO";
        numPoses: number;
      },
    ) => Promise<Landmarker>;
  };
};

let landmarkerPromise: Promise<Landmarker> | null = null;
let clockMs = 0;

export async function readClip(
  path: string,
  onProgress?: (done: number, total: number) => void,
): Promise<Array<{ t: number; points: RawPoint[] }>> {
  const landmarker = await getLandmarker();
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = path;
  video.style.position = "fixed";
  video.style.left = "-9999px";
  video.style.width = "160px";
  document.body.appendChild(video);
  try {
    await waitForEvent(video, "loadedmetadata", "That video could not be opened.");
    const duration = await videoDuration(video);
    if (duration < 0.4) throw new Error("That clip is too short to read.");
    if (duration > MAX_SECONDS) throw new Error("That clip is too long. Trim it under two minutes.");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight, 1));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("This browser could not read the video frames.");
    const step = 1 / SAMPLE_FPS;
    const total = Math.max(1, Math.ceil(duration / step));
    const frames: Array<{ t: number; points: RawPoint[] }> = [];
    for (let index = 0; index < total; index++) {
      const t = Math.min(duration - 0.001, index * step);
      await seekVideo(video, Math.max(0, t));
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      clockMs += 1000 / SAMPLE_FPS;
      const result = landmarker.detectForVideo(canvas, clockMs);
      frames.push({ t, points: visionLandmarksToPoints(result.landmarks[0]) });
      onProgress?.(index + 1, total);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return frames;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
  }
}

async function getLandmarker(): Promise<Landmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = createLandmarker().catch((error: unknown) => {
      landmarkerPromise = null;
      throw error;
    });
  }
  return landmarkerPromise;
}

async function createLandmarker(): Promise<Landmarker> {
  const vision = await loadVision();
  let fileset: VisionFileset;
  try {
    fileset = await vision.FilesetResolver.forVisionTasks(WASM);
  } catch {
    throw new Error("The pose model could not be downloaded. Check the connection and try again.");
  }
  try {
    return await vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
      runningMode: "VIDEO",
      numPoses: 1,
    });
  } catch {
    try {
      return await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    } catch {
      throw new Error("The pose model could not be downloaded. Check the connection and try again.");
    }
  }
}

async function loadVision(): Promise<VisionModule> {
  try {
    const load = new Function("url", "return import(url)") as (url: string) => Promise<VisionModule>;
    return await load(VISION);
  } catch {
    throw new Error("The pose model could not be downloaded. Check the connection and try again.");
  }
}

async function videoDuration(video: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  await seekVideo(video, 1e10);
  if (!Number.isFinite(video.duration) || video.duration <= 0) {
    throw new Error("That video could not be opened.");
  }
  return video.duration;
}

function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  const target = Number.isFinite(video.duration) ? Math.min(time, Math.max(0, video.duration - 0.001)) : time;
  if (Math.abs(video.currentTime - target) < 0.03 && video.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("That video stalled while being read."));
    }, 8000);
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("That video could not be opened."));
    };
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = target;
  });
}

function waitForEvent(video: HTMLVideoElement, event: "loadedmetadata", message: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(message));
    }, 15000);
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error(message));
    };
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, onReady);
      video.removeEventListener("error", onError);
    };
    video.addEventListener(event, onReady);
    video.addEventListener("error", onError);
  });
}
