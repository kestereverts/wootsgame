# Ducatij 404 R · Bangkok practice

Select **Practice → Bangkok**. The large card starts rules 14. **Watch** runs the original demonstration under its recorded rules. Speedrun rules 16 use this bike. Speedrun rules 7 through 13 keep the rules 7 bike.

## Riding

Use **W** to accelerate. Tap **A** or **D** to trim a line, hold to cross the road and release to stand up. Leave space for the bike to stop moving sideways. Prepare a crossover before reaching the break in the median. Oncoming traffic closes rapidly. Look for an empty stretch of lane marking between groups of scooters. Brake before the return crossing if you need more time.

Hold **Space** to brake and stay stopped. **S** brakes, then walks the bike backwards at up to 1.65 m/s. Release to stop. **E** shifts weight back under power. Let go to get the front tyre back on the ground before turning. The stick and triggers, touch buttons and keyboard all feed the same signed drive and steering axes. On keyboard and touch, overlapping directions take the latest turn. Forward and reverse together brake, including both triggers above the 4% dead zone.

The [16-second input trace](tests/fixtures/bangkok-return-v14.json) starts from rest on seed `4755544c414e442d57484541542d3031`. Hold W throughout, add D on ticks 520–860, A on 1374–1709 and Space on 1380–1609. The bike crosses the centre at 137.3 and 441.7 m and reaches 528.4 m without contact. The two turn durations and the braking point matter. There is no lane target or steering correction based on approaching traffic.

## Ride a full circle

Press **C** twice for the high camera. Roll a few metres forward and brake. Hold **←** until the bars are well over, then roll on **↑** while keeping the steering held. The rider feathers the clutch at full lock. Watch the moving scooters and leave room for the front tyre to swing out. Brake just before completing the circle and let go of the bars once stopped.

The [circle trace](tests/fixtures/bangkok-circle-v14.json) uses the same seed and all 1,034 vehicles. The first driving input is tick 0. Each row gives the entire set of held keys from that tick.

| Tick | Keys |
| ---: | --- |
| 0 | ↑ |
| 90 | Space |
| 168 | Space + ← |
| 210 | ↑ + ← |
| 745 | Space + ← |
| 816–899 | Space |

From the stop at tick 210 the rear tyre travels 12.87 m, sweeps 4.01 m across the road and finishes 0.33 m from its starting point. The change in heading is 360.16° left with 24.19° peak bank and no impacts or recoveries. Braking and release are player inputs. Holding the key keeps turning as long as there is room.

## What changed

From rest, hold full throttle on a straight road at a uniform friction coefficient of 0.90. Start a full steering press on the first tick at or above 32 m/s, in fourth gear for both bikes. Keep the throttle open and observe the rear contact for three seconds. Settling time runs from release until lateral speed stays below 0.05 m/s and bank stays below 0.02 rad for the rest of the observation.

| Rules | Press | At release | Peak displacement | Settling time |
| --- | ---: | ---: | ---: | ---: |
| 7 | 100 ms | 0.8 mm | 28 cm | 1.53 s |
| 14 | 100 ms | 2.8 mm | 17 cm | 0.91 s |
| 7 | 250 ms | 10.7 mm | 174 cm | 2.38 s |
| 14 | 250 ms | 11.3 mm | 47 cm | 1.16 s |

### Why releasing an arrow felt like a second turn

In the first rules 14 preview (`9e2bad6`), release requested zero sideways speed through the same controller used for deliberate reversals. It saw the remaining lean and momentum and banked the rider hard the other way. The rear tyre could keep moving into the turn while the upper body and camera swung back.

In the browser, hold ↑ from Nana and add ← or → at 115 km/h for 30 ticks (250 ms). Track the motorcycle root, bank pivot and head for 150 ticks after release. Both directions previously produced about 10° of opposite bank and 49 cm of head movement back from its peak. With separate upright and course control, both produced 0° of opposite bank and 12 cm of head movement as the bike stood up. Rear contact return was 0 cm in both versions for these taps. The short [regressions](tests/ducatij.test.ts) check reverse travel during the entire release, plus deliberate changes of direction.

- [Rider](src/simulation/ducatij.ts) · A gradual increase in effort gives digital taps a small range and the analogue response curve softens the centre. Deliberate steering anticipates lateral speed from bank and roll rate. Release uses a damped return to upright and asks the tyres to arrest drift progressively. This balance assist trades some of the physical counter-bank of a real lane change for a predictable release. The tyres and yaw inertia still determine the path.
- **Slow manoeuvres** · Ordinary steering blends from direct bars to countersteering between 3 and 8 m/s. Holding substantial lock below 3.6 m/s lets the bike turn continuously. The front wheel follows the longer arc. As speed increases after the turn, the rider progressively aims along the nearer of the two road directions. The [collision footprint](src/simulation/bike-footprint.ts) turns with the bike, including when its nose points back down the road. The chase camera follows a full revolution and the high view stays aligned with the road at walking pace.
- **Contact** · Two half steps per 120 Hz tick retain separate wheel inertia, drive slip, water and paint samples. Camber thrust acts immediately. Side slip builds over a distance that depends on speed and tyre load. Each tyre shares its force limit between braking or driving and turning. The rider reduces engine and brake demand to leave grip for the turn. Emergency braking still reduces available bank.
- **Pitch and travel** · The six-speed transmission drives only the rear tyre. Ground force and the rider's changing mass position set the pitch moment and transfer load. With E held the rider modulates torque near a 0.38 rad lift. Insufficient grip prevents takeoff. While airborne the front tyre freewheels and provides no lateral force. The suspension responds to load, front braking along the inclined sliders, road profile and landing speed. The rear spring includes a reduced chain-force contribution.
- [Traffic](src/simulation/avenue.ts) · Three 3.5 m lanes share each carriageway with two filtering streams. Between a centred van and the median, 1.75 − 0.923 − 2 × 0.397 leaves only 0.033 m for placement before vehicle wander. A 62 m opening takes just 1.55 seconds to pass at 40 m/s. Previously the bike also met the first inside taxi and a filtering scooter together at the entrance. The inside taxi starts at 34 m. Opposing scooters leave in staggered groups, like queues released at lights. All 1,034 vehicles, both filtering streams, the speed distribution, barriers and train schedules remain. The next group can close a gap.
- [Contact and recovery](src/simulation/bangkok.ts) · The rear, rider and front wheel use separate longitudinal extents at dividers and vehicle corners. A head-on hit still stops the bike and costs distance. Recovery checks vehicles closing on the landing point, including room for the following vehicle to brake. The clock keeps running.

