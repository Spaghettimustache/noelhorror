# Salt & Chrome

An original open-world driving game set at sunrise in Port Halcyon, a made-up seaside city. The city, the traffic, the sound and the radio are made by code when the page loads. The people and the hero car are real 3D models, free to use with credit (see `licenses/`).

**Play it:** double-click `salt-and-chrome.html`. That one file is the whole game and needs no internet.

| Key | |
| --- | --- |
| W A S D / arrows | drive or walk |
| Space | handbrake, jump on foot |
| F | get in or out, take a car |
| Shift | slow motion (run on foot) |
| Touch | left thumb walks and drives: push to go, let go to stop, pull back to reverse |
| C, B | change camera, look behind |
| H, N | horn or siren, next radio station |
| R | roll the car back over |
| M, G, Esc | map, parcel job on/off, pause |

Gamepads and touch screens work too. In the air: S lifts the nose, A and D roll, Space with W flips.

## Changing it

The game is in `src/`, one file per part (`city.js`, `vehicle.js`, `traffic.js`, `crowd.js`, `police.js`, ...). `index.html` runs those files directly, but only from a web server started in the repository's main folder. After a change, `node saltchrome/build.mjs` rebuilds the single file (it fetches esbuild from npm).

Adding `?q=0` to `?q=3` to the address forces Low to Ultra graphics, and `?dev` puts the game's insides on `window.SC` for testing.

People: Microsoft Rocketbox (MIT). The Vesper GT: "Car Concept" by Eric Chadwick (CC BY 4.0), modified. Details in `licenses/`; `tools/` has the scripts that prepared them.

Fonts: Big Shoulders Display and Saira, both under the SIL Open Font License (see `fonts/`).
