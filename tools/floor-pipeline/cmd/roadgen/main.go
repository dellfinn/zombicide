package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"image"
	"math"
	"os"
	"path/filepath"

	"zombicide/floor-pipeline/internal/pbr"
	"zombicide/floor-pipeline/internal/webpio"
)

const (
	roadsManifestVersion = 1
	defaultRoadSize      = 1024
	defaultRoadSeed      = uint64(20261220)
	maxRoadEdgeSeamDelta = 14.0
)

type roadsManifest struct {
	Version    int                 `json:"version"`
	Resolution int                 `json:"resolution"`
	BaseURL    string              `json:"baseUrl"`
	LayerY     float64             `json:"layerY"`
	Seed       uint64              `json:"seed"`
	Variants   []roadManifestEntry `json:"variants"`
}

type roadManifestEntry struct {
	ID            string             `json:"id"`
	Connectors    []string           `json:"connectors"`
	ConnectorMask int                `json:"connectorMask"`
	Albedo        string             `json:"albedo"`
	Normal        string             `json:"normal"`
	Roughness     string             `json:"roughness"`
	Metrics       roadVariantMetrics `json:"metrics"`
}

type roadVariantMetrics struct {
	MeanLuminance  float64 `json:"meanLuminance"`
	MeanSaturation float64 `json:"meanSaturation"`
	MeanNormalZ    float64 `json:"meanNormalZ"`
}

func roundMetric(v float64, places int) float64 {
	pow := math.Pow(10, float64(places))
	return math.Round(v*pow) / pow
}

func main() {
	if len(os.Args) < 2 {
		printUsage()
		os.Exit(2)
	}

	switch os.Args[1] {
	case "generate":
		if err := runGenerate(os.Args[2:]); err != nil {
			fmt.Fprintf(os.Stderr, "roadgen generate error: %v\n", err)
			os.Exit(1)
		}
	case "validate":
		if err := runValidate(os.Args[2:]); err != nil {
			fmt.Fprintf(os.Stderr, "roadgen validate error: %v\n", err)
			os.Exit(1)
		}
	case "-h", "--help", "help":
		printUsage()
	default:
		fmt.Fprintf(os.Stderr, "unknown subcommand %q\n", os.Args[1])
		printUsage()
		os.Exit(2)
	}
}

func printUsage() {
	fmt.Println(`roadgen — deterministic modular PBR road texture generator & validator

Usage:
  roadgen generate --out <dir> [--seed 20261220] [--size 1024]
  roadgen validate --dir <dir> [--size 1024]`)
}

