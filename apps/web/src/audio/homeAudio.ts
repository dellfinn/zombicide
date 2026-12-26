import { DEFAULT_AUDIO_ENABLED, isAutomatedBrowserEnvironment } from "./gameAudioPlayer.ts";

export interface HomeSoundtrackEntry {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly file: string;
}

export const HOME_SOUNDTRACK_PLAYLIST: readonly [HomeSoundtrackEntry, ...HomeSoundtrackEntry[]] = [
  {
    id: "dark-bishop",
    title: "Vigília Sombria",
    subtitle: "Catedral em Chamas",
    file: "dark-bishop.mp3",
  },
  {
    id: "necromancy",
    title: "Ecos da Necromancia",
    subtitle: "Requiem das Cinzas",
    file: "necromancy.mp3",
  },
  {
    id: "exploration",
    title: "Brumas da Cidadela",
    subtitle: "Patrulha Noturna",
    file: "exploration.mp3",
  },
  {
    id: "wraiths",
    title: "Espectros do Inverno",
    subtitle: "Cerco nos Muros",
    file: "tension-alt.ogg",
  },
  {
    id: "whispers",
    title: "Sussurros na Névoa",
    subtitle: "Antes da Horda",
    file: "exploration-alt.ogg",
  },
];

export type HomeUiSfxKind = "hover" | "select" | "primary" | "parchment" | "discard" | "track";

export const HOME_UI_SFX_FILES: Readonly<Record<HomeUiSfxKind, readonly string[]>> = {
  hover: ["turn.ogg", "turn-alt.ogg"],
  select: ["equipment-metal-1.wav", "equipment-metal-2.wav"],
  primary: ["level.wav", "sword-attack-01.wav"],
  parchment: ["card.ogg", "card-alt.ogg", "equipment-cloth.wav"],
  discard: ["door-alt.ogg"],
  track: ["progress.wav", "progress-alt.wav"],
};

export interface HomeAudioVolumeInput {
  readonly masterVolume: number;
  readonly musicVolume: number;
  readonly sfxVolume: number;
  readonly enabled: boolean;
}

export interface HomeAudioGains {
  readonly music: number;
  readonly ambience: number;
  readonly sfx: number;
}

export interface HomeAudioSnapshot {
  readonly enabled: boolean;
  readonly awaitingGesture: boolean;
  readonly isPlaying: boolean;
  readonly trackIndex: number;
  readonly track: HomeSoundtrackEntry;
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function percentToUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return clampUnit(value / 100);
}

export function computeHomeAudioGains(input: HomeAudioVolumeInput): HomeAudioGains {
  if (!input.enabled) {
    return { music: 0, ambience: 0, sfx: 0 };
  }
  const master = percentToUnit(input.masterVolume);
  const musicPct = percentToUnit(input.musicVolume);
  const sfxPct = percentToUnit(input.sfxVolume);
  return {
    music: Number((master * musicPct * 0.44).toFixed(4)),
    ambience: Number((master * Math.max(musicPct * 0.7, sfxPct * 0.55) * 0.28).toFixed(4)),
    sfx: Number((master * sfxPct * 0.54).toFixed(4)),
  };
}

export function getNextHomeTrackIndex(
  currentIndex: number,
  total: number = HOME_SOUNDTRACK_PLAYLIST.length,
): number {
  if (total <= 0) return 0;
  const safeCurrent = Number.isFinite(currentIndex) ? Math.trunc(currentIndex) : 0;
  return ((safeCurrent % total) + total + 1) % total;
}

function resolveAudioUrl(file: string): string {
  const baseUrl =
    typeof import.meta !== "undefined" &&
    typeof import.meta.env === "object" &&
    import.meta.env !== null &&
    typeof import.meta.env.BASE_URL === "string"
      ? import.meta.env.BASE_URL
      : "/";
  return `${baseUrl}audio/${file}`;
}

