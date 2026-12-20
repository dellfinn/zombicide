#!/usr/bin/env python3
"""Run the Zombicide 3D Character Pipeline Pilot on Samson & Abomination.

Executes Blender 5.3 headless audits (5 iterations each + full animation contact sheets
and artifact QA) and publishes previews/pipeline/pilot_manifest.json for Debug Studio 3D.
"""

from __future__ import annotations

import datetime
import json
import os
import subprocess
import sys


REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"
AUDIT_SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit_character.py")
PIPELINE_OUT = os.path.join(REPO_ROOT, "previews", "pipeline")

PILOT_CHARACTERS = [
    {
        "id": "samson",
        "label": "Samson",
        "archetype": "humanoid_hero",
        "model": os.path.join(REPO_ROOT, "previews", "herois", "samson.glb"),
        "anim": os.path.join(REPO_ROOT, "previews", "animacoes", "samson.glb"),
        "ref": os.path.join(REPO_ROOT, "references", "characters", "ref_samson_concept.png"),
        "ref_web": "/previews/pipeline/references/ref_samson_concept.png",
        "hide_nodes": ["Base", "Martelo"],
        "iterations": 5,
    },
    {
        "id": "abominacao",
        "label": "Abominação",
        "archetype": "humanoid_brute",
        "model": os.path.join(REPO_ROOT, "previews", "inimigos", "abominacao.glb"),
        "anim": os.path.join(REPO_ROOT, "previews", "animacoes", "abominacao.glb"),
        "ref": os.path.join(REPO_ROOT, "references", "characters", "ref_abominacao_concept.png"),
        "ref_web": "/previews/pipeline/references/ref_abominacao_concept.png",
        "hide_nodes": ["Base"],
        "iterations": 5,
    },
]


def main() -> int:
    if not os.path.isfile(BLENDER_BIN):
        raise RuntimeError(f"Blender not found at {BLENDER_BIN}")

    os.makedirs(PIPELINE_OUT, exist_ok=True)
    reports: dict[str, dict] = {}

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
            "--ref",
            char["ref"],
            "--ref-web",
            char["ref_web"],
            "--out-dir",
            char_out,
            "--iterations",
            str(char["iterations"]),
            "--size",
            "320",
            "--hide-nodes",
            *char["hide_nodes"],
        ]
        print(f"=== Running pilot audit for {char['label']} ({char['id']}) ===", flush=True)
        subprocess.check_call(cmd, cwd=REPO_ROOT)

        report_path = os.path.join(char_out, "qa_report.json")
        with open(report_path, "r", encoding="utf-8") as f:
            reports[char["id"]] = json.load(f)

    manifest = {
        "schemaVersion": "1.0.0",
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "pipelineSpecPath": "tools/blender-characters/PIPELINE_SPEC.md",
        "iterationPolicy": {"min": 5, "max": 10},
        "pilotIds": [c["id"] for c in PILOT_CHARACTERS],
        "characters": reports,
    }
    manifest_path = os.path.join(PIPELINE_OUT, "pilot_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(f"PILOT_MANIFEST_WRITTEN:{manifest_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
