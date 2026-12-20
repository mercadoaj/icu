import type { SportId } from "./lib/sports";

export const colors = {
  bg: "#101410",
  card: "#171c18",
  line: "#2a332c",
  text: "#e7efe4",
  muted: "#93a396",
  danger: "#ff8d7a",
  good: "#c6f135",
};

export const sportAccent: Record<SportId, string> = {
  badminton: "#c6f135",
  tennis: "#ef7d4a",
  pickleball: "#3ecfb2",
  padel: "#e3c15a",
  running: "#ff5a3c",
  cycling: "#6cb6ff",
};
