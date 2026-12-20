package pbr

import (
	"fmt"
	"image"
	"image/color"
	"math"
	"runtime"
	"sync"

	"zombicide/floor-pipeline/internal/noise"
)

// Shared road contract constants synchronized with Agents 02, 03, and 04.
const (
	RoadTextureBaseURL = "/textures/floor/roads"
	RoadLayerY         = 0.0015

	RoadMaskNorth = 1
	RoadMaskEast  = 2
	RoadMaskSouth = 4
	RoadMaskWest  = 8

	RoadMinLuminance  = 0.21
	RoadMaxLuminance  = 0.30
	RoadMaxSaturation = 0.24
	RoadMinNormalZ    = 180.0

	// Canonical road cross-section geometry (centered at 0.5 along connectable edges):
	//   |t - 0.5| < roadHalfWidth                      => cobblestone carriageway (width 0.44)
	//   roadHalfWidth <= |t - 0.5| < roadCurbOuter     => dressed slate curb (width 0.065 each side)
	//   |t - 0.5| >= roadCurbOuter                     => sidewalk flagstones
	roadHalfWidth = 0.22
	roadCurbWidth = 0.065
	roadCurbOuter = roadHalfWidth + roadCurbWidth // 0.285

	roadCobbleCols = 14
	roadCobbleRows = 16
	roadCurbRows   = 8
)

// RoadVariantSpec defines one of the 6 reserved modular road textures.
type RoadVariantSpec struct {
	ID              string
	Connectors      []string
	ConnectorMask   int
	TargetLuminance float64
	MaxSaturation   float64
	NormalStrength  float64
	WrapNormalX     bool
	WrapNormalY     bool
}

// RoadCatalog returns the 6 reserved modular road variants in canonical order.
func RoadCatalog() []RoadVariantSpec {
	return []RoadVariantSpec{
		{
			ID:              "road_cobble_straight",
			Connectors:      []string{"N", "S"},
			ConnectorMask:   RoadMaskNorth | RoadMaskSouth,
			TargetLuminance: 0.255,
			MaxSaturation:   0.20,
			NormalStrength:  2.2,
			WrapNormalX:     false,
			WrapNormalY:     true,
		},
		{
			ID:              "road_cobble_curve",
			Connectors:      []string{"E", "S"},
			ConnectorMask:   RoadMaskEast | RoadMaskSouth,
			TargetLuminance: 0.255,
			MaxSaturation:   0.20,
			NormalStrength:  2.2,
			WrapNormalX:     false,
			WrapNormalY:     false,
		},
		{
			ID:              "road_cobble_tee",
			Connectors:      []string{"E", "W", "S"},
			ConnectorMask:   RoadMaskEast | RoadMaskWest | RoadMaskSouth,
			TargetLuminance: 0.255,
			MaxSaturation:   0.20,
			NormalStrength:  2.2,
			WrapNormalX:     true,
			WrapNormalY:     false,
		},
		{
			ID:              "road_cobble_cross",
			Connectors:      []string{"N", "E", "S", "W"},
			ConnectorMask:   RoadMaskNorth | RoadMaskEast | RoadMaskSouth | RoadMaskWest,
			TargetLuminance: 0.255,
			MaxSaturation:   0.20,
			NormalStrength:  2.3,
			WrapNormalX:     true,
			WrapNormalY:     true,
		},
		{
			ID:              "road_cobble_to_dirt",
			Connectors:      []string{"N"},
			ConnectorMask:   RoadMaskNorth,
			TargetLuminance: 0.255,
			MaxSaturation:   0.23,
			NormalStrength:  2.3,
			WrapNormalX:     false,
			WrapNormalY:     false,
		},
		{
			ID:              "road_cobble_moss_alley",
			Connectors:      []string{"N", "S"},
			ConnectorMask:   RoadMaskNorth | RoadMaskSouth,
			TargetLuminance: 0.250,
			MaxSaturation:   0.23,
			NormalStrength:  2.3,
			WrapNormalX:     false,
			WrapNormalY:     true,
		},
	}
}

// LookupRoadVariant finds a RoadVariantSpec by ID.
func LookupRoadVariant(id string) (RoadVariantSpec, bool) {
	for _, spec := range RoadCatalog() {
		if spec.ID == id {
			return spec, true
		}
	}
	return RoadVariantSpec{}, false
}

// GenerateRoadVariant deterministically synthesizes Albedo, Normal, and Roughness maps
// for one of the 6 modular road textures.
func GenerateRoadVariant(spec RoadVariantSpec, size int, baseSeed uint64) (*TileSet, error) {
	if size <= 0 {
		return nil, fmt.Errorf("invalid texture size %d", size)
	}
	evalFn, err := roadEvaluator(spec.ID)
	if err != nil {
		return nil, err
	}

	// Shared deterministic seed derived from baseSeed so stone scale, palette,
	// and connecting-edge phase match across all 6 modular road variants.
	seed := noise.SplitMix64(baseSeed ^ 0x524f41445f504252)

	albedoImg := image.NewNRGBA(image.Rect(0, 0, size, size))
	heightBuf := make([]float64, size*size)
	roughBuf := make([]float64, size*size)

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
					roughBuf[bufOff+x] = noise.Clamp(rVal, 0.08, 0.98)
				}
			}
		}(yStart, yEnd)
	}
	wg.Wait()

	NormalizeAlbedo(albedoImg, spec.TargetLuminance, spec.MaxSaturation)
	resScaledStrength := spec.NormalStrength * (float64(size) / 1024.0)
	normalImg := heightToRoadNormal(heightBuf, size, size, resScaledStrength, spec.WrapNormalX, spec.WrapNormalY)
	roughImg := RoughnessToImage(roughBuf, size, size)

	return &TileSet{
		Albedo:    albedoImg,
		Normal:    normalImg,
		Roughness: roughImg,
	}, nil
}

