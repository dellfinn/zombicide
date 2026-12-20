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
		return evalBuildingWoodDark, 1.75, nil
	case "building_wood_worn":
		return evalBuildingWoodWorn, 1.75, nil
	case "building_stone_flagstone":
		return evalBuildingStoneFlagstone, 2.0, nil
	case "building_stone_straw":
		return evalBuildingStoneStraw, 1.9, nil
	case "vault_carved_slate":
		return evalVaultCarvedSlate, 2.1, nil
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

// 6. building_wood_dark — dark aged oak interior planks with iron nail heads, crisp grain & ash dust.
func evalBuildingWoodDark(u, v float64, seed uint64) (RGB, float64, float64) {
	// Subtle periodic warp along plank edges keeps joints hand-hewn yet strictly toroidal.
	vWarp := (noise.FBM2D(u, v, 5, 8, 2, 0.5, seed^0x600) - 0.5) * 0.0014
	brick := noise.BrickGrid2D(u, noise.WrapUnit(v+vWarp), 2, 8, 0.5, 0.011, 0.035, 0.014, seed^0x601)
	plankHash2 := noise.Hash2D(brick.Col+17, brick.Row+31, seed^0x60a)

	// Pronounced periodic wood grain stretched along the plank length (u direction).
	grainPhase := noise.FBM2D(noise.WrapUnit(u+brick.CellHash*0.37), v, 4, 16, 3, 0.50, seed^0x602)
	ringWave := 0.5 + 0.5*math.Sin((brick.LocalV*10.5+grainPhase*3.3)*math.Pi*2.0)
	fineFiber := noise.FBM2D(noise.WrapUnit(u+plankHash2*0.23), v, 8, 25, 3, 0.50, seed^0x603)
	macroShade := noise.FBM2D(u, v, 3, 3, 3, 0.5, seed^0x606)

	// Fine dry wood splits concentrated near plank ends.
	splitNoise := noise.RidgedFBM2D(u, v, 4, 24, 3, 0.5, seed^0x604)
	endProx := 1.0 - noise.Smoothstep(0.04, 0.24, math.Min(brick.LocalU, 1.0-brick.LocalU))
	splitMask := noise.Smoothstep(0.84, 0.94, splitNoise) * (0.28 + 0.72*endProx) * brick.Mask

	// Higher inter-plank tonal contrast matching aged oak reference.
	rowTone := noise.Hash2D(brick.Row, 7, seed^0x60c)
	oakVeryDark := RGB{0.120, 0.089, 0.065}
	oakMid := RGB{0.285, 0.214, 0.146}
	oakWarm := RGB{0.256, 0.184, 0.122}
	toneMix := noise.Clamp(0.06+brick.CellHash*0.64+rowTone*0.30, 0, 1)
	plankTone := lerpRGB(oakVeryDark, oakMid, toneMix)
	plankTone = lerpRGB(plankTone, oakWarm, plankHash2*0.32)
	plankTone = scaleRGB(plankTone, 0.80+ringWave*0.155+fineFiber*0.14+(macroShade-0.5)*0.07)

	// Subtle edge darkening along plank borders for clear plank separation.
	edgeAO := 0.84 + 0.16*noise.Smoothstep(0.0, 0.14, brick.EdgeDist)
	plankTone = scaleRGB(plankTone, edgeAO)
	plankTone = lerpRGB(plankTone, RGB{0.075, 0.056, 0.042}, splitMask*0.75)

	// Forged iron nail heads in pairs near both ends of each plank (circular in UV space).
	// Each plank spans 0.5 in U and 0.125 in V (4:1 aspect).
	nailHead := 0.0
	nailHighlight := 0.0
	nailHalo := 0.0
	uJitter := (plankHash2 - 0.5) * 0.008
	for idxU, baseNU := range []float64{0.038, 0.962} {
		nu := baseNU + uJitter
		for idxV, baseNV := range []float64{0.27, 0.73} {
			vJit := (noise.Hash2D(brick.Col*4+idxU, brick.Row*4+idxV, seed^0x60b) - 0.5) * 0.05
			nv := baseNV + vJit
			du := (brick.LocalU - nu) * 0.5
			dv := (brick.LocalV - nv) * 0.125
			d := math.Hypot(du, dv)
			head := noise.Smoothstep(0.0072, 0.0044, d)
			highlight := noise.Smoothstep(0.0042, 0.0014, math.Hypot(du+0.0012, dv+0.0012))
			halo := noise.Smoothstep(0.0115, 0.0066, d) * (1.0 - head)
			nailHead = math.Max(nailHead, head)
			nailHighlight = math.Max(nailHighlight, highlight)
			nailHalo = math.Max(nailHalo, halo)
		}
	}
	nailHead *= brick.Mask
	nailHighlight *= brick.Mask
	nailHalo *= brick.Mask

	// Light ash dust settled inside seams and immediate crevices.
	ashNoise := noise.FBM2D(u, v, 8, 8, 3, 0.55, seed^0x605)
	seamDust := (1.0 - brick.Mask) * noise.Smoothstep(0.42, 0.78, ashNoise)
	creviceDust := (1.0 - noise.Smoothstep(0.0, 0.08, brick.EdgeDist)) * noise.Smoothstep(0.50, 0.84, ashNoise) * 0.18
	ashCol := RGB{0.205, 0.194, 0.182}

	seamCol := lerpRGB(RGB{0.068, 0.050, 0.036}, ashCol, seamDust*0.35)
	col := lerpRGB(seamCol, plankTone, brick.Mask)
	col = lerpRGB(col, ashCol, creviceDust)
	col = lerpRGB(col, RGB{0.075, 0.064, 0.055}, nailHalo*0.65)
	ironCol := lerpRGB(RGB{0.145, 0.145, 0.148}, RGB{0.235, 0.232, 0.228}, nailHighlight*0.65)
	col = lerpRGB(col, ironCol, nailHead*0.92)

	// Physical relief: recessed seams, distinct plank height variance, splits, and domed nail heads.
	h := noise.Lerp(0.12, 0.64+ringWave*0.032+fineFiber*0.048+(brick.CellHash-0.5)*0.085-splitMask*0.10, brick.Mask)
	h = h - nailHalo*0.045 + nailHead*0.085

	// Metallic nail heads have noticeably lower roughness than matte aged oak.
	rough := noise.Lerp(0.89, 0.70+fineFiber*0.12+(1.0-ringWave)*0.04+creviceDust*0.12, brick.Mask)
	rough = noise.Lerp(rough, 0.30+fineFiber*0.08, nailHead)
	return col, h, rough
}

