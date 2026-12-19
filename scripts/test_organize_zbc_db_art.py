"""Regression tests for scripts/organize-zbc-db-art.py and references/cards/clean/."""

from __future__ import annotations

import importlib.util
import json
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPT_PATH = REPO_ROOT / "scripts" / "organize-zbc-db-art.py"
CLEAN_DIR = REPO_ROOT / "references" / "cards" / "clean"


def load_module():
    spec = importlib.util.spec_from_file_location("organize_zbc_db_art", SCRIPT_PATH)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


MOD = load_module()


class OrganizeZbcDbHelpersTest(unittest.TestCase):
    def test_slugify(self) -> None:
        self.assertEqual(MOD.slugify("Black Plague Ultimate Survivors"), "black-plague-ultimate-survivors")
        self.assertEqual(MOD.slugify("fury_of_aykay_the_47th"), "fury-of-aykay-the-47th")
        self.assertEqual(MOD.slugify("La Compagnia Della Forca"), "la-compagnia-della-forca")

    def test_normalize_image_url(self) -> None:
        self.assertEqual(
            MOD.normalize_image_url("/zombicid/images/a/ab/DervishBlade_WD.png/revision/latest?cb=123"),
            "/zombicide/images/a/ab/dervishblade_wd.png",
        )
        self.assertEqual(
            MOD.normalize_image_url("/zombicide/images/7/70/GrandVizier.png/"),
            "/zombicide/images/7/70/grandvizier.png",
        )

    def test_detect_image_format(self) -> None:
        self.assertEqual(MOD.detect_image_format(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16), "png")
        self.assertEqual(MOD.detect_image_format(b"\xff\xd8\xff\xe0" + b"\x00" * 16), "jpg")
        self.assertEqual(MOD.detect_image_format(b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 8), "webp")
        self.assertIsNone(MOD.detect_image_format(b"<html>not an image</html>"))

    def test_category_routing(self) -> None:
        self.assertEqual(MOD.equipment_category_dir({"class": "weapon", "type": "melee_weapon"}), "melee")
        self.assertEqual(MOD.equipment_category_dir({"class": "weapon", "type": "combat_spell"}), "spells")
        self.assertEqual(MOD.equipment_category_dir({"class": "armor", "type": ""}), "armor")
        self.assertEqual(MOD.enemy_category_dir({"class": "wolfz"}), "swarms")
        self.assertEqual(MOD.enemy_category_dir({"class": "necromancer"}), "necromancers")
        self.assertEqual(MOD.survivor_category_dir({"set": "Black Plague"}), ("black-plague", "black-plague"))
        self.assertEqual(
            MOD.survivor_category_dir({"set": "Black Plague Ultimate Survivors"}),
            ("black-plague-ultimate", "black-plague-ultimate"),
        )
        self.assertEqual(
            MOD.survivor_category_dir({"set": "Wulfsburg"}),
            ("expansions/wulfsburg", "wulfsburg"),
        )


class OrganizedCleanAssetsIntegrityTest(unittest.TestCase):
    def test_index_and_black_plague_coverage(self) -> None:
        index_path = CLEAN_DIR / "index.json"
        readme_path = CLEAN_DIR / "README.md"
        self.assertTrue(index_path.exists(), "Missing references/cards/clean/index.json")
        self.assertTrue(readme_path.exists(), "Missing references/cards/clean/README.md")

        index = json.loads(index_path.read_text(encoding="utf-8"))
        self.assertEqual(index["totals"]["with_image"], 544)
        self.assertEqual(index["totals"]["unused_source_files"], [])

        for category in ("equipment", "enemies", "survivors"):
            self.assertEqual(index["categories"][category]["unresolved_with_url"], [])

        bp = index["black_plague"]
        self.assertEqual(bp["equipment_with_image"], 32)
        self.assertEqual(bp["equipment_total"], 32)
        self.assertEqual(bp["enemies_with_image"], 5)
        self.assertEqual(bp["enemies_total"], 5)
        self.assertEqual(bp["survivors_core_with_image"], 6)
        self.assertEqual(bp["survivors_ultimate_with_image"], 6)

        expected_base_ids = {f"E{i:02d}" for i in range(5, 72)}
        self.assertEqual(set(bp["base_card_ids"].keys()), expected_base_ids)
        for card_id, rel_img in bp["base_card_ids"].items():
            self.assertTrue((CLEAN_DIR / rel_img).exists(), f"Missing image for {card_id}: {rel_img}")

    def test_every_indexed_image_exists_and_has_valid_magic_bytes(self) -> None:
        checked = 0
        for json_name in ("equipment.json", "enemies.json", "survivors.json"):
            records = json.loads((CLEAN_DIR / json_name).read_text(encoding="utf-8"))
            self.assertGreater(len(records), 0)
            for rec in records:
                rel_img = rec.get("image")
                if not rel_img:
                    continue
                img_path = CLEAN_DIR / rel_img
                self.assertTrue(img_path.exists(), f"Missing file: {rel_img}")
                data = img_path.read_bytes()
                self.assertGreater(len(data), 0, f"Empty file: {rel_img}")
                detected = MOD.detect_image_format(data)
                self.assertIsNotNone(detected, f"Invalid image magic bytes: {rel_img}")
                self.assertEqual(img_path.suffix.lstrip(".").lower(), detected, f"Extension mismatch: {rel_img}")
                checked += 1
        self.assertEqual(checked, 544)


if __name__ == "__main__":
    unittest.main()
