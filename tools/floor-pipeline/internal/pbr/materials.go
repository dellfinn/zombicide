package pbr

import (
	"fmt"
	"image"
	"math"
	"runtime"
	"sync"

	"zombicide/floor-pipeline/internal/manifest"
	"zombicide/floor-pipeline/internal/noise"
)

// TileSet holds the three PBR maps synthesized for a floor surface variant.
type TileSet struct {
	Albedo    *image.NRGBA
	Normal    *image.NRGBA
	Roughness *image.NRGBA
}

type pixelEvalFn func(u, v float64, seed uint64) (albedo RGB, height float64, roughness float64)

// GenerateVariant deterministically synthesizes seamless Albedo, Normal, and Roughness maps
// for the given VariantSpec, then normalizes albedo luminance and saturation.
func GenerateVariant(spec manifest.VariantSpec, size int, baseSeed uint64) (*TileSet, error) {
	evalFn, normalStrength, err := materialEvaluator(spec.ID)
	if err != nil {
		return nil, err
	}

	seed := noise.SplitMix64(baseSeed ^ (spec.SeedOffset * 0x9e3779b97f4a7c15))
	albedoImg := image.NewNRGBA(image.Rect(0, 0, size, size))
	heightBuf := make([]float64, size*size)
	roughBuf := make([]float64, size*size)

	// Deterministic row-parallel synthesis: each pixel (x, y) is purely a function of (u, v, seed).
	workers := runtime.NumCPU()
	if workers < 1 {
		workers = 1
	}
	if workers > size {
		workers = size
	}

	invSize := 1.0 / float64(size)
	var wg sync.WaitGroup
	rowsPerWorker := (size + workers - 1) / workers

	for w := 0; w < workers; w++ {
		yStart := w * rowsPerWorker
		yEnd := yStart + rowsPerWorker
		if yEnd > size {
			yEnd = size
		}
		if yStart >= yEnd {
			continue
		}
		wg.Add(1)
		go func(startY, endY int) {
			defer wg.Done()
			for y := startY; y < endY; y++ {
				v := float64(y) * invSize
				rowOff := y * albedoImg.Stride
				bufOff := y * size
				for x := 0; x < size; x++ {
					u := float64(x) * invSize
					c, hVal, rVal := evalFn(u, v, seed)
					c = clampRGB(c)
					i := rowOff + x*4
					albedoImg.Pix[i] = toUint8(c.R)
					albedoImg.Pix[i+1] = toUint8(c.G)
					albedoImg.Pix[i+2] = toUint8(c.B)
					albedoImg.Pix[i+3] = 255
					heightBuf[bufOff+x] = noise.Clamp(hVal, 0, 1)
					roughBuf[bufOff+x] = noise.Clamp(rVal, 0.05, 0.99)
				}
			}
		}(yStart, yEnd)
	}
	wg.Wait()

	NormalizeAlbedo(albedoImg, spec.TargetLuminance, spec.MaxSaturation)
	// Scale Sobel strength proportionally to resolution so physical slope is resolution-independent.
	resScaledStrength := normalStrength * (float64(size) / 1024.0)
	normalImg := HeightToNormal(heightBuf, size, size, resScaledStrength)
	roughImg := RoughnessToImage(roughBuf, size, size)

	return &TileSet{
		Albedo:    albedoImg,
		Normal:    normalImg,
		Roughness: roughImg,
	}, nil
}

func materialEvaluator(id string) (pixelEvalFn, float64, error) {
	switch id {
	case "street_cobble_dry":
		return evalStreetCobbleDry, 1.9, nil
	case "street_cobble_moss":
		return evalStreetCobbleMoss, 1.9, nil
	case "street_cobble_cracked":
		return evalStreetCobbleCracked, 2.1, nil
	case "street_cobble_damp":
		return evalStreetCobbleDamp, 1.9, nil
	case "street_earth_gravel":
		return evalStreetEarthGravel, 1.8, nil
	case "building_wood_dark":
		return evalBuildingWoodDark, 1.6, nil
	case "building_wood_worn":
		return evalBuildingWoodWorn, 1.7, nil
	case "building_stone_flagstone":
		return evalBuildingStoneFlagstone, 1.9, nil
	case "building_stone_straw":
		return evalBuildingStoneStraw, 1.9, nil
	case "vault_carved_slate":
		return evalVaultCarvedSlate, 2.0, nil
	case "corridor_worn_brick":
		return evalCorridorWornBrick, 1.9, nil
	case "exit_sanctum_stone":
		return evalExitSanctumStone, 2.0, nil
	default:
		return nil, 0, fmt.Errorf("unknown floor variant id: %q", id)
	}
}

