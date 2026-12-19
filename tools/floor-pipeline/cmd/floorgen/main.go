package main

import (
	"flag"
	"fmt"
	"os"
	"sort"

	"zombicide/floor-pipeline/internal/manifest"
	"zombicide/floor-pipeline/internal/pipeline"
)

func main() {
	if len(os.Args) < 2 {
		printUsage()
		os.Exit(2)
	}

	switch os.Args[1] {
	case "generate":
		if err := runGenerate(os.Args[2:]); err != nil {
			fmt.Fprintf(os.Stderr, "floorgen generate error: %v\n", err)
			os.Exit(1)
		}
	case "validate":
		if err := runValidate(os.Args[2:]); err != nil {
			fmt.Fprintf(os.Stderr, "floorgen validate error: %v\n", err)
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
	fmt.Println(`floorgen — deterministic PBR floor tile generator & validator

Usage:
  floorgen generate --out <dir> [--seed 20261219] [--size 1024] [--decal-size 512]
  floorgen validate --dir <dir> [--size 1024] [--decal-size 512]`)
}

func runGenerate(args []string) error {
	fs := flag.NewFlagSet("generate", flag.ContinueOnError)
	outDir := fs.String("out", "../../apps/web/public/textures/floor", "output directory for WebP textures and manifest.json")
	seed := fs.Uint64("seed", 20261219, "deterministic generation seed")
	size := fs.Int("size", manifest.DefaultResolution, "tile resolution (square, in pixels)")
	decalSize := fs.Int("decal-size", manifest.DefaultDecalResolution, "decal resolution (square, in pixels)")
	if err := fs.Parse(args); err != nil {
		return err
	}

	m, err := pipeline.Generate(pipeline.GenerateOptions{
		OutDir:    *outDir,
		Seed:      *seed,
		Size:      *size,
		DecalSize: *decalSize,
	})
	if err != nil {
		return err
	}

	fmt.Printf("Generated %d PBR variants (%d WebP maps) and %d decals in %s (seed=%d, size=%dx%d)\n",
		len(m.Variants), len(m.Variants)*3, len(m.Decals), *outDir, *seed, m.Resolution, m.Resolution)
	for _, v := range m.Variants {
		fmt.Printf("  %-26s cat=%-8s lum=%.4f sat=%.4f seam=%.2f\n",
			v.ID, v.Category, v.Metrics.MeanLuminance, v.Metrics.MeanSaturation, v.Metrics.MaxEdgeSeamDelta)
	}
	return nil
}

func runValidate(args []string) error {
	fs := flag.NewFlagSet("validate", flag.ContinueOnError)
	dir := fs.String("dir", "../../apps/web/public/textures/floor", "directory containing manifest.json and floor WebP textures")
	size := fs.Int("size", manifest.DefaultResolution, "expected tile resolution")
	decalSize := fs.Int("decal-size", manifest.DefaultDecalResolution, "expected decal resolution")
	if err := fs.Parse(args); err != nil {
		return err
	}

	report, err := pipeline.Validate(*dir, pipeline.ValidateOptions{
		ExpectedResolution:      *size,
		ExpectedDecalResolution: *decalSize,
	})
	if err != nil {
		return err
	}

	fmt.Printf("Validated %d variants and %d decals in %s\n", len(report.Variants), len(report.Decals), report.Dir)
	fmt.Println("\nVariants:")
	for _, v := range report.Variants {
		fmt.Printf("  %-26s cat=%-8s fam=%-14s lum=%.4f sat=%.4f seam(A/N/R)=%.2f/%.2f/%.2f normZ=%.1f\n",
			v.ID, v.Category, v.MaterialFamily, v.MeanLuminance, v.MeanSaturation,
			v.AlbedoSeamDelta, v.NormalSeamDelta, v.RoughnessSeamDiff, v.NormalMeanZ)
	}

	fmt.Println("\nCategory luminance spreads:")
	cats := make([]string, 0, len(report.CategorySpreads))
	for c := range report.CategorySpreads {
		cats = append(cats, c)
	}
	sort.Strings(cats)
	for _, c := range cats {
		fmt.Printf("  %-10s spread=%.4f (limit <= %.2f)\n", c, report.CategorySpreads[c], pipeline.MaxCategoryLuminanceSpread)
	}

	fmt.Println("\nDecals:")
	for _, d := range report.Decals {
		fmt.Printf("  %-20s %dx%d borderMaxAlpha=%d coverage=%.1f%%\n",
			d.ID, d.Width, d.Height, d.BorderMaxAlpha, d.OpaqueCoverage*100.0)
	}

	if !report.OK() {
		fmt.Fprintf(os.Stderr, "\nValidation FAILED (%d error(s)):\n", len(report.Errors))
		for _, e := range report.Errors {
			fmt.Fprintf(os.Stderr, "  - %s\n", e)
		}
		return fmt.Errorf("%d validation invariant(s) failed", len(report.Errors))
	}

	fmt.Println("\nValidation PASSED: all invariants satisfied.")
	return nil
}
