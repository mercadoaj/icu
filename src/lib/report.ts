import { mean, median, peakRatePerMin, round1, std } from "./geometry";
import { familyOf, SPORTS, type SportId } from "./sports";
import type { Cue, MatchRead, ReadPayload, Sample, StyleRead, Swing, Tendency } from "./types";

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

function secs(n: number): string {
  if (n < 10) return `${round1(n)}s`;
  return `${Math.round(n)}s`;
}

function thirdMeans(samples: Sample[], pick: (sample: Sample) => number | null): Array<number | null> {
  const ok = samples.filter((sample) => sample.ok);
  if (ok.length === 0) return [null, null, null];
  const start = ok[0].t;
  const end = ok[ok.length - 1].t;
  const span = Math.max(0.001, end - start);
  const buckets: number[][] = [[], [], []];
  for (const sample of ok) {
    const index = Math.min(2, Math.floor(((sample.t - start) / span) * 3));
    const value = pick(sample);
    if (value != null && Number.isFinite(value)) buckets[index].push(value);
  }
  return buckets.map((bucket) => mean(bucket));
}

function downsample(samples: Sample[], pick: (sample: Sample) => number | null, bins = 48): number[] {
  const ok = samples.filter((sample) => sample.ok);
  if (ok.length < 2) return [];
  const start = ok[0].t;
  const end = ok[ok.length - 1].t;
  const span = Math.max(0.001, end - start);
  const sums = Array.from({ length: bins }, () => ({ sum: 0, n: 0 }));
  for (const sample of ok) {
    const value = pick(sample);
    if (value == null || !Number.isFinite(value)) continue;
    const index = Math.min(bins - 1, Math.floor(((sample.t - start) / span) * bins));
    sums[index].sum += value;
    sums[index].n += 1;
  }
  const raw = sums.map((bin) => (bin.n ? bin.sum / bin.n : null));
  let last = raw.find((value) => value != null) ?? 0;
  return raw.map((value) => {
    if (value == null) return last;
    last = value;
    return value;
  });
}

function normalize(values: number[]): number[] {
  if (values.length === 0) return [];
  const max = Math.max(...values);
  if (max <= 0.0001) return values.map(() => 0);
  return values.map((value) => Math.max(0, Math.min(1, value / max)));
}

function footStrikes(samples: Sample[]): number[] {
  const ahead: number[] = [];
  let valley = samples[0]?.footY ?? 0;
  let lastT = -10;
  for (let i = 1; i < samples.length - 1; i++) {
    const y = samples[i].footY;
    if (y == null) continue;
    if (y < valley) valley = y;
    const prev = samples[i - 1].footY;
    const next = samples[i + 1].footY;
    if (prev == null || next == null) continue;
    if (y < prev || y <= next) continue;
    if (y - valley < 0.008) continue;
    if (samples[i].t - lastT < 0.22) continue;
    const lead = samples[i].footAhead;
    if (lead != null) ahead.push(lead);
    lastT = samples[i].t;
    valley = y;
  }
  return ahead;
}

type ShotStats = {
  total: number;
  overhead: number;
  drive: number;
  low: number;
  fastOverhead: number;
  slowOverhead: number;
  forehand: number;
  backhand: number;
  driveTwist: number | null;
  forehandTwist: number | null;
  backhandTwist: number | null;
  overheadElbow: number | null;
  lowElbow: number | null;
  overheadOff: number | null;
};

function shotStats(swings: Swing[]): ShotStats {
  const of = (kind: Swing["kind"]) => swings.filter((swing) => swing.kind === kind);
  const twists = (list: Swing[]) => mean(list.map((swing) => swing.twist).filter((v): v is number => v != null));
  const overheads = of("overhead");
  const drives = of("drive");
  const lows = of("low");
  return {
    total: swings.length,
    overhead: overheads.length,
    drive: drives.length,
    low: lows.length,
    fastOverhead: overheads.filter((swing) => swing.speed >= 4.2).length,
    slowOverhead: overheads.filter((swing) => swing.speed < 3.5).length,
    forehand: swings.filter((swing) => swing.side === "forehand").length,
    backhand: swings.filter((swing) => swing.side === "backhand").length,
    driveTwist: twists(drives),
    forehandTwist: twists(swings.filter((swing) => swing.side === "forehand" && swing.kind === "drive")),
    backhandTwist: twists(swings.filter((swing) => swing.side === "backhand")),
    overheadElbow: mean(overheads.map((swing) => swing.elbow).filter((v): v is number => v != null)),
    lowElbow: mean(lows.map((swing) => swing.elbow).filter((v): v is number => v != null)),
    overheadOff: mean(overheads.map((swing) => swing.offWrist).filter((v): v is number => v != null)),
  };
}

