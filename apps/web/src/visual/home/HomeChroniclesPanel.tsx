import { useEffect, useState } from "react";
import type { HomeUiSfxKind } from "../../audio/homeAudio";
import { getSurvivorCardAsset } from "../hud/survivorCardAssets";
import { Flame } from "../icons";
import { HOME_CHRONICLES, HOME_HERO_SHOWCASE, type HomeHeroShowcaseEntry } from "./homeContent";
import styles from "./HomeScreen.module.css";

export interface HomeChroniclesPanelProps {
  readonly reducedMotion: boolean;
  readonly onPlaySfx: (kind: HomeUiSfxKind) => void;
}

export function HomeChroniclesPanel({ reducedMotion, onPlaySfx }: HomeChroniclesPanelProps) {
  const [chronicleIdx, setChronicleIdx] = useState(0);
  const [selectedHeroId, setSelectedHeroId] = useState<HomeHeroShowcaseEntry["id"] | null>(null);
  const [hoveredHeroId, setHoveredHeroId] = useState<HomeHeroShowcaseEntry["id"] | null>(null);

  useEffect(() => {
    if (reducedMotion || selectedHeroId !== null || hoveredHeroId !== null) return;
    const timer = setInterval(() => {
      setChronicleIdx((prev) => (prev + 1) % HOME_CHRONICLES.length);
    }, 8500);
    return () => {
      clearInterval(timer);
    };
  }, [reducedMotion, selectedHeroId, hoveredHeroId]);

  const activeHeroId = hoveredHeroId ?? selectedHeroId;
  const activeHero =
    activeHeroId !== null
      ? (HOME_HERO_SHOWCASE.find((entry) => entry.id === activeHeroId) ?? null)
      : null;
  const activeChronicle = HOME_CHRONICLES[chronicleIdx] ?? HOME_CHRONICLES[0];

  return (
    <aside className={styles.rightShowcase} aria-label="Companhia e Crônicas da Vigília">
      <div className={styles.chroniclePlaque}>
        <span className={`${styles.plaqueCorner} ${styles.cornerTL}`} aria-hidden="true" />
        <span className={`${styles.plaqueCorner} ${styles.cornerTR}`} aria-hidden="true" />
        <span className={`${styles.plaqueCorner} ${styles.cornerBL}`} aria-hidden="true" />
        <span className={`${styles.plaqueCorner} ${styles.cornerBR}`} aria-hidden="true" />

        {activeHero !== null ? (
          <div className={styles.heroDossier} key={activeHero.id}>
            <div className={styles.chronicleKicker}>
              <Flame size={12} color="#f5b856" aria-hidden="true" />
              <span>
                {activeHero.name} · {activeHero.title}
              </span>
            </div>
            <p className={styles.chronicleQuote}>{activeHero.skillLabel}</p>
            <span className={styles.chronicleMeta}>Armamento Inicial: {activeHero.weapon}</span>
          </div>
        ) : (
          <div className={styles.chronicleBody} key={activeChronicle.id}>
            <div className={styles.chronicleKicker}>
              <Flame size={12} color="#f5b856" aria-hidden="true" />
              <span>{activeChronicle.chapter}</span>
            </div>
            <p className={styles.chronicleQuote}>“{activeChronicle.quote}”</p>
            <div className={styles.chronicleFooter}>
              <span className={styles.chronicleMeta}>{activeChronicle.attribution}</span>
              <div className={styles.chronicleDots} role="tablist" aria-label="Crônicas da Vigília">
                {HOME_CHRONICLES.map((entry, idx) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === chronicleIdx}
                    aria-label={entry.chapter}
                    className={`${styles.chronicleDot} ${idx === chronicleIdx ? styles.chronicleDotActive : ""}`}
                    onClick={() => {
                      onPlaySfx("parchment");
                      setChronicleIdx(idx);
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className={styles.companyStrip}>
        <span className={styles.companyLabel}>Companhia da Vigília</span>
        <div className={styles.companyMedallions}>
          {HOME_HERO_SHOWCASE.map((hero, idx) => {
            const asset = getSurvivorCardAsset(hero.id, idx);
            const isSelected = selectedHeroId === hero.id;
            const isActive = activeHeroId === hero.id;
            return (
              <button
                key={hero.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${hero.name} — ${hero.title}`}
                title={`${hero.name} · ${hero.title}`}
                className={`${styles.heroMedallion} ${isActive ? styles.heroMedallionActive : ""}`}
                style={
                  asset !== null
                    ? ({
                        "--hero-accent": asset.pegColor,
                        "--hero-glow": asset.pegGlow,
                      } as React.CSSProperties)
                    : undefined
                }
                onMouseEnter={() => {
                  setHoveredHeroId(hero.id);
                  onPlaySfx("hover");
                }}
                onMouseLeave={() => {
                  setHoveredHeroId((prev) => (prev === hero.id ? null : prev));
                }}
                onFocus={() => {
                  setHoveredHeroId(hero.id);
                }}
                onBlur={() => {
                  setHoveredHeroId((prev) => (prev === hero.id ? null : prev));
                }}
                onClick={() => {
                  onPlaySfx("parchment");
                  setSelectedHeroId((prev) => (prev === hero.id ? null : hero.id));
                }}
              >
                {asset !== null ? (
                  <img src={asset.portraitUrl} alt="" className={styles.heroMedallionImg} />
                ) : (
                  <span>{hero.name.slice(0, 1)}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