func runGenerate(args []string) error {
	fs := flag.NewFlagSet("generate", flag.ContinueOnError)
	outDir := fs.String("out", "../../apps/web/public/textures/floor/roads", "output directory for road WebP textures and roads_manifest.json")
	seed := fs.Uint64("seed", defaultRoadSeed, "deterministic generation seed")
	size := fs.Int("size", defaultRoadSize, "tile resolution (square, in pixels)")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if *outDir == "" {
		return fmt.Errorf("--out is required")
	}
	if *size <= 0 {
		return fmt.Errorf("--size must be > 0")
	}

	if err := os.MkdirAll(*outDir, 0o755); err != nil {
		return fmt.Errorf("create output directory: %w", err)
	}

	specs := pbr.RoadCatalog()
	m := roadsManifest{
		Version:    roadsManifestVersion,
		Resolution: *size,
		BaseURL:    pbr.RoadTextureBaseURL,
		LayerY:     pbr.RoadLayerY,
		Seed:       *seed,
		Variants:   make([]roadManifestEntry, 0, len(specs)),
	}

	for _, spec := range specs {
		tiles, err := pbr.GenerateRoadVariant(spec, *size, *seed)
		if err != nil {
			return fmt.Errorf("generate %s: %w", spec.ID, err)
		}

		albedoName := spec.ID + "_albedo.webp"
		normalName := spec.ID + "_normal.webp"
		roughName := spec.ID + "_roughness.webp"

		albedoPath := filepath.Join(*outDir, albedoName)
		normalPath := filepath.Join(*outDir, normalName)
		roughPath := filepath.Join(*outDir, roughName)

		if err := webpio.EncodeWebP(tiles.Albedo, albedoPath, 88, false); err != nil {
			return fmt.Errorf("encode %s: %w", albedoName, err)
		}
		// Lossless WebP preserves OpenGL tangent-space normal precision without YUV artifacts.
		if err := webpio.EncodeWebP(tiles.Normal, normalPath, 92, true); err != nil {
			return fmt.Errorf("encode %s: %w", normalName, err)
		}
		if err := webpio.EncodeWebP(tiles.Roughness, roughPath, 88, false); err != nil {
			return fmt.Errorf("encode %s: %w", roughName, err)
		}

		decodedAlbedo, err := webpio.DecodeWebP(albedoPath)
		if err != nil {
			return fmt.Errorf("decode %s: %w", albedoName, err)
		}
		decodedNormal, err := webpio.DecodeWebP(normalPath)
		if err != nil {
			return fmt.Errorf("decode %s: %w", normalName, err)
		}
		aM := pbr.MeasureImage(decodedAlbedo)
		nM := pbr.MeasureImage(decodedNormal)

		m.Variants = append(m.Variants, roadManifestEntry{
			ID:            spec.ID,
			Connectors:    spec.Connectors,
			ConnectorMask: spec.ConnectorMask,
			Albedo:        pbr.RoadTextureBaseURL + "/" + albedoName,
			Normal:        pbr.RoadTextureBaseURL + "/" + normalName,
			Roughness:     pbr.RoadTextureBaseURL + "/" + roughName,
			Metrics: roadVariantMetrics{
				MeanLuminance:  roundMetric(aM.MeanLuminance, 4),
				MeanSaturation: roundMetric(aM.MeanSaturation, 4),
				MeanNormalZ:    roundMetric(nM.MeanNormalZ, 2),
			},
		})
	}

	manifestBytes, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal roads_manifest.json: %w", err)
	}
	manifestBytes = append(manifestBytes, '\n')

	manifestPath := filepath.Join(*outDir, "roads_manifest.json")
	if err := os.WriteFile(manifestPath, manifestBytes, 0o644); err != nil {
		return fmt.Errorf("write roads_manifest.json: %w", err)
	}

	fmt.Printf("Generated %d road PBR variants (%d WebP maps) + roads_manifest.json in %s (seed=%d, size=%dx%d)\n",
		len(m.Variants), len(m.Variants)*3, *outDir, *seed, m.Resolution, m.Resolution)
	for _, v := range m.Variants {
		fmt.Printf("  %-24s mask=%2d lum=%.4f sat=%.4f normZ=%.1f\n",
			v.ID, v.ConnectorMask, v.Metrics.MeanLuminance, v.Metrics.MeanSaturation, v.Metrics.MeanNormalZ)
	}
	return nil
}

type edgePair struct {
	label    string
	idA      string
	edgeA    pbr.RoadEdge
	idB      string
	edgeB    pbr.RoadEdge
	reverseB bool
}

