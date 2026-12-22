# woot's game

*Harvest a field. Get the night shift home. Beat the train to Talat Noi.*

A 3D driving game in the browser. How fast can you get from a wheat field in Luxembourg to a night market in Bangkok? The combine, articulated bus and Ducatij share a single stopwatch.

The first people we want to play it are our friends, especially woot himself.

**Project status** — [Speedrun](game/README.md) runs from Level 1 through [Line 10](docs/LEVEL-3.md) to [Level 4 · Bangkok](docs/LEVEL-4.md). Levels 2 and 5 are deferred. Choose **Practice** for an individual job. Select **Watch** on Line 10 or Bangkok for a recorded trip. The prototypes remain independent.

![Riding the Ducatij through the rain in Nana, captured in the main game.](docs/art-direction/bangkok-nana.webp)

![Fleet 317 at the Corniche, with the bridge across the valley in the distance. Captured in the main game.](docs/art-direction/line10-corniche.webp)

- [Gutland countryside](prototypes/countryside/) — Fly over the wheat field and village, change graphics settings and measure frame times.
- [Line 10 bendy bus](prototypes/bendy-bus/) — Test articulated steering, braking and parking on a timed route.

**Dreamlike realism** is the game's [art direction](ART-DIRECTION.md). Both prototypes open in this style. In either prototype, press **V** to compare the original lighting and scenery from the same viewpoint.

Read the [development conventions](docs/CONVENTIONS.md), [project decisions](docs/DECISIONS.md) and [performance targets](docs/PERFORMANCE.md).

The [WebGPU roadmap](docs/WEBGPU.md) covers the migration, the next shots to build and the experiments behind them.

## Play the game

The main game prefers **WebGPU** on localhost or HTTPS and draws the same scenes with [**WebGL2**](docs/WEBGL2.md) elsewhere. iPhones and iPads use WebGL2 by default. Add `?renderer=webgl2` to try it directly. Use Bun 1.4.5 from the repository root.

```sh
cd game
bun install --frozen-lockfile
bun run dev
```

