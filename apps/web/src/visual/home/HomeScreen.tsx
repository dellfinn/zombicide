import { useCallback, useEffect, useRef } from "react";
import { SOLO_DIFFICULTY_META } from "../../../../../packages/engine/singleplayer";
import type { HomeUiSfxKind } from "../../audio/homeAudio";
import { useHomeAudio } from "../../audio/useHomeAudio";
import {
  DEFAULT_GAME_SETTINGS,
  resolveEffectiveReducedMotion,
  type GameSettings,
} from "../../gameSettings";
import { useRenderCounter } from "../../perf/renderProfiler";
import { getSurvivorCardAsset } from "../hud/survivorCardAssets";
import {
  Castle,
  Play,
  ScrollText,
  Settings,
  Sparkles,
  Swords,
  Trash2,
  Users,
} from "../icons";
import type { SavedSoloMatchSummary } from "../singleplayer";
import shieldBadgeGold from "../ui/assets/screenKit/shield-badge-gold.webp";
import { HomeAtmosphereCanvas } from "./HomeAtmosphereCanvas";
import { HomeAudioBar } from "./HomeAudioBar";
import { HomeChroniclesPanel } from "./HomeChroniclesPanel";
import { computeParallaxOffset, type ParallaxVector } from "./homeContent";
import homeHeroArt from "./home-hero-art.jpg";
import styles from "./HomeScreen.module.css";

export interface HomeScreenProps {
  readonly savedSolo: SavedSoloMatchSummary | null;
  readonly activeRoomCode?: string | null;
  readonly settings?: GameSettings;
  readonly onContinueSolo: () => void;
  readonly onDiscardSolo: () => void;
  readonly onOpenSoloSetup: () => void;
  readonly onOpenMultiplayer: () => void;
  readonly onOpenGrimoire: () => void;
  readonly onOpenDebugStudio?: () => void;
  readonly onOpenSettings: () => void;
}

