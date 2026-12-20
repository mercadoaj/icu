import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import type { RawPoint } from "../lib/geometry";

const EDGES: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 32],
  [0, 11],
  [0, 12],
];

export function SkeletonView({ points, color }: { points: RawPoint[] | null; color: string }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      style={styles.stage}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
    >
      {size.width > 0 ? (
        <Svg width={size.width} height={size.height}>
          <Line x1={size.width * 0.08} y1={size.height * 0.78} x2={size.width * 0.92} y2={size.height * 0.78} stroke="rgba(198,241,53,0.25)" strokeWidth={1} />
          <Line x1={size.width * 0.5} y1={size.height * 0.16} x2={size.width * 0.5} y2={size.height * 0.78} stroke="rgba(198,241,53,0.18)" strokeWidth={1} />
          {points
            ? EDGES.map(([a, b]) => {
                const pa = points[a];
                const pb = points[b];
                if (!pa || !pb || (pa.visibility ?? 1) < 0.4 || (pb.visibility ?? 1) < 0.4) return null;
                return (
                  <Line
                    key={`${a}-${b}`}
                    x1={pa.x * size.width}
                    y1={pa.y * size.height}
                    x2={pb.x * size.width}
                    y2={pb.y * size.height}
                    stroke={color}
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                );
              })
            : null}
          {points?.map((point, index) =>
            (point.visibility ?? 1) < 0.4 ? null : (
              <Circle key={index} cx={point.x * size.width} cy={point.y * size.height} r={4} fill={color} />
            ),
          )}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: "#101510" },
});