func roadEvaluator(id string) (pixelEvalFn, error) {
	switch id {
	case "road_cobble_straight":
		return evalRoadCobbleStraight, nil
	case "road_cobble_curve":
		return evalRoadCobbleCurve, nil
	case "road_cobble_tee":
		return evalRoadCobbleTee, nil
	case "road_cobble_cross":
		return evalRoadCobbleCross, nil
	case "road_cobble_to_dirt":
		return evalRoadCobbleToDirt, nil
	case "road_cobble_moss_alley":
		return evalRoadCobbleMossAlley, nil
	default:
		return nil, fmt.Errorf("unknown road variant id: %q", id)
	}
}

// heightToRoadNormal builds an OpenGL/Three.js tangent-space normal map from a heightfield,
// wrapping toroidally along periodic axes and clamping along non-periodic axes.
func heightToRoadNormal(height []float64, w, h int, strength float64, wrapX, wrapY bool) *image.NRGBA {
	out := image.NewNRGBA(image.Rect(0, 0, w, h))
	sample := func(x, y int) float64 {
		if wrapX {
			x = noise.WrapMod(x, w)
		} else if x < 0 {
			x = 0
		} else if x >= w {
			x = w - 1
		}
		if wrapY {
			y = noise.WrapMod(y, h)
		} else if y < 0 {
			y = 0
		} else if y >= h {
			y = h - 1
		}
		return height[y*w+x]
	}

	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			tl := sample(x-1, y-1)
			t := sample(x, y-1)
			tr := sample(x+1, y-1)
			l := sample(x-1, y)
			r := sample(x+1, y)
			bl := sample(x-1, y+1)
			b := sample(x, y+1)
			br := sample(x+1, y+1)

			dx := (tr + 2*r + br) - (tl + 2*l + bl)
			dy := (tl + 2*t + tr) - (bl + 2*b + br)

			nx := -dx * strength
			ny := -dy * strength
			nz := 1.0
			invLen := 1.0 / math.Sqrt(nx*nx+ny*ny+nz*nz)
			nx *= invLen
			ny *= invLen
			nz *= invLen

			out.SetNRGBA(x, y, color.NRGBA{
				R: toUint8(nx*0.5 + 0.5),
				G: toUint8(ny*0.5 + 0.5),
				B: toUint8(nz*0.5 + 0.5),
				A: 255,
			})
		}
	}
	return out
}

// RoadEdge identifies one of the 4 cardinal borders of a road tile.
type RoadEdge int

const (
	EdgeNorth RoadEdge = iota // y = 0, indexed by x in [0, w)
	EdgeEast                  // x = w-1, indexed by y in [0, h)
	EdgeSouth                 // y = h-1, indexed by x in [0, w)
	EdgeWest                  // x = 0, indexed by y in [0, h)
)

// MeasureEdgeDelta returns the mean per-channel RGB difference (0..255 scale) between
// edgeA of imgA and edgeB of imgB. If reverseB is true, edgeB is traversed in reverse order.
func MeasureEdgeDelta(imgA *image.NRGBA, edgeA RoadEdge, imgB *image.NRGBA, edgeB RoadEdge, reverseB bool) float64 {
	bA := imgA.Bounds()
	bB := imgB.Bounds()
	wA, hA := bA.Dx(), bA.Dy()
	wB, hB := bB.Dx(), bB.Dy()
	n := wA
	if edgeA == EdgeEast || edgeA == EdgeWest {
		n = hA
	}
	if n == 0 || wB == 0 || hB == 0 {
		return 255
	}

	sampleEdge := func(img *image.NRGBA, edge RoadEdge, idx, w, h int) color.NRGBA {
		switch edge {
		case EdgeNorth:
			return img.NRGBAAt(idx, 0)
		case EdgeSouth:
			return img.NRGBAAt(idx, h-1)
		case EdgeWest:
			return img.NRGBAAt(0, idx)
		case EdgeEast:
			return img.NRGBAAt(w-1, idx)
		default:
			return color.NRGBA{}
		}
	}

	var sum float64
	for i := 0; i < n; i++ {
		j := i
		if reverseB {
			j = n - 1 - i
		}
		cA := sampleEdge(imgA, edgeA, i, wA, hA)
		cB := sampleEdge(imgB, edgeB, j, wB, hB)
		dr := math.Abs(float64(cA.R) - float64(cB.R))
		dg := math.Abs(float64(cA.G) - float64(cB.G))
		db := math.Abs(float64(cA.B) - float64(cB.B))
		sum += (dr + dg + db) / 3.0
	}
	return sum / float64(n)
}

// ============================================================================
// Shared Road Material Primitives (Rounded Cobbles, Dressed Slate Curbs, Slabs)
// ============================================================================