function rallyStats(swings: Swing[], duration: number) {
  if (swings.length === 0) {
    return { count: 0, avg: 0, longest: 0, work: 0 };
  }
  const groups: Swing[][] = [[swings[0]]];
  for (let i = 1; i < swings.length; i++) {
    const gap = swings[i].t - swings[i - 1].t;
    if (gap <= 1.7) groups[groups.length - 1].push(swings[i]);
    else groups.push([swings[i]]);
  }
  const lengths = groups.map((group) => Math.max(0.45, group[group.length - 1].t - group[0].t + 0.35));
  const work = lengths.reduce((sum, length) => sum + length, 0);
  return {
    count: groups.length,
    avg: work / groups.length,
    longest: Math.max(...lengths),
    work: Math.min(1, work / Math.max(duration, 0.1)),
  };
}

function styleRead(
  sport: SportId,
  shots: ShotStats,
  rallies: { avg: number },
  cadence: number | null,
  torso: number | null,
  overstride: number | null,
  oscillation: number | null,
  earlyLead: number | null,
): StyleRead | null {
  const family = familyOf(sport);
  if (family === "racquet") {
    if (shots.total < 4) return null;
    const oh = shots.overhead / shots.total;
    const dr = shots.drive / shots.total;
    const lo = shots.low / shots.total;
    const fast = shots.fastOverhead / shots.total;
    const slow = shots.slowOverhead / shots.total;
    const reasons = [
      `${pct(shots.drive, shots.total)}% drives`,
      `${pct(shots.overhead, shots.total)}% overhead`,
      `${pct(shots.low, shots.total)}% low balls`,
    ];
    if (sport === "badminton") {
      if (oh >= 0.45 && fast + oh >= 0.45) {
        return {
          id: "jump-smash",
          name: "Jump-smash attacker",
          summary: "You look for the shuttle above you and try to end the point from the overhead.",
          reasons,
        };
      }
      if (lo >= 0.4) {
        return {
          id: "net-press",
          name: "Net-press controller",
          summary: "Most of the racket work is down by the net, taking time away rather than smashing through.",
          reasons,
        };
      }
      return {
        id: "all-court",
        name: "All-court mixer",
        summary: "Overheads and lower takes share the session. Nothing one-note yet.",
        reasons,
      };
    }
    if (sport === "tennis") {
      if (oh >= 0.3 && rallies.avg > 0 && rallies.avg < 2.4) {
        return {
          id: "first-strike",
          name: "First-strike aggressor",
          summary: "Points are short and the overhead share is high. You are trying to finish, not trade.",
          reasons,
        };
      }
      if (dr >= 0.45 && (shots.driveTwist ?? 0) >= 30) {
        return {
          id: "topspin",
          name: "Heavy-rotation trader",
          summary: "The drives come with a big trunk turn. This is a shape built to keep the rally heavy.",
          reasons: [...reasons, `Drive twist averages ${Math.round(shots.driveTwist ?? 0)}°`],
        };
      }
      if (dr >= 0.45) {
        return {
          id: "baseline",
          name: "Baseline grinder",
          summary: "You build the point with repeated drives and stay in the rally.",
          reasons,
        };
      }
      return {
        id: "all-court",
        name: "All-court player",
        summary: "Drives, overheads, and lower balls are mixed. The pattern is not parked on one shot.",
        reasons,
      };
    }
    if (sport === "pickleball") {
      if (lo >= 0.55) {
        return {
          id: "dinker",
          name: "Dink specialist",
          summary: "The hands stay low and the swings stay short. This is a soft-game pattern.",
          reasons,
        };
      }
      if (dr >= 0.45) {
        return {
          id: "driver",
          name: "Drive-and-crash",
          summary: "You speed the ball up more often than you soften it.",
          reasons,
        };
      }
      if (lo >= 0.35 && (shots.lowElbow ?? 180) < 130) {
        return {
          id: "reset",
          name: "Reset-and-wait",
          summary: "Low balls are handled with a short elbow and very little flourish.",
          reasons,
        };
      }
      return {
        id: "hybrid",
        name: "Hybrid hands",
        summary: "Dinks and drives both show up. The pattern switches instead of living in one gear.",
        reasons,
      };
    }
    if (slow >= 0.28 && oh >= 0.35) {
      return {
        id: "lob",
        name: "Lob builder",
        summary: "A lot of the high balls leave the racket slowly. That is a lob pattern, not a smash pattern.",
        reasons,
      };
    }
    if (dr >= 0.4) {
      return {
        id: "net",
        name: "Net crusher",
        summary: "The session is mostly volleys at the body, taken in front with a short arm.",
        reasons,
      };
    }
    if (lo >= 0.4) {
      return {
        id: "glass",
        name: "Glass defender",
        summary: "You spend the read down low, lifting and surviving rather than punching the volley.",
        reasons,
      };
    }
    return {
      id: "balanced",
      name: "Even pattern",
      summary: "Volleys, lows, and high balls share the count. No single padel gear took over.",
      reasons,
    };
  }

  if (family === "run") {
    if (cadence == null) return null;
    const reasons = [`Cadence ${Math.round(cadence)} spm`];
    if (overstride != null) reasons.push(`Foot lands ${round1(overstride)} torso-lengths ahead of the hip`);
    if (oscillation != null) reasons.push(`Bounce ${round1(oscillation * 100)}% of torso height`);
    const early = earlyLead ?? overstride ?? 0;
    if ((overstride ?? 0) >= 0.14 && early >= 0.12) {
      return {
        id: "reacher",
        name: "Overstride reacher",
        summary: "The foot is reaching ahead of the hip from the start. Cadence can look fine while the stride is still too long.",
        reasons,
      };
    }
    if (cadence >= 168 && cadence <= 186 && early < 0.12 && (oscillation ?? 0) < 0.18) {
      return {
        id: "metronome",
        name: "Metronome",
        summary: "Cadence sits in the quick band and the bounce stays quiet. This is an economical stride.",
        reasons,
      };
    }
    if ((oscillation ?? 0) >= 0.18 || cadence < 166) {
      return {
        id: "power",
        name: "Power stride",
        summary: "The stride is bigger than it is quick. You cover ground with range more than with turnover.",
        reasons,
      };
    }
    return {
      id: "shuffle",
      name: "Shuffle economizer",
      summary: "Turnover is there, with a shorter knee path. Easy pace often looks like this.",
      reasons,
    };
  }

  if (cadence == null && torso == null) return null;
  const reasons: string[] = [];
  if (cadence != null) reasons.push(`Cadence ${Math.round(cadence)} rpm`);
  if (torso != null) reasons.push(`Torso ${Math.round(torso)}° off horizontal`);
  if (cadence != null && cadence >= 92) {
    return {
      id: "spinner",
      name: "High-cadence spinner",
      summary: "The legs turn the gear over instead of pushing a big gear. The torso note sits beside that.",
      reasons,
    };
  }
  if (cadence != null && cadence <= 72) {
    return {
      id: "masher",
      name: "Low-cadence masher",
      summary: "Each pedal stroke is asked to do more work. Cadence is the first thing to bring up.",
      reasons,
    };
  }
  if (torso != null && torso < 32) {
    return {
      id: "aero",
      name: "Aero tucker",
      summary: "The torso is low and flat. Hands and neck position matter as much as the legs here.",
      reasons,
    };
  }
  if (torso != null && torso > 58) {
    return {
      id: "upright",
      name: "Upright cruiser",
      summary: "You sit tall on the bike. Comfortable, and giving away some of the flat-back position.",
      reasons,
    };
  }
  return {
    id: "endurance",
    name: "Endurance rider",
    summary: "Torso and cadence sit in the middle band. This is a sustainable road position.",
    reasons,
  };
}

