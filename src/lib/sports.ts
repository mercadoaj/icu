export const SPORT_IDS = ["badminton", "tennis", "pickleball", "padel", "running", "cycling"] as const;

export type SportId = (typeof SPORT_IDS)[number];
export type Hand = "left" | "right";
export type Family = "racquet" | "run" | "ride";
export type Source = "camera" | "file" | "sample";

export type SportMeta = {
  id: SportId;
  name: string;
  group: "Racquet" | "Road";
  family: Family;
  blurb: string;
  camera: string;
  watches: string[];
};

export const SPORTS: Record<SportId, SportMeta> = {
  badminton: {
    id: "badminton",
    name: "Badminton",
    group: "Racquet",
    family: "racquet",
    blurb: "Overhead shape, the lunge under the shuttle, and how fast you recover.",
    camera: "Face the camera, full body in frame, a few steps of court behind you.",
    watches: ["Overhead elbow", "Non-racket arm", "Knee bend", "Recovery"],
  },
  tennis: {
    id: "tennis",
    name: "Tennis",
    group: "Racquet",
    family: "racquet",
    blurb: "Unit turn, drive height, rally shape, and which side you live on.",
    camera: "Face the camera from the baseline so both feet and the hitting arm stay in frame.",
    watches: ["Trunk turn", "Contact height", "Ready knees", "Forehand share"],
  },
  pickleball: {
    id: "pickleball",
    name: "Pickleball",
    group: "Racquet",
    family: "racquet",
    blurb: "Paddle height, compact hands, and the dink-versus-drive mix.",
    camera: "Face the camera around the kitchen line. Keep the paddle and both knees visible.",
    watches: ["Paddle height", "Compact swing", "Knee bend", "Dink share"],
  },
  padel: {
    id: "padel",
    name: "Padel",
    group: "Racquet",
    family: "racquet",
    blurb: "Volley compactness, the low glass posture, and lob versus smash.",
    camera: "Face the camera. A 3/4 angle still works if the racket arm is visible.",
    watches: ["Volley elbow", "Knee bend", "Lob speed", "Rally length"],
  },
  running: {
    id: "running",
    name: "Running",
    group: "Road",
    family: "run",
    blurb: "Cadence, where the foot lands, trunk lean, and left-right symmetry.",
    camera: "Side on, full body, phone steady. A treadmill or a straight path both work.",
    watches: ["Cadence", "Foot under the hip", "Trunk lean", "Symmetry"],
  },
  cycling: {
    id: "cycling",
    name: "Cycling",
    group: "Road",
    family: "ride",
    blurb: "Cadence, torso angle, knee extension, and whether the hips stay quiet.",
    camera: "Side on to the bike so the knee, hip, and shoulder are all in profile.",
    watches: ["Cadence", "Torso angle", "Knee at the bottom", "Hip rock"],
  },
};

export function isSport(value: string): value is SportId {
  return (SPORT_IDS as readonly string[]).includes(value);
}

export function familyOf(sport: SportId): Family {
  return SPORTS[sport].family;
}