## Interface and compatibility

Read **`ride.bike.frontCompression`** from [`RideView`](src/simulation/bangkok.ts). This getter is the signed **vertical** front suspension displacement in metres relative to normal ride height. Positive means compression, negative means extension. Rules 14 limit it to −0.035…+0.081 m. The existing `fork` field is the same displacement. Use it once. In the current rig the fore-aft offset is 0.414 times the vertical displacement. The existing `rear` is the corresponding rear displacement. The separate `pitch` is the front lift in radians about the rear hub. Rendering owns all mesh transforms. All previously supported bikes expose the getter without changing their motion.

[Replay selection](src/simulation/replay.ts) accepts Bangkok practice 4–7 and 14. Speedruns through 13 retain their original selection, including the rules 7 motorcycle for versions 8–13. The command format and seed streams are unchanged. The new personal best uses the Bangkok rules 14 key. The rules 7 watch button still opens the old best.

## Measurements and modelling choices

- [Ducati's Monster specifications](https://www.ducati.com/ww/en/news/light-compact-accessible-and-fun-ducati-presents-new-monster) give 36° of steering lock for low-speed manoeuvres. With the 404 R's 1.45 m wheelbase, the kinematic rear radius at that lock is 1.45 / tan(36°) ≈ 2.00 m. The 0.45 g low-speed lateral acceleration target is a game tuning choice. It limits drive through the clutch, giving about 3 m/s at full lock. It does not impose a path or turn angle.
- [Sharp, Evangelou and Limebeer, *Advances in the Modelling of Motorcycle Dynamics*, §§4.4–4.8 and appendix](https://spiral.imperial.ac.uk/bitstream/10044/1/4326/1/mbs_2004.pdf) give separate tyre load, camber and slip terms and a speed-dependent relaxation length. The implementation uses their front and rear length fits with reduced cornering stiffness and a bounded combined-force curve. [Formentini, table 3.1](https://www.research.unipd.it/retrieve/e14fb26f-e50e-3de1-e053-1705fe0ac030/MatteoFormentini.pdf#page=50) measured near-unit normalized camber stiffness on three tyre sets. Tyre sizes and compounds differ. The slopes here are tuning choices.
- [Singhania, Kageyama and Karanam](https://journals.sagepub.com/doi/10.1177/0954407020906628) measured steering angle, torque, roll and yaw for low-speed balance. [Bartolozzi, Savino and Pierini, table 1 and figure 10](https://arpi.unipi.it/retrieve/81885d4c-367c-4b51-82b0-5acd14f48279/Steering_Torque_Reviewed2_compressed.pdf) instrumented a sports motorcycle through 19 laps with slaloms and double lane changes, reaching 38° of roll. Their [simulator study with Berzi and Meli](https://link.springer.com/article/10.1007/s11012-022-01603-8) separates steady response from transient steering delay. This game lets the player choose the direction and simulates a balancing rider. It does not require force-feedback handlebars or manual countersteering.
- [Green, NHTSA and Transport Canada, table 3](https://msf-usa.org/wp-content/uploads/2021/07/Bc1-pdf.pdf#page=7) reports 12.78–15.48 m for four lightly loaded motorcycles with ABS using both brakes on wet asphalt at 48.3 km/h. The game stops in 12.8 m at μ = 0.82 and 14.6 m at μ = 0.70, measured at the rear contact from the brake command. These are constant-grip comparisons. The bike uses combined brake allocation and slip limiting, without hydraulic ABS cycling.
- [Hesapchieva et al., figures 5–8](https://e-university.tu-sofia.bg/e-publ/files/4379_Experimental%20study%20of%20motorcycle%20trim%20while%20brakin.pdf#page=5) measured over 56 mm of front travel around 6 m/s² with front-only braking on a GPZ 1100. Their displacement sensor was parallel to the fork. The game's vertical peak is about 54–64 mm for the two combined-brake cases above. The geometry and test conditions differ.
- [MOTORRAD's Monster 821 road test](https://www.motorradonline.de/naked-bike/ducati-monster-821-im-top-test-schon-im-stand-ein-publikums-magnet/) measured 3.3 s to 100 km/h with 48.8% static front load on the fuelled machine. [inSella measured 3.8 s](https://www.insella.it/prova/ducati-monster-821-2015). The fictional 272 kg bike and rider reach 100 km/h in 4.38 s from Nana on a clear wet road. [Caiaffa et al.](https://research.unipd.it/retrieve/8c297c2f-6e2a-48a0-9dfb-d0d053d45e61/1-s2.0-S0967066124003836-main.pdf) demonstrate torque reduction and pitch control near front detachment. The deliberate wheelie here uses a higher target for gameplay and simple feedback.

These are engineering checks on a reduced model. They do not validate a physical motorcycle or predict real stopping distances. Run the [focused checks](tests/ducatij.test.ts) from `game/` with `bun test tests/ducatij.test.ts`.