function cuesFor(
  sport: SportId,
  samples: Sample[],
  shots: ShotStats,
  cadence: number | null,
  overstride: number | null,
  oscillation: number | null,
  hipRock: number | null,
): Cue[] {
  const family = familyOf(sport);
  const ok = samples.filter((sample) => sample.ok);
  const rest = ok.filter((sample) => sample.wristSpeed < 1.1 && sample.intensity < 0.55);
  const restKnee = mean(rest.map((sample) => sample.knee).filter((v): v is number => v != null));
  const stance = mean(ok.map((sample) => sample.stance).filter((v): v is number => v != null));
  const cues: Cue[] = [];

  const add = (cue: Cue, when: boolean) => {
    if (when) cues.push(cue);
  };

  if (family === "racquet") {
    add(
      {
        id: "locked-knees",
        title: "Knees stay straight between balls",
        detail:
          restKnee == null
            ? "The ready position is hard to see."
            : `Between shots the knees average ${Math.round(restKnee)}°. A ready athletic bend is closer to 150°.`,
        score: restKnee == null ? 50 : Math.max(20, 100 - (restKnee - 150) * 3),
      },
      (restKnee ?? 0) >= 168,
    );
    add(
      {
        id: "narrow-base",
        title: "The base is narrower than the shoulders",
        detail: `Stance width is ${round1(stance ?? 0)} times the shoulder width. A little wider makes the first step cheaper.`,
        score: 48,
      },
      stance != null && stance < 0.75,
    );
    add(
      {
        id: "bent-overhead",
        title: "The hitting elbow stays bent at the top",
        detail: `Overheads average ${Math.round(shots.overheadElbow ?? 0)}° at the elbow. Extend through the hit, closer to straight.`,
        score: 42,
      },
      shots.overhead >= 2 && (shots.overheadElbow ?? 180) < 152,
    );
    add(
      {
        id: "quiet-off-arm",
        title: "The other arm stays down on the overhead",
        detail: "The non-hitting hand never lifts with the swing, so the chest has less help turning through.",
        score: 55,
      },
      shots.overhead >= 2 && (shots.overheadOff ?? 1) < 0.05,
    );
    add(
      {
        id: "all-arm",
        title: "Drives are mostly arm",
        detail: `Trunk turn on drives averages ${Math.round(shots.driveTwist ?? 0)}°. The shoulder line is staying square to the camera.`,
        score: 46,
      },
      (sport === "tennis" || sport === "badminton") && shots.drive >= 3 && (shots.driveTwist ?? 90) < 14,
    );
    add(
      {
        id: "long-low",
        title: "Low balls get a long arm",
        detail: `The elbow on low balls averages ${Math.round(shots.lowElbow ?? 0)}°. Soften it so the swing stays short.`,
        score: 50,
      },
      shots.low >= 2 && (shots.lowElbow ?? 0) > 158,
    );
  } else if (family === "run") {
    const trunk = mean(ok.filter((sample) => sample.view === "side").map((sample) => sample.trunk).filter((v): v is number => v != null));
    const elbow = mean(ok.map((sample) => sample.elbowMean).filter((v): v is number => v != null));
    const leftKnee = mean(ok.map((sample) => sample.kneeL).filter((v): v is number => v != null));
    const rightKnee = mean(ok.map((sample) => sample.kneeR).filter((v): v is number => v != null));
    const asym = leftKnee != null && rightKnee != null ? Math.abs(leftKnee - rightKnee) : null;
    add(
      {
        id: "overstride",
        title: "The foot lands ahead of the hip",
        detail: `At footstrike the ankle leads the hip by ${round1(overstride ?? 0)} torso lengths. Shorten the reach so the shin is closer to vertical.`,
        score: 36,
      },
      (overstride ?? 0) > 0.12,
    );
    add(
      {
        id: "low-cadence",
        title: "Turnover is slow",
        detail: `Cadence is ${Math.round(cadence ?? 0)} steps per minute. Most easy running sits better near 170–180.`,
        score: 44,
      },
      cadence != null && cadence < 165,
    );
    add(
      {
        id: "high-bounce",
        title: "You are bouncing more than you need",
        detail: `Hip bounce is about ${Math.round((oscillation ?? 0) * 100)}% of torso length each step.`,
        score: 52,
      },
      (oscillation ?? 0) > 0.2,
    );
    add(
      {
        id: "elbow",
        title: "The arms have left a right angle",
        detail: `Elbows average ${Math.round(elbow ?? 0)}°. Closer to 90° keeps the swing from crossing the body.`,
        score: 50,
      },
      elbow != null && (elbow > 125 || elbow < 60),
    );
    add(
      {
        id: "trunk",
        title: trunk != null && trunk > 20 ? "The trunk is folding forward" : "The trunk is very upright",
        detail:
          trunk != null && trunk > 20
            ? `Forward lean is about ${Math.round(trunk)}°. A slight lean is enough.`
            : `Forward lean is about ${Math.round(trunk ?? 0)}°. A small lean helps the foot land under you.`,
        score: 48,
      },
      trunk != null && (trunk > 20 || trunk < 1.5),
    );
    add(
      {
        id: "asymmetry",
        title: "One knee is working harder",
        detail: `Across the whole read, one knee averages ${Math.round(asym ?? 0)}° more bent than the other. That is a real left-right difference, not just the stride cycle.`,
        score: 45,
      },
      (asym ?? 0) > 8,
    );
  } else {
    const ext = mean(ok.map((sample) => sample.kneeExt).filter((v): v is number => v != null && v >= 130));
    const elbow = mean(ok.map((sample) => sample.elbowMean).filter((v): v is number => v != null));
    const shrug = mean(ok.map((sample) => sample.shrug).filter((v): v is number => v != null));
    add(
      {
        id: "locked-knee",
        title: "The knee locks at the bottom",
        detail: `The straighter knee reaches about ${Math.round(ext ?? 0)}°. Leave a little bend at the bottom of the stroke.`,
        score: 34,
      },
      (ext ?? 0) > 162,
    );
    add(
      {
        id: "cramped-knee",
        title: "The knee stays very bent at the bottom",
        detail: `Extension only reaches about ${Math.round(ext ?? 0)}°. The saddle may be low, or the camera is missing the bottom of the stroke.`,
        score: 40,
      },
      ext != null && ext < 132,
    );
    add(
      {
        id: "hip-rock",
        title: "The hips rock through the stroke",
        detail: "Hip position wanders side to side more than the shoulders do. If the camera is still, this is a fit or core leak.",
        score: 47,
      },
      (hipRock ?? 0) > 0.045,
    );
    add(
      {
        id: "shrug",
        title: "Shoulders are up by the ears",
        detail: "The gap from ear to shoulder is short. Drop the shoulders and keep a soft elbow.",
        score: 50,
      },
      shrug != null && shrug < 0.2,
    );
    add(
      {
        id: "stiff-elbow",
        title: "The elbows are locked out",
        detail: `Elbows average ${Math.round(elbow ?? 0)}°. A soft bend takes the buzz out of the road.`,
        score: 48,
      },
      (elbow ?? 0) > 172,
    );
    add(
      {
        id: "low-cadence",
        title: "Cadence is under 70",
        detail: `You are turning about ${Math.round(cadence ?? 0)} rpm. A smaller gear usually smooths the stroke.`,
        score: 42,
      },
      cadence != null && cadence < 70,
    );
  }

  cues.sort((a, b) => a.score - b.score);
  return cues.slice(0, 3);
}

