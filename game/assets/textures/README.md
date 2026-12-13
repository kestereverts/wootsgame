# Surface sources

The JPG sources here are the original 1K maps from [Poly Haven](https://polyhaven.com/license), licensed under [CC0 1.0](../sources/CC0.md). Their checksums were matched to the publisher's file metadata. The [manifest](../manifest.json) records the source SHA-256, artist, source page, exported dimensions, quality and shipped bytes. The filenames use `diff` for diffuse colour, `nor_gl` for OpenGL normals, `disp` for displacement and `rough` for roughness.

| Set | Author | Use |
| --- | --- | --- |
| [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) | Amal Kumar | Diffuse aggregate and OpenGL surface normals for the road, repairs, wheel paths and paint |
| [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel | Fractures, worn paint and sealed edges in Bangkok |
| [Asphalt 04](https://polyhaven.com/a/asphalt_04) | Sergej Majboroda and Jenelle van Heerden | Matched colour, height and OpenGL normals on a 4.04 m repeat. High points break the water film. |
| [Concrete Wall 006](https://polyhaven.com/a/concrete_wall_006) | Charlotte Baglioni and Dario Barresi | Colour and normals for the precast elevated railway, with longer vertical streaks on the piers |
| [Cracked Concrete Wall](https://polyhaven.com/a/cracked_concrete_wall) | Dimitrios Savva and Rico Cilliers | Flaking kerb paint and weathered concrete |
| [Fabric Leather 01](https://polyhaven.com/a/fabric_leather_01) | Rob Tuytel | Matched leather normal and roughness maps on the rider’s gear |
| [Plaster Stone Wall 01](https://polyhaven.com/a/plaster_stone_wall_01) | Charlotte Baglioni | Diffuse plaster, masonry detail and wall normals for Luxembourg, with colour reused on the paving |
| [Rough Wood](https://polyhaven.com/a/rough_wood) | Rob Tuytel | Diffuse and normal detail aligned along fence posts and rails |
| [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | Diffuse and normal detail around trunks and limbs |
| [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni | Grass and verge colour at two scales, with a matching normal map |
| [Brown Mud Dry](https://polyhaven.com/a/brown_mud_dry) | Rob Tuytel | Dry earth, clods and small stones under the cut crop, with a matching normal map |
| [Withered Grass](https://polyhaven.com/a/withered_grass) | Charlotte Baglioni | Scattered straw over the earth and fibre detail on the bales |

The [asset build](../scripts/build.py) converts these to WebP with `cwebp` 1.6.0 using method 6. The dawn panorama comes from [shared atmosphere](../../../prototypes/atmosphere/README.md#sky-asset), which retains the original prompt, dimensions and encoding settings.

The game generates the wheat, grass and leaf cutouts locally from independent seeded streams. Blender generates the base colours and bakes short-range occlusion into the vehicles. Surface wear uses a small repeating noise texture in each part's local coordinates so it stays attached when wheels spin and the header moves. The concept illustrations and private reference book stay out of the bundle.

The [Bangkok source notes](bangkok.md) cover the separately generated skyline, shophouses, shop interiors and LED illustrations. Bangkok reuses the worn asphalt pair from Luxembourg for fine surface variation. The game generates the cast-iron covers, storefront lettering, taxi registrations and median plants locally.
