import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SPORT_IDS, SPORTS, type SportId } from "../src/lib/sports";
import { loadPosts, type PostRecord } from "../src/posts";
import { colors, sportAccent } from "../src/theme";

export default function HomeScreen() {
  const router = useRouter();
  const [posts, setPosts] = useState<PostRecord[]>([]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadPosts().then((next) => {
        if (alive) setPosts(next);
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>Android and iOS</Text>
        <Text style={styles.title}>Rallyread</Text>
        <Text style={styles.lede}>
          Point the phone at a player, a runner, or a rider. It scores the form, names the style, breaks down the session, and keeps the tendencies.
        </Text>
        <Text style={styles.group}>Racquet</Text>
        <View style={styles.grid}>
          {SPORT_IDS.filter((id) => SPORTS[id].group === "Racquet").map((id) => (
            <SportCard key={id} sport={id} onPress={() => router.push(`/read/${id}`)} />
          ))}
        </View>
        <Text style={styles.group}>Road</Text>
        <View style={styles.grid}>
          {SPORT_IDS.filter((id) => SPORTS[id].group === "Road").map((id) => (
            <SportCard key={id} sport={id} onPress={() => router.push(`/read/${id}`)} />
          ))}
        </View>
        <Text style={styles.group}>Feed</Text>
        {posts.length === 0 ? (
          <Text style={styles.empty}>No reads posted yet. Run a session and post the first one. It stays on this phone.</Text>
        ) : (
          posts.map((post) => (
            <Pressable key={post.id} style={styles.post} onPress={() => router.push(`/post/${post.id}`)}>
              <View style={[styles.pip, { backgroundColor: sportAccent[post.sport] }]} />
              <View style={styles.postBody}>
                <Text style={styles.postSport}>
                  {SPORTS[post.sport].name}
                  {post.payload.source === "sample" ? " · Sample" : ""}
                </Text>
                <Text style={styles.postScore}>{post.payload.formScore == null ? "—" : Math.round(post.payload.formScore)}</Text>
                <Text style={styles.postStyle}>{post.payload.style?.name ?? "Style still open"}</Text>
                {post.caption ? (
                  <Text style={styles.postMeta} numberOfLines={2}>
                    {post.caption}
                  </Text>
                ) : null}
                <Text style={styles.postMeta} numberOfLines={2}>
                  {post.payload.tendencies[0]?.title ?? post.payload.match.headline}
                </Text>
              </View>
            </Pressable>
          ))
        )}
        <Text style={styles.foot}>Video is processed on the phone. A post saves the read, not the clip.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SportCard({ sport, onPress }: { sport: SportId; onPress: () => void }) {
  const meta = SPORTS[sport];
  return (
    <Pressable style={styles.card} onPress={onPress} accessibilityRole="button">
      <View style={[styles.bar, { backgroundColor: sportAccent[sport] }]} />
      <Text style={styles.cardName}>{meta.name}</Text>
      <Text style={styles.cardBlurb}>{meta.blurb}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg, width: "100%", maxWidth: 720, alignSelf: "center" },
  content: { padding: 20, paddingBottom: 40 },
  kicker: { color: colors.good, fontFamily: "Sora_600SemiBold", fontSize: 12, letterSpacing: 1.2, textTransform: "uppercase" },
  title: { color: colors.text, fontFamily: "Teko_600SemiBold", fontSize: 64, lineHeight: 64, marginTop: 4 },
  lede: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 15, lineHeight: 22, marginBottom: 18 },
  group: { color: colors.text, fontFamily: "Sora_600SemiBold", fontSize: 13, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8, marginTop: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 },
  card: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    minHeight: 132,
  },
  bar: { width: 28, height: 4, borderRadius: 4, marginBottom: 10 },
  cardName: { color: colors.text, fontFamily: "Teko_600SemiBold", fontSize: 28, lineHeight: 30 },
  cardBlurb: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 12, lineHeight: 17, marginTop: 4 },
  empty: { color: colors.muted, fontFamily: "Sora_400Regular", lineHeight: 21 },
  post: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    marginBottom: 10,
  },
  pip: { width: 6, borderRadius: 6 },
  postBody: { flex: 1 },
  postSport: { color: colors.muted, fontFamily: "Sora_600SemiBold", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.6 },
  postScore: { color: colors.text, fontFamily: "Teko_600SemiBold", fontSize: 36, lineHeight: 38 },
  postStyle: { color: colors.text, fontFamily: "Sora_600SemiBold", fontSize: 15 },
  postMeta: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 13, marginTop: 2 },
  foot: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 12, lineHeight: 18, marginTop: 12 },
});
