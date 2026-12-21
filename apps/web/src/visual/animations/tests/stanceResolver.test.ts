import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EQUIPMENT_STANCES,
  resolveClipNameForStance,
  resolveEquipmentStance,
  resolveWeaponClipName,
} from "../stanceResolver.ts";

const REQUIRED_BASE_CLIPS = [
  "repouso",
  "andar",
  "correr",
  "atacar",
  "dano",
  "morrer",
  "abrir",
  "magia",
  "beber_pocao",
  "comer",
  "buscar",
] as const;

const REQUIRED_WEAPON_CLIPS = [
  "atacar_dagger",
  "atacar_dual_dagger",
  "atacar_great_sword",
  "atacar_axe",
  "atacar_hammer",
  "atacar_bow",
  "atacar_crossbow",
  "atacar_hand_crossbow",
  "atacar_torch",
  "magia_magic",
  "magia_scroll",
] as const;

describe("stanceResolver", () => {
  it("mapeia todos os 31 EquipmentAssetId (incluindo espada-longa, pergaminho-feitico e pergaminho-encantamento) para a postura correta", () => {
    const expected: ReadonlyArray<readonly [string, string]> = [
      ["espada", "sword_1h"],
      ["espada-curta", "sword_1h"],
      ["adaga", "sword_1h"],
      ["machado", "sword_1h"],
      ["machado-duplo", "heavy_2h"],
      ["martelo", "heavy_2h"],
      ["espada-longa", "heavy_2h"],
      ["arco-curto", "bow"],
      ["arco-longo", "bow"],
      ["besta", "crossbow"],
      ["besta-de-mao", "crossbow"],
      ["besta-de-repeticao", "crossbow"],
      ["besta-orc", "crossbow"],
      ["flecha", "unarmed"],
      ["virote", "unarmed"],
      ["escudo", "sword_shield"],
      ["armadura-de-couro", "unarmed"],
      ["armadura-de-placas", "unarmed"],
      ["cota-de-malha", "unarmed"],
      ["grimorio", "magic"],
      ["grimorio-azul", "magic"],
      ["pergaminho", "magic"],
      ["pergaminho-feitico", "magic"],
      ["pergaminho-encantamento", "magic"],
      ["tocha", "magic"],
      ["bilis-de-dragao", "magic"],
      ["agua", "unarmed"],
      ["macas", "unarmed"],
      ["carne-seca", "unarmed"],
      ["pao", "unarmed"],
      ["suprimentos", "unarmed"],
    ];

    assert.equal(expected.length, 31);
    for (const [assetId, expectedStance] of expected) {
      assert.equal(
        resolveEquipmentStance([assetId]),
        expectedStance,
        `EquipmentAssetId "${assetId}" deveria resolver para "${expectedStance}"`,
      );
    }
  });

  it("cobre todas as 32 cartas/IDs de equipamento do baralho base", () => {
    const all32Cards: ReadonlyArray<readonly [string, string]> = [
      ["dagger", "sword_1h"],
      ["water", "unarmed"],
      ["short_bow", "bow"],
      ["longbow", "bow"],
      ["leather_armor", "unarmed"],
      ["plate_armor", "unarmed"],
      ["crossbow", "crossbow"],
      ["hand_crossbow", "crossbow"],
      ["repeating_crossbow", "crossbow"],
      ["orcish_crossbow", "crossbow"],
      ["dragon_bile", "magic"],
      ["fireball", "magic"],
      ["salted_meat", "unarmed"],
      ["chainmail_armor", "unarmed"],
      ["healing", "magic"],
      ["shield", "sword_shield"],
      ["sword", "sword_1h"],
      ["short_sword", "sword_1h"],
      ["mana_blast", "magic"],
      ["great_sword", "heavy_2h"],
      ["inferno", "magic"],
      ["invisibility", "magic"],
      ["apples", "unarmed"],
      ["axe", "sword_1h"],
      ["hammer", "heavy_2h"],
      ["plenty_of_arrows", "unarmed"],
      ["plenty_of_bolts", "unarmed"],
      ["death_strike", "magic"],
      ["repulse", "magic"],
      ["lightning_bolt", "magic"],
      ["torch", "magic"],
      ["speed", "magic"],
    ];

    assert.equal(all32Cards.length, 32);
    for (const [cardId, expectedStance] of all32Cards) {
      assert.equal(
        resolveEquipmentStance([cardId]),
        expectedStance,
        `Carta "${cardId}" deveria resolver para "${expectedStance}"`,
      );
    }
  });

  it("respeita precedência em combinações de 2 mãos, entradas vazias, desconhecidas e case-insensitive", () => {
    assert.equal(resolveEquipmentStance(), "unarmed");
    assert.equal(resolveEquipmentStance(null), "unarmed");
    assert.equal(resolveEquipmentStance([]), "unarmed");
    assert.equal(resolveEquipmentStance(["item-desconhecido"]), "unarmed");
    assert.equal(resolveEquipmentStance(["armadura-de-placas"]), "unarmed");
    assert.equal(resolveEquipmentStance(["espada", "escudo"]), "sword_shield");
    assert.equal(resolveEquipmentStance(["adaga", "adaga"]), "sword_1h");
    assert.equal(resolveEquipmentStance(["espada-longa", "tocha"]), "heavy_2h");
    assert.equal(resolveEquipmentStance(["arco-curto", "flecha"]), "bow");
    assert.equal(resolveEquipmentStance(["ARCO-LONGO", "escudo"]), "bow");
    assert.equal(resolveEquipmentStance(["BESTA-ORC", "virote"]), "crossbow");
    assert.equal(resolveEquipmentStance(["martelo", "tocha"]), "heavy_2h");
    assert.equal(resolveEquipmentStance(["  Grimorio-Azul  "]), "magic");
    assert.equal(resolveEquipmentStance(["PERGAMINHO-FEITICO"]), "magic");
    assert.equal(resolveEquipmentStance(["pergaminho-encantamento"]), "magic");
    assert.equal(EQUIPMENT_STANCES.length, 7);
  });

  it("resolve clipes na ordem <base>_<stance> -> <base>_sword_1h -> <base> -> fallback", () => {
    const heroClips = [
      "repouso",
      "andar",
      "atacar",
      "repouso_bow",
      "atacar_bow",
      "repouso_sword_1h",
      "atacar_sword_1h",
    ];

    assert.equal(resolveClipNameForStance("IDLE", "bow", heroClips), "repouso_bow");
    assert.equal(resolveClipNameForStance("ATTACKING", "bow", heroClips), "atacar_bow");
    assert.equal(resolveClipNameForStance("IDLE", "sword_shield", heroClips), "repouso_sword_1h");
    assert.equal(
      resolveClipNameForStance("ATTACKING", "sword_shield", heroClips),
      "atacar_sword_1h",
    );
    assert.equal(
      resolveClipNameForStance("IDLE", "sword_shield", [...heroClips, "repouso_sword_shield"]),
      "repouso_sword_shield",
    );
    assert.equal(resolveClipNameForStance("IDLE", "crossbow", heroClips), "repouso");
    assert.equal(resolveClipNameForStance("RUNNING", "bow", heroClips), "andar");
    assert.equal(resolveClipNameForStance("CASTING", "magic", heroClips), "atacar");
    assert.equal(resolveClipNameForStance("OPENING", "unarmed", heroClips), "atacar");
    assert.equal(resolveClipNameForStance("IDLE", "unarmed", []), null);
    assert.equal(resolveClipNameForStance("IDLE", "bow", ["custom"]), "custom");
  });

  it("resolveWeaponClipName prioriza clipes específicos de sub-armamento antes de postura e preserva fallback para zumbis", () => {
    const fullHeroClips = [
      ...REQUIRED_BASE_CLIPS,
      ...EQUIPMENT_STANCES.flatMap((s) => [
        `repouso_${s}`,
        `andar_${s}`,
        `correr_${s}`,
        `atacar_${s}`,
      ]),
      ...REQUIRED_WEAPON_CLIPS,
    ];

    assert.equal(resolveWeaponClipName("ATTACKING", ["adaga"], fullHeroClips), "atacar_dagger");
    assert.equal(
      resolveWeaponClipName("ATTACKING", ["adaga", "adaga"], fullHeroClips),
      "atacar_dual_dagger",
    );
    assert.equal(
      resolveWeaponClipName("ATTACKING", ["espada-longa"], fullHeroClips),
      "atacar_great_sword",
    );
    assert.equal(resolveWeaponClipName("ATTACKING", ["machado"], fullHeroClips), "atacar_axe");
    assert.equal(resolveWeaponClipName("ATTACKING", ["martelo"], fullHeroClips), "atacar_hammer");
    assert.equal(resolveWeaponClipName("ATTACKING", ["arco-longo"], fullHeroClips), "atacar_bow");
    assert.equal(
      resolveWeaponClipName("ATTACKING", ["besta-de-mao"], fullHeroClips),
      "atacar_hand_crossbow",
    );
    assert.equal(
      resolveWeaponClipName("ATTACKING", ["besta-orc"], fullHeroClips),
      "atacar_crossbow",
    );
    assert.equal(resolveWeaponClipName("ATTACKING", ["tocha"], fullHeroClips), "atacar_torch");
    assert.equal(
      resolveWeaponClipName("ATTACKING", ["bilis-de-dragao"], fullHeroClips),
      "atacar_torch",
    );
    assert.equal(
      resolveWeaponClipName("CASTING", ["pergaminho-feitico"], fullHeroClips),
      "magia_scroll",
    );
    assert.equal(
      resolveWeaponClipName("CASTING", ["pergaminho-encantamento"], fullHeroClips),
      "magia_scroll",
    );
    assert.equal(resolveWeaponClipName("CASTING", ["grimorio"], fullHeroClips), "magia_magic");
    assert.equal(
      resolveWeaponClipName("WALKING", ["espada-longa"], fullHeroClips),
      "andar_heavy_2h",
    );
    assert.equal(resolveWeaponClipName("RUNNING", ["arco-curto"], fullHeroClips), "correr_bow");
    assert.equal(
      resolveWeaponClipName("IDLE", ["pergaminho-feitico"], fullHeroClips),
      "repouso_magic",
    );

    const stanceOnlyClips = [
      "repouso",
      "atacar",
      "atacar_sword_1h",
      "atacar_crossbow",
      "magia_magic",
    ];
    assert.equal(
      resolveWeaponClipName("ATTACKING", ["adaga", "adaga"], stanceOnlyClips),
      "atacar_sword_1h",
    );
    assert.equal(
      resolveWeaponClipName("ATTACKING", ["besta-de-mao"], stanceOnlyClips),
      "atacar_crossbow",
    );
    assert.equal(
      resolveWeaponClipName("CASTING", ["pergaminho-feitico"], stanceOnlyClips),
      "magia_magic",
    );

    const zombieClips = ["repouso", "andar", "atacar", "dano", "morrer"];
    assert.equal(resolveWeaponClipName("ATTACKING", ["adaga", "adaga"], zombieClips), "atacar");
    assert.equal(resolveWeaponClipName("ATTACKING", ["espada-longa"], zombieClips), "atacar");
    assert.equal(resolveWeaponClipName("CASTING", ["pergaminho-feitico"], zombieClips), "atacar");
    assert.equal(resolveWeaponClipName("IDLE", ["arco-longo"], zombieClips), "repouso");
    assert.equal(resolveWeaponClipName("IDLE", ["espada"], []), null);
  });
});
