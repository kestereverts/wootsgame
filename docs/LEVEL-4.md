# Level 4 · Bangkok in the rain

Open **Practice** and select **Bangkok** to ride, or choose **Watch** for the 3:03.492 reference run. The [speedrun](../game/README.md) cuts here as the last passenger steps off Line 10 at Gare Centrale. The clock keeps moving.

![The Ducatij in Nana, with the tuk-tuk at the kerb, a scooter between lanes and a green and yellow taxi by the median.](art-direction/bangkok-nana.webp)

## One avenue, two directions

Ride 7.2 km from Nana to the Talat Noi night market. The road is an invented compression of Bangkok. Traffic keeps left. The median opens at junctions, where the rider can cross into oncoming traffic and back. The side streets have invisible walls. The river bridge has a continuous divider. A [short driving trace](../game/tests/fixtures/bangkok-return-v5.json) tests both directions in live traffic. The rider crosses the centre at 139.0 m and comes back at 456.4 m with no impact or recovery.

**W** opens the throttle. Steer with **A** and **D**. Release to straighten on the new line. Hold **S**, **↓**, the left trigger or **▼** on touch to brake, then walk the bike backwards. Steer to reverse out of a tight gap. The dash shows **R**. Release to stop, or use **Space** or gamepad **B** to keep the bike still. **E** held under power shifts the rider back. The front can lift at low speed. Let go to settle it before you need to turn. A standard gamepad uses the triggers, left stick, **B** for the brake and **A** to lean back. Touch offers the same actions. **R** recovers on the left without stopping the clock.

| Nana and Asok | Makkasan and Pratunam |
| --- | --- |
| ![Rider filtering between a pickup and a taxi at a crossing](art-direction/bangkok-rail.webp) | ![Amber lights under the expressway](art-direction/bangkok-expressway.webp) |
| The first pair of red lights is at 1,350 m. A bell starts seven seconds before the scheduled crossing. Scooters can fill the gap between queues. | The orange beams mark a covered stretch. Rain and spray ease off under the deck. Watch how the remaining water breaks up the light on the road. The second train crosses at 3,450 m. |
| ![The Ducatij throws water off its tyres beneath the railway](art-direction/bangkok-pass.webp) | ![Violet arches over a wet street](art-direction/bangkok-silk.webp) |
| Short steering inputs work well between cars. Try to finish the bank before drawing alongside a van. | Follow the violet ribbons out of Pratunam. The third train crosses at 5,550 m in Yaowarat. |

![A red and gold gateway under the lanterns in Yaowarat.](art-direction/bangkok-yaowarat.webp)

The elevated railway peels away. Watch for the gold cable fan beyond the traffic lights. The crossing opens into a second span in cyan. Look left for the observation wheel. Across the river, keep the line through the final scooters and cross the chequered strip by the fried chicken stall.

![A fan of gold stays, cyan pylons beyond and lights spreading across the river bridge.](art-direction/bangkok-bridge.webp)

## Cameras

**C** cycles chase, helmet, high and low tracking. Hold **Shift** to glance back. Click the scene once to look around and again to keep that angle. Press **X** to centre the view. **V** freezes the shot, including the traffic and rain. Drag to compose, zoom with the wheel and choose **Save photo** for a clean PNG. In a replay, changing the camera takes over from the automatic cuts.

![Live rev bar, speed and gear, with a view behind in the two stem mirrors.](art-direction/bangkok-helmet.webp)

## The machine

The [Ducatij 404 R](../game/assets/scripts/ducatij/README.md) is an original Blender model. The real nickname inspired the badge. A separate story about riding out for food supplied the destination. The route and machine specifications are fictional.

![The launch in Nana shows the rear contact patch, extended fork and rider reaching for the bars.](art-direction/bangkok-wheelie.webp)

At launch the bike and rider have a combined mass of 272 kg. The wheelbase is 1.45 m. The radii are 318 mm at the rear and 302 mm at the front. The [current simulation](../game/src/simulation/ducatij.ts) reads the controls at 120 Hz and integrates two equal half steps per tick.