// Helper: periodic domain warp for organic medieval stonework.
func periodicWarp(u, v float64, freq int, amp float64, seed uint64) (float64, float64) {
	wu := noise.FBM2D(u, v, freq, freq, 3, 0.5, seed^0x1111) - 0.5
	wv := noise.FBM2D(u, v, freq, freq, 3, 0.5, seed^0x2222) - 0.5
	return noise.WrapUnit(u + wu*amp), noise.WrapUnit(v + wv*amp)
}

// Helper: shared cobblestone geometry used across the 4 cobble variants.
func sampleCobbleBase(u, v float64, seed uint64) (stoneMask, height, cellHash, grain float64) {
	wu, wv := periodicWarp(u, v, 4, 0.018, seed^0xaa01)
	w := noise.Worley2D(wu, wv, 10, 10, 0.72, seed^0xaa02)

	// Mortar channel is narrow around cell boundaries; stones have gentle rounded dome tops.
	stoneMask = noise.Smoothstep(0.045, 0.13, w.EdgeDist)
	dome := math.Sqrt(noise.Clamp(w.EdgeDist*1.45, 0, 1))
	macro := noise.FBM2D(u, v, 4, 4, 3, 0.5, seed^0xaa03)
	grain = noise.FBM2D(u, v, 12, 12, 3, 0.50, seed^0xaa04)

	cellHeight := 0.72 + (w.CellHash-0.5)*0.16
	mortarH := 0.18 + grain*0.08
	stoneH := cellHeight*0.68 + dome*0.22 + (grain-0.5)*0.07 + (macro-0.5)*0.07
	height = noise.Lerp(mortarH, stoneH, stoneMask)
	return stoneMask, height, w.CellHash, grain
}

// 1. street_cobble_dry — weathered medieval gray-warm cobblestones with dry earth mortar.
func evalStreetCobbleDry(u, v float64, seed uint64) (RGB, float64, float64) {
	stoneMask, h, cellHash, grain := sampleCobbleBase(u, v, seed)
	macro := noise.FBM2D(u, v, 3, 3, 3, 0.5, seed^0x101)

	mortarCol := RGB{0.16, 0.145, 0.125}
	stoneA := RGB{0.31, 0.295, 0.275}
	stoneB := RGB{0.25, 0.245, 0.24}
	stoneWarm := RGB{0.33, 0.30, 0.26}

	baseStone := lerpRGB(stoneA, stoneB, cellHash)
	if cellHash > 0.72 {
		baseStone = lerpRGB(baseStone, stoneWarm, (cellHash-0.72)/0.28*0.65)
	}
	baseStone = scaleRGB(baseStone, 0.84+grain*0.26+(macro-0.5)*0.10)
	col := lerpRGB(scaleRGB(mortarCol, 0.85+grain*0.25), baseStone, stoneMask)

	rough := noise.Lerp(0.91, 0.80+grain*0.11, stoneMask)
	return col, h, rough
}

// 2. street_cobble_moss — dark medieval moss creeping through cobblestone joints.
func evalStreetCobbleMoss(u, v float64, seed uint64) (RGB, float64, float64) {
	stoneMask, h, cellHash, grain := sampleCobbleBase(u, v, seed)
	mossMacro := noise.FBM2D(u, v, 4, 4, 4, 0.55, seed^0x201)
	mossMicro := noise.FBM2D(u, v, 24, 24, 3, 0.55, seed^0x202)

	// Moss thrives in mortar crevices and creeps onto adjacent stone edges.
	mossMask := noise.Smoothstep(0.42, 0.74, mossMacro+(1.0-stoneMask)*0.42+(mossMicro-0.5)*0.18)

	mortarCol := RGB{0.14, 0.135, 0.115}
	stoneCol := lerpRGB(RGB{0.28, 0.275, 0.26}, RGB{0.23, 0.235, 0.225}, cellHash)
	stoneCol = scaleRGB(stoneCol, 0.85+grain*0.24)
	col := lerpRGB(mortarCol, stoneCol, stoneMask)

	mossCol := lerpRGB(RGB{0.15, 0.195, 0.13}, RGB{0.20, 0.24, 0.155}, mossMicro)
	col = lerpRGB(col, mossCol, mossMask*0.82)

	h = h + mossMask*0.04*(mossMicro-0.3)
	rough := noise.Lerp(0.89, 0.80+grain*0.10, stoneMask)
	rough = noise.Lerp(rough, 0.93, mossMask*0.7)
	return col, h, rough
}