// roundedRectMask computes a smooth rounded-corner stone mask inside [0, 1] x [0, 1]
// with organic chipped-edge jitter so medieval stones never look like sterile rectangles.
func roundedRectMask(lu, lv, halfU, halfV, radius, edgeSoft, chip float64) (mask, dome float64) {
	qx := math.Abs(lu-0.5) - (halfU - radius)
	qy := math.Abs(lv-0.5) - (halfV - radius)
	outD := math.Hypot(math.Max(qx, 0), math.Max(qy, 0))
	inD := math.Min(math.Max(qx, qy), 0)
	// Signed distance: negative inside stone, positive in mortar.
	sdf := outD + inD - radius + chip
	mask = 1.0 - noise.Smoothstep(-edgeSoft, edgeSoft, sdf)
	// Smooth convex pillowing from edge toward stone center.
	depth := noise.Clamp(-sdf/math.Max(halfU, 0.05), 0, 1)
	dome = math.Sqrt(depth)
	return mask, dome
}

// sampleRoadCobbles evaluates organic rounded medieval cobblestones.
// At alongS = 0 or 1, BrickGrid2D lands on row=0, lv=0.5 for any even rows count,
// guaranteeing seamless continuity across straight, curve, tee, cross, and dirt tiles.
func sampleRoadCobbles(crossT, alongS float64, cols, rows int, u, v float64, seed uint64) (RGB, float64, float64, float64) {
	// Organic warp fades smoothly to 0 at alongS = 0 and 1 so tile edges align strictly.
	warpFade := math.Sin(noise.WrapUnit(alongS) * math.Pi)
	wu := (noise.FBM2D(crossT, alongS, 6, 6, 3, 0.52, seed^0x1101) - 0.5) * 0.011 * warpFade
	wv := (noise.FBM2D(crossT, alongS, 6, 6, 3, 0.52, seed^0x1102) - 0.5) * 0.011 * warpFade

	brick := noise.BrickGrid2D(crossT+wu, alongS+wv, cols, rows, 0.5, 0.06, 0.08, 0.05, seed^0x1103)
	grain := noise.FBM2D(u, v, 20, 20, 4, 0.54, seed^0x1104)
	finePit := noise.FBM2D(u, v, 48, 48, 3, 0.55, seed^0x1107)
	macro := noise.FBM2D(u, v, 4, 4, 3, 0.5, seed^0x1105)
	dirtInJoints := noise.FBM2D(u, v, 8, 8, 3, 0.55, seed^0x1106)

	// Rounded stone profile with subtle chiseled irregularity (also faded at connecting borders).
	chip := (grain - 0.5) * 0.075 * (0.35 + 0.65*warpFade)
	stoneMask, dome := roundedRectMask(brick.LocalU, brick.LocalV, 0.435, 0.425, 0.14, 0.045, chip)

	mortarCol := lerpRGB(RGB{0.125, 0.115, 0.10}, RGB{0.185, 0.16, 0.13}, dirtInJoints)
	stoneCool := RGB{0.27, 0.282, 0.305}
	stoneMid := RGB{0.245, 0.25, 0.258}
	stoneWarm := RGB{0.285, 0.262, 0.235}

	stoneCol := lerpRGB(stoneCool, stoneMid, brick.CellHash)
	if brick.CellHash > 0.64 {
		stoneCol = lerpRGB(stoneCol, stoneWarm, (brick.CellHash-0.64)/0.36*0.65)
	}
	// Subtle top-to-bottom bevel lighting & micro-pitting for tactile 3D relief.
	bevelShade := 0.90 + dome*0.16 + (0.5-brick.LocalV)*0.07
	stoneCol = scaleRGB(stoneCol, bevelShade*(0.84+grain*0.20+finePit*0.10+(macro-0.5)*0.10))

	// Dusty dirt creeping slightly onto low edges of stones.
	edgeDust := (1.0 - dome) * noise.Smoothstep(0.42, 0.78, dirtInJoints) * 0.35
	stoneCol = lerpRGB(stoneCol, mortarCol, edgeDust)

	col := lerpRGB(mortarCol, stoneCol, stoneMask)

	hMortar := 0.15 + grain*0.06
	hStone := 0.50 + (brick.CellHash-0.5)*0.09 + dome*0.22 + (grain-0.5)*0.06 + (finePit-0.5)*0.04
	h := noise.Lerp(hMortar, hStone, stoneMask)

	rough := noise.Lerp(0.93, 0.75+grain*0.14+(1.0-dome)*0.06, stoneMask)
	return col, h, rough, stoneMask
}

