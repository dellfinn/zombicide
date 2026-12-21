import { createRoot } from "react-dom/client";
import { createPlayableMatch } from "../../../packages/engine/scenarios";
import { GameTable3D } from "./GameTable3D";
import "./style.css";

if (import.meta.env.DEV) {
  const query = new URLSearchParams(location.search).get("tipo");
  const type = query === "runner" || query === "fatty" ? query : "walker";
  const names = { walker: "Lerdo", runner: "Corredor", fatty: "Balofo" };
  const root = document.querySelector("#root")!;
  const initialMatch = createPlayableMatch({
    scenarioId: 0,
    seed: 2026,
    participants: [{ playerId: "preview-survivor" }],
  });
  createRoot(root).render(
    <>
      <p
        style={{
          padding: "6px 12px",
          margin: 0,
          position: "fixed",
          top: 0,
          left: 0,
          zIndex: 80,
          color: "#e0c9ff",
          background: "#251735",
          fontSize: "14px",
        }}
      >
        Prévia visual · {names[type]} · Vinish.Dev
      </p>
      <GameTable3D
        scenarioNumber={0}
        initialMatch={{
          ...initialMatch,
          enemies: [
            {
              id: "preview-zombie",
              typeId: type,
              zoneId: "t0:se",
              health: type === "fatty" ? 2 : 1,
            },
          ],
        }}
      />
    </>,
  );
}