// 3. street_cobble_cracked — fractured cobblestones with periodic ridged crack network.
func evalStreetCobbleCracked(u, v float64, seed uint64) (RGB, float64, float64) {
	stoneMask, h, cellHash, grain := sampleCobbleBase(u, v, seed)
	wu, wv := periodicWarp(u, v, 5, 0.025, seed^0x301)
	ridge := noise.RidgedFBM2D(wu, wv, 6, 6, 4, 0.55, seed^0x302)
	crackMask := noise.Smoothstep(0.76, 0.90, ridge)

	mortarCol := RGB{0.15, 0.14, 0.125}
	stoneCol := lerpRGB(RGB{0.30, 0.285, 0.265}, RGB{0.24, 0.235, 0.23}, cellHash)
	stoneCol = scaleRGB(stoneCol, 0.84+grain*0.26)
	col := lerpRGB(mortarCol, stoneCol, stoneMask)

	// Darken fractures and slightly brighten chipped edges beside cracks.
	chipEdge := noise.Smoothstep(0.68, 0.78, ridge) * (1.0 - crackMask) * stoneMask
	col = scaleRGB(col, 1.0+chipEdge*0.12)
	col = lerpRGB(col, RGB{0.08, 0.075, 0.07}, crackMask*0.88)

	h = h - crackMask*0.32
	rough := noise.Lerp(0.92, 0.81+grain*0.10, stoneMask)
	rough = noise.Lerp(rough, 0.95, crackMask)
	return col, h, rough
}

// 4. street_cobble_damp — rain-dampened stones with lower roughness in wet basins.
func evalStreetCobbleDamp(u, v float64, seed uint64) (RGB, float64, float64) {
	stoneMask, h, cellHash, grain := sampleCobbleBase(u, v, seed)
	wetPatch := noise.FBM2D(u, v, 3, 3, 4, 0.55, seed^0x401)
	wetMask := noise.Smoothstep(0.36, 0.68, wetPatch+(1.0-stoneMask)*0.22)

	mortarCol := RGB{0.12, 0.12, 0.12}
	stoneCol := lerpRGB(RGB{0.27, 0.27, 0.28}, RGB{0.21, 0.22, 0.23}, cellHash)
	stoneCol = scaleRGB(stoneCol, 0.86+grain*0.22)
	col := lerpRGB(mortarCol, stoneCol, stoneMask)

	// Wet stone gets slightly cooler and darker (before category normalization).
	wetCol := RGB{col.R * 0.78, col.G * 0.80, col.B * 0.85}
	col = lerpRGB(col, wetCol, wetMask*0.75)

	// Key PBR signature: damp cobblestones sit in the 0.35-0.65 roughness band.
	dryRough := noise.Lerp(0.72, 0.62+grain*0.08, stoneMask)
	wetRough := noise.Lerp(0.36, 0.44+grain*0.06, stoneMask)
	rough := noise.Lerp(dryRough, wetRough, wetMask)
	return col, h, rough
}

