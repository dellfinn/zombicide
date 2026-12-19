package webpio

import (
	"bytes"
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
)

func findBinary(name string) (string, error) {
	if p, err := exec.LookPath(name); err == nil {
		return p, nil
	}
	for _, candidate := range []string{
		filepath.Join("/opt/homebrew/bin", name),
		filepath.Join("/usr/local/bin", name),
	} {
		if st, err := os.Stat(candidate); err == nil && !st.IsDir() {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("required binary %q not found in PATH or /opt/homebrew/bin", name)
}

// EncodeWebP writes an image to a WebP file using cwebp via a temporary PNG.
// Output is deterministic for identical inputs.
func EncodeWebP(img image.Image, outPath string, quality int, lossless bool) error {
	cwebpBin, err := findBinary("cwebp")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
		return fmt.Errorf("mkdir %s: %w", filepath.Dir(outPath), err)
	}

	tmpFile, err := os.CreateTemp(filepath.Dir(outPath), ".floorgen-*.png")
	if err != nil {
		return fmt.Errorf("create temp png: %w", err)
	}
	tmpPath := tmpFile.Name()
	defer os.Remove(tmpPath)

	enc := png.Encoder{CompressionLevel: png.BestSpeed}
	if err := enc.Encode(tmpFile, img); err != nil {
		tmpFile.Close()
		return fmt.Errorf("encode temp png: %w", err)
	}
	if err := tmpFile.Close(); err != nil {
		return fmt.Errorf("close temp png: %w", err)
	}

	args := []string{"-quiet", "-metadata", "none"}
	if lossless {
		args = append(args, "-lossless", "-z", "6")
	} else {
		args = append(args, "-q", strconv.Itoa(quality), "-m", "6")
	}
	args = append(args, tmpPath, "-o", outPath)

	cmd := exec.Command(cwebpBin, args...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("cwebp failed for %s: %w (%s)", outPath, err, stderr.String())
	}
	return nil
}

// DecodeWebP decodes a WebP file into an *image.NRGBA using dwebp.
func DecodeWebP(inPath string) (*image.NRGBA, error) {
	dwebpBin, err := findBinary("dwebp")
	if err != nil {
		return nil, err
	}

	tmpFile, err := os.CreateTemp("", "floorgen-decode-*.png")
	if err != nil {
		return nil, fmt.Errorf("create temp decode png: %w", err)
	}
	tmpPath := tmpFile.Name()
	tmpFile.Close()
	defer os.Remove(tmpPath)

	cmd := exec.Command(dwebpBin, "-quiet", inPath, "-o", tmpPath)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("dwebp failed for %s: %w (%s)", inPath, err, stderr.String())
	}

	f, err := os.Open(tmpPath)
	if err != nil {
		return nil, fmt.Errorf("open decoded png: %w", err)
	}
	defer f.Close()

	decoded, err := png.Decode(f)
	if err != nil {
		return nil, fmt.Errorf("decode png for %s: %w", inPath, err)
	}

	if nrgba, ok := decoded.(*image.NRGBA); ok {
		return nrgba, nil
	}
	b := decoded.Bounds()
	dst := image.NewNRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
	draw.Draw(dst, dst.Bounds(), decoded, b.Min, draw.Src)
	return dst, nil
}
