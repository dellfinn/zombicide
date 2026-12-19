package pbr

import (
	"math"
	"testing"

	"zombicide/floor-pipeline/internal/manifest"
)

func TestFlatHeightToNeutralNormal(t *testing.T) {
	const size = 16
	flat := make([]float64, size*size)
	for i := range flat {
		flat[i] = 0.5
	}
	normal := HeightToNormal(flat, size, size, 2.5)
	c := normal.NRGBAAt(8, 8)
	// Neutral tangent-space normal is #8080FF (128, 128, 255).
	if c.R != 128 || c.G != 128 || c.B != 255 || c.A != 255 {
		t.Fatalf("flat normal pixel = (%d,%d,%d,%d), want (128,128,255,255)", c.R, c.G, c.B, c.A)
	}
}

func TestAllVariantsSeamlessAndNormalized(t *testing.T) {
	const size = 512
	const seed uint64 = 20261219

	specs := manifest.CatalogVariants()
	if len(specs) != 12 {
		t.Fatalf("expected 12 reserved variants, got %d", len(specs))
	}

	lumByCat := make(map[string][]float64)
	anchorLum := make(map[string]float64)

	for _, spec := range specs {
		tiles, err := GenerateVariant(spec, size, seed)
		if err != nil {
			t.Fatalf("GenerateVariant(%s) error: %v", spec.ID, err)
		}

		aM := MeasureImage(tiles.Albedo)
		nM := MeasureImage(tiles.Normal)
		rM := MeasureImage(tiles.Roughness)

		if aM.MaxEdgeSeamDelta > 12.0 {
			t.Errorf("%s albedo maxEdgeSeamDelta = %.2f > 12.0", spec.ID, aM.MaxEdgeSeamDelta)
		}
		if nM.MaxEdgeSeamDelta > 12.0 {
			t.Errorf("%s normal maxEdgeSeamDelta = %.2f > 12.0", spec.ID, nM.MaxEdgeSeamDelta)
		}
		if rM.MaxEdgeSeamDelta > 12.0 {
			t.Errorf("%s roughness maxEdgeSeamDelta = %.2f > 12.0", spec.ID, rM.MaxEdgeSeamDelta)
		}
		if aM.MeanSaturation > 0.28 {
			t.Errorf("%s meanSaturation = %.4f > 0.28", spec.ID, aM.MeanSaturation)
		}
		if nM.MeanNormalZ < 180.0 {
			t.Errorf("%s normal meanZ = %.1f < 180.0", spec.ID, nM.MeanNormalZ)
		}

		lumByCat[spec.Category] = append(lumByCat[spec.Category], aM.MeanLuminance)
		if spec.IsCategoryAnchor {
			if _, exists := anchorLum[spec.Category]; !exists {
				anchorLum[spec.Category] = aM.MeanLuminance
			}
		}
	}

	for cat, lums := range lumByCat {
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
		if spread > 0.06 {
			t.Errorf("category %q luminance spread = %.4f > 0.06", cat, spread)
		}
		if aLum, ok := anchorLum[cat]; ok {
			for _, l := range lums {
				if math.Abs(l-aLum) > 0.05 {
					t.Errorf("category %q variant luminance %.4f drifts > 0.05 from anchor %.4f", cat, l, aLum)
				}
			}
		}
	}
}

func TestAllDecalsTransparentBorders(t *testing.T) {
	const size = 128
	const seed uint64 = 20261219

	decals := manifest.CatalogDecals()
	if len(decals) != 6 {
		t.Fatalf("expected 6 reserved decals, got %d", len(decals))
	}

	for _, spec := range decals {
		img, err := GenerateDecal(spec, size, seed)
		if err != nil {
			t.Fatalf("GenerateDecal(%s) error: %v", spec.ID, err)
		}
		if img.Bounds().Dx() != size || img.Bounds().Dy() != size {
			t.Fatalf("%s size = %dx%d, want %dx%d", spec.ID, img.Bounds().Dx(), img.Bounds().Dy(), size, size)
		}

		// Verify all outer border pixels including the 4 corners have alpha == 0.
		for x := 0; x < size; x++ {
			if a := img.NRGBAAt(x, 0).A; a != 0 {
				t.Errorf("%s top border (%d,0) alpha = %d, want 0", spec.ID, x, a)
				break
			}
			if a := img.NRGBAAt(x, size-1).A; a != 0 {
				t.Errorf("%s bottom border (%d,%d) alpha = %d, want 0", spec.ID, x, size-1, a)
				break
			}
		}
		for y := 0; y < size; y++ {
			if a := img.NRGBAAt(0, y).A; a != 0 {
				t.Errorf("%s left border (0,%d) alpha = %d, want 0", spec.ID, y, a)
				break
			}
			if a := img.NRGBAAt(size-1, y).A; a != 0 {
				t.Errorf("%s right border (%d,%d) alpha = %d, want 0", spec.ID, size-1, y, a)
				break
			}
		}

		nonZero := 0
		for y := 0; y < size; y++ {
			for x := 0; x < size; x++ {
				if img.NRGBAAt(x, y).A > 0 {
					nonZero++
				}
			}
		}
		if nonZero < (size*size)/50 {
			t.Errorf("%s has too few visible pixels (%d)", spec.ID, nonZero)
		}
	}
}
