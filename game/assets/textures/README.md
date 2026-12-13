# Surface sources

The JPG sources here are the original 1K maps from [Poly Haven](https://polyhaven.com/license), licensed under [CC0 1.0](../sources/CC0.md). Their checksums were matched to the publisher's file metadata. The [manifest](../manifest.json) records the source SHA-256, artist, source page, exported dimensions, quality and shipped bytes. Diffuse and OpenGL normal files use the corresponding `diff` and `nor_gl` suffixes.

| Set | Author | Use |
| --- | --- | --- |
| [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) | Amal Kumar | Diffuse aggregate and OpenGL surface normals for the road, repairs, wheel paths and paint |
| [Plaster Stone Wall 01](https://polyhaven.com/a/plaster_stone_wall_01) | Charlotte Baglioni | Diffuse plaster, masonry detail and wall normals for Luxembourg, with colour reused on the paving |
| [Rough Wood](https://polyhaven.com/a/rough_wood) | Rob Tuytel | Diffuse and normal detail aligned along fence posts and rails |
| [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | Diffuse and normal detail around trunks and limbs |
| [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni | Grass and verge colour at two scales, with a matching normal map |
| [Brown Mud Dry](https://polyhaven.com/a/brown_mud_dry) | Rob Tuytel | Dry earth, clods and small stones under the cut crop, with a matching normal map |
| [Withered Grass](https://polyhaven.com/a/withered_grass) | Charlotte Baglioni | Scattered straw over the earth and fibre detail on the bales |

The [asset build](../scripts/build.py) converts these to WebP with `cwebp` 1.6.0 using method 6. The dawn panorama comes from [shared atmosphere](../../../prototypes/atmosphere/README.md#sky-asset), which retains the original prompt, dimensions and encoding settings.

The game generates the wheat, grass and leaf cutouts locally from independent seeded streams. Blender generates the base colours and bakes short-range occlusion into the vehicles. Surface wear uses a small repeating noise texture in each part's local coordinates so it stays attached when wheels spin and the header moves. The concept illustrations and private reference book stay out of the bundle.
