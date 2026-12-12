# Line 10 · Bendy bus prototype

A standalone driving experiment for [woot's game](../../README.md). Drive an 18-metre articulated bus around a fictional Luxembourg course. The tight corners and marked bays let us test when to brake, how the rear follows and how precisely you can park with a keyboard.

## Run locally

With Node.js 24 and pnpm installed, run these commands from the repository root.

```sh
pnpm --dir prototypes/bendy-bus install
pnpm --dir prototypes/bendy-bus dev
```

Open the local address Vite prints. The game runs in a WebGL 2 browser. No editor or account is required. The Dreamlike look uses the shared [atmosphere assets](../atmosphere/). Add `?look=original` to the URL to start with the earlier treatment.

## How to play

Drive from Parc Municipal via Place Guillaume to Gare Centrale. The timer starts when you first press the accelerator or reverse. Line both sections up inside each green bay and stay still for one second. Your best time is saved in this browser.

| Control | Action |
| --- | --- |
| W / ↑ and S / ↓ | Drive forward and reverse |
| A / ← and D / → | Steer |
| Space | Brake to a standstill |
| C | Cycle through the low scenic, overhead, chase and original angled views |
| V or style button | Switch between Dreamlike and Original without restarting |
| M | Toggle sound |
| Esc | Pause or resume |
| R | Restart the run |

On a touchscreen, use the arrows to steer and accelerate, **R** to reverse and **■** to brake. The speaker button toggles sound.

Try entering the first right turn at **28–30 km/h**. Brake on the straight, release the brake as you turn in, then ease back onto the accelerator as you unwind the steering. The amber tyre warning and squeal tell you when the tyres are sliding. If the front pushes wide, ease off the throttle and give the tyres a chance to grip again. The overhead camera helps you see where the rear wheels cut across the inside of the bend.

## Handling

The two sections have separate masses and yaw inertia, joined at a damped hinge. The simulation runs at 120 Hz and shares each axle's grip between braking and cornering. At parking speeds it blends into a simpler rolling model. Grip, weight transfer and body movement are tuned for this course. Rules version 3 measures the race and one-second boarding period in whole ticks. A stop takes exactly 120 eligible ticks. Earlier records remain stored separately because the old timer needed one extra tick.

## Development

The prototype uses PlayCanvas, TypeScript and Vite. The route is flat, with visual suspension movement and synthesised sound. Traffic, individual passenger animations and the transitions between vehicles are still open questions.

Run the following checks from `prototypes/bendy-bus/`. Use `pnpm test` for the handling tests and `pnpm build` for the type check and production build. With the dev server running on port 5173 and Chrome installed, `pnpm test:browser` drives the complete route using Playwright. Set `GAME_URL` to test a different local address.

The browser test repeats the same course at one, two and four ticks per update. It checks input equivalence, saved records, pauses, restarts and teardown. Include the failing tick and command trace when [reporting a bug](../../docs/CONVENTIONS.md#reproducible-bugs).