// sampleSlateCurb evaluates dressed medieval slate curb blocks running along alongS,
// with curbLocalT in [0, 1] from road-side edge (0) to sidewalk-side edge (1).
func sampleSlateCurb(curbLocalT, alongS float64, curbRows int, u, v float64, seed uint64) (RGB, float64, float64) {
	y := noise.WrapUnit(alongS+0.5/float64(curbRows)) * float64(curbRows)
	row := noise.WrapMod(int(math.Floor(y)), curbRows)
	lv := y - math.Floor(y)
	cellHash := noise.Hash2D(row, 7, seed^0x2201)

	grain := noise.FBM2D(u, v, 20, 20, 4, 0.52, seed^0x2202)
	chip := noise.RidgedFBM2D(u, v, 12, 12, 3, 0.52, seed^0x2203)

	// Narrow, realistic mortar joint between carved curb blocks.
	dv := math.Min(lv, 1.0-lv)
	jointChip := (grain - 0.5) * 0.014
	jointMask := noise.Smoothstep(0.014, 0.044, dv+jointChip)

	// Rounded stone shoulders on road-facing and sidewalk-facing curb edges.
	dt := math.Min(curbLocalT, 1.0-curbLocalT)
	edgeBevel := noise.Smoothstep(0.0, 0.16, dt)

	curbA := RGB{0.305, 0.32, 0.342}
	curbB := RGB{0.255, 0.268, 0.288}
	stoneCol := lerpRGB(curbA, curbB, cellHash)
	stoneCol = scaleRGB(stoneCol, 0.85+grain*0.22+noise.Smoothstep(0.74, 0.94, chip)*0.07)

	// Worn bevel highlight along the road-facing top shoulder of the curb.
	highlight := noise.Smoothstep(0.08, 0.24, curbLocalT) * (1.0 - noise.Smoothstep(0.24, 0.52, curbLocalT))
	stoneCol = scaleRGB(stoneCol, 1.0+highlight*0.09)

	// Subtle darkening right against the sidewalk/road contact line.
	stoneCol = scaleRGB(stoneCol, 0.88+0.12*edgeBevel)

	jointCol := RGB{0.115, 0.112, 0.115}
	col := lerpRGB(jointCol, stoneCol, jointMask*noise.Lerp(0.62, 1.0, edgeBevel))

	h := noise.Lerp(0.30, 0.82+(cellHash-0.5)*0.04+grain*0.05, jointMask*edgeBevel)
	rough := noise.Lerp(0.91, 0.70+grain*0.12, jointMask)
	return col, h, rough
}

// sampleSidewalk evaluates weathered medieval ashlar/flagstone sidewalk blocks outside the curb.
func sampleSidewalk(u, v float64, seed uint64) (RGB, float64, float64) {
	wu, wv := periodicWarp(u, v, 5, 0.008, seed^0x3304)
	brick := noise.BrickGrid2D(wu, wv, 6, 6, 0.5, 0.04, 0.04, 0.03, seed^0x3301)
	grain := noise.FBM2D(u, v, 18, 18, 4, 0.54, seed^0x3302)
	macro := noise.FBM2D(u, v, 4, 4, 3, 0.5, seed^0x3303)
	crack := noise.RidgedFBM2D(u, v, 8, 8, 3, 0.52, seed^0x3305)

	chip := (grain - 0.5) * 0.045
	slabMask, dome := roundedRectMask(brick.LocalU, brick.LocalV, 0.455, 0.455, 0.09, 0.032, chip)

	mortarCol := lerpRGB(RGB{0.135, 0.125, 0.11}, RGB{0.175, 0.155, 0.13}, macro)
	slabA := RGB{0.275, 0.28, 0.292}
	slabB := RGB{0.23, 0.235, 0.245}
	slabCol := lerpRGB(slabA, slabB, brick.CellHash)
	slabCol = scaleRGB(slabCol, (0.91+dome*0.13)*(0.84+grain*0.24+(macro-0.5)*0.11))

	// Faint weathering hairline cracks on sidewalk slabs.
	crackMask := noise.Smoothstep(0.84, 0.94, crack) * slabMask * 0.45
	slabCol = scaleRGB(slabCol, 1.0-crackMask*0.35)

	col := lerpRGB(mortarCol, slabCol, slabMask)
	h := noise.Lerp(0.32, 0.72+(brick.CellHash-0.5)*0.06+dome*0.08+grain*0.06-crackMask*0.10, slabMask)
	rough := noise.Lerp(0.92, 0.76+grain*0.12, slabMask)
	return col, h, rough
}

// applyGutterGrime darkens and roughens the narrow gutter crease right where the carriageway meets the curb.
func applyGutterGrime(col RGB, h, rough, distFromRoadEdge, u, v float64, seed uint64) (RGB, float64, float64) {
	gutter := math.Exp(-math.Pow((distFromRoadEdge+0.012)/0.022, 2.0))
	grimeNoise := noise.FBM2D(u, v, 10, 10, 3, 0.55, seed^0x4401)
	gMask := gutter * (0.45 + 0.55*grimeNoise)
	gutterCol := RGB{0.15, 0.135, 0.112}
	col = lerpRGB(col, gutterCol, gMask*0.54)
	h = h - gMask*0.08
	rough = noise.Lerp(rough, 0.93, gMask*0.52)
	return col, h, rough
}

// composeRoadSection blends carriageway, curb, and sidewalk using exact signed distance `d`:
//
//	d <= 0: carriageway
//	0 < d < roadCurbWidth: slate curb
//	d >= roadCurbWidth: sidewalk
func composeRoadSection(d, crossT, alongS float64, cobbleCols, cobbleRows, curbRows int, u, v float64, seed uint64) (RGB, float64, float64, float64) {
	const blendW = 0.007

	cRoad, hRoad, rRoad, stoneMask := sampleRoadCobbles(crossT, alongS, cobbleCols, cobbleRows, u, v, seed)
	cRoad, hRoad, rRoad = applyGutterGrime(cRoad, hRoad, rRoad, d, u, v, seed)

	if d <= -blendW {
		return cRoad, hRoad, rRoad, stoneMask
	}

	curbLocalT := noise.Clamp(d/roadCurbWidth, 0, 1)
	cCurb, hCurb, rCurb := sampleSlateCurb(curbLocalT, alongS, curbRows, u, v, seed)

	if d < roadCurbWidth-blendW {
		t := noise.Smoothstep(-blendW, blendW, d)
		return lerpRGB(cRoad, cCurb, t), noise.Lerp(hRoad, hCurb, t), noise.Lerp(rRoad, rCurb, t), stoneMask * (1.0 - t)
	}

	cSide, hSide, rSide := sampleSidewalk(u, v, seed)
	if d >= roadCurbWidth+blendW {
		return cSide, hSide, rSide, 0
	}

	t := noise.Smoothstep(roadCurbWidth-blendW, roadCurbWidth+blendW, d)
	return lerpRGB(cCurb, cSide, t), noise.Lerp(hCurb, hSide, t), noise.Lerp(rCurb, rSide, t), 0
}

