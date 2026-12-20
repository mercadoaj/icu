import { PoseCameraView, usePoseCamera, type PoseFailureReason } from "@yosefsabag/mediapipe-pose";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { RawPoint } from "../lib/geometry";
import { colors } from "../theme";
import { landmarksToPoints } from "./points";

type Props = {
  running: boolean;
  facing: "front" | "back";
  accent: string;
  onFrame: (points: RawPoint[], time: number) => void;
  onFailure: (message: string) => void;
};

const FAILURES: Record<PoseFailureReason, string> = {
  cameraPermission: "Camera permission is off. Allow it to start the live read.",
  modelLoad: "The pose model did not load on this phone.",
  cameraRuntime: "The camera stopped. Open it again.",
  cameraConfiguration: "This phone could not configure the camera.",
  inferenceRuntime: "A frame failed inside the pose model. The read kept going.",
  nativeViewInitialization: "The camera view did not start.",
  unreadableEvent: "A pose frame could not be read.",
};

export function NativePose({ running, facing, accent, onFrame, onFailure }: Props) {
  const camera = usePoseCamera({
    isCameraRunning: running,
    cameraFacing: facing,
    poseModel: "lite",
    poseDelegate: "gpu",
    poseFrameRate: 15,
    maxPoseCount: 1,
    skeletonColor: accent,
  });

  if (camera.permission !== "granted") {
    return (
      <View style={styles.permit}>
        <Text style={styles.permitCopy}>The live read uses the camera. The video stays on this phone.</Text>
        <Pressable style={styles.permitButton} onPress={() => void camera.askForCamera()}>
          <Text style={styles.permitLabel}>Allow camera</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <PoseCameraView
      style={styles.camera}
      isCameraRunning={camera.isCameraRunning}
      cameraFacing={facing}
      poseModel={camera.poseModel}
      poseDelegate={camera.poseDelegate}
      poseFrameRate={camera.poseFrameRate}
      maxPoseCount={1}
      skeletonColor={accent}
      onPoseFrame={(frame) => onFrame(landmarksToPoints(frame.landmarks), frame.timestampMs / 1000)}
      onPoseFailure={(failure) => onFailure(FAILURES[failure.reason])}
    />
  );
}

const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: "#000" },
  permit: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  permitCopy: { color: colors.text, fontFamily: "Sora_400Regular", textAlign: "center", lineHeight: 22 },
  permitButton: { backgroundColor: colors.good, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 12 },
  permitLabel: { color: "#142006", fontFamily: "Sora_600SemiBold" },
});
