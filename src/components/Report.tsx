import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { SPORTS } from "../lib/sports";
import type { ReadPayload } from "../lib/types";
import { colors, sportAccent } from "../theme";

export function Report({ payload, compact = false }: { payload: ReadPayload; compact?: boolean }) {
  const accent = sportAccent[payload.sport];
  return (
    <View>
      <Block index="01" title="Form check" accent={accent}>
        <View style={styles.formRow}>
          <ScoreRing score={payload.formScore} accent={accent} />
          <View style={styles.formCopy}>
            <Text style={styles.body}>{payload.formNote}</Text>
            {payload.versusLast != null && payload.versusLast !== 0 ? (
              <Text style={[styles.delta, { color: accent }]}>
                {payload.versusLast > 0 ? "+" : ""}
                {Math.round(payload.versusLast)} versus your last {SPORTS[payload.sport].name.toLowerCase()} read
              </Text>
            ) : null}
          </View>
        </View>
        {payload.cues.map((cue) => (
          <View key={cue.id} style={styles.cue}>
            <Text style={styles.cueTitle}>{cue.title}</Text>
            {compact ? null : <Text style={styles.cueDetail}>{cue.detail}</Text>}
          </View>
        ))}
      </Block>
      <Block index="02" title="Player style" accent={accent}>
        {payload.style ? (
          <>
            <Text style={styles.lead}>{payload.style.name}</Text>
            <Text style={styles.body}>{payload.style.summary}</Text>
            {compact
              ? null
              : payload.style.reasons.map((reason) => (
                  <Text key={reason} style={styles.reason}>
                    {reason}
                  </Text>
                ))}
          </>
        ) : (
          <Text style={styles.body}>Not enough of a pattern yet to name a style. Keep the whole body in frame.</Text>
        )}
      </Block>
      <Block index="03" title="Match analysis" accent={accent}>
        <Text style={styles.lead}>{payload.match.headline}</Text>
        {compact ? null : <Text style={styles.body}>{payload.match.detail}</Text>}
        <Spark values={payload.timeline} accent={accent} />
        <View style={styles.stats}>
          {payload.match.rows.map((row) => (
            <View key={row.label} style={styles.stat}>
              <Text style={styles.statLabel}>{row.label}</Text>
              <Text style={styles.statValue}>{row.value}</Text>
            </View>
          ))}
        </View>
      </Block>
      <Block index="04" title="Tendencies" accent={accent}>
        {payload.tendencies.map((item) => (
          <View key={item.id} style={[styles.tendency, { borderLeftColor: item.tone === "good" ? colors.good : accent }]}>
            <Text style={styles.cueTitle}>{item.title}</Text>
            {compact ? null : <Text style={styles.cueDetail}>{item.detail}</Text>}
          </View>
        ))}
      </Block>
    </View>
  );
}

function Block({
  index,
  title,
  accent,
  children,
}: {
  index: string;
  title: string;
  accent: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.block}>
      <View style={styles.blockHead}>
        <Text style={[styles.index, { color: accent }]}>{index}</Text>
        <Text style={styles.blockTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function ScoreRing({ score, accent }: { score: number | null; accent: string }) {
  const radius = 32;
  const circ = 2 * Math.PI * radius;
  const amount = score == null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  return (
    <View style={styles.ring} accessibilityLabel={score == null ? "Form score unavailable" : `Form score ${Math.round(score)}`}>
      <Svg width={84} height={84} viewBox="0 0 84 84">
        <Circle cx={42} cy={42} r={radius} stroke={colors.line} strokeWidth={6} fill="none" />
        <Circle
          cx={42}
          cy={42}
          r={radius}
          stroke={accent}
          strokeWidth={6}
          fill="none"
          strokeDasharray={`${circ * amount} ${circ}`}
          strokeDashoffset={circ * 0.25}
          strokeLinecap="round"
        />
      </Svg>
      <Text style={styles.score}>{score == null ? "—" : Math.round(score)}</Text>
    </View>
  );
}

function Spark({ values, accent }: { values: number[]; accent: string }) {
  if (values.length < 2) return null;
  const width = 280;
  const height = 42;
  const d = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 4 - Math.max(0, Math.min(1, value)) * (height - 8);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} accessibilityLabel="Intensity across the read">
      <Path d={d} stroke={accent} strokeWidth={2.5} fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  block: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  blockHead: { flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 8 },
  index: { fontFamily: "Teko_600SemiBold", fontSize: 22 },
  blockTitle: { color: colors.text, fontFamily: "Sora_600SemiBold", fontSize: 16 },
  formRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  formCopy: { flex: 1 },
  body: { color: colors.text, fontFamily: "Sora_400Regular", fontSize: 14, lineHeight: 21 },
  delta: { marginTop: 6, fontFamily: "Sora_600SemiBold", fontSize: 13 },
  ring: { width: 84, height: 84, alignItems: "center", justifyContent: "center" },
  score: {
    position: "absolute",
    color: colors.text,
    fontFamily: "Teko_600SemiBold",
    fontSize: 32,
    lineHeight: 34,
  },
  cue: { marginTop: 10 },
  cueTitle: { color: colors.text, fontFamily: "Sora_600SemiBold", fontSize: 14 },
  cueDetail: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 13, lineHeight: 19, marginTop: 2 },
  lead: { color: colors.text, fontFamily: "Teko_600SemiBold", fontSize: 28, lineHeight: 30, marginBottom: 4 },
  reason: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 13, marginTop: 4 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  stat: {
    minWidth: "30%",
    flexGrow: 1,
    backgroundColor: "#101510",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  statLabel: { color: colors.muted, fontFamily: "Sora_400Regular", fontSize: 11 },
  statValue: { color: colors.text, fontFamily: "Teko_600SemiBold", fontSize: 22, lineHeight: 24 },
  tendency: { borderLeftWidth: 3, paddingLeft: 10, marginBottom: 10 },
});