// ============================================================================
// 1. road_cobble_straight (N | S)
// ============================================================================

func evalRoadCobbleStraight(u, v float64, seed uint64) (RGB, float64, float64) {
	d := math.Abs(u-0.5) - roadHalfWidth
	col, h, rough, _ := composeRoadSection(d, u, v, roadCobbleCols, roadCobbleRows, roadCurbRows, u, v, seed)
	return col, h, rough
}

// ============================================================================
// 2. road_cobble_curve (E | S)
// ============================================================================

func evalRoadCobbleCurve(u, v float64, seed uint64) (RGB, float64, float64) {
	// Quarter-circle centered at bottom-right corner (1, 1):
	//   At South edge (v=1): r = 1-u, theta = 0     => crossT = 1-r = u, alongS = 0
	//   At East edge  (u=1): r = 1-v, theta = pi/2  => crossT = 1-r = v, alongS = 1 (wraps to 0)
	du := 1.0 - u
	dv := 1.0 - v
	r := math.Hypot(du, dv)
	theta := math.Atan2(dv, du) // [0, pi/2]

	crossT := 1.0 - r
	alongS := theta / (math.Pi * 0.5)
	d := math.Abs(r-0.5) - roadHalfWidth

	// 12 even radial cobble rows along the 90-degree arc align identically at alongS=0 and alongS=1.
	col, h, rough, _ := composeRoadSection(d, crossT, alongS, roadCobbleCols, 12, 6, u, v, seed)
	return col, h, rough
}

// ============================================================================
// 3. road_cobble_tee (E | W | S)
// ============================================================================

func evalRoadCobbleTee(u, v float64, seed uint64) (RGB, float64, float64) {
	// Top half (v < 0.5): straight E-W sidewalk and curb along North side.
	if v < 0.5 {
		d := (0.5 - v) - roadHalfWidth
		col, h, rough, _ := composeRoadSection(d, v, u, roadCobbleCols, roadCobbleRows, roadCurbRows, u, v, seed)
		return col, h, rough
	}

	// Bottom half (v >= 0.5): two rounded inner corners at SW (0,1) and SE (1,1).
	var rCorner, alongCorner float64
	if u < 0.5 {
		rCorner = math.Hypot(u, 1.0-v)
		alongCorner = math.Atan2(1.0-v, u) / (math.Pi * 0.5)
	} else {
		rCorner = math.Hypot(1.0-u, 1.0-v)
		alongCorner = math.Atan2(1.0-v, 1.0-u) / (math.Pi * 0.5)
	}

	d := (0.5 - rCorner) - roadHalfWidth

	// Crisp masonry joint between the E-W main street (v < 0.72) and the South branch (v >= 0.72)
	// avoids ghosted double-exposure between orthogonal cobblestone courses.
	seamDist := v - 0.72
	var cRoad RGB
	var hRoad, rRoad float64
	if seamDist < 0 {
		cRoad, hRoad, rRoad, _ = sampleRoadCobbles(v, u, roadCobbleCols, roadCobbleRows, u, v, seed)
	} else {
		cRoad, hRoad, rRoad, _ = sampleRoadCobbles(u, v, roadCobbleCols, roadCobbleRows, u, v, seed)
	}
	// Recessed mortar seam along the masonry joint line at v = 0.72.
	jointMask := 1.0 - noise.Smoothstep(0.003, 0.011, math.Abs(seamDist))
	if jointMask > 0.001 && math.Abs(u-0.5) < roadHalfWidth+0.02 {
		cRoad = lerpRGB(cRoad, RGB{0.125, 0.115, 0.10}, jointMask*0.85)
		hRoad = noise.Lerp(hRoad, 0.16, jointMask*0.85)
		rRoad = noise.Lerp(rRoad, 0.92, jointMask*0.85)
	}
	cRoad, hRoad, rRoad = applyGutterGrime(cRoad, hRoad, rRoad, d, u, v, seed)

	const blendW = 0.007
	if d <= -blendW {
		return cRoad, hRoad, rRoad
	}

	curbLocalT := noise.Clamp(d/roadCurbWidth, 0, 1)
	cCurb, hCurb, rCurb := sampleSlateCurb(curbLocalT, alongCorner, 4, u, v, seed)
	if d < roadCurbWidth-blendW {
		t := noise.Smoothstep(-blendW, blendW, d)
		return lerpRGB(cRoad, cCurb, t), noise.Lerp(hRoad, hCurb, t), noise.Lerp(rRoad, rCurb, t)
	}

	cSide, hSide, rSide := sampleSidewalk(u, v, seed)
	if d >= roadCurbWidth+blendW {
		return cSide, hSide, rSide
	}
	t := noise.Smoothstep(roadCurbWidth-blendW, roadCurbWidth+blendW, d)
	return lerpRGB(cCurb, cSide, t), noise.Lerp(hCurb, hSide, t), noise.Lerp(rCurb, rSide, t)
}