function tendenciesFor(
  sport: SportId,
  samples: Sample[],
  shots: ShotStats,
  formByThird: Array<number | null>,
  cadenceByThird: Array<number | null>,
  overByThird: Array<number | null>,
  forehandShare: number | null,
): Tendency[] {
  const family = familyOf(sport);
  const items: Tendency[] = [];
  const first = formByThird[0];
  const last = formByThird[2];
  if (first != null && last != null && first - last >= 6) {
    items.push({
      id: "form-fade",
      title: "Form fades late",
      detail: `The form score moves from ${Math.round(first)} in the first third to ${Math.round(last)} in the last. The leak shows up as you get tired, not at the start.`,
      tone: "watch",
    });
  }
  const restKneeThird = thirdMeans(
    samples.map((sample) => (sample.wristSpeed < 1.1 ? sample : { ...sample, knee: null })),
    (sample) => sample.knee,
  );
  if (
    family === "racquet" &&
    (restKneeThird[2] ?? 0) >= 170 &&
    (restKneeThird[2] ?? 0) - (restKneeThird[0] ?? 0) >= 8
  ) {
    items.push({
      id: "stands-tall",
      title: "You stand taller between points late",
      detail: `Quiet knees start near ${Math.round(restKneeThird[0] ?? 0)}° and finish near ${Math.round(restKneeThird[2] ?? 0)}°. The ready bend leaves as the session goes on.`,
      tone: "watch",
    });
  }
  if (
    shots.backhand >= 2 &&
    shots.forehandTwist != null &&
    shots.backhandTwist != null &&
    shots.forehandTwist - shots.backhandTwist >= 8
  ) {
    items.push({
      id: "late-backhand",
      title: "Backhands arrive late",
      detail: `Forehand trunk turn averages ${Math.round(shots.forehandTwist)}°. Backhands average ${Math.round(shots.backhandTwist)}°. The shoulder is not around before the backhand starts.`,
      tone: "watch",
    });
  }
  if (forehandShare != null && forehandShare >= 0.68) {
    const handName = "forehand";
    items.push({
      id: "forehand-camp",
      title: "You camp on the forehand side",
      detail: `${Math.round(forehandShare * 100)}% of the visible movement sits on the ${handName} side of your base. The other side is where the late ball will be.`,
      tone: "watch",
    });
  }
  const overFirst = overByThird[0];
  const overLast = overByThird[2];
  if (overFirst != null && overLast != null && overLast - overFirst >= 0.08) {
    items.push({
      id: "overstride-late",
      title: "The stride reaches when you tire",
      detail: `Footstrike lead grows from ${round1(overFirst)} to ${round1(overLast)} torso-lengths. Cadence can stay honest while the foot starts casting forward.`,
      tone: "watch",
    });
  }
  const cadFirst = cadenceByThird[0];
  const cadLast = cadenceByThird[2];
  if (cadFirst != null && cadLast != null && cadFirst - cadLast >= 6) {
    items.push({
      id: "cadence-drop",
      title: family === "ride" ? "Cadence drops late" : "Turnover drops late",
      detail: `It starts near ${Math.round(cadFirst)} and finishes near ${Math.round(cadLast)}.`,
      tone: "watch",
    });
  }
  if (family === "run" && cadLast != null && cadLast >= 170 && (overLast ?? 1) < 0.1) {
    items.push({
      id: "holds-turnover",
      title: "Turnover holds",
      detail: `Cadence is still ${Math.round(cadLast)} late in the read, and the foot is not casting forward.`,
      tone: "good",
    });
  }
  if (family === "ride" && cadLast != null && cadLast >= 88) {
    items.push({
      id: "holds-spin",
      title: "Cadence stays up",
      detail: `The last third is still about ${Math.round(cadLast)} rpm.`,
      tone: "good",
    });
  }
  if (items.length === 0) {
    items.push({
      id: "even",
      title: "No single habit took over",
      detail: "Side bias, late fade, and the usual leaks did not clear the bar on this read. A longer clip will either confirm that or surface one.",
      tone: "good",
    });
  }
  return items.slice(0, 4);
}

