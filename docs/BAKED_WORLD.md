# Baked World — scene compiler v1

## Architecture
The editable source geometry, existing materials, fixed lighting and collision model remain authoritative. A deterministic chart compiler packs selected static surfaces into texture arrays. A GPU bake evaluates the original shader in surface space, including texture scans, procedural weathering, ambient occlusion and static shadows. Two RGBA8 arrays hold encoded linear radiance and normal/roughness/specular strength. The runtime shader samples these and applies the original camera-dependent highlights, haze and tone mapping. Reflections use the same compiled assets with the original mirror radiance encoding. Glass, floating modules, cutout railing strips, detailed/instanced railing geometry, water, vegetation and distant satellite ground remain on their original paths. Unpacked charts use the source shader. Geometry/collision are unchanged.

## Running
Use lab/baked-world and start.bat. First load compiles the surface textures before roaming; subsequent loads use IndexedDB, keyed by source and embedded asset hashes. This is a load-time compiler with persistent assets, not an external Blender path-traced bake. Cache quota/unsupported GPU errors fall back safely to the reference renderer. `?rebake=1` forces regeneration; `?world=live` selects the reference renderer. Both use the same UI and dynamic water.
 
## Validation
Use `?profile=1` versus `?profile=1&world=live` with the same camera path, resolution and FOV. Report v4 includes bakedWorld coverage, page count, texture memory estimate and cache hit. Compare geometry GPU, reflection GPU, total GPU and P95 frame time. No claims of acceleration without actual device measurements.

## Limits and next work
Triangle charts have finite density, seams and limited mip depth; very large/coarse charts stay live. The original shader evaluates derivatives in atlas space instead of screen space, so anti-aliasing/detail can differ. Encoded radiance clamps above 4. Some overlapping coplanar surfaces may change depth ties due to grouping. No geometry simplification or true global illumination introduced yet. The first priority is visual validation at close range, then chart merging, offline external assets and simplified reflection geometry. Actual cache size and compiler latency must be measured on target devices.
