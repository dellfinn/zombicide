package pipeline

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"

	"zombicide/floor-pipeline/internal/manifest"
	"zombicide/floor-pipeline/internal/pbr"
	"zombicide/floor-pipeline/internal/webpio"
)

const (
	MaxAllowedSeamDelta        = 12.0
	MaxAllowedSaturation       = 0.28
	MaxCategoryLuminanceSpread = 0.06
	MaxAnchorLuminanceDrift    = 0.05
	MinNormalMeanZ             = 180.0
)

// ValidateOptions configures validation thresholds. Zero values use production defaults (1024 / 512).
type ValidateOptions struct {
	ExpectedResolution      int
	ExpectedDecalResolution int
}

// VariantAudit captures measured on-disk quality metrics for a single variant.
type VariantAudit struct {
	ID                string
	Category          string
	MaterialFamily    string
	MeanLuminance     float64
	MeanSaturation    float64
	AlbedoSeamDelta   float64
	NormalSeamDelta   float64
	RoughnessSeamDiff float64
	NormalMeanZ       float64
}

// DecalAudit captures measured on-disk quality metrics for a single decal.
type DecalAudit struct {
	ID              string
	Width           int
	Height          int
	BorderMaxAlpha  uint8
	OpaqueCoverage  float64
}

// ValidationReport summarizes a full audit of a generated floor texture directory.
type ValidationReport struct {
	Dir             string
	Manifest        *manifest.Manifest
	Variants        []VariantAudit
	Decals          []DecalAudit
	CategorySpreads map[string]float64
	Errors          []string
}

// OK reports whether validation passed with zero errors.
func (r *ValidationReport) OK() bool {
	return len(r.Errors) == 0
}

func resolveAssetPath(dir, publicPath string) (string, error) {
	const prefix = "/textures/floor/"
	if !strings.HasPrefix(publicPath, prefix) {
		return "", fmt.Errorf("public path %q must start with %q", publicPath, prefix)
	}
	rel := strings.TrimPrefix(publicPath, prefix)
	if rel == "" || strings.Contains(rel, "..") {
		return "", fmt.Errorf("invalid relative asset path in %q", publicPath)
	}
	return filepath.Join(dir, filepath.FromSlash(rel)), nil
}

