package pipeline

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"

	"zombicide/floor-pipeline/internal/manifest"
	"zombicide/floor-pipeline/internal/pbr"
	"zombicide/floor-pipeline/internal/webpio"
)

// GenerateOptions controls deterministic PBR floor texture generation.
type GenerateOptions struct {
	OutDir    string
	Seed      uint64
	Size      int
	DecalSize int
}

func roundMetric(v float64, places int) float64 {
	pow := math.Pow(10, float64(places))
	return math.Round(v*pow) / pow
}

// Generate synthesizes all 12 PBR floor variants (36 WebP files), 6 alpha decals (6 WebP files),
// and writes the canonical manifest.json into opts.OutDir.
func Generate(opts GenerateOptions) (*manifest.Manifest, error) {
	if opts.OutDir == "" {
		return nil, fmt.Errorf("output directory is required")
	}
	if opts.Size <= 0 {
		opts.Size = manifest.DefaultResolution
	}
	if opts.DecalSize <= 0 {
		opts.DecalSize = manifest.DefaultDecalResolution
	}

	if err := os.MkdirAll(opts.OutDir, 0o755); err != nil {
		return nil, fmt.Errorf("create output directory: %w", err)
	}
	decalsDir := filepath.Join(opts.OutDir, "decals")
	if err := os.MkdirAll(decalsDir, 0o755); err != nil {
		return nil, fmt.Errorf("create decals directory: %w", err)
	}

	variantSpecs := manifest.CatalogVariants()
	decalSpecs := manifest.CatalogDecals()

	m := &manifest.Manifest{
		Version:          manifest.CurrentVersion,
		Resolution:       opts.Size,
		DecalResolution:  opts.DecalSize,
		TexelScaleMeters: manifest.DefaultTexelScaleMeters,
		Variants:         make([]manifest.VariantEntry, 0, len(variantSpecs)),
		Decals:           make([]manifest.DecalEntry, 0, len(decalSpecs)),
	}

	for _, spec := range variantSpecs {
		tiles, err := pbr.GenerateVariant(spec, opts.Size, opts.Seed)
		if err != nil {
			return nil, fmt.Errorf("generate variant %s: %w", spec.ID, err)
		}

		albedoName := spec.ID + "_albedo.webp"
		normalName := spec.ID + "_normal.webp"
		roughName := spec.ID + "_roughness.webp"

		albedoPath := filepath.Join(opts.OutDir, albedoName)
		normalPath := filepath.Join(opts.OutDir, normalName)
		roughPath := filepath.Join(opts.OutDir, roughName)

		if err := webpio.EncodeWebP(tiles.Albedo, albedoPath, 88, false); err != nil {
			return nil, fmt.Errorf("encode %s: %w", albedoName, err)
		}
		// Lossless WebP preserves tangent-space normal precision without YUV chroma artifacts.
		if err := webpio.EncodeWebP(tiles.Normal, normalPath, 92, true); err != nil {
			return nil, fmt.Errorf("encode %s: %w", normalName, err)
		}
		if err := webpio.EncodeWebP(tiles.Roughness, roughPath, 88, false); err != nil {
			return nil, fmt.Errorf("encode %s: %w", roughName, err)
		}

		// Measure metrics directly from the exported WebP so manifest.json matches on-disk assets.
		decodedAlbedo, err := webpio.DecodeWebP(albedoPath)
		if err != nil {
			return nil, fmt.Errorf("verify decode %s: %w", albedoName, err)
		}
		measured := pbr.MeasureImage(decodedAlbedo)

		m.Variants = append(m.Variants, manifest.VariantEntry{
			ID:             spec.ID,
			Category:       spec.Category,
			MaterialFamily: spec.MaterialFamily,
			Weight:         spec.Weight,
			AllowMirror:    spec.AllowMirror,
			Albedo:         "/textures/floor/" + albedoName,
			Normal:         "/textures/floor/" + normalName,
			Roughness:      "/textures/floor/" + roughName,
			Metrics: manifest.VariantMetrics{
				MeanLuminance:    roundMetric(measured.MeanLuminance, 4),
				MeanSaturation:   roundMetric(measured.MeanSaturation, 4),
				MaxEdgeSeamDelta: roundMetric(measured.MaxEdgeSeamDelta, 2),
			},
		})
	}

	for _, spec := range decalSpecs {
		decalImg, err := pbr.GenerateDecal(spec, opts.DecalSize, opts.Seed)
		if err != nil {
			return nil, fmt.Errorf("generate decal %s: %w", spec.ID, err)
		}
		decalName := spec.ID + ".webp"
		decalPath := filepath.Join(decalsDir, decalName)
		// Lossless WebP preserves strict alpha==0 on the outer border without compression haloing.
		if err := webpio.EncodeWebP(decalImg, decalPath, 90, true); err != nil {
			return nil, fmt.Errorf("encode decal %s: %w", decalName, err)
		}

		m.Decals = append(m.Decals, manifest.DecalEntry{
			ID:                spec.ID,
			AllowedCategories: spec.AllowedCategories,
			Albedo:            "/textures/floor/decals/" + decalName,
			MinScale:          spec.MinScale,
			MaxScale:          spec.MaxScale,
			Opacity:           spec.Opacity,
		})
	}

	manifestBytes, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return nil, fmt.Errorf("marshal manifest: %w", err)
	}
	manifestBytes = append(manifestBytes, '\n')

	manifestPath := filepath.Join(opts.OutDir, "manifest.json")
	if err := os.WriteFile(manifestPath, manifestBytes, 0o644); err != nil {
		return nil, fmt.Errorf("write manifest.json: %w", err)
	}

	return m, nil
}
