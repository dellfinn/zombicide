package noise

import (
	"math"
	"testing"
)

func TestPeriodicToroidalContinuity(t *testing.T) {
	const seed uint64 = 20261219
	const eps = 1e-12

	for i := 0; i < 32; i++ {
		coord := float64(i) / 32.0

		if diff := math.Abs(Value2D(0, coord, 8, 8, seed) - Value2D(1, coord, 8, 8, seed)); diff > eps {
			t.Fatalf("Value2D X wrap mismatch at v=%.4f: diff=%g", coord, diff)
		}
		if diff := math.Abs(Value2D(coord, 0, 8, 8, seed) - Value2D(coord, 1, 8, 8, seed)); diff > eps {
			t.Fatalf("Value2D Y wrap mismatch at u=%.4f: diff=%g", coord, diff)
		}

		if diff := math.Abs(FBM2D(0, coord, 4, 4, 4, 0.5, seed) - FBM2D(1, coord, 4, 4, 4, 0.5, seed)); diff > eps {
			t.Fatalf("FBM2D X wrap mismatch at v=%.4f: diff=%g", coord, diff)
		}
		if diff := math.Abs(FBM2D(coord, 0, 4, 4, 4, 0.5, seed) - FBM2D(coord, 1, 4, 4, 4, 0.5, seed)); diff > eps {
			t.Fatalf("FBM2D Y wrap mismatch at u=%.4f: diff=%g", coord, diff)
		}

		if diff := math.Abs(RidgedFBM2D(0, coord, 6, 6, 3, 0.5, seed) - RidgedFBM2D(1, coord, 6, 6, 3, 0.5, seed)); diff > eps {
			t.Fatalf("RidgedFBM2D X wrap mismatch at v=%.4f: diff=%g", coord, diff)
		}

		wx0 := Worley2D(0, coord, 10, 10, 0.75, seed)
		wx1 := Worley2D(1, coord, 10, 10, 0.75, seed)
		if math.Abs(wx0.F1-wx1.F1) > eps || math.Abs(wx0.EdgeDist-wx1.EdgeDist) > eps || wx0.CellID != wx1.CellID {
			t.Fatalf("Worley2D X wrap mismatch at v=%.4f: %+v vs %+v", coord, wx0, wx1)
		}
		wy0 := Worley2D(coord, 0, 10, 10, 0.75, seed)
		wy1 := Worley2D(coord, 1, 10, 10, 0.75, seed)
		if math.Abs(wy0.F1-wy1.F1) > eps || math.Abs(wy0.EdgeDist-wy1.EdgeDist) > eps || wy0.CellID != wy1.CellID {
			t.Fatalf("Worley2D Y wrap mismatch at u=%.4f: %+v vs %+v", coord, wy0, wy1)
		}

		bx0 := BrickGrid2D(0, coord, 4, 8, 0.5, 0.02, 0.03, 0.015, seed)
		bx1 := BrickGrid2D(1, coord, 4, 8, 0.5, 0.02, 0.03, 0.015, seed)
		if math.Abs(bx0.Mask-bx1.Mask) > eps || bx0.CellHash != bx1.CellHash {
			t.Fatalf("BrickGrid2D X wrap mismatch at v=%.4f: %+v vs %+v", coord, bx0, bx1)
		}
		by0 := BrickGrid2D(coord, 0, 4, 8, 0.5, 0.02, 0.03, 0.015, seed)
		by1 := BrickGrid2D(coord, 1, 4, 8, 0.5, 0.02, 0.03, 0.015, seed)
		if math.Abs(by0.Mask-by1.Mask) > eps || by0.CellHash != by1.CellHash {
			t.Fatalf("BrickGrid2D Y wrap mismatch at u=%.4f: %+v vs %+v", coord, by0, by1)
		}
	}
}