// ============================================================================
// 4. road_cobble_cross (N | E | S | W) + Central Cast-Iron Drain Grate
// ============================================================================

func evalRoadCobbleCross(u, v float64, seed uint64) (RGB, float64, float64) {
	cu := math.Min(u, 1.0-u)
	cv := math.Min(v, 1.0-v)
	rCorner := math.Hypot(cu, cv)
	alongCorner := math.Atan2(cv, cu) / (math.Pi * 0.5)
	d := (0.5 - rCorner) - roadHalfWidth

	const blendW = 0.007
	if d >= roadCurbWidth+blendW {
		return sampleSidewalk(u, v, seed)
	}

	dx := u - 0.5
	dy := v - 0.5
	adx := math.Abs(dx)
	ady := math.Abs(dy)
	diamondDist := adx + ady

	// Partition intersection cleanly into:
	//   diamondDist < 0.27  => diagonal diamond paving plaza around the central grate
	//   diamondDist >= 0.27 => N/S arms (ady >= adx) or E/W arms (adx > ady)
	// Crisp mortar seam along diamondDist == 0.27 prevents any ghosting.
	var cRoad RGB
	var hRoad, rRoad float64
	if diamondDist < 0.27 {
		uRot := noise.WrapUnit((dx+dy)*0.70710678 + 0.5)
		vRot := noise.WrapUnit((dx-dy)*0.70710678 + 0.5)
		cRoad, hRoad, rRoad, _ = sampleRoadCobbles(uRot, vRot, 12, 12, u, v, seed^0x5501)
	} else if ady >= adx {
		cRoad, hRoad, rRoad, _ = sampleRoadCobbles(u, v, roadCobbleCols, roadCobbleRows, u, v, seed)
	} else {
		cRoad, hRoad, rRoad, _ = sampleRoadCobbles(v, u, roadCobbleCols, roadCobbleRows, u, v, seed)
	}

	// Clean masonry mortar seam framing the diamond plaza and diagonal arm miter.
	diamondSeam := 1.0 - noise.Smoothstep(0.003, 0.011, math.Abs(diamondDist-0.27))
	miterSeam := 0.0
	if diamondDist >= 0.27 {
		miterSeam = 1.0 - noise.Smoothstep(0.003, 0.010, math.Abs(adx-ady))
	}
	seamMask := math.Max(diamondSeam, miterSeam)
	if seamMask > 0.001 {
		cRoad = lerpRGB(cRoad, RGB{0.12, 0.112, 0.10}, seamMask*0.85)
		hRoad = noise.Lerp(hRoad, 0.15, seamMask*0.85)
		rRoad = noise.Lerp(rRoad, 0.92, seamMask*0.85)
	}

	// Central square stone collar + circular/square cast-iron drain grate at (0.5, 0.5).
	boxDist := math.Max(adx, ady)
	if boxDist < 0.135 {
		cRoad, hRoad, rRoad = overlayCentralDrainGrate(cRoad, hRoad, rRoad, dx, dy, u, v, seed)
	}

	cRoad, hRoad, rRoad = applyGutterGrime(cRoad, hRoad, rRoad, d, u, v, seed)

	if d <= -blendW {
		return cRoad, hRoad, rRoad
	}

	curbLocalT := noise.Clamp(d/roadCurbWidth, 0, 1)
	cCurb, hCurb, rCurb := sampleSlateCurb(curbLocalT, alongCorner, 4, u, v, seed)
	if d < roadCurbWidth-blendW {
		t := noise.Smoothstep(-blendW, blendW, d)
		return lerpRGB(cRoad, cCurb, t), noise.Lerp(hRoad, hCurb, t), noise.Lerp(rRoad, rCurb, t)
	}

	cSide, hSide, rSide := sampleSidewalk(u, v, seed)
	t := noise.Smoothstep(roadCurbWidth-blendW, roadCurbWidth+blendW, d)
	return lerpRGB(cCurb, cSide, t), noise.Lerp(hCurb, hSide, t), noise.Lerp(rCurb, rSide, t)
}

