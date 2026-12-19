package pipeline

import (
	"crypto/sha256"
	"encoding/hex"
	"io/fs"
	"os"
	"path/filepath"
	"testing"

	"zombicide/floor-pipeline/internal/manifest"
)

func hashDirectory(t *testing.T, root string) map[string]string {
	t.Helper()
	hashes := make(map[string]string)
	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(data)
		hashes[filepath.ToSlash(rel)] = hex.EncodeToString(sum[:])
		return nil
	})
	if err != nil {
		t.Fatalf("walk %s: %v", root, err)
	}
	return hashes
}

func TestGenerateDeterminismAndValidation(t *testing.T) {
	dirA := filepath.Join(t.TempDir(), "runA")
	dirB := filepath.Join(t.TempDir(), "runB")

	optsA := GenerateOptions{OutDir: dirA, Seed: 20261219, Size: 512, DecalSize: 256}
	optsB := GenerateOptions{OutDir: dirB, Seed: 20261219, Size: 512, DecalSize: 256}

	if _, err := Generate(optsA); err != nil {
		t.Fatalf("Generate runA failed: %v", err)
	}
	if _, err := Generate(optsB); err != nil {
		t.Fatalf("Generate runB failed: %v", err)
	}

	hashesA := hashDirectory(t, dirA)
	hashesB := hashDirectory(t, dirB)

	// 12 variants * 3 maps + 6 decals + 1 manifest.json = 43 files.
	if len(hashesA) != 43 {
		t.Fatalf("expected 43 generated files, got %d", len(hashesA))
	}
	if len(hashesA) != len(hashesB) {
		t.Fatalf("file count mismatch between deterministic runs: %d vs %d", len(hashesA), len(hashesB))
	}
	for rel, sumA := range hashesA {
		sumB, ok := hashesB[rel]
		if !ok {
			t.Fatalf("missing file %q in second run", rel)
		}
		if sumA != sumB {
			t.Errorf("non-deterministic output for %s: %s != %s", rel, sumA, sumB)
		}
	}

	report, err := Validate(dirA, ValidateOptions{
		ExpectedResolution:      512,
		ExpectedDecalResolution: 256,
	})
	if err != nil {
		t.Fatalf("Validate failed unexpectedly: %v", err)
	}
	if !report.OK() {
		t.Fatalf("Validate reported errors on freshly generated dir: %v", report.Errors)
	}

	// Negative test: deleting one asset must fail validation.
	if err := os.Remove(filepath.Join(dirB, "street_cobble_dry_albedo.webp")); err != nil {
		t.Fatalf("remove test file: %v", err)
	}
	brokenReport, err := Validate(dirB, ValidateOptions{
		ExpectedResolution:      512,
		ExpectedDecalResolution: 256,
	})
	if err != nil {
		t.Fatalf("Validate returned hard error instead of report: %v", err)
	}
	if brokenReport.OK() {
		t.Fatalf("expected Validate to fail when an asset is missing")
	}
}

func TestProductionFloorAssetsValid(t *testing.T) {
	prodDir := filepath.Clean(filepath.Join("..", "..", "..", "..", "apps", "web", "public", "textures", "floor"))
	if _, err := os.Stat(filepath.Join(prodDir, "manifest.json")); os.IsNotExist(err) {
		t.Skipf("production assets not yet generated at %s", prodDir)
	}

	report, err := Validate(prodDir, ValidateOptions{
		ExpectedResolution:      manifest.DefaultResolution,
		ExpectedDecalResolution: manifest.DefaultDecalResolution,
	})
	if err != nil {
		t.Fatalf("Validate production dir error: %v", err)
	}
	if !report.OK() {
		t.Fatalf("production floor assets failed validation: %v", report.Errors)
	}
}
