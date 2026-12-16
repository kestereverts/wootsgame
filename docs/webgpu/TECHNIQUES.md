# What each technique buys us

[Roadmap](../WEBGPU.md) · [Hardware checks](FEASIBILITY.md) · [Dreamlike references](../../ART-DIRECTION.md)

What should the player see, hear or feel for each piece of work? Find a term or acronym under its original heading. The decisions below use the pre-migration game at `abad1b4` as the baseline. See the [migration results](../PERFORMANCE.md#webgpu-migration) for the implemented renderer.

| Call | Meaning |
| --- | --- |
| Keep | The game has a useful version of this idea. Preserve its behaviour during the port. |
| Build | Part of a named [milestone or parallel track](../WEBGPU.md#delivery-order). M1–M7 refer to the milestones. Passenger and Audio run alongside them. |
| Test | Run a bounded experiment against a simpler alternative before choosing it. |
| Later | A possible extension once the core goals work, or an idea for a future job. |
| Skip | Poor fit for these jobs, or a redundant way to solve the same problem. |
| Outside | No portable, standard browser path to the specific native capability or branded integration. The row gives a substitute where useful. |

The [evidence and sources](FEASIBILITY.md#technical-references) separate engine features from custom research. The 41 Build entries reduce to 40 distinct techniques because cloud shadows have two uses. Test rows offer alternatives to compare when the named visual problem arises. Many compete for the same job. Choose one winner per comparison.

## Lighting

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Global Illumination (GI) | Build | M7 · Light the bus in the shade of a sunlit wall. Plaster should tint its cream stripe and the opposite pavement together. |
| Real-time GI | Test | Switch a shop sign off. Its bounce on a parked taxi should fade while illumination from the shop next door stays put. |
| Baked GI | Build | M7 · Extend the existing street bake to multiple diffuse bounces near the bakery and under the railway. Keep moving objects out of the bake. |
| Lightmaps | Test | Bake soft gradients into static shop recesses, soffits and arches. Validate UV seams from a turning vehicle. |
| Light Probes | Keep | Let moving vehicles sample the same street light as the architecture. A separate local field already travels with the saloon. |
| Irradiance Volumes | Build | M7 · Store directional illumination in 3D around the junction and bus aisle. Check the hinge while the two halves turn. |
| DDGI (Dynamic Diffuse Global Illumination) | Test | Refresh a small visibility-aware probe grid around the train. Compare against baked light plus moving rectangular emitters. |
| Radiance Cache | Test | Reuse off-screen light from the last block. Invalidate changed emitters and moving occluders before a brake lamp leaves a trail. |
| Surfel GI | Later | Place surface samples on shop walls to carry sign colour around a corner. Drop if newly exposed surfaces flash or history floats. |
| Voxel GI (VXGI) | Later | Try a local voxel volume under the elevated road. Reject if thin shop walls disappear or light escapes through the deck. |
| Screen-Space GI (SSGI) | Test | Add close colour transfer from a seat to a passenger. Fade to world lighting at screen edges and on disocclusion. |
| Lumen-style Hybrid GI | Test | Combine short screen traces, off-screen building proxies and cached diffuse light. Scope the first experiment to one street corner. |
| Multi-Bounce Indirect Light | Build | M7 · Bake the second bounce inside the bakery. Compare a neutral wall and the shadowed ceiling with an offline reference. |
| Color Bleeding | Build | M7 · Let standing wheat lend honey to the combine’s underside and cut soil take the colour back. Keep the sky-facing panels cool. |
| Sky Light | Keep | Open sky fills paint and faces differently from the ground. Preserve a clear distinction between upward and downward normals. |
| Skylight Occlusion | Keep | Preserve the drop in sky visibility between the open Corniche and a narrow street. Include bridges in the next bake. |
| Bent Normals | Test | Use the dominant open direction beneath awnings and wheel arches so indirect illumination comes from the street. |
| Spherical Harmonics (SH) Lighting | Test | Compare low-order directional RGB probes against the existing packed street volume while a white panel turns in shadow. |
| Image-Based Lighting (IBL) | Test | Filter a local environment by surface roughness so the same street reads differently on enamel, rubber and glass. |
| HDRI Environment Lighting | Later | Calibrate the horizon with a high-range panorama and a grey sphere. Remove the sun disc from specular lighting if evaluated separately. |
| Physical Sun & Sky | Test | Couple solar direction, sky colour and aerial perspective, then art-direct each job’s elevation and palette. |
| Directional Light | Keep | A single low sun sets long field and city shadows. Keep the visible disc, direct highlight and cast shadows aligned. |
| Point / Spot / Rect / Area Lights | Build | M6 · Assign headlamps a cone, carriages luminous windows, shops rectangular signs and bulbs a small local source. |
| LTC Area Lights | Build | M6 · Approximate wide rectangular highlights on curved panels with linearly transformed cosines. Handle visibility separately from the highlight integral. |
| IES Light Profiles | Later | Try one measured street-lamp distribution on a row of wet lanes. Keep it only if the asymmetric pool reads at speed. |
| Light Functions / Gobos / Cookies | Later | Project the bike’s asymmetric low-beam cutoff and patterned shop light. Combine it with a real occluder test. |
| Emissive Lighting | Build | M6 · Derive a visible sign, its light and its reflection from one source record. A bright texture alone cannot illuminate a neighbour. |
| Practical Lights | Keep | Street fixtures, train windows, instruments and the bakery counter already supply visible reasons for light. |
| Motivated Lighting | Keep | Require a plausible source for every accent. Test by hiding that source and its contribution together. |
| Three-Point Lighting | Later | Use a controlled studio arrangement for vehicle inspection or publicity stills. Keep driving light attached to the world. |
| Rim Light | Later | Pick out an articulated joint against dark foliage with low sun or a shop strip only when the angle supports it. |
| Bounce Card / Fill Light | Later | Compare one warm bakery-window fill with the baked solution. Reject if it illuminates the far side of a wall. |
| Light Portals | Later | Importance-sample daylight through the condo window in an offline bake or photo tracer. A portal guides samples and emits no extra light. |
| Clustered Forward / Deferred Lighting | Build | M6 · Keep forward shading. Feed custom night shaders game-owned light lists built in compute. Consider deferred shading only for opaque surfaces. |
| Tiled Lighting | Test | Bin street lights by screen tile. Measure wasted tests where an overhead train overlaps the road before adding depth slices. |
| Many-Light Sampling | Test | Keep nearby signals and headlamps exact. Rank or sample less important distant windows by projected contribution. |
| ReSTIR | Test | Resample secondary emitters in time and space. Compare with clustered lights on moving traffic and count stale samples after a cut. |
| MegaLights-style Stochastic Lighting | Test | Spend a few visibility samples on many possible lamps. Reject flickering indicators or a tail of old light behind traffic. |
| Light Leaking Prevention | Build | M3 · Weight probe visibility, separate interior and exterior cells and block light at thin walls. Test beneath the saloon floor. |
| Physically Based Light Units (Lux, Lumens, Candela) | Test | Calibrate illuminance on a reference patch, luminous flux per source and intensity by direction before grading. |
| Kelvin Color Temperature | Later | Keep warm interiors distinct from cool skylight. Use explicit colour spectra or RGB for saturated signage. |
| Time-of-Day Lighting | Keep | Author a reproducible sunrise, golden hour and monsoon evening. Drive variations from job time and preserve comparable visibility on retries. |

## Shadows & Occlusion

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Shadow Maps | Keep | Retain sun shadows and the bike headlamp’s separate depth view. Check tyres, gates and handedness on every pass. |
| Cascaded Shadow Maps (CSM) | Test | Compare split near and far sun coverage with the current bounded map. Inspect the header and distant tree line in one turn. |
| Cascade Blending | Later | If splits win, blend across stable snapped boundaries. Drive past a thin fence and check for moving bands. |
| Virtual Shadow Maps | Later | Consider demand-paged shadow tiles only if dense city geometry outgrows stable cascades. Track invalidation by buses and wind. |
| PCF Soft Shadows | Keep | Preserve filtered shadow edges as the baseline for performance and for diagnosing acne beneath machinery. |
| PCSS (Percentage-Closer Soft Shadows) | Test | Let poplar shadows soften far from their trunks while the tyre contact stays sharp. Check temporal noise. |
| Contact Shadows | Test | Add short, grounded shadows under cutter teeth, feet and tyre tread. Preserve physical contact when a wheel lifts. |
| Screen-Space Shadows | Test | Resolve small missing bolt and mirror-stalk shadows. Fade short traces where geometry leaves the frame. |
| Distance Field Shadows | Later | Trace against coarse stationary buildings and viaduct pillars. Compare leakage at thin railings with ordinary shadow maps. |
| Capsule Shadows | Test | Place soft, moving shadows under passenger limbs through the kneeling and boarding cycle. |
| Ray-Traced Shadows | Test | Use WGSL visibility rays for selected broad sources on simplified geometry. Evaluate penumbrae against a frozen reference. |
| Cloud Shadows | Build | M7 · Move the same cloud gap over the church, soil, dust and bonnet. Check that the shadow stays put during free look. |
| Shadow Bias / Slope Bias | Build | M2 · Tune against a grazing kerb, a steep roof and the reel in motion. Reject floating tyres and self-shadow striping. |
| Ambient Occlusion (AO) | Keep | Preserve small creases under trim and rails. Apply occlusion once to the relevant indirect component. |
| SSAO | Keep | Use the existing Bangkok High setting as the baseline. Protect transparent rain and gate edges from dark halos. |
| HBAO+ | Outside | The vendor implementation has no portable browser integration. Compare a custom horizon estimator with GTAO. |
| GTAO | Test | Test depth-based near occlusion under parked cars with edge-aware reconstruction. Reject darkening across gaps. |
| Ray-Traced AO (RTAO) | Later | Trace a short-range hemisphere on a frozen motorcycle close-up as a reference for cheaper live solutions. |
| Distance Field AO | Later | Ground broad arches and large props outside the camera view using the same occluders as indirect lighting. |
| Baked AO | Keep | Preserve the vehicle cavity bake on fixed parts. Separate moving contacts to avoid permanent shadows. |
| Specular Occlusion | Test | Suppress impossible sky glints inside a wheel arch without crushing reflections on exposed paint. |
| Micro-Shadowing | Test | Let tiny asperities in rough asphalt mask grazing highlights where the water film breaks. |
| Horizon-Based Occlusion | Later | Use as the underlying idea for one GTAO comparison. Do not layer several full-frame AO methods. |

## Reflections

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Screen-Space Reflections (SSR) | Test | Fill close moving details on the bike tank and curved coach panels. Inspect the screen edge while a taxi overtakes. |
| Hi-Z SSR | Test | Trace against a hierarchy of depth ranges for long glancing rays. Match depth reduction to the actual projection convention. |
| Reflection Probes | Test | Place local environments under the viaduct, inside the saloon and near open water for off-screen reflections. |
| Reflection Captures | Keep | Preserve the east and west façade cameras and roughness-filtered images. Check which moving objects each capture contains. |
| Box-Projected / Parallax-Corrected Cubemaps | Test | Correct the apparent position of ceiling lights seen in a bus window as the camera moves down the aisle. |
| Planar Reflections | Keep | The wet road and articulated bus glazing have strong known planes. Keep separate live mirrors for the driver. |
| Ray-Traced Reflections | Test | Use a software trace to restore an off-screen sign missing from a curved tank. Require a shading source at the hit. |
| Hybrid Reflections (SSR + RT Fallback) | Test | On a low-confidence screen hit, try a bounded world-space trace then a local capture. All paths stay on WebGPU. |
| Stochastic SSR | Later | Sample the rough specular lobe on wet concrete. Check that bright droplets do not turn into persistent sparkles. |
| Glossy Reflections | Keep | Preserve the difference between polished fairing, damp stone and rough puddle edges with filtered radiance. |
| Fresnel | Keep | Retain stronger grazing reflections on water and glass. Check that a near-normal view still reveals the road. |
| Specular Highlights | Keep | Give the same passing window a long highlight on brushed metal and a sharp one on clear coat. |
| Specular Anti-Aliasing | Test | Increase effective roughness for subpixel normal variation on cables, trim and wet asphalt. Check it in movement. |

## Ray Tracing & Path Tracing

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Hardware Ray Tracing | Outside | Shipping portable WebGPU offers no contract for dedicated ray hardware. Run selected intersections as compute work. |
| Ray Queries / Inline Ray Tracing | Outside | Follow the GPUWeb proposal. Today a shader must provide the portable traversal and intersection logic itself. |
| BVH (Bounding Volume Hierarchy) | Test | Use the verified building-box hierarchy for coarse visibility. Add triangle leaves where silhouettes demand accuracy. |
| TLAS / BLAS | Test | Reuse a bottom-level tree per rigid mesh and update top-level transforms for doors, coaches and wheels. These are app data structures. |
| RT Global Illumination (RTGI) | Test | Trace low-frequency probe rays around one moving light. Compare against the offline multi-bounce solution at matched exposure. |
| RT Reflections | Test | Evaluate a selected ray budget for curved metal misses. Keep the water plane as a reliable reference. |
| RT Shadows | Test | Compare a few visibility rays to a train window with a shadow map and an unobstructed area light. |
| RT Translucency | Later | Try secondary glass paths in a parked saloon still. During a run keep passengers and mirrors clear. |
| RT Caustics | Later | Test focused light under moving condo water in a frozen shot before considering a real-time approximation. |
| Path Tracing | Test | Accumulate a fixed replay tick into a high-quality photograph. Begin with opaque surfaces, a sky and one emitter. |
| Denoising | Test | Filter noisy lighting signals separately from sharp text and road markings. Compare with a long accumulation. |
| SVGF / Temporal Denoiser | Test | Reproject radiance, track variance and filter across matching surfaces. Reject ghost windows on a departing train. |
| NRD-style Denoising | Later | Separate diffuse and specular history using roughness and hit distance. A custom reduced method needs validation against SVGF. |
| Importance Sampling | Test | Prioritise bright windows, the sun and likely glossy directions. Check for energy bias against a converged reference. |
| Blue Noise Sampling | Test | Decorrelate low-count fog, shadow and reflection samples. Keep noise fixed to a reproducible sample schedule during capture. |

## Materials & Surfaces

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| PBR (Physically Based Rendering) | Test | Give the three vehicles a shared response to a reference sky, pavement and strip lamp. Recheck under each job’s grade. |
| Metallic / Roughness Workflow | Keep | Distinguish conducting bare metal from dielectric paint, rubber and varnish. Check the paint-to-chip boundary. |
| Albedo / Base Color | Later | Remove lighting baked into source colour where direct light would apply it a second time. Check against a neutral reference. |
| Normal Maps | Keep | Retain scanned asphalt and leather grain at driving distances. Verify tangent orientation after porting materials. |
| Detail Normal Maps | Later | Add fine enamel peel and brushed steel grain close to the camera. Fade to a filtered roughness response at distance. |
| Roughness Maps | Keep | Preserve the different highlights of seat leather, damp asphalt, chrome and worn grips. |
| Height Maps | Keep | Keep projecting aggregate through the water film. Calibrate heights against the tyre contact scale. |
| Parallax Occlusion Mapping (POM) | Test | Try a single cobbled kerb in a stopped cab view. Reject texture swimming and distortion at a grazing angle. |
| Displacement | Later | Add actual depth where the silhouette matters, such as a churned verge beside the wheel. Preserve the simulated road and kerb heights. |
| Tessellation | Outside | Standard WebGPU has no hardware tessellation stage. Subdivide offline or generate selected indexed patches with compute. |
| Micro-Displacement | Later | Generate close-up tread and chipped pavement relief in photo mode. Compare against bevels and filtered normals. |
| Triplanar Mapping | Later | Blend cliff, retaining-wall and stone textures around corners using world axes. Check that the bus never inherits world-locked dirt. |
| Layered Materials | Test | Keep base paint, exposed metal, grease, dust and clear coat separate so weather changes the right layer. |
| Material Blending | Later | Tie roadside transitions to paving repairs, traffic and drainage. Avoid repeating a uniform strip along the route. |
| Vertex Color Blending | Keep | Preserve part masks and per-vertex wear. Document which packed channels carry data and which represent colour. |
| Height-Based Blending | Test | Fill asphalt valleys first. Leave aggregate tips and raised paint visible as water deepens. |
| Clear Coat | Test | Give the Ducatij a narrow outer reflection over a broader red base, visible as it leans beneath one strip light. |
| Anisotropy | Later | Align highlights with the brushed grain on rail cars, handrails and exhaust parts. |
| Sheen | Later | Add grazing softness to seat fabric and riding cloth. Compare against the same material under saloon lighting. |
| Thin-Film Iridescence | Later | Restrict colour shifts to a few oily patches near the kerb. Keep navigation colours distinct. |
| Subsurface Scattering (SSS) | Later | Try a thin scattering approximation on ears and fingers backlit at the bus doors. |
| Screen-Space Subsurface Scattering | Later | Reserve for close passenger portraits. The normal driving cameras see little exposed skin. |
| Translucency | Later | Carry light through wheat, shelter panels and window curtains with different thickness responses. |
| Two-Sided Foliage Shading | Test | Orient leaf normals consistently on both faces and separate reflected from transmitted sunlight during the U-turn. |
| Transmission | Test | Improve double-pane coach glass and visor edges. Check that crossing lamps and mirrors stay legible through multiple layers. |
| Multi-Scatter Energy Compensation | Test | Compare rough metal under a constant environment against a furnace reference. Change the specular response only if energy is lost. |
| GGX / Microfacet BRDF | Test | Compare the existing custom night highlights against one documented reference for visibility, roughness and Fresnel. |
| Detail Textures | Keep | Put readable detail on tools, doors and handholds. Blur it away before distant surfaces shimmer. |
| Texture Atlases | Keep | Preserve the crop, signs and printed windows with mip padding. Inspect adjacent glyphs at oblique angles. |
| Trim Sheets | Later | Reuse bead lines, gutters, brick edges and window profiles across procedural shop modules. |
| Tileable Textures | Keep | Preserve real surface scale for repeated asphalt, soil and stone. Carry the scale through LOD changes. |
| Texture Bombing / Anti-Tiling | Later | Scatter sparse repairs, stones, leaves and worn patches over the base using stable world coordinates. |
| Stochastic Texturing | Test | Break obvious repeating soil and wall patterns. Compare distant shimmer and contrast against a simpler two-scale blend. |
| Decals | Later | Add old repair marks, inspection stickers, grease and patched signage where the player slows down. |
| Deferred Decals | Later | Use depth projection for dense marks on opaque streets only if the required material buffers already exist. |
| Mesh Decals | Later | Fit small labels to vehicle panels and signs. Preserve the existing camera-relative projection and depth tests. |
| Wear & Tear / Edge Wear | Later | Expose metal at working contact points, such as cutter tips and step edges. Keep protected corners painted. |
| Weathering | Later | Align sun fade, runoff and wheel splash with each part’s orientation and use. |
| Grime / Dirt Masks | Keep | Preserve the combine’s local deposits. Add dust behind the wheel and a clean arc beneath the wiper. |
| Curvature Maps | Later | Bake convex and recessed masks as artist inputs, then suppress wear on untouched edges. |
| Wetness / Rain Puddles | Build | M6 · Connect the existing road film to surface roughness, waves, displaced water and wake recovery. Grip remains a simulation result. |
| Snow Accumulation | Skip | The selected weather is sunrise, golden hour and monsoon. Spend the accumulation work on dust and water. |
| Moss / Age Layers | Later | Put moss along shaded damp joints below the viaduct and keep the sunlit coping dry. |
| Procedural Materials | Keep | Continue to vary buildings, road markings and crop with stable seeds. Make unique landmarks authored exceptions. |

## Geometry & Detail

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Level of Detail (LOD) | Keep | Retain near crop, grouped distant plants, simplified mirror surfaces and separate traffic meshes. Test every handoff in motion. |
| HLOD (Hierarchical LOD) | Test | Combine distant blocks into silhouettes with windows and rooflines. Swap to individual storefronts as the bike approaches. |
| Virtual Geometry (Nanite-style) | Later | Stream and select ordinary indexed clusters on one masonry block. Check cracks, silhouette stability and streaming stalls before extending. |
| Meshlets / Cluster Culling | Later | Partition complex buildings into small clusters, cull them in compute and feed ordinary draw calls. No mesh-shader stage is required. |
| GPU-Driven Rendering | Build | M7 · Let compute choose visible crop tiles, particles and decorative traffic detail. The CPU still determines what happened in the race. |
| Indirect Draw | Build | M7 · Compact visible IDs into GPU buffers and issue draws without a CPU count readback. Allocate distinct lists for different views. |
| Instancing | Keep | Share wheels, stalks, windows, lanterns and foliage. Make variation depend on a persistent instance ID. |
| Hierarchical Instanced Meshes | Later | Reject an entire orchard or market block before testing its instances. Recheck from the mirrors and sun. |
| Impostors | Later | Replace distant trees with depth-aware images that preserve the ridge silhouette. Keep nearby branches geometric. |
| Octahedral Impostors | Later | Blend neighbouring captured directions on a hilltop tree. Reject popping crown edges on a long bend. |
| Billboards | Keep | Use cards for distant heads of wheat, haze and small highlights. Avoid visible rotation near the camera. |
| Mesh Simplification | Keep | Preserve the shape of the rider, accordion joint, header and traffic gaps while dropping hidden surface detail. |
| Bevel / Chamfer Edges | Later | Add real highlight-catching edges to mirrors, door frames, panel lips and the cutter bar. |
| Weighted Normals | Later | Keep broad vehicle panels visually flat beside narrow bevels. Check travelling highlights on the moving model. |
| Smoothing Groups | Later | Split normals at manufactured seams. Keep continuity across intentionally curved paintwork. |
| Silhouette Detail | Keep | Prioritise awns, tread blocks, folding bellows, cables and passengers’ hands on rails. Check thumbnails as well as stills. |
| Kitbashing | Later | Compose original shopfronts from reusable shutters, vents, canopies and stalls with tracked asset provenance. |
| Modular Assets | Keep | Reuse the building and vehicle construction pieces. Vary signs and dressing by district. |
| Frustum Culling | Keep | Include wind, suspension, lean and spray displacement in bounds. Cull per camera and shadow pass. |
| Occlusion Culling | Test | Reject invisible interiors and rear blocks conservatively. Never drop a signal because its post is hidden. |
| Hi-Z Occlusion | Test | Use last-frame depth for static blocks, exempt new or moving hazards and bypass rejection on a camera cut. |
| Distance Culling | Keep | Preserve important skyline and navigation landmarks while suppressing small roadside clutter. |
| Streaming | Keep | Load the bus and night ride during earlier legs. Extend preparation to material variants, light data and reflection dependencies. |
| Virtual Texturing | Later | Page high-resolution surfaces only if measured texture residency or long unique road scans justify the complexity. |
| Runtime Virtual Texturing | Later | Compare a moving layered surface cache with the existing compact field mask and road tracks. Check seams on reversal. |
| Mipmapping | Keep | Filter reflections, lettering, crop cards and materials in the proper colour space. Check mip restoration after revisiting a job. |
| Texture Streaming | Keep | Make low mips usable first, then load close detail. Retain the needed signs in mirrors and at every practice entry. |

## Atmosphere & Sky

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Physical Sky Atmosphere | Test | Generate sky and aerial scattering from the same sun. Use the Dreamlike horizon and palette as a reference. |
| Rayleigh Scattering | Test | Give long hillside sightlines a cool blue separation while the low direct sun stays warm. |
| Mie Scattering | Test | Shape forward glare in damp air, chaff and spray. Limit it so the next row or traffic gap survives. |
| Aerial Perspective | Test | Separate the church, first ridge and distant hills with view-dependent scattering and extinction. |
| Height Fog | Keep | Retain local mist in the valley with a clean opening around the cutting edge. |
| Exponential Height Fog | Keep | Use the existing layered height falloff as a comparison for a richer volume, particularly in mirrors. |
| Volumetric Fog | Keep | Keep the current night scattering and shared sun visibility. Add local shafts under the train and lifted road. |
| Froxel Fog | Test | Light a camera-aligned 3D grid once for overlapping rain, mist and spotlights. Compare thin geometry and temporal lag with ray marching. |
| God Rays / Light Shafts | Test | Cast visible shafts through tree gaps and railway columns. Block them with the same geometry that shadows the road. |
| Crepuscular Rays | Test | Treat the long valley rays as a large-scale result of cloud openings. Check the direction against the sun. |
| Volumetric Clouds | Test | March a shallow animated cloud layer over Gutland. Compare its silhouettes at sunrise with the authored panorama and inspect reconstruction trails. |
| Cloud Shadows | Build | M7 · Derive the surface transmittance map from the same density and wind as the visible clouds. |
| Sky Dome | Keep | Keep a distant visual reference for the palette and reflections while testing dynamic clouds. Blend only the intended layers. |
| Star Field / Night Sky | Later | Preserve the storm-dark Bangkok sky. Reserve stars for a future clear night away from street lights. |
| Moonlight | Later | Use only if an exposed night vista needs a motivated cool key. Keep shop and traffic lights dominant. |
| Weather System | Later | Coordinate wind, shelter, rainfall, water, sound and exposure from the same job clock and spatial masks. |
| Rain / Snow Particles | Test | Emit illuminated, depth-aware rain streaks and splash droplets with world motion. Skip snowfall for these routes. |
| Wind System | Build | M7 · Move a gust through the treetops, wheat and chaff at different response rates. Preserve previous positions for motion vectors. |
| Dust / Haze | Build | M7 · Emit straw and dust in proportion to newly cut material. Let shadowed dust darken behind the machine. |
| Heat Shimmer | Later | Try a local exhaust distortion in a stationary truck shot. Keep the centre of the road clear. |

## Water

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| FFT Ocean | Skip | Ocean spectra solve the wrong scale for millimetres of water on asphalt and a shallow apartment floor. |
| Gerstner Waves | Later | Use a few long swells beyond the river bridge if the water becomes a visible subject. |
| Water Caustics | Later | Project subtle moving light onto the condo skirting board. Compare with a reference to avoid swimming-pool patterns. |
| Underwater Fog | Skip | No player camera enters deep water on the planned route. |
| Refraction | Build | M4 · Refract the scene beneath moving visor droplets. Read from a separate scene texture and keep signals readable through the rain. |
| Foam | Later | Confine tiny bubbles to a fast squeegee edge or a draining puddle. Keep still areas clear. |
| Shoreline Waves | Later | Restrict to a close riverbank shot. Use a wet edge and meniscus indoors. |
| Flow Maps | Test | Move water toward gutters, drains and canopy drips using authored slopes. Keep water out of dry covered lanes. |
| Depth-Based Water Color | Later | In shallow water favour darkened substrate and exposed aggregate. Reserve visible absorption for thicker layers. |
| Water Reflections | Keep | Let the existing planar capture anchor long off-screen reflections. Break them with moving surface normals and roughness. |
| Wet Surfaces | Build | M4 · Distinguish damp concrete, raised thermoplastic, polished puddles and drying tyre paths in a single pool of light. |
| Ripples | Build | M6 · Combine local wave impulses from rain, wheels and drips. Check a stopped bike, a lifted wheel and reversal over a cache boundary. |

## Foliage & Nature

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Foliage Wind Animation | Keep | Preserve moving wheat and foliage. Make one visible gust cross rows and shelter behind a hedge. |
| Vertex Wind | Keep | Keep roots planted and bend stems toward the reel. Match depth, shadow, main and previous-frame positions. |
| Pivot Painter | Later | Encode branch pivots and stiffness in exported mesh data for a poplar. Compare with smooth whole-tree bending. |
| Grass Instancing | Later | Drive grass clump density from projected size and stable seeds. Keep the verge dense at wheel height. |
| Grass Interaction | Test | Bend verge grass beneath a tyre, let it spring back slowly and keep genuinely harvested wheat permanently cut. |
| Tree Impostors | Later | Maintain a layered ridge line past the village. Exchange crowns only where the canopy’s projected silhouette agrees. |
| Foliage Translucency | Build | M7 · Differentiate waxy leaves, fine grass and dry wheat as the sun moves behind the combine. |
| Leaf Backlighting | Keep | Keep the warm through-light already visible on seed heads. Let the effect fall away when the vehicle turns. |
| Alpha-to-Coverage | Keep | Preserve thin awns in the multisampled baseline. Compare any temporal path at rest and during a turn. |
| Dithered LOD Transition | Test | Crossfade clumps using stable per-plant thresholds. Reject sparkling grain in direct light or in mirrors. |
| Procedural Scattering | Keep | Seed the placement of crop, hedges and weeds independently from gameplay randomness. |
| Biome Rules | Later | Put shorter dry grass on exposed ridges and dense growth along moist fence lines. Keep stopping sightlines clear. |
| Ground Cover | Later | Add flattened straw, weeds and seed heads where the player judges the edge of a pass. |
| Rocks & Debris Scattering | Later | Scatter small stones in ruts and near the gate. Keep purely visual debris below the scale of a perceived obstacle. |
| Terrain Blending | Keep | Blend actual cut coverage into stubble, straw, exposed earth and the adjoining verge without smearing the cut edge. |
| Landscape Layers | Later | Author terrain, drainage, growth, cultivation and tyre marks separately. Let the same masks affect light and surface response. |

## Post-Processing & Camera

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| HDR Rendering | Keep | Keep linear high-range scene colour through reflection, atmospheric and lens effects. Verify separately from HDR display output. |
| Tone Mapping | Keep | Apply the display transform once, after compositing scene light. Check against a reference image reflected in both mirrors. |
| ACES | Later | Compare the engine’s ACES-inspired curve with the current neutral transform on coral paint, honey wheat and neon. |
| Filmic Tone Curve | Later | Test highlight roll-off on the white sun and headlamp. Fix exposure and grade before comparing curves. |
| AgX | Test | Compare a validated AgX display transform for saturated lights against neutral and ACES. Avoid stacking display curves. |
| Color Grading | Keep | Preserve separate grades for Gutland, the city and Bangkok. Keep the HUD and control colours outside the scene grade. |
| LUTs | Test | Author a 3D colour transform per job. Test the same paint and neutral patches through every transform. |
| Auto-Exposure / Eye Adaptation | Test | Ease the exit from the expressway into open rain. Limit gain and rate so approaching headlights never darken a gap. |
| EV100 Exposure | Test | Give the direct and indirect lighting tests a repeatable camera exposure and a calibration target. |
| Local Exposure | Test | Balance a dim cab against a bright street. Reject halos around glazing, lamps and overhead wires. |
| Bloom | Keep | Allow small high-radiance sources to glow while retaining a dark space between adjacent tail lamps. |
| Lens Flare | Later | Test an occlusion-aware response to direct sun in a replay. Hold it behind the tree line when the source is blocked. |
| Anamorphic Flare | Later | Offer a restrained optional replay lens. Avoid horizontal streaks across lane gaps in competition. |
| Depth of Field (DoF) | Test | In Photo mode rack focus between the rider and a passenger beyond wet glass. Keep all driving distances readable during play. |
| Bokeh | Test | Resolve out-of-focus street lights as aperture-shaped highlights, with foreground occlusion and no bright fringe on the rider. |
| Motion Blur | Later | Start with a shutter control for replay export. Judge speed against the readability of the next stopping cue. |
| Per-Object Motion Blur | Test | Blur spinning spokes and a passing coach independently of the stationary dashboard. Use real object velocities. |
| Chromatic Aberration | Skip | Coloured fringes compromise thin lettering, mirror edges and signal recognition. |
| Vignette | Keep | Retain subtle helmet-edge shading. Protect mirror and shoulder regions in peripheral vision. |
| Film Grain | Later | Offer an optional finish for saved stills, applied after accumulation. Keep it out of temporal history. |
| Lens Distortion | Later | Offer a calibrated wide tracking lens for exports. Avoid shifting perceived tyre position near the kerb. |
| Sharpening | Later | Apply only after reconstruction. Inspect foliage and reflective lines for ringing. |
| Physical Camera (Aperture, Shutter, ISO) | Build | M7 · Connect exposure, focus and blur in the photo camera. Lock race exposure separately so creative settings never obscure play. |
| Cine Camera | Later | Extend the replay director with repeatable keyframes, focus marks and cuts anchored to the same recorded inputs. |
| Focal Length / Sensor Size | Test | Define a sensor and derive vertical FOV. Match a reference composition across the photo viewer and the offline renderer. |
| Camera Shake | Test | Pass a small measured suspension impulse to the mounted camera. Provide a stable option for reading the cutter and kerb. |
| White Balance | Test | Place a neutral patch in each scene. Preserve the difference between warm ceiling strips, cool daylight and saturated signs. |

## Anti-Aliasing & Upscaling

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| TAA (Temporal Anti-Aliasing) | Test | Compare the engine baseline in motion against MSAA. Reject doubled cables, a translucent rider or wheat reappearing after cutting. |
| TSR (Temporal Super Resolution) | Test | Develop a browser reconstruction pass only after reliable motion and history rejection. Compare with engine TAA upscaling and native resolution. |
| DLSS | Outside | A website cannot rely on the native NVIDIA integration. Use the same input signals for a WGSL reconstruction experiment. |
| FSR | Test | Evaluate a portable adaptation of publicly documented spatial or temporal techniques. Name the exact version and implementation before claiming FSR support. |
| XeSS | Outside | The vendor runtime is not a portable WebGPU capability. Keep a device-independent reconstruction path. |
| MSAA | Keep | Retain the tested four-sample HDR baseline, especially where wheat uses sample coverage. |
| FXAA | Skip | A simple edge blur is a weak trade for small signage. Compare SMAA first if temporal history is unsuitable. |
| SMAA | Test | Compare single-frame edge treatment on fine lettering, mirrors and rain where unstable temporal history is costly. |
| Temporal Reprojection | Build | M6 · Reuse history only when previous depth, surface identity and motion agree. Clear invalid views on recovery or a cut. |
| Jitter | Build | M7 · Use a known subpixel sequence per view for accumulation. Keep it out of HTML, input mapping and unfiltered mirrors. |
| Motion Vectors | Build | M6 · Track previous camera, rigid transforms, bus halves, passengers, wheels, wind and cut state. Mark newly exposed pixels invalid. |
| Dynamic Resolution | Test | Adjust internal resolution slowly under sustained GPU pressure. Preserve the HUD, avoid oscillation and reset affected histories. |
| Frame Generation | Skip | A synthetic frame adds no new steering observation. Keep direct response for racing and use extra samples for offline replay export. |

## Animation & Characters

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Skeletal Animation | Build | Passenger · Rig a small cast for boarding, gripping a rail, riding and stepping down. Keep the current passenger timetable authoritative. |
| Control Rig | Later | Author reusable hand, foot and seat targets in the content tools. Export bones and constraints the runtime can reproduce. |
| IK (Inverse Kinematics) | Build | Passenger · Keep a hand planted on the rail while the coach turns. Reuse the solver for the steering wheel and handlebars. |
| Full-Body IK | Later | Give a standing passenger one planted foot and one handhold while balancing around the joint. Check shoulder reach and knee limits. |
| Foot IK / Foot Placement | Build | Passenger · Place a foot on the moving step at the actual kneel height. Check the high platform at Gare Centrale. |
| Motion Matching | Later | Revisit once enough varied examples of crowd motion exist. The current short boarding paths favour explicit clips. |
| Animation Blending | Build | Passenger · Blend standing, stepping and sitting without a jump when a passenger changes support. |
| Blend Spaces | Later | Interpolate balancing poses with signed lateral acceleration and braking intensity. Mirror left and right tests. |
| State Machines | Keep | Feed visible poses from existing boarding, seated, riding and unloading transitions. Never let a clip finish decide a split. |
| Root Motion | Later | Extract stride information offline to fit walking to fixed tracks. The simulation owns the root’s destination and timing. |
| Motion Warping | Later | Fit the final two steps to either open door, retaining the exact threshold tick. |
| Procedural Animation | Keep | Preserve articulated bellows, wheel spin, loaded suspension, instruments, passenger poses and bike lean. |
| Additive Animation | Later | Layer a glance at the passing coach or a grip correction over the balance pose. |
| Ragdoll | Skip | The job is precise driving. Keep recoveries predictable and use bounded mechanical responses. |
| Physical Animation | Test | Give straps, coats and wrists a damped response to braking. Clamp travel near poles and neighbouring riders. |
| Cloth Simulation | Later | Try a small baker’s apron or a flag in the viaduct wind. Keep collision constraints local and reproducible. |
| Hair / Groom | Later | Give the driver a recognisable ginger silhouette in the mirrors using stable shaped geometry and cards. |
| Strand Hair | Later | Reserve individual fibres for close portraits. Check temporal stability on the beard before adding more detail. |
| Facial Animation | Later | Use restrained blinks, gaze and smiles at door and horn events. Keep the silent storytelling. |
| Blend Shapes / Morph Targets | Later | Model a few asymmetric expressions and eyelid closures shared across the near cast. |
| Eye Shading | Later | Add a restrained corneal highlight only in close saloon shots. Check eyes through side glass. |
| Skin Shading | Later | Separate warm skin response from painted surfaces under the same changing light. Compare in open sky and beneath the ceiling strips. |
| Secondary Motion | Test | Let hanging straps, mirrors, jacket folds and loose cab items settle after braking. |
| Retargeting | Later | Share authored motions across differently proportioned passengers, then recalibrate handrails, step heights and seats. |

## VFX & Physics

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Particle Systems | Keep | Preserve the distinct trajectories of combine chaff, falling grain, road spray and rain. |
| GPU Particles | Build | M6 · Emit from wheel-contact history, then reuse the method for the header swath. Simulate drag, wind and collisions with simple surfaces in compute. |
| Niagara-style VFX | Later | Share a small set of emitter inputs, forces and material responses across jobs. Avoid committing to a full visual scripting editor. |
| Flipbook Textures | Later | Add evolving puffs of chaff and fine tyre mist in the middle distance. Use real geometry close to the camera. |
| Soft Particles | Test | Fade mist against scene depth where it meets a door, wheel or median. Test around transparent windshields. |
| Fluid Simulation | Test | Start with a moving two-dimensional wave grid for road disturbance. A future condo needs a separate mass-conserving gameplay model. |
| Smoke / Fire Simulation | Skip | Use the volume work for lit dust and water spray. Fire has no role in the current jobs. |
| Destruction | Skip | Preserve the authored routes and repeatable recovery rules. A destructible city would change what later drivers encounter. |
| Fracture | Later | Consider offline broken edges on paving and kerbs. Runtime fracture adds little to these jobs. |
| Rigid Body Physics | Later | Use constrained cosmetic motion for a hanging sign or hand strap. Keep all scoring contacts in the fixed-tick simulation. |
| Vehicle Physics | Keep | Retain wheel load, steering, the articulated joint and motorcycle grip. Renderer work must replay previous rules unchanged. |
| Soft Body | Later | Approximate visible tyre squash from load and bellows compression from joint angle. Check that the contact patch stays grounded. |
| Debris | Later | Throw chopped straw, grains and small water droplets along the actual path. Reconstruct their history after a camera switch. |
| Impact Effects | Later | Tie tyre scrub, body motion, muted impact sound and a short feedback pulse to the same contact event. |
| Screen-Space Effects | Keep | Retain the visor and selective lens effects. Mask the UI and avoid treating absent off-screen geometry as empty space. |

## Game Feel

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Hit Stop | Skip | A frozen racing frame hides the next control response and conflicts with the single running clock. |
| Screen Shake | Later | Keep impact motion brief and optional. Read a kerb throughout it and avoid stacking it with suspension movement. |
| Camera Lag / Smoothing | Keep | Preserve stabilised chase framing. Tune yaw and position separately while checking a rapid opposite steer. |
| Camera Look-Ahead | Test | Use heading, speed and road curvature to expose the next bend. Keep both exits visible at a route choice. |
| Coyote Time | Skip | Platform-jump grace has no direct analogue here. Existing service tolerances already address a marginal stop. |
| Input Buffering | Later | Consider a short, explicit door-request window only after driving tests. Any timing advantage requires a new recorded rules version. |
| Animation Canceling | Skip | Keep the door, pipe and kneel timing legible and consistent. Do not let a visual shortcut bypass mechanical state. |
| Juice | Later | Align sound, load, light, particles and a small haptic pulse at the exact moment the header meets standing wheat. |
| Haptics / Rumble | Build | Audio · Offer device-checked pulses for tyre slip, gear changes and the first cut. Duplicate all meaningful information visually or audibly. |
| Responsive Controls | Keep | Check input-to-visible-steer latency while compiling, streaming and changing jobs. Preserve held-input clearing on pause and focus loss. |
| Easing Curves | Later | Use critically damped responses for instruments, settling seats and camera offsets. Keep steering commands direct. |
| Squash & Stretch | Skip | Let loaded tyres and suspension deform according to a mechanical cause. Keep vehicle proportions believable. |
| Anticipation | Later | Signal gear engagement with lever travel, a waiting passenger’s weight shift and a dip before the bus kneels. |
| Follow-Through | Later | Let loose straps swing after a stop and dust continue after the header leaves wheat. |

## Audio

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Spatial Audio | Build | Audio · Extend current panning with stable world-space emitters for a train, another bus, horns and passing scooters. |
| HRTF | Test | Compare headphone localisation of a scooter overtaking from behind with stereo panning. Check front–back confusion. |
| Occlusion / Obstruction | Build | Audio · Extend existing door and shelter filtering with simple tests through glass, solid walls and open doorways. |
| Reverb Zones | Build | Audio · Crossfade the open valley, hard-walled canyon, saloon, railway and covered expressway by listener position. |
| Convolution Reverb | Test | Use short, cleared impulse responses for the saloon and viaduct. Check tails through job changes and pause. |
| Ambisonics | Later | Try a rotating diffuse market bed for headphones. Keep specific warnings and engines separately positioned. |
| Procedural Audio | Test | Modulate tyre hiss with contact speed and water, and crop noise with fresh cuts. Keep the existing recordings for character. |
| Adaptive Music | Keep | Preserve job scores, speed response and warning ducking. Rehearse a cut from door pressure release to helmet rain. |
| Dynamic Mixing | Keep | Preserve user levels and camera perspective. Make the railway warning distinct against horns, rain and music. |
| Footstep Surface Detection | Build | Passenger · Switch from stone to metal step to rubber floor at each planted foot during boarding. |
| Doppler Effect | Test | Use relative radial velocity on approaching trains and passing cars. Reset velocity on a camera cut. |
| Ambient Soundscapes | Keep | Keep birds and wind at dawn, the bakery shift, overhead trains and rain. Let the same shelter affect sound and drops. |

## World Building

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| World Partition / Streaming | Later | Stream route cells with bundled geometry, probes, sound and material variants. Include what rear and reflection cameras can see. |
| Open World Streaming | Later | The routes are authored corridors. Revisit arbitrary travel only if future gameplay needs it. |
| Procedural Content Generation (PCG) | Keep | Retain reproducible street blocks, crop variation and district dressing, with explicit exceptions for landmarks. |
| Data Layers | Later | Separate collision, architecture, dressing, lights, sound and weather so an artist can isolate one contribution. |
| Level Instances | Later | Package a station, corner shop or shelter with lighting, audio and simplified reflections. Expose meaningful variation controls. |
| Landscape Sculpting | Later | Frame the church and bridge with layered ridges. Preserve the existing playable road and field relief. |
| Spline Tools | Later | Author kerbs, cables, overhead strips and roadside details against the game’s sampled route. Check changes at junctions. |
| Road Generation | Keep | Derive lane paint, drainage, light spacing and traffic reference positions from the same road definition. |
| Set Dressing | Later | Spend detail at stops and crossings, where the player has time to notice it. Keep approaching lane gaps clear. |
| Environmental Storytelling | Keep | Follow a flour-marked apron from the bakery doorway to a saloon seat. Let the passenger look up at a familiar horn. |
| Composition | Keep | Give each driving view a foreground job, a middle-distance decision and a landmark beyond. |
| Leading Lines | Keep | Use crop rows, kerbs, viaduct arches and aligned shop lights to reveal the line through a bend. |
| Value Hierarchy | Keep | Keep the next hazard or decision at strong local contrast. Check a small greyscale frame through glare and spray. |
| Color Scripting | Keep | Carry honey and sage into coral and cream, then midnight blue, cyan and magenta. Reserve aquamarine for the condo. |
| Silhouette Readability | Keep | Keep both sides of the header, the accordion joint and scooter handlebars distinct against the background in motion. |
| Scale Reference | Later | Put familiar hands, kerbs, steps and vehicles beside large structures to sell the height of the viaduct and span of the valley. |
| Clutter / Props | Later | Concentrate fruit crates, potted plants, drain covers and cables at the edge. Keep competing shapes out of steering gaps. |

## Performance

| Technique | Call | Best use or decisive test |
| --- | --- | --- |
| Frame Budget | Keep | Record frame pacing, input response and hitches now. Choose acceptable costs after seeing the quality gain on target hardware. |
| GPU Profiling | Build | M1 · Time named passes when timestamp queries are available. Keep uninstrumented pacing runs and label missing GPU timings unknown. |
| Draw Call Batching | Keep | Preserve repeated material batches, splitting only where wasted visibility or sorting justifies it. |
| Async Compute | Outside | Schedule independent compute and rendering through the device queue. Let the implementation decide overlap. Do not assume a second hardware queue. |
| Shader Caching | Build | M1 · Deduplicate variants by features, formats and layouts. Expect cold starts and rebuild after device replacement. |
| PSO Precaching | Build | M1 · Issue small offscreen draws with the actual formats, layouts, sample count and blend states before handovers. Repeat after loss. |
| Variable Rate Shading | Outside | Use lower-resolution fog, light and reflection buffers with depth-aware upsampling. Standard WebGPU exposes no per-tile shading-rate control. |
| Overdraw Reduction | Test | Measure alpha-heavy crop, rain, glass and mist separately. Cull hidden clumps and soften the particle density near the lens. |
| Memory Streaming | Build | M5 · Evict inactive high-detail layers while preserving what the next view and a quick practice return require. Check restoration on repeat. |
| Bindless Rendering | Outside | Use texture arrays, atlases and grouped material tables. Track the resource-table proposal separately from the shipping path. |
| Render Graph | Build | M1 · Express depth, visibility, light, fog, reflections, composition and history as named dependent passes with explicit resource lifetimes. |