function isAudioDomError(error: unknown, name: string): boolean {
  return (
    (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === name) ||
    (typeof error === "object" &&
      error !== null &&
      "name" in error &&
      (error as { name?: unknown }).name === name)
  );
}

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof globalThis === "undefined") return null;
  const candidate = globalThis as typeof globalThis & {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return candidate.AudioContext ?? candidate.webkitAudioContext ?? null;
}

interface AmbienceGraph {
  readonly masterGain: GainNode;
  readonly fireSource: AudioBufferSourceNode;
  readonly windSource: AudioBufferSourceNode;
  readonly windLfo: OscillatorNode;
}

export class HomeAudioEngine {
  private enabled: boolean;
  private readonly mutedByAutomation: boolean;
  private volumes: Omit<HomeAudioVolumeInput, "enabled">;
  private trackIndex = 0;
  private music: HTMLAudioElement | null = null;
  private fadingMusic: HTMLAudioElement | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private fadeProgress = 1;
  private hidden = false;
  private awaitingGesture = false;
  private isPlaying = false;
  private hasPlayedOpeningChime = false;
  private disposed = false;

  private audioCtx: AudioContext | null = null;
  private ambienceGraph: AmbienceGraph | null = null;
  private crackleTimer: ReturnType<typeof setTimeout> | null = null;
  private sfxVoices = new Set<HTMLAudioElement>();
  private sfxCursors = new Map<HomeUiSfxKind, number>();
  private lastHoverAt = 0;
  private readonly onChange: (snapshot: HomeAudioSnapshot) => void;

  constructor(
    onChange: (snapshot: HomeAudioSnapshot) => void,
    volumes: Omit<HomeAudioVolumeInput, "enabled"> = {
      masterVolume: 75,
      musicVolume: 60,
      sfxVolume: 85,
    },
    initialEnabled: boolean = DEFAULT_AUDIO_ENABLED,
    mutedByAutomation: boolean = isAutomatedBrowserEnvironment(),
  ) {
    this.onChange = onChange;
    this.volumes = { ...volumes };
    this.mutedByAutomation = mutedByAutomation;
    this.enabled = mutedByAutomation ? false : initialEnabled;
  }

  getSnapshot(): HomeAudioSnapshot {
    const track = HOME_SOUNDTRACK_PLAYLIST[this.trackIndex] ?? HOME_SOUNDTRACK_PLAYLIST[0];
    return {
      enabled: this.enabled,
      awaitingGesture: this.awaitingGesture,
      isPlaying: this.isPlaying,
      trackIndex: this.trackIndex,
      track,
    };
  }

  start(): void {
    if (this.disposed || this.mutedByAutomation) {
      this.notify();
      return;
    }
    if (this.music === null) {
      this.loadTrack(this.trackIndex, true);
    } else if (this.enabled && !this.hidden) {
      this.resumePlayback();
    }
    this.notify();
  }

  setVolumes(volumes: Omit<HomeAudioVolumeInput, "enabled">): void {
    this.volumes = { ...volumes };
    this.applyVolumes();
  }

