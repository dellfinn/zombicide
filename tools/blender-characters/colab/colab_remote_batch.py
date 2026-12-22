#!/usr/bin/env python3
"""Headless single-chunk batch runner executed on a Google Colab VM via `colab exec`.

Reads `/content/zbc_chunk_inputs.zip` (PNGs + `chunk_manifest.json`), executes
two-phase Hunyuan3D-2.1 generation (Shape -> free VRAM -> PBR Paint grouped by
(views, res) with automatic OOM fallback and per-item disk cleanup), and writes
`/content/zbc_chunk_outputs.zip`.
"""

from __future__ import annotations

import gc
import json
import os
import shutil
import sys
import time
import zipfile
from collections import defaultdict
from pathlib import Path
from typing import Any

import numpy as np
import torch
from PIL import Image

REPO_DIR = "/content/Hunyuan3D-2.1"
INPUT_ZIP = Path("/content/zbc_chunk_inputs.zip")
OUTPUT_ZIP = Path("/content/zbc_chunk_outputs.zip")
WORK_ROOT = Path("/content/zbc_chunk_work")


def _log(msg: str) -> None:
    print(msg, flush=True)


def _prepare_rgba_image(img_path: Path, rembg: Any) -> Image.Image:
    img = Image.open(img_path)
    if img.mode == "RGBA":
        alpha = np.array(img.split()[-1])
        if (alpha < 250).any():
            return img
    return rembg(img.convert("RGB"))


def _ensure_orig_safe_open() -> tuple[Any, Any]:
    # Persiste no processo do kernel Jupyter entre chunks (evita re-capturar o monkey-patch do mmgp)
    if not hasattr(sys, "_zbc_orig_st_safe_open"):
        orig_st = None
        orig_tmu = None
        try:
            import safetensors

            orig_st = safetensors.safe_open
        except Exception:
            pass
        try:
            import transformers.modeling_utils as tmu

            orig_tmu = getattr(tmu, "safe_open", None)
        except Exception:
            pass
        sys._zbc_orig_st_safe_open = orig_st  # type: ignore[attr-defined]
        sys._zbc_orig_tmu_safe_open = orig_tmu  # type: ignore[attr-defined]
    return sys._zbc_orig_st_safe_open, sys._zbc_orig_tmu_safe_open  # type: ignore[attr-defined]


def _restore_safe_open(orig_st: Any, orig_tmu: Any) -> None:
    if orig_st is not None:
        try:
            import safetensors

            safetensors.safe_open = orig_st
        except Exception:
            pass
    if orig_tmu is not None:
        try:
            import transformers.modeling_utils as tmu

            tmu.safe_open = orig_tmu
        except Exception:
            pass


_ORIG_ST_SAFE_OPEN, _ORIG_TMU_SAFE_OPEN = _ensure_orig_safe_open()


def _load_paint_pipeline(max_num_view: int, paint_resolution: int, *, low_vram: bool = False) -> Any:
    from textureGenPipeline import Hunyuan3DPaintConfig, Hunyuan3DPaintPipeline

    # Evita TypeError: safe_open() got an unexpected keyword argument 'backend'
    # quando mmgp.offload.profile() fez monkey-patch de safe_open no chunk anterior.
    _restore_safe_open(_ORIG_ST_SAFE_OPEN, _ORIG_TMU_SAFE_OPEN)

    conf = Hunyuan3DPaintConfig(max_num_view, paint_resolution)
    conf.realesrgan_ckpt_path = "hy3dpaint/ckpt/RealESRGAN_x4plus.pth"
    conf.multiview_cfg_path = "hy3dpaint/cfgs/hunyuan-paint-pbr.yaml"
    conf.custom_pipeline = "hy3dpaint/hunyuanpaintpbr"
    pipe = Hunyuan3DPaintPipeline(conf)
    if low_vram:
        try:
            from mmgp import offload, profile_type

            core_pipe = pipe.models["multiview_model"].pipeline
            offload.profile(core_pipe, profile_type.LowRAM_LowVRAM)
            _log("mmgp LowRAM_LowVRAM offload aplicado ao multiview_model.")
        except Exception as exc:
            _log(f"Aviso: falha ao aplicar mmgp offload ({exc}); continuando sem offload.")
        finally:
            _restore_safe_open(_ORIG_ST_SAFE_OPEN, _ORIG_TMU_SAFE_OPEN)
    return pipe


