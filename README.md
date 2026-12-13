# woot's game

*Harvest a field. Get the grain to Luxembourg City. Get the night shift home.*

A 3D driving game in the browser. How fast can you get from a wheat field in the Luxembourg countryside to the railway station in Luxembourg City? The combine and the articulated bus share a single stopwatch.

The first people we want to play it are our friends, especially woot himself.

**Project status** — [Campaign](game/README.md) runs from Level 1 to [Level 3](docs/LEVEL-3.md). The last grain hits the trailer and the camera cuts to fleet 317 outside the bakery. Level 2 delivery stays on the drawing board. Practice either job separately, or choose **Ride along** to watch the Saturday morning service. The prototypes remain independent.

![Fleet 317 at the Corniche, with the bridge across the valley in the distance. Captured in the main game.](docs/art-direction/line10-corniche.webp)

- [Gutland countryside](prototypes/countryside/) — Fly over the wheat field and village, change graphics settings and measure frame times.
- [Line 10 bendy bus](prototypes/bendy-bus/) — Test articulated steering, braking and parking on a timed route.

**Dreamlike realism** is the game's [art direction](ART-DIRECTION.md). Both prototypes open in this style. In either prototype, press **V** to compare the original lighting and scenery from the same viewpoint.

Read the [development conventions](docs/CONVENTIONS.md), [project decisions](docs/DECISIONS.md) and [performance targets](docs/PERFORMANCE.md).

## Play the game

Use Bun 1.4.5 from the repository root.

```sh
cd game
bun install --frozen-lockfile
bun run dev
```

Open [localhost:5174](http://localhost:5174). Press **E** to lower the header and **W** to drive. Harvest 95%, line up with the red truck on your left, extend the pipe with **Q** and brake with **Space**. At the bakery, press **E** to kneel and open the doors. Press **E** again to close when clear. See [controls, records and replay](game/README.md).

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

It's early morning. A truck is parked by a field gate, a big bakery in Luxembourg City is expecting a delivery, and the bakers on the night shift are nearly ready to clock out.

### 1. The field

You start behind the combine. Switch to the cab or the high view. From here you can see the full width of the cutter, the standing wheat and the truck waiting at the far end of the field.

Lower the header and cut a path through the wheat. Cut stalks stay cut, so every missed strip and every bit of overlap is visible in the stubble. Take the rows lengthways for fewer turns, or cut around the edges first to give yourself room to swing the combine around.

Once you've harvested enough grain, pull alongside the truck and swing the unloading pipe over the trailer. As the grain pours in, the camera glides along the trailer to the truck cab. The campaign currently cuts straight to the bus as soon as the load is in.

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

## Timing the Luxembourg run

The clock starts on your first driving or harvesting input. It continues through the cut from the field to the bakery. The game prepares the city while you harvest.

| Split | Recorded when |
| --- | --- |
| Field | The last grain lands in the trailer |
| Bus | The last passenger steps off at the station |

Compare each stop with your best run on the results screen, restart immediately or copy your result into the group chat.

> **Campaign · 06:37.100**
>
> Wheat harvest 02:48.458 · Line 10 03:48.642

Keep the field, traffic and passenger counts consistent between attempts. The first field uses a **95% harvest target** so nobody has to hunt for a stray patch of wheat. Show the remaining amount from the cab. If you get stuck, you can return to your last checkpoint with the clock still running.

## Two more level ideas for Thailand

woot once owned a motorcycle. On another occasion, a roof leak flooded his condo in Thailand. One way to tie those stories together in the game would be to put the ride first and give him a very good reason to hurry home.

As the last passenger steps off in Luxembourg, a message lights up on your phone. *“Is that water coming out from under your door?”* You look up from the screen. It's raining in Bangkok and you're sitting on a motorcycle. In the longer run, the station becomes a split and the clock keeps ticking.

### Bangkok slalom

Get to the condo as fast as possible. Weave through queues of taxis, tuk-tuks and buses as the lights change. A gap between two cars might close just as the next lane starts moving. Give traffic the same starting positions and signal timings on every attempt so players can learn the route.

**Where you save time** — Look two gaps ahead. Squeeze past a taxi on the wrong side and you could spend the next few seconds staring at the back of a bendy bus.

Cross the entrance to the condo car park to record the motorcycle split. The lift doors slide shut behind you, then open upstairs onto a wet hallway.

### The flooded condo

Water is dripping from the ceiling and spreading across the floor. There's a squeegee by the door and a drain in the bathroom. How quickly can you get the floor dry?

Try two approaches on the same clock. Start sweeping immediately and race the incoming water, or follow the sound of the drip, find a bucket and catch the leak before you start clearing the floor. Start with the same amount of water every run and stop the clock when the last sizeable puddle is gone.

**Where you save time** — Line up a long sweep through the bathroom doorway. It's the same trick you learnt in the wheat field, only now you're doing it in slippers.

An alternative version could make finding and fixing the leak itself the whole puzzle. The first thing to test is whether pushing water around the furniture is fun enough to carry the level.

## What should it feel like?

Borrow the pleasure of operating big machines from woot's favourite simulators. Give the combine a cutter you can see working, the truck a load you can feel under braking, and the bus a rear section you have to keep an eye on. Make the basic controls familiar across all three so a friend can open a link and get moving.

Compress the drive into a few memorable stretches of Luxembourg. From the field, you can pick out the road you'll take into town. From the truck, you can see the bus waiting outside the bakery. On the way to the station, you pass over the road you drove in on.

Let the jokes live in the world. One idea for the finish is a regular passenger who turns back on the way out and says, *“Cheers, farmer.”* Leave room for real stories, places and phrases from the group as we collect them.

## Still on the drawing board

The continuous timed run and individual practice modes are settled. The bakery shift, route choices, exact split triggers, harvest threshold and order of the Thailand levels are proposals.

- Which bakery and bus stops would woot recognise? Is there a route he actually drove that we could work in?
- What's the first thing one of us would say if we saw him pull up in that combine?
- What motorcycle did woot ride, and what did he actually do when the condo flooded?