// Helper: strictly periodic sparse dry straw wisps clustered near board joints.
func sampleToroidalStraw(u, v float64, seed uint64) (float64, float64) {
	const gridN = 4
	gu := noise.WrapUnit(u) * gridN
	gv := noise.WrapUnit(v) * gridN
	ix := int(math.Floor(gu))
	iy := int(math.Floor(gv))
	fx := gu - float64(ix)
	fy := gv - float64(iy)

	maxMask := 0.0
	bestShade := 0.5

	for dy := -1; dy <= 1; dy++ {
		for dx := -1; dx <= 1; dx++ {
			cx := noise.WrapMod(ix+dx, gridN)
			cy := noise.WrapMod(iy+dy, gridN)

			// Only ~55% of toroidal cells host a straw wisp cluster.
			cellPresence := noise.Hash2D(cx, cy, seed^0x710)
			if cellPresence < 0.44 {
				continue
			}

			// Cluster anchor in cell coordinates.
			anchorX := 0.22 + noise.Hash2D(cx+3, cy+5, seed^0x711)*0.56
			anchorY := 0.22 + noise.Hash2D(cx+7, cy+11, seed^0x712)*0.56

			const strandsPerCluster = 8
			for k := 0; k < strandsPerCluster; k++ {
				kSeed := seed ^ uint64(k+1)*0x9e3779b97f4a7c15
				sx := anchorX + (noise.Hash2D(cx*7+k, cy*13+k, kSeed^0x11)-0.5)*0.42
				sy := anchorY + (noise.Hash2D(cx*11+k, cy*17+k, kSeed^0x22)-0.5)*0.42
				angle := noise.Hash2D(cx*19+k, cy*23+k, kSeed^0x33) * math.Pi
				halfLen := 0.055 + noise.Hash2D(cx*29+k, cy*31+k, kSeed^0x44)*0.105
				halfW := 0.0032 + noise.Hash2D(cx*37+k, cy*41+k, kSeed^0x55)*0.0020
				bend := (noise.Hash2D(cx*53+k, cy*59+k, kSeed^0x77) - 0.5) * 0.22

				px := float64(dx) + sx - fx
				py := float64(dy) + sy - fy

				ca := math.Cos(angle)
				sa := math.Sin(angle)
				along := px*ca + py*sa
				perp := -px*sa + py*ca

				// Gently curved dry straw blade with tapered ends.
				clampedAlong := noise.Clamp(along, -halfLen, halfLen)
				tipRatio := math.Abs(clampedAlong) / halfLen
				curvedPerp := perp - bend*(clampedAlong*clampedAlong/halfLen)
				localW := halfW * (1.0 - 0.40*tipRatio*tipRatio)

				endDist := math.Abs(along) - halfLen
				d := math.Abs(curvedPerp)
				if endDist > 0 {
					d = math.Hypot(endDist, curvedPerp)
				}
				mask := noise.Smoothstep(localW*1.5, localW*0.40, d)
				if mask > maxMask {
					maxMask = mask
					bestShade = noise.Hash2D(cx*43+k, cy*47+k, kSeed^0x66)
				}
			}
		}
	}
	return maxMask, bestShade
}

