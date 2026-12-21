import type { Cue, Music } from "./events";

export type MusicTrack = Music;

export const cueFiles: Record<Cue, readonly [string, ...string[]]> = {
  move: ["footstep.ogg", "footstep-alt.ogg", "footstep-alt2.ogg"],
  door: ["door.ogg", "door-alt.ogg"],
  search: ["card.ogg", "card-alt.ogg"],
  turn: ["turn.ogg", "turn-alt.ogg"],
  objective: ["level.wav"],
  melee: ["melee.wav", "melee-alt.wav"],
  ranged: ["ranged.wav", "ranged-alt.wav"],
  sword: ["sword-attack-01.wav", "sword-attack-02.wav", "sword-attack-03.wav"],
  axe: ["axe-attack-01.wav", "axe-attack-02.wav", "axe-attack-03.wav"],
  dagger: ["dagger-attack-01.wav", "dagger-attack-02.wav", "dagger-attack-03.wav"],
  bow: ["bow-attack-01.wav", "bow-attack-02.wav", "bow-attack-03.wav"],
  crossbow: ["crossbow-attack-01.wav", "crossbow-attack-02.wav", "crossbow-attack-03.wav"],
  magic: ["magic.wav", "magic-alt.wav"],
  damage: ["impact.wav", "impact-alt.wav"],
  injury: ["impact.wav", "impact-alt.wav"],
  survivorDeath: ["impact-alt.wav", "impact.wav"],
  equipment: [
    "equipment-cloth.wav",
    "equipment-cloth-heavy.wav",
    "equipment-metal-1.wav",
    "equipment-metal-2.wav",
  ],
  xp: ["progress.wav", "progress-alt.wav"],
  level: ["level.wav", "level-alt.wav"],
  walker: ["walker.wav", "walker-alt.wav"],
  runner: ["runner.wav", "runner-alt.wav"],
  fatty: ["fatty.wav", "fatty-alt.wav"],
  abomination: ["abomination.wav", "abomination-alt.wav"],
  necromancer: ["necromancer.wav", "necromancer-alt.wav"],
};

export const tracks: Record<MusicTrack, readonly [string, ...string[]]> = {
  exploration: ["exploration.mp3", "exploration-alt.ogg"],
  tension: ["dark-bishop.mp3", "tension-alt.ogg"],
  critical: ["critical.mp3", "battle-alt.ogg"],
  combat: ["battle.mp3", "battle-alt.ogg"],
  necromancy: ["necromancy.mp3"],
  abomination: ["abomination-theme.mp3"],
  victory: ["victory.mp3"],
  defeat: ["defeat.mp3"],
};
