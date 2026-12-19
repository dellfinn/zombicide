package noise

import "math"

// SplitMix64 hashes a 64-bit integer deterministically.
func SplitMix64(x uint64) uint64 {
	x += 0x9e3779b97f4a7c15
	x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9
	x = (x ^ (x >> 27)) * 0x94d049bb133111eb
	return x ^ (x >> 31)
}

// Hash2D returns a deterministic float64 in [0, 1) for integer grid coordinates.
func Hash2D(ix, iy int, seed uint64) float64 {
	h := SplitMix64(uint64(int64(ix))*0x9e3779b185ebca87 ^ uint64(int64(iy))*0xc2b2ae3d27d4eb4f ^ seed)
	return float64(h>>11) * (1.0 / (1 << 53))
}

// WrapMod returns a non-negative remainder a mod n for n > 0.
func WrapMod(a, n int) int {
	r := a % n
	if r < 0 {
		r += n
	}
	return r
}

// WrapUnit wraps a float64 into [0, 1).
func WrapUnit(x float64) float64 {
	f := x - math.Floor(x)
	if f >= 1.0 {
		return 0
	}
	return f
}

// Fade is Perlin's quintic smoothstep curve.
func Fade(t float64) float64 {
	return t * t * t * (t*(t*6-15) + 10)
}

// Lerp performs linear interpolation between a and b.
func Lerp(a, b, t float64) float64 {
	return a + (b-a)*t
}

// Smoothstep clamps and smoothly interpolates x between edge0 and edge1.
func Smoothstep(edge0, edge1, x float64) float64 {
	if edge0 == edge1 {
		if x < edge0 {
			return 0
		}
		return 1
	}
	t := Clamp((x-edge0)/(edge1-edge0), 0, 1)
	return t * t * (3 - 2*t)
}

