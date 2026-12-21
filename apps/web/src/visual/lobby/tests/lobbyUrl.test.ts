import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectInitialRoomCode, resolveDefaultShareBaseUrl } from "../helpers/lobbyUrl.ts";

describe("lobbyUrl — detecção de código inicial e resolução de URL base", () => {
  it("detectInitialRoomCode prioriza código explícito válido normalizado", () => {
    assert.equal(detectInitialRoomCode("  cinzas01 ", "?sala=OUTRA"), "CINZAS01");
    assert.equal(detectInitialRoomCode("torre9"), "TORRE9");
  });

  it("detectInitialRoomCode faz fallback para search quando código explícito é ausente ou inválido", () => {
    assert.equal(detectInitialRoomCode(null, "?sala=fortaleza"), "FORTALEZA");
    assert.equal(detectInitialRoomCode(undefined, "?modo=coop&sala=ab12"), "AB12");
    assert.equal(detectInitialRoomCode("!", "?sala=valido1"), "VALIDO1");
    assert.equal(detectInitialRoomCode("ab", "?outro=1"), null);
    assert.equal(detectInitialRoomCode("", ""), null);
    assert.equal(detectInitialRoomCode(null), null);
  });

  it("detectInitialRoomCode lê window.location.search quando disponível", () => {
    const originalWindow = globalThis.window;
    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        writable: true,
        value: {
          location: {
            search: "?sala=vigilia7",
            href: "https://vigilia.example/mesa?sala=vigilia7",
          },
        },
      });

      assert.equal(detectInitialRoomCode(), "VIGILIA7");
      assert.equal(detectInitialRoomCode("ab"), "VIGILIA7");
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });

  it("resolveDefaultShareBaseUrl prioriza explicitBaseUrl, depois hrefOverride, window.location.href e fallback local", () => {
    assert.equal(
      resolveDefaultShareBaseUrl("https://custom.example/lobby", "https://other.example/"),
      "https://custom.example/lobby",
    );
    assert.equal(
      resolveDefaultShareBaseUrl("", "https://override.example/mesa"),
      "https://override.example/mesa",
    );
    assert.equal(resolveDefaultShareBaseUrl(), "http://localhost:5173/");

    const originalWindow = globalThis.window;
    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        writable: true,
        value: {
          location: {
            search: "",
            href: "https://vigilia.example/sala",
          },
        },
      });

      assert.equal(resolveDefaultShareBaseUrl(), "https://vigilia.example/sala");
      assert.equal(
        resolveDefaultShareBaseUrl("https://override.example/"),
        "https://override.example/",
      );
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });
});
