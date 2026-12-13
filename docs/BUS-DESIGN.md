# 317 · The first bus to Gare Centrale

Fleet 317 is now in [Level 3](LEVEL-3.md). The [model guide](../game/assets/scripts/bus/README.md) covers the Blender rig and the [game guide](../game/README.md#line-10) gives the playable tolerances. The notes below preserve the original trials. Give Line 10 an older, low-floor articulated diesel with an automatic gearbox and a little vibration in the mirror at idle. Fleet 317 has been through several winters and one careful repaint. A replacement skirt panel is half a shade brighter than its neighbours.

Take the long front overhang, big mirrors and everyday working character of an older Citaro G as inspiration. Give 317 its own face, fittings and paintwork. The dimensions and boarding rules below are design targets for our fictional bus. Only the measurements explicitly carried over from Line 10 describe an existing model.

![Fleet 317 from the driver's side, showing the cream returns, three axles, bellows and vented rear hatch](art-direction/317-rear.webp)

The three [design studies](art-direction/317-prompts.md) set the appearance. Use the measurements below for the model. The illustrated panel breaks, sightlines and folds are approximate.

## The view from the bend

Look at the [lower half of the concept](art-direction/dreamlike.webp). We see the **left flank and rear**, with the nose disappearing to the left. The most important piece of design is the lit cream corner that turns from the roof down past the rear glass. At a distance it tells the driver exactly where the tail ends against the stone parapet.

Keep the readable line number and three axles of the [Dreamlike Line 10 capture](art-direction/bendy-bus-render.webp). Round the square shoulders, deepen the window recesses and widen the thin pale line into a painted belt. The middle wheel sits close to the folds. Keep it even where the illustration loses it in shadow.

- **Side.** Start with warm coral `#D95540` on the skirts, roof shoulders and end caps. Run buttercream `#FFE2B0` from 0.80 to 1.30 m above the road, cut around the arches. Keep its top edge level under the windows. Beyond the last wheel, sweep its lower edge gently up to 1.08 m and wrap it under the rear glass. Stop both colours at the bellows. Break the belt at the two full-height glazed doors on the right. From the kerb, each pair of leaves should be easy to spot.
- **Tail.** Give the rear corners a 0.28 m radius in plan. Let the cream returns hold slender stacked amber, ruby and clear lenses. Set a small amber dot-matrix **10** inside the dark upper edge of a tall, softly rounded window. Below the belt, cut three broad shadowed slots into a flush coral engine hatch. Add recessed catches, a yellow plate and a three-piece bumper with replaceable ends.
- **Nose.** Bow the windscreen out slightly between dark rubber seals. Tuck two long parked wipers below the sightline. A projecting coral brow shades **10 Gare Centrale**. Pair halogen lamps under each rectangular cover, with the indicators towards the corners. Paint **317** below the driver's side of the windscreen and beside the three rear slots. Use **WG 0317** on both yellow plates.
- **Light.** Use petrol blue `#203E49` in the shadow of each pane. Let the glass transmit faces and rail silhouettes between passing reflections of trees and dormers. Separate the rubber bead, black printed edge and narrow opening lights. Catch the sun on a slim roof gutter and the rolled edges of two low cream ventilation pods. Keep the centre of the roof quiet.
- **At the kerb.** Expose dished steel rims with punched holes, valve stems and oily hub centres. Give the front hubs shallow caps and the rear drive hubs proud centres. Concentrate road film behind the arches, polished wear at the thresholds and a little soot in the vent recesses. Leave the broad painted surfaces clean enough to read in shade.

## A common set of measurements

![Boarding side with the front entrance open, the second door behind the hinge and the destination above the windscreen](art-direction/317-boarding.webp)

Use metres at unit scale. Measure station **s** aft from the nose with the bus straight. Each section turns about the same hinge projected onto the road. In the [game axes](../game/assets/README.md), local Z is **s − 10.45**, +X is right and +Y is up. At zero heading the bus faces −Z. Rotate each station with its own section. Preserve the hinge origin on both bodies.

| Station (m) | Feature | Purpose |
| ---: | --- | --- |
| 0.00 | Front bumper | Start of the 18.00 m body, excluding mirror arms |
| 0.85–2.05 | Front door, centre 1.45 | Alongside the left-hand driving position, ahead of the steer axle |
| 2.95 | Front axle | Steered singles |
| 8.80 | Middle axle | Free rolling, carries the back of the front saloon |
| 9.65–11.25 | Flexible gangway, pivot 10.45 | Identical 0.80 m setbacks to the two rigid ends |
| 12.85–14.05 | Rear door, centre 13.45 | A standing lobby between the joint and rear wheel box |
| 15.10 | Rear axle | Driven twins, with a transverse diesel behind them |
| 18.00 | Rear bumper | Allow for the swing of a 2.90 m rear overhang |

Width across the skin is 2.55 m. The roof crown is 3.08 m high, the pods 3.32 m. Allow about 3.36 m across the mirror housings. Give each door 1.20 m clear width and 2.05 m clear height. Use two glazed inward-turning leaves per door, with cranked arms that park the leaves against the vestibule sides. Reserve 0.10 m beyond each jamb for mechanism and seals, and 0.70 m inboard for the moving leaves. Keep rails, people and the ticket machine out of that sweep.

**Why two doors?** [Line 10 draws three](../prototypes/bendy-bus/src/bus.ts) but [tests two points](../prototypes/bendy-bus/src/drive.ts), 9 m ahead of the hinge and 3 m behind it. Keep those centres and the [axle positions](../prototypes/bendy-bus/src/physics.ts). Replace the extra front-section door with a passenger bay. Both visible doors work. Straightening the rear earns the driver a second stream of people.

**Fit checks on the straight bus**

- The chain is 2.95 + 5.85 + 1.65 + 4.65 + 2.90 = **18.00 m**. The fixed shells and flexible section give the same total at 9.65 + 1.60 + 6.75. Door centres are 12.00 m apart. Both full openings need at least 13.20 m of continuous straight platform. Try 16.00 m for 1.40 m of stopping tolerance each way when centred.
- Reserve 0.65 m fore and aft of each axle for its wheel box. Including the jamb pockets, the front door ends at 2.15 m and the first box starts at 2.30 m. The rear door ends at 14.15 m and its box starts at 14.45 m. The middle box ends at 9.45 m, leaving 0.20 m before the joint.
- With a rolling radius of 0.49 m and wheel well crown at 1.16 m, the vertical allowance above the tyre is 0.18 m at rest and 0.10 m after an 80 mm drop. Check actual swept tyres at steering lock and full spring compression before fixing the arch shape.

## The joint and the ride

Use eight deep charcoal fabric pleats with fine rounded edging, a recessed centre hoop and a continuous flexible roof. Fasten the first and last folds to their respective bodies. Fan the ribs around the turn, compressing one side while the other opens. Follow the actual height, pitch and roll of each end frame. Inside, overlapping ribbed floor plates cover the turntable. Split the handrails at the joint and keep rigid fittings off the moving floor.

Try a maximum bend of **0.84 rad** either way, easing in the damper before it. At that bend, the straight-line gap between corresponding inside corners on level ground is 2 × (0.80 cos(0.42) − 1.275 sin(0.42)) ≈ **0.42 m**. The outside opens to **2.50 m**. This gives the folds about 53–313 mm per pleat at the outer skin. Check the compressed stack, roof, plates and aisle through combined yaw, roll and pitch. The prototype's 1.01 rad limit would leave only 0.17 m inside. Prove the dogleg is driveable with 317 before settling the limit.

Keep separate mass and yaw response, a damped hinge, shared braking and cornering grip, and precise rolling at walking pace. Apply drive at the rear axle. Let the tail push through the hinge. Centre steering on release and preserve the heading the driver chose. Test the swept sides, wheels and overhangs of **both** sections, including the tail swinging away from the turn.

Seat the tyres on the road under each axle end. Under braking let the nose dip and the rear settle a beat later. On a turn the two saloons lean according to their own loads. At a stop, exhaust the right air springs on both sections. Sink the body around the planted wheels, carrying the floor, seat, mirrors and door frames together. Keep the hinge connected on a crest or crossfall.

For the first test, drop the right sill from **0.32 to 0.24 m** while the left edge holds height. Across 2.55 m this gives about 0.031 rad of roll and 40 mm of centre drop. The driver, 0.70 m left of centre, drops only about 18 mm. Let the moving kerb in the right mirror and the change in windscreen angle sell the motion. The [80 mm precedent](LEVEL-3.md#working-the-stop) is from a different vehicle.

## Behind the wheel

![Driver's eye study with a clear view of the bridge, split mirrors, analogue instruments and two separate rockers](art-direction/317-cab.webp)

Set the seated eye at station 1.45 m, 0.70 m left of centre and 1.92 m above the road. Build a low charcoal dash around a broad, worn four-spoke wheel. Put the big analogue speedometer straight ahead, with the smaller rev counter, air gauges and a row of hooded warning lamps beside it. A sprung seat, stitched gaiter, scuffed pedal plate and a polished patch on the indicator stalk should reward looking down.

On the right shelf, give the kneel rocker a concave face and the wider door key a raised dividing ridge. Show the real switch travel and a small bus pictogram with a lamp for each door. Use a short amber bar for excessive step, an arrow for a missed platform, a steady outline for ready and a filled doorway for open. Echo both symbols in chase view. A paper duty card sits under a spring clip. Keep the amber ticket display and curled paper roll below the view to the front entrance.

Mount tall black mirrors on projecting arms, centres about 1.56 m either side of the centreline and 2.30 m high, just ahead of the nose. Give each a main pane and a convex lower field. The left shows passing traffic and the rear corner. On the right keep a sliver of coral, the joint, rear doorway and platform edge in the main view, with the near step and front tyre area below. Use live reversed views from the moving housings. Let the body occlude the rear naturally on a tight turn. The two door lamps remain reliable when the rear is hidden. Offer a held glance that enlarges the same right mirror without steering the bus.

**Check the view before fixing the mirror arms.** With their centres 0.15 m ahead of the nose, the mirrors lie about 0.49 rad left and 0.95 rad right of straight ahead. A symmetric forward view needs over 1.90 rad horizontally just to include both centres. Preserve a natural view of the road and offer the right glance on narrower screens. The cab study shows the desired information together. Check the reflected door and kerb from the actual eye point. The interior mirror can use a simplified view of the saloon.

## The early shift

Leave a continuous 0.68 m minimum aisle through the wheel boxes and a wider passage across the turntable. Try 28 passenger seats. Four rows of two pairs sit between the front and middle axles. Two folding seats face the buggy bay behind them. In the rear, three pairs line the left wall between the joint and last axle, facing the open lobby. A raised row of four sits just behind the last wheels, ahead of the engine cover. Test sightlines over the low engine enclosure through the rear window.

Use petrol woven seat pads with a broken cream line, ochre poles, brushed grab loops and warm pools from diffused ceiling strips. Put a red stop button within reach of the fold-ups. Let a baker tuck a folded apron under one arm, a late customer grip a pole as the bus leaves and a traveller stand early at Gare Centrale.

Give each person a stop, seat or standing place, path and turn in the queue. Animate the step to the actual sill height, hand contact, sitting, bracing, rising and walking across the joint. Plant feet on the local floor or platform. Keep the seat and gait variations independent of who goes first. A passenger reaching the wrong door must visibly walk to the other one.

## Working a stop

Try the following game rules at 120 Hz. **Q** toggles kneeling and **E** requests opening or closing. Map the same commands to the other devices. Begin at the bakery at rest, doors shut and ready to lower.

1. **Place the bus.** At rest under brake, evaluate each whole right sill against the current usable platform, including both ends and any change of kerb along it. Try a horizontal gap of 0.04–0.18 m and a step up into the bus of 0.06–0.15 m. Check the actual transformed doorway, swept leaves and clear landing. Zero, one or two doors can qualify. Lowering cannot fix bad lateral placement.
2. **Settle.** Q engages the brake hold and lowers both bodies over 144 ticks. Refuse a drop if either sill over the platform would finish less than 60 mm above it or if any bodywork would foul the kerb. Once lowered with doors closed, a second Q restores height. Accept E during lowering and recheck at rest. Ignore service inputs while driving or rising. For simultaneous commands process Q first.
3. **Serve.** E holds the bus and opens only eligible doors in 96 ticks. If neither qualifies, clear the request and show why. Allow repositioning once upright and closed. Lock suspension height during door movement and boarding. At each open door let people off first, then on. Run both queues concurrently when possible. With one door, route everyone through it. Reserve the shared aisle in walking order and break ties by passenger number.
4. **Leave.** E can request closure early. Wait until everyone due has crossed and the sweeps are empty. Close in 96 ticks, then automatically refill over 180 ticks if lowered. Keep drive and reverse inhibited and hold on slopes until both doors latch and both sections reach ride height. Release without an extra dwell. At Gare Centrale freeze the result on the tick the last passenger steps onto the platform.

| Trial platform | Kerb above road | Step upright / lowered | Driver's choice |
| --- | ---: | ---: | --- |
| Bakery | 120 mm | 200 / 120 mm | Learn Q, then E |
| Upper town | 180 mm | 140 / 60 mm | Open immediately or lower for a shorter step |
| Avenue | 160 mm | 160 / 80 mm | Straighten the trailer and kneel |
| Gare Centrale | 220 mm | 100 / 20 mm | Stay upright, inhibit Q at this high edge |

At Upper town try 60 ticks per crossing for steps up to 120 mm and 84 for higher steps. With no walking delays, the 324 ticks of lowering and refill pay back on the fourteenth person in the busiest queue. Try 16 people. With a single queue, lowering saves 0.50 s. With two equal queues, staying upright saves 1.10 s. In both cases the best result comes from getting both doors alongside. Check the same choice with people walking and reserving the aisle.

**Keyboard test.** On a straight bus, the outer ends of the openings span 13.20 m. A 0.14 m gap range across that span allows just asin(0.14 / 13.20) ≈ 0.0106 rad of heading error even with perfect lateral placement. Treat this as a demanding first trial. Check how often a new driver can serve both doors, and try more room in the approach before tightening any tolerances. Keep the one-door fallback. Compare sill heights in whole millimetres so that a nominal 60 mm step qualifies consistently. Recheck the horizontal gap after the roll, which pulls the sill in by about 1.3 mm on level ground.

Keep movement, passenger reservations, crossing times, door clearance and interlock transitions in the simulation. Record ordered commands by tick, seed and rules version. Fix traffic and passenger manifests relative to the bus leg on each campaign retry. Let rendering follow the clock, including the last footfall. A missed animation frame, a muted sound or a reduced crowd detail setting must never change a split.

## What the driver hears

Let the trailer's last rush of grain become the discharge of air under the front door, answered farther back. Give the rear diesel a low uneven idle, a rise under load, a brief fall at each automatic shift and a cooling fan that outlasts the throttle. In the cab let the blower, indicator relay and steering column creak come forward. In chase, hear the engine through the three slots and tyres crossing repaired seams axle by axle. Reserve a short rubber groan for a tight bend. Separate the kneel hiss, door piston, touching seals and final latch click so the driver can hear when to pull away.

## First drive to review

1. Replay the bakery departure through the bend into Upper town. Match the [2:1 frame](LEVEL-3.md#make-that-picture-a-place) with a fixed roadside camera on a reference drive. Overlay the lower 1254 × 627 concept. Aim for the bus between 27–72% across and 43–97% down, the folds near 41% across. Check the spires, open arch and roof highlight together. Keep the player's chosen camera live. Give 16:9 extra vertical room.
2. In chase, follow the front heading as the tail straightens. Check the cream belt at thumbnail size and in greyscale. In the cab, see the arch ahead and the tail clear the wall in the mirror. Repeat on a small screen, in shade and into the sun.
3. At pavement height and from the seat, try each kerb, an angled rear on a slope, a blocked doorway and an early close. Verify tyre contact, spring travel, hinge continuity, feet, seals and brake hold. Drive the dogleg and the final swing past the parked bus.
4. Replay identical commands at one, two and four ticks per update. Compare axle paths, door eligibility, passenger order and finish ticks. Check the [65,000-triangle vehicle cap](../game/assets/README.md#model-details) and [frame budgets](PERFORMANCE.md) with both mirrors and a full queue visible. The [simulation checks](../game/tests/bus.test.ts), [live keyboard campaign](../game/tests/line-browser.ts) and [frame measurements](PERFORMANCE.md) cover the reference runs. Unusual combinations of road slope, impact, hinge angle and camera position still merit a driving check.
