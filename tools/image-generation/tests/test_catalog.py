from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = SCRIPT_DIR.parent.parent
VALIDATOR = SCRIPT_DIR / "validate_catalog.py"
sys.path.insert(0, str(SCRIPT_DIR))

import validate_catalog as vc  # noqa: E402


class TestImageGenerationCatalog(unittest.TestCase):
    def test_catalog_has_zero_errors_and_covers_all_49_assets(self) -> None:
        result = vc.validate_catalog(repo_root=REPO_ROOT, check_outputs=True)
        self.assertEqual(result["errors"], [], f"Erros no catálogo: {result['errors']}")
        self.assertEqual(result["total"], 49)
        self.assertEqual(result["by_category"]["herois"]["total"], 6)
        self.assertEqual(result["by_category"]["inimigos"]["total"], 6)
        self.assertEqual(result["by_category"]["variantes"]["total"], 6)
        self.assertEqual(result["by_category"]["equipamentos"]["total"], 31)

    def test_every_reference_and_target_glb_exists(self) -> None:
        result = vc.validate_catalog(repo_root=REPO_ROOT)
        for asset in result["assets"]:
            for ref in asset["reference_images"]:
                p = REPO_ROOT / ref
                self.assertTrue(p.is_file(), f"Referência ausente: {ref}")
                self.assertGreater(p.stat().st_size, 0, f"Referência vazia: {ref}")
            glb = REPO_ROOT / asset["target_glb"]
            self.assertTrue(glb.is_file(), f"GLB alvo ausente: {asset['target_glb']}")

    def test_detects_existing_10_generated_inputs_and_39_pending(self) -> None:
        result = vc.validate_catalog(repo_root=REPO_ROOT, check_outputs=True)
        self.assertEqual(result["generated"], 10)
        self.assertEqual(result["pending"], 39)
        self.assertEqual(result["by_category"]["herois"]["generated"], 6)
        self.assertEqual(result["by_category"]["inimigos"]["generated"], 4)
        self.assertEqual(result["by_category"]["variantes"]["generated"], 0)
        self.assertEqual(result["by_category"]["equipamentos"]["generated"], 0)

    def test_cli_pending_json_filters_correctly(self) -> None:
        proc = subprocess.run(
            [sys.executable, str(VALIDATOR), "--pending", "--category", "inimigos", "--json"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        payload = json.loads(proc.stdout)
        self.assertEqual(payload["errors"], [])
        ids = [item["id"] for item in payload["items"]]
        self.assertEqual(sorted(ids), ["aberracao", "corredor"])


if __name__ == "__main__":
    unittest.main()
