package manifest

// Shared 3D vertical contract constants (synchronized with Agents 02, 03, and 04).
const (
	CurrentVersion          = 1
	DefaultResolution       = 1024
	DefaultDecalResolution  = 512
	DefaultTexelScaleMeters = 2.5

	BoardSurfaceY         = 0.0
	FloorDecalY           = 0.004
	ThresholdMaxY         = 0.016
	NavigationOverlayMinY = 0.02
)

// Manifest is the canonical JSON schema stored at apps/web/public/textures/floor/manifest.json.
type Manifest struct {
	Version          int            `json:"version"`
	Resolution       int            `json:"resolution"`
	DecalResolution  int            `json:"decalResolution"`
	TexelScaleMeters float64        `json:"texelScaleMeters"`
	Variants         []VariantEntry `json:"variants"`
	Decals           []DecalEntry   `json:"decals"`
}

// VariantEntry describes one seamless PBR floor tile variant.
type VariantEntry struct {
	ID             string         `json:"id"`
	Category       string         `json:"category"`
	MaterialFamily string         `json:"materialFamily"`
	Weight         float64        `json:"weight"`
	AllowMirror    bool           `json:"allowMirror"`
	Albedo         string         `json:"albedo"`
	Normal         string         `json:"normal"`
	Roughness      string         `json:"roughness"`
	Metrics        VariantMetrics `json:"metrics"`
}

// VariantMetrics stores measured quality metrics for a generated floor tile.
type VariantMetrics struct {
	MeanLuminance    float64 `json:"meanLuminance"`
	MeanSaturation   float64 `json:"meanSaturation"`
	MaxEdgeSeamDelta float64 `json:"maxEdgeSeamDelta"`
}

// DecalEntry describes one alpha-blended floor overlay decal.
type DecalEntry struct {
	ID                string   `json:"id"`
	AllowedCategories []string `json:"allowedCategories"`
	Albedo            string   `json:"albedo"`
	MinScale          float64  `json:"minScale"`
	MaxScale          float64  `json:"maxScale"`
	Opacity           float64  `json:"opacity"`
}

// VariantSpec defines the generator specification for a reserved floor variant ID.
type VariantSpec struct {
	ID              string
	Category        string
	MaterialFamily  string
	Weight          float64
	AllowMirror     bool
	IsCategoryAnchor bool
	TargetLuminance float64
	MaxSaturation   float64
	SeedOffset      uint64
}

// DecalSpec defines the generator specification for a reserved decal ID.
type DecalSpec struct {
	ID                string
	AllowedCategories []string
	MinScale          float64
	MaxScale          float64
	Opacity           float64
	SeedOffset        uint64
}

