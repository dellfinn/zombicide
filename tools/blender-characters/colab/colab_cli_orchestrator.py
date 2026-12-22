#!/usr/bin/env python3
"""Local macOS orchestrator driving the official `colab` CLI for chunked 3D batches.

Provisions a GPU runtime (default A100 with L4 fallback), runs remote setup once,
uploads/executes/downloads inputs in resilient chunks, skips already-completed
`*_raw.glb` outputs for safe resumption, and ALWAYS stops the Colab VM in `finally`.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_COLAB_BIN = "/Users/kaiquefarias/.local/bin/colab"
SETUP_SCRIPT = SCRIPT_DIR / "colab_remote_setup.py"
BATCH_SCRIPT = SCRIPT_DIR / "colab_remote_batch.py"
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
MIN_VALID_GLB_BYTES = 10 * 1024

HIGH_SUBCATEGORIES = {"melee", "ranged", "shield", "armor"}
EQUIPMENT_PROFILES: dict[str, dict[str, Any]] = {
    "high": {
        "steps": 40,
        "octreeResolution": 352,
        "guidanceScale": 5.0,
        "maxNumView": 8,
        "paintResolution": 512,
    },
    "balanced": {
        "steps": 35,
        "octreeResolution": 320,
        "guidanceScale": 5.0,
        "maxNumView": 6,
        "paintResolution": 512,
    },
}


def normalize_asset_id(filename: str) -> str:
    stem = Path(filename).stem.lower()
    for suf in ("_3d_ref", "_front", "_ref"):
        if stem.endswith(suf) and len(stem) > len(suf):
            stem = stem[: -len(suf)]
    stem = re.sub(r"[^a-z0-9_-]+", "-", stem).strip("-")
    return stem or "asset"


def load_subcategory_map(manifest_path: Path | None) -> dict[str, str]:
    if manifest_path is None or not manifest_path.is_file():
        return {}
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    mapping: dict[str, str] = {}
    for asset in data.get("assets", []):
        aid = str(asset.get("id", "")).strip().lower()
        sub = str(asset.get("subcategory") or "").strip().lower()
        if aid and sub:
            mapping[aid] = sub
    return mapping


def discover_jobs(
    inputs_dir: Path,
    out_dir: Path,
    manifest_path: Path | None = None,
    *,
    seed: int = 1234,
) -> tuple[list[dict[str, Any]], list[str]]:
    """Return `(pending_jobs, skipped_ids)` sorted deterministically by asset id."""
    sub_map = load_subcategory_map(manifest_path)
    pending: list[dict[str, Any]] = []
    skipped: list[str] = []

    for img in sorted(p for p in inputs_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS):
        aid = normalize_asset_id(img.name)
        existing_glb = out_dir / f"{aid}_raw.glb"
        if existing_glb.is_file() and existing_glb.stat().st_size > MIN_VALID_GLB_BYTES:
            skipped.append(aid)
            continue

        subcat = sub_map.get(aid, "")
        tier = "high" if subcat in HIGH_SUBCATEGORIES else "balanced"
        profile = EQUIPMENT_PROFILES[tier]
        pending.append(
            {
                "id": aid,
                "filename": img.name,
                "path": img,
                "subcategory": subcat or "unknown",
                "tier": tier,
                "seed": int(seed),
                **profile,
            }
        )

    return pending, skipped


def split_chunks(
    jobs: list[dict[str, Any]],
    chunk_size: int,
    *,
    canary_first: bool = False,
) -> list[list[dict[str, Any]]]:
    if chunk_size <= 0:
        raise ValueError("chunk_size deve ser >= 1")
    if canary_first and len(jobs) > 1:
        rest = jobs[1:]
        return [[jobs[0]], *[rest[i : i + chunk_size] for i in range(0, len(rest), chunk_size)]]
    return [jobs[i : i + chunk_size] for i in range(0, len(jobs), chunk_size)]


def _run_colab(
    colab_bin: str,
    args: list[str],
    *,
    check: bool = True,
    timeout: int | None = None,
) -> subprocess.CompletedProcess[str]:
    cmd = [colab_bin, *args]
    print(f"\n$ {' '.join(cmd)}", flush=True)
    proc = subprocess.run(cmd, text=True, check=False, timeout=timeout)
    if check and proc.returncode != 0:
        raise RuntimeError(f"Comando colab falhou (exit {proc.returncode}): {' '.join(cmd)}")
    return proc


def _merge_results(out_dir: Path, chunk_summary: dict[str, Any]) -> None:
    summary_path = out_dir / "batch_results.json"
    if summary_path.is_file():
        combined = json.loads(summary_path.read_text(encoding="utf-8"))
    else:
        combined = {"updatedAt": "", "chunks": [], "results": []}

    by_id: dict[str, dict[str, Any]] = {r["id"]: r for r in combined.get("results", []) if "id" in r}
    for r in chunk_summary.get("results", []):
        by_id[r["id"]] = r

    combined["updatedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    combined["gpu"] = chunk_summary.get("gpu", combined.get("gpu", ""))
    combined["vramGb"] = chunk_summary.get("vramGb", combined.get("vramGb", 0))
    combined["chunks"] = [
        *[c for c in combined.get("chunks", []) if c.get("chunkIndex") != chunk_summary.get("chunkIndex")],
        {
            "chunkIndex": chunk_summary.get("chunkIndex"),
            "elapsedSeconds": chunk_summary.get("elapsedSeconds"),
            "itemCount": len(chunk_summary.get("results", [])),
        },
    ]
    combined["results"] = [by_id[k] for k in sorted(by_id)]
    summary_path.write_text(json.dumps(combined, indent=2, ensure_ascii=False), encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Orquestrador em lotes para Google Colab CLI (Hunyuan3D-2.1).")
    parser.add_argument("--inputs-dir", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, default=None)
    parser.add_argument("--gpu", default="A100")
    parser.add_argument("--fallback-gpu", default="L4")
    parser.add_argument("--high-mem", action="store_true")
    parser.add_argument("--new-timeout", type=int, default=35)
    parser.add_argument("--exec-timeout", type=int, default=900)
    parser.add_argument("--chunk-size", type=int, default=11)
    parser.add_argument("--canary-first", action="store_true")
    parser.add_argument("--session", default="zbc-equip")
    parser.add_argument("--reuse-session", action="store_true")
    parser.add_argument("--no-stop", action="store_true")
    parser.add_argument("--seed", type=int, default=1234)
    parser.add_argument("--colab-bin", default=DEFAULT_COLAB_BIN)
    args = parser.parse_args(argv)

    if not args.inputs_dir.is_dir():
        raise FileNotFoundError(f"inputs-dir ausente: {args.inputs_dir}")
    args.out_dir.mkdir(parents=True, exist_ok=True)

    pending_jobs, skipped_ids = discover_jobs(args.inputs_dir, args.out_dir, args.manifest, seed=args.seed)
    chunks = split_chunks(pending_jobs, args.chunk_size, canary_first=args.canary_first)

    high_count = sum(1 for j in pending_jobs if j["tier"] == "high")
    bal_count = sum(1 for j in pending_jobs if j["tier"] == "balanced")
    print(
        f"Lote Colab CLI: {len(pending_jobs)} pendente(s) ({high_count} high, {bal_count} balanced) "
        f"| {len(skipped_ids)} ja concluido(s) | {len(chunks)} chunk(s) (tamanho max={args.chunk_size})",
        flush=True,
    )
    if skipped_ids:
        print(f"Pulando ja existentes: {skipped_ids}", flush=True)

    if not pending_jobs:
        print("Nada pendente para gerar.", flush=True)
        return 0

    t_start = time.time()
    session_started = args.reuse_session
    try:
        if not args.reuse_session:
            new_args = ["new", "-s", args.session, "--gpu", args.gpu]
            if args.high_mem and args.gpu.upper() != "L4":
                new_args.append("--high-mem")
            try:
                proc = _run_colab(args.colab_bin, new_args, check=False, timeout=args.new_timeout)
                provisioned = proc.returncode == 0
            except subprocess.TimeoutExpired:
                print(
                    f"AVISO: timeout ({args.new_timeout}s) ao alocar {args.gpu} (provavel 503/capacidade).",
                    flush=True,
                )
                provisioned = False
            if not provisioned and args.fallback_gpu and args.fallback_gpu != args.gpu:
                print(
                    f"AVISO: GPU {args.gpu} indisponivel, tentando fallback {args.fallback_gpu}...",
                    flush=True,
                )
                fb_args = ["new", "-s", args.session, "--gpu", args.fallback_gpu]
                if args.high_mem:
                    fb_args.append("--high-mem")
                _run_colab(args.colab_bin, fb_args, check=True)
            elif not provisioned:
                raise RuntimeError(f"Falha ao provisionar sessao Colab {args.session}")
            session_started = True

        _run_colab(args.colab_bin, ["status", "-s", args.session], check=False)
        _run_colab(args.colab_bin, ["usage"], check=False)
        _run_colab(
            args.colab_bin,
            ["exec", "-s", args.session, "--timeout", str(args.exec_timeout), "-f", str(SETUP_SCRIPT)],
            check=True,
        )

        with tempfile.TemporaryDirectory(prefix="zbc_colab_cli_") as tmp_dir_str:
            tmp_dir = Path(tmp_dir_str)
            for idx, chunk in enumerate(chunks, start=1):
                print(
                    f"\n=== ENVIANDO CHUNK {idx}/{len(chunks)} ({len(chunk)} itens): "
                    f"{[j['id'] for j in chunk]} ===",
                    flush=True,
                )
                local_in_zip = tmp_dir / f"chunk_{idx}_inputs.zip"
                local_out_zip = tmp_dir / f"chunk_{idx}_outputs.zip"

                manifest_payload = {
                    "chunkIndex": idx,
                    "items": [
                        {
                            "id": j["id"],
                            "filename": j["filename"],
                            "subcategory": j["subcategory"],
                            "tier": j["tier"],
                            "seed": j["seed"],
                            "steps": j["steps"],
                            "octreeResolution": j["octreeResolution"],
                            "guidanceScale": j["guidanceScale"],
                            "maxNumView": j["maxNumView"],
                            "paintResolution": j["paintResolution"],
                        }
                        for j in chunk
                    ],
                }
                with zipfile.ZipFile(local_in_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
                    zf.writestr("chunk_manifest.json", json.dumps(manifest_payload, indent=2, ensure_ascii=False))
                    for j in chunk:
                        zf.write(j["path"], arcname=j["filename"])

                _run_colab(
                    args.colab_bin,
                    ["upload", "-s", args.session, str(local_in_zip), "/content/zbc_chunk_inputs.zip"],
                    check=True,
                )
                _run_colab(
                    args.colab_bin,
                    ["exec", "-s", args.session, "--timeout", str(args.exec_timeout), "-f", str(BATCH_SCRIPT)],
                    check=True,
                )
                _run_colab(
                    args.colab_bin,
                    ["download", "-s", args.session, "/content/zbc_chunk_outputs.zip", str(local_out_zip)],
                    check=True,
                )

                extracted = 0
                with zipfile.ZipFile(local_out_zip, "r") as zf:
                    for member in zf.namelist():
                        if member.endswith("_raw.glb"):
                            dst = args.out_dir / os.path.basename(member)
                            with zf.open(member) as src, dst.open("wb") as out_fh:
                                out_fh.write(src.read())
                            extracted += 1
                        elif member == "chunk_results.json":
                            chunk_summary = json.loads(zf.read(member).decode("utf-8"))
                            _merge_results(args.out_dir, chunk_summary)

                print(f"=== CHUNK {idx}/{len(chunks)} BAIXADO: {extracted} GLB(s) salvos em {args.out_dir} ===", flush=True)
                local_in_zip.unlink(missing_ok=True)
                local_out_zip.unlink(missing_ok=True)

        total_min = (time.time() - t_start) / 60.0
        print(f"\nTODOS OS {len(chunks)} CHUNKS CONCLUIDOS EM {total_min:.1f} min!", flush=True)
        return 0
    finally:
        if session_started and not args.no_stop:
            print(f"\nEncerrando sessao Colab '{args.session}' para nao consumir unidades...", flush=True)
            _run_colab(args.colab_bin, ["stop", "-s", args.session], check=False)
            _run_colab(args.colab_bin, ["usage"], check=False)


if __name__ == "__main__":
    raise SystemExit(main())
