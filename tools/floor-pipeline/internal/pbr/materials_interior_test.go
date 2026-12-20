package pbr

import (
	"bytes"
	"math"
	"testing"

	"zombicide/floor-pipeline/internal/manifest"
)

func findInteriorSpec(t *testing.T, id string) manifest.VariantSpec {
	t.Helper()
	for _, spec := range manifest.CatalogVariants() {
		if spec.ID == id {
			return spec
		}
	}
	t.Fatalf("variant spec %q not found in catalog", id)
	return manifest.VariantSpec{}
}

func TestInteriorVariantsSeamlessAndMetrics(t *testing.T) {
	const size = 512
	const seed uint64 = 20261219

	interiorIDs := []string{
		"building_wood_dark",
		"building_wood_worn",
		"building_stone_flagstone",
		"vault_carved_slate",
	}

	var buildingLums []float64

	for _, id := range interiorIDs {
		spec := findInteriorSpec(t, id)
		tiles, err := GenerateVariant(spec, size, seed)
		if err != nil {
			t.Fatalf("GenerateVariant(%s) error: %v", id, err)
		}

		// Determinism check against a second identical run.
		tiles2, err := GenerateVariant(spec, size, seed)
		if err != nil {
			t.Fatalf("second GenerateVariant(%s) error: %v", id, err)
		}
		if !bytes.Equal(tiles.Albedo.Pix, tiles2.Albedo.Pix) ||
			!bytes.Equal(tiles.Normal.Pix, tiles2.Normal.Pix) ||
			!bytes.Equal(tiles.Roughness.Pix, tiles2.Roughness.Pix) {
			t.Errorf("%s is not deterministic across repeated runs", id)
		}

		aM := MeasureImage(tiles.Albedo)
		nM := MeasureImage(tiles.Normal)
		rM := MeasureImage(tiles.Roughness)

		if aM.MaxEdgeSeamDelta > 12.0 {
			t.Errorf("%s albedo maxEdgeSeamDelta = %.2f > 12.0", id, aM.MaxEdgeSeamDelta)
		}
		if nM.MaxEdgeSeamDelta > 12.0 {
			t.Errorf("%s normal maxEdgeSeamDelta = %.2f > 12.0", id, nM.MaxEdgeSeamDelta)
		}
		if rM.MaxEdgeSeamDelta > 12.0 {
			t.Errorf("%s roughness maxEdgeSeamDelta = %.2f > 12.0", id, rM.MaxEdgeSeamDelta)
		}
		if aM.MeanSaturation > 0.28 {
			t.Errorf("%s meanSaturation = %.4f > 0.28", id, aM.MeanSaturation)
		}
		if nM.MeanNormalZ < 180.0 {
			t.Errorf("%s normal meanZ = %.1f < 180.0", id, nM.MeanNormalZ)
		}

		if spec.Category == "building" {
			buildingLums = append(buildingLums, aM.MeanLuminance)
		}
	}

	minL, maxL := buildingLums[0], buildingLums[0]
	for _, l := range buildingLums[1:] {
		if l < minL {
			minL = l
		}
		if l > maxL {
			maxL = l
		}
	}
	if spread := maxL - minL; spread > 0.06 {
		t.Errorf("building interior luminance spread = %.4f > 0.06", spread)
	}
}

func TestBuildingWoodDarkHasMetallicNailsAndPlankContrast(t *testing.T) {
	const size = 512
	const seed uint64 = 20261219

	spec := findInteriorSpec(t, "building_wood_dark")
	tiles, err := GenerateVariant(spec, size, seed)
	if err != nil {
		t.Fatalf("GenerateVariant(building_wood_dark) error: %v", err)
	}

	// Verify metallic nail heads produce low-roughness islands while matte wood dominates.
	metallicPixels := 0
	var roughSum float64
	total := size * size
	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			rv := float64(tiles.Roughness.NRGBAAt(x, y).R) / 255.0
			roughSum += rv
			if rv < 0.50 {
				metallicPixels++
			}
		}
	}
	meanRough := roughSum / float64(total)
	if metallicPixels < 60 {
		t.Errorf("building_wood_dark expected metallic nail pixels (roughness < 0.50), got %d", metallicPixels)
	}
	if meanRough < 0.65 {
		t.Errorf("building_wood_dark mean roughness = %.3f, expected matte wood >= 0.65", meanRough)
	}

	// Verify readable tonal contrast across plank rows.
	const rows = 8
	rowBand := size / rows
	rowMeans := make([]float64, rows)
	var allMean float64
	for r := 0; r < rows; r++ {
		var sum float64
		count := 0
		y0 := r*rowBand + rowBand/4
		y1 := r*rowBand + (3*rowBand)/4
		for y := y0; y < y1; y++ {
			for x := 0; x < size; x++ {
				c := tiles.Albedo.NRGBAAt(x, y)
				sum += Luminance(float64(c.R)/255.0, float64(c.G)/255.0, float64(c.B)/255.0)
				count++
			}
		}
		rowMeans[r] = sum / float64(count)
		allMean += rowMeans[r]
	}
	allMean /= float64(rows)
	var variance float64
	for _, m := range rowMeans {
		d := m - allMean
		variance += d * d
	}
	stdDev := math.Sqrt(variance / float64(rows))
	if stdDev < 0.008 {
		t.Errorf("building_wood_dark inter-plank luminance stdDev = %.4f, expected >= 0.008 for readable contrast", stdDev)
	}
}

