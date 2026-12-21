import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const THIS_DIR = fileURLToPath(new URL(".", import.meta.url));
const UI_DIR = path.resolve(THIS_DIR, "..");
const WEB_SRC_DIR = path.resolve(UI_DIR, "..", "..");

function resolveCssWithImports(entryPath: string): {
  readonly combinedCss: string;
  readonly importedFiles: readonly string[];
} {
  const dir = path.dirname(entryPath);
  const content = fs.readFileSync(entryPath, "utf8");
  const importedFiles: string[] = [];
  const combinedCss = content.replaceAll(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, rel: string) => {
    const resolved = path.resolve(dir, rel);
    assert.ok(fs.existsSync(resolved), `Parcial CSS importado não existe: ${resolved}`);
    importedFiles.push(resolved);
    return fs.readFileSync(resolved, "utf8");
  });
  return { combinedCss, importedFiles };
}

function extractCssClasses(css: string): Set<string> {
  const noComments = css.replaceAll(/\/\*[\s\S]*?\*\//g, "");
  const cleaned = noComments
    .replaceAll(/url\([^)]*\)/g, "url()")
    .replaceAll(/"[^"]*"|'[^']*'/g, '""');
  const classes = new Set<string>();
  const re = /(?:^|[{};])\s*([^{};@]+?)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const sel = m[1];
    for (const c of sel.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)) {
      classes.add(c[1]);
    }
  }
  return classes;
}

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const raw of fs.readdirSync(dir)) {
    const name = typeof raw === "string" ? raw : raw.name;
    if (name === "node_modules" || name === "dist") continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (name.endsWith(".ts") || name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

function extractReferencedClasses(filePath: string, identifier: string): Set<string> {
  const src = fs.readFileSync(filePath, "utf8");
  const referenced = new Set<string>();
  const dotRe = new RegExp(`\\b${identifier}\\.([a-zA-Z_][a-zA-Z0-9_]*)`, "g");
  let m: RegExpExecArray | null;
  while ((m = dotRe.exec(src)) !== null) {
    referenced.add(m[1]);
  }
  const bracketRe = new RegExp(`\\b${identifier}\\[['"]([a-zA-Z_-][a-zA-Z0-9_-]*)['"]\\]`, "g");
  while ((m = bracketRe.exec(src)) !== null) {
    referenced.add(m[1]);
  }
  return referenced;
}

function verifyRelativeUrls(cssFiles: readonly string[]): void {
  for (const file of cssFiles) {
    const dir = path.dirname(file);
    const content = fs.readFileSync(file, "utf8");
    for (const match of content.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
      const rawUrl = match[1].trim();
      if (
        rawUrl.startsWith("data:") ||
        rawUrl.startsWith("http://") ||
        rawUrl.startsWith("https://") ||
        rawUrl.startsWith("/")
      ) {
        continue;
      }
      const resolved = path.resolve(dir, rawUrl);
      assert.ok(
        fs.existsSync(resolved),
        `URL relativa quebrada em ${path.relative(WEB_SRC_DIR, file)}: ${rawUrl} -> ${resolved}`,
      );
    }
  }
}

describe("CSS Modules contract — uiKit.module.css & screenKit.module.css", () => {
  it("uiKit.module.css modularizado preserva todos os 206 seletores e todas as referências dos consumidores", () => {
    const entry = path.join(UI_DIR, "uiKit.module.css");
    const { combinedCss, importedFiles } = resolveCssWithImports(entry);
    assert.ok(
      importedFiles.length >= 6,
      "uiKit.module.css deve importar parciais modulares em ./styles/",
    );

    verifyRelativeUrls([entry, ...importedFiles]);

    const definedClasses = extractCssClasses(combinedCss);
    assert.equal(
      definedClasses.size,
      206,
      `Esperadas 206 classes únicas em uiKit.module.css + parciais, encontradas ${definedClasses.size}`,
    );

    const allFiles = collectTsFiles(WEB_SRC_DIR);
    let consumerCount = 0;
    for (const file of allFiles) {
      const content = fs.readFileSync(file, "utf8");
      const importMatch = content.match(/import\s+(\w+)\s+from\s+['"][^'"]*uiKit\.module\.css['"]/);
      if (!importMatch) continue;
      consumerCount++;
      const ident = importMatch[1];
      const refs = extractReferencedClasses(file, ident);
      for (const cls of refs) {
        assert.ok(
          definedClasses.has(cls),
          `Classe '${cls}' usada em ${path.relative(WEB_SRC_DIR, file)} não encontrada em uiKit.module.css`,
        );
      }
    }
    assert.ok(
      consumerCount >= 6,
      `Esperados >= 6 consumidores de uiKit.module.css, encontrados ${consumerCount}`,
    );
  });

  it("screenKit.module.css modularizado preserva todos os 88 seletores e todas as referências dos consumidores", () => {
    const entry = path.join(UI_DIR, "screenKit", "screenKit.module.css");
    const { combinedCss, importedFiles } = resolveCssWithImports(entry);
    assert.ok(
      importedFiles.length >= 4,
      "screenKit.module.css deve importar parciais modulares em ./styles/",
    );

    verifyRelativeUrls([entry, ...importedFiles]);

    const definedClasses = extractCssClasses(combinedCss);
    assert.equal(
      definedClasses.size,
      88,
      `Esperadas 88 classes únicas em screenKit.module.css + parciais, encontradas ${definedClasses.size}`,
    );

    const allFiles = collectTsFiles(WEB_SRC_DIR);
    let consumerCount = 0;
    for (const file of allFiles) {
      const content = fs.readFileSync(file, "utf8");
      const directMatch = content.match(
        /import\s+(\w+)\s+from\s+['"][^'"]*screenKit\.module\.css['"]/,
      );
      if (directMatch) {
        consumerCount++;
        const ident = directMatch[1];
        for (const cls of extractReferencedClasses(file, ident)) {
          assert.ok(
            definedClasses.has(cls),
            `Classe '${cls}' usada em ${path.relative(WEB_SRC_DIR, file)} não encontrada em screenKit.module.css`,
          );
        }
      }
      if (/\bscreenKitStyles\b/.test(content)) {
        for (const cls of extractReferencedClasses(file, "screenKitStyles")) {
          assert.ok(
            definedClasses.has(cls),
            `Classe '${cls}' usada via screenKitStyles em ${path.relative(WEB_SRC_DIR, file)} não encontrada em screenKit.module.css`,
          );
        }
      }
    }
    assert.ok(
      consumerCount >= 6,
      `Esperados >= 6 consumidores diretos de screenKit.module.css, encontrados ${consumerCount}`,
    );
  });
});
