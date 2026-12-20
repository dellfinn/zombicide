package pbr

import (
	"bytes"
	"image"
	"testing"
)

func TestRoadCatalogReservedIDs(t *testing.T) {
	specs := RoadCatalog()
	wantIDs := []string{
		"road_cobble_straight",
		"road_cobble_curve",
		"road_cobble_tee",
		"road_cobble_cross",
		"road_cobble_to_dirt",
		"road_cobble_moss_alley",
	}
	if len(specs) != len(wantIDs) {
		t.Fatalf("RoadCatalog() length = %d, want %d", len(specs), len(wantIDs))
	}
	for i, want := range wantIDs {
		if specs[i].ID != want {
			t.Errorf("RoadCatalog()[%d].ID = %q, want %q", i, specs[i].ID, want)
		}
	}
}

func TestRoadVariantsPaletteNormalAndContinuity(t *testing.T) {
	const size = 256
	const seed uint64 = 20261220

	specs := RoadCatalog()
	tilesByID := make(map[string]*TileSet, len(specs))

	for _, spec := range specs {
		tiles, err := GenerateRoadVariant(spec, size, seed)
		if err != nil {
			t.Fatalf("GenerateRoadVariant(%s) error: %v", spec.ID, err)
		}
		tilesByID[spec.ID] = tiles

		aM := MeasureImage(tiles.Albedo)
		nM := MeasureImage(tiles.Normal)

		if aM.MeanLuminance < RoadMinLuminance || aM.MeanLuminance > RoadMaxLuminance {
			t.Errorf("%s meanLuminance = %.4f outside [%.2f, %.2f]",
				spec.ID, aM.MeanLuminance, RoadMinLuminance, RoadMaxLuminance)
		}
		if aM.MeanSaturation > RoadMaxSaturation {
			t.Errorf("%s meanSaturation = %.4f > %.2f",
				spec.ID, aM.MeanSaturation, RoadMaxSaturation)
		}
		if nM.MeanNormalZ < RoadMinNormalZ {
			t.Errorf("%s normal meanZ = %.1f < %.1f",
				spec.ID, nM.MeanNormalZ, RoadMinNormalZ)
		}
	}

	// Verify edge continuity across all required compatible road connections.
	type connection struct {
		name  string
		idA   string
		edgeA RoadEdge
		idB   string
		edgeB RoadEdge
	}
	connections := []connection{
		// road_cobble_straight N <-> S
		{"straight S <-> straight N", "road_cobble_straight", EdgeSouth, "road_cobble_straight", EdgeNorth},
		// road_cobble_curve E <-> S with straight / tee / cross
		{"curve S <-> straight N", "road_cobble_curve", EdgeSouth, "road_cobble_straight", EdgeNorth},
		{"curve E <-> tee W", "road_cobble_curve", EdgeEast, "road_cobble_tee", EdgeWest},
		{"curve E <-> cross W", "road_cobble_curve", EdgeEast, "road_cobble_cross", EdgeWest},
		// road_cobble_cross in all 4 directions
		{"cross N <-> straight S", "road_cobble_cross", EdgeNorth, "road_cobble_straight", EdgeSouth},
		{"cross S <-> straight N", "road_cobble_cross", EdgeSouth, "road_cobble_straight", EdgeNorth},
		{"cross E <-> tee W", "road_cobble_cross", EdgeEast, "road_cobble_tee", EdgeWest},
		{"cross W <-> tee E", "road_cobble_cross", EdgeWest, "road_cobble_tee", EdgeEast},
		{"cross S <-> cross N", "road_cobble_cross", EdgeSouth, "road_cobble_cross", EdgeNorth},
		{"cross E <-> cross W", "road_cobble_cross", EdgeEast, "road_cobble_cross", EdgeWest},
		// road_cobble_to_dirt North <-> straight South
		{"straight S <-> to_dirt N", "road_cobble_straight", EdgeSouth, "road_cobble_to_dirt", EdgeNorth},
		// road_cobble_moss_alley N <-> S and with straight
		{"moss_alley S <-> moss_alley N", "road_cobble_moss_alley", EdgeSouth, "road_cobble_moss_alley", EdgeNorth},
		{"moss_alley S <-> straight N", "road_cobble_moss_alley", EdgeSouth, "road_cobble_straight", EdgeNorth},
	}

	const maxEdgeDelta = 12.0
	for _, conn := range connections {
		a := tilesByID[conn.idA].Albedo
		b := tilesByID[conn.idB].Albedo
		delta := MeasureEdgeDelta(a, conn.edgeA, b, conn.edgeB, false)
		if delta > maxEdgeDelta {
			t.Errorf("connection %s albedo edge delta = %.2f > %.1f", conn.name, delta, maxEdgeDelta)
		}
	}
}

