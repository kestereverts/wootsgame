# woot's game

*Harvest a field. Get the grain to Luxembourg City. Get the night shift home.*

A 3D driving game for the browser. How fast can you get from a wheat field in the Luxembourg countryside to the railway station in Luxembourg City? One continuous trip, three vehicles, one stopwatch.

The first people we want to play it are our friends, especially woot himself.

**Project status** — The main game is in development. Its entry point currently renders a straw bale to check that PlayCanvas starts correctly. The playable [Line 10 bus prototype](prototypes/bendy-bus/) is a standalone experiment in articulated steering, braking and parking.

## Run the main project

Use Bun 1.4.5 from the repository root. The main project runs without a separate Node.js installation. The browser check uses an installed copy of Google Chrome.

```sh
bun install --frozen-lockfile
bun run dev
```

Open [localhost:5174](http://localhost:5174/). The bus prototype keeps its own dependencies, pnpm lockfile and port 5173. Its [setup instructions](prototypes/bendy-bus/README.md) are separate.

| Command | Purpose |
| --- | --- |
| `bun run verify` | Run the same checks as CI, including the production build and Chrome smoke test |
| `bun run lint` | Check formatting, lint rules and import order with Biome |
| `bun run format` | Apply Biome formatting and safe fixes |
| `bun run typecheck` | Check browser code and Bun tooling separately with TypeScript 7 |
| `bun test` | Run the main project's unit tests |
| `bun run build` | Build the static site into `dist/` with Vite |
| `bun run preview` | Serve the built site locally |
| `bun run test:browser` | Start a temporary preview of the last build and check rendering at desktop and mobile sizes |

## Why a farmer?

Manuel, better known to us as **woot**, is a Luxembourger who lives in Thailand. We've known each other for over ten years. He spent a little time driving trucks and also worked as a bus driver. He loves *Farming Simulator* and *Euro Truck Simulator 2*.

He's never been a farmer. Naturally, that's what we call him. That's why he starts in a combine.

## The first run

It's early morning. A truck is parked by a field gate, a big bakery in Luxembourg City is expecting a delivery, and the bakers on the night shift are nearly ready to clock out.

### 1. The field

You're already in the cab. From up here you can see the full width of the cutter, the standing wheat and the truck waiting at the far end of the field.

Lower the header and cut a path through the wheat. Cut stalks stay cut, so every missed strip and every bit of overlap is visible in the stubble. Take the rows lengthways for fewer turns, or cut around the edges first to give yourself room to swing the combine around.

Once you've harvested enough grain, pull alongside the truck and swing the unloading pipe over the trailer. As the grain pours in, the camera glides along the trailer to the truck cab. You take the wheel as soon as the load is in.

**Where you save time** — Plan the last pass as carefully as the first. Finish at the wrong end of the field and you'll spend precious seconds driving back over stubble.

### 2. The delivery

Pull out through that same gate with a trailer full of grain. The farm road leads through a village, then the lanes widen and the skyline of Luxembourg City comes into view.

The bakery has two good approaches. The shorter one winds through the old streets and leaves you with a tight turn into the yard. The longer one brings you around past the loading bays, lined up for a straight run at the grain hopper.

Stop the trailer over the hopper and tip the load. Across the yard, the night shift is filing out through the staff entrance. Their bus is at the kerb. As the trailer comes down, the camera moves across to the driver's seat of an articulated bus.

**Where you save time** — A clean approach can beat a shortcut that leaves you reversing a loaded trailer across the yard.

### 3. The bus route

Open the doors of the bendy bus and let the bakers on. Follow a short city route, picking up and dropping off passengers at each marked stop. The last stop is the railway station.

The front half of the bus is easy to place. Watch the mirror on the first tight corner and you'll see what the back half is doing. Give it room on the way in, then straighten out alongside the kerb so passengers can use both sets of doors.

The clock stops when the last passenger steps off at the station.

**Where you save time** — A smooth stop with both doors in position lets everyone get off at once. Come in crooked and they all have to shuffle out through the front.

## One clock, three splits

The clock starts on your first driving or harvesting input. It keeps running through both handovers. No level menus, loading screens or trips back to a garage.

| Split | Recorded when |
| --- | --- |
| Field | The last grain lands in the trailer |
| Delivery | The trailer finishes emptying into the bakery hopper |
| Bus | The last passenger steps off at the station |

Show the time gained or lost against your best run at each handover. At the finish, give players a one-click restart and a result they can paste into the group chat.

> **woot · 08:42.6**
>
> Field 03:16.2 · Delivery 02:48.9 · Bus 02:37.5

Keep the field, traffic and passenger counts consistent between attempts. Start by trying a **95% harvest target** so nobody has to hunt for a stray patch of wheat. Show the remaining amount from the cab. If you get stuck, you can return to your last checkpoint with the clock still running.

## What should it feel like?

Borrow the pleasure of operating big machines from woot's favourite simulators. Give the combine a cutter you can see working, the truck a load you can feel under braking, and the bus a rear section you have to keep an eye on. Make the basic controls familiar across all three so a friend can open a link and get moving.

Compress the drive into a few memorable stretches of Luxembourg. From the field, you can pick out the road you'll take into town. From the truck, you can see the bus waiting outside the bakery. On the way to the station, you pass over the road you drove in on.

Let the jokes live in the world. One idea for the finish is a regular passenger who turns back on the way out and says, *“Cheers, farmer.”* Leave room for real stories, places and phrases from the group as we collect them.

## Still on the drawing board

This is the opening stretch of a longer game. The bakery shift, route choices and timing rules are proposals. The next job can start wherever the bus leaves us.

- Which field, bakery and bus stops would woot recognise? Is there a route he actually drove that we could work in?
- What's the first thing one of us would say if we saw him pull up in that combine?
- What should be waiting for him outside the station?