// 5. street_earth_gravel — packed medieval dirt road with embedded pebbles and fine grit.
func evalStreetEarthGravel(u, v float64, seed uint64) (RGB, float64, float64) {
	soilMacro := noise.FBM2D(u, v, 4, 4, 4, 0.55, seed^0x501)
	soilFine := noise.FBM2D(u, v, 24, 24, 4, 0.55, seed^0x502)

	pebbleLg := noise.Worley2D(u, v, 18, 18, 0.85, seed^0x503)
	pebbleSm := noise.Worley2D(u, v, 36, 36, 0.88, seed^0x504)

	// Only sparse cells protrude as embedded gravel stones.
	maskLg := noise.Smoothstep(0.26, 0.12, pebbleLg.F1) * noise.Smoothstep(0.55, 0.65, pebbleLg.CellHash)
	maskSm := noise.Smoothstep(0.28, 0.14, pebbleSm.F1) * noise.Smoothstep(0.45, 0.58, pebbleSm.CellHash)
	pebbleMask := math.Max(maskLg, maskSm*0.75)

	earthDark := RGB{0.23, 0.20, 0.17}
	earthLight := RGB{0.32, 0.285, 0.245}
	col := lerpRGB(earthDark, earthLight, soilMacro*0.65+soilFine*0.35)

	pebbleCol := lerpRGB(RGB{0.29, 0.28, 0.265}, RGB{0.36, 0.345, 0.32}, pebbleLg.CellHash)
	col = lerpRGB(col, pebbleCol, pebbleMask*0.85)

	h := 0.35 + soilMacro*0.22 + soilFine*0.15 + pebbleMask*0.28
	rough := noise.Lerp(0.92-soilFine*0.06, 0.80, pebbleMask)
	return col, h, rough
}

// 6. building_wood_dark — dark aged oak interior planks with anisotropic grain & iron nails.
func evalBuildingWoodDark(u, v float64, seed uint64) (RGB, float64, float64) {
	// 8 plank rows × 2 staggered columns (even rows => toroidal wrap).
	brick := noise.BrickGrid2D(u, v, 2, 8, 0.5, 0.012, 0.032, 0.014, seed^0x601)

	// Stretched periodic wood grain along the plank length (u direction).
	grainPhase := noise.FBM2D(u+brick.CellHash*0.37, v, 4, 16, 3, 0.5, seed^0x602)
	ringWave := 0.5 + 0.5*math.Sin((brick.LocalV*10.0+grainPhase*3.2)*math.Pi*2.0)
	fineFiber := noise.FBM2D(u, v, 8, 24, 3, 0.5, seed^0x603)

	oakDark := RGB{0.18, 0.14, 0.105}
	oakMid := RGB{0.255, 0.205, 0.155}
	plankTone := lerpRGB(oakDark, oakMid, 0.25+brick.CellHash*0.55)
	plankTone = scaleRGB(plankTone, 0.82+ringWave*0.16+fineFiber*0.14)

	// Subtle dark iron nail heads near plank ends.
	nailMask := 0.0
	for _, nu := range []float64{0.05, 0.95} {
		for _, nv := range []float64{0.28, 0.72} {
			du := (brick.LocalU - nu) * 2.0
			dv := (brick.LocalV - nv) * 0.5
			d := math.Hypot(du, dv)
			nailMask = math.Max(nailMask, noise.Smoothstep(0.032, 0.016, d))
		}
	}

	seamCol := RGB{0.075, 0.06, 0.048}
	col := lerpRGB(seamCol, plankTone, brick.Mask)
	col = lerpRGB(col, RGB{0.09, 0.088, 0.085}, nailMask*brick.Mask*0.85)

	// Physical relief comes mainly from plank joints and gentle fiber undulations.
	h := noise.Lerp(0.14, 0.64+ringWave*0.025+fineFiber*0.045+(brick.CellHash-0.5)*0.06, brick.Mask)
	h = h - nailMask*0.06
	rough := noise.Lerp(0.86, 0.70+fineFiber*0.12+(1.0-ringWave)*0.04, brick.Mask)
	return col, h, rough
}

