package pbr

import (
	"fmt"
	"image"
	"image/color"
	"math"

	"zombicide/floor-pipeline/internal/manifest"
	"zombicide/floor-pipeline/internal/noise"
)

// GenerateDecal deterministically synthesizes an alpha-blended floor decal (512x512).
// Outer border pixels are guaranteed strictly transparent (alpha == 0) to prevent edge clipping.
func GenerateDecal(spec manifest.DecalSpec, size int, baseSeed uint64) (*image.NRGBA, error) {
	seed := noise.SplitMix64(baseSeed ^ (spec.SeedOffset * 0xbf58476d1ce4e5b9))
	img := image.NewNRGBA(image.Rect(0, 0, size, size))

	const borderMargin = 4
	invSize := 1.0 / float64(size)

	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			if x < borderMargin || x >= size-borderMargin || y < borderMargin || y >= size-borderMargin {
				img.SetNRGBA(x, y, color.NRGBA{0, 0, 0, 0})
				continue
			}

			u := (float64(x) + 0.5) * invSize
			v := (float64(y) + 0.5) * invSize
			dx := (u - 0.5) * 2.0
			dy := (v - 0.5) * 2.0
			r := math.Hypot(dx, dy)

			// Smooth rectangular safety fade before the borderMargin.
			edgeFadeX := noise.Smoothstep(0.0, 0.08, math.Min(u, 1.0-u))
			edgeFadeY := noise.Smoothstep(0.0, 0.08, math.Min(v, 1.0-v))
			safetyFade := edgeFadeX * edgeFadeY

			var c RGB
			var alpha float64

			switch spec.ID {
			case "decal_puddle":
				c, alpha = evalDecalPuddle(u, v, r, seed)
			case "decal_moss_patch":
				c, alpha = evalDecalMossPatch(u, v, r, seed)
			case "decal_cracks":
				c, alpha = evalDecalCracks(u, v, dx, dy, r, seed)
			case "decal_soot":
				c, alpha = evalDecalSoot(u, v, r, seed)
			case "decal_leaves":
				c, alpha = evalDecalLeaves(u, v, r, seed)
			case "decal_cart_tracks":
				c, alpha = evalDecalCartTracks(u, v, dx, dy, seed)
			default:
				return nil, fmt.Errorf("unknown decal id: %q", spec.ID)
			}

			alpha = noise.Clamp(alpha*safetyFade, 0, 1)
			c = clampRGB(c)
			if alpha < 0.004 {
				img.SetNRGBA(x, y, color.NRGBA{0, 0, 0, 0})
				continue
			}
			img.SetNRGBA(x, y, color.NRGBA{
				R: toUint8(c.R),
				G: toUint8(c.G),
				B: toUint8(c.B),
				A: toUint8(alpha),
			})
		}
	}

	return img, nil
}

func evalDecalPuddle(u, v, r float64, seed uint64) (RGB, float64) {
	shape := noise.FBM2D(u, v, 3, 3, 4, 0.55, seed^0x11)
	ripple := noise.FBM2D(u, v, 10, 10, 3, 0.5, seed^0x12)
	dist := r + (shape-0.5)*0.48
	alpha := noise.Smoothstep(0.82, 0.42, dist) * 0.85

	deep := RGB{0.08, 0.10, 0.125}
	rim := RGB{0.15, 0.165, 0.185}
	core := noise.Smoothstep(0.70, 0.20, dist)
	c := lerpRGB(rim, deep, core)
	c = scaleRGB(c, 0.90+ripple*0.20)
	return c, alpha
}

func evalDecalMossPatch(u, v, r float64, seed uint64) (RGB, float64) {
	clump := noise.FBM2D(u, v, 4, 4, 4, 0.58, seed^0x21)
	grain := noise.FBM2D(u, v, 20, 20, 3, 0.55, seed^0x22)
	dist := r + (clump-0.5)*0.55
	alpha := noise.Smoothstep(0.80, 0.35, dist) * noise.Smoothstep(0.28, 0.62, clump+0.15)

	c := lerpRGB(RGB{0.13, 0.175, 0.115}, RGB{0.19, 0.23, 0.145}, grain)
	return c, alpha * 0.90
}