// Clamp restricts v to [lo, hi].
func Clamp(v, lo, hi float64) float64 {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

// Value2D samples tileable 2D value noise over normalized coordinates u, v in [0, 1).
// Because coordinates wrap modulo (periodX, periodY), the output is strictly toroidal.
func Value2D(u, v float64, periodX, periodY int, seed uint64) float64 {
	if periodX < 1 {
		periodX = 1
	}
	if periodY < 1 {
		periodY = 1
	}
	x := WrapUnit(u) * float64(periodX)
	y := WrapUnit(v) * float64(periodY)

	ix := int(math.Floor(x))
	iy := int(math.Floor(y))
	fx := x - float64(ix)
	fy := y - float64(iy)

	x0 := WrapMod(ix, periodX)
	y0 := WrapMod(iy, periodY)
	x1 := WrapMod(ix+1, periodX)
	y1 := WrapMod(iy+1, periodY)

	ux := Fade(fx)
	uy := Fade(fy)

	n00 := Hash2D(x0, y0, seed)
	n10 := Hash2D(x1, y0, seed)
	n01 := Hash2D(x0, y1, seed)
	n11 := Hash2D(x1, y1, seed)

	nx0 := Lerp(n00, n10, ux)
	nx1 := Lerp(n01, n11, ux)
	return Lerp(nx0, nx1, uy)
}

// FBM2D computes strictly periodic fractal Brownian motion in [0, 1].
func FBM2D(u, v float64, basePeriodX, basePeriodY, octaves int, persistence float64, seed uint64) float64 {
	var sum, ampSum float64
	amp := 1.0
	px, py := basePeriodX, basePeriodY
	for i := 0; i < octaves; i++ {
		sum += amp * Value2D(u, v, px, py, seed+uint64(i)*0x517cc1b727220a95)
		ampSum += amp
		amp *= persistence
		px *= 2
		py *= 2
	}
	if ampSum == 0 {
		return 0
	}
	return sum / ampSum
}

// RidgedFBM2D computes strictly periodic ridged multifractal noise in [0, 1],
// suitable for cracks, stone veins, and sharp creases.
func RidgedFBM2D(u, v float64, basePeriodX, basePeriodY, octaves int, persistence float64, seed uint64) float64 {
	var sum, ampSum float64
	amp := 1.0
	px, py := basePeriodX, basePeriodY
	for i := 0; i < octaves; i++ {
		n := Value2D(u, v, px, py, seed+uint64(i)*0x9e3779b97f4a7c15)
		r := 1.0 - math.Abs(2.0*n-1.0)
		r = r * r
		sum += amp * r
		ampSum += amp
		amp *= persistence
		px *= 2
		py *= 2
	}
	if ampSum == 0 {
		return 0
	}
	return sum / ampSum
}

// WorleySample holds periodic Voronoi/Worley metrics for a sample point.
type WorleySample struct {
	F1       float64 // Distance to nearest feature point (in cell units)
	F2       float64 // Distance to second nearest feature point
	EdgeDist float64 // F2 - F1 (0 on cell border, increases toward cell center)
	CellHash float64 // Deterministic [0, 1) value for the nearest cell
	CellID   uint64  // Deterministic cell identifier
}

// Worley2D computes strictly periodic Voronoi/Worley cellular noise on a toroidal grid.
func Worley2D(u, v float64, cellsX, cellsY int, jitter float64, seed uint64) WorleySample {
	if cellsX < 1 {
		cellsX = 1
	}
	if cellsY < 1 {
		cellsY = 1
	}
	jitter = Clamp(jitter, 0, 0.95)

	x := WrapUnit(u) * float64(cellsX)
	y := WrapUnit(v) * float64(cellsY)

	ix := int(math.Floor(x))
	iy := int(math.Floor(y))
	fx := x - float64(ix)
	fy := y - float64(iy)

	f1 := math.MaxFloat64
	f2 := math.MaxFloat64
	var bestHash float64
	var bestID uint64

	for dy := -1; dy <= 1; dy++ {
		for dx := -1; dx <= 1; dx++ {
			cx := WrapMod(ix+dx, cellsX)
			cy := WrapMod(iy+dy, cellsY)

			ox := 0.5 + (Hash2D(cx, cy, seed^0x123456789abcdef0)-0.5)*jitter
			oy := 0.5 + (Hash2D(cx, cy, seed^0xfedcba9876543210)-0.5)*jitter

			px := float64(dx) + ox - fx
			py := float64(dy) + oy - fy
			d := math.Hypot(px, py)

			if d < f1 {
				f2 = f1
				f1 = d
				bestID = SplitMix64(uint64(cx)<<32 | uint64(cy) ^ seed)
				bestHash = float64(bestID>>11) * (1.0 / (1 << 53))
			} else if d < f2 {
				f2 = d
			}
		}
	}

	return WorleySample{
		F1:       f1,
		F2:       f2,
		EdgeDist: f2 - f1,
		CellHash: bestHash,
		CellID:   bestID,
	}
}

// BrickSample holds periodic brick/plank/flagstone layout information.
type BrickSample struct {
	Mask     float64 // 0 in mortar/seam, 1 on flat brick interior, smooth bevel on edges
	EdgeDist float64 // Distance to nearest brick border (0..0.5)
	LocalU   float64 // [0, 1) horizontal coordinate inside brick
	LocalV   float64 // [0, 1) vertical coordinate inside brick
	CellHash float64 // Deterministic [0, 1) per-brick hash
	Row      int
	Col      int
}

// BrickGrid2D computes a strictly periodic staggered brick/plank/flagstone grid.
// Ensure rows is even when stagger != 0 so row 0 and row (rows) align toroidally.
func BrickGrid2D(u, v float64, cols, rows int, stagger, mortarU, mortarV, bevel float64, seed uint64) BrickSample {
	if cols < 1 {
		cols = 1
	}
	if rows < 1 {
		rows = 1
	}
	// Offset by 0.25 cell on even rows and 0.25+stagger on odd rows so neither row
	// aligns a vertical mortar seam with u=0/1, preventing edge normal discontinuities.
	y := WrapUnit(v+0.5/float64(rows)) * float64(rows)
	row := WrapMod(int(math.Floor(y)), rows)
	lv := y - math.Floor(y)

	shift := 0.25
	if row%2 == 1 {
		shift += stagger
	}
	x := WrapUnit(u+shift/float64(cols)) * float64(cols)
	col := WrapMod(int(math.Floor(x)), cols)
	lu := x - math.Floor(x)

	// Per-brick subtle jitter on seam width without breaking periodicity.
	h := Hash2D(col, row, seed)

	du := math.Min(lu, 1.0-lu)
	dv := math.Min(lv, 1.0-lv)

	mu := Smoothstep(mortarU*0.5, mortarU*0.5+bevel, du)
	mv := Smoothstep(mortarV*0.5, mortarV*0.5+bevel, dv)

	return BrickSample{
		Mask:     mu * mv,
		EdgeDist: math.Min(du, dv),
		LocalU:   lu,
		LocalV:   lv,
		CellHash: h,
		Row:      row,
		Col:      col,
	}
}
