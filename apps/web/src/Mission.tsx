import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_REFERENCE_TEXTURES } from "./visual/board/referenceTextures";

// Ordem de leitura. Ângulos horários em relação aos arquivos fornecidos.
export const missions: readonly {
  readonly name: string;
  readonly tiles: readonly string[];
  readonly angles: readonly number[];
  readonly cols?: number;
  readonly manualPage?: number;
}[] = [
  { name: "Dança Macabra", tiles: ["9R", "4V"], angles: [0, 0], cols: 2, manualPage: 39 },
  {
    name: "A Grande Caçada",
    tiles: ["2R", "8V", "9V", "1V"],
    angles: [270, 0, 0, 90],
    cols: 2,
    manualPage: 40,
  },
  {
    name: "O Livro Negro",
    tiles: ["8R", "5R", "4V", "7V"],
    angles: [0, 90, 0, 0],
    cols: 2,
    manualPage: 41,
  },
  {
    name: "Os Pastores",
    tiles: ["3V", "1R", "4V", "2R", "5R", "9V"],
    angles: [0, 270, 0, 270, 270, 0],
    cols: 2,
    manualPage: 42,
  },
  {
    name: "Fome",
    tiles: ["8R", "3R", "6R", "2R", "5R", "1R"],
    angles: [0, 0, 0, 0, 180, 0],
    cols: 2,
    manualPage: 43,
  },
  {
    name: "A Comendadoria",
    tiles: ["7R", "4R", "8R", "6R", "9R", "5R"],
    angles: [0, 0, 0, 180, 270, 90],
    cols: 2,
    manualPage: 44,
  },
  {
    name: "Oculto nas Trevas",
    tiles: ["9V", "2R", "6R", "3R", "8R", "5R"],
    angles: [180, 0, 0, 0, 0, 0],
    cols: 2,
    manualPage: 45,
  },
  {
    name: "Trilha dos Mortos",
    tiles: ["3V", "5V", "6V", "1R", "4R", "2R"],
    angles: [0, 0, 0, 0, 0, 0],
    cols: 2,
    manualPage: 46,
  },
  {
    name: "O Templo Maligno",
    tiles: ["8R", "9V", "1V", "5R", "4R", "2R"],
    angles: [0, 270, 0, 0, 0, 0],
    cols: 3,
    manualPage: 47,
  },
  {
    name: "O Abismo",
    tiles: ["7R", "9R", "8V", "2R", "1V", "6V"],
    angles: [0, 90, 0, 180, 0, 0],
    cols: 3,
    manualPage: 48,
  },
  {
    name: "Prova de Fogo",
    tiles: ["8V", "3R", "4V", "7R", "6R", "5R", "2R", "1V", "9V"],
    angles: [180, 0, 0, 0, 270, 0, 90, 0, 0],
    cols: 3,
    manualPage: 50,
  },
];
const original: Record<string, string> = { ...DEFAULT_REFERENCE_TEXTURES };
const size = 1200;

