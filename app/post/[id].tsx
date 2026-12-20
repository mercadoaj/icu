import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Report } from "../../src/components/Report";
import { SPORTS } from "../../src/lib/sports";
import type { ReadPayload } from "../../src/lib/types";
import { deleteStoredPost, getStoredPost, type PostRecord } from "../../src/posts";
import { colors } from "../../src/theme";

export default function PostScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [post, setPost] = useState<PostRecord | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    getStoredPost(id).then(setPost);
  }, [id]);

  if (post === undefined) {
    return <SafeAreaView style={styles.safe} />;
  }
  if (!post) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.missing}>That post is not on this phone.</Text>
        <Pressable onPress={() => router.replace("/")}>
          <Text style={styles.link}>Back to the feed</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <Pressable onPress={() => router.replace("/")} hitSlop={12} style={styles.hit}>
          <Text style={styles.link}>Feed</Text>
        </Pressable>
        <Text style={styles.sport}>{SPORTS[post.sport].name}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {post.caption ? <Text style={styles.caption}>{post.caption}</Text> : null}
        {post.payload.source === "sample" ? <Text style={styles.sample}>Scripted sample</Text> : null}
        <Text style={styles.when}>{new Date(post.createdAt).toLocaleString()}</Text>
        <Report payload={post.payload} />
        <Pressable
          style={styles.secondary}
          onPress={() => {
            void shareRead(summary(post.payload, post.caption)).then(setNotice);
          }}
        >
          <Text style={styles.secondaryLabel}>Share this read</Text>
        </Pressable>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <Pressable
          style={styles.danger}
          onPress={() => {
            void deleteStoredPost(post.id).then(() => router.replace("/"));
          }}
        >
          <Text style={styles.dangerLabel}>Delete</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

async function shareRead(message: string): Promise<string | null> {
  try {
    await Share.share({ message });
    return null;
  } catch {
    const clipboard = globalThis.navigator?.clipboard;
    if (clipboard) {
      try {
        await clipboard.writeText(message);
        return "Copied the read.";
      } catch {
        // Fall through to the selectable text.
      }
    }
    return `Copy this read:\n${message}`;
  }
}

function summary(payload: ReadPayload, caption: string): string {
  const lines = [
    `Rallyread · ${SPORTS[payload.sport].name}`,
    payload.formScore == null ? "Form not scored" : `Form ${Math.round(payload.formScore)}`,
    payload.style ? payload.style.name : "Style still open",
    payload.match.headline,
    payload.tendencies[0] ? `Tendency: ${payload.tendencies[0].title}` : "",
    caption,
  ];
  return lines.filter(Boolean).join("\n");
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg, padding: 16, width: "100%", maxWidth: 720, alignSelf: "center" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  link: { color: colors.good, fontFamily: "Sora_600SemiBold" },
  hit: { minHeight: 44, justifyContent: "center", paddingRight: 16 },
  notice: { color: colors.good, fontFamily: "Sora_400Regular", marginTop: -4, marginBottom: 12 },
  sport: { color: colors.text, fontFamily: "Teko_600SemiBold", fontSize: 28, lineHeight: 30 },
  content: { paddingBottom: 32 },
  caption: { color: colors.text, fontFamily: "Sora_400Regular", fontSize: 16, lineHeight: 23, marginBottom: 6 },
  sample: { color: colors.good, fontFamily: "Sora_600SemiBold", marginBottom: 4 },
  when: { color: colors.muted, fontFamily: "Sora_400Regular", marginBottom: 12 },
  missing: { color: colors.text, fontFamily: "Sora_400Regular", marginBottom: 12 },
  secondary: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginBottom: 10 },
  secondaryLabel: { color: colors.text, fontFamily: "Sora_600SemiBold" },
  danger: { alignItems: "center", paddingVertical: 12 },
  dangerLabel: { color: colors.danger, fontFamily: "Sora_600SemiBold" },
});