The engine drives the rear tyre through six ratios with brief cuts during shifts. Each wheel has its own rotational inertia. The contact patch sees the difference between tread speed and road speed. Braking loads the fork and unloads the rear. The two tyres share their individual grip between driving or braking and turning. Each samples the [water depth](../game/src/simulation/water.ts) beneath it, including the wetter wheel paths, gutters and sheltered asphalt. Crossing wet road paint costs grip.

At walking pace you can hold full lock for a tight circle. At speed a short steering input starts with opposite lock. Bank angle and tyre slip build lateral force over a short travel distance. Front and rear forces act at different distances from the centre of mass, changing the bike’s yaw rate. On release the rider balances the bike and aims back down the avenue. That leaves the rider free to split two queues. Contact with a kerb takes speed out of the impact and leaves some forward momentum.

Hold **W** and **E** to move weight back under power. If the torque at the rear contact overcomes the restoring moment, the front rises. The rider modulates the throttle to keep the pitch under control. The front wheel coasts and the rider has to land before making a hard turn. Releasing **E** moves the load forward and the fork absorbs the landing.

For current measurements see the [rules 14 riding notes](../game/DUCATIJ.md). The earlier [handling checks](../game/tests/motorcycle.test.ts) reach 100 km/h in 4.10 seconds from Nana on a clear road. Under full braking from 31 m/s, reducing the friction coefficient at both tyres from 0.94 to 0.70 increases the stopping distance from 53.0 to 70.9 m. In the [lane change check](../game/tests/bangkok.test.ts), a 0.6 second steering input at 43 m/s produces 35.6° of bank and a 4.06 m lateral shift after settling. The checks also cover steering symmetry and exercise 576,000 ticks with varied starting speeds and mismatched grip.

