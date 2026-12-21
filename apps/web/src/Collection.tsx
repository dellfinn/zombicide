import cardNames from "./cardNames.json";
import { useEffect, useMemo, useRef, useState } from "react";

const portraits = import.meta.glob<string>("../../../references/characters/*.{jpg,png}", {
  eager: true,
  import: "default",
});
const labels: Record<string, string> = {
  "8c2cfc15023f277671d5a226697a3263.jpg": "Baldric",
  "ann.jpg": "Ann · evento",
  "ec096ad5f7ca9d74fa8d8af52e624879.jpg": "Clovis",
  "images.jpg": "Samson",
  "pic2545454.png": "Nelly",
};
function Portraits() {
  return (
    <details>
      <summary>Personagens · {Object.keys(portraits).length} referências</summary>
      <div className="portraits">
        {Object.entries(portraits).map(([path, url]) => {
          const file = path.split("/").pop()!;
          return (
            <a href={url} key={path} target="_blank" rel="noreferrer">
              <img alt={labels[file] ?? file} src={url} />
              {labels[file] ?? file}
            </a>
          );
        })}
      </div>
    </details>
  );
}

const cards = Object.entries(cardNames).map(([id, [name, en]]) => ({ id, name, en }));
const normalize = (value: string) => value.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();
const pips = ["", "4", "08", "048", "0268", "02468", "023568"];

function Scan({ file, id }: { file: File; id: string }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(
    () => () => {
      URL.revokeObjectURL(url);
    },
    [url],
  );
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt={id} />
    </a>
  ) : null;
}

interface RolledDie {
  readonly id: string;
  readonly value: number;
}

export default function Collection() {
  const [query, setQuery] = useState("");
  const [dice, roll] = useState<RolledDie[]>([]);
  const [files, setFiles] = useState<Record<string, File>>({});
  const [message, report] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  async function load(list: FileList | null) {
    const input = Array.from(list ?? []);
    const validated = await Promise.all(
      input.map(async (file) => {
        const id = file.name.split(".")[0].toUpperCase();
        if (!cards.some((c) => c.id === id) || !/^image\/(jpeg|png|webp)$/.test(file.type)) {
          return null;
        }
        try {
          const bitmap = await createImageBitmap(file);
          bitmap.close();
          return { id, file };
        } catch {
          return null;
        }
      }),
    );
    const accepted: Record<string, File> = {};
    for (const entry of validated) {
      if (entry) {
        accepted[entry.id] = entry.file;
      }
    }
    setFiles((prev) => ({ ...prev, ...accepted }));
    report(`${input.length - Object.keys(accepted).length} arquivo(s) ignorado(s) ou repetido(s).`);
  }
  return (
    <div className="kit">
      <div className="actions">
        <button
          onClick={() => {
            const stamp = Date.now();
            roll(
              Array.from({ length: 6 }, (_, idx) => ({
                id: `die-${stamp}-${idx}`,
                value: 1 + Math.floor(Math.random() * 6),
              })),
            );
          }}
        >
          Rolar 6 dados
        </button>
        <button onClick={() => dialog.current?.showModal()}>Acervo</button>
      </div>
      <div className="dice" aria-live="polite">
        {dice.length > 0 && <small>Rolagem local</small>}
        {dice.map(({ id, value }) => (
          <svg key={id} viewBox="0 0 32 32" role="img" aria-label={String(value)}>
            <rect width="32" height="32" rx="6" fill="#dfc692" />
            <rect width="32" height="29" rx="6" fill="#fff1d4" />
            {pips[value].split("").map((p) => (
              <circle
                key={p}
                cx={8 + (Number(p) % 3) * 8}
                cy={7 + Math.floor(Number(p) / 3) * 7.5}
                r="2.6"
                fill="#44251b"
              />
            ))}
          </svg>
        ))}
      </div>
      <dialog ref={dialog} className="inventory">
        <button onClick={() => dialog.current?.close()}>Fechar</button>
        <Portraits />
        <small>Inventário físico · manual p. 4</small>
        <h2>
          {Object.keys(files).length} de {cards.length} imagens
        </h2>
        <p>
          71 equipamentos e 54 cartas de zumbis. Selecione arquivos JPG, PNG ou WebP com os códigos
          abaixo, como E01.jpg ou Z01.png. As imagens ficam só nesta aba até recarregar. Clique na
          miniatura para ampliar.
        </p>
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            void load(e.target.files);
          }}
        />
        <output style={{ display: "block" }}>{message}</output>
        <input
          type="search"
          style={{ width: "100%", padding: 10 }}
          placeholder="Buscar por ID, nome em português ou inglês"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
        <ul>
          {cards
            .filter((c) =>
              normalize([c.id, c.name, c.en].join(" ")).includes(normalize(query.trim())),
            )
            .map(({ id, name, en }) => (
              <li key={id}>
                <strong>{id}</strong> {name} <div lang="en">{en}</div>{" "}
                {Object.hasOwn(files, id) && <Scan file={files[id]} id={id} />}
              </li>
            ))}
        </ul>
      </dialog>
    </div>
  );
}