// 7. building_wood_worn — warm umber worn floorboards with scuffing, subtle scratches & dry straw wisps.
func evalBuildingWoodWorn(u, v float64, seed uint64) (RGB, float64, float64) {
	vWarp := (noise.FBM2D(u, v, 4, 8, 2, 0.5, seed^0x700) - 0.5) * 0.0014
	brick := noise.BrickGrid2D(u, noise.WrapUnit(v+vWarp), 2, 8, 0.5, 0.015, 0.042, 0.018, seed^0x701)
	plankHash2 := noise.Hash2D(brick.Col+13, brick.Row+29, seed^0x70a)

	grainPhase := noise.FBM2D(noise.WrapUnit(u+brick.CellHash*0.41), v, 4, 16, 3, 0.50, seed^0x702)
	ringWave := 0.5 + 0.5*math.Sin((brick.LocalV*10.0+grainPhase*3.3)*math.Pi*2.0)
	fineFiber := noise.FBM2D(noise.WrapUnit(u+plankHash2*0.19), v, 8, 24, 3, 0.50, seed^0x703)
	scuff := noise.FBM2D(u, v, 4, 4, 3, 0.55, seed^0x704)

	// Fine diagonal/longitudinal scratches using integer-shear toroidal coordinates.
	su := noise.WrapUnit(u + v)
	sv := noise.WrapUnit(u - v)
	scratchA := noise.RidgedFBM2D(su, sv, 6, 24, 3, 0.5, seed^0x705)
	scratchB := noise.RidgedFBM2D(u, v, 6, 18, 3, 0.5, seed^0x706)
	scratchMask := math.Max(noise.Smoothstep(0.84, 0.94, scratchA), noise.Smoothstep(0.86, 0.95, scratchB)*0.75) * brick.Mask

	// Warm desaturated umber/amber palette (keeps natural saturation around 0.25).
	umberDark := RGB{0.198, 0.158, 0.122}
	umberWarm := RGB{0.305, 0.242, 0.184}
	umberHoney := RGB{0.285, 0.232, 0.178}
	woodBase := lerpRGB(umberDark, umberWarm, 0.16+brick.CellHash*0.74)
	woodBase = lerpRGB(woodBase, umberHoney, plankHash2*0.28)

	// Foot-traffic wear patches and subtle dust along joints.
	wornPatch := RGB{0.292, 0.254, 0.214}
	woodBase = lerpRGB(woodBase, wornPatch, noise.Smoothstep(0.48, 0.80, scuff)*0.40)
	woodBase = scaleRGB(woodBase, 0.82+ringWave*0.14+fineFiber*0.13)
	edgeAO := 0.86 + 0.14*noise.Smoothstep(0.0, 0.14, brick.EdgeDist)
	woodBase = scaleRGB(woodBase, edgeAO)
	// Light pale scratches exposing lighter wood fibers underneath.
	woodBase = lerpRGB(woodBase, RGB{0.33, 0.285, 0.235}, scratchMask*0.35)

	col := lerpRGB(RGB{0.072, 0.060, 0.050}, woodBase, brick.Mask)
	h := noise.Lerp(0.10, 0.61+ringWave*0.028+fineFiber*0.048+(brick.CellHash-0.5)*0.06-scratchMask*0.055, brick.Mask)
	rough := noise.Lerp(0.90, 0.73+fineFiber*0.11+scratchMask*0.08, brick.Mask)

	// Sparse dry straw wisps scattered near plank seams and corners.
	strawMask, strawShade := sampleToroidalStraw(u, v, seed^0x720)
	if strawMask > 0.001 {
		strawCol := lerpRGB(RGB{0.39, 0.34, 0.245}, RGB{0.46, 0.40, 0.285}, strawShade)
		col = lerpRGB(col, strawCol, strawMask*0.84)
		h = h + strawMask*0.065
		rough = noise.Lerp(rough, 0.91, strawMask*0.85)
	}

	return col, h, rough
}

