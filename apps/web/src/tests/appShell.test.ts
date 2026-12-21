import assert from "node:assert/strict";
import test from "node:test";

import {
  detectInitialMode,
  pushDebugStudioUrl,
  resolvePopStateMode,
  restoreRootUrlFromDebugStudio,
} from "../app/viewMode.ts";

test("detectInitialMode resolve debug_studio, lobby via query sala e fallback home", () => {
  assert.equal(detectInitialMode(null), "home");
  assert.equal(detectInitialMode({ pathname: "/", search: "" }), "home");
  assert.equal(detectInitialMode({ pathname: "/debug/studio", search: "" }), "debug_studio");
  assert.equal(detectInitialMode({ pathname: "/studio", search: "" }), "debug_studio");
  assert.equal(detectInitialMode({ pathname: "/", search: "?studio=1" }), "debug_studio");
  assert.equal(detectInitialMode({ pathname: "/", search: "?sala=ABC123" }), "lobby");
  assert.equal(detectInitialMode({ pathname: "/", search: "?sala=!" }), "home");
});

test("resolvePopStateMode sincroniza entrada e saída do Debug Studio preservando modo de retorno", () => {
  assert.equal(resolvePopStateMode("home", "home", null), null);
  assert.equal(
    resolvePopStateMode("home", "home", { pathname: "/debug/studio", search: "" }),
    "debug_studio",
  );
  assert.equal(
    resolvePopStateMode("debug_studio", "table3d", { pathname: "/", search: "" }),
    "table3d",
  );
  assert.equal(resolvePopStateMode("table3d", "home", { pathname: "/", search: "" }), null);
});

test("pushDebugStudioUrl e restoreRootUrlFromDebugStudio atualizam history e título apenas quando necessário", () => {
  const pushed: Array<{ data: unknown; url: string | URL | null | undefined }> = [];
  const fakeHistory = {
    pushState(data: unknown, _unused: string, url?: string | URL | null) {
      pushed.push({ data, url });
    },
  };

  assert.equal(pushDebugStudioUrl({ pathname: "/", search: "" }, fakeHistory), true);
  assert.equal(pushed.length, 1);
  assert.equal(pushed[0]?.url, "/debug/studio");

  // Já no studio: não duplica entrada no histórico
  assert.equal(pushDebugStudioUrl({ pathname: "/debug/studio", search: "" }, fakeHistory), false);
  assert.equal(pushed.length, 1);

  const fakeDoc = { title: "Debug Studio 3D" };
  assert.equal(
    restoreRootUrlFromDebugStudio({ pathname: "/debug/studio", search: "" }, fakeHistory, fakeDoc),
    true,
  );
  assert.equal(pushed.length, 2);
  assert.equal(pushed[1]?.url, "/");
  assert.equal(fakeDoc.title, "Vigília de Cinzas");

  // Fora do studio: no-op
  assert.equal(
    restoreRootUrlFromDebugStudio({ pathname: "/", search: "" }, fakeHistory, fakeDoc),
    false,
  );
  assert.equal(pushed.length, 2);
});