function phaseLabel(sport: SportId, samples: Sample[], swings: Swing[]): string {
  const family = familyOf(sport);
  const end = samples.length ? samples[samples.length - 1].t : 0;
  const recent = samples.filter((sample) => sample.ok && end - sample.t <= 1.4);
  if (family === "racquet") {
    const live = swings.some((swing) => end - swing.t <= 1.5);
    return live ? "In a rally" : "Between points";
  }
  if (family === "run") {
    const intensity = mean(recent.map((sample) => sample.intensity)) ?? 0;
    if (intensity > 1.3) return "Surge";
    if (intensity > 0.45) return "Steady";
    return "Easy";
  }
  const cadenceSignal = recent.map((sample) => sample.cycle).filter((v): v is number => v != null);
  if (cadenceSignal.length < 4) return "Finding the pedal";
  return "On the bike";
}

function viewHint(sport: SportId, samples: Sample[]): string {
  const ok = samples.filter((sample) => sample.ok);
  if (ok.length === 0) return "Step into frame so the shoulders, hips, and feet are visible.";
  const side = ok.filter((sample) => sample.view === "side").length;
  const front = ok.filter((sample) => sample.view === "front").length;
  const family = familyOf(sport);
  if (family === "racquet" && side > front) {
    return "This is mostly a side view. Court side and trunk turn read better from the front.";
  }
  if (family !== "racquet" && front > side) {
    return family === "run"
      ? "Front view still reads cadence and symmetry. Move to the side for stride and lean."
      : "Front view hides torso angle and knee extension. Move to the side of the bike.";
  }
  if (ok.length / Math.max(1, samples.length) < 0.45) {
    return "A lot of frames lost the body. Keep the whole athlete in frame.";
  }
  return family === "racquet"
    ? "Front view is reading the racket arm, the knees, and the stance."
    : "Side view is reading the line of the body.";
}