These are game measurements. The bike uses a balance assist, low-speed steering support and reduced tyre equations. No real motorcycle was instrumented. The separation of camber, slip and steering draws on [Sharp, Evangelou and Limebeer](https://spiral.imperial.ac.uk/bitstream/10044/1/4326/1/mbs_2004.pdf) and the [low-complexity riding simulator study](https://link.springer.com/article/10.1007/s11012-022-01603-8).

## Timing and replay

The [rules 5 recording](../game/src/bangkok/night-v5.json) contains 137 command changes. An offline search selected digital inputs at 125 ms intervals. Traffic and railways restart at local tick zero, independent of the preceding jobs. Bangkok practice and speedrun rules 16 use the rules 14 bike. The [live speedrun check](../game/tests/first-speedrun.ts) drives the [new route](../game/tests/fixtures/bangkok-v14.json) through the keyboard adapter. Speedrun rules 7–13 keep the rules 7 bike. Personal bests from [rules 4](../game/src/bangkok/night-v4.json), 5 and 6 still play with their original controls, traffic and recovery positions in both practice and the full speedrun.

The [current keyboard check](../game/tests/bangkok-browser.ts) crosses the median and returns through the next opening. The earlier rules 7 reverse check started from rest on the speedrun seed. Hold W and E at tick 0, release E at 120 and hold D from 575 to 743. At 1,180 the rider is pinned against the median at 179.238 m. Switch to S and A for 600 ticks and then W for 500. The rider passes 220 m without a recovery. With rules 5, S only applied the brakes. A [second trace](../game/tests/bangkok.test.ts) backs up in Talat Noi and finishes in 23,179 ticks under three render schedules.

The [rules 6 recovery recording](../game/tests/fixtures/bangkok-recovery-v6.json) reproduces a collision on revision `182f0b0`. From rest on the speedrun seed, hold W from tick 0, switch to Space at 13,230 and switch back to W at 17,000. At tick 16,134 the train put the bike inside a queued car, causing a second impact one tick later. The recording still finishes in 70,357 ticks. Rules 7 check the landing and place the bike in a clear lane 6 m farther back. The clock keeps running.

| End of district | Distance | Local tick | Elapsed |
| --- | ---: | ---: | ---: |
| Nana | 1.2 km | 3,569 | 0:29.742 |
| Asok | 2.4 km | 7,771 | 1:04.758 |
| Makkasan | 3.6 km | 11,977 | 1:39.808 |
| Pratunam | 4.8 km | 15,020 | 2:05.167 |
| Yaowarat | 6.0 km | 18,989 | 2:38.242 |
| Talat Noi | 7.2 km | 22,019 | 3:03.492 |

The ride has 110 close passes, zero impacts and a 15.304 m wheelie. Speed peaks at 171.1 km/h and the maximum bank is 37.5°. Time alone decides a personal best. The rules 8 reference speedrun ends at **9:37.617**. The rules 7 recording finishes in **9:40.592**. A head-on collision returns the rider to a clear spot behind them on the left. Other contact costs speed. There is no separate damage score or time limit.

![Stalls under the finish gate at Talat Noi.](art-direction/bangkok-market.webp)

## Building the street

Use the [main game commands](../game/README.md#verification) for tests and fixed camera captures. Reproduce the gallery from `game/` after building.

```sh
CAPTURES=/tmp/bangkok DIRECTED=1 WIDTH=1600 HEIGHT=960 \
  SHOTS=0:0,1.35:0,10.3:3,17.92:3,21.5:1,36:2,69.3:0,90:1,111.1:0,124.5:0,165:0,181:0 \
  bun tests/night-look.ts
```

The shot pairs are elapsed seconds and camera index. **0** is chase, **1** helmet, **2** high and **3** tracking. `DIRECTED=1` keeps the opening three-quarter shot until the first manual camera change. [Performance results](PERFORMANCE.md#main-game-bangkok) cover both the mixed-camera and helmet runs. To record the production replay with game audio, run `MOVIE=/tmp/bangkok.webm bun tests/line-film.ts bangkok` from `game/` after building. Choose an unused path.

### Checking signs in motion

The [Chrome visibility check](../game/tests/visibility.ts) uses the [rules 5 input trace](../game/src/bangkok/night-v5.json) from rest, with the chase camera locked at 1280 × 768. On the build based on `b3e726a` with renderer `bangkok-Bss1KiU1.js`, Chrome 159 on Apple M5 showed pieces of the sign cases through the print. Look at the hanging signs at tick 2, the missing Nana arrow at tick 1,432 and the dark triangle across the registration plate at tick 21,614. Run `bun run build && bun tests/bangkok-browser.ts` from `game/` to replay the checks.

The [vertex shaders](../game/src/world/projection.ts) subtract the camera position before adding local detail and projecting it. This keeps millimetre gaps distinct even in the last kilometre. The [sign cases](../game/src/world/signs.ts) have an open rim around the print, and adjacent awning strips share an edge. At each checkpoint the test holds the scene still and changes the near clipping distance from 9 to 55 cm. Both settings leave the subjects entirely in view, so changing depth precision should leave the same surfaces visible. The test samples the game canvas before the HUD and restores the camera afterwards.

## At street level

| Palms above the shops | Flowers under the railway |
| --- | --- |
| ![Palm leaflets against a lit balcony, behind the roadside cables.](art-direction/bangkok-palm.webp) | ![Low orange flowers and broad leaves along the wet median.](art-direction/bangkok-median.webp) |

Look left just after leaving Nana. The palms have three layers of fronds. Younger leaves reach up, mature ones arch over the street and older ones curl down with ochre tips. The [planting](../game/src/bangkok/planting.ts) uses separate shapes for the midribs and individual leaflets. A gust moves the tips more than the stems. The viaduct median mixes small flowering shrubs with groups of folded leaves and shorter growth at the edge of the soil.

The [surface shader](../game/src/bangkok/materials.ts) lets light through leaves when a lamp is behind them. Facing the light, each leaf picks up its own highlights. Most of the small leaves in the median share a texture. Its red and green channels store the slope across each blade. Blue controls leaf colour and distinguishes the flowers. Only the planted divider needs a cutout shader.

Look for chipped paint at the upper corners of the red and ivory kerbs and dark tyre scuffs near the road. The drains use the same positions as the grates in the asphalt. Above the pavement, the thin leads part from heavier cables and loop around the poles. At each railway crossing the [utility lines](../game/assets/scripts/street/utility.ts) span 60 m between supports. The lamp hangs from stays over the train.

## Water, metal and light

![Soi riders wear individually numbered vests, and the taxi beside them carries a second paint colour.](art-direction/bangkok-traffic.webp)

The [five nearby traffic models](../game/assets/scripts/bangkok/README.md) include a motorbike taxi, hatchback, pickup, van and metered taxi. They use the bus’s panel-building tools. The [combine’s cavity bake](../game/assets/scripts/geometry.py) inspired a separate [contact visibility pass](../game/assets/scripts/occlusion.py) on the Ducatij. Its materials have different responses to streetlight, from polished titanium and clearcoat to wet rubber, carbon weave and leather grain. The lighting model draws on [Filament’s treatment of roughness, Fresnel and visibility](https://google.github.io/filament/main/filament.html).

The [road shader](../game/src/bangkok/asphalt.ts) starts with [scanned asphalt](../game/assets/textures/README.md), patch repairs, chipped thermoplastic lines, utility covers and drains. High points in the aggregate break the surface of the water. A camera below the road renders a live reflection. Its filtered mip levels let rougher patches scatter the light over a wider area. The water film uses a normal-incidence reflectance of 0.0204. The distinction between dark damp substrate and standing water follows [Sébastien Lagarde’s wet-surface study](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/).

[Two more cameras](../game/src/bangkok/reflections.ts) track the shopfronts. The bike and car materials intersect their reflection rays with those façades. The headlight projects from the sprung frame and checks a depth map of traffic and barriers. Streetlight, station strips and the coloured archways affect the road and vehicles together. [PlayCanvas volumetric fog](https://developer.playcanvas.com/user-manual/graphics/posteffects/cameraframe/volumetric-fog/) picks up light from the nearest street lamps and moving headlights on HDR High and Medium. High also adds contact occlusion. The practical lighting references included [Bringing Light to Night City](https://gdcvault.com/play/1027959/Advanced-Graphics-Summit-Cyberpunk-2077).

[Spray](../game/src/bangkok/spray.ts) separates the low side jet, droplets thrown off the tread and fine mist carried by the air. Birth positions come from a [128-tick history](../game/src/bangkok/wake.ts) of the bike and up to 24 nearby vehicles. Droplets leave along the tyre tangent, follow drag and gravity, and stay in the street when the rider turns. A lifted front stops emitting. The disturbed film refills behind traffic in about 1.4 seconds. The spray and refill are visual. The grip calculation always uses the same underlying road for a replay. The visual model draws on the tyre spray mechanisms in the [SEVVOS final report, section 2.2](https://www.vinnova.se/globalassets/mikrosajter/ffi/dokument/slutrapporter-ffi/slutrapporter-2025/2021-02580eng.pdf).

### Rain in the streetlights

![Amber and blue glints in the rain between a pickup and a taxi as a commuter train passes.](art-direction/bangkok-monsoon.webp)

Watch the amber and blue lamps in Nana, then stop beside the taxi at the first railway gate. Drops catch the light in brief, uneven glints. Close to the lens the highlights spread into soft streaks. Farther away, the drops give way to illuminated mist. The road markings and the gap beside the taxi should stay clear. On the bridge, the warm cables give way to cyan.

At 0:10 in chase view, look behind the rear tyre and down the avenue. The brightest [spray droplets](../game/src/bangkok/spray.ts) within 4.4 m of the camera open into round glints as they approach. A compact band of [synthetic lights](../game/src/bangkok/lamps.ts) flickers over the two carriageways. The colours come from the shopfronts with reduced saturation. The lights use the spray’s round aperture and the existing halo draw call. Testing their depth at the far plane lets traffic, pillars, buildings and passing trains hide them.

On the dev server, press **B** in Bangkok to open **Distant highlights**. Press **V** to compare settings on a frozen frame. Set brightness to 0% to hide the band or flicker to 0 Hz to hold each light’s colour. The panel opens automatically on desktop with `?timings=1`. The current tab remembers adjustments across reloads. The panel stays out of saved photos and production builds.

**Reset** restores 30% size, 70% brightness, 1 m elevation, 0.65 m vertical spread, 7× density, 35% saturation and 1 Hz flicker. Elevation uses the rider’s 1.5 m eye level as the horizon in every camera. Spread extends either side of the selected elevation. At the default settings, only lights centred between 1.5 and 1.65 m remain. The lower edges of discs are clipped at the horizon, including when leaning. Density controls the number of candidate lights before clipping. Individual lights vary around the selected flicker rate and change colour during short dips in brightness.

The [rain shader](../game/src/bangkok/rain.ts) places drops in overlapping volumes anchored to the street. Drops share a wind direction. Their fall speed follows a [measured size–speed relation](https://amt.copernicus.org/articles/15/503/2022/) using an artist-selected distribution of diameters. The [camera motion](../game/src/bangkok/rain-motion.ts) sets the streak direction as you lean, accelerate or turn your head. A cut, seek or recovery resets the motion estimate.

The streaks use a soft core and two offset highlights inspired by [Garg and Nayar’s rain photography research](https://cave.cs.columbia.edu/old/publications/pdfs/Garg_TOG06.pdf). The shader evaluates the profiles directly. Warm light, cool edges and a rose tint in the shadows are deliberately stronger than a neutral exposure. The moving windows, lamps and signs share their light with the rain. A layer of nearby drops uses the same landing points and phases as the expanding rings in the [road shader](../game/src/bangkok/asphalt.ts). Rain and tyre spray remain separate, and neither changes grip.

The dipped headlight uses the same shadow map for rain and the road. The elevated railway, station platforms and expressway shelter the drops and the road beneath them. The masks approximate the structure footprints. Individual awnings, people and vehicle roofs do not have their own rainfall simulations.

### Shopfronts and lanterns

Watch Nana from the chase camera at 4 seconds. Follow the edge of a canvas awning down to its shadow on the pavement. Passing traffic shades the light outside the awning. Each district filters the spill by a different colour, from rose in Nana to cyan in Asok and warm red in Yaowarat. A road tile can catch a narrow wet highlight beside a pale mineral deposit.

Look under the red lanterns near the end of the ride. Each sagging row uses the nearest globe to light the road and traffic. In Talat Noi, steam rises from alternating counters and curls past the awnings. Low uses fainter plumes. The [vapour batch](../game/src/world/vapour.ts) also draws the bus’s faint condensation at the first stop. Neither effect casts a shadow.

The [browser check](../game/tests/lighting-browser.ts) isolates a sign in the actual light volume. It checks the rain and pavement under the fabric, the same lane beyond the shadow, and the light that reaches the road behind a van. Restore the original upload and the frame must match again.

### Light through the railway gate

![A weathered Thai crossbuck and a pair of hooded red signals above the barrier at the second crossing.](art-direction/bangkok-crossing.webp)

Look for ระวัง รถไฟ on the enamel blades above each pair of signal heads. One [warning phase](../game/src/bangkok/crossing.ts) drives the LED lenses, halo, light in the rain and spill on nearby surfaces. The outer two arm lamps alternate with the middle lamp. The crossing schedule, bell and collisions still belong to the simulation. The [model guide](../game/assets/README.md#bangkok-crossing-hardware) covers the pivot, counterweight and painted surfaces.

Watch the helmet view at 0:34–0:38. Warm and cool window reflections should travel across the pickup on the left, the taxi on the right and the wet gap between them. The second train travels the other way at 1:29. Each of the 52 facing windows uses the opening width and spacing of the carriage mesh. Each pair of red lights alternates every 0.55 seconds while the crossing warning is active.

Watch the tip as the motor engages. The hub gives a short kick. On the way down, the tip lags briefly and then follows the drive in one continuous swing. At each stop the hub recoils slightly. The striped span flexes past it and settles in a few diminishing swings. The lamps and cable move with the span. The [crossing sequence](https://railroads.dot.gov/sites/fra.dot.gov/files/fra_net/14696/096_DOT-TSC-FRA-76-14.II_ntl.bts.gov-lib-47000-47300-47321.pdf#page=19) informed the timing. The kick and visible bounce are artistic choices for this crossing.

The [animation](../game/src/bangkok/crossing.ts) takes 3.8 seconds down and 2.45 seconds up. At the first crossing the arms start down at 0:28.2, reach horizontal at 0:32, lift at 0:38 and reach the 82° stop at 0:40.45. The warning lights go dark at 0:39 on the existing timetable. The renderer samples the shaft angle and flex from the same 120 Hz tick for the mesh and the train-window shadows. Collision and traffic timing are unchanged.

The [source records](../game/src/bangkok/emitters.ts) follow up to 64 nearby vehicles and 64 shop signs. [WebGPU compute](../game/src/bangkok/clusters.ts) groups those lights into four-metre cells in world space. A rear view, the reflection camera and the main camera can use the same cells. A light leaving the screen can still reach a surface in view.

The next pass samples the light at four heights above a 40 × 80 m patch of street. The samples supply diffuse light, fog, rain and spray. Visibility comes from the positions of the signal posts, articulated barriers and simplified vehicle bodies. Glossy surfaces integrate the projected window area with a footprint that grows with roughness. High and Medium also intersect reflected rays with a live side view of the train. A nearby vehicle’s flank acts as a small diffuse reflector in its paint colour. This local approximation covers a single bounce.

High and Medium use two more [compute passes](../game/src/bangkok/ripples.ts) to rebuild overlapping tyre waves on a 32 × 48 m patch. The first adds crests and troughs from swept wheel paths, the second recovers the surface slope. Each rendered frame starts from the contact history so a dropped frame cannot erase the previous car’s wake. Low retains the clustered lights, window highlights, spray and existing displaced water map.

When Chrome repeatedly misses its frame budget on a busy road, the [camera](../game/src/world/exposure.ts) can lower its internal resolution and the size of the road reflection together. The same light sources and wheel contacts still contribute. The helmet gauges remain part of the 3D scene, while the race clock and other HUD elements keep their original resolution. Photo mode restores the full picture.

![Commuters seen through rain-streaked carriage windows from the Ducatij.](art-direction/bangkok-commuters.webp)

The three street crossings use glazed [commuter coaches](../game/src/bangkok/commuter.ts) with seats, overhead straps, passengers and bogies. The passengers share [Line 10’s head geometry](../game/assets/sources/README.md). Above the road, the skytrain runs on a separate route. The [texture notes](../game/assets/textures/bangkok.md) include the four original illustration prompts.

Visual studies included [Joshua Rawson-Harris’s Bangkok street photography](https://www.aperturetours.com/joshua-rawson-harris), [Chinatown at night](https://unsplash.com/photos/a-city-street-filled-with-lots-of-traffic-at-night-w9raQJ9quEo), [a Sukhumvit tuk-tuk](https://commons.wikimedia.org/wiki/File:Tuk-tuk_en_Sukhumvit_Road.jpg), [utility wire bundles](https://www.gavroche-thailande.com/bangkok-chronique-adieu-la-foret-tropicale-de-fils-electriques/), [a Mahachai line crossing](https://www.bahnbilder.de/bild/Thailand~Strecken~Mahachai-Linie/1062356/nkf-1215-1a-2-dh-hitachi.html), [Odeon Gate](https://travel.trueid.net/detail/x27Aq95WK7ne) and [Rama VIII Bridge](https://commons.wikimedia.org/wiki/File%3ARama_VIII_Bridge_at_night.jpg). The reference photographs stay outside the repository. All the street pictures above are from the game.
