import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Report } from "../../src/components/Report";
import { SkeletonView } from "../../src/components/SkeletonView";
import { ReadEngine } from "../../src/lib/engine";
import type { RawPoint } from "../../src/lib/geometry";
import { canPost } from "../../src/lib/report";
import { SAMPLE_LENGTH, sampleAt } from "../../src/lib/samples";
import { isSport, SPORTS, type Hand, type SportId } from "../../src/lib/sports";
import type { ReadPayload } from "../../src/lib/types";
import { readClip } from "../../src/pose/clip";
import { NativePose } from "../../src/pose/NativePose";
import { loadPosts, postId, savePost } from "../../src/posts";
import { colors, sportAccent } from "../../src/theme";

type Mode = "setup" | "sample" | "camera" | "reading" | "review";

export default function ReadScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ sport: string }>();
  const sportParam = Array.isArray(params.sport) ? params.sport[0] : params.sport;
  if (!sportParam || !isSport(sportParam)) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.lede}>That sport is not in Rallyread.</Text>
        <Pressable onPress={() => router.replace("/")}>
          <Text style={styles.link}>Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }
  return <Session sport={sportParam} />;
}

function Session({ sport }: { sport: SportId }) {
  const router = useRouter();
  const meta = SPORTS[sport];
  const accent = sportAccent[sport];
  const engineRef = useRef<ReadEngine | null>(null);
  const handRef = useRef<Hand>("right");
  const modeRef = useRef<Mode>("setup");
  const uiAt = useRef(0);
  const [hand, setHand] = useState<Hand>("right");
  const [facing, setFacing] = useState<"front" | "back">("front");
  const [mode, setMode] = useState<Mode>("setup");
  const [live, setLive] = useState<ReadPayload | null>(null);
  const [review, setReview] = useState<ReadPayload | null>(null);
  const [stick, setStick] = useState<RawPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [posting, setPosting] = useState(false);
  const [readLabel, setReadLabel] = useState("Reading the clip…");

  useEffect(() => {
    handRef.current = hand;
  }, [hand]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (mode !== "sample") return;
    const engine = new ReadEngine(sport, handRef.current, "sample");
    engineRef.current = engine;
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    let t = 0;
    let ui = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      carry += dt;
      let pose: RawPoint[] | null = null;
      while (carry >= 1 / 20) {
        t = Math.round((t + 1 / 20) * 1000) / 1000;
        pose = sampleAt(sport, t, handRef.current);
        engine.push(pose, t, false);
        carry -= 1 / 20;
        if (t >= SAMPLE_LENGTH[sport]) break;
      }
      if (pose) setStick(pose);
      if (now - ui > 250) {
        ui = now;
        setLive(engine.payload());
      }
      if (t >= SAMPLE_LENGTH[sport]) {
        const payload = engine.payload();
        setLive(payload);
        setReview(payload);
        setMode("review");
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode, sport]);

  function onFrame(points: RawPoint[], time: number) {
    const engine = engineRef.current;
    if (!engine || modeRef.current !== "camera") return;
    engine.push(points, time, false);
    const now = performance.now();
    if (now - uiAt.current > 250) {
      uiAt.current = now;
      setLive(engine.payload());
    }
  }

  function openCamera() {
    if (Platform.OS === "web") {
      setError("The live camera runs in the Android and iOS app. Play the sample read in this preview.");
      return;
    }
    setError(null);
    engineRef.current = new ReadEngine(sport, handRef.current, "camera");
    uiAt.current = 0;
    setLive(null);
    setReview(null);
    setMode("camera");
  }

  async function openClip() {
    setError(null);
    let uri: string | null = null;
    try {
      if (Platform.OS === "web") {
        const picker = await import("../../src/pose/pickLocalVideo");
        uri = await picker.pickLocalVideo();
      } else {
        const picker = await import("expo-image-picker");
        const picked = await picker.launchImageLibraryAsync({ mediaTypes: ["videos"] });
        uri = picked.canceled || !picked.assets[0] ? null : picked.assets[0].uri;
      }
      if (!uri) return;
      const onLaptop = Platform.OS === "web";
      setReadLabel(onLaptop ? "Loading the pose model…" : "Reading the clip on this phone…");
      setMode("reading");
      const frames = await readClip(uri, (done, total) => {
        const pct = Math.min(100, Math.round((done / total) * 100));
        setReadLabel(
          onLaptop ? `Reading the clip on this laptop… ${pct}%` : `Reading the clip on this phone… ${pct}%`,
        );
      });
      const engine = new ReadEngine(sport, handRef.current, "file");
      for (const frame of frames) engine.push(frame.points, frame.t, false);
      const payload = engine.payload();
      engineRef.current = engine;
      setLive(payload);
      setReview(payload);
      setMode("review");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The clip could not be read.";
      setError(message.includes("1000") ? "That clip is too long. Trim it under two minutes." : message);
      setMode("setup");
    } finally {
      if (uri?.startsWith("blob:")) URL.revokeObjectURL(uri);
    }
  }

  function finish() {
    const payload = engineRef.current?.payload() ?? live;
    setReview(payload);
    setLive(payload);
    setMode("review");
  }

  async function publish() {
    if (!review) return;
    setPosting(true);
    setError(null);
    try {
      const previous = (await loadPosts()).find((post) => post.sport === sport);
      const versusLast =
        previous?.payload.formScore != null && review.formScore != null
          ? Math.round(review.formScore - previous.payload.formScore)
          : null;
      const id = postId();
      await savePost({
        id,
        sport,
        caption: caption.trim(),
        createdAt: new Date().toISOString(),
        payload: { ...review, versusLast },
      });
      router.replace(`/post/${id}`);
    } catch {
      setError("Could not save the post on this phone.");
    } finally {
      setPosting(false);
    }
  }

  const shown = mode === "review" ? review : live;
  const block = review ? canPost(review) : "Let the read finish before posting.";

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.hit}>
          <Text style={styles.link}>Back</Text>
        </Pressable>
        <Text style={[styles.sport, { color: accent }]}>{meta.name}</Text>
        <Text style={styles.clock}>{shown ? clock(shown.durationSec) : "0:00"}</Text>
      </View>

      {mode === "setup" ? (
        <ScrollView contentContainerStyle={styles.setup}>
          <Text style={styles.headline}>{meta.blurb}</Text>
          <Text style={styles.lede}>{meta.camera}</Text>
          <Text style={styles.label}>Hitting hand</Text>
          <View style={styles.row}>
            <Choice label="Right" on={hand === "right"} onPress={() => setHand("right")} />
            <Choice label="Left" on={hand === "left"} onPress={() => setHand("left")} />
          </View>
          <Pressable style={[styles.primary, { backgroundColor: accent }]} onPress={openCamera}>
            <Text style={styles.primaryLabel}>Use camera</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={() => void openClip()}>
            <Text style={styles.secondaryLabel}>{Platform.OS === "web" ? "Upload from this laptop" : "Upload a clip"}</Text>
          </Pressable>
          {Platform.OS === "web" ? (
            <Text style={styles.hint}>
              Pick a video from this laptop, up to two minutes. Rallyread reads it in the browser. The file stays on this machine.
            </Text>
          ) : null}
          <Pressable
            style={styles.secondary}
            onPress={() => {
              setError(null);
              setStick(null);
              setLive(null);
              setMode("sample");
            }}
          >
            <Text style={styles.secondaryLabel}>Play a sample read</Text>
          </Pressable>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.watches}>
            {meta.watches.map((item) => (
              <Text key={item} style={[styles.watch, { borderColor: accent }]}>
                {item}
              </Text>
            ))}
          </View>
        </ScrollView>
      ) : null}

      {mode === "reading" ? (
        <View style={styles.center}>
          <Text style={styles.headline}>{readLabel}</Text>
        </View>
      ) : null}

      {mode === "sample" || mode === "camera" ? (
        <View style={styles.live}>
          <View style={styles.stage}>
            {mode === "sample" ? (
              <>
                <SkeletonView points={stick} color={accent} />
                <Text style={styles.badge}>Scripted sample</Text>
              </>
            ) : (
              <NativePose
                running
                facing={facing}
                accent={accent}
                onFrame={onFrame}
                onFailure={setError}
              />
            )}
          </View>
          <View style={styles.sheet}>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent}>
              {shown ? <Text style={styles.phase}>{shown.phaseLabel}</Text> : null}
              {shown ? <Text style={styles.hint}>{shown.viewHint}</Text> : <Text style={styles.hint}>Waiting for a body…</Text>}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              {shown ? <Report payload={shown} compact /> : null}
            </ScrollView>
            <View style={styles.actions}>
              {mode === "camera" ? (
                <Pressable style={styles.secondary} onPress={() => setFacing((side) => (side === "front" ? "back" : "front"))}>
                  <Text style={styles.secondaryLabel}>{facing === "front" ? "Rear camera" : "Front camera"}</Text>
                </Pressable>
              ) : null}
              <Pressable style={[styles.primary, styles.actionFill, { backgroundColor: accent }]} onPress={finish}>
                <Text style={styles.primaryLabel}>Review read</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {mode === "review" && review ? (
        <ScrollView contentContainerStyle={styles.setup}>
          {review.source === "sample" ? <Text style={styles.badgeInline}>Scripted sample athlete</Text> : null}
          <Report payload={review} />
          <Text style={styles.label}>Note</Text>
          <TextInput
            value={caption}
            onChangeText={setCaption}
            maxLength={280}
            placeholder="What you were working on"
            placeholderTextColor={colors.muted}
            style={styles.input}
            multiline
          />
          {block ? <Text style={styles.error}>{block}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable
            style={[styles.primary, { backgroundColor: accent }, block || posting ? styles.disabled : null]}
            disabled={!!block || posting}
            onPress={() => void publish()}
          >
            <Text style={styles.primaryLabel}>{posting ? "Posting…" : "Post this read"}</Text>
          </Pressable>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.choice, on ? styles.choiceOn : null]} onPress={onPress}>
      <Text style={[styles.choiceLabel, on ? styles.choiceLabelOn : null]}>{label}</Text>
    </Pressable>
  );
}