export default function Mission({
  index,
  extras,
  add,
}: {
  index: number;
  extras: Record<string, string>;
  add: (files: Record<string, string>) => void;
}) {
  const sources = useMemo(() => ({ ...original, ...extras }), [extras]);
  const status = (id: string) => (!sources[id] ? "ausente" : "completa");
  const credit = (id: string) =>
    extras[id] ? "Imagem importada nesta aba" : "Arte oficial de Black Plague (500×500)";
  const mission = missions[index] ?? missions[0];
  const { tiles, angles, name } = mission;
  const cols = mission.cols ?? 2;
  const manualPage = mission.manualPage ?? 39 + index;
  const ref = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [focus, setFocus] = useState(0);
  const [detail, setDetail] = useState(true);
  const renderKey = `${index}:${detail ? "1" : "0"}:${tiles.map((t) => sources[t] ?? "").join("|")}`;
  const [renderState, setRenderState] = useState<{
    readonly key: string;
    readonly ready: boolean;
    readonly error: boolean;
  }>({ key: "", ready: false, error: false });
  const ready = renderState.key === renderKey && renderState.ready;
  const error = renderState.key === renderKey && renderState.error;
  const rows = Math.ceil(tiles.length / cols);
  const [notice, note] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function attach(files: File[]) {
    const decoded = await Promise.all(
      files.map(async (file) => {
        const id = file.name.split(".")[0].toUpperCase();
        if (!/^[1-9][RV]$/.test(id) || !/^image\/(jpeg|webp|png)$/.test(file.type)) {
          return null;
        }
        const img = new Image();
        const src = URL.createObjectURL(file);
        img.src = src;
        try {
          await img.decode();
          if (img.naturalWidth === img.naturalHeight) {
            return { id, src };
          }
        } catch {
          /* Mostrar a contagem após validar o conjunto. */
        }
        URL.revokeObjectURL(src);
        return null;
      }),
    );
    const updates: Record<string, string> = {};
    for (const entry of decoded) {
      if (!entry) continue;
      if (!updates[entry.id]) {
        updates[entry.id] = entry.src;
      } else {
        URL.revokeObjectURL(entry.src);
      }
    }
    const count = Object.keys(updates).length;
    note(
      `${count} face(s) carregada(s) nesta aba. ${files.length - count} ignorada(s). Use imagens quadradas como 8R.png.`,
    );
    if (count) add(updates);
  }

  useEffect(() => {
    let cancelled = false;
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    async function drawTiles() {
      try {
        const images = await Promise.all(
          tiles.map(async (id) => {
            if (!sources[id]) return null;
            const img = new Image();
            img.src = sources[id];
            await img.decode();
            return img;
          }),
        );
        if (cancelled) return;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        images.forEach((img, i) => {
          if (!img) return;
          ctx.save();
          ctx.translate(((i % cols) + 0.5) * size, (Math.floor(i / cols) + 0.5) * size);
          ctx.rotate((angles[i] * Math.PI) / 180);
          ctx.beginPath();
          ctx.rect(-size / 2, -size / 2, size, size);
          ctx.clip();
          if (detail) ctx.filter = "url(#detail)";
          ctx.drawImage(img, -size / 2, -size / 2, size, (size * img.height) / img.width);
          ctx.restore();
        });
        setRenderState({ key: renderKey, ready: true, error: false });
      } catch {
        if (!cancelled) {
          setRenderState({ key: renderKey, ready: false, error: true });
        }
      }
    }

    void drawTiles();
    return () => {
      cancelled = true;
    };
  }, [tiles, angles, cols, detail, sources, renderKey]);

  function download() {
    ref.current!.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `missao-${index}.png`;
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
      }, 30000);
    });
  }
  const id = tiles[focus] ?? tiles[0];
  return (
    <div className="mission">
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="detail" colorInterpolationFilters="sRGB">
          <feConvolveMatrix
            order="3"
            kernelMatrix="0 -1 0 -1 12 -1 0 -1 0"
            divisor="8"
            preserveAlpha="true"
          />
        </filter>
      </svg>
      <small>
        Manual · pág. {manualPage} · {tiles.filter((t) => sources[t]).length}/{tiles.length} faces
        disponíveis
      </small>
      <div className="surface">
        <div
          className="layout"
          style={{
            aspectRatio: `${cols}/${rows}`,
            gridTemplateColumns: `repeat(${cols}, 1fr)`,
            width: `min(100%, ${(100 * cols) / rows}cqh)`,
          }}
        >
          <canvas
            ref={ref}
            width={size * cols}
            height={size * rows}
            data-ready={ready ? index : undefined}
            aria-label={name}
          />
          {tiles.map((tile, i) => {
            const label = `${tile} · ${status(tile)}`;
            return (
              <button
                key={tile}
                title={label}
                className={sources[tile] ? "piece" : "piece missing"}
                onClick={() => {
                  setFocus(i);
                  dialog.current?.showModal();
                }}
              >
                <span>{status(tile) === "completa" ? tile : label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="tools">
        <input
          type="file"
          multiple
          hidden
          ref={input}
          id="faces"
          accept="image/jpeg,image/webp,image/png"
          onChange={(e) => {
            void attach(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <button title="Arquivos quadrados como 8R.png" onClick={() => input.current?.click()}>
          Importar faces
        </button>
        <button
          aria-pressed={detail}
          onClick={() => {
            setDetail(!detail);
          }}
        >
          Nitidez {detail ? "ativa" : "desligada"}
        </button>
        <button disabled={!ready || !tiles.some((t) => sources[t])} onClick={download}>
          Baixar PNG
        </button>
      </div>
      <div>
        {error
          ? "Falha ao carregar as peças."
          : notice || "As faixas indicam áreas sem imagem. Clique para inspecionar."}
      </div>
      <dialog className="inspect" ref={dialog}>
        <button onClick={() => dialog.current?.close()}>Fechar</button>
        <h2>
          {id} · {status(id)}
        </h2>
        {sources[id] ? (
          <>
            <p>
              {credit(id)} · giro na mesa de {angles[focus]}°
            </p>
            <img alt={id} src={sources[id]} />
          </>
        ) : (
          <p>Falta a imagem desta face.</p>
        )}
      </dialog>
    </div>
  );
}