func TestRoadVariantDistinctFeatures(t *testing.T) {
	const size = 256
	const seed uint64 = 20261220

	// 1. road_cobble_cross: central cast-iron grate at (0.5, 0.5) has darker drainage slots
	// and lower roughness on iron bars than average cobblestone pavement.
	crossSpec, _ := LookupRoadVariant("road_cobble_cross")
	crossTiles, err := GenerateRoadVariant(crossSpec, size, seed)
	if err != nil {
		t.Fatalf("GenerateRoadVariant(cross) error: %v", err)
	}
	centerMinLum := 1.0
	centerMinRough := uint8(255)
	for y := size/2 - 18; y <= size/2+18; y++ {
		for x := size/2 - 18; x <= size/2+18; x++ {
			c := crossTiles.Albedo.NRGBAAt(x, y)
			lum := Luminance(float64(c.R)/255.0, float64(c.G)/255.0, float64(c.B)/255.0)
			if lum < centerMinLum {
				centerMinLum = lum
			}
			r := crossTiles.Roughness.NRGBAAt(x, y).R
			if r < centerMinRough {
				centerMinRough = r
			}
		}
	}
	if centerMinLum > 0.12 {
		t.Errorf("road_cobble_cross central grate min luminance = %.3f, expected dark drainage slots <= 0.12", centerMinLum)
	}
	if centerMinRough > 165 {
		t.Errorf("road_cobble_cross central iron grate min roughness = %d, expected metallic/iron <= 165", centerMinRough)
	}

	// 2. road_cobble_to_dirt: puddles in South half (v > 0.55) have noticeably lower roughness than dry dirt.
	dirtSpec, _ := LookupRoadVariant("road_cobble_to_dirt")
	dirtTiles, err := GenerateRoadVariant(dirtSpec, size, seed)
	if err != nil {
		t.Fatalf("GenerateRoadVariant(to_dirt) error: %v", err)
	}
	minSouthRough := uint8(255)
	var sumSouthRough float64
	southCount := 0
	for y := (size * 58) / 100; y < size; y++ {
		for x := 0; x < size; x++ {
			r := dirtTiles.Roughness.NRGBAAt(x, y).R
			if r < minSouthRough {
				minSouthRough = r
			}
			sumSouthRough += float64(r)
			southCount++
		}
	}
	meanSouthRough := sumSouthRough / float64(southCount)
	if minSouthRough > 110 {
		t.Errorf("road_cobble_to_dirt south puddle min roughness = %d, expected reflective puddle <= 110", minSouthRough)
	}
	if meanSouthRough < 170 {
		t.Errorf("road_cobble_to_dirt south mean roughness = %.1f, expected mostly matte dirt >= 170", meanSouthRough)
	}

	// 3. road_cobble_moss_alley: olive moss adds greener G-B balance near curbs vs straight road.
	straightSpec, _ := LookupRoadVariant("road_cobble_straight")
	straightTiles, err := GenerateRoadVariant(straightSpec, size, seed)
	if err != nil {
		t.Fatalf("GenerateRoadVariant(straight) error: %v", err)
	}
	mossSpec, _ := LookupRoadVariant("road_cobble_moss_alley")
	mossTiles, err := GenerateRoadVariant(mossSpec, size, seed)
	if err != nil {
		t.Fatalf("GenerateRoadVariant(moss_alley) error: %v", err)
	}
	greenBias := func(img *image.NRGBA) float64 {
		var sum float64
		count := 0
		for y := size / 4; y < (size*3)/4; y++ {
			for x := (size * 22) / 100; x <= (size*34)/100; x++ {
				c := img.NRGBAAt(x, y)
				sum += float64(c.G) - float64(c.B)
				count++
			}
		}
		return sum / float64(count)
	}
	if greenBias(mossTiles.Albedo) <= greenBias(straightTiles.Albedo)+1.0 {
		t.Errorf("road_cobble_moss_alley green bias near curb (%.2f) should exceed straight road (%.2f)",
			greenBias(mossTiles.Albedo), greenBias(straightTiles.Albedo))
	}
}

func TestRoadGenerationDeterministic(t *testing.T) {
	const size = 128
	const seed uint64 = 20261220

	for _, spec := range RoadCatalog() {
		a, err := GenerateRoadVariant(spec, size, seed)
		if err != nil {
			t.Fatalf("first GenerateRoadVariant(%s) error: %v", spec.ID, err)
		}
		b, err := GenerateRoadVariant(spec, size, seed)
		if err != nil {
			t.Fatalf("second GenerateRoadVariant(%s) error: %v", spec.ID, err)
		}
		if !bytes.Equal(a.Albedo.Pix, b.Albedo.Pix) {
			t.Errorf("%s albedo is non-deterministic", spec.ID)
		}
		if !bytes.Equal(a.Normal.Pix, b.Normal.Pix) {
			t.Errorf("%s normal is non-deterministic", spec.ID)
		}
		if !bytes.Equal(a.Roughness.Pix, b.Roughness.Pix) {
			t.Errorf("%s roughness is non-deterministic", spec.ID)
		}
	}
}
