import { Sora_400Regular, Sora_600SemiBold } from "@expo-google-fonts/sora";
import { Teko_500Medium, Teko_600SemiBold } from "@expo-google-fonts/teko";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors } from "../src/theme";

export default function RootLayout() {
  const [loaded] = useFonts({
    Teko_500Medium,
    Teko_600SemiBold,
    Sora_400Regular,
    Sora_600SemiBold,
  });

  if (!loaded) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
    </SafeAreaProvider>
  );
}