def _run_paint_group(
    group_jobs: list[dict[str, Any]],
    max_num_view: int,
    paint_resolution: int,
    *,
    allow_fallback: bool,
    low_vram: bool = False,
) -> list[dict[str, Any]]:
    retry_jobs: list[dict[str, Any]] = []
    _log(
        f"[FASE 2/2] Carregando Hunyuan3D-Paint ({max_num_view}v/{paint_resolution}px, low_vram={low_vram}) "
        f"para {len(group_jobs)} modelo(s)..."
    )
    paint_pipe = _load_paint_pipeline(max_num_view, paint_resolution, low_vram=low_vram)
    try:
        for j in group_jobs:
            t0 = time.time()
            work_dir: Path = j["work_dir"]
            work_dir.mkdir(parents=True, exist_ok=True)
            local_shape = work_dir / f"{j['id']}_shape.glb"
            out_obj = work_dir / f"{j['id']}_textured.obj"
            expected_glb = work_dir / f"{j['id']}_textured.glb"
            shutil.copyfile(j["shape_glb"], local_shape)
            _log(f"  -> Pintando PBR [{j['tier']}]: {j['id']} ({max_num_view}v/{paint_resolution}px)...")
            try:
                returned = paint_pipe(
                    mesh_path=str(local_shape),
                    image_path=str(j["prepped_png"]),
                    output_mesh_path=str(out_obj),
                    save_glb=True,
                )
                src_glb = expected_glb
                if (
                    not src_glb.is_file()
                    and isinstance(returned, str)
                    and returned.lower().endswith(".glb")
                    and Path(returned).is_file()
                ):
                    src_glb = Path(returned)
                if not src_glb.is_file():
                    raise RuntimeError(f"GLB texturizado nao encontrado em {src_glb}")
                shutil.copyfile(src_glb, j["raw_glb"])
                j["paint_sec"] = round(time.time() - t0, 1)
                j["used_views"] = max_num_view
                j["used_res"] = paint_resolution
                size_mb = j["raw_glb"].stat().st_size / 1e6
                _log(f"     OK: {j['raw_glb'].name} ({size_mb:.2f} MB) em {j['paint_sec']:.1f}s")
            except torch.cuda.OutOfMemoryError:
                torch.cuda.empty_cache()
                gc.collect()
                if allow_fallback and (max_num_view > 6 or paint_resolution > 512):
                    _log(
                        f"     AVISO OOM em {j['id']} ({max_num_view}v/{paint_resolution}px) "
                        "-> agendado fallback seguro (6v/512px)."
                    )
                    j["oom_fallback_used"] = True
                    retry_jobs.append(j)
                else:
                    raise
            finally:
                # Limpa imediatamente arquivos intermediarios (OBJ/PNGs) para evitar falta de disco
                shutil.rmtree(work_dir, ignore_errors=True)
    finally:
        if low_vram:
            try:
                from mmgp import offload

                offload.unload_all(pipe=paint_pipe.models["multiview_model"].pipeline)
            except Exception:
                pass
            _restore_safe_open(_ORIG_ST_SAFE_OPEN, _ORIG_TMU_SAFE_OPEN)
        del paint_pipe
        gc.collect()
        torch.cuda.empty_cache()
    return retry_jobs


