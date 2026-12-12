# Photo-first materials

From repo root:

```sh
python -m pip install Pillow
python tools/fetch_photo_materials.py
python tools/build.py --check
python tools/serve.py
```

Optional 512px RGBA layers reuse the scan array. Empty manifest = bundled fallback, not successful downloads. Candidate assets from Poly Haven (CC0, Powered by Poly Haven):

| Role | Candidate | Use |
|---|---|---|
| plastic | anti_skid_tiles | Rubber surrogate, not actual HDPE; packed luminance, normal XY and roughness |
| concrete | concrete_layers_02 | Bridge arch/underside and quay |
| granite | granite_tile_02 | Central crop mirrored to avoid hard tile seams; inspect repeat |
| grass | grass_path_3 | Ground |
| transition | grassy_cobblestone | Local weathered pavement mask |

The script records provenance in assets/materials/sources.json. For site-specific material, supply per-role folders with color.png, normal_gl.png, roughness.png via --local-dir <directory> --roles plastic concrete etc. Rectify, de-light, verify scale and rights. Inspect tiling before committing. Existing pavement and brick layers are retained. Five new layers add at most 6.67 MiB of mipmapped RGBA8. No extra material draw calls; localized transition variation uses existing weather mask but adds one sample in affected pixels.

Cache reflections: 256px moving, 480px stationary; 33/50/66 ms budget interval; independent tree impostors reuse the existing atlas rather than full tree geometry. Live retains 800px and detailed trees. Bank mode is unchanged. This is not temporal reprojection; overall performance and proxy quality must be measured. Compare identical trajectories and fixed cameras with prior version, including tide and lighting controls, P95/P99 frame time, GPU time and visible seams. No browser/GPU validation was performed in the editing environment.

## Geometry-aware ground boundaries

Paving/planting polygons and mapped park paths contribute edge segments during scene construction. At initialization, these are rasterized into the existing 512px terrain atlas alpha; RGB weather channels are retained. Grass exposes patchy soil and weathered paving uses the edge mask without a new sampler. This replaces the old small alpha-based blend with a constant 0.93. It is a broad ~metre-scale mask, not centimeter-scale physical geometry or a guarantee that all boundaries are grass-adjacent. Inspect the transitions in close-up.
