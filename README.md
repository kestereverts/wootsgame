# woot's game

*Harvest a field. Get the grain to Luxembourg City. Get the night shift home.*

A 3D driving game for the browser. How fast can you get from a wheat field in the Luxembourg countryside to the railway station in Luxembourg City? One continuous trip, three vehicles, one stopwatch.

The first people we want to play it are our friends, especially woot himself.

## Play the bendy bus prototype

The first playable experiment is **Line 10**, an 18-metre articulated bus on a fictional Luxembourg test route. It covers the bus leg only. The farm and truck are still at the concept stage.

With Node.js 24 and pnpm installed, run `pnpm install` and `pnpm dev`, then open the local address Vite prints. The game runs in a WebGL 2 browser. No editor or account is required.

Drive from Parc Municipal via Place Guillaume to Gare Centrale. The timer starts when you first press the accelerator or reverse. Line both sections up inside each green bay and stay still for one second. Your best time is saved in this browser.

| Control | Action |
| --- | --- |
| W / ↑ and S / ↓ | Drive forward and reverse |
| A / ← and D / → | Steer |
| Space | Brake to a standstill |
| C | Cycle between angled, overhead and chase views |
| M | Toggle sound |
| Esc | Pause or resume |
| R | Restart the run |

On a touchscreen, use the arrows to steer and accelerate, **R** to reverse and **■** to brake. The speaker button toggles sound.

Try entering the first right turn at **28–30 km/h**. Brake on the straight, release the brake as you turn in, then ease back onto the accelerator as you unwind the steering. The amber tyre warning and squeal tell you when the tyres are sliding. If the front pushes wide, ease off the throttle and give the tyres a chance to grip again. The overhead camera helps you see where the rear wheels cut across the inside of the bend.

The two sections have separate masses and yaw inertia, joined at a damped hinge. The simulation runs at 120 Hz and shares each axle's grip between braking and cornering. At parking speeds it blends into a simpler rolling model. Grip, weight transfer and body movement are tuned for this course. Personal bests for this version are tracked separately from the original unlimited-grip runs.

Run `pnpm test` for the handling tests and `pnpm build` for the type check and production build. With the dev server running on port 5173 and Chrome installed, `pnpm test:browser` drives the complete route using Playwright. Set `GAME_URL` to test a different local address.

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

The prototype uses PlayCanvas, TypeScript and Vite. The route is flat, with visual suspension movement and synthesised sound. Traffic, individual passenger animations and the transitions between vehicles are still open questions.
