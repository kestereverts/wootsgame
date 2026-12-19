# Soundtrack and location recordings

The instruments, scores and recording edits live here. Only the [playback files](../../public/audio/) ship. The game makes no requests to a sample service.

## Music

A rising fifth followed by a step down (A, E, D) connects the jobs. The music follows the [colour script](../../../ART-DIRECTION.md). It leaves the low machinery and short warnings at the front of the mix.

| Cue | File | Tempo and duration | Arrangement |
| --- | --- | --- | --- |
| First Light | [Title](../../public/audio/title.mp3) | 60 BPM · 1:04 | Rolled piano chord, harp and a distant string reply |
| Margin of the Field | [Gutland](../../public/audio/field.mp3) | 64 BPM · 3:00 | Soft upright, slow bow changes, open fifths and harp figures. The last eight bars thin out for unloading on the reference run. |
| Saturday, 05:00 | [Line 10](../../public/audio/city.mp3) | 96 BPM · 4:00 | Electric keys, vibraphone, pizzicato bass and swung percussion. The clarinet answers the piano. |
| Rain on the Chao Phraya | [Bangkok](../../public/audio/bangkok.mp3) | 160 BPM · 3:12 | The tune moves into D minor over a syncopated breakbeat. A return to D major coincides with the river approach in the reference ride. |
| Homeward | [Results](../../public/audio/finish.mp3) | 72 BPM · 0:26.67 | A harp pickup and a string cadence |

These are original compositions. Edit the notes, voicings, timing and arrangement in [gutland.py](gutland.py), [line10.py](line10.py) and [monsoon.py](monsoon.py). [orchestra.py](orchestra.py) maps MIDI pitches to recorded notes and synthesizes the pads, electric keys, bass and bright lead. It renders dynamics, timing offsets, echoes, drum ducking and a stereo hall with separate decay times by frequency range. Attack and release lengths use seconds in the instrument definitions. Phrase positions and lengths use quarter notes. The seeds belong only to the offline render.

## Sources and terms

[players.flac](players.flac) contains 91 excerpts from Versilian Studios' [Versilian Community Sample Library](https://versilian-studios.com/vcsl/) and [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/). Both libraries publish their samples under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). [players.json](players.json) pins the original WAV URLs to the upstream revisions and lists the source hashes. The local name `felt` is the soft Knight upright patch.

