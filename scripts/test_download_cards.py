import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT_PATH = ROOT / "scripts" / "download-cards.py"

spec = importlib.util.spec_from_file_location("download_cards", SCRIPT_PATH)
assert spec and spec.loader
download_cards = importlib.util.module_from_spec(spec)
spec.loader.exec_module(download_cards)


class DownloadCardsRegressionTest(unittest.TestCase):
    def test_to_raw_github_url_converts_blob_links(self) -> None:
        tasks = download_cards.collect_equipment_tasks(include_expansions=False)
        self.assertGreater(len(tasks), 0)
        sample = tasks[0]
        self.assertIn("/blob/", sample.source_url)
        self.assertNotIn("/blob/", sample.download_url)
        self.assertTrue(sample.download_url.endswith(".jpg"))

    def test_is_valid_image_bytes_accepts_known_formats_and_rejects_html(self) -> None:
        self.assertTrue(download_cards.is_valid_image_bytes(b"\xff\xd8\xff\xe0" + b"\x00" * 16))
        self.assertTrue(download_cards.is_valid_image_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16))
        self.assertTrue(download_cards.is_valid_image_bytes(b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 8))
        self.assertFalse(download_cards.is_valid_image_bytes(b"<!DOCTYPE html><html></html>"))
        self.assertFalse(download_cards.is_valid_image_bytes(b"short"))

    def test_collect_tasks_counts_match_docs(self) -> None:
        all_eq = download_cards.collect_equipment_tasks(include_expansions=True)
        base_eq = download_cards.collect_equipment_tasks(include_expansions=False)
        fontes = download_cards.collect_fontes_tasks()

        self.assertEqual(len(all_eq), 56)
        self.assertEqual(len(base_eq), 32)
        self.assertEqual(len(fontes), 20)

    def test_manifest_and_downloaded_files_are_valid_images(self) -> None:
        manifest_path = ROOT / "references" / "cards" / "manifest.json"
        self.assertTrue(manifest_path.exists(), "references/cards/manifest.json deve existir")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

        self.assertEqual(manifest["totals"]["tasks"], 76)
        self.assertEqual(manifest["totals"]["failed"], 0)
        self.assertEqual(manifest["base_deck_coverage"]["equipment_base_cards_total"], 71)
        self.assertEqual(manifest["base_deck_coverage"]["spawn_cards_total"], 54)

        for entry in manifest["files"]:
            file_path = ROOT / entry["path"]
            self.assertTrue(file_path.exists(), f"Arquivo ausente: {entry['path']}")
            self.assertTrue(
                download_cards.is_valid_image_bytes(file_path.read_bytes()),
                f"Arquivo corrompido ou não é imagem válida: {entry['path']}",
            )


if __name__ == "__main__":
    unittest.main()
