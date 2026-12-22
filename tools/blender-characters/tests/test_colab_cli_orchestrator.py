from __future__ import annotations

import ast
import sys
import tempfile
import unittest
from pathlib import Path

COLAB_DIR = Path(__file__).resolve().parent.parent / "colab"
REPO_ROOT = COLAB_DIR.parent.parent.parent
sys.path.insert(0, str(COLAB_DIR))

import colab_cli_orchestrator as orch  # noqa: E402


class TestColabCliOrchestrator(unittest.TestCase):
    def test_scripts_parse_cleanly_without_ipython_magics(self) -> None:
        for name in ("colab_remote_setup.py", "colab_remote_batch.py", "colab_cli_orchestrator.py"):
            script = COLAB_DIR / name
            self.assertTrue(script.is_file(), f"Arquivo ausente: {script}")
            src = script.read_text(encoding="utf-8")
            ast.parse(src, filename=name)
            for line in src.splitlines():
                stripped = line.lstrip()
                self.assertFalse(
                    stripped.startswith("%cd ") or stripped.startswith("!pip "),
                    f"{name} contem magic IPython invalida: {line}",
                )

    def test_discovers_all_31_equipment_tiers_and_chunks(self) -> None:
        inputs_dir = REPO_ROOT / "previews" / "pipeline" / "generated" / "inputs" / "equipment"
        manifest = REPO_ROOT / "tools" / "image-generation" / "manifest.json"
        with tempfile.TemporaryDirectory() as tmp:
            pending, skipped = orch.discover_jobs(inputs_dir, Path(tmp), manifest)
            self.assertEqual(skipped, [])
            self.assertEqual(len(pending), 31)
            high = [j for j in pending if j["tier"] == "high"]
            balanced = [j for j in pending if j["tier"] == "balanced"]
            self.assertEqual(len(high), 17)
            self.assertEqual(len(balanced), 14)

            chunks = orch.split_chunks(pending, 11)
            self.assertEqual([len(c) for c in chunks], [11, 11, 9])

            canary_chunks = orch.split_chunks(pending, 6, canary_first=True)
            self.assertEqual([len(c) for c in canary_chunks], [1, 6, 6, 6, 6, 6])

    def test_remote_scripts_guard_custom_rasterizer_shadowing(self) -> None:
        for name in ("colab_remote_setup.py", "colab_remote_batch.py"):
            src = (COLAB_DIR / name).read_text(encoding="utf-8")
            self.assertIn("sys.path.append(", src)
            self.assertNotIn("sys.path.insert(0,", src)
            self.assertIn('getattr(', src)
            self.assertIn('"rasterize"', src)
            self.assertIn("custom_rasterizer_kernel", src)

    def test_skips_existing_valid_raw_glbs(self) -> None:
        inputs_dir = REPO_ROOT / "previews" / "pipeline" / "generated" / "inputs" / "equipment"
        manifest = REPO_ROOT / "tools" / "image-generation" / "manifest.json"
        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp)
            (out_dir / "adaga_raw.glb").write_bytes(b"0" * 20000)
            (out_dir / "espada_raw.glb").write_bytes(b"0" * 100)  # muito pequeno: deve regenerar
            pending, skipped = orch.discover_jobs(inputs_dir, out_dir, manifest)
            self.assertEqual(skipped, ["adaga"])
            self.assertEqual(len(pending), 30)
            self.assertIn("espada", [j["id"] for j in pending])


if __name__ == "__main__":
    unittest.main()
