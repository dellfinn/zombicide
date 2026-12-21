// Prévia local por padrão. Publicação explícita e repetível pelo identificador.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const repo = "dellfinn/zombicide";
const publish = process.argv.includes("--publicar");
const gh = (...args) =>
  execFileSync("gh", ["issue", ...args, "--repo", repo], { encoding: "utf8" });
const existing = publish
  ? JSON.parse(gh("list", "--state", "all", "--limit", "1000", "--json", "title"))
  : [];
const plan = readFileSync(new URL("../docs/casos.md", import.meta.url), "utf8");
for (const line of plan.split("\n")) {
  if (!/^\| C\d\d /.test(line)) continue;
  const [, id, task, check] = line.split("|").map((s) => s.trim());
  const title = "[" + id + "] " + task;
  if (existing.some((issue) => issue.title.startsWith("[" + id + "]"))) continue;
  console.log(title);
  if (publish)
    console.log(
      gh(
        "create",
        "--title",
        title,
        "--body",
        "## Aceite\n" + check + "\n\nVer docs/casos.md e CONTRIBUTING.md.",
      ),
    );
}
