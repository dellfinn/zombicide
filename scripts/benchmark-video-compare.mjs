/* oxlint-disable max-lines-per-function -- Script de composição lado a lado de vídeos e análise visual SSIM/PSNR via FFmpeg */
/**
 * Gera vídeo comparativo lado a lado (ANTES vs DEPOIS) com tarjas de métricas e
 * calcula fidelidade visual objetiva (SSIM/PSNR + imagem de diferença) entre screenshots.
 *
 * Uso:
 *   node scripts/benchmark-video-compare.mjs \
 *     --before benchmarks/videos/fps60-before.mp4 \
 *     --after benchmarks/videos/fps60-after.mp4 \
 *     --before-json benchmarks/videos/fps60-before.json \
 *     --after-json benchmarks/videos/fps60-after.json \
 *     --out benchmarks/videos/fps60-side-by-side.mp4 \
 *     --metrics-out benchmarks/videos/fps60-visual-metrics.json
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const args = process.argv.slice(2);
const getArg = (flag, fallback = "") => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const beforeVideo = resolve(process.cwd(), getArg("--before"));
const afterVideo = resolve(process.cwd(), getArg("--after"));
const beforeJsonPath = getArg("--before-json")
  ? resolve(process.cwd(), getArg("--before-json"))
  : "";
const afterJsonPath = getArg("--after-json") ? resolve(process.cwd(), getArg("--after-json")) : "";
const outVideo = resolve(process.cwd(), getArg("--out", "benchmarks/videos/side-by-side.mp4"));
const diffImg = getArg("--diff-img") ? resolve(process.cwd(), getArg("--diff-img")) : "";
const metricsOut = getArg("--metrics-out") ? resolve(process.cwd(), getArg("--metrics-out")) : "";

function readJsonSafe(path) {
  if (!path || !existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8"));
}

function buildHeaderLabel(tag, data) {
  if (!data?.frameBenchmarks) return tag;
  const cam = data.frameBenchmarks.camera_active_pan_zoom_2s;
  const rnd = data.frameBenchmarks.gameplay_round_3_turns_1_8s;
  const lights = data.diagnostics?.pointLightsAfterRound ?? "-";
  return `${tag}  |  Cam: ${cam?.fps ?? "-"} FPS (p95 ${cam?.frameTimeMs?.p95 ?? "-"}ms)  |  Rodada: ${rnd?.fps ?? "-"} FPS (max ${rnd?.frameTimeMs?.max ?? "-"}ms)  |  Luzes: ${lights}`;
}

function renderHeaderBannerPng(leftText, rightText, outPngPath) {
  const pyCode = [
    "import sys",
    "from PIL import Image, ImageDraw, ImageFont",
    "left_text, right_text, out_path = sys.argv[1], sys.argv[2], sys.argv[3]",
    "img = Image.new('RGB', (1920, 48), (28, 25, 23))",
    "draw = ImageDraw.Draw(img)",
    "draw.rectangle([0, 44, 959, 47], fill=(245, 158, 11))",
    "draw.rectangle([960, 44, 1919, 47], fill=(16, 185, 129))",
    "draw.line([(960, 0), (960, 48)], fill=(68, 64, 60), width=2)",
    "font = None",
    "for fp in ['/System/Library/Fonts/SFNSMono.ttf', '/System/Library/Fonts/Menlo.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf']:",
    "    try:",
    "        font = ImageFont.truetype(fp, 17)",
    "        break",
    "    except Exception:",
    "        pass",
    "if font is None:",
    "    font = ImageFont.load_default()",
    "draw.text((18, 13), left_text, fill=(251, 191, 36), font=font)",
    "draw.text((978, 13), right_text, fill=(52, 211, 153), font=font)",
    "img.save(out_path)",
  ].join("\n");

  const res = spawnSync("python3", ["-c", pyCode, leftText, rightText, outPngPath], {
    encoding: "utf8",
  });
  return res.status === 0 && existsSync(outPngPath);
}

function computeVisualSimilarity(beforePng, afterPng, outDiffPng) {
  if (!beforePng || !afterPng || !existsSync(beforePng) || !existsSync(afterPng)) {
    return null;
  }
  const ssimRun = spawnSync(
    "ffmpeg",
    ["-i", beforePng, "-i", afterPng, "-lavfi", "ssim;[0:v][1:v]psnr", "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const stderr = ssimRun.stderr ?? "";
  const ssimMatch = stderr.match(/All:([0-9.]+)/);
  const psnrMatch = stderr.match(/average:([0-9.inf]+)/i);
  const ssim = ssimMatch ? Number(ssimMatch[1]) : null;
  const psnr = psnrMatch && psnrMatch[1].toLowerCase() !== "inf" ? Number(psnrMatch[1]) : null;

  if (outDiffPng) {
    mkdirSync(dirname(outDiffPng), { recursive: true });
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        beforePng,
        "-i",
        afterPng,
        "-filter_complex",
        "[0:v][1:v]blend=all_mode=difference,eq=brightness=0.04:contrast=3.5",
        outDiffPng,
      ],
      { stdio: "pipe" },
    );
  }

  return {
    ssim,
    ssimPercent: ssim !== null ? Math.round(ssim * 10000) / 100 : null,
    psnrDb: psnr !== null ? Math.round(psnr * 100) / 100 : null,
    diffImageFile: outDiffPng === "" ? null : outDiffPng,
  };
}

function runCompare() {
  mkdirSync(dirname(outVideo), { recursive: true });
  const beforeData = readJsonSafe(beforeJsonPath);
  const afterData = readJsonSafe(afterJsonPath);

  const leftText = buildHeaderLabel("ANTES", beforeData);
  const rightText = buildHeaderLabel("DEPOIS", afterData);

  const tmpDir = mkdtempSync(join(tmpdir(), "vigilia-compare-"));
  const bannerPng = join(tmpDir, "banner.png");
  try {
    const hasBanner = renderHeaderBannerPng(leftText, rightText, bannerPng);
    if (hasBanner) {
      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-i",
          beforeVideo,
          "-i",
          afterVideo,
          "-loop",
          "1",
          "-i",
          bannerPng,
          "-filter_complex",
          "[0:v]scale=960:540[left];[1:v]scale=960:540[right];[left][right]hstack=inputs=2:shortest=0[body];[2:v][body]vstack=inputs=2:shortest=1[outv]",
          "-map",
          "[outv]",
          "-c:v",
          "libx264",
          "-preset",
          "fast",
          "-crf",
          "20",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          outVideo,
        ],
        { stdio: "pipe" },
      );
    } else {
      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-i",
          beforeVideo,
          "-i",
          afterVideo,
          "-filter_complex",
          "[0:v]scale=960:540[left];[1:v]scale=960:540[right];[left][right]hstack=inputs=2:shortest=0[outv]",
          "-map",
          "[outv]",
          "-c:v",
          "libx264",
          "-preset",
          "fast",
          "-crf",
          "20",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          outVideo,
        ],
        { stdio: "pipe" },
      );
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  const beforePng = beforeData?.screenshotFile ?? "";
  const afterPng = afterData?.screenshotFile ?? "";
  const visualMetrics = computeVisualSimilarity(beforePng, afterPng, diffImg);

  if (metricsOut) {
    mkdirSync(dirname(metricsOut), { recursive: true });
    writeFileSync(
      metricsOut,
      `${JSON.stringify({ sideBySideVideo: outVideo, visualMetrics }, null, 2)}\n`,
      "utf8",
    );
  }

  console.log(
    `[video-compare] OK -> ${outVideo}` +
      (visualMetrics?.ssimPercent !== null && visualMetrics?.ssimPercent !== undefined
        ? ` | SSIM: ${visualMetrics.ssimPercent}% | PSNR: ${visualMetrics.psnrDb ?? "inf"} dB`
        : ""),
  );
}

try {
  runCompare();
} catch (err) {
  console.error("[video-compare] Erro:", err instanceof Error ? err.message : err);
  process.exit(1);
}