function formNote(score: number | null, cues: Cue[]): string {
  if (score == null) return "Not enough of the body stayed visible to score form.";
  if (cues.length === 0 && score >= 80) return "The checkpoints we can see are in range.";
  if (score >= 85) return "The shape holds. The notes below are the small leaks.";
  if (score >= 70) return "Usable form, with a leak that shows up often enough to matter.";
  if (score >= 55) return "One leak is doing most of the damage. Fix that before adding anything else.";
  return "The read is mostly the leak. One change moves this number.";
}

export function buildPayload(
  sport: SportId,
  hand: ReadPayload["hand"],
  source: ReadPayload["source"],
  samples: Sample[],
  swings: Swing[],
): ReadPayload {
  const ok = samples.filter((sample) => sample.ok);
  const durationSec = samples.length ? samples[samples.length - 1].t - samples[0].t : 0;
  const visibleRatio = samples.length ? ok.length / samples.length : 0;
  const forms = ok.map((sample) => sample.form).filter((v): v is number => v != null);
  const formScore = forms.length >= 5 ? Math.round(mean(forms) ?? 0) : null;
  const formByThird = thirdMeans(samples, (sample) => sample.form);
  const shots = shotStats(swings);
  const rallies = rallyStats(swings, durationSec);

  const cycleSamples = ok.filter((sample) => sample.cycle != null);
  const prominence = familyOf(sport) === "ride" ? 12 : 0.006;
  const minGap = familyOf(sport) === "ride" ? 0.35 : 0.2;
  const cadence = peakRatePerMin(
    cycleSamples.map((sample) => sample.cycle as number),
    cycleSamples.map((sample) => sample.t),
    prominence,
    minGap,
  );
  const cadenceThirdRates: Array<number | null> = [0, 1, 2].map((index) => {
    const start = ok[0]?.t ?? 0;
    const end = ok[ok.length - 1]?.t ?? 0;
    const span = Math.max(0.001, end - start);
    const slice = cycleSamples.filter((sample) => {
      const bucket = Math.min(2, Math.floor(((sample.t - start) / span) * 3));
      return bucket === index;
    });
    if (slice.length < 6) return null;
    return peakRatePerMin(
      slice.map((sample) => sample.cycle as number),
      slice.map((sample) => sample.t),
      prominence,
      minGap,
    );
  });

  const strikes = footStrikes(samples);
  const overstride = mean(strikes);
  const overByThird = thirdMeans(
    samples.filter((sample) => sample.footAhead != null && (sample.kneeExt ?? 0) > 150),
    (sample) => sample.footAhead,
  );

  const hipYs = ok.map((sample) => sample.cycle).filter((v): v is number => familyOf(sport) === "run" && v != null);
  const oscillation = hipYs.length > 4 ? (Math.max(...hipYs) - Math.min(...hipYs)) / 0.2 : null;
  const torso = mean(ok.map((sample) => sample.torsoAngle).filter((v): v is number => v != null));
  const hipXs = ok.map((sample) => sample.hipX).filter((v): v is number => v != null);
  const hipRock = std(hipXs);

  const center = median(hipXs);
  let forehandShare: number | null = null;
  if (center != null && std(hipXs) != null && (std(hipXs) ?? 0) > 0.02) {
    const sign = hand === "right" ? 1 : -1;
    const sided = hipXs.filter((x) => Math.abs(x - center) > 0.015);
    if (sided.length > 8) {
      const fore = sided.filter((x) => (x - center) * sign > 0).length;
      forehandShare = fore / sided.length;
    }
  }

  const cues = cuesFor(sport, samples, shots, cadence, overstride, oscillation, hipRock);
  const style = styleRead(sport, shots, rallies, cadence, torso, overstride, oscillation, overByThird[0]);
  const tendencies = tendenciesFor(sport, samples, shots, formByThird, cadenceThirdRates, overByThird, forehandShare);

  const intensityLine = normalize(downsample(samples, (sample) => sample.intensity));
  const formLine = downsample(samples, (sample) => (sample.form == null ? null : sample.form / 100)).map((v) =>
    Math.max(0, Math.min(1, v)),
  );

  const match = matchRead(sport, durationSec, shots, rallies, cadence, torso, overstride, forehandShare, visibleRatio);

  const confidence: ReadPayload["confidence"] =
    durationSec < 6 || visibleRatio < 0.4 ? "low" : durationSec < 12 || visibleRatio < 0.7 ? "ok" : "high";

  return {
    version: 1,
    sport,
    hand,
    source,
    durationSec: Math.round(durationSec * 10) / 10,
    formScore,
    formNote: formNote(formScore, cues),
    cues,
    style,
    match,
    tendencies,
    timeline: intensityLine,
    formTimeline: formLine,
    confidence,
    visibleRatio: Math.round(visibleRatio * 100) / 100,
    viewHint: viewHint(sport, samples),
    phaseLabel: phaseLabel(sport, samples, swings),
    versusLast: null,
  };
}