// 7. building_wood_worn — scuffed medieval floorboards with foot-traffic wear and deeper joints.
func evalBuildingWoodWorn(u, v float64, seed uint64) (RGB, float64, float64) {
	brick := noise.BrickGrid2D(u, v, 2, 8, 0.5, 0.016, 0.042, 0.018, seed^0x701)
	grainPhase := noise.FBM2D(u+brick.CellHash*0.41, v, 4, 16, 3, 0.5, seed^0x702)
	ringWave := 0.5 + 0.5*math.Sin((brick.LocalV*10.0+grainPhase*3.4)*math.Pi*2.0)
	fineFiber := noise.FBM2D(u, v, 8, 24, 3, 0.5, seed^0x703)
	scuff := noise.FBM2D(u, v, 4, 4, 3, 0.55, seed^0x704)
	scratch := noise.RidgedFBM2D(u, v, 8, 8, 3, 0.5, seed^0x705)
	scratchMask := noise.Smoothstep(0.80, 0.93, scratch)

	woodBase := lerpRGB(RGB{0.20, 0.16, 0.12}, RGB{0.285, 0.235, 0.18}, brick.CellHash)
	wornPatch := RGB{0.27, 0.24, 0.20}
	woodBase = lerpRGB(woodBase, wornPatch, noise.Smoothstep(0.45, 0.78, scuff)*0.45)
	woodBase = scaleRGB(woodBase, 0.80+ringWave*0.16+fineFiber*0.16)
	woodBase = scaleRGB(woodBase, 1.0-scratchMask*0.24)

	col := lerpRGB(RGB{0.07, 0.058, 0.048}, woodBase, brick.Mask)

	h := noise.Lerp(0.10, 0.60+ringWave*0.025+fineFiber*0.05-scratchMask*0.09, brick.Mask)
	rough := noise.Lerp(0.90, 0.74+fineFiber*0.12+scratchMask*0.06, brick.Mask)
	return col, h, rough
}

// 8. building_stone_flagstone — rustic interior stone flagstones with wide mortar seams.
func evalBuildingStoneFlagstone(u, v float64, seed uint64) (RGB, float64, float64) {
	wu, wv := periodicWarp(u, v, 4, 0.012, seed^0x801)
	brick := noise.BrickGrid2D(wu, wv, 4, 4, 0.5, 0.032, 0.032, 0.025, seed^0x802)
	grain := noise.FBM2D(u, v, 12, 12, 4, 0.55, seed^0x803)
	macro := noise.FBM2D(u, v, 3, 3, 3, 0.5, seed^0x804)

	mortarCol := RGB{0.145, 0.138, 0.128}
	slabA := RGB{0.28, 0.27, 0.25}
	slabB := RGB{0.23, 0.225, 0.215}
	slabCol := lerpRGB(slabA, slabB, brick.CellHash)
	slabCol = scaleRGB(slabCol, 0.84+grain*0.24+(macro-0.5)*0.12)

	col := lerpRGB(scaleRGB(mortarCol, 0.88+grain*0.20), slabCol, brick.Mask)
	h := noise.Lerp(0.18+grain*0.08, 0.66+(brick.CellHash-0.5)*0.10+grain*0.14, brick.Mask)
	rough := noise.Lerp(0.90, 0.77+grain*0.11, brick.Mask)
	return col, h, rough
}

// 9. building_stone_straw — interior flagstones scattered with dry medieval straw wisps.
func evalBuildingStoneStraw(u, v float64, seed uint64) (RGB, float64, float64) {
	col, h, rough := evalBuildingStoneFlagstone(u, v, seed^0x900)

	// Two crossed directional straw fiber layers modulated by organic clumps.
	clump := noise.FBM2D(u, v, 4, 4, 3, 0.55, seed^0x901)
	// Integer-coefficient toroidal shear preserves exact periodicity at u=0/1 and v=0/1.
	u1 := noise.WrapUnit(u + v)
	v1 := noise.WrapUnit(u - v)
	wispA := noise.RidgedFBM2D(u1, v1, 6, 32, 3, 0.5, seed^0x902)
	wispB := noise.RidgedFBM2D(v1, u1, 8, 36, 3, 0.5, seed^0x903)

	strawMask := noise.Smoothstep(0.68, 0.86, math.Max(wispA, wispB)) * noise.Smoothstep(0.38, 0.72, clump)
	strawCol := lerpRGB(RGB{0.32, 0.285, 0.21}, RGB{0.38, 0.34, 0.25}, clump)

	col = lerpRGB(col, strawCol, strawMask*0.78)
	h = h + strawMask*0.12
	rough = noise.Lerp(rough, 0.92, strawMask*0.8)
	return col, h, rough
}