func overlayCentralDrainGrate(baseCol RGB, baseH, baseRough, dx, dy, u, v float64, seed uint64) (RGB, float64, float64) {
	adx := math.Abs(dx)
	ady := math.Abs(dy)
	boxDist := math.Max(adx, ady)
	rad := math.Hypot(dx, dy)

	grain := noise.FBM2D(u, v, 24, 24, 3, 0.5, seed^0x6601)
	rust := noise.FBM2D(u, v, 14, 14, 3, 0.55, seed^0x6602)

	// Dressed stone collar framing the iron drain housing (0.105 .. 0.134).
	if boxDist >= 0.105 {
		bezelT := 1.0 - noise.Smoothstep(0.124, 0.135, boxDist)
		collarInner := noise.Smoothstep(0.105, 0.111, boxDist)
		bezelCol := scaleRGB(RGB{0.265, 0.272, 0.285}, (0.86+grain*0.22)*(0.75+0.25*collarInner))
		return lerpRGB(baseCol, bezelCol, bezelT),
			noise.Lerp(baseH, 0.70+grain*0.04, bezelT),
			noise.Lerp(baseRough, 0.74, bezelT)
	}

	// Cast-iron square frame + inner circular ring + vertical/horizontal grate bars.
	ironBase := lerpRGB(RGB{0.16, 0.168, 0.178}, RGB{0.22, 0.18, 0.15}, noise.Smoothstep(0.45, 0.80, rust)*0.55)
	ironBase = scaleRGB(ironBase, 0.88+grain*0.24)
	holeCol := RGB{0.04, 0.04, 0.045}

	outerRim := noise.Smoothstep(0.085, 0.092, boxDist)
	ringDist := math.Abs(rad - 0.078)
	innerRing := 1.0 - noise.Smoothstep(0.005, 0.011, ringDist)

	barMask := 0.0
	if rad < 0.082 {
		gx := math.Abs(math.Mod(math.Abs(dx)+0.011, 0.022) - 0.011)
		gy := math.Abs(math.Mod(math.Abs(dy)+0.011, 0.022) - 0.011)
		vBar := 1.0 - noise.Smoothstep(0.0032, 0.0052, gx)
		hBar := 1.0 - noise.Smoothstep(0.0032, 0.0052, gy)
		barMask = math.Max(vBar, hBar)
	} else {
		// Recessed cast-iron corner spandrels with subtle bolt relief.
		barMask = 0.86
	}

	metalMask := math.Max(outerRim, math.Max(innerRing, barMask))
	col := lerpRGB(holeCol, ironBase, metalMask)
	h := noise.Lerp(0.07, 0.68+grain*0.05, metalMask)
	rough := noise.Lerp(0.92, 0.44+rust*0.20, metalMask)
	return col, h, rough
}

// ============================================================================
// 5. road_cobble_to_dirt (N cobble -> S packed dirt, cart ruts & puddles)
// ============================================================================

func evalRoadCobbleToDirt(u, v float64, seed uint64) (RGB, float64, float64) {
	d := math.Abs(u-0.5) - roadHalfWidth
	cCobble, hCobble, rCobble, stoneMask := composeRoadSection(d, u, v, roadCobbleCols, roadCobbleRows, roadCurbRows, u, v, seed)

	// Organic broken stone edge around v = 0.45; keep v < 0.14 strictly cobblestone for North edge continuity.
	breakNoise := noise.FBM2D(u, v, 6, 6, 4, 0.55, seed^0x7701)
	edgeBreak := (breakNoise - 0.5) * 0.24
	dirtProgress := noise.Smoothstep(0.36, 0.62, v+edgeBreak) * noise.Smoothstep(0.12, 0.24, v)

	// Packed medieval dirt with gritty micro-relief and clumped mud ridges.
	soilMacro := noise.FBM2D(u, v, 5, 5, 4, 0.55, seed^0x7702)
	soilFine := noise.FBM2D(u, v, 28, 28, 4, 0.56, seed^0x7703)
	mudClump := noise.RidgedFBM2D(u, v, 8, 6, 3, 0.52, seed^0x7707)

	dirtDark := RGB{0.205, 0.175, 0.145}
	dirtMid := RGB{0.285, 0.248, 0.205}
	cDirt := lerpRGB(dirtDark, dirtMid, soilMacro*0.58+soilFine*0.32+mudClump*0.10)
	hDirt := 0.36 + soilMacro*0.16 + soilFine*0.10 + mudClump*0.08
	rDirt := 0.92 - soilFine*0.07

	// Two deep wagon/cart wheel ruts running down the dirt road (around u = 0.37 and u = 0.63).
	rutWobble := (noise.FBM2D(u, v, 2, 4, 2, 0.5, seed^0x7704) - 0.5) * 0.045
	rutL := math.Exp(-math.Pow((u-(0.37+rutWobble))/0.044, 2.0))
	rutR := math.Exp(-math.Pow((u-(0.63+rutWobble))/0.044, 2.0))
	rutMask := math.Max(rutL, rutR) * noise.Smoothstep(0.42, 0.60, v)

	ridgeL := math.Exp(-math.Pow((math.Abs(u-(0.37+rutWobble))-0.062)/0.025, 2.0))
	ridgeR := math.Exp(-math.Pow((math.Abs(u-(0.63+rutWobble))-0.062)/0.025, 2.0))
	ridgeMask := math.Max(ridgeL, ridgeR) * noise.Smoothstep(0.44, 0.62, v)

	cDirt = lerpRGB(cDirt, RGB{0.155, 0.132, 0.108}, rutMask*0.62)
	cDirt = scaleRGB(cDirt, 1.0+ridgeMask*0.10)
	hDirt = hDirt - rutMask*0.22 + ridgeMask*0.12
	rDirt = noise.Lerp(rDirt, 0.68, rutMask*0.55)

	// Angular loose cobblestones scattered into the mud transition zone (v in [0.40, 0.78]).
	wu, wv := periodicWarp(u, v, 8, 0.024, seed^0x7708)
	loose := noise.Worley2D(wu, wv, 13, 13, 0.78, seed^0x7705)
	looseStone := noise.Smoothstep(0.10, 0.24, loose.EdgeDist) *
		noise.Smoothstep(0.32, 0.16, loose.F1) *
		noise.Smoothstep(0.62, 0.72, loose.CellHash) *
		noise.Smoothstep(0.38, 0.52, v) * (1.0 - noise.Smoothstep(0.68, 0.88, v))
	looseCol := lerpRGB(RGB{0.27, 0.275, 0.285}, RGB{0.23, 0.232, 0.24}, loose.CellHash)
	looseCol = scaleRGB(looseCol, 0.88+soilFine*0.22)
	cDirt = lerpRGB(cDirt, looseCol, looseStone*0.90)
	hDirt = hDirt + looseStone*0.20
	rDirt = noise.Lerp(rDirt, 0.78, looseStone*0.75)

	// Small reflective rain puddles pooling in low mud basins and cart ruts (v > 0.56).
	puddleField := noise.FBM2D(u, v, 5, 5, 3, 0.52, seed^0x7706)
	puddleBias := rutMask*0.18 + noise.Smoothstep(0.66, 0.88, v)*0.09
	puddleMask := noise.Smoothstep(0.68, 0.77, puddleField+puddleBias) * noise.Smoothstep(0.56, 0.68, v)
	puddleRim := noise.Smoothstep(0.62, 0.69, puddleField+puddleBias) * (1.0 - puddleMask) * noise.Smoothstep(0.56, 0.68, v)

	// Damp darkened mud rim around puddle, then glossy low-roughness water surface inside.
	cDirt = scaleRGB(cDirt, 1.0-puddleRim*0.16)
	rDirt = noise.Lerp(rDirt, 0.64, puddleRim*0.45)

	puddleCol := RGB{0.15, 0.155, 0.168}
	cDirt = lerpRGB(cDirt, puddleCol, puddleMask*0.76)
	hDirt = noise.Lerp(hDirt, 0.22, puddleMask*0.92)
	rDirt = noise.Lerp(rDirt, 0.18, puddleMask*0.94)

	// Let individual cobble tops emerge through the crumbling border.
	effectiveDirt := noise.Clamp(dirtProgress-(stoneMask*0.18*(1.0-dirtProgress)), 0, 1)
	col := lerpRGB(cCobble, cDirt, effectiveDirt)
	h := noise.Lerp(hCobble, hDirt, effectiveDirt)
	rough := noise.Lerp(rCobble, rDirt, effectiveDirt)
	return col, h, rough
}