function matchRead(
  sport: SportId,
  duration: number,
  shots: ShotStats,
  rallies: { count: number; avg: number; longest: number; work: number },
  cadence: number | null,
  torso: number | null,
  overstride: number | null,
  forehandShare: number | null,
  visibleRatio: number,
): MatchRead {
  const family = familyOf(sport);
  const name = SPORTS[sport].name;
  const rows: { label: string; value: string }[] = [
    { label: "Time read", value: secs(duration) },
    { label: "Body in frame", value: `${Math.round(visibleRatio * 100)}%` },
  ];
  if (family === "racquet") {
    rows.push(
      { label: "Rallies", value: String(rallies.count) },
      { label: "Avg rally", value: rallies.count ? secs(rallies.avg) : "—" },
      { label: "Longest", value: rallies.count ? secs(rallies.longest) : "—" },
      { label: "Drives", value: `${pct(shots.drive, shots.total)}%` },
      { label: "Overhead", value: `${pct(shots.overhead, shots.total)}%` },
      { label: "Low", value: `${pct(shots.low, shots.total)}%` },
    );
    if (forehandShare != null) {
      rows.push({ label: "Forehand side", value: `${Math.round(forehandShare * 100)}%` });
    }
    const rallyWord = rallies.count === 1 ? "rally" : "rallies";
    const swingWord = shots.total === 1 ? "swing" : "swings";
    const headline =
      rallies.count === 0
        ? `${name} read with no clear rally yet.`
        : `${rallies.count} ${rallyWord}, longest ${secs(rallies.longest)}.`;
    const detail =
      shots.total === 0
        ? "No swing cleared the speed bar. A bigger, faster racket path will start the shot count."
        : `${shots.total} ${swingWord}. ${pct(shots.drive, shots.total)}% at drive height, ${pct(shots.overhead, shots.total)}% overhead, ${pct(shots.low, shots.total)}% low. Work time is about ${Math.round(rallies.work * 100)}% of the clip.`;
    return { headline, detail, rows };
  }
  if (family === "run") {
    if (cadence != null) rows.push({ label: "Cadence", value: `${Math.round(cadence)} spm` });
    if (overstride != null) rows.push({ label: "Foot lead", value: round1(overstride).toFixed(2) });
    const headline = cadence == null ? "Not enough steps to time the cadence." : `${Math.round(cadence)} steps per minute.`;
    const detail =
      overstride == null
        ? "Side-on footstrike is not clear yet, so stride length stays blank."
        : `The stance foot leads the hip by ${round1(overstride)} torso-lengths at contact. Under about 0.10 is a landing closer to your center.`;
    return { headline, detail, rows };
  }
  if (cadence != null) rows.push({ label: "Cadence", value: `${Math.round(cadence)} rpm` });
  if (torso != null) rows.push({ label: "Torso", value: `${Math.round(torso)}°` });
  const headline = cadence == null ? "Pedal strokes are not clear yet." : `${Math.round(cadence)} rpm.`;
  const detail =
    torso == null
      ? "Torso angle needs a side view."
      : `The torso sits about ${Math.round(torso)}° off horizontal. Lower is more aero, near 40° is a typical endurance position, and past 60° is upright.`;
  return { headline, detail, rows };
}

export function canPost(payload: ReadPayload): string | null {
  if (payload.durationSec < 4) return "Let it run a few more seconds before posting.";
  if (payload.visibleRatio < 0.25) return "The body is out of frame too often to post this read.";
  if (payload.formScore == null && payload.style == null) return "There is not enough movement to post yet.";
  return null;
}