// Validate audits manifest.json and every generated WebP asset in dir against all quality invariants.
func Validate(dir string, opts ValidateOptions) (*ValidationReport, error) {
	if opts.ExpectedResolution == 0 {
		opts.ExpectedResolution = manifest.DefaultResolution
	}
	if opts.ExpectedDecalResolution == 0 {
		opts.ExpectedDecalResolution = manifest.DefaultDecalResolution
	}

	report := &ValidationReport{
		Dir:             dir,
		CategorySpreads: make(map[string]float64),
	}

	manifestPath := filepath.Join(dir, "manifest.json")
	raw, err := os.ReadFile(manifestPath)
	if err != nil {
		return nil, fmt.Errorf("read manifest.json: %w", err)
	}

	var m manifest.Manifest
	if err := json.Unmarshal(raw, &m); err != nil {
		return nil, fmt.Errorf("parse manifest.json: %w", err)
	}
	report.Manifest = &m

	if m.Version != manifest.CurrentVersion {
		report.Errors = append(report.Errors, fmt.Sprintf("manifest version = %d, want %d", m.Version, manifest.CurrentVersion))
	}
	if m.Resolution != opts.ExpectedResolution {
		report.Errors = append(report.Errors, fmt.Sprintf("manifest resolution = %d, want %d", m.Resolution, opts.ExpectedResolution))
	}
	if m.DecalResolution != opts.ExpectedDecalResolution {
		report.Errors = append(report.Errors, fmt.Sprintf("manifest decalResolution = %d, want %d", m.DecalResolution, opts.ExpectedDecalResolution))
	}
	if m.TexelScaleMeters <= 0 {
		report.Errors = append(report.Errors, fmt.Sprintf("manifest texelScaleMeters = %.3f, must be > 0", m.TexelScaleMeters))
	}

	// Build expected catalogs.
	expectedVariants := make(map[string]manifest.VariantSpec)
	anchorByCategory := make(map[string]string)
	for _, s := range manifest.CatalogVariants() {
		expectedVariants[s.ID] = s
		if s.IsCategoryAnchor {
			if _, exists := anchorByCategory[s.Category]; !exists {
				anchorByCategory[s.Category] = s.ID
			}
		}
	}
	expectedDecals := make(map[string]manifest.DecalSpec)
	for _, s := range manifest.CatalogDecals() {
		expectedDecals[s.ID] = s
	}

	seenVariants := make(map[string]bool)
	lumByCategory := make(map[string][]float64)
	lumByID := make(map[string]float64)

	for _, v := range m.Variants {
		if seenVariants[v.ID] {
			report.Errors = append(report.Errors, fmt.Sprintf("duplicate variant id %q", v.ID))
			continue
		}
		seenVariants[v.ID] = true

		spec, ok := expectedVariants[v.ID]
		if !ok {
			report.Errors = append(report.Errors, fmt.Sprintf("unexpected variant id %q", v.ID))
		} else {
			if v.Category != spec.Category {
				report.Errors = append(report.Errors, fmt.Sprintf("variant %s category = %q, want %q", v.ID, v.Category, spec.Category))
			}
			if v.MaterialFamily != spec.MaterialFamily {
				report.Errors = append(report.Errors, fmt.Sprintf("variant %s materialFamily = %q, want %q", v.ID, v.MaterialFamily, spec.MaterialFamily))
			}
		}
		if v.Weight <= 0 {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s weight = %.3f, must be > 0", v.ID, v.Weight))
		}

		albedoPath, err := resolveAssetPath(dir, v.Albedo)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s albedo: %v", v.ID, err))
			continue
		}
		normalPath, err := resolveAssetPath(dir, v.Normal)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s normal: %v", v.ID, err))
			continue
		}
		roughPath, err := resolveAssetPath(dir, v.Roughness)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s roughness: %v", v.ID, err))
			continue
		}

		albedoImg, err := webpio.DecodeWebP(albedoPath)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s decode albedo: %v", v.ID, err))
			continue
		}
		normalImg, err := webpio.DecodeWebP(normalPath)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s decode normal: %v", v.ID, err))
			continue
		}
		roughImg, err := webpio.DecodeWebP(roughPath)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s decode roughness: %v", v.ID, err))
			continue
		}

		for kind, img := range map[string]*struct{ w, h int }{
			"albedo":    {albedoImg.Bounds().Dx(), albedoImg.Bounds().Dy()},
			"normal":    {normalImg.Bounds().Dx(), normalImg.Bounds().Dy()},
			"roughness": {roughImg.Bounds().Dx(), roughImg.Bounds().Dy()},
		} {
			if img.w != opts.ExpectedResolution || img.h != opts.ExpectedResolution {
				report.Errors = append(report.Errors, fmt.Sprintf("variant %s %s size = %dx%d, want %dx%d",
					v.ID, kind, img.w, img.h, opts.ExpectedResolution, opts.ExpectedResolution))
			}
		}

		aMetrics := pbr.MeasureImage(albedoImg)
		nMetrics := pbr.MeasureImage(normalImg)
		rMetrics := pbr.MeasureImage(roughImg)

		if aMetrics.MaxEdgeSeamDelta > MaxAllowedSeamDelta {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s albedo maxEdgeSeamDelta = %.2f > %.2f",
				v.ID, aMetrics.MaxEdgeSeamDelta, MaxAllowedSeamDelta))
		}
		if nMetrics.MaxEdgeSeamDelta > MaxAllowedSeamDelta {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s normal maxEdgeSeamDelta = %.2f > %.2f",
				v.ID, nMetrics.MaxEdgeSeamDelta, MaxAllowedSeamDelta))
		}
		if rMetrics.MaxEdgeSeamDelta > MaxAllowedSeamDelta {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s roughness maxEdgeSeamDelta = %.2f > %.2f",
				v.ID, rMetrics.MaxEdgeSeamDelta, MaxAllowedSeamDelta))
		}
		if aMetrics.MeanSaturation > MaxAllowedSaturation {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s meanSaturation = %.4f > %.2f",
				v.ID, aMetrics.MeanSaturation, MaxAllowedSaturation))
		}
		if nMetrics.MeanNormalZ < MinNormalMeanZ {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s normal meanZ = %.1f < %.1f (invalid tangent normal map)",
				v.ID, nMetrics.MeanNormalZ, MinNormalMeanZ))
		}

		// Verify manifest recorded metrics match measured WebP metrics within rounding tolerance.
		if math.Abs(v.Metrics.MeanLuminance-aMetrics.MeanLuminance) > 0.005 {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s manifest meanLuminance %.4f differs from measured %.4f",
				v.ID, v.Metrics.MeanLuminance, aMetrics.MeanLuminance))
		}
		if math.Abs(v.Metrics.MeanSaturation-aMetrics.MeanSaturation) > 0.005 {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s manifest meanSaturation %.4f differs from measured %.4f",
				v.ID, v.Metrics.MeanSaturation, aMetrics.MeanSaturation))
		}
		if math.Abs(v.Metrics.MaxEdgeSeamDelta-aMetrics.MaxEdgeSeamDelta) > 0.25 {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s manifest maxEdgeSeamDelta %.2f differs from measured %.2f",
				v.ID, v.Metrics.MaxEdgeSeamDelta, aMetrics.MaxEdgeSeamDelta))
		}

		lumByCategory[v.Category] = append(lumByCategory[v.Category], aMetrics.MeanLuminance)
		lumByID[v.ID] = aMetrics.MeanLuminance

		report.Variants = append(report.Variants, VariantAudit{
			ID:                v.ID,
			Category:          v.Category,
			MaterialFamily:    v.MaterialFamily,
			MeanLuminance:     aMetrics.MeanLuminance,
			MeanSaturation:    aMetrics.MeanSaturation,
			AlbedoSeamDelta:   aMetrics.MaxEdgeSeamDelta,
			NormalSeamDelta:   nMetrics.MaxEdgeSeamDelta,
			RoughnessSeamDiff: rMetrics.MaxEdgeSeamDelta,
			NormalMeanZ:       nMetrics.MeanNormalZ,
		})
	}

	for id := range expectedVariants {
		if !seenVariants[id] {
			report.Errors = append(report.Errors, fmt.Sprintf("missing reserved variant id %q", id))
		}
	}

	// Intra-category luminance spread & anchor drift checks.
	for cat, lums := range lumByCategory {
		if len(lums) == 0 {
			continue
		}
		minL, maxL := lums[0], lums[0]
		for _, l := range lums[1:] {
			if l < minL {
				minL = l
			}
			if l > maxL {
				maxL = l
			}
		}
		spread := maxL - minL
		report.CategorySpreads[cat] = spread
		if spread > MaxCategoryLuminanceSpread {
			report.Errors = append(report.Errors, fmt.Sprintf("category %q luminance spread = %.4f > %.2f",
				cat, spread, MaxCategoryLuminanceSpread))
		}
	}

	for _, v := range m.Variants {
		anchorID, hasAnchor := anchorByCategory[v.Category]
		if !hasAnchor {
			continue
		}
		anchorLum, okA := lumByID[anchorID]
		varLum, okV := lumByID[v.ID]
		if okA && okV && math.Abs(varLum-anchorLum) > MaxAnchorLuminanceDrift {
			report.Errors = append(report.Errors, fmt.Sprintf("variant %s luminance %.4f drifts %.4f from category anchor %s (%.4f) > %.2f",
				v.ID, varLum, math.Abs(varLum-anchorLum), anchorID, anchorLum, MaxAnchorLuminanceDrift))
		}
	}

	// Validate decals.
	seenDecals := make(map[string]bool)
	for _, d := range m.Decals {
		if seenDecals[d.ID] {
			report.Errors = append(report.Errors, fmt.Sprintf("duplicate decal id %q", d.ID))
			continue
		}
		seenDecals[d.ID] = true
		if _, ok := expectedDecals[d.ID]; !ok {
			report.Errors = append(report.Errors, fmt.Sprintf("unexpected decal id %q", d.ID))
		}
		if len(d.AllowedCategories) == 0 {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s has empty allowedCategories", d.ID))
		}
		if d.MinScale <= 0 || d.MaxScale < d.MinScale {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s invalid scale range [%.2f, %.2f]", d.ID, d.MinScale, d.MaxScale))
		}
		if d.Opacity <= 0 || d.Opacity > 1.0 {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s invalid opacity %.2f", d.ID, d.Opacity))
		}

		decalPath, err := resolveAssetPath(dir, d.Albedo)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s albedo: %v", d.ID, err))
			continue
		}
		img, err := webpio.DecodeWebP(decalPath)
		if err != nil {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s decode: %v", d.ID, err))
			continue
		}
		w, h := img.Bounds().Dx(), img.Bounds().Dy()
		if w != opts.ExpectedDecalResolution || h != opts.ExpectedDecalResolution {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s size = %dx%d, want %dx%d",
				d.ID, w, h, opts.ExpectedDecalResolution, opts.ExpectedDecalResolution))
		}

		var borderMaxAlpha uint8
		for x := 0; x < w; x++ {
			if a := img.NRGBAAt(x, 0).A; a > borderMaxAlpha {
				borderMaxAlpha = a
			}
			if a := img.NRGBAAt(x, h-1).A; a > borderMaxAlpha {
				borderMaxAlpha = a
			}
		}
		for y := 0; y < h; y++ {
			if a := img.NRGBAAt(0, y).A; a > borderMaxAlpha {
				borderMaxAlpha = a
			}
			if a := img.NRGBAAt(w-1, y).A; a > borderMaxAlpha {
				borderMaxAlpha = a
			}
		}
		if borderMaxAlpha != 0 {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s outer border is not fully transparent (max alpha = %d)", d.ID, borderMaxAlpha))
		}

		nonZero := 0
		for y := 0; y < h; y++ {
			rowOff := y * img.Stride
			for x := 0; x < w; x++ {
				if img.Pix[rowOff+x*4+3] > 0 {
					nonZero++
				}
			}
		}
		coverage := float64(nonZero) / float64(w*h)
		if coverage < 0.01 {
			report.Errors = append(report.Errors, fmt.Sprintf("decal %s visible coverage = %.4f (appears empty)", d.ID, coverage))
		}

		report.Decals = append(report.Decals, DecalAudit{
			ID:             d.ID,
			Width:          w,
			Height:         h,
			BorderMaxAlpha: borderMaxAlpha,
			OpaqueCoverage: coverage,
		})
	}

	for id := range expectedDecals {
		if !seenDecals[id] {
			report.Errors = append(report.Errors, fmt.Sprintf("missing reserved decal id %q", id))
		}
	}

	return report, nil
}