func runValidate(args []string) error {
	fs := flag.NewFlagSet("validate", flag.ContinueOnError)
	dir := fs.String("dir", "../../apps/web/public/textures/floor/roads", "directory containing roads_manifest.json and road WebP textures")
	expectedSize := fs.Int("size", defaultRoadSize, "expected tile resolution")
	if err := fs.Parse(args); err != nil {
		return err
	}

	manifestPath := filepath.Join(*dir, "roads_manifest.json")
	raw, err := os.ReadFile(manifestPath)
	if err != nil {
		return fmt.Errorf("read %s: %w", manifestPath, err)
	}

	var m roadsManifest
	if err := json.Unmarshal(raw, &m); err != nil {
		return fmt.Errorf("parse roads_manifest.json: %w", err)
	}

	var errs []string
	if m.Version != roadsManifestVersion {
		errs = append(errs, fmt.Sprintf("manifest version=%d, expected %d", m.Version, roadsManifestVersion))
	}
	if m.Resolution != *expectedSize {
		errs = append(errs, fmt.Sprintf("manifest resolution=%d, expected %d", m.Resolution, *expectedSize))
	}
	if m.BaseURL != pbr.RoadTextureBaseURL {
		errs = append(errs, fmt.Sprintf("manifest baseUrl=%q, expected %q", m.BaseURL, pbr.RoadTextureBaseURL))
	}

	expectedSpecs := pbr.RoadCatalog()
	if len(m.Variants) != len(expectedSpecs) {
		errs = append(errs, fmt.Sprintf("manifest has %d variants, expected %d", len(m.Variants), len(expectedSpecs)))
	}

	byID := make(map[string]roadManifestEntry, len(m.Variants))
	for _, v := range m.Variants {
		byID[v.ID] = v
	}

	albedos := make(map[string]*image.NRGBA, len(expectedSpecs))

	fmt.Printf("Validating %d road variants in %s\n\n", len(expectedSpecs), *dir)
	for _, spec := range expectedSpecs {
		entry, ok := byID[spec.ID]
		if !ok {
			errs = append(errs, fmt.Sprintf("missing reserved road variant %q in roads_manifest.json", spec.ID))
			continue
		}

		wantAlbedoURL := pbr.RoadTextureBaseURL + "/" + spec.ID + "_albedo.webp"
		wantNormalURL := pbr.RoadTextureBaseURL + "/" + spec.ID + "_normal.webp"
		wantRoughURL := pbr.RoadTextureBaseURL + "/" + spec.ID + "_roughness.webp"
		if entry.Albedo != wantAlbedoURL || entry.Normal != wantNormalURL || entry.Roughness != wantRoughURL {
			errs = append(errs, fmt.Sprintf("%s manifest URLs do not match contract under %s", spec.ID, pbr.RoadTextureBaseURL))
		}

		albedoImg, err := webpio.DecodeWebP(filepath.Join(*dir, spec.ID+"_albedo.webp"))
		if err != nil {
			errs = append(errs, fmt.Sprintf("%s albedo decode error: %v", spec.ID, err))
			continue
		}
		normalImg, err := webpio.DecodeWebP(filepath.Join(*dir, spec.ID+"_normal.webp"))
		if err != nil {
			errs = append(errs, fmt.Sprintf("%s normal decode error: %v", spec.ID, err))
			continue
		}
		roughImg, err := webpio.DecodeWebP(filepath.Join(*dir, spec.ID+"_roughness.webp"))
		if err != nil {
			errs = append(errs, fmt.Sprintf("%s roughness decode error: %v", spec.ID, err))
			continue
		}

		for kind, img := range map[string]*image.NRGBA{
			"albedo":    albedoImg,
			"normal":    normalImg,
			"roughness": roughImg,
		} {
			if img.Bounds().Dx() != *expectedSize || img.Bounds().Dy() != *expectedSize {
				errs = append(errs, fmt.Sprintf("%s %s size=%dx%d, want %dx%d",
					spec.ID, kind, img.Bounds().Dx(), img.Bounds().Dy(), *expectedSize, *expectedSize))
			}
		}

		albedos[spec.ID] = albedoImg
		aM := pbr.MeasureImage(albedoImg)
		nM := pbr.MeasureImage(normalImg)

		fmt.Printf("  %-24s lum=%.4f sat=%.4f normZ=%.1f\n",
			spec.ID, aM.MeanLuminance, aM.MeanSaturation, nM.MeanNormalZ)

		if aM.MeanLuminance < pbr.RoadMinLuminance || aM.MeanLuminance > pbr.RoadMaxLuminance {
			errs = append(errs, fmt.Sprintf("%s meanLuminance=%.4f outside [%.2f, %.2f]",
				spec.ID, aM.MeanLuminance, pbr.RoadMinLuminance, pbr.RoadMaxLuminance))
		}
		if aM.MeanSaturation > pbr.RoadMaxSaturation {
			errs = append(errs, fmt.Sprintf("%s meanSaturation=%.4f > %.2f",
				spec.ID, aM.MeanSaturation, pbr.RoadMaxSaturation))
		}
		if nM.MeanNormalZ < pbr.RoadMinNormalZ {
			errs = append(errs, fmt.Sprintf("%s normal meanZ=%.1f < %.1f",
				spec.ID, nM.MeanNormalZ, pbr.RoadMinNormalZ))
		}
	}

	// Verify edge continuity across compatible road connections.
	pairs := []edgePair{
		{"straight(S) <-> straight(N)", "road_cobble_straight", pbr.EdgeSouth, "road_cobble_straight", pbr.EdgeNorth, false},
		{"curve(S) <-> straight(N)", "road_cobble_curve", pbr.EdgeSouth, "road_cobble_straight", pbr.EdgeNorth, false},
		{"curve(E) <-> tee(W)", "road_cobble_curve", pbr.EdgeEast, "road_cobble_tee", pbr.EdgeWest, false},
		{"curve(E) <-> cross(W)", "road_cobble_curve", pbr.EdgeEast, "road_cobble_cross", pbr.EdgeWest, false},
		{"tee(S) <-> straight(N)", "road_cobble_tee", pbr.EdgeSouth, "road_cobble_straight", pbr.EdgeNorth, false},
		{"tee(E) <-> cross(W)", "road_cobble_tee", pbr.EdgeEast, "road_cobble_cross", pbr.EdgeWest, false},
		{"cross(S) <-> cross(N)", "road_cobble_cross", pbr.EdgeSouth, "road_cobble_cross", pbr.EdgeNorth, false},
		{"cross(E) <-> cross(W)", "road_cobble_cross", pbr.EdgeEast, "road_cobble_cross", pbr.EdgeWest, false},
		{"straight(S) <-> to_dirt(N)", "road_cobble_straight", pbr.EdgeSouth, "road_cobble_to_dirt", pbr.EdgeNorth, false},
		{"moss_alley(S) <-> moss_alley(N)", "road_cobble_moss_alley", pbr.EdgeSouth, "road_cobble_moss_alley", pbr.EdgeNorth, false},
		{"moss_alley(S) <-> straight(N)", "road_cobble_moss_alley", pbr.EdgeSouth, "road_cobble_straight", pbr.EdgeNorth, false},
	}

	fmt.Println("\nEdge continuity (albedo RGB delta, 0..255):")
	for _, p := range pairs {
		imgA, okA := albedos[p.idA]
		imgB, okB := albedos[p.idB]
		if !okA || !okB {
			continue
		}
		delta := pbr.MeasureEdgeDelta(imgA, p.edgeA, imgB, p.edgeB, p.reverseB)
		fmt.Printf("  %-34s delta=%.2f (limit <= %.1f)\n", p.label, delta, maxRoadEdgeSeamDelta)
		if delta > maxRoadEdgeSeamDelta {
			errs = append(errs, fmt.Sprintf("edge continuity %s delta=%.2f > %.1f", p.label, delta, maxRoadEdgeSeamDelta))
		}
	}

	if len(errs) > 0 {
		fmt.Fprintf(os.Stderr, "\nValidation FAILED (%d error(s)):\n", len(errs))
		for _, e := range errs {
			fmt.Fprintf(os.Stderr, "  - %s\n", e)
		}
		return fmt.Errorf("%d road validation invariant(s) failed", len(errs))
	}

	fmt.Println("\nValidation PASSED: all 6 modular road textures and edge connections satisfied.")
	return nil
}