function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg, width: "100%", maxWidth: 720, alignSelf: "center" },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 },
  link: { color: colors.good, fontFamily: "Sora_600SemiBold", fontSize: 15 },
  hit: { minHeight: 44, justifyContent: "center", paddingRight: 12 },
  sport: { fontFamily: "Teko_600SemiBold", fontSize: 28, lineHeight: 30 },
  clock: { color: colors.text, fontFamily: "Teko_500Medium", fontSize: 28, lineHeight: 30 },
  setup: { padding: 16, paddingBottom: 40 },
  headline: { color: colors.text, fontFamily: "Sora_600SemiBold", fontSize: 18, lineHeight: 26 },
  lede: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 16 },
  label: { color: colors.muted, fontFamily: "Sora_600SemiBold", fontSize: 12, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 8 },
  row: { flexDirection: "row", gap: 8, marginBottom: 16 },
  choice: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  choiceOn: { backgroundColor: colors.text, borderColor: colors.text },
  choiceLabel: { color: colors.text, fontFamily: "Sora_600SemiBold" },
  choiceLabelOn: { color: "#142006" },
  primary: { borderRadius: 14, paddingVertical: 14, alignItems: "center", marginBottom: 10 },
  primaryLabel: { color: "#142006", fontFamily: "Sora_600SemiBold", fontSize: 16 },
  secondary: { borderRadius: 14, paddingVertical: 14, alignItems: "center", borderWidth: 1, borderColor: colors.line, marginBottom: 10, flex: 1 },
  secondaryLabel: { color: colors.text, fontFamily: "Sora_600SemiBold", fontSize: 15 },
  error: { color: colors.danger, fontFamily: "Sora_400Regular", lineHeight: 20, marginBottom: 8 },
  watches: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  watch: { color: colors.text, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, fontFamily: "Sora_400Regular", fontSize: 12 },
  live: { flex: 1 },
  stage: { flex: 1.1, backgroundColor: "#000", minHeight: 220 },
  sheet: { flex: 1, paddingHorizontal: 12, paddingTop: 8 },
  sheetScroll: { flex: 1 },
  sheetContent: { paddingBottom: 8 },
  actions: { flexDirection: "row", gap: 8, paddingTop: 8, paddingBottom: 8 },
  actionFill: { flex: 1 },
  phase: { color: colors.text, fontFamily: "Teko_600SemiBold", fontSize: 26, lineHeight: 28 },
  hint: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 13, lineHeight: 18, marginBottom: 8 },
  badge: {
    position: "absolute",
    top: 12,
    left: 12,
    backgroundColor: "#101410cc",
    color: colors.good,
    fontFamily: "Sora_600SemiBold",
    fontSize: 12,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeInline: { color: colors.good, fontFamily: "Sora_600SemiBold", marginBottom: 8 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    color: colors.text,
    fontFamily: "Sora_400Regular",
    minHeight: 72,
    padding: 12,
    marginBottom: 12,
    textAlignVertical: "top",
  },
  disabled: { opacity: 0.45 },
});
