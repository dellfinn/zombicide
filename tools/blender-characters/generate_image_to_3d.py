#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "gradio_client>=1.5.0",
#   "pillow>=10.0.0",
# ]
# ///
"""Free AI Image-to-3D generator CLI via Hugging Face ZeroGPU Spaces.

Generates raw .glb meshes (with optional PBR textures) from single-view or
multi-view concept images using open-source models (Hunyuan3D-2.1,
Hunyuan3D-2mv, Hunyuan3D-2, and Microsoft TRELLIS.2).

Pure helper functions are importable without `gradio_client` installed so
unit tests can run under standard Python 3.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import shutil
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))


def load_hf_token(
    explicit_token: str | None = None,
    repo_root: str = DEFAULT_REPO_ROOT,
) -> str | None:
    """Resolve HF_TOKEN from CLI flag, environment, or `<repo_root>/.env` (never prints value)."""
    if explicit_token and explicit_token.strip():
        return explicit_token.strip()
    env_val = os.environ.get("HF_TOKEN")
    if env_val and env_val.strip():
        return env_val.strip()

    dotenv_path = os.path.join(repo_root, ".env")
    if os.path.isfile(dotenv_path):
        with open(dotenv_path, "r", encoding="utf-8") as f:
            for raw_line in f:
                line = raw_line.strip()
                if not line or line.startswith("#"):
                    continue
                if line.startswith("export "):
                    line = line[7:].strip()
                if not line.startswith("HF_TOKEN="):
                    continue
                value = line.split("=", 1)[1].strip()
                if (
                    len(value) >= 2
                    and value[0] == value[-1]
                    and value[0] in ('"', "'")
                ):
                    value = value[1:-1].strip()
                if value:
                    return value
    return None


PROVIDERS: dict[str, dict[str, Any]] = {
    "hunyuan3d-2.1": {
        "space": "tencent/Hunyuan3D-2.1",
        "kind": "hunyuan",
        "has_caption": False,
        "default_steps": 30,
        "endpoints": {
            "full": "/generation_all",
            "shape": "/shape_generation",
        },
        "multiview": True,
    },
    "hunyuan3d-2mv": {
        "space": "tencent/Hunyuan3D-2mv",
        "kind": "hunyuan",
        "has_caption": True,
        "default_steps": 5,
        "endpoints": {
            "full": "/generation_all",
            "shape": "/shape_generation",
        },
        "multiview": True,
    },
    "hunyuan3d-2": {
        "space": "tencent/Hunyuan3D-2",
        "kind": "hunyuan",
        "has_caption": True,
        "default_steps": 30,
        "endpoints": {
            "full": "/generation_all",
            "shape": "/shape_generation",
        },
        "multiview": True,
    },
    "trellis2": {
        "space": "microsoft/TRELLIS.2",
        "kind": "trellis2",
        "has_caption": False,
        "default_steps": 12,
        "endpoints": {
            "preprocess": "/preprocess_image",
            "generate": "/generate_glb",
        },
        "multiview": False,
    },
}

DEFAULT_FALLBACK_ORDER: tuple[str, ...] = (
    "hunyuan3d-2.1",
    "hunyuan3d-2mv",
    "trellis2",
    "hunyuan3d-2",
)


def _collect_glb_candidates(obj: Any, out: list[str]) -> None:
    if isinstance(obj, Path):
        s = str(obj)
        if s.lower().endswith(".glb"):
            out.append(s)
        return
    if isinstance(obj, str):
        if obj.lower().split("?", 1)[0].endswith(".glb"):
            out.append(obj)
        return
    if isinstance(obj, dict):
        for key in ("path", "value", "url", "name"):
            val = obj.get(key)
            if isinstance(val, (str, Path)) and str(val).lower().split("?", 1)[0].endswith(".glb"):
                out.append(str(val))
                return
        for val in obj.values():
            _collect_glb_candidates(val, out)
        return
    if isinstance(obj, (list, tuple)):
        for item in obj:
            _collect_glb_candidates(item, out)


def extract_glb_path(result: Any) -> str | None:
    """Recursively locate the best generated .glb path from a Gradio response.

    Prefers textured GLBs when multiple `.glb` files are returned (for example,
    Hunyuan3D `/generation_all` returns both untextured and textured meshes).
    """
    candidates: list[str] = []
    _collect_glb_candidates(result, candidates)
    if not candidates:
        return None

    def score(path_str: str) -> tuple[int, int]:
        lower = os.path.basename(path_str).lower()
        is_textured = 1 if ("textured" in lower or "tex" in lower or "pbr" in lower) else 0
        is_local = 1 if os.path.isfile(path_str) else 0
        return (is_textured, is_local)

    # Prefer highest score; among ties, keep the last candidate (often the final output).
    best_idx = 0
    best_score = score(candidates[0])
    for idx, cand in enumerate(candidates[1:], start=1):
        cand_score = score(cand)
        if cand_score >= best_score:
            best_score = cand_score
            best_idx = idx
    return candidates[best_idx]


def check_spaces_status(timeout_sec: float = 10.0) -> list[dict[str, Any]]:
    """Query Hugging Face Spaces API for live runtime status of all providers."""
    statuses: list[dict[str, Any]] = []
    for name, cfg in PROVIDERS.items():
        space_id = cfg["space"]
        url = f"https://huggingface.co/api/spaces/{space_id}"
        entry: dict[str, Any] = {
            "provider": name,
            "space": space_id,
            "stage": "UNKNOWN",
            "hardware": None,
            "host": None,
            "error": None,
        }
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "zombicide-image-to-3d/1.0"},
            )
            with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            runtime = data.get("runtime", {}) or {}
            entry["stage"] = runtime.get("stage") or "UNKNOWN"
            entry["hardware"] = (runtime.get("hardware") or {}).get("current")
            entry["host"] = data.get("host")
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            entry["stage"] = "ERROR"
            entry["error"] = str(exc)
        statuses.append(entry)
    return statuses


def resolve_provider_chain(primary: str, use_fallback: bool) -> list[str]:
    if not use_fallback:
        return [primary]
    chain = [primary]
    for name in DEFAULT_FALLBACK_ORDER:
        if name not in chain:
            chain.append(name)
    return chain


def build_plan(args: argparse.Namespace) -> dict[str, Any]:
    cfg = PROVIDERS[args.provider]
    endpoint = (
        cfg["endpoints"]["generate"]
        if cfg["kind"] == "trellis2"
        else cfg["endpoints"]["shape" if args.shape_only else "full"]
    )
    steps = args.steps if args.steps is not None else cfg["default_steps"]
    images: dict[str, str | None] = {
        "image": args.image,
        "front": args.front,
        "back": args.back,
        "left": args.left,
        "right": args.right,
    }
    return {
        "provider": args.provider,
        "providerChain": resolve_provider_chain(args.provider, args.fallback),
        "space": cfg["space"],
        "endpoint": endpoint,
        "shapeOnly": bool(args.shape_only),
        "steps": steps,
        "seed": args.seed,
        "octreeResolution": args.octree_resolution,
        "decimationTarget": args.decimation_target,
        "textureSize": args.texture_size,
        "rembg": not args.no_rembg,
        "images": {k: v for k, v in images.items() if v is not None},
        "out": args.out,
        "hasHfToken": bool(args.hf_token),
    }


def _validate_image_inputs(args: argparse.Namespace) -> None:
    provided = [
        ("image", args.image),
        ("front", args.front),
        ("back", args.back),
        ("left", args.left),
        ("right", args.right),
    ]
    existing = [(k, v) for k, v in provided if v is not None]
    if not existing:
        raise ValueError(
            "Informe ao menos uma imagem de entrada via --image ou --front/--back/--left/--right."
        )
    for label, path_str in existing:
        if not os.path.isfile(path_str):
            raise FileNotFoundError(f"Imagem de entrada ({label}) não encontrada: {path_str}")


def _download_or_copy(src: str, dst: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    if os.path.isfile(src):
        shutil.copyfile(src, dst)
        return
    if src.startswith(("http://", "https://")):
        urllib.request.urlretrieve(src, dst)
        return
    raise FileNotFoundError(f"Arquivo GLB retornado pelo Space não encontrado: {src}")


def _invoke_provider(provider_name: str, args: argparse.Namespace) -> tuple[str, Any]:
    from gradio_client import Client, handle_file  # type: ignore[import-not-found]

    cfg = PROVIDERS[provider_name]
    space_id = cfg["space"]
    client_kwargs: dict[str, Any] = {}
    if args.hf_token:
        client_kwargs["token"] = args.hf_token

    client = Client(space_id, **client_kwargs)
    steps = args.steps if args.steps is not None else cfg["default_steps"]
    seed = int(args.seed)

    if cfg["kind"] == "hunyuan":
        endpoint = cfg["endpoints"]["shape" if args.shape_only else "full"]
        primary_img = args.image or args.front
        front_img = args.front or args.image
        kwargs: dict[str, Any] = {
            "image": handle_file(primary_img) if primary_img else None,
            "mv_image_front": (
            handle_file(front_img)
            if (front_img and (args.front or provider_name == "hunyuan3d-2mv"))
            else None
        ),
            "mv_image_back": handle_file(args.back) if args.back else None,
            "mv_image_left": handle_file(args.left) if args.left else None,
            "mv_image_right": handle_file(args.right) if args.right else None,
            "steps": steps,
            "guidance_scale": 5.0,
            "seed": seed,
            "octree_resolution": int(args.octree_resolution),
            "check_box_rembg": not args.no_rembg,
            "num_chunks": 8000,
            "randomize_seed": False,
        }
        if cfg["has_caption"]:
            kwargs["caption"] = None
        result = client.predict(api_name=endpoint, **kwargs)
        return endpoint, result

    if cfg["kind"] == "trellis2":
        primary_img = args.image or args.front
        if not primary_img:
            raise ValueError("TRELLIS.2 requer --image (ou --front).")
        preprocessed = client.predict(
            input=handle_file(primary_img),
            api_name=cfg["endpoints"]["preprocess"],
        )
        gen_image = preprocessed if isinstance(preprocessed, (str, dict)) else primary_img
        if isinstance(gen_image, str) and os.path.isfile(gen_image):
            gen_input = handle_file(gen_image)
        elif isinstance(gen_image, dict) and gen_image.get("path"):
            gen_input = handle_file(gen_image["path"])
        else:
            gen_input = handle_file(primary_img)

        endpoint = cfg["endpoints"]["generate"]
        result = client.predict(
            image=gen_input,
            seed=seed,
            resolution="1024",
            ss_guidance_strength=7.5,
            ss_guidance_rescale=0.7,
            ss_sampling_steps=steps,
            ss_rescale_t=5.0,
            shape_slat_guidance_strength=7.5,
            shape_slat_guidance_rescale=0.5,
            shape_slat_sampling_steps=steps,
            shape_slat_rescale_t=3.0,
            tex_slat_guidance_strength=1.0,
            tex_slat_guidance_rescale=0.0,
            tex_slat_sampling_steps=steps,
            tex_slat_rescale_t=3.0,
            decimation_target=max(100000, int(args.decimation_target)),
            texture_size=max(1024, int(args.texture_size)),
            api_name=endpoint,
        )
        return endpoint, result

    raise ValueError(f"Provider desconhecido: {provider_name}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Gera modelos 3D .glb gratuitos a partir de imagem(ns) via Hugging Face ZeroGPU."
    )
    parser.add_argument(
        "--provider",
        choices=list(PROVIDERS.keys()),
        default="hunyuan3d-2.1",
        help="Provedor/Space de Image-to-3D (padrão: hunyuan3d-2.1).",
    )
    parser.add_argument(
        "--fallback",
        action="store_true",
        help="Tenta os demais Spaces em ordem caso o provedor principal falhe (ex.: cota ZeroGPU).",
    )
    parser.add_argument("--image", help="Imagem principal (vista única / 3/4 ou frontal).")
    parser.add_argument("--front", help="Imagem multi-view frontal.")
    parser.add_argument("--back", help="Imagem multi-view traseira.")
    parser.add_argument("--left", help="Imagem multi-view lateral esquerda.")
    parser.add_argument("--right", help="Imagem multi-view lateral direita.")
    parser.add_argument("--out", help="Caminho de saída do arquivo .glb gerado.")
    parser.add_argument(
        "--shape-only",
        action="store_true",
        help="Hunyuan3D: gera apenas malha (sem pintura de textura PBR).",
    )
    parser.add_argument("--steps", type=int, default=None, help="Número de passos de inferência.")
    parser.add_argument("--seed", type=int, default=1234, help="Seed determinística (padrão: 1234).")
    parser.add_argument(
        "--octree-resolution",
        type=int,
        default=256,
        help="Resolução octree do Hunyuan3D (padrão: 256).",
    )
    parser.add_argument(
        "--decimation-target",
        type=int,
        default=150000,
        help="Alvo de triângulos no TRELLIS.2 (mínimo exigido pelo Space: 100000; padrão: 150000).",
    )
    parser.add_argument(
        "--texture-size",
        type=int,
        default=1024,
        help="Resolução da textura no TRELLIS.2 (padrão: 1024).",
    )
    parser.add_argument(
        "--no-rembg",
        action="store_true",
        help="Desativa remoção automática de fundo no Hunyuan3D.",
    )
    parser.add_argument(
        "--hf-token",
        default=None,
        help="Token opcional da Hugging Face (padrão: HF_TOKEN do ambiente ou .env na raiz do projeto).",
    )
    parser.add_argument(
        "--check-spaces",
        action="store_true",
        help="Consulta o status ao vivo dos Spaces gratuitos na API da Hugging Face e sai.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Valida entradas e imprime o plano de execução em JSON sem chamar a GPU remota.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    args.hf_token = load_hf_token(args.hf_token)

    if args.check_spaces:
        statuses = check_spaces_status()
        print(json.dumps({"spaces": statuses}, indent=2, ensure_ascii=False))
        any_running = any(s["stage"] == "RUNNING" for s in statuses)
        return 0 if any_running else 1

    try:
        _validate_image_inputs(args)
    except (ValueError, FileNotFoundError) as exc:
        print(f"ERRO: {exc}", file=sys.stderr)
        return 2

    if not args.out:
        print("ERRO: informe --out <caminho.glb>.", file=sys.stderr)
        return 2

    plan = build_plan(args)
    if args.dry_run:
        print(json.dumps({"dryRun": True, "plan": plan}, indent=2, ensure_ascii=False))
        return 0

    chain = resolve_provider_chain(args.provider, args.fallback)
    errors: list[dict[str, str]] = []

    for provider_name in chain:
        space_id = PROVIDERS[provider_name]["space"]
        print(f"[image-to-3d] Chamando {provider_name} ({space_id})...", flush=True)
        try:
            endpoint, result = _invoke_provider(provider_name, args)
            glb_src = extract_glb_path(result)
            if not glb_src:
                raise RuntimeError(
                    f"Resposta do Space {space_id} não contém caminho .glb: {result!r}"
                )
            _download_or_copy(glb_src, args.out)
            size_bytes = os.path.getsize(args.out)
            meta = {
                "provider": provider_name,
                "space": space_id,
                "endpoint": endpoint,
                "sourceImages": plan["images"],
                "seed": args.seed,
                "shapeOnly": bool(args.shape_only),
                "bytes": size_bytes,
                "output": os.path.abspath(args.out),
                "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            }
            meta_path = f"{args.out}.meta.json"
            with open(meta_path, "w", encoding="utf-8") as f:
                json.dump(meta, f, indent=2, ensure_ascii=False)
            print(f"GENERATED_GLB:{json.dumps(meta, ensure_ascii=False)}")
            return 0
        except Exception as exc:  # noqa: BLE001
            msg = str(exc)
            errors.append({"provider": provider_name, "space": space_id, "error": msg})
            print(f"[image-to-3d] Falha em {provider_name}: {msg}", file=sys.stderr, flush=True)
            if "quota" in msg.lower() or "zerogpu" in msg.lower() or "exceeded" in msg.lower():
                print(
                    "DICA: cota gratuita anônima de ZeroGPU atingida. Crie uma conta gratuita na "
                    "Hugging Face, gere um token de leitura e rode: export HF_TOKEN=hf_...",
                    file=sys.stderr,
                    flush=True,
                )

    print(
        json.dumps({"ok": False, "errors": errors}, indent=2, ensure_ascii=False),
        file=sys.stderr,
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
