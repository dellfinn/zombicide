import {
  Castle,
  Play,
  ScrollText,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Volume2,
} from "../icons";
import { SOLO_DIFFICULTY_META } from "../../../../../packages/engine/singleplayer";
import { getSurvivorCardAsset } from "../hud/survivorCardAssets";
import type { SavedSoloMatchSummary } from "../singleplayer";
import homeHeroArt from "./home-hero-art.jpg";
import { useRenderCounter } from "../../perf/renderProfiler";
import styles from "./HomeScreen.module.css";

export interface HomeScreenProps {
  readonly savedSolo: SavedSoloMatchSummary | null;
  readonly activeRoomCode?: string | null;
  readonly onContinueSolo: () => void;
  readonly onDiscardSolo: () => void;
  readonly onOpenSoloSetup: () => void;
  readonly onOpenMultiplayer: () => void;
  readonly onOpenGrimoire: () => void;
  readonly onOpenDebugStudio?: () => void;
  readonly onOpenSettings: () => void;
}

function ResumeSoloSection({
  savedSolo,
  onContinueSolo,
  onDiscardSolo,
}: {
  readonly savedSolo: SavedSoloMatchSummary;
  readonly onContinueSolo: () => void;
  readonly onDiscardSolo: () => void;
}) {
  const savedParticipantIds = savedSolo.state.match.participants
    .slice(0, 4)
    .map((p) => p.characterId);

  return (
    <>
      <button
        type="button"
        className={styles.resumeCard}
        aria-label="Continuar partida salva"
        onClick={onContinueSolo}
      >
        <div className={styles.resumeText}>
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
        <button type="button" className={styles.discardLink} onClick={onDiscardSolo}>
          <Trash2 size={12} aria-hidden="true" />
          Descartar progresso salvo
        </button>
      </div>
    </>
  );
}

function HomeNavStack({
  hasActiveRoom,
  activeRoomCode,
  onOpenSoloSetup,
  onOpenMultiplayer,
  onOpenGrimoire,
  onOpenDebugStudio,
  onOpenSettings,
}: {
  readonly hasActiveRoom: boolean;
  readonly activeRoomCode: string | null;
  readonly onOpenSoloSetup: () => void;
  readonly onOpenMultiplayer: () => void;
  readonly onOpenGrimoire: () => void;
  readonly onOpenDebugStudio?: () => void;
  readonly onOpenSettings: () => void;
}) {
  return (
    <nav className={styles.navStack} aria-label="Navegação principal">
      <button type="button" className={styles.navItem} onClick={onOpenSoloSetup}>
        <span className={styles.navIconBox} aria-hidden="true">
          <Shield size={18} />
        </span>
        <span className={styles.navMeta}>
          <span>Campanha Solo</span>
          <span className={styles.navHint}>Controle de 1 a 6 sobreviventes offline</span>
        </span>
      </button>

      <button type="button" className={styles.navItem} onClick={onOpenMultiplayer}>
        <span className={styles.navIconBox} aria-hidden="true">
          <Users size={18} />
        </span>
        <span className={styles.navMeta}>
          <span>
            {hasActiveRoom ? `Multiplayer · Sala ${activeRoomCode}` : "Multiplayer Cooperativo"}
          </span>
          <span className={styles.navHint}>Crie uma sala privada ou entre por código</span>
        </span>
      </button>

      <button type="button" className={styles.navItem} onClick={onOpenGrimoire}>
        <span className={styles.navIconBox} aria-hidden="true">
          <ScrollText size={18} />
        </span>
        <span className={styles.navMeta}>
          <span>Grimório e Acervo</span>
          <span className={styles.navHint}>
            71 equipamentos, 54 cartas de zumbi, heróis e regras
          </span>
        </span>
      </button>

      {onOpenDebugStudio ? (
        <button type="button" className={styles.navItem} onClick={onOpenDebugStudio}>
          <span className={styles.navIconBox} aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <span className={styles.navMeta}>
            <span>Debug Studio 3D</span>
            <span className={styles.navHint}>
              Inspecione modelos, animações, ossos e equipamentos
            </span>
          </span>
        </button>
      ) : null}

      <button type="button" className={styles.navItem} onClick={onOpenSettings}>
        <span className={styles.navIconBox} aria-hidden="true">
          <Settings size={18} />
        </span>
        <span className={styles.navMeta}>
          <span>Configurações</span>
          <span className={styles.navHint}>Jogabilidade, áudio, sombras e atalhos da câmera</span>
        </span>
      </button>
    </nav>
  );
}

export function HomeScreen({
  savedSolo,
  activeRoomCode = null,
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

  return (
    <main className={styles.homeShell} aria-label="Menu Principal — Vigília de Cinzas">
      <div className={styles.heroBackdrop} aria-hidden="true">
        <img src={homeHeroArt} alt="" className={styles.heroArtwork} />
      </div>
      <div className={styles.atmosphereGlow} aria-hidden="true" />

      <section className={styles.menuColumn}>
        <div className={styles.crestBlock}>
          <div className={styles.crestBadge} aria-hidden="true">
            <Castle size={28} color="#f5d58b" />
          </div>
          <h1 className={styles.brandTitle}>Vigília de Cinzas</h1>
          <p className={styles.brandSubtitle}>Tabuleiro Cooperativo Medieval</p>
        </div>

        {savedSolo ? (
          <ResumeSoloSection
            savedSolo={savedSolo}
            onContinueSolo={onContinueSolo}
            onDiscardSolo={onDiscardSolo}
          />
        ) : null}

        <HomeNavStack
          hasActiveRoom={hasActiveRoom}
          activeRoomCode={activeRoomCode}
          onOpenSoloSetup={onOpenSoloSetup}
          onOpenMultiplayer={onOpenMultiplayer}
          onOpenGrimoire={onOpenGrimoire}
          onOpenDebugStudio={onOpenDebugStudio}
          onOpenSettings={onOpenSettings}
        />
      </section>

      <div className={styles.villageDeco} aria-hidden="true">
        <p className={styles.showcaseCaption}>
          “Quando os sinos da vigília calam, só a chama dos faróis mantém a horda fora dos muros.”
        </p>
      </div>

      <footer className={styles.statusBar}>
        <span>Vigília de Cinzas · Edição 3D Cooperativa</span>
        <div className={styles.statusRight}>
          <Volume2 size={14} color="#d9b46c" aria-hidden="true" />
          <span className={styles.serverPill}>
            <span className={styles.serverDot} aria-hidden="true" />
            {hasActiveRoom ? `Sala ${activeRoomCode} ativa` : "Servidor Online"}
          </span>
        </div>
      </footer>
    </main>
  );
}