func evalDecalCracks(u, v, dx, dy, r float64, seed uint64) (RGB, float64) {
	angle := math.Atan2(dy, dx)
	// Radial crack branches perturbed by periodic fBM.
	angWarp := noise.FBM2D(u, v, 6, 6, 3, 0.5, seed^0x31)
	spokes := math.Abs(math.Sin(angle*3.0 + angWarp*3.2))
	spokeLine := noise.Smoothstep(0.16, 0.02, spokes)

	ridge := noise.RidgedFBM2D(u, v, 8, 8, 4, 0.55, seed^0x32)
	webLine := noise.Smoothstep(0.78, 0.93, ridge)

	radialMask := noise.Smoothstep(0.84, 0.18, r)
	crack := math.Max(spokeLine*0.9, webLine*0.75) * radialMask
	c := RGB{0.06, 0.058, 0.055}
	return c, crack * 0.92
}

func evalDecalSoot(u, v, r float64, seed uint64) (RGB, float64) {
	cloud := noise.FBM2D(u, v, 4, 4, 4, 0.58, seed^0x41)
	speck := noise.FBM2D(u, v, 18, 18, 3, 0.55, seed^0x42)
	dist := r + (cloud-0.5)*0.45
	alpha := noise.Smoothstep(0.86, 0.15, dist) * (0.55 + 0.45*cloud)
	c := lerpRGB(RGB{0.07, 0.068, 0.066}, RGB{0.13, 0.125, 0.12}, speck)
	return c, alpha * 0.85
}

func evalDecalLeaves(u, v, r float64, seed uint64) (RGB, float64) {
	radial := noise.Smoothstep(0.85, 0.35, r)
	if radial <= 0.001 {
		return RGB{}, 0
	}
	w1 := noise.Worley2D(u, v, 14, 14, 0.88, seed^0x51)
	w2 := noise.Worley2D(u+0.03, v-0.02, 22, 22, 0.85, seed^0x52)

	// Sparse oval leaf silhouettes from cellular clusters.
	leaf1 := noise.Smoothstep(0.24, 0.10, w1.F1) * noise.Smoothstep(0.42, 0.56, w1.CellHash)
	leaf2 := noise.Smoothstep(0.26, 0.11, w2.F1) * noise.Smoothstep(0.50, 0.64, w2.CellHash)
	mask := math.Max(leaf1, leaf2*0.85) * radial

	leafBrown := RGB{0.25, 0.19, 0.13}
	leafOchre := RGB{0.31, 0.245, 0.155}
	leafDark := RGB{0.17, 0.135, 0.10}
	c := lerpRGB(leafDark, leafBrown, w1.CellHash)
	if w2.CellHash > 0.65 {
		c = lerpRGB(c, leafOchre, 0.55)
	}
	return c, mask * 0.92
}

func evalDecalCartTracks(u, v, dx, dy float64, seed uint64) (RGB, float64) {
	// Two parallel muddy wheel ruts running along v (dy) with gentle wobble and soft end fade.
	wobble := (noise.FBM2D(u, v, 2, 4, 3, 0.5, seed^0x61) - 0.5) * 0.09
	grit := noise.FBM2D(u, v, 16, 16, 3, 0.55, seed^0x62)

	rutLeft := noise.Smoothstep(0.14, 0.04, math.Abs((dx+wobble)+0.34))
	rutRight := noise.Smoothstep(0.14, 0.04, math.Abs((dx+wobble)-0.34))
	rut := math.Max(rutLeft, rutRight)

	endFade := noise.Smoothstep(0.88, 0.52, math.Abs(dy))
	sideFade := noise.Smoothstep(0.88, 0.68, math.Abs(dx))
	alpha := rut * endFade * sideFade * (0.60 + 0.40*grit)

	c := lerpRGB(RGB{0.13, 0.11, 0.09}, RGB{0.20, 0.175, 0.145}, grit)
	return c, alpha * 0.88
}
