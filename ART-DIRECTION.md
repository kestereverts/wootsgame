# Art direction · Dreamlike realism

Give each job its own light. By the time the player reaches the flooded condo, the warm sunrise over the wheat should feel a long way away.

**Dreamlike realism is the definitive direction for the whole game.** Keep the machines, roads and everyday tasks believable. Give the landscape an extraordinary sense of scale through light, weather and depth. Treat woot's jobs with cinematic seriousness, even when he's pushing water across the floor in slippers.

![Dreamlike realism concept art. A combine cuts through golden wheat in Gutland. Below, a coral and cream articulated bus turns beside the valley in Luxembourg City.](docs/art-direction/dreamlike.webp)

The [chosen concept](docs/art-direction/dreamlike.webp) sets the visual ambition. The [prototype captures](#in-engine-reference) show what we have achieved in the browser so far. The exact colour values, final vehicle models, HUD and handover shots remain open.

The [playable Line 10 gallery](docs/LEVEL-3.md#see-the-route) shows the lower frame interpreted in the main game. Open **Practice** and select **Watch** on Line 10 to reach the Corniche at about 20 seconds. Later, the same bus crosses the bridge you saw beyond the parapet.

The [Bangkok gallery](docs/LEVEL-4.md) shows the change from warm daylight to monsoon rain. Open **Practice** and select **Watch** on Bangkok for the opening wheelie, the first commuter train at about 0:34 and the change from gold to cyan on the river bridge at 2:44.

## What carries across every level

- **Scale and composition.** Give the player a clear foreground action, a route through the middle distance and a landmark beyond it. A steeple, bridge or opening in traffic should help the player decide where to go.
- **Light and depth.** Let one dominant light source explain the highlights, shadows and shafts of light. Separate distant layers with haze. Keep the darkest and sharpest edges near the action. In Bangkok and the condo, street lights and reflections can do the work of the Luxembourg sun.
- **Materials.** Make paint, glass, rubber, grain and water react differently to light. Spend detail where the player judges clearance or movement. The combine's outer teeth and the bus's folding joint matter more than windows on a distant hillside.
- **Motion.** Let wind travel through the wheat, dust catch the light and reflections follow the viewpoint. Keep the driving camera stable enough to place a wheel next to a kerb.
- **Readability.** The player should always be able to judge speed, distance and the next input. Reduce glare, blur or particles when they obscure a field edge, a gap in traffic or a wet patch.

## Colour script

| Level | Dominant colours | Atmosphere |
| --- | --- | --- |
| Harvesting | Honey, amber, sage | Warm sunrise |
| Trucking | Burnt orange, olive, slate | Late afternoon |
| Bus | Coral, cream, petrol blue | Golden hour |
| Bangkok | Magenta, cyan, midnight blue | Rainy neon evening |
| Flooded condo | Aquamarine, pale yellow, lavender | Surreal domestic chaos |

The palette and atmosphere of each level are settled. The lighting compresses the passage of time across the run. It does not prescribe a literal timetable for the bakery shift.

### Applying the colours in play

- **Harvesting.** Let honey catch the heads of standing wheat. Leave a paler, flatter strip of stubble behind the cutter. Sage hills give the player somewhere quiet to look when planning the next pass.
- **Trucking.** Carry the amber of the grain into burnt-orange roofs and low sunlight. Frame the slate road with olive hedges. Keep the trailer's rear corners distinct in the mirrors as it swings into the yard.
- **Bus.** Use a coral body with a cream stripe. Interrupt the stripe at the dark accordion joint. Use petrol blue in windows and shadows, with a bright edge on the kerb where the doors need to line up.
- **Bangkok.** Let midnight blue occupy most of the street. Break the wet surface with short pools of magenta and cyan. Leave the gaps between moving vehicles readable even when reflections stretch across lanes. Check the [low tracking view](docs/art-direction/bangkok-pass.webp) for the break between sharp grit, wet reflections and airborne spray. In the [helmet view](docs/art-direction/bangkok-commuters.webp), keep the signal, the barrier and the train readable through the rain.
- **Flooded condo.** Carry the cool street light indoors as aquamarine water. Pale yellow from a lamp picks out the moving waterline. Lavender shadows under the furniture help show which patches are still wet.

The emotional shift can happen over several minutes or in a single cut. At the bakery, the last orange light on the tipping trailer could catch the cream stripe of the waiting bus. At the condo, a neon reflection could continue under the door.

## In-engine reference

These are captures of the production builds at 1280 × 768. Both prototypes open in Dreamlike. Press **V** or use the style button to compare against Original without moving the camera or restarting. Append `?look=original` to either prototype URL to start with the earlier treatment.

### Gutland

![Gutland at sunrise, looking across the wheat toward the village with long shadows from the poplars.](docs/art-direction/countryside-render.webp)

In the [countryside tour](prototypes/countryside/), pause at 0:08 to check the backlit seed heads and at 0:32 to check the church against the sun. The tour has no combine yet. When it arrives, check the header width, the cut line and the next turn from cab height.

### Luxembourg City

![Line 10 on the opening avenue, with the articulated bus in shadow and the viaduct in golden light.](docs/art-direction/bendy-bus-render.webp)

In [Line 10](prototypes/bendy-bus/), compare the opening avenue and the first right turn. Check the stripe, hinge and stopping bay in light and shade. Use **C** to cycle through all four views. The bridge and skyline establish the place on a fictional route.

The [shared rendering code](prototypes/atmosphere/) uses a panoramic sky, directional shadows, distance and height haze, instanced foliage and drifting particles. The rays and window reflections are shader approximations. These techniques can change as the game develops.

## Reviewing visual changes

1. Compare the same camera pose, route, preset and resolution against the Dreamlike baseline. Check the vehicle silhouette and route at thumbnail size and in greyscale.
2. Drive the route. Look for flickering stalks, crawling outlines, distracting texture grain and shadows that hide the edge of the road. Repeat on a small screen.
3. Measure the same route against the [performance targets](docs/PERFORMANCE.md). Record the visual benefit and frame cost of the change.

## Seven directions

This is the exploration archive. The vintage travel poster supplied the composition for the other six illustrations. **Dreamlike realism was selected** for its sense of scale, depth and light across both scenes. The other studies remain useful for individual questions about shape, colour and readability.

Open the [comparison viewer](docs/art-direction/index.html) locally. Use the arrow keys to step through styles, or select **Compare** to drag a divider across two treatments. The [original prompts](docs/art-direction/prompts.md) document how the studies were made.

| Study | References | What to look for |
| --- | --- | --- |
| [Vintage travel poster](docs/art-direction/travel-poster.webp) | Mid-century European railway posters | Can a few broad shapes describe both the cut rows and the sweep of the bridge? |
| [Painterly countryside](docs/art-direction/painterly.webp) | Firewatch, Tiny Glade | Where can we lose edges in the mist while keeping the cutter and kerb sharp? |
| [Stylised realism](docs/art-direction/stylised-realism.webp) | Art of Rally, Lonely Mountains | How much glass, metal and tyre detail makes the machines feel convincing at driving distance? |
| [Graphic novel](docs/art-direction/graphic-novel.webp) | Sable, XIII | Do the ink lines clarify the joint, or do they compete with wheat and window frames? |
| [Handmade miniature](docs/art-direction/miniature.webp) | The Touryst, miniature photography | Does the scale make machinery feel charming while keeping the next turn in focus? |
| **[Dreamlike realism · chosen](docs/art-direction/dreamlike.webp)** | Journey, Jusant | How much sky, haze and backlight can we give the valley before the route disappears? |
| [Retro motorsport](docs/art-direction/retro-motorsport.webp) | 1990s arcade racers, Sega Rally | Does a wide perspective add speed without making the bus's turning radius hard to judge? |
