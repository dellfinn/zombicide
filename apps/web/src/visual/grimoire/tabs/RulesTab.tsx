import { useMemo } from "react";
import { screenKitStyles } from "../../ui/screenKit";
import { buildGrimoireRuleSections } from "../lightweightData";
import styles from "../GrimoireScreen.module.css";

export function RulesTab() {
  const sections = useMemo(() => buildGrimoireRuleSections(), []);

  return (
    <section className={styles.rulesGrid} aria-label="Guia rápido de regras">
      {sections.map((section) => (
        <article key={section.id} className={screenKitStyles.panel}>
          <div className={screenKitStyles.panelHeader}>
            <h2 className={screenKitStyles.panelTitle}>{section.title}</h2>
          </div>
          <ul className={styles.ruleList}>
            {section.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