Open [localhost:5174](http://localhost:5174). Press **E** to lower the header and **W** to drive. Harvest 95%, then pull up with the red trailer on your left at the gate. Extend the pipe with **Q** and brake with **Space** when the ring turns green. At the bakery, press **E** to kneel and open the doors. Press **E** again to close when clear. In Bangkok, hold **W** to accelerate and tap **A** or **D** to pick a gap. Hold **E** under power for a wheelie. See [controls, records and replay](game/README.md).

## Run a prototype

Each prototype has its own dependencies, server and checks. Follow the [Line 10 instructions](prototypes/bendy-bus/README.md#run-locally) for Node.js and pnpm on port 5173 or the [Gutland instructions](prototypes/countryside/README.md#run-locally) for Bun on port 5175. Both use Chrome for their browser tests.

## Repository checks

Run the shared checks from the repository root with Bun 1.4.5.

```sh
bun install --frozen-lockfile
bun run verify
```

| Command | Purpose |
| --- | --- |
| `bun run verify` | Run root lint, type checks and tests |
| `bun run lint` | Run shared conventions and Biome on the tooling |
| `bun run lint:conventions` | Check project boundaries, source and package rules |
| `bun run format` | Apply Biome formatting and safe fixes to the tooling |
| `bun run typecheck` | Check the tooling and compile simulation code without browser or runtime globals |
| `bun test` | Exercise the convention checks |

Run the [project checks](docs/DECISIONS.md#project-structure-and-tooling) separately for the game and each affected prototype.

## Why a farmer?

Manuel, better known to us as **woot**, is a Luxembourger who lives in Thailand. We've known each other for over ten years. He spent a little time driving trucks and also worked as a bus driver. He loves *Farming Simulator* and *Euro Truck Simulator 2*.

He's never been a farmer. Naturally, that's what we call him. That's why he starts in a combine.

The local, untracked woot reference book (`docs/WOOT.md`) collects stories and running jokes from the group, including why the bus should leave at five on a Saturday and what to do with all that flour.

## The first run through Luxembourg

It's early morning. A truck waits at the field gate, a big bakery in Luxembourg City is expecting a delivery, and the bakers on the night shift are nearly ready to clock out.

### 1. The field

You start behind the combine. Switch to the cab or the high view. From here you can see the full width of the cutter, the standing wheat and the truck waiting on the left.

Lower the header and cut a path through the wheat. Cut stalks stay cut, so every missed strip and every bit of overlap is visible in the stubble. Take the rows lengthways for fewer turns, or follow the curves along the fence. Turn on the grass at either end.

The long rows cross a low ridge. The fence follows the wheat around the hill. A full cutter in tall wheat pulls the engine speed down. Skim the inside edge and the combine picks up speed, but you may need another pass to clear what you left behind.

Finish towards the gate, with the truck on your left. Line up the pipe over the red trailer and stop. Grain pours into the trailer automatically. The last grain takes you straight to the bus.

**Where you save time** — Plan the last pass as carefully as the first. Finish at the wrong end of the field and you'll spend precious seconds driving back over stubble.

### 2. The delivery · planned

Pull out through that same gate with a trailer full of grain. The farm road leads through a village, then the lanes widen and the skyline of Luxembourg City comes into view.

The bakery has two good approaches. The shorter one winds through the old streets and leaves you with a tight turn into the yard. The longer one brings you around past the loading bays, lined up for a straight run at the grain hopper.

Stop the trailer over the hopper and tip the load. Across the yard, the night shift is filing out through the staff entrance. Their bus is at the kerb. As the trailer comes down, the camera moves across to the driver's seat of an articulated bus.

**Where you save time** — A clean approach can beat a shortcut that leaves you reversing a loaded trailer across the yard.

### 3. The bus route

Kneel at the bakery and let the night shift on. Follow the valley wall to Ville Haute, choose Centre or Boulevard and cross Pont Adolphe. Pull into the inset bay at Avenue de la Liberté, then pass the parked bus and stop outside Gare Centrale. The station has a high platform. Keep 317 upright here.

The front half of the bus is easy to place. Watch the mirror on the first tight corner and you'll see what the back half is doing. Give it room on the way in, then straighten out alongside the kerb so passengers can use both sets of doors.

The Luxembourg run ends when the last passenger steps off at the station.

**Where you save time** — A straight stop lets people cross two thresholds in parallel. Catch only one door and some riders have to walk the length of the aisle.

## Timing the speedrun

**Start speedrun** prepares all three jobs and takes you straight to the field. The clock starts on your first driving or harvesting input and keeps running through both vehicle changes. Retries reuse the prepared scenes.

| Split | Recorded when |
| --- | --- |
| Field | The last grain lands in the trailer |
| Bus | The last passenger steps off at the station |
| Bangkok | The rear wheel crosses the line at Talat Noi |

Compare each stop with your best run on the results screen, restart immediately or copy your result into the group chat. Choose **Share replay or post time** for an unlisted link or a public leaderboard entry. See the [replay service](game/server/README.md) for hosting.

> **Speedrun · 09:37.617**
>
> Wheat harvest 02:45.483 · Line 10 03:48.642 · Bangkok 03:03.492 · Close passes 110

Keep the field, traffic and passenger counts consistent between attempts. The first field uses a **95% harvest target** so nobody has to hunt for a stray patch of wheat. Show the remaining amount from the cab. If you get stuck, you can return to your last checkpoint with the clock still running.

## Thailand

### 4. Bangkok in the rain

The last passenger steps off at Gare Centrale. The next sound is rain on a helmet. Ride the [Ducatij 404 R](game/assets/scripts/ducatij/) down a single 7.2 km avenue. Keep left, read the brake lights and watch for scooters filtering through the queues. The gaps in the median lead into oncoming traffic. Three commuter trains cross the road at street level.

**Where you save time** — Look two gaps ahead. A short countersteer starts a bank. Leave enough distance to stand the bike up again. At the flashing crossbucks, decide early whether you have room to clear the tracks. The finish is under the lanterns beside the fried chicken stall.

[See the route and model](docs/LEVEL-4.md). The ride and destination are fictional. The bike name and food tour come from two separate stories.

### 5. The flooded condo · planned

Water is dripping from the ceiling and spreading across the floor. There's a squeegee by the door and a drain in the bathroom. How quickly can you get the floor dry?

Try two approaches on the same clock. Start sweeping immediately and race the incoming water, or follow the sound of the drip, find a bucket and catch the leak before you start clearing the floor. Start with the same amount of water every run and stop the clock when the last sizeable puddle is gone.

**Where you save time** — Line up a long sweep through the bathroom doorway. It's the same trick you learnt in the wheat field, only now you're doing it in slippers.

An alternative version could make finding and fixing the leak itself the whole puzzle. The first thing to test is whether pushing water around the furniture is fun enough to carry the level.

## What should it feel like?

Borrow the pleasure of operating big machines from woot's favourite simulators. Give the combine a cutter you can see working, the truck a load you can feel under braking, and the bus a rear section you have to keep an eye on. Make the basic controls familiar across all three so a friend can open a link and get moving.

Compress the drive into a few memorable stretches of Luxembourg. From the field, you can pick out the road you'll take into town. From the truck, you can see the bus waiting outside the bakery. On the way to the station, you pass over the road you drove in on.

Let the jokes live in the world. One idea for the finish is a regular passenger who turns back on the way out and says, *“Cheers, farmer.”* Leave room for real stories, places and phrases from the group as we collect them.

## Still on the drawing board

The harvest, Saturday shift and Bangkok ride are playable. The delivery and flooded condo remain proposals.

- Which bakery and bus stops would woot recognise? Is there a route he actually drove that we could work in?
- What's the first thing one of us would say if we saw him pull up in that combine?
- What motorcycle did woot ride, and what did he actually do when the condo flooded?