// CatalogVariants returns the 12 reserved floor surface variants in canonical order.
func CatalogVariants() []VariantSpec {
	return []VariantSpec{
		// Category: street (anchor: street_cobble_dry @ 0.28)
		{
			ID:               "street_cobble_dry",
			Category:         "street",
			MaterialFamily:   "cobblestone",
			Weight:           1.0,
			AllowMirror:      true,
			IsCategoryAnchor: true,
			TargetLuminance:  0.28,
			MaxSaturation:    0.20,
			SeedOffset:       101,
		},
		{
			ID:              "street_cobble_moss",
			Category:        "street",
			MaterialFamily:  "cobblestone",
			Weight:          0.75,
			AllowMirror:     true,
			TargetLuminance: 0.265,
			MaxSaturation:   0.24,
			SeedOffset:      102,
		},
		{
			ID:              "street_cobble_cracked",
			Category:        "street",
			MaterialFamily:  "cobblestone",
			Weight:          0.65,
			AllowMirror:     true,
			TargetLuminance: 0.27,
			MaxSaturation:   0.20,
			SeedOffset:      103,
		},
		{
			ID:              "street_cobble_damp",
			Category:        "street",
			MaterialFamily:  "cobblestone",
			Weight:          0.60,
			AllowMirror:     true,
			TargetLuminance: 0.25,
			MaxSaturation:   0.22,
			SeedOffset:      104,
		},
		{
			ID:              "street_earth_gravel",
			Category:        "street",
			MaterialFamily:  "packed-earth",
			Weight:          0.55,
			AllowMirror:     true,
			TargetLuminance: 0.275,
			MaxSaturation:   0.24,
			SeedOffset:      105,
		},
		// Category: building (wood-planks anchor @ 0.22, interior-stone anchor @ 0.25; category spread <= 0.04)
		{
			ID:               "building_wood_dark",
			Category:         "building",
			MaterialFamily:   "wood-planks",
			Weight:           1.0,
			AllowMirror:      true,
			IsCategoryAnchor: true,
			TargetLuminance:  0.22,
			MaxSaturation:    0.24,
			SeedOffset:       201,
		},
		{
			ID:              "building_wood_worn",
			Category:        "building",
			MaterialFamily:  "wood-planks",
			Weight:          0.75,
			AllowMirror:     true,
			TargetLuminance: 0.235,
			MaxSaturation:   0.25,
			SeedOffset:      202,
		},
		{
			ID:               "building_stone_flagstone",
			Category:         "building",
			MaterialFamily:   "interior-stone",
			Weight:           1.0,
			AllowMirror:      true,
			IsCategoryAnchor: true,
			TargetLuminance:  0.25,
			MaxSaturation:    0.18,
			SeedOffset:       203,
		},
		{
			ID:              "building_stone_straw",
			Category:        "building",
			MaterialFamily:  "interior-stone",
			Weight:          0.60,
			AllowMirror:     true,
			TargetLuminance: 0.255,
			MaxSaturation:   0.24,
			SeedOffset:      204,
		},
		// Categories: vault / corridor / exit (family: carved-stone)
		{
			ID:               "vault_carved_slate",
			Category:         "vault",
			MaterialFamily:   "carved-stone",
			Weight:           1.0,
			AllowMirror:      true,
			IsCategoryAnchor: true,
			TargetLuminance:  0.21,
			MaxSaturation:    0.18,
			SeedOffset:       301,
		},
		{
			ID:               "corridor_worn_brick",
			Category:         "corridor",
			MaterialFamily:   "carved-stone",
			Weight:           1.0,
			AllowMirror:      true,
			IsCategoryAnchor: true,
			TargetLuminance:  0.245,
			MaxSaturation:    0.22,
			SeedOffset:       302,
		},
		{
			ID:               "exit_sanctum_stone",
			Category:         "exit",
			MaterialFamily:   "carved-stone",
			Weight:           1.0,
			AllowMirror:      true,
			IsCategoryAnchor: true,
			TargetLuminance:  0.255,
			MaxSaturation:    0.18,
			SeedOffset:       303,
		},
	}
}

// CatalogDecals returns the 6 reserved floor decals in canonical order.
func CatalogDecals() []DecalSpec {
	return []DecalSpec{
		{
			ID:                "decal_puddle",
			AllowedCategories: []string{"street", "corridor"},
			MinScale:          0.25,
			MaxScale:          0.55,
			Opacity:           0.65,
			SeedOffset:        401,
		},
		{
			ID:                "decal_moss_patch",
			AllowedCategories: []string{"street", "corridor", "vault"},
			MinScale:          0.22,
			MaxScale:          0.50,
			Opacity:           0.72,
			SeedOffset:        402,
		},
		{
			ID:                "decal_cracks",
			AllowedCategories: []string{"street", "building", "corridor", "vault", "exit"},
			MinScale:          0.20,
			MaxScale:          0.48,
			Opacity:           0.70,
			SeedOffset:        403,
		},
		{
			ID:                "decal_soot",
			AllowedCategories: []string{"street", "building", "corridor", "vault"},
			MinScale:          0.24,
			MaxScale:          0.52,
			Opacity:           0.60,
			SeedOffset:        404,
		},
		{
			ID:                "decal_leaves",
			AllowedCategories: []string{"street", "corridor", "exit"},
			MinScale:          0.25,
			MaxScale:          0.55,
			Opacity:           0.75,
			SeedOffset:        405,
		},
		{
			ID:                "decal_cart_tracks",
			AllowedCategories: []string{"street"},
			MinScale:          0.35,
			MaxScale:          0.65,
			Opacity:           0.58,
			SeedOffset:        406,
		},
	}
}
