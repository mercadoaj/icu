import { StyleSheet, Text, View } from "react-native";
import type { RawPoint } from "../lib/geometry";
import { colors } from "../theme";

type Props = {
  running: boolean;
  facing: "front" | "back";
  accent: string;
  onFrame: (points: RawPoint[], time: number) => void;
  onFailure: (message: string) => void;
};

export function NativePose(_props: Props) {
  return (
    <View style={styles.box}>
      <Text style={styles.copy}>The live camera ships in the Android and iOS build. This preview can still play the sample athlete.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  copy: { color: colors.text, fontFamily: "Sora_400Regular", textAlign: "center", lineHeight: 22 },
});
