package pbr

import (
	"image"
	"image/color"
	"math"

	"zombicide/floor-pipeline/internal/noise"
)

// RGB represents linear-like normalized [0, 1] color channels.
type RGB struct {
	R, G, B float64
}

func lerpRGB(a, b RGB, t float64) RGB {
	return RGB{
		R: noise.Lerp(a.R, b.R, t),
		G: noise.Lerp(a.G, b.G, t),
		B: noise.Lerp(a.B, b.B, t),
	}
}

func scaleRGB(c RGB, s float64) RGB {
	return RGB{R: c.R * s, G: c.G * s, B: c.B * s}
}

func clampRGB(c RGB) RGB {
	return RGB{
		R: noise.Clamp(c.R, 0, 1),
		G: noise.Clamp(c.G, 0, 1),
		B: noise.Clamp(c.B, 0, 1),
	}
}

func toUint8(v float64) uint8 {
	clamped := noise.Clamp(v, 0, 1)
	return uint8(math.Round(clamped * 255.0))
}

// Luminance computes Rec. 709 relative luminance in [0, 1].
func Luminance(r, g, b float64) float64 {
	return 0.2126*r + 0.7152*g + 0.0722*b
}

// Saturation computes HSV saturation in [0, 1].
func Saturation(r, g, b float64) float64 {
	maxC := math.Max(r, math.Max(g, b))
	minC := math.Min(r, math.Min(g, b))
	if maxC <= 1e-9 {
		return 0
	}
	return (maxC - minC) / maxC
}

// ImageMetrics holds measured quality metrics for an RGBA image.
type ImageMetrics struct {
	MeanLuminance      float64
	MeanSaturation     float64
	HorizontalSeamDiff float64
	VerticalSeamDiff   float64
	MaxEdgeSeamDelta   float64
	MeanNormalZ        float64
}

// MeasureImage calculates luminance, saturation, edge-seam deltas (0..255 scale), and mean blue channel.
func MeasureImage(img *image.NRGBA) ImageMetrics {
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w == 0 || h == 0 {
		return ImageMetrics{}
	}

	var sumLum, sumSat, sumB float64
	n := float64(w * h)

	for y := 0; y < h; y++ {
		rowOff := y * img.Stride
		for x := 0; x < w; x++ {
			i := rowOff + x*4
			r := float64(img.Pix[i]) / 255.0
			g := float64(img.Pix[i+1]) / 255.0
			bl := float64(img.Pix[i+2]) / 255.0
			sumLum += Luminance(r, g, bl)
			sumSat += Saturation(r, g, bl)
			sumB += float64(img.Pix[i+2])
		}
	}

	var hSeamSum float64
	for y := 0; y < h; y++ {
		left := y * img.Stride
		right := y*img.Stride + (w-1)*4
		dr := math.Abs(float64(img.Pix[left]) - float64(img.Pix[right]))
		dg := math.Abs(float64(img.Pix[left+1]) - float64(img.Pix[right+1]))
		db := math.Abs(float64(img.Pix[left+2]) - float64(img.Pix[right+2]))
		hSeamSum += (dr + dg + db) / 3.0
	}
	hSeam := hSeamSum / float64(h)

	var vSeamSum float64
	topRow := 0
	botRow := (h - 1) * img.Stride
	for x := 0; x < w; x++ {
		top := topRow + x*4
		bot := botRow + x*4
		dr := math.Abs(float64(img.Pix[top]) - float64(img.Pix[bot]))
		dg := math.Abs(float64(img.Pix[top+1]) - float64(img.Pix[bot+1]))
		db := math.Abs(float64(img.Pix[top+2]) - float64(img.Pix[bot+2]))
		vSeamSum += (dr + dg + db) / 3.0
	}
	vSeam := vSeamSum / float64(w)

	return ImageMetrics{
		MeanLuminance:      sumLum / n,
		MeanSaturation:     sumSat / n,
		HorizontalSeamDiff: hSeam,
		VerticalSeamDiff:   vSeam,
		MaxEdgeSeamDelta:   math.Max(hSeam, vSeam),
		MeanNormalZ:        sumB / n,
	}
}

// NormalizeAlbedo adjusts an albedo image point-wise so that its mean luminance converges
// to targetLum and its mean saturation stays at or below maxSat while keeping seamless edges intact.
func NormalizeAlbedo(img *image.NRGBA, targetLum, maxSat float64) {
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w == 0 || h == 0 {
		return
	}

	// Work in float buffer to avoid repeated quantization banding.
	buf := make([]RGB, w*h)
	for y := 0; y < h; y++ {
		rowOff := y * img.Stride
		for x := 0; x < w; x++ {
			i := rowOff + x*4
			buf[y*w+x] = RGB{
				R: float64(img.Pix[i]) / 255.0,
				G: float64(img.Pix[i+1]) / 255.0,
				B: float64(img.Pix[i+2]) / 255.0,
			}
		}
	}

	// Step 1: Softly cap saturation if mean saturation exceeds maxSat.
	var sumSat float64
	for _, c := range buf {
		sumSat += Saturation(c.R, c.G, c.B)
	}
	meanSat := sumSat / float64(len(buf))
	if meanSat > maxSat && meanSat > 1e-6 {
		satScale := (maxSat * 0.92) / meanSat
		for idx, c := range buf {
			l := Luminance(c.R, c.G, c.B)
			buf[idx] = clampRGB(RGB{
				R: l + (c.R-l)*satScale,
				G: l + (c.G-l)*satScale,
				B: l + (c.B-l)*satScale,
			})
		}
	}

	// Step 2: Converge mean luminance to targetLum in up to 5 multiplicative passes.
	for pass := 0; pass < 5; pass++ {
		var sumLum float64
		for _, c := range buf {
			sumLum += Luminance(c.R, c.G, c.B)
		}
		meanLum := sumLum / float64(len(buf))
		if math.Abs(meanLum-targetLum) < 0.002 || meanLum <= 1e-6 {
			break
		}
		gain := targetLum / meanLum
		for idx, c := range buf {
			buf[idx] = clampRGB(scaleRGB(c, gain))
		}
	}

	// Write back to NRGBA.
	for y := 0; y < h; y++ {
		rowOff := y * img.Stride
		for x := 0; x < w; x++ {
			c := buf[y*w+x]
			i := rowOff + x*4
			img.Pix[i] = toUint8(c.R)
			img.Pix[i+1] = toUint8(c.G)
			img.Pix[i+2] = toUint8(c.B)
			img.Pix[i+3] = 255
		}
	}
}

// HeightToNormal computes an OpenGL/Three.js tangent-space normal map from a periodic heightmap
// using a 3x3 Sobel filter with toroidal boundary wrapping. Neutral flat surface is #8080FF.
func HeightToNormal(height []float64, w, h int, strength float64) *image.NRGBA {
	out := image.NewNRGBA(image.Rect(0, 0, w, h))
	sample := func(x, y int) float64 {
		wx := noise.WrapMod(x, w)
		wy := noise.WrapMod(y, h)
		return height[wy*w+wx]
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

			// Periodic 3x3 Sobel derivatives (OpenGL Y-up convention).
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

// RoughnessToImage converts a [0, 1] scalar roughness buffer to a grayscale NRGBA image.
func RoughnessToImage(rough []float64, w, h int) *image.NRGBA {
	out := image.NewNRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		rowOff := y * out.Stride
		for x := 0; x < w; x++ {
			v := toUint8(rough[y*w+x])
			i := rowOff + x*4
			out.Pix[i] = v
			out.Pix[i+1] = v
			out.Pix[i+2] = v
			out.Pix[i+3] = 255
		}
	}
	return out
}
