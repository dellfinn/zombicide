#!/usr/bin/env python3
"""Headless setup script executed on a Google Colab VM via `colab exec`.

Clones Tencent Hunyuan3D-2.1, installs lean Python 3.13 / CUDA 13 dependencies,
applies all 7 compatibility patches validated on Colab Pro, downloads
RealESRGAN_x4plus.pth, and verifies imports.
"""

from __future__ import annotations

import os
import subprocess
import sys
import sysconfig
import urllib.request

REPO_DIR = "/content/Hunyuan3D-2.1"
PIP_PACKAGES = [
    "ninja",
    "pybind11",
    "trimesh",
    "pygltflib",
    "pillow",
    "tqdm",
    "huggingface_hub",
    "xatlas",
    "pymeshlab",
    "rembg",
    "onnxruntime",
    "omegaconf",
    "einops",
    "timm",
    "safetensors",
    "diffusers",
    "transformers",
    "accelerate",
    "scikit-image",
    "opencv-python-headless",
    "imageio",
    "addict",
    "lmdb",
    "spandrel",
    "pytorch-lightning",
    "fast-simplification",
    "mmgp",
]


def _log(msg: str) -> None:
    print(msg, flush=True)


def main() -> None:
    import torch

    _log(f"Python: {sys.version.split()[0]} | PyTorch: {torch.__version__} | CUDA: {torch.version.cuda}")
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA indisponivel neste runtime Colab.")
    props = torch.cuda.get_device_properties(0)
    vram_gb = props.total_memory / (1024**3)
    _log(f"GPU: {props.name} | VRAM: {vram_gb:.2f} GB")

    if not os.path.isdir(REPO_DIR):
        _log("Clonando Tencent-Hunyuan/Hunyuan3D-2.1...")
        subprocess.check_call(
            ["git", "clone", "--depth", "1", "https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1.git", REPO_DIR]
        )

    os.chdir(REPO_DIR)

    _log("Instalando dependencias Python 3.13 / CUDA 13...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", *PIP_PACKAGES])

    import pybind11

    # 1) Compila e instala custom_rasterizer (CUDA) em site-packages (evita namespace shadowing PEP-420)
    import importlib

    sys.modules.pop("custom_rasterizer", None)
    need_rasterizer_build = False
    try:
        import custom_rasterizer as _cr_check
        import custom_rasterizer_kernel  # noqa: F401

        if not callable(getattr(_cr_check, "rasterize", None)):
            need_rasterizer_build = True
    except ImportError:
        need_rasterizer_build = True

    if not need_rasterizer_build:
        _log("custom_rasterizer ja disponivel.")
    else:
        _log("Compilando custom_rasterizer (site-packages)...")
        sys.modules.pop("custom_rasterizer", None)
        subprocess.check_call(
            [sys.executable, "-m", "pip", "install", "-q", ".", "--no-build-isolation", "--no-deps"],
            cwd=os.path.join(REPO_DIR, "hy3dpaint", "custom_rasterizer"),
        )
        importlib.invalidate_caches()

    # 2) Compila mesh_inpaint_processor diretamente com C++17 + pybind11
    renderer_dir = os.path.join(REPO_DIR, "hy3dpaint", "DifferentiableRenderer")
    ext_suffix = sysconfig.get_config_var("EXT_SUFFIX") or ".so"
    inpaint_so = os.path.join(renderer_dir, f"mesh_inpaint_processor{ext_suffix}")
    if not os.path.isfile(inpaint_so):
        _log("Compilando mesh_inpaint_processor (C++17)...")
        subprocess.check_call(
            [
                "c++",
                "-O3",
                "-Wall",
                "-shared",
                "-std=c++17",
                "-fPIC",
                f"-I{sysconfig.get_path('include')}",
                f"-I{pybind11.get_include()}",
                "mesh_inpaint_processor.cpp",
                "-o",
                inpaint_so,
            ],
            cwd=renderer_dir,
        )

    # 3) Torna `import bpy` opcional em mesh_utils.py usando fallback trimesh PBR
    mesh_utils_path = os.path.join(renderer_dir, "mesh_utils.py")
    with open(mesh_utils_path, "r", encoding="utf-8") as fh:
        mu_src = fh.read()
    if "_ZBC_TRIMESH_FALLBACK" not in mu_src:
        mu_src = mu_src.replace(
            "import bpy\n",
            "try:\n    import bpy\nexcept ImportError:\n    bpy = None\n",
            1,
        )
        fallback_fn = (
            "\n# _ZBC_TRIMESH_FALLBACK\n"
            "_zbc_orig_convert_obj_to_glb = convert_obj_to_glb\n"
            "def convert_obj_to_glb(obj_path: str, glb_path: str, shade_type: str = 'SMOOTH', auto_smooth_angle: float = 60, merge_vertices: bool = False) -> bool:\n"
            "    if bpy is not None:\n"
            "        return _zbc_orig_convert_obj_to_glb(obj_path, glb_path, shade_type, auto_smooth_angle, merge_vertices)\n"
            "    import numpy as np\n"
            "    import trimesh\n"
            "    from PIL import Image\n"
            "    base = os.path.splitext(obj_path)[0]\n"
            "    mesh = trimesh.load(obj_path, force='mesh', process=False)\n"
            "    albedo_p, metal_p, rough_p, norm_p = f'{base}.jpg', f'{base}_metallic.jpg', f'{base}_roughness.jpg', f'{base}_normal.jpg'\n"
            "    if os.path.isfile(albedo_p):\n"
            "        kw = {'baseColorTexture': Image.open(albedo_p).convert('RGB')}\n"
            "        if os.path.isfile(metal_p) and os.path.isfile(rough_p):\n"
            "            m = np.array(Image.open(metal_p).convert('L'), dtype=np.uint8)\n"
            "            r = np.array(Image.open(rough_p).convert('L').resize((m.shape[1], m.shape[0])), dtype=np.uint8)\n"
            "            kw['metallicRoughnessTexture'] = Image.fromarray(np.stack([np.full_like(m, 255), r, m], axis=-1))\n"
            "            kw['metallicFactor'] = 1.0\n"
            "            kw['roughnessFactor'] = 1.0\n"
            "        if os.path.isfile(norm_p):\n"
            "            kw['normalTexture'] = Image.open(norm_p).convert('RGB')\n"
            "        uv = getattr(mesh.visual, 'uv', None)\n"
            "        mesh.visual = trimesh.visual.TextureVisuals(uv=uv, material=trimesh.visual.material.PBRMaterial(**kw))\n"
            "    mesh.export(glb_path)\n"
            "    return os.path.isfile(glb_path)\n"
        )
        with open(mesh_utils_path, "w", encoding="utf-8") as fh:
            fh.write(mu_src + fallback_fn)
        _log("Patch mesh_utils.py (trimesh PBR fallback sem bpy) aplicado.")

    # 4) Compatibilidade com transformers 5.x (q/k/v/o_proj do DINOv2)
    pipelines_py = os.path.join(REPO_DIR, "hy3dshape", "hy3dshape", "pipelines.py")
    with open(pipelines_py, "r", encoding="utf-8") as fh:
        pl_src = fh.read()
    if "_ZBC_DINO_KEY_REMAP" not in pl_src:
        target_line = "            conditioner.load_state_dict(ckpt['conditioner'])"
        replacement_block = (
            "            # _ZBC_DINO_KEY_REMAP (transformers 5.x renamed DINOv2 attention projections)\n"
            "            _ck_cond = ckpt['conditioner']\n"
            "            _model_keys = set(conditioner.state_dict().keys())\n"
            "            _remapped = {}\n"
            "            _subs = [('.attention.attention.query.', '.attention.q_proj.'), ('.attention.attention.key.', '.attention.k_proj.'), ('.attention.attention.value.', '.attention.v_proj.'), ('.attention.output.dense.', '.attention.o_proj.')]\n"
            "            for _k, _v in _ck_cond.items():\n"
            "                _nk = _k\n"
            "                if _nk not in _model_keys:\n"
            "                    for _old, _new in _subs:\n"
            "                        if _old in _nk:\n"
            "                            _cand = _nk.replace(_old, _new)\n"
            "                            if _cand in _model_keys:\n"
            "                                _nk = _cand\n"
            "                                break\n"
            "                _remapped[_nk] = _v\n"
            "            conditioner.load_state_dict(_remapped, strict=True)\n"
        )
        if target_line in pl_src:
            pl_src = pl_src.replace(target_line, replacement_block, 1)
            with open(pipelines_py, "w", encoding="utf-8") as fh:
                fh.write(pl_src)
            _log("Patch pipelines.py (DINOv2 transformers 5.x key remap) aplicado.")

    # 5) Real-ESRGAN via spandrel (sem basicsr/realesrgan quebrados no Python 3.13)
    super_py = os.path.join(REPO_DIR, "hy3dpaint", "utils", "image_super_utils.py")
    with open(super_py, "w", encoding="utf-8") as fh:
        fh.write(
            "import numpy as np\n"
            "import torch\n"
            "from PIL import Image\n"
            "from spandrel import ModelLoader\n\n"
            "class imageSuperNet:\n"
            "    def __init__(self, config) -> None:\n"
            "        self.device = 'cuda' if torch.cuda.is_available() else 'cpu'\n"
            "        self.model = ModelLoader().load_from_file(config.realesrgan_ckpt_path).to(self.device).eval()\n"
            "        if self.device == 'cuda':\n"
            "            self.model = self.model.half()\n"
            "    @torch.inference_mode()\n"
            "    def __call__(self, image):\n"
            "        arr = np.array(image.convert('RGB'), dtype=np.float32) / 255.0\n"
            "        t = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0).to(self.device)\n"
            "        if self.device == 'cuda':\n"
            "            t = t.half()\n"
            "        out = self.model(t).clamp(0.0, 1.0)[0].permute(1, 2, 0).float().cpu().numpy()\n"
            "        return Image.fromarray((out * 255.0).round().astype(np.uint8))\n"
        )
    _log("Patch image_super_utils.py (Real-ESRGAN via spandrel) aplicado.")

    # 6) Compatibilidade com diffusers 0.43+ (trust_remote_code=True)
    mv_py = os.path.join(REPO_DIR, "hy3dpaint", "utils", "multiview_utils.py")
    with open(mv_py, "r", encoding="utf-8") as fh:
        mv_src = fh.read()
    if "trust_remote_code=True" not in mv_src:
        mv_src = mv_src.replace(
            "custom_pipeline=custom_pipeline,",
            "custom_pipeline=custom_pipeline, trust_remote_code=True,",
        )
        with open(mv_py, "w", encoding="utf-8") as fh:
            fh.write(mv_src)
        _log("Patch multiview_utils.py (trust_remote_code=True) aplicado.")

    # 7) Compatibilidade com trimesh 5.x (face_count=)
    simp_py = os.path.join(REPO_DIR, "hy3dpaint", "utils", "simplify_mesh_utils.py")
    with open(simp_py, "r", encoding="utf-8") as fh:
        simp_src = fh.read()
    if "simplify_quadric_decimation(target_count)" in simp_src:
        simp_src = simp_src.replace(
            "simplify_quadric_decimation(target_count)",
            "simplify_quadric_decimation(face_count=target_count)",
        )
        with open(simp_py, "w", encoding="utf-8") as fh:
            fh.write(simp_src)
        _log("Patch simplify_mesh_utils.py (face_count=) aplicado.")

    # Checkpoint Real-ESRGAN
    ckpt_dir = os.path.join(REPO_DIR, "hy3dpaint", "ckpt")
    os.makedirs(ckpt_dir, exist_ok=True)
    ckpt_path = os.path.join(ckpt_dir, "RealESRGAN_x4plus.pth")
    if not os.path.isfile(ckpt_path):
        _log("Baixando RealESRGAN_x4plus.pth...")
        urllib.request.urlretrieve(
            "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth",
            ckpt_path,
        )

    # Append (nao insert(0)) para que site-packages tenha prioridade sobre hy3dpaint/custom_rasterizer/
    for p in (
        REPO_DIR,
        os.path.join(REPO_DIR, "hy3dshape"),
        os.path.join(REPO_DIR, "hy3dpaint"),
        renderer_dir,
    ):
        if p not in sys.path:
            sys.path.append(p)

    try:
        from torchvision_fix import apply_fix

        apply_fix()
        _log("torchvision_fix aplicado.")
    except Exception as exc:
        _log(f"Aviso torchvision_fix: {exc}")

    sys.modules.pop("custom_rasterizer", None)
    importlib.invalidate_caches()
    import custom_rasterizer
    import custom_rasterizer_kernel  # noqa: F401

    assert callable(getattr(custom_rasterizer, "rasterize", None)), (
        f"custom_rasterizer shadowed or incomplete: {getattr(custom_rasterizer, '__file__', custom_rasterizer)}"
    )
    _log(f"custom_rasterizer OK: {custom_rasterizer.__file__}")

    import mesh_inpaint_processor  # noqa: F401
    from hy3dshape.pipelines import Hunyuan3DDiTFlowMatchingPipeline  # noqa: F401
    from textureGenPipeline import Hunyuan3DPaintConfig, Hunyuan3DPaintPipeline  # noqa: F401

    _log("COLAB_SETUP_OK")


if __name__ == "__main__":
    main()
