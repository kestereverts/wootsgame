# Line 10 · Bonnevoie and the street frontages

The route is fictional. All the building, bridge and street furniture geometry here is original, generated in metres by the game. The photographs, plans and publications below were used for study only. The surfaces use the game's existing [limestone maps](../../../assets/textures/README.md), foliage and sign atlas.

## Railway crossing

The railway runs along X. Fleet 317 approaches on the negative Z side. The rail head is the local height datum, 10.048 m above the road. The sleeper, rail, wheel and contact wire positions share that datum. The bottom flanges are 8.228 m above the road. The nearest abutment plinth starts 10.582 m from the road centreline, outside the 10.25 m paved section.

The ballasted deck bears on transverse beams. The end plates line up with the vertical stiffeners of the two longitudinal girders. The end stiffeners straddle shoes on four masonry seats. The steel stops just short of the stone backwalls. The approach vaults spring from the piers and abutments. The first opening on either side houses a workshop. This is a visual construction for the game, without engineering certification.

- [Steel Construction Institute and BCSA, half-through bridges](https://steelconstruction.info/sectors/bridges/half-through-bridges) and [U-frame action](https://steelconstruction.info/sectors/bridges/design-for-half-through-construction) informed the relationship between the deck, cross-girders and stiffeners.
- [CFL, Pulvermühle project](https://groupe.cfl.lu/en-gb/project/detail/construction-second-viaduct-pulvermuhle), [Karl Gotsch’s photograph of the old viaduct](https://www.karl-gotsch.de/Bilder/Luxemburg_Pulvermuehleviadukt.JPG) and [the north approach during construction](https://www.bahnbilder.de/1024/luxemburg-nordausfahrt-aus-dem-bahnhof-681577.jpg) informed the masonry, springing courses and overhead portals.

## Streets and courtyards

- The [Luxembourg City Tourist Office’s architectural walk](https://www.luxembourg-city.com/media/722068b4-6893-4bce-b5d4-af22d5dfbb46/architectural-tour-of-the-railway-station-district-gb.pdf) shows the rounded corner façades, projecting bays, slate roofs, ornate dormers and wrought iron in the station district.
- The [Institut national pour le patrimoine architectural](https://inpa.public.lu/fr/patrimoine/industriel/conservation_mise_valeur/lux_rotondes.html) and [Rotondes history](https://www.rotondes.lu/fr/rotondes/rotondes/historique) inspired one 52 m diameter former engine shed and its glazed lantern.
- [Ville de Luxembourg’s markets](https://www.vdl.lu/en/visiting/leisure-and-recreation/luxembourg-city-markets/markets-luxembourg-city) informed the covered produce stands. The market hall and café are invented for these corners.

The [street light baker](../../../assets/scripts/luxembourg.ts) reads the original plot dimensions, plaster colours and tree layout. Infill uses live shadows and the existing street probes. The trees in the courtyards are placed after the bake layout is generated. Keep decorative choices independent of the plot stream. Close details go in the district’s existing distance-limited batches, with simplified silhouettes in the bus mirrors.

## Street lighting

The [cast-iron posts](lamps.ts) take their proportions from [Rue du Marché-aux-Herbes](https://commons.wikimedia.org/wiki/File:Luxemburg,_die_Rue_du_March%C3%A9-aux-Herbes.jpg) and the [street view near the palace](https://www.intltravelnews.com/sites/default/files/Lux_ShoppingLuxCity.jpg). The [Place Guillaume II close-up](https://images.trvl-media.com/place/6077198/bf118164-817a-4dcf-9d6e-d402a0d9534d.jpg) shows the vented crown, rolled hood, glazing bars and curved stays. The municipal feature [Lumières sur la ville, pages 40–41](https://www.vdl.lu/sites/default/files/media/magazine/City_CITY2019_10-BD.pdf#page=40) shows a three-lantern standard and the hinged lid opened for maintenance.

The [lantern](lantern.ts) uses an opaque opal diffuser with a warm source behind it. The material simulates the light on the adjoining metal. It adds no point lights, transparency pass or glow overlay. The main instanced meshes cast shadows and appear in the coach reflections. The finer fittings share their own meshes and use shorter visibility ranges. Ten posts shift along the pavement to clear furniture and trees. The square uses the same post with two additional arms.

In the Line 10 recording, look to the right in chase view at 00:36.91 for the lantern and at 01:57.54 for the whole column. For a cab view along the bridge, press **C** and seek forward to 01:26.15.

To inspect the route, choose **Practice → Line 10 → Watch**. Set the time before pressing **C** for the cab. Seeking backwards restores the automatic camera. Check the avenue at 01:43, the railway at 02:44–02:48, the roundhouse and café at 02:50 and the market at 03:04.