  setEnabled(nextEnabled: boolean): void {
    if (this.disposed) return;
    this.enabled = this.mutedByAutomation ? false : nextEnabled;
    if (!this.enabled) {
      this.awaitingGesture = false;
      this.isPlaying = false;
      this.stopFade();
      this.music?.pause();
      this.stopAmbience();
      this.stopSfxVoices();
      this.notify();
      return;
    }

    this.awaitingGesture = false;
    if (!this.hidden) {
      this.ensureAudioContext();
      if (this.music === null) {
        this.loadTrack(this.trackIndex, true);
      } else {
        this.resumePlayback();
      }
      this.startAmbience();
      if (!this.hasPlayedOpeningChime) {
        this.hasPlayedOpeningChime = true;
        this.playWatchtowerChime();
      }
    }
    this.notify();
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  unlockFromGesture(): void {
    if (this.disposed || this.mutedByAutomation || !this.enabled || this.hidden) return;
    const wasWaiting = this.awaitingGesture || !this.isPlaying;
    this.awaitingGesture = false;
    this.ensureAudioContext();
    if (this.audioCtx !== null && this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {
        /* ignora bloqueio residual */
      });
    }
    if (this.music === null) {
      this.loadTrack(this.trackIndex, true);
    } else if (this.music.paused) {
      this.resumePlayback();
    }
    this.startAmbience();
    if (wasWaiting && !this.hasPlayedOpeningChime) {
      this.hasPlayedOpeningChime = true;
      this.playWatchtowerChime();
    }
    this.notify();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) {
      this.isPlaying = false;
      this.stopFade();
      this.music?.pause();
      this.stopAmbience();
      this.stopSfxVoices();
      this.notify();
    } else if (this.enabled && !this.mutedByAutomation) {
      this.resumePlayback();
      this.startAmbience();
      this.notify();
    }
  }

  nextTrack(): HomeSoundtrackEntry {
    this.trackIndex = getNextHomeTrackIndex(this.trackIndex);
    if (!this.mutedByAutomation && !this.disposed) {
      this.loadTrack(this.trackIndex, true);
      if (this.enabled && !this.hidden) {
        this.playUiSfx("track");
      }
    }
    this.notify();
    return HOME_SOUNDTRACK_PLAYLIST[this.trackIndex] ?? HOME_SOUNDTRACK_PLAYLIST[0];
  }

  playUiSfx(kind: HomeUiSfxKind): void {
    if (this.disposed || this.mutedByAutomation || !this.enabled || this.hidden) return;
    const gains = this.getGains();
    if (gains.sfx <= 0.002) return;

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (kind === "hover") {
      if (now - this.lastHoverAt < 52) return;
      this.lastHoverAt = now;
      this.playSynthHover(gains.sfx);
      return;
    }

    this.playSynthAccent(kind, gains.sfx);
    this.playSampledSfx(kind, gains.sfx);
  }

  dispose(): void {
    this.disposed = true;
    this.isPlaying = false;
    this.awaitingGesture = false;
    this.stopFade();
    this.music?.pause();
    this.music = null;
    this.stopAmbience();
    this.stopSfxVoices();
    if (this.audioCtx !== null) {
      void this.audioCtx.close().catch(() => {
        /* ignora erro ao encerrar contexto */
      });
      this.audioCtx = null;
    }
  }

  private getGains(): HomeAudioGains {
    return computeHomeAudioGains({
      ...this.volumes,
      enabled: this.enabled && !this.hidden && !this.mutedByAutomation,
    });
  }

  private notify(): void {
    this.onChange(this.getSnapshot());
  }

  private loadTrack(index: number, crossfade: boolean): void {
    if (typeof Audio === "undefined") return;
    const entry = HOME_SOUNDTRACK_PLAYLIST[index] ?? HOME_SOUNDTRACK_PLAYLIST[0];
    this.stopFade();

    const previous = this.music;
    const next = new Audio(resolveAudioUrl(entry.file));
    next.preload = "auto";
    next.volume = 0;
    next.addEventListener(
      "ended",
      () => {
        if (this.music === next && this.enabled && !this.hidden && !this.disposed) {
          this.trackIndex = getNextHomeTrackIndex(this.trackIndex);
          this.loadTrack(this.trackIndex, true);
          this.notify();
        }
      },
      { once: true },
    );

    this.music = next;
    if (!this.enabled || this.hidden) {
      previous?.pause();
      this.isPlaying = false;
      return;
    }

    this.playMusicElement(next, previous, crossfade);
  }

  private resumePlayback(): void {
    if (this.music === null) return;
    if (this.music.ended) {
      this.trackIndex = getNextHomeTrackIndex(this.trackIndex);
      this.loadTrack(this.trackIndex, true);
      return;
    }
    this.playMusicElement(this.music, null, true);
  }

  private playMusicElement(
    next: HTMLAudioElement,
    previous: HTMLAudioElement | null,
    smoothFade: boolean,
  ): void {
    void next
      .play()
      .then(() => {
        if (this.disposed || this.music !== next) {
          next.pause();
          return;
        }
        this.awaitingGesture = false;
        this.isPlaying = true;
        this.startAmbience();
        if (!this.hasPlayedOpeningChime) {
          this.hasPlayedOpeningChime = true;
          this.playWatchtowerChime();
        }
        if (smoothFade) {
          this.startFade(previous);
        } else {
          previous?.pause();
          this.fadeProgress = 1;
          this.applyVolumes();
        }
        this.notify();
      })
      .catch((error: unknown) => {
        if (isAudioDomError(error, "AbortError")) return;
        if (isAudioDomError(error, "NotAllowedError")) {
          this.awaitingGesture = true;
          this.isPlaying = false;
          previous?.pause();
          this.stopFade();
          this.notify();
        }
      });
  }

  private startFade(previous: HTMLAudioElement | null): void {
    this.stopFade();
    this.fadingMusic = previous;
    this.fadeProgress = 0;
    this.applyVolumes();

    let step = 0;
    const totalSteps = 14;
    this.fadeTimer = setInterval(() => {
      step += 1;
      this.fadeProgress = Math.min(1, step / totalSteps);
      this.applyVolumes();
      if (step >= totalSteps) {
        this.stopFade();
      }
    }, 80);
  }

  private stopFade(): void {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.fadingMusic?.pause();
    this.fadingMusic = null;
    this.fadeProgress = 1;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    const gains = this.getGains();
    if (this.music !== null) {
      this.music.volume = clampUnit(gains.music * this.fadeProgress);
    }
    if (this.fadingMusic !== null) {
      this.fadingMusic.volume = clampUnit(gains.music * (1 - this.fadeProgress));
    }
    if (this.ambienceGraph !== null && this.audioCtx !== null) {
      const now = this.audioCtx.currentTime;
      this.ambienceGraph.masterGain.gain.setTargetAtTime(gains.ambience, now, 0.12);
    }
    for (const voice of this.sfxVoices) {
      voice.volume = clampUnit(gains.sfx * 0.72);
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.disposed || this.mutedByAutomation) return null;
    if (this.audioCtx !== null) return this.audioCtx;
    const AudioCtxCtor = getAudioContextConstructor();
    if (AudioCtxCtor === null) return null;
    try {
      this.audioCtx = new AudioCtxCtor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private startAmbience(): void {
    if (this.disposed || this.mutedByAutomation || !this.enabled || this.hidden) return;
    if (this.ambienceGraph !== null) {
      this.applyVolumes();
      return;
    }
    const ctx = this.ensureAudioContext();
    if (ctx === null || ctx.state === "suspended") return;

    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = lastOut * 2.8;
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // 1. Braseiro / tocha quente (grave + estalos sutis)
    const fireSource = ctx.createBufferSource();
    fireSource.buffer = buffer;
    fireSource.loop = true;
    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = "lowpass";
    fireFilter.frequency.value = 260;
    const fireGain = ctx.createGain();
    fireGain.gain.value = 0.65;
    fireSource.connect(fireFilter);
    fireFilter.connect(fireGain);
    fireGain.connect(masterGain);

    // 2. Vento sombrio pelas muralhas com modulação lenta
    const windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 310;
    windFilter.Q.value = 2.4;
    const windLfo = ctx.createOscillator();
    windLfo.type = "sine";
    windLfo.frequency.value = 0.09;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 115;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    const windGain = ctx.createGain();
    windGain.gain.value = 0.34;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);

    fireSource.start();
    windSource.start();
    windLfo.start();

    this.ambienceGraph = { masterGain, fireSource, windSource, windLfo };
    this.applyVolumes();
    this.scheduleNextCrackle();
  }

  private scheduleNextCrackle(): void {
    if (this.crackleTimer !== null) {
      clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.disposed || this.ambienceGraph === null || !this.enabled || this.hidden) return;
    const delayMs = 260 + Math.random() * 980;
    this.crackleTimer = setTimeout(() => {
      this.triggerHearthCrackle();
      this.scheduleNextCrackle();
    }, delayMs);
  }

  private triggerHearthCrackle(): void {
    const ctx = this.audioCtx;
    const graph = this.ambienceGraph;
    if (ctx === null || graph === null || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(1100 + Math.random() * 1900, now);
    osc.frequency.exponentialRampToValueAtTime(180 + Math.random() * 220, now + 0.028);

    filter.type = "highpass";
    filter.frequency.value = 720;

    const peak = 0.07 + Math.random() * 0.14;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(graph.masterGain);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  private stopAmbience(): void {
    if (this.crackleTimer !== null) {
      clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.ambienceGraph === null) return;
    const { masterGain, fireSource, windSource, windLfo } = this.ambienceGraph;
    this.ambienceGraph = null;
    try {
      fireSource.stop();
      windSource.stop();
      windLfo.stop();
      masterGain.disconnect();
    } catch {
      /* nós já encerrados */
    }
  }

  private playWatchtowerChime(): void {
    const ctx = this.ensureAudioContext();
    if (ctx === null || ctx.state !== "running") return;
    const gains = this.getGains();
    if (gains.music <= 0.005) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(Math.min(0.16, gains.music * 0.42), now + 0.045);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
    master.connect(ctx.destination);

    // Parciais harmônicos de sino medieval de bronze (Ré menor sombrio)
    const partials: readonly [number, number][] = [
      [146.83, 1.0],
      [220.0, 0.42],
      [293.66, 0.36],
      [349.23, 0.22],
      [587.33, 0.14],
    ];
    for (const [freq, weight] of partials) {
      const osc = ctx.createOscillator();
      const partialGain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      partialGain.gain.setValueAtTime(weight, now);
      partialGain.gain.exponentialRampToValueAtTime(0.001, now + 3.2);
      osc.connect(partialGain);
      partialGain.connect(master);
      osc.start(now);
      osc.stop(now + 3.5);
    }
  }

  private playSynthHover(sfxGain: number): void {
    const ctx = this.ensureAudioContext();
    if (ctx === null || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const pitchJitter = 0.95 + Math.random() * 0.1;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(760 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(420 * pitchJitter, now + 0.055);

    filter.type = "bandpass";
    filter.frequency.value = 1250 * pitchJitter;
    filter.Q.value = 2.8;

    const level = clampUnit(sfxGain * 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.072);
  }

  private playSynthAccent(kind: Exclude<HomeUiSfxKind, "hover">, sfxGain: number): void {
    const ctx = this.ensureAudioContext();
    if (ctx === null || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === "primary") {
      osc.type = "sawtooth";
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(640, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.34);
      osc.frequency.setValueAtTime(146.83, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.32);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(clampUnit(sfxGain * 0.2), now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
      return;
    }

    if (kind === "track") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(clampUnit(sfxGain * 0.12), now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }

    osc.type = "triangle";
    osc.frequency.setValueAtTime(kind === "discard" ? 190 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(kind === "discard" ? 95 : 210, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(clampUnit(sfxGain * 0.12), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  private playSampledSfx(kind: HomeUiSfxKind, sfxGain: number): void {
    if (typeof Audio === "undefined") return;
    const files = HOME_UI_SFX_FILES[kind];
    if (files.length === 0) return;

    if (this.sfxVoices.size >= 4) {
      const oldest = this.sfxVoices.values().next().value;
      if (oldest !== undefined) {
        oldest.pause();
        this.sfxVoices.delete(oldest);
      }
    }

    const cursor = this.sfxCursors.get(kind) ?? 0;
    this.sfxCursors.set(kind, cursor + 1);
    const file = files[cursor % files.length] ?? files[0];
    const voice = new Audio(resolveAudioUrl(file));
    voice.volume = clampUnit(sfxGain * (kind === "primary" ? 0.78 : 0.62));
    this.sfxVoices.add(voice);

    const cleanup = () => {
      this.sfxVoices.delete(voice);
    };
    voice.addEventListener("ended", cleanup, { once: true });
    voice.addEventListener("error", cleanup, { once: true });
    void voice.play().catch(cleanup);
  }

  private stopSfxVoices(): void {
    for (const voice of this.sfxVoices) {
      voice.pause();
    }
    this.sfxVoices.clear();
  }
}