[locations.flac](locations.flac) contains 58 excerpts from 51 recordings released under CC0 1.0 on Freesound. [locations.json](locations.json) credits every recordist and links to the original page and the high quality preview used. The field includes [sertuser's working combine](https://freesound.org/people/sertuser/sounds/661908/), the coach includes [kyles' pneumatic brakes and idle](https://freesound.org/people/kyles/sounds/454420/), and the motorcycle includes [Sclolex's ride](https://freesound.org/people/Sclolex/sounds/210532/). [kooii's rain](https://freesound.org/people/kooii/sounds/834116/) and [marc.om's street ambience](https://freesound.org/people/marc.om/sounds/804848/) were recorded in Bangkok's Chinatown. Other locations mix recordings from multiple places. Grain pouring includes rice, and a hydraulic effect and car gear selector stand in for the fictional mechanisms.

The rain tapping the helmet uses [a windshield recording](https://freesound.org/people/Tristan/sounds/18413/). [Suspension creaks](https://freesound.org/people/nmscher/sounds/86234/) and [a rattling minibus](https://freesound.org/people/Syphon64/sounds/135208/) add movement in the cab.

The scooter is the steady high-rev section of [lovretta’s Gilera Runner SP50](https://freesound.org/people/lovretta/sounds/140384/). The queue is [IENBA’s performed small crowd](https://freesound.org/people/IENBA/sounds/653920/). [IENBA’s boot on tile](https://freesound.org/people/IENBA/sounds/834027/) stands in for stone pavement. All three are CC0 1.0. The sill uses a rubber shoe convolved with four damped metal resonances. The tyre texture mixes the existing grain recording with filtered noise. The short gusts on Pont Adolphe use the wind take from the field reel.

Both reels are losslessly stored 16-bit, 44.1 kHz stereo edits. To extract a take, sum the preceding entries' frame counts in JSON order. The `start` field is the offset in seconds in the upstream recording. The input was decoded from that point with FFmpeg to stereo floating-point PCM at 44.1 kHz, trimmed to `frames` sample frames, multiplied by `gain`, rounded to signed 16-bit PCM, concatenated and encoded as FLAC. The SHA-256 for each entry belongs to the upstream file. The [game manifest](../manifest.json) covers the edited reels, indexes, scripts and exports. Preserve the order of the JSON keys.

## Production

Run from `game/`. For a normal build the committed exports suffice. The read-only asset check uses Python's standard library. The following recipe stages and verifies the audio before updating the exports, [cues.json](cues.json) and the asset manifest.

```sh
python3.13 -m venv /tmp/woot-audio
source /tmp/woot-audio/bin/activate
python -m pip install -r assets/audio/requirements.txt
bun run assets:audio
bun run assets:check
```

The reference render used CPython 3.13.7, NumPy 2.5.5, SciPy 1.18.1, FFmpeg 9.0.2 with libmp3lame and Bun 1.4.5 on Apple silicon. The input reels are sufficient for rebuilding offline. Other encoders or numerical libraries can change the hashes. Review the diff before accepting new exports.

[effects.py](effects.py) slices the recordings and creates the mechanical and environmental cues. For acceleration recordings it maps the measured frequency sweep to crank angle, matches the phase of neighbouring groups of cycles and overlaps them at constant speed. A phase estimate across the first twelve harmonics corrects the residual pitch drift. The live mixer can then change the pitch with the vehicle without replaying the source's original acceleration. The diesel pulse model has six equally spaced firings per two revolutions. The bike uses two at 0 and 270 degrees. Short pipe resonances, variable pressure, a turbo noise band and lift-off transients supplement the recordings.

The start bank is mono FLAC at 22.05 kHz. All other effects banks are mono FLAC at 32 kHz. Each clip has 30 ms of wrapped guard audio on both ends for interpolation. The cue index gives offsets and durations in seconds. Stereo ambience uses 160 kbit/s MP3 and the five scores use 192 kbit/s MP3 at 44.1 kHz.

## In play

[Audio loading](../../src/audio.ts) fetches the start bank alongside the field when sound is enabled. A user gesture opens Web Audio. The rest of the effects and atmosphere decode once per visited or prepared level. The speedrun starts preparing the next bank during the current job. Two streaming players crossfade the score. Muting preserves the position in the current song. Pausing takes out the driving sounds and filters the score. Losing focus suspends playback. Teardown aborts requests, releases both media elements and closes the context.

[The mixer](../../src/audio/mix.ts) reads the live simulation and its most recent device-independent command. It never writes gameplay state. Musical time runs on the media clock. Driving and service events use simulation ticks. The score grows with road speed and makes room for crossing bells. In practice and replay, the precise musical bar at a landmark depends on when the player starts and how they drive.

### What to listen for

- The [combine](../../src/audio/field.ts) has a governed working speed. Fresh crop flow comes from the growth of the cut mask, smoothed before limiting so the bursts of newly cut rows do not depend on frame rate. The six reel bars modulate the cutter, and the engine takes the extra load. Cutting noise falls away on stubble. The left-hand outlet changes side with the camera during the transfer.
- The [bus](../../src/audio/city.ts) uses the [same four forward ratios and single reverse ratio](../../src/simulation/bus.ts) as the rev needle. The torque converter slips more on launch. Shifts unload the engine, then restore torque over a longer interval than the bike. Listen for air escaping on braking and kneeling, folding doors, rubber soles and heels crossing the step, the joint flexing and the driver signalling across the bridge.
- The [bike](../../src/audio/bangkok.ts) reads the actual RPM, gear and shift cut. Lifting off brings the overrun forward. Downshifting briefly raises the engine speed. Spray follows the water film at both contact patches. When the front wheel lifts, only the rear contact patch contributes to the spray. The helmet picks up the rain and changes the balance between intake, exhaust and wind. The shelter curve beneath the expressway reduces rain while increasing short reflections.
- In [traffic](../../src/audio/traffic.ts), each nearby vehicle keeps its own engine, tyre sound and position through a pass. A fourth Bangkok slot lets an outgoing pair fade while another comes into range. Train sounds follow the timetables and extend along the carriages. The railway warning has its own output on the vehicle channel. Rain, traffic, the player's engine and music dip while the lamps flash.
- On the combine, all four wheel contacts sample the road, grass and cut mask. Forward speed, yaw, tyre rotation and grain load change their sound. Listen for a softer return from the hedge to the west and a short low resonance inside the cab.
- On Line 10, the right-hand door admits voices from the platform. Try the driver's seat at the bakery and the saloon at the rear door. The sound opens out to wind on Pont Adolphe and picks up a concrete tail under the railway.

### Spatial mix

Stereo is the default. Add `?audio=hrtf` to the game URL for headphones. [Spatial sources](../../src/audio/spatial.ts) use the player's [camera frame](https://developer.playcanvas.com/user-manual/audio/positional-audio/) in the existing Web Audio context. Project the world-space source onto the camera's right, up and negative forward axes. The stereo path uses equal-power panning with a rear treble roll-off. The headphone path uses [HRTF panning](https://developer.mozilla.org/en-US/docs/Web/API/PannerNode/panningModel) and a gentler roll-off. Both use the same distance gain. Range change per simulation second drives Doppler pitch. A cut, seek or source reassignment clears the old range.

[Street acoustics](../../src/audio/streets.ts) test the line of sight against the oriented building footprints recorded during city construction. Door transmission follows the actual entrance, opening and listener position. [Reflections](../../src/audio/acoustics.ts) combine two early taps with short stereo [convolution](https://developer.mozilla.org/en-US/docs/Web/API/ConvolverNode) returns. The 178 ms saloon and 430 ms concrete responses are original approximations generated at the context sample rate. Each contains three discrete arrivals and a seeded, darkening noise tail with exponential decay. The mixer caches the buffers per context and fades the sends as the listener moves.

The passenger contact producer owns the footfall clock. Call `stage.shot(time, clip, level, rate, pan, contact)` once per landing. An optional `contact` supplies the support (`pavement`, `road`, `sill` or `floor`) and world-space `x`, `y`, `z` in metres. The original five-argument calls use the corresponding door position. Exclude featured riders from the older crossing-end loop when using planted contacts.

### Eyes-closed comparison

Start **Practice → Bangkok → Play**, press **C** for the helmet and hold **Space** without accelerating. Listen for two passes, then look back with **Shift** on a repeat. The first scooter goes by on the left around 3.7 seconds and the next on the right around 4.3 seconds. Listen for approach and departure as well as side. [Front–back judgements](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2024.1408073/full) can depend on movement and the listener.

`CAPTURES=/tmp/woot-pass bun run listen overtake` writes `stereo.wav` and `hrtf.wav` for the same 5.6 seconds of brake input at the fixed seed. This uses a fixed forward listener at helmet height with the full mix. Use `DRY=1` to omit the score.

## Listening checks

```sh
bun run listen
CAPTURES=/tmp/woot-mixes bun run listen
CAB=1 CAPTURES=/tmp/woot-cab bun run listen
DRY=1 CAPTURES=/tmp/woot-effects bun run listen bangkok
```

The [listening harness](../../tests/listen.ts) renders the recorded harvest, Saturday service and night ride through the production mixer in Chrome at 48 kHz stereo. With no capture directory it checks 18 seconds per job. With a directory it writes complete WAVs. Set `SECONDS` to trim the duration. `DRY=1` omits the music. The harness uses decoded music starting at tick zero, a fixed perspective and 60 updates per second. It excludes network latency, media playback delays and the title and result transitions. [Live browser tests](../../tests/audio-browser.ts) exercise the production output, streaming, preference storage, muting, focus loss, restarts and teardown.

Listen at 0:01 and 2:36 for the cutter and transfer, 0:00–0:18 for boarding, brakes and the first bus shifts, 0:04–0:08 for five bike upshifts and 0:29–0:39 for braking towards the first train. Check in stereo and in mono. Compare against the same settings, seed and camera on the previous build.

### Reference mix

Measured on 13 December 2026 with Chrome 159 and FFmpeg 9.0.2. These [recorded inputs](../../tests/render-audio.ts) ran all the way to the end of each job with the original levels of 80% vehicles, 70% ambience and 70% music. The default music slider is now 50%. The mixer keeps its original gain calibration so existing saved volumes still sound the same. The pairs below show integrated loudness in LUFS and true peak in dBTP. Use `ffmpeg -nostats -i field.wav -af ebur128=peak=true -f null -` on a captured WAV to repeat the measurement.

| Job | Chase | Cab or helmet | Chase with music off |
| --- | ---: | ---: | ---: |
| Gutland | −20.9 / −8.9 | −20.8 / −9.1 | −24.5 / −10.6 |
| Line 10 | −21.7 / −7.4 | −21.5 / −7.5 | −25.7 / −10.3 |
| Bangkok | −20.4 / −8.0 | −20.6 / −8.3 | −24.2 / −10.5 |

A separate test used all three sliders at 100% and repeated horn commands every 11 ticks on the two road jobs. The largest true peak in the first 50 seconds of each replay was −4.8 dBTP. These observations cover those traces only.