// 10. vault_carved_slate — cool dark carved slate slabs with recessed geometric border frames.
func evalVaultCarvedSlate(u, v float64, seed uint64) (RGB, float64, float64) {
	brick := noise.BrickGrid2D(u, v, 4, 4, 0.0, 0.022, 0.022, 0.018, seed^0xa01)
	grain := noise.FBM2D(u, v, 16, 16, 4, 0.52, seed^0xa02)
	vein := noise.RidgedFBM2D(u, v, 6, 6, 3, 0.5, seed^0xa03)

	// Carved inset groove framing each slate tile.
	frameDist := math.Min(math.Min(brick.LocalU, 1.0-brick.LocalU), math.Min(brick.LocalV, 1.0-brick.LocalV))
	groove := 1.0 - noise.Smoothstep(0.0, 0.022, math.Abs(frameDist-0.14))

	slateA := RGB{0.20, 0.215, 0.235}
	slateB := RGB{0.17, 0.185, 0.205}
	slabCol := lerpRGB(slateA, slateB, brick.CellHash)
	slabCol = scaleRGB(slabCol, 0.86+grain*0.22+noise.Smoothstep(0.75, 0.95, vein)*0.10)
	slabCol = scaleRGB(slabCol, 1.0-groove*0.25)

	col := lerpRGB(RGB{0.095, 0.105, 0.118}, slabCol, brick.Mask)
	h := noise.Lerp(0.14, 0.70+grain*0.10-groove*0.22, brick.Mask)
	rough := noise.Lerp(0.84, 0.68+grain*0.12+groove*0.10, brick.Mask)
	return col, h, rough
}

// 11. corridor_worn_brick — compact staggered medieval corridor bricks with rounded edges.
func evalCorridorWornBrick(u, v float64, seed uint64) (RGB, float64, float64) {
	wu, wv := periodicWarp(u, v, 6, 0.008, seed^0xb01)
	brick := noise.BrickGrid2D(wu, wv, 6, 12, 0.5, 0.036, 0.055, 0.030, seed^0xb02)
	grain := noise.FBM2D(u, v, 18, 18, 4, 0.54, seed^0xb03)
	wear := noise.FBM2D(u, v, 4, 4, 3, 0.5, seed^0xb04)

	mortarCol := RGB{0.145, 0.14, 0.132}
	brickA := RGB{0.29, 0.245, 0.215}
	brickB := RGB{0.245, 0.22, 0.20}
	bCol := lerpRGB(brickA, brickB, brick.CellHash)
	bCol = scaleRGB(bCol, 0.84+grain*0.24+(wear-0.5)*0.12)

	col := lerpRGB(scaleRGB(mortarCol, 0.88+grain*0.20), bCol, brick.Mask)
	h := noise.Lerp(0.16+grain*0.08, 0.66+(brick.CellHash-0.5)*0.12+grain*0.14, brick.Mask)
	rough := noise.Lerp(0.92, 0.77+grain*0.12, brick.Mask)
	return col, h, rough
}

// 12. exit_sanctum_stone — dressed sanctum stonework with subtle low-contrast geometric inlay.
func evalExitSanctumStone(u, v float64, seed uint64) (RGB, float64, float64) {
	brick := noise.BrickGrid2D(u, v, 4, 4, 0.5, 0.020, 0.020, 0.016, seed^0xc01)
	grain := noise.FBM2D(u, v, 16, 16, 4, 0.52, seed^0xc02)

	// Subtle carved diamond/sanctum motif periodic on a 2x2 tile grid.
	du := math.Abs(noise.WrapUnit(u*2.0) - 0.5)
	dv := math.Abs(noise.WrapUnit(v*2.0) - 0.5)
	diamond := du + dv
	inlay := 1.0 - noise.Smoothstep(0.0, 0.028, math.Abs(diamond-0.36))

	stoneA := RGB{0.275, 0.27, 0.255}
	stoneB := RGB{0.24, 0.24, 0.235}
	slabCol := lerpRGB(stoneA, stoneB, brick.CellHash)
	slabCol = scaleRGB(slabCol, 0.86+grain*0.22)
	// Subtle muted stone-gold / warm relief in the carved line, keeping saturation very low.
	inlayCol := RGB{0.22, 0.21, 0.185}
	slabCol = lerpRGB(slabCol, inlayCol, inlay*0.55)

	col := lerpRGB(RGB{0.12, 0.12, 0.115}, slabCol, brick.Mask)
	h := noise.Lerp(0.16, 0.72+grain*0.10-inlay*0.18, brick.Mask)
	rough := noise.Lerp(0.86, 0.72+grain*0.12+inlay*0.08, brick.Mask)
	return col, h, rough
}