def main() -> None:
    if not INPUT_ZIP.is_file():
        raise FileNotFoundError(f"ZIP de entrada ausente: {INPUT_ZIP}")

    renderer_dir = os.path.join(REPO_DIR, "hy3dpaint", "DifferentiableRenderer")
    # Append (nao insert(0)) para que site-packages tenha prioridade sobre hy3dpaint/custom_rasterizer/
    for p in (REPO_DIR, os.path.join(REPO_DIR, "hy3dshape"), os.path.join(REPO_DIR, "hy3dpaint"), renderer_dir):
        if p not in sys.path:
            sys.path.append(p)

    os.chdir(REPO_DIR)

    # Fail-fast (<1s) antes de gastar GPU na Fase 1
    sys.modules.pop("custom_rasterizer", None)
    import custom_rasterizer
    import custom_rasterizer_kernel  # noqa: F401

    if not callable(getattr(custom_rasterizer, "rasterize", None)):
        raise RuntimeError(
            f"custom_rasterizer.rasterize ausente ({getattr(custom_rasterizer, '__file__', custom_rasterizer)})"
        )
    _log(f"custom_rasterizer OK: {custom_rasterizer.__file__}")

    try:
        from torchvision_fix import apply_fix

        apply_fix()
    except Exception:
        pass

    from hy3dshape.pipelines import Hunyuan3DDiTFlowMatchingPipeline
    from hy3dshape.rembg import BackgroundRemover

    props = torch.cuda.get_device_properties(0)
    vram_gb = props.total_memory / (1024**3)
    low_vram = vram_gb < 18.0
    num_chunks = 6000 if low_vram else (20000 if vram_gb >= 32.0 else 8000)

    shutil.rmtree(WORK_ROOT, ignore_errors=True)
    inputs_dir = WORK_ROOT / "inputs"
    prepped_dir = WORK_ROOT / "prepped_rgba"
    shapes_dir = WORK_ROOT / "shapes"
    paint_root = WORK_ROOT / "paint"
    outputs_dir = WORK_ROOT / "outputs"
    for d in (inputs_dir, prepped_dir, shapes_dir, paint_root, outputs_dir):
        d.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(INPUT_ZIP, "r") as zf:
        zf.extractall(inputs_dir)

    manifest_path = inputs_dir / "chunk_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    chunk_id = manifest.get("chunkIndex", 0)
    items = manifest["items"]

    t_chunk = time.time()
    _log(
        f"=== CHUNK {chunk_id}: {len(items)} item(s) | GPU={props.name} ({vram_gb:.1f} GB) "
        f"| num_chunks={num_chunks} ==="
    )

    rembg = BackgroundRemover()
    jobs: list[dict[str, Any]] = []
    for entry in items:
        item_id = entry["id"]
        src_img = inputs_dir / entry["filename"]
        prepped_png = prepped_dir / f"{item_id}.png"
        rgba = _prepare_rgba_image(src_img, rembg)
        rgba.save(prepped_png)
        eff_views = min(int(entry["maxNumView"]), 6) if low_vram else int(entry["maxNumView"])
        eff_res = min(int(entry["paintResolution"]), 512) if low_vram else int(entry["paintResolution"])
        jobs.append(
            {
                "id": item_id,
                "source": entry["filename"],
                "tier": entry["tier"],
                "steps": int(entry["steps"]),
                "octree_resolution": int(entry["octreeResolution"]),
                "guidance_scale": float(entry["guidanceScale"]),
                "max_num_view": eff_views,
                "paint_resolution": eff_res,
                "seed": int(entry.get("seed", 1234)),
                "prepped_png": prepped_png,
                "shape_glb": shapes_dir / f"{item_id}_shape.glb",
                "work_dir": paint_root / item_id,
                "raw_glb": outputs_dir / f"{item_id}_raw.glb",
                "shape_sec": 0.0,
                "paint_sec": 0.0,
                "used_views": eff_views,
                "used_res": eff_res,
                "oom_fallback_used": False,
            }
        )
    del rembg
    gc.collect()

    # Evita crash de `safe_open(..., backend=...)` apos mmgp em chunks anteriores
    _restore_safe_open(_ORIG_ST_SAFE_OPEN, _ORIG_TMU_SAFE_OPEN)

    # FASE 1: Geometria
    _log(f"[FASE 1/2] Carregando Hunyuan3D-Shape para {len(jobs)} modelo(s)...")
    shape_pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained("tencent/Hunyuan3D-2.1")
    try:
        for j in jobs:
            t0 = time.time()
            _log(
                f"  -> Malha [{j['tier']}]: {j['id']} "
                f"(steps={j['steps']}, octree={j['octree_resolution']})..."
            )
            img_rgba = Image.open(j["prepped_png"]).convert("RGBA")
            generator = torch.Generator().manual_seed(j["seed"])
            mesh = shape_pipe(
                image=img_rgba,
                num_inference_steps=j["steps"],
                octree_resolution=j["octree_resolution"],
                guidance_scale=j["guidance_scale"],
                num_chunks=num_chunks,
                generator=generator,
            )[0]
            mesh.export(str(j["shape_glb"]))
            j["shape_sec"] = round(time.time() - t0, 1)
            _log(f"     OK: {j['shape_glb'].name} ({j['shape_glb'].stat().st_size / 1e6:.2f} MB) em {j['shape_sec']:.1f}s")
    finally:
        del shape_pipe
        gc.collect()
        torch.cuda.empty_cache()

    # FASE 2: Pintura PBR
    groups: dict[tuple[int, int], list[dict[str, Any]]] = defaultdict(list)
    for j in jobs:
        groups[(j["max_num_view"], j["paint_resolution"])].append(j)

    oom_retries: list[dict[str, Any]] = []
    for (n_views, res), g_jobs in sorted(groups.items()):
        allow_fb = n_views > 6 or res > 512
        oom_retries.extend(
            _run_paint_group(g_jobs, n_views, res, allow_fallback=allow_fb, low_vram=low_vram)
        )
    if oom_retries:
        _run_paint_group(oom_retries, 6, 512, allow_fallback=False, low_vram=low_vram)

    elapsed = round(time.time() - t_chunk, 1)
    results = []
    for j in jobs:
        results.append(
            {
                "id": j["id"],
                "source": j["source"],
                "tier": j["tier"],
                "steps": j["steps"],
                "octreeResolution": j["octree_resolution"],
                "maxNumView": j["used_views"],
                "paintResolution": j["used_res"],
                "oomFallbackUsed": j["oom_fallback_used"],
                "shapeSeconds": j["shape_sec"],
                "paintSeconds": j["paint_sec"],
                "output": j["raw_glb"].name,
                "exists": j["raw_glb"].is_file(),
                "bytes": j["raw_glb"].stat().st_size if j["raw_glb"].is_file() else 0,
            }
        )

    chunk_summary = {
        "chunkIndex": chunk_id,
        "gpu": props.name,
        "vramGb": round(vram_gb, 2),
        "elapsedSeconds": elapsed,
        "results": results,
    }
    summary_file = outputs_dir / "chunk_results.json"
    summary_file.write_text(json.dumps(chunk_summary, indent=2, ensure_ascii=False), encoding="utf-8")

    if OUTPUT_ZIP.is_file():
        OUTPUT_ZIP.unlink()
    with zipfile.ZipFile(OUTPUT_ZIP, "w", compression=zipfile.ZIP_STORED) as zf:
        for item in sorted(outputs_dir.iterdir()):
            zf.write(item, arcname=item.name)

    zip_mb = OUTPUT_ZIP.stat().st_size / 1e6
    shutil.rmtree(WORK_ROOT, ignore_errors=True)
    _log(f"COLAB_CHUNK_OK chunk={chunk_id} items={len(results)} zip_mb={zip_mb:.2f} elapsed_s={elapsed:.1f}")


if __name__ == "__main__":
    main()
