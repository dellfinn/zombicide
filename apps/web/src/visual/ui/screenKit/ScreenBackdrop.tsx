import type { ReactNode } from "react";
import headerCrestImg from "../assets/screenKit/header-crest-plate.webp";
import { OrnateButton } from "./OrnateDecor";
import styles from "./screenKit.module.css";

export interface ScreenBackdropProps {
  readonly title?: string;
  readonly eyebrow?: string;
  readonly subtitle?: string;
  readonly backLabel?: string;
  readonly onBack?: () => void;
  readonly headerRight?: ReactNode;
  readonly hideHeader?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

export function ScreenBackdrop({
  title,
  eyebrow = "Vigília de Cinzas",
  subtitle,
  backLabel = "Home",
  onBack,
  headerRight,
  hideHeader = false,
  className,
  children,
}: ScreenBackdropProps) {
  return (
    <div className={[styles.backdrop, className ?? ""].filter(Boolean).join(" ")}>
      <div className={styles.backdropInner}>
        {!hideHeader && title !== undefined && title.length > 0 ? (
          <header className={styles.topHeader}>
            <div className={styles.headerLeft}>
              {onBack ? (
                <OrnateButton variant="secondary" onClick={onBack}>
                  <span aria-hidden="true" className={styles.backArrow}>
                    ←
                  </span>
                  {backLabel}
                </OrnateButton>
              ) : null}
            </div>

            <div className={styles.headerCenterWrap}>
              <div className={styles.headerBannerPlate}>
                <img
                  src={headerCrestImg}
                  alt=""
                  aria-hidden="true"
                  className={styles.headerBannerImg}
                />
                {eyebrow.length > 0 ? <span className={styles.eyebrow}>{eyebrow}</span> : null}
                <h1 className={styles.pageTitle}>{title}</h1>
              </div>
              {subtitle !== undefined && subtitle.length > 0 ? (
                <p className={styles.pageSubtitle}>{subtitle}</p>
              ) : null}
            </div>

            <div className={styles.headerRight}>{headerRight}</div>
          </header>
        ) : null}

        {children}
      </div>
    </div>
  );
}
