# Level 3 · Saturday, 05:00

The bus leg is playable in the [main game](../game/README.md#line-10). **Start speedrun** hands over from the wheat field to fleet 317 on one clock. Choose **Practice**, then **Line 10** to start 34 m before the bakery. Both modes use the four [revised stop approaches](../game/README.md#line-10). **Watch** plays the original route starting at the kerb. The delivery slot stays open for later.

![The lower Dreamlike composition in the production renderer, at 20 seconds.](art-direction/line10-corniche.webp)

## See the route

These are frames from the production game. Use **C** to choose chase, cab, high, scenic or saloon. Hold **Shift** to inspect the right mirror. Click the scene to look around. Click again to hold the view, or press **X** to centre it. Press **V** to freeze a moment, compose and save a PNG. A camera change during a replay takes over from the automatic shots.

| The first service | The drive |
| --- | --- |
| ![Boarding at the bakery](art-direction/line10-boarding.webp) | ![The view across the Pétrusse from the cab](art-direction/line10-cab.webp) |
| The morning crew boards through two real openings. Press **E** to kneel and open, then **E** again to close when clear. | A driver can hold the wheel through the reveal. The player’s choice of driving view stays in control. |
| ![Two buses meet on the stone arches of Pont Adolphe](art-direction/line10-bridge.webp) | ![Inside fleet 317 on the bridge](art-direction/line10-saloon.webp) |
| The other driver sounds the horn. Press **F** to answer. | The joint, rails and seats move with the rear carriage. Watch for passengers turning to look. |
| ![A morning train passing above the road](art-direction/line10-train.webp) | ![Alighting at the railway station](art-direction/line10-gare.webp) |
| After the park and the signal, head under the railway. | Stay upright on the high kerb. The last person to step off ends bus practice. The current speedrun continues to [Bangkok](LEVEL-4.md). |

## From sketch to playable route

The [level guide](../game/README.md#line-10) gives the implemented rules. Press **E** at walking pace in the marked bay to finish braking, kneel where needed and open the available doors. **Q** is an optional manual control. Each platform has a fixed height. The geometry is fictional. It combines streets, architecture and sightlines from several parts of Luxembourg.

The [reference service](../game/src/city/line-10-v2.json) serves both doors at the first three stops, then only the front at the station. With that line it takes 27,437 simulation ticks, or **03:48.642**. The [rules 8 harvest](../game/tests/route.ts) takes 19,858 ticks and brings the combined time to **06:34.125**. The [original harvest](../game/tests/fixtures/harvest-v1.json) takes 20,215 ticks for a combined **06:37.100**. A separate [drive test](../game/tests/bus.test.ts) checks both routes with 150 ms between steering corrections.

### Checking signs in motion

On `c2a422e`, ride the [rules 3 route](../game/tests/bus-route.ts) from rest with the manual chase camera at 1280 × 768 on High. The [shared visibility check](../game/tests/visibility.ts) repeats Bangkok’s depth test. The train stripe at tick 19,440, engine cover and plate at 21,600 and Gare Centrale timetable at 25,800 used to disappear in pieces as the viewpoint moved. In Chrome on the M5, changing only the near plane from 9 to 55 cm changed the timetable by 86.69 levels on average, taking the largest channel change per pixel.

The [camera-relative projection](../game/src/world/projection.ts) keeps small details distinct. The [sign rims](../game/src/world/signs.ts) leave the print exposed. The carriage stripe and the two sections of the cathedral wall meet edge to edge. Run `bun run build && bun tests/line-browser.ts` from `game/` to check the same poses. The timetable now differs by 0.03 levels in that comparison.

### Reproduce the gallery

After a production build, use this command in `game/`. It samples the real simulation in order. Camera index 0 keeps the automatic cuts, including the cab, bridge and aisle. The published frames are encoded from the 1920 × 960 PNGs with `cwebp -m 6 -q 92`. Add `HUD=1` for a second set with the controls, or `LONG=1` to take the boulevard.

```sh
CAPTURES=/tmp/line10 WIDE=1 PNG=1 SHOTS=2.1:0,20:0,23:0,83.37:0,89:0,164.55:0,228.642:0 bun tests/line-look.ts
```

## Original treatment

The [fleet 317 design](BUS-DESIGN.md) shows the bus from the bend, the kerb and the driver's seat. It sets out the controls, two-door layout, passenger flow and kneeling trials.

## The first minute

The last grain hits the trailer. Cut from the red trailer to a coral flank beside a kerb. The duty card reads **Saturday · 05:00**. On the first kneel command, the hiss of falling grain gives way to air escaping from the bus. Open the doors and a bakery worker folds a white apron over one arm and boards.

Start at the bakery with an easy departure. The first stretch is enclosed, with shop windows on the left and a high stone wall on the right. A gap in the wall gives a glimpse of the valley. Then the road curves, the wall drops to parapet height and the whole view opens up. This is the lower frame of the [Dreamlike concept](art-direction/dreamlike.webp).

Let the driver hold the curve for several seconds before asking for another decision. No junction, signal or stop marker over the view. A second bus glints on the distant bridge. In a minute we'll cross it ourselves.

## Make that picture a place

Combine the layered houses of the Corniche, the street frontage of boulevard Roosevelt and Pont Adolphe above the Pétrusse. Move the cathedral onto the sightline. This is a fictional street. The driver should recognise the city even with the destination display switched off.

Use the lower 1254 × 627 pixels of the concept as a 2:1 frame. These approximate screen positions give us a first camera test. Coordinates start at the upper left of that frame.

| Landmark | Where to look |
| --- | --- |
| Houses, pavement and tree canopy | Enclose the left quarter. A lit strip of pavement leads into the bend. |
| Bus | Roughly 27–72% across, 43–97% down. See the side and the nearest end. Break the cream stripe at the dark bellows near 41% across. |
| Cathedral | Spires around 60–68% across with sky between them and the clouds. |
| Bridge | Deck near 43% down on the right. Keep the opening under the arch visible above the parapet. |
| Sun | Upper right, around 81% across and 15% down. Pick up the same light in the asphalt and roof trim. |

Place a trackside camera for a saved replay of the actual drive. Match the picture on a reference line, allowing the bus to move through the frame differently on every run. Keep the player's chosen view throughout live driving. From the cab, reveal the arch through the windscreen and let the rear section curl past the stonework in the mirror. The bridge, bend and parapet must work from both viewpoints. On a 16:9 screen give the scene more vertical room.

## A route worth learning

Aim for three to five minutes. Four passenger stops including departure and arrival. Keep the road network small enough to learn and give each stop a distinct approach.

| Stop or stretch | What the driver does |
| --- | --- |
| 1 · Bakery | Begin already alongside the kerb. Let the player hear the suspension and see the doors cycle before steering. |
| Valley bend | Carry speed on a broad arc. The visible bridge tells the driver where the journey is going. |
| 2 · Upper town | Brake on a gentle descent. Finish straightening the rear before the shelter. Friday night's last customers join the bakers. |
| Choice of streets | Take a short dogleg between buildings or a longer, flowing boulevard. Both feed the same bridge approach. A wide entry to the dogleg costs distance but protects the rear wheels. |
| Pont Adolphe | Cross the valley. Spot the bend just driven and the bakery sign above it. A familiar driver coming the other way sounds the horn. |
| 3 · Avenue | Leave the fast stretch for a shallow inset bay. Use a repair seam and the shelter roof to judge braking. A poor exit spoils the next turn. |
| 4 · Gare Centrale | Swing past a parked bus, straighten and serve the full queue of people getting off. Time ends when the last person steps onto the platform. |

Run one clock through the handover and offer bus practice at the bakery. Keep passenger counts and traffic repeatable from the start of the bus leg so a better harvest never costs a traffic light. Preserve the old harvest records separately. Let a curious driver explore a side street and rejoin without skipping a stop.

## Working the stop

Try **E** to serve the stop and **Q** to kneel manually. Compare this with automatic kneeling on E during playtesting. Keep it possible to play the whole route with a keyboard and see what the suspension is doing from the cab.

1. Brake to rest. Check each door against the usable platform. A mirror view of the kerb and two small door lights tell the driver whether to pull forward.
2. Lower the kerb side of both sections. Air vents, the step drops and the body rolls gently towards the pavement. The tyres stay planted, the wheel arches descend and the bellows follow the two bodies. The cab moves with its seat.
3. Open only doors that can serve the platform. With both available, two streams move at once. If only the front is in reach, watch the rear passengers walk up the aisle. Kneeling reduces step height. It cannot close a horizontal gap.
4. Close the doors once clear, bring the bus back to ride height and release the drive interlock. Allow departure as soon as the bus is ready. At the final stop the last passenger ends the clock before this reset.

Start with **80 mm** of kerb-side travel as a visual experiment. [MAN's Lion's City LE brochure, page 3](https://www.man.eu/content/dam/man/countries/doc/south-africa/bus-6/MAN-Lions-City-South-Africa.pdf#page=3) gives this figure for that model. Tune our fictional articulated bus against its own floor, kerb, door and wheel clearances. Test on a slope with the rear still angled. Watch the threshold from pavement height as well as from the cab.

The key question for manual control is whether the driver has a decision to make. Try raised platforms where the floor is already close to level and older, low kerbs where the driver can lower the bus while requesting the doors. If every stop produces the same two button presses, couple kneeling to the door request.

## Detail at driving distance

- **Asphalt.** Give the road fine aggregate, smoother wheel paths and long resurfacing patches. Let the low sun pick out a change in roughness. Follow a repaired trench around a drain. Break paint at the seam. Check the texture at speed for shimmer and obvious repetition.
- **Bus.** Shape the curved ends, window recesses, layered rubber seals, wheel wells and folded bellows in Blender. Fit real door leaves, steps, seals and a swing path before dressing the cabin. The cream stripe should line up when straight. Reflections should walk down individual panes as the two sections turn.
- **Buildings.** Start with one complete street corner. Recess the shop entrances and window glass, project the sills and cornices, add rain pipes, iron rails, shutters and slate dormers. Give the bakery a lit interior deep enough to see through the side window while stopped. Across the valley spend detail on rooflines, retaining walls and silhouettes.

## Photographic references

These are study links. Keep the photos out of the game assets.

- [Pont Adolphe](https://commons.wikimedia.org/wiki/File:Pont_Adolphe_et_vall%C3%A9e_de_la_P%C3%A9trusse_vus_depuis_le_nord%2C_Luxembourg%2C_septembre_2026.jpg) · Yuliia Koval. The small arches on either side give the bridge its profile. Leave a gap in the crowns so we see the main arch all the way down into the mist.
- [Notre-Dame](https://commons.wikimedia.org/wiki/File:Luxembourg_City_from_Adolphe_Bridge_01.jpg) · Cayambe. Two dark needles beside a green spire. Give them a clean strip of sky above the bus and use them to guide the approach.
- [The Corniche](https://commons.wikimedia.org/wiki/File:Luxembourg-ville_%E2%80%93Corniche.jpg) · Cayambe. Stack the roofs up the hillside. Carry the rough masonry of the retaining walls right up to the driver’s window.
- [17, boulevard Roosevelt](https://commons.wikimedia.org/wiki/File:17_Boulevard_Franklin-D.-Roosevelt_in_Luxembourg_City.jpg) · Krzysztof Golik. Recessed blinds sit at different heights. The iron balconies, flower boxes and dormer shadows will move across the bus windows as it passes.
- [Boulevard Roosevelt](https://commons.wikimedia.org/wiki/File:Luxroosevelt.JPG) · Bubudu57. A convincing mix of old and new. The arc of the lamp posts and stacked direction signs can signal the turn onto the bridge.
- [Gare Centrale](https://commons.wikimedia.org/wiki/File:Luxembourg_AVL_Mercedes-Benz_Citaro_G_n%C2%B061_L22_Gare_Centrale.JPG) · Occitandu34. Look at the black door seals, exposed wheel hubs and massive mirrors. Down at road level, utility covers interrupt the worn white paint.

Judge one continuous drive from the bakery through the bend into the first difficult stop. Can a player recognise the illustration, read the road, place both doors and feel the suspension settle without losing control of the camera?
