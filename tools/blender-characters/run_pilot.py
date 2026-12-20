#!/usr/bin/env python3
"""Run the Zombicide 3D Character Pipeline Pilot on Samson & Abomination.

Copies official Black Plague references (including m*-BP.webp 3D miniatures and
clean survivor cutouts) into previews/pipeline/references/, executes Blender 5.3
headless strict audits (policy 5-20 iterations) and publishes
previews/pipeline/pilot_manifest.json for Debug Studio 3D.
"""

from __future__ import annotations

import datetime
import json
import os
import shutil
import subprocess
import sys


REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"
TOOLS_DIR = os.path.dirname(os.path.abspath(__file__))
AUDIT_SCRIPT = os.path.join(TOOLS_DIR, "audit_character.py")
PIPELINE_OUT = os.path.join(REPO_ROOT, "previews", "pipeline")
REFS_OUT = os.path.join(PIPELINE_OUT, "references")

OFFICIAL_REF_COPIES = [
    ("references/cards/zombies/fAbomination-BP.webp", "fAbomination-BP.webp"),
    ("references/cards/zombies/mAbomination-BP.webp", "mAbomination-BP.webp"),
    ("references/cards/clean/survivors/black-plague/samson.webp", "samson_clean.webp"),
]

PILOT_CHARACTERS = [
    {
        "id": "samson",
        "label": "Samson",
        "archetype": "humanoid_hero",
        "model": os.path.join(REPO_ROOT, "previews", "herois", "samson.glb"),
        "anim": os.path.join(REPO_ROOT, "previews", "animacoes", "samson.glb"),
        "visual_spec": os.path.join(TOOLS_DIR, "visual_specs", "samson.json"),
        "hide_nodes": ["Base", "Martelo"],
        "iterations": 5,
    },
    {
        "id": "abominacao",
        "label": "Abominação",
        "archetype": "humanoid_brute",
        "model": os.path.join(REPO_ROOT, "previews", "inimigos", "abominacao.glb"),
        "anim": os.path.join(REPO_ROOT, "previews", "animacoes", "abominacao.glb"),
        "visual_spec": os.path.join(TOOLS_DIR, "visual_specs", "abominacao.json"),
        "hide_nodes": ["Base"],
        "iterations": 5,
    },
]


def sync_official_references() -> None:
    os.makedirs(REFS_OUT, exist_ok=True)
    for src_rel, dst_name in OFFICIAL_REF_COPIES:
        src = os.path.join(REPO_ROOT, src_rel)
        if os.path.isfile(src):
            shutil.copyfile(src, os.path.join(REFS_OUT, dst_name))


def assemble_pilot_manifest() -> str:
    reports: dict[str, dict] = {}
    for char in PILOT_CHARACTERS:
        report_path = os.path.join(PIPELINE_OUT, char["id"], "qa_report.json")
        if os.path.isfile(report_path):
            with open(report_path, "r", encoding="utf-8") as f:
                reports[char["id"]] = json.load(f)

    manifest = {
        "schemaVersion": "1.1.0",
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "pipelineSpecPath": "tools/blender-characters/PIPELINE_SPEC.md",
        "iterationPolicy": {"min": 5, "max": 20},
        "pilotIds": [c["id"] for c in PILOT_CHARACTERS if c["id"] in reports],
        "characters": reports,
    }
    manifest_path = os.path.join(PIPELINE_OUT, "pilot_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    return manifest_path


def main() -> int:
    if not os.path.isfile(BLENDER_BIN):
        raise RuntimeError(f"Blender not found at {BLENDER_BIN}")

    os.makedirs(PIPELINE_OUT, exist_ok=True)
    sync_official_references()

    for char in PILOT_CHARACTERS:
        char_out = os.path.join(PIPELINE_OUT, char["id"])
        cmd = [
            BLENDER_BIN,
            "--background",
            "--python",
            AUDIT_SCRIPT,
            "--",
            "--id",
            char["id"],
            "--label",
            char["label"],
            "--archetype",
            char["archetype"],
            "--model",
            char["model"],
            "--anim",
            char["anim"],
            "--visual-spec",
            char["visual_spec"],
            "--out-dir",
            char_out,
            "--iterations",
            str(char["iterations"]),
            "--size",
            "320",
            "--hide-nodes",
            *char["hide_nodes"],
        ]
        print(f"=== Running strict pilot audit for {char['label']} ({char['id']}) ===", flush=True)
        subprocess.check_call(cmd, cwd=REPO_ROOT)

    manifest_path = assemble_pilot_manifest()
    print(f"PILOT_MANIFEST_WRITTEN:{manifest_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