function resolveSystemReducedMotion(): boolean {
  if (typeof globalThis === "undefined" || typeof globalThis.matchMedia !== "function") {
    return false;
  }
  return globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ResumeSoloSection({
  savedSolo,
  onContinueSolo,
  onDiscardSolo,
  onPlaySfx,
}: {
  readonly savedSolo: SavedSoloMatchSummary;
  readonly onContinueSolo: () => void;
  readonly onDiscardSolo: () => void;
  readonly onPlaySfx: (kind: HomeUiSfxKind) => void;
}) {
  const savedParticipantIds = savedSolo.state.match.participants
    .slice(0, 4)
    .map((p) => p.characterId);

  return (
    <div className={styles.resumeBlock}>
      <button
        type="button"
        className={styles.resumeCard}
        aria-label="Continuar partida salva"
        onMouseEnter={() => {
          onPlaySfx("hover");
        }}
        onClick={() => {
          onPlaySfx("primary");
          onContinueSolo();
        }}
      >
        <span className={styles.ctaSweep} aria-hidden="true" />
        <div className={styles.resumeText}>
          <span className={styles.resumeKicker}>Campanha em Andamento</span>
          <span className={styles.resumeTitle}>Continuar Partida</span>
          <span className={styles.resumeMeta}>
            Missão {savedSolo.state.match.scenarioNumber} ·{" "}
            {savedSolo.state.match.missionDefinition.name} · Rodada {savedSolo.state.match.round} ·{" "}
            {savedSolo.state.match.participants.length} sobrevivente(s) ·{" "}
            {SOLO_DIFFICULTY_META[savedSolo.state.difficulty].label}
          </span>
        </div>

        <div className={styles.resumeRight}>
          <div className={styles.miniPortraits} aria-hidden="true">
            {savedParticipantIds.map((id, idx) => {
              const asset = getSurvivorCardAsset(id, idx);
              return asset ? (
                <img key={id} src={asset.portraitUrl} alt="" className={styles.miniPortrait} />
              ) : null;
            })}
          </div>
          <span className={styles.resumePlayIcon} aria-hidden="true">
            <Play size={15} />
          </span>
        </div>
      </button>

      <div className={styles.resumeDiscardRow}>
        <button
          type="button"
          className={styles.discardLink}
          onClick={() => {
            onPlaySfx("discard");
            onDiscardSolo();
          }}
        >
          <Trash2 size={12} aria-hidden="true" />
          Descartar progresso salvo
        </button>
      </div>
    </div>
  );
}

function HomeNavStack({
  hasSavedSolo,
  hasActiveRoom,
  activeRoomCode,
  onOpenSoloSetup,
  onOpenMultiplayer,
  onOpenGrimoire,
  onOpenDebugStudio,
  onOpenSettings,
  onPlaySfx,
}: {
  readonly hasSavedSolo: boolean;
  readonly hasActiveRoom: boolean;
  readonly activeRoomCode: string | null;
  readonly onOpenSoloSetup: () => void;
  readonly onOpenMultiplayer: () => void;
  readonly onOpenGrimoire: () => void;
  readonly onOpenDebugStudio?: () => void;
  readonly onOpenSettings: () => void;
  readonly onPlaySfx: (kind: HomeUiSfxKind) => void;
}) {
  const navRef = useRef<HTMLElement | null>(null);

  const handleNavKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const nav = navRef.current;
      if (nav === null) return;
      const buttons = [...nav.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (buttons.length === 0) return;
      const currentIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const nextIdx =
        currentIdx < 0 ? 0 : (currentIdx + delta + buttons.length) % buttons.length;
      buttons[nextIdx]?.focus();
      onPlaySfx("hover");
    },
    [onPlaySfx],
  );

  const handleHover = () => {
    onPlaySfx("hover");
  };

  return (
    <nav
      ref={navRef}
      className={styles.navStack}
      aria-label="Navegação principal"
      onKeyDown={handleNavKeyDown}
    >
      <button
        type="button"
        className={`${styles.navItem} ${hasSavedSolo ? "" : styles.navItemPrimary}`}
        style={{ "--item-index": 0 } as React.CSSProperties}
        onMouseEnter={handleHover}
        onClick={() => {
          onPlaySfx("primary");
          onOpenSoloSetup();
        }}
      >
        {!hasSavedSolo ? <span className={styles.ctaSweep} aria-hidden="true" /> : null}
        <span className={styles.navAccentBar} aria-hidden="true" />
        <span className={styles.navIconBox} aria-hidden="true">
          <Swords size={18} />
        </span>
        <span className={styles.navMeta}>
          <span className={styles.navTitleRow}>
            <span>Campanha Solo</span>
            {!hasSavedSolo ? <span className={styles.primaryTag}>Jogar</span> : null}
          </span>
          <span className={styles.navHint}>Controle de 1 a 6 sobreviventes offline</span>
        </span>
        <span className={styles.navChevron} aria-hidden="true">
          ›
        </span>
      </button>

      <button
        type="button"
        className={styles.navItem}
        style={{ "--item-index": 1 } as React.CSSProperties}
        onMouseEnter={handleHover}
        onClick={() => {
          onPlaySfx("select");
          onOpenMultiplayer();
        }}
      >
        <span className={styles.navAccentBar} aria-hidden="true" />
        <span className={styles.navIconBox} aria-hidden="true">
          <Users size={18} />
        </span>
        <span className={styles.navMeta}>
          <span className={styles.navTitleRow}>
            <span>
              {hasActiveRoom ? `Multiplayer · Sala ${activeRoomCode}` : "Multiplayer Cooperativo"}
            </span>
            {hasActiveRoom ? <span className={styles.liveRoomTag}>Ativa</span> : null}
          </span>
          <span className={styles.navHint}>Crie uma sala privada ou entre por código</span>
        </span>
        <span className={styles.navChevron} aria-hidden="true">
          ›
        </span>
      </button>

      <button
        type="button"
        className={styles.navItem}
        style={{ "--item-index": 2 } as React.CSSProperties}
        onMouseEnter={handleHover}
        onClick={() => {
          onPlaySfx("parchment");
          onOpenGrimoire();
        }}
      >
        <span className={styles.navAccentBar} aria-hidden="true" />
        <span className={styles.navIconBox} aria-hidden="true">
          <ScrollText size={18} />
        </span>
        <span className={styles.navMeta}>
          <span className={styles.navTitleRow}>
            <span>Grimório e Acervo</span>
          </span>
          <span className={styles.navHint}>
            71 equipamentos, 54 cartas de zumbi, heróis e regras
          </span>
        </span>
        <span className={styles.navChevron} aria-hidden="true">
          ›
        </span>
      </button>

      {onOpenDebugStudio ? (
        <button
          type="button"
          className={styles.navItem}
          style={{ "--item-index": 3 } as React.CSSProperties}
          onMouseEnter={handleHover}
          onClick={() => {
            onPlaySfx("select");
            onOpenDebugStudio();
          }}
        >
          <span className={styles.navAccentBar} aria-hidden="true" />
          <span className={styles.navIconBox} aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <span className={styles.navMeta}>
            <span className={styles.navTitleRow}>
              <span>Debug Studio 3D</span>
            </span>
            <span className={styles.navHint}>
              Modelos 3D, animações, equipamentos e Galeria VFX
            </span>
          </span>
          <span className={styles.navChevron} aria-hidden="true">
          ›
        </span>
        </button>
      ) : null}

      <button
        type="button"
        className={styles.navItem}
        style={{ "--item-index": 4 } as React.CSSProperties}
        onMouseEnter={handleHover}
        onClick={() => {
          onPlaySfx("parchment");
          onOpenSettings();
        }}
      >
        <span className={styles.navAccentBar} aria-hidden="true" />
        <span className={styles.navIconBox} aria-hidden="true">
          <Settings size={18} />
        </span>
        <span className={styles.navMeta}>
          <span className={styles.navTitleRow}>
            <span>Configurações</span>
          </span>
          <span className={styles.navHint}>Jogabilidade, áudio, sombras e atalhos da câmera</span>
        </span>
        <span className={styles.navChevron} aria-hidden="true">
          ›
        </span>
      </button>
    </nav>
  );
}