// Periodic 8x8 Ashlar flagstone layout (18 non-overlapping rectangles covering all 64 cells).
type ashlarRect struct {
	x, y, w, h int
}

var flagstoneAshlarLayout = []ashlarRect{
	{0, 0, 2, 2},
	{2, 0, 2, 2},
	{4, 0, 2, 2},
	{6, 0, 2, 3},
	{0, 2, 1, 2},
	{1, 2, 2, 1},
	{1, 3, 2, 1},
	{3, 2, 3, 2},
	{6, 3, 2, 2},
	{0, 4, 2, 2},
	{2, 4, 2, 2},
	{4, 4, 2, 2},
	{6, 5, 2, 2},
	{0, 6, 2, 2},
	{2, 6, 1, 2},
	{3, 6, 1, 2},
	{4, 6, 2, 2},
	{6, 7, 2, 1},
}

func sampleAshlarFlagstone(u, v float64, seed uint64) (slabMask, edgeDist, cellHash float64) {
	// Shift by 0.07 so grid boundaries never coincide with u=0/1 or v=0/1.
	x := noise.WrapUnit(u+0.07) * 8.0
	y := noise.WrapUnit(v+0.07) * 8.0
	ix := noise.WrapMod(int(math.Floor(x)), 8)
	iy := noise.WrapMod(int(math.Floor(y)), 8)

	// Locate containing rectangle.
	var rect ashlarRect
	rectIdx := 0
	for idx, r := range flagstoneAshlarLayout {
		if ix >= r.x && ix < r.x+r.w && iy >= r.y && iy < r.y+r.h {
			rect = r
			rectIdx = idx
			break
		}
	}

	// Distance to rectangle boundary in 8x8 cell units.
	dLeft := x - float64(rect.x)
	dRight := float64(rect.x+rect.w) - x
	dTop := y - float64(rect.y)
	dBot := float64(rect.y+rect.h) - y
	edgeDist = math.Min(math.Min(dLeft, dRight), math.Min(dTop, dBot))

	// Slight organic chipping on stone corners/edges.
	chip := (noise.FBM2D(u, v, 16, 16, 3, 0.55, seed^0x809) - 0.5) * 0.045
	adjDist := edgeDist + chip

	// Crisp mortar trench + tight bevel for clear normal map definition.
	slabMask = noise.Smoothstep(0.042, 0.115, adjDist)
	cellHash = noise.Hash2D(rectIdx, rect.x*11+rect.y*17, seed^0x802)
	return slabMask, edgeDist, cellHash
}

