# Photo-first materials

From repo root:

```sh
python -m pip install Pillow
python tools/fetch_photo_materials.py
python tools/build.py --check
python tools/serve.py
```

Optional 512px RGBA layers reuse the scan array. Empty manifest = bundled fallback, not successful downloads. Candidate assets from ambientCG and Poly Haven (CC0, Powered by Poly Haven):

| Role | Candidate | Use |
|---|---|---|
| plastic | anti_skid_tiles | Rubber surrogate, not actual HDPE; packed luminance, normal XY and roughness |
| concrete | concrete_layers_02 | Bridge arch/underside and quay |
| granite | granite_tile_02 | Central crop mirrored to avoid hard tile seams; inspect repeat |
| grass | [Grass004](https://ambientcg.com/view?id=Grass004) + [Grass Ground](https://polyhaven.com/a/grass_ground) | Short grass RGB at 1.4 m and worn turf variation in alpha. Both are CC0. |
| transition | grassy_cobblestone | Local weathered pavement mask |
| litter | [leaves_forest_ground](https://polyhaven.com/a/leaves_forest_ground) | Leaf litter and soil beneath crowns, RGB |

The script records provenance in assets/materials/sources.json. For site-specific material, supply per-role folders with color.png, normal_gl.png, roughness.png via --local-dir <directory> --roles plastic concrete etc. Rectify, de-light, verify scale and rights. Inspect tiling before committing. Existing pavement and brick layers are retained. Six new layers add at most 8 MiB of mipmapped RGBA8. No extra material draw calls; localized transition variation uses existing weather mask but adds one sample in affected pixels.

## Local reflections and willow geometry

The moving camera samples the last valid reflected view with its original projection matrix. The lake waves continue to animate at render rate. Depending on the motion budget, the target is 400, 600 or 800 pixels wide. Identical poses reuse static geometry. Camera motion limits reuse to 24 ms or 96 ms under load, with distance and angle checks that tighten near the water, when zoomed in or in portrait. Changes to tide, map tiles or shrub reach invalidate reuse. Run `node tools/test_reflection_cache.js` to verify the pose checks.

[Willow asset and license](../assets/willow/CREDITS.md). The two existing willow card types share one instanced mesh. Each tree has eight offline estimates of direct sun transmission tied to its yaw and the default solar direction. Other lights, species and individual branch shadows remain approximate. Near instances have 10,662 triangles. Midrange and reflection instances have 5,166. The main view transitions to the old atlas over the last 24% of a 26 to 49 metre range. Reflection reach varies from 20 to 42 metres with the same smoothed budget. The main view fades proxies continuously behind the meshes. Reflections use a complementary screen mask. Silhouettes can differ during the transition. The park shade map still uses the atlas outline. Use `?willows=0` to compare against cards. Run `node tools/test_willows.js` to validate both sets of indices and their material assignments.

## Geometry-aware ground boundaries

Paving/planting polygons and mapped park paths contribute edge segments during scene construction. At initialization, these are rasterized into the existing 512px terrain atlas alpha; RGB weather channels are retained. Grass exposes patchy soil and weathered paving uses the edge mask without a new sampler. This replaces the old small alpha-based blend with a constant 0.93. It is a broad ~metre-scale mask, not centimeter-scale physical geometry or a guarantee that all boundaries are grass-adjacent. Inspect the transitions in close-up.

## Quay, paving and planting

The default water level is 0.10 m. The quay, promenade and floating deck share elevation 0.30 m at that level. The roadway sits at 0.26 m. These local levels are design choices for continuous walking. The 35 m apron uses the same world-space material 12 as the promenade up to the kerb. The raised gangway and four apron-only texture uploads have been retired. The bridge pattern ends in a 0.40 m granite band at each landing.

Road rendering and plant exclusion share the same five polylines, including pavement widths and extended ends. Run `node tools/test_roaming.js` after layout changes. This checks plant positions against the hard surfaces, samples the apron and walks onto the deck. Regenerate the lake lightmaps and water transport after moving plants or geometry.

## Shoreline rendering budget

The default renderer retains the source meshes for shadows and lightmap alignment. The floating deck uses its three plan rectangles for walking and follows the tide. Its 20,756 shell triangles stay out of the 3 m collision grid. The main and mirror passes choose independent levels using focal length in pixels and the closest point on a padded bounding box. The low-detail pontoon has 7,956 triangles instead of 20,756. It keeps all 176 modules and the berth, with the same tide displacement. A low viewing angle allows earlier simplification because less of the top bevel is visible. Horizontal moulding seams and connector centres retain their elevations. The floating platform no longer disappears at 110 metres. The coarse quay follows the survey every 0.5 m. Stone spheres use 16 radial segments at this level. The tiered shoreline outside the survey retains the original vertices and chart attributes.

The eight railing strips use indices into the original geometry. The simplified strips preserve the full cross-section and both ends. The maximum vertical deviation at the original stations is 12 mm by construction. This bound concerns simplification of the model, not accuracy to the real bridge. Sharp changes in field of view may make a level change noticeable. Visibility and LOD are purely render-time decisions. The optional compiled world keeps its own shore meshes.

The promenade uses 0.80 × 0.50 metre staggered paving as an approximation. Source scan layer 12 contains a 6 × 6 pattern. The renderer samples individual slab interiors to keep baked-in joints from crossing the modeled grout. Separate aggregate provides close grain. The actual block dimensions and stone colour still need field validation.

- `node tools/test_shore_detail.js` checks module occupancy, deck height, strip indices, error at the bridge stations and split ranges.
- `python tools/measure_shore_detail.py` runs the default single-file build in Edge with the low motion budget forced, alternating full and reduced geometry in each view. It reports medians of GPU timer queries and submitted triangle counts for the solid draws only. Reflection timings exclude frames which reuse the previous capture.
- `python tools/measure_shore_detail.py --frames` alternates full and reduced rendering in a single warmed browser instance. It measures completed GPU frames for 3.2 s per sample at a fixed low budget. Add the completed frames and divide by the sum of the sample durations in seconds for each mode and view. This isolates geometry selection with the current materials. It does not compare different versions of the app.
- `?shoreLod=0` keeps the full meshes for visual comparisons. It leaves material changes and the distant pontoon enabled.