// ============================================================================
// 6. road_cobble_moss_alley (N | S) — Cracked cobbles, olive moss & dry leaves
// ============================================================================

func evalRoadCobbleMossAlley(u, v float64, seed uint64) (RGB, float64, float64) {
	d := math.Abs(u-0.5) - roadHalfWidth
	col, h, rough, stoneMask := composeRoadSection(d, u, v, roadCobbleCols, roadCobbleRows, roadCurbRows, u, v, seed)

	// Fade alley overlays cleanly near v = 0 and v = 1 so North/South edges connect seamlessly.
	edgeFade := noise.Smoothstep(0.0, 0.08, v) * noise.Smoothstep(0.0, 0.08, 1.0-v)

	// 1. Cracked cobblestones along the alley carriageway.
	if d < 0.04 {
		wu, wv := periodicWarp(u, v, 5, 0.022, seed^0x8801)
		ridge := noise.RidgedFBM2D(wu, wv, 8, 8, 3, 0.55, seed^0x8802)
		crackMask := noise.Smoothstep(0.79, 0.91, ridge) * stoneMask * edgeFade
		col = lerpRGB(col, RGB{0.075, 0.072, 0.068}, crackMask*0.85)
		h = h - crackMask*0.26
		rough = noise.Lerp(rough, 0.95, crackMask)
	}

	// 2. Desaturated olive-green moss clumping in mortar joints and along the gutters/curbs.
	curbProximity := math.Exp(-math.Pow((math.Abs(u-0.5)-roadHalfWidth)/0.075, 2.0))
	mossMacro := noise.FBM2D(u, v, 6, 6, 4, 0.56, seed^0x8803)
	mossMicro := noise.FBM2D(u, v, 32, 32, 3, 0.58, seed^0x8804)
	creviceBias := (1.0 - stoneMask) * 0.42
	mossScore := mossMacro*0.58 + curbProximity*0.38 + creviceBias + (mossMicro-0.5)*0.24
	mossMask := noise.Smoothstep(0.62, 0.80, mossScore) * edgeFade

	mossCol := lerpRGB(RGB{0.165, 0.21, 0.135}, RGB{0.215, 0.255, 0.16}, mossMicro)
	col = lerpRGB(col, mossCol, mossMask*0.80)
	h = h + mossMask*0.05*(mossMicro-0.25)
	rough = noise.Lerp(rough, 0.94, mossMask*0.80)

	// 3. Dry autumn leaves scattered in organic clusters near the gutters/curbs.
	gutterBand := math.Exp(-math.Pow((math.Abs(u-0.5)-(roadHalfWidth-0.025))/0.065, 2.0))
	lwu, lwv := periodicWarp(u, v, 10, 0.015, seed^0x8807)
	leafCell := noise.Worley2D(lwu, lwv, 24, 24, 0.86, seed^0x8805)
	leafClump := noise.FBM2D(u, v, 5, 5, 3, 0.55, seed^0x8806)
	leafMask := noise.Smoothstep(0.30, 0.14, leafCell.F1) *
		noise.Smoothstep(0.46, 0.60, leafCell.CellHash) *
		noise.Smoothstep(0.36, 0.64, leafClump) *
		gutterBand * edgeFade

	leafCol := lerpRGB(RGB{0.285, 0.205, 0.135}, RGB{0.34, 0.255, 0.16}, leafCell.CellHash)
	col = lerpRGB(col, leafCol, leafMask*0.88)
	h = h + leafMask*0.045
	rough = noise.Lerp(rough, 0.86, leafMask*0.75)

	return col, h, rough
}