// 8. building_stone_flagstone — dark medieval slate-like ashlar flagstones with deep mortar, micro-cracks & soot.
func evalBuildingStoneFlagstone(u, v float64, seed uint64) (RGB, float64, float64) {
	wu, wv := periodicWarp(u, v, 4, 0.010, seed^0x801)
	slabMask, edgeDist, cellHash := sampleAshlarFlagstone(wu, wv, seed)
	cellHash2 := noise.Hash2D(int(cellHash*1000), 23, seed^0x80a)

	grainMid := noise.FBM2D(u, v, 10, 10, 4, 0.55, seed^0x803)
	grainFine := noise.FBM2D(u, v, 28, 28, 3, 0.52, seed^0x808)
	grain := grainMid*0.65 + grainFine*0.35
	macro := noise.FBM2D(u, v, 3, 3, 3, 0.5, seed^0x804)

	// Crisp linear micro-cracks branching subtly from slab edges.
	cwu, cwv := periodicWarp(u, v, 5, 0.022, seed^0x805)
	crackRidge := noise.RidgedFBM2D(cwu, cwv, 6, 6, 4, 0.52, seed^0x806)
	edgeCrackBoost := 1.0 - noise.Smoothstep(0.06, 0.36, edgeDist)
	crackMask := noise.Smoothstep(0.86, 0.94, crackRidge+edgeCrackBoost*0.04) * slabMask

	// Subtle soot darkening near joints and low-frequency grime patches.
	sootMacro := noise.FBM2D(u, v, 4, 4, 3, 0.55, seed^0x807)
	borderSoot := (1.0 - noise.Smoothstep(0.05, 0.32, edgeDist)) * (0.45 + 0.55*sootMacro) * slabMask

	// Dark medieval weathered slate-stone palette (warm-gray/taupe balance matching reference).
	mortarCol := RGB{0.110, 0.105, 0.100}
	slabSlate := RGB{0.2485, 0.244, 0.2375}
	slabMid := RGB{0.3005, 0.289, 0.272}
	slabTaupe := RGB{0.287, 0.270, 0.247}
	slabCol := lerpRGB(slabSlate, slabMid, cellHash)
	slabCol = lerpRGB(slabCol, slabTaupe, cellHash2*0.42)
	slabCol = scaleRGB(slabCol, 0.78+grainMid*0.24+grainFine*0.12+(macro-0.5)*0.12)
	slabCol = scaleRGB(slabCol, 1.0-borderSoot*0.18)
	slabCol = lerpRGB(slabCol, RGB{0.098, 0.092, 0.086}, crackMask*0.72)

	col := lerpRGB(scaleRGB(mortarCol, 0.86+grain*0.22), slabCol, slabMask)

	// Distinct recessed mortar, sculpted stone relief and fine grain for crisp normal definition.
	dome := math.Sqrt(noise.Clamp(edgeDist*1.35, 0, 1))
	mortarH := 0.12 + grain*0.06
	slabH := 0.68 + (cellHash-0.5)*0.09 + dome*0.08 + (grain-0.5)*0.11 - crackMask*0.16
	h := noise.Lerp(mortarH, slabH, slabMask)
	rough := noise.Lerp(0.92, 0.74+grain*0.12+borderSoot*0.08+crackMask*0.14, slabMask)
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

// Helper: smooth groove profile centered at target with half-width hw.
func carvedLineMask(val, target, hw float64) float64 {
	return 1.0 - noise.Smoothstep(hw*0.35, hw, math.Abs(val-target))
}

// 10. vault_carved_slate — dark gothic carved slate with concentric geometric relief & aged red-brown brick border.
func evalVaultCarvedSlate(u, v float64, seed uint64) (RGB, float64, float64) {
	const borderW = 0.056
	grain := noise.FBM2D(u, v, 16, 16, 4, 0.52, seed^0xa02)
	vein := noise.RidgedFBM2D(u, v, 6, 6, 3, 0.5, seed^0xa03)
	weather := noise.FBM2D(u, v, 4, 4, 3, 0.55, seed^0xa04)

	distU := math.Min(u, 1.0-u)
	distV := math.Min(v, 1.0-v)
	minBorderDist := math.Min(distU, distV)

	// Perimeter aged red-brown brick frame (symmetric across u=0/1 and v=0/1 for zero-seam tiling).
	if minBorderDist < borderW {
		const bricksPerSide = 12
		var brickHash float64
		var bMask float64

		// Inner seam separating the brick border from the carved slate interior.
		innerMortar := noise.Smoothstep(0.002, 0.007, borderW-minBorderDist)

		if distU < borderW && distV < borderW {
			// Symmetric corner brick so all 4 corners match identically across periodic wrap.
			brickHash = 0.52
			mU := noise.Smoothstep(0.002, 0.007, borderW-distU)
			mV := noise.Smoothstep(0.002, 0.007, borderW-distV)
			bMask = mU * mV
		} else if distV < borderW {
			// Top/bottom horizontal brick course (phase-shifted so no joint sits on u=0/1).
			tu := noise.WrapUnit(u+0.5/bricksPerSide) * bricksPerSide
			idx := noise.WrapMod(int(math.Floor(tu)), bricksPerSide)
			lu := tu - math.Floor(tu)
			edgeU := math.Min(lu, 1.0-lu)
			bMask = noise.Smoothstep(0.035, 0.095, edgeU) * innerMortar
			brickHash = noise.Hash2D(idx, 1, seed^0xa11)
		} else {
			// Left/right vertical brick course (phase-shifted so no joint sits on v=0/1).
			tv := noise.WrapUnit(v+0.5/bricksPerSide) * bricksPerSide
			idx := noise.WrapMod(int(math.Floor(tv)), bricksPerSide)
			lv := tv - math.Floor(tv)
			edgeV := math.Min(lv, 1.0-lv)
			bMask = noise.Smoothstep(0.035, 0.095, edgeV) * innerMortar
			brickHash = noise.Hash2D(1, idx, seed^0xa12)
		}

		brickRedDark := RGB{0.235, 0.142, 0.120}
		brickRedWarm := RGB{0.315, 0.178, 0.142}
		brickCol := lerpRGB(brickRedDark, brickRedWarm, brickHash)
		brickCol = scaleRGB(brickCol, 0.89+grain*0.14+(weather-0.5)*0.10)
		mortarCol := RGB{0.095, 0.088, 0.084}

		col := lerpRGB(scaleRGB(mortarCol, 0.90+grain*0.14), brickCol, bMask)
		h := noise.Lerp(0.16+grain*0.06, 0.66+(brickHash-0.5)*0.08+grain*0.10, bMask)
		rough := noise.Lerp(0.91, 0.80+grain*0.10, bMask)
		return col, h, rough
	}

	// Interior 4x4 carved gothic slate tiles.
	innerSpan := 1.0 - 2.0*borderW
	iu := (u - borderW) / innerSpan
	iv := (v - borderW) / innerSpan

	gx := iu * 4.0
	gy := iv * 4.0
	colIdx := int(math.Floor(gx))
	rowIdx := int(math.Floor(gy))
	if colIdx > 3 {
		colIdx = 3
	}
	if rowIdx > 3 {
		rowIdx = 3
	}
	lu := gx - float64(colIdx)
	lv := gy - float64(rowIdx)

	tileEdge := math.Min(math.Min(lu, 1.0-lu), math.Min(lv, 1.0-lv))
	tileMask := noise.Smoothstep(0.016, 0.044, tileEdge)
	cellHash := noise.Hash2D(colIdx, rowIdx, seed^0xa01)

	// Carved geometric gothic relief varies by tile role: center 2x2 medallion, 4 quatrefoil corners, 8 side diamonds.
	groove := carvedLineMask(tileEdge, 0.085, 0.022)

	isCenter := (colIdx == 1 || colIdx == 2) && (rowIdx == 1 || rowIdx == 2)
	isCorner := (colIdx == 0 || colIdx == 3) && (rowIdx == 0 || rowIdx == 3)

	if isCenter {
		// Unified concentric gothic diamond/octagon medallion across the central 2x2 tiles.
		cu := math.Abs(iu - 0.5)
		cv := math.Abs(iv - 0.5)
		diamond := cu + cv
		square := math.Max(cu, cv)
		g := carvedLineMask(diamond, 0.225, 0.011)
		g = math.Max(g, carvedLineMask(diamond, 0.192, 0.009))
		g = math.Max(g, carvedLineMask(square, 0.132, 0.010))
		g = math.Max(g, carvedLineMask(diamond, 0.118, 0.010))
		g = math.Max(g, carvedLineMask(diamond, 0.072, 0.009))
		g = math.Max(g, carvedLineMask(square, 0.045, 0.008))
		groove = math.Max(groove, g)
	} else if isCorner {
		// Gothic quatrefoil (4-lobed tracery) inscribed in each corner slab.
		du := lu - 0.5
		dv := lv - 0.5
		lobeR := 0.165
		lobeOff := 0.155
		dL := math.Hypot(du+lobeOff, dv) - lobeR
		dR := math.Hypot(du-lobeOff, dv) - lobeR
		dT := math.Hypot(du, dv+lobeOff) - lobeR
		dB := math.Hypot(du, dv-lobeOff) - lobeR
		quatrefoilSDF := math.Min(math.Min(dL, dR), math.Min(dT, dB))
		g := carvedLineMask(quatrefoilSDF, 0.0, 0.028)
		g = math.Max(g, carvedLineMask(math.Hypot(du, dv), 0.37, 0.022))
		g = math.Max(g, carvedLineMask(math.Hypot(du, dv), 0.09, 0.020))
		groove = math.Max(groove, g)
	} else {
		// Side border slabs: gothic diamond + diagonal tracery.
		au := math.Abs(lu - 0.5)
		av := math.Abs(lv - 0.5)
		diam := au + av
		g := carvedLineMask(diam, 0.35, 0.024)
		g = math.Max(g, carvedLineMask(diam, 0.22, 0.020))
		if math.Max(au, av) < 0.36 {
			g = math.Max(g, carvedLineMask(math.Abs(au-av), 0.0, 0.022))
		}
		groove = math.Max(groove, g)
	}
	groove *= tileMask

	// Subtle outer border shadow right next to the brick frame.
	frameShadow := noise.Smoothstep(0.0, 0.045, math.Min(math.Min(iu, 1.0-iu), math.Min(iv, 1.0-iv)))

	slateA := RGB{0.198, 0.206, 0.218}
	slateB := RGB{0.164, 0.172, 0.186}
	slabCol := lerpRGB(slateA, slateB, cellHash)
	slabCol = scaleRGB(slabCol, 0.86+grain*0.22+noise.Smoothstep(0.76, 0.94, vein)*0.09+(weather-0.5)*0.08)
	slabCol = scaleRGB(slabCol, 0.88+0.12*frameShadow)
	slabCol = scaleRGB(slabCol, 1.0-groove*0.28)

	mortarCol := RGB{0.088, 0.094, 0.104}
	col := lerpRGB(mortarCol, slabCol, tileMask)
	h := noise.Lerp(0.14, 0.72+grain*0.09+(cellHash-0.5)*0.04-groove*0.21, tileMask)
	rough := noise.Lerp(0.87, 0.66+grain*0.12+groove*0.16, tileMask)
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