export function HomeScreen({
  savedSolo,
  activeRoomCode = null,
  settings = DEFAULT_GAME_SETTINGS,
  onContinueSolo,
  onDiscardSolo,
  onOpenSoloSetup,
  onOpenMultiplayer,
  onOpenGrimoire,
  onOpenDebugStudio,
  onOpenSettings,
}: HomeScreenProps) {
  useRenderCounter("HomeScreen");
  const hasActiveRoom = activeRoomCode !== null && activeRoomCode.length > 0;
  const reducedMotion = resolveEffectiveReducedMotion(
    resolveSystemReducedMotion(),
    settings.reducedMotion,
  );
  const homeAudio = useHomeAudio(settings);
  const { toggleAudio, nextTrack, unlockAudio, playUiSfx } = homeAudio;

  const shellRef = useRef<HTMLElement | null>(null);
  const parallaxRef = useRef<ParallaxVector>({ x: 0, y: 0 });

  useEffect(() => {
    const handleKeyShortcuts = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target !== null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "m") {
        toggleAudio();
      } else if (key === "n") {
        nextTrack();
      }
    };
    globalThis.addEventListener("keydown", handleKeyShortcuts);
    return () => {
      globalThis.removeEventListener("keydown", handleKeyShortcuts);
    };
  }, [toggleAudio, nextTrack]);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (reducedMotion) return;
      const next = computeParallaxOffset(
        event.clientX,
        event.clientY,
        globalThis.innerWidth,
        globalThis.innerHeight,
        true,
      );
      parallaxRef.current = next;
      const shell = shellRef.current;
      if (shell !== null) {
        shell.style.setProperty("--parallax-x", `${(-next.x * 14).toFixed(2)}px`);
        shell.style.setProperty("--parallax-y", `${(-next.y * 8).toFixed(2)}px`);
      }
    },
    [reducedMotion],
  );

  const handlePointerLeave = useCallback(() => {
    parallaxRef.current = { x: 0, y: 0 };
    const shell = shellRef.current;
    if (shell !== null) {
      shell.style.setProperty("--parallax-x", "0px");
      shell.style.setProperty("--parallax-y", "0px");
    }
  }, []);

  return (
    <main
      ref={shellRef}
      className={`${styles.homeShell} ${reducedMotion ? styles.reducedMotion : ""}`}
      aria-label="Menu Principal — Vigília de Cinzas"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Palco cinematográfico: arte heroica com Ken Burns + parallax */}
      <div className={styles.heroBackdrop} aria-hidden="true">
        <div className={styles.heroParallaxLayer}>
          <img src={homeHeroArt} alt="" className={styles.heroArtwork} />
        </div>
        <div className={styles.torchBloom} />
      </div>

      {/* Vinheta cinematográfica + faixas dramáticas */}
      <div className={styles.atmosphereGlow} aria-hidden="true" />
      <div className={styles.cinemaLetterboxTop} aria-hidden="true" />
      <div className={styles.cinemaLetterboxBottom} aria-hidden="true" />
      {settings.enableFilmGrain ? <div className={styles.filmGrain} aria-hidden="true" /> : null}

      {/* Partículas 60 FPS: brasas, cinzas, bruma e clarão de tocha */}
      <HomeAtmosphereCanvas
        graphicsQuality={settings.graphicsQuality}
        reducedMotion={reducedMotion}
        parallaxRef={parallaxRef}
      />

      {/* Monólito de comando medieval ornamentado */}
      <section className={styles.menuColumn}>
        <span className={`${styles.monolithCorner} ${styles.cornerTL}`} aria-hidden="true" />
        <span className={`${styles.monolithCorner} ${styles.cornerTR}`} aria-hidden="true" />
        <span className={`${styles.monolithCorner} ${styles.cornerBL}`} aria-hidden="true" />
        <span className={`${styles.monolithCorner} ${styles.cornerBR}`} aria-hidden="true" />

        <div className={styles.crestBlock}>
          <div className={styles.crestEmblemWrap} aria-hidden="true">
            <div className={styles.crestHalo} />
            <img src={shieldBadgeGold} alt="" className={styles.crestShieldImg} />
            <Castle size={24} color="#ffebc0" className={styles.crestCastleIcon} />
          </div>

          <span className={styles.brandKicker}>Zombicide · Black Plague</span>
          <h1 className={styles.brandTitle}>Vigília de Cinzas</h1>

          <div className={styles.ornamentDivider} aria-hidden="true">
            <span className={styles.dividerWing} />
            <span className={styles.dividerDiamond} />
            <span className={styles.dividerWing} />
          </div>

          <p className={styles.brandSubtitle}>Tabuleiro Cooperativo Medieval 3D</p>
        </div>

        {savedSolo ? (
          <ResumeSoloSection
            savedSolo={savedSolo}
            onContinueSolo={onContinueSolo}
            onDiscardSolo={onDiscardSolo}
            onPlaySfx={playUiSfx}
          />
        ) : null}

        <HomeNavStack
          hasSavedSolo={savedSolo !== null}
          hasActiveRoom={hasActiveRoom}
          activeRoomCode={activeRoomCode}
          onOpenSoloSetup={onOpenSoloSetup}
          onOpenMultiplayer={onOpenMultiplayer}
          onOpenGrimoire={onOpenGrimoire}
          onOpenDebugStudio={onOpenDebugStudio}
          onOpenSettings={onOpenSettings}
          onPlaySfx={playUiSfx}
        />
      </section>

      {/* Companhia de Sobreviventes & Crônicas da Vigília */}
      <HomeChroniclesPanel reducedMotion={reducedMotion} onPlaySfx={playUiSfx} />

      {/* Rodapé cinematográfico com deck de áudio interativo */}
      <HomeAudioBar
        enabled={homeAudio.enabled}
        isPlaying={homeAudio.isPlaying}
        awaitingGesture={homeAudio.awaitingGesture}
        track={homeAudio.track}
        hasActiveRoom={hasActiveRoom}
        activeRoomCode={activeRoomCode}
        onToggleAudio={toggleAudio}
        onUnlockAudio={unlockAudio}
        onNextTrack={nextTrack}
      />
    </main>
  );
}