func TestBuildingWoodWornHasWarmUmberAndStrawWisps(t *testing.T) {
	const size = 512
	const seed uint64 = 20261219

	spec := findInteriorSpec(t, "building_wood_worn")
	tiles, err := GenerateVariant(spec, size, seed)
	if err != nil {
		t.Fatalf("GenerateVariant(building_wood_worn) error: %v", err)
	}

	var sumR, sumG, sumB float64
	strawLikePixels := 0
	total := size * size
	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			c := tiles.Albedo.NRGBAAt(x, y)
			r := float64(c.R) / 255.0
			g := float64(c.G) / 255.0
			b := float64(c.B) / 255.0
			sumR += r
			sumG += g
			sumB += b

			rv := float64(tiles.Roughness.NRGBAAt(x, y).R) / 255.0
			lum := Luminance(r, g, b)
			if lum > 0.34 && r > g && g > b && (r-b) > 0.08 && rv > 0.84 {
				strawLikePixels++
			}
		}
	}
	meanR := sumR / float64(total)
	meanG := sumG / float64(total)
	meanB := sumB / float64(total)
	if !(meanR > meanG && meanG > meanB && (meanR-meanB) >= 0.04) {
		t.Errorf("building_wood_worn expected warm umber balance (R>G>B, R-B>=0.04), got R=%.3f G=%.3f B=%.3f", meanR, meanG, meanB)
	}
	if strawLikePixels < 150 {
		t.Errorf("building_wood_worn expected sparse dry straw wisp pixels, got %d", strawLikePixels)
	}
}

func TestBuildingStoneFlagstoneAshlarCoverageAndRelief(t *testing.T) {
	// Verify the periodic 8x8 Ashlar layout tiles all 64 cells with zero overlap or gaps.
	var grid [8][8]int
	for _, r := range flagstoneAshlarLayout {
		for dy := 0; dy < r.h; dy++ {
			for dx := 0; dx < r.w; dx++ {
				x := r.x + dx
				y := r.y + dy
				if x < 0 || x >= 8 || y < 0 || y >= 8 {
					t.Fatalf("ashlar rect %+v out of 8x8 bounds", r)
				}
				grid[y][x]++
			}
		}
	}
	for y := 0; y < 8; y++ {
		for x := 0; x < 8; x++ {
			if grid[y][x] != 1 {
				t.Fatalf("ashlar grid cell (%d,%d) covered %d times, want 1", x, y, grid[y][x])
			}
		}
	}

	const size = 512
	const seed uint64 = 20261219
	spec := findInteriorSpec(t, "building_stone_flagstone")
	tiles, err := GenerateVariant(spec, size, seed)
	if err != nil {
		t.Fatalf("GenerateVariant(building_stone_flagstone) error: %v", err)
	}

	// Verify crisp mortar grooves show up as clear tangent-space normal deflections.
	slopedPixels := 0
	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			n := tiles.Normal.NRGBAAt(x, y)
			dx := math.Abs(float64(n.R) - 128.0)
			dy := math.Abs(float64(n.G) - 128.0)
			if dx > 18.0 || dy > 18.0 {
				slopedPixels++
			}
		}
	}
	slopeFraction := float64(slopedPixels) / float64(size*size)
	if slopeFraction < 0.05 {
		t.Errorf("building_stone_flagstone sloped normal fraction = %.4f, expected >= 0.05 for crisp mortar relief", slopeFraction)
	}
}

func TestVaultCarvedSlateHasBrickBorderAndGothicCarving(t *testing.T) {
	const size = 512
	const seed uint64 = 20261219

	spec := findInteriorSpec(t, "vault_carved_slate")
	tiles, err := GenerateVariant(spec, size, seed)
	if err != nil {
		t.Fatalf("GenerateVariant(vault_carved_slate) error: %v", err)
	}

	// Compare border warmth (aged red-brown brick frame) vs. interior coolness (dark gothic slate).
	var borderR, borderB, centerR, centerB float64
	var borderN, centerN, carvedInteriorSlopes int
	borderPx := int(math.Floor(float64(size) * 0.045))
	innerLo := int(math.Floor(float64(size) * 0.12))
	innerHi := int(math.Ceil(float64(size) * 0.88))

	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			c := tiles.Albedo.NRGBAAt(x, y)
			r := float64(c.R) / 255.0
			b := float64(c.B) / 255.0

			inBorder := x < borderPx || x >= size-borderPx || y < borderPx || y >= size-borderPx
			inCenter := x >= innerLo && x < innerHi && y >= innerLo && y < innerHi

			if inBorder {
				borderR += r
				borderB += b
				borderN++
			}
			if inCenter {
				centerR += r
				centerB += b
				centerN++
				n := tiles.Normal.NRGBAAt(x, y)
				if math.Abs(float64(n.R)-128.0) > 16.0 || math.Abs(float64(n.G)-128.0) > 16.0 {
					carvedInteriorSlopes++
				}
			}
		}
	}

	borderWarmth := (borderR - borderB) / float64(borderN)
	centerWarmth := (centerR - centerB) / float64(centerN)
	if borderWarmth <= centerWarmth+0.035 {
		t.Errorf("vault_carved_slate expected warmer red-brown brick border (R-B=%.4f) than slate center (R-B=%.4f)", borderWarmth, centerWarmth)
	}

	carvedFrac := float64(carvedInteriorSlopes) / float64(centerN)
	if carvedFrac < 0.08 {
		t.Errorf("vault_carved_slate carved interior normal slope fraction = %.4f, expected >= 0.08", carvedFrac)
	}
}
