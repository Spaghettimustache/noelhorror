# NOEL

A VR horror game with Gorilla Tag movement, made for the Quest browser. It also plays on a computer or a phone.

**Map 1: The Woods.** You wake up at a camp at night. Four yellow lanterns are burning somewhere in the trees, and each has a note.
Take all four and the door in the big dead tree opens. The notes tell you how to stay alive. The red lights are not lanterns.

## Play

| | Move | Take a note |
|---|---|---|
| **VR** | Push off the ground, trunks and branches with your hands. Right stick turns. | Touch it |
| **Computer** | WASD, Shift to run, Space to jump, mouse to look | E or click |
| **Phone** | Stick on the left, drag to look, Jump button | Tap the button |

It's loud and it has sudden faces and bright flashes. There's a scare volume slider on the first screen.

## Put it online

It's a plain website with no build step. A headset needs an `https://` address:

- **GitHub Pages:** Settings > Pages > Deploy from a branch > pick the branch and `/ (root)` > Save.
- **Vercel:** import the repo, Framework Preset **Other**, no build command.

To run it on your own computer: `python3 -m http.server` in this folder, then open `http://localhost:8000`.

## What's where

| File | What it does |
|---|---|
| `src/locomotion.js` | The gorilla movement, ported from Gilla WebXR, plus walking for PC and phones |
| `src/forest.js` | The map: ground, trees, the eight places a lantern can be |
| `src/noel.js` | Noel himself: how he's built and how he moves |
| `src/game.js` | The rules: hunts, jump scares, notes, the ending. Timings and speeds are here |
| `src/things.js` | Your arms, lanterns, notes, snow, sky |
| `src/gfx.js` | Textures and the look (this is what turns the world grey or red) |
| `src/audio.js`, `audio/` | Sound. `node tools/make-sounds.mjs` makes every file again from scratch |

Add `?debug` to the address to get `NOEL` in the browser console: `NOEL.game.scare('Lunge')`
(or `Drop`, `Behind`, `Runner`, `Blackout`, `Bang`) sets one off, and `NOEL.game.spot()` starts a hunt.

Everything in the game is drawn or synthesised by its own code. Libraries: [three.js](https://threejs.org) and
[three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (both MIT). Fonts: Special Elite and Reenie Beanie.
The tune is "The First Noel" (traditional).
