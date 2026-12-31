# NOEL

A VR horror game with Gorilla Tag movement, for you alone or up to 8 friends in a room. It runs in the browser: Quest, computer, iPad and phone, all in the same room.

**Map 1: The Woods.** You wake up at a camp and the sun is just coming up. Four yellow lanterns are burning somewhere in the trees, and each has a note.
Take all four and the door in the big dead tree opens. The notes tell you how to stay alive. The red lights are not lanterns.

**Map 2: The School.** Nobody's here and every light is on. Seven numbers are hidden in it, each in a different room. Which numbers they are and where they are is different every night,
and never the same places as last time. Find all seven and the front door opens. Noel has come inside: he walks from room to room, the lights go out where he is, and he hears it when you take a number.
If he sees you he runs. Get round a corner and stay out of sight, and he loses you.

**Map 3: The Spelling Bee.** Back in the classroom, and he's the teacher. He says a word and you type it, with the keys on the screen, a keyboard, or by poking the keys in front of you in a headset. Ten right and you can go. There are three candles: every wrong word, or a word that takes too long, blows one out and he comes closer. When they're all out, he gets you. There are a hundred words, five easy ones and then five hard ones each time.

**Map 4: The Clouds.** Always the last one. White stairs, a playground, doors with nothing behind them, and somebody with wings at the top. Find seven strawberries before the white bar runs out.
In the playground you can ride both slides, climb the dome and the wall, and keep an eye on the face on the tower: it stops smiling when he's nearly out of patience.
Each one buys you 18 more seconds, and you can hear the nearest one. One of them isn't a strawberry. He only moves when nobody is looking at him.
Find all seven and his gate opens, up the big stairs. Run out of time and everything turns red, he comes for you, and then he shuts the game: VR ends and the page goes away, for everybody in the room.
(A browser won't let a page close a tab you opened yourself, so then it goes blank instead. Go back, or open the address again, to play again.)

You pick the map before you press Play. If friends are already playing, you go where they are. Winning a map takes you to the next: the woods, the school, the spelling bee, the clouds, and then the woods again.

## Play

| | Move | Take a note, a number or a strawberry |
|---|---|---|
| **VR** | Push off the ground, trunks and branches with your hands. Right stick turns. Your fingers move: trigger, grip, and your thumb on a button. | Touch it |
| **Computer** | WASD, Shift to run, Space to jump, mouse to look | E or click (strawberries: just walk into them) |
| **iPad, iPhone, Android** | Stick on the left, drag to look, Jump button | Tap the button |

It has sudden faces, short high screams and bright flashes. There's a scare volume slider before you start (all the way left is off).

## Playing with friends

1. Everybody opens the same address and types the same **room code**. Any code works: the first one in makes the room. **Invite** gives you a link with the code already in it.
2. Your browser asks for your **mic** when you join. Press Allow. The bar in the room list moves when it hears you, and it tells you what to do if it can't. You can all talk in the list, and in the game you hear people from where they're standing. X (left controller), M, or the Mic button turns your mic on and off. A crossed-out mic by somebody's name means theirs is off. You can mute other people in the list.
3. You share the notes, the numbers and the strawberries. In the woods and the school he hunts whoever is nearest, and everybody has to get through the door: 25 seconds after the first one is out, it shuts.

Sometimes everything freezes, your friends are standing round you, and they repeat the last five seconds they really said.
That recording only exists in the memory of the headset or phone it's played on. The server passes voices on and keeps nothing.

## Adding a server

Room codes need a server, and `server/host.js` is one. It also hands out the game itself, so its address is the only one anybody needs.
On [Render](https://render.com) (free):

1. Sign in with GitHub, press **New**, then **Blueprint**, and connect this repo.
2. Give it a name and pick the branch the game is on. It finds `render.yaml` and fills in the rest.
3. Press **Deploy Blueprint** and wait until the service says **Live**.
4. Open its `onrender.com` address. That's the game. Send it to your friends.

A free server falls asleep after 15 minutes without players and takes about a minute to wake up.

**More servers:** do the same again, or let a friend do it with their own copy. Then either

- in the game press **Server**, paste the address and press **Add** (only on that device), or
- add a line to `servers.js` (for everybody who plays).

**On your own computer:** `node server/host.js`, then open `http://localhost:8787`. Nothing to install except Node.
A headset, and anybody's mic, needs an `https://` address, so use Render for those.

GitHub Pages and Vercel can show the game too, but they can't run rooms: put your Render server in `servers.js` if you use them.

## What's where

| File | What it does |
|---|---|
| `src/locomotion.js` | The gorilla movement, ported from Gilla WebXR, plus walking for PC and phones |
| `src/forest.js` | Map 1: ground, trees, the eight places a lantern can be |
| `src/maps.js` | The list of maps, in order. The clouds are always last |
| `src/school.js` | Map 2: the floor plan, the rooms, and every place a number can be |
| `src/numbers.js` | Map 2's rules: picking the numbers, and how Noel looks for you |
| `src/bee.js` | Map 3's rules, the blackboard, the candles and the keys. How many words and candles are at the top |
| `src/wordlist.js` | The hundred words and their clues. After adding one, run `node tools/make-words.mjs` so he can say it |
| `src/clouds.js` | Map 4: the islands, stairs and everything on them, and the strawberries |
| `src/playground.js` | The playground in the clouds |
| `src/noel.js`, `src/angel.js` | Noel, and the one in the clouds: how they're built and how they move |
| `src/game.js` | The rules: hunts, jump scares, notes, the ending. Timings and speeds are here |
| `src/heaven.js` | Map 4's rules. How many strawberries and how long he waits are at the top |
| `src/ape.js` | The players: body, three-fingered hands, faces, skins |
| `src/friends.js`, `server/host.js` | Rooms: who's there, where they are, and whose game decides what Noel does |
| `src/voice.js`, `src/voice-worklet.js` | Talking, and remembering the last five seconds |
| `src/things.js` | Your arms, lanterns, notes, snow |
| `src/gfx.js` | Textures and the light: the sun, shadows, haze, and what turns the world grey or red |
| `src/sky.js` | Paints the sunrise, the glare, and the eyes |
| `src/audio.js`, `audio/` | Sound. `node tools/make-sounds.mjs` makes every file again from scratch |

Add `?debug` to the address to get `NOEL` in the browser console: `NOEL.game.scare('Lunge')`
(or `Drop`, `Behind`, `Runner`, `Blackout`, `Bang`, `Mimic`, `Peek`, `Steps`) sets one off, and `NOEL.game.tell('spot', { x: 0, z: 10 })` starts a hunt.
In the school, `NOEL.game.lv.digits.forEach(d => NOEL.game.lv.take(d))` finds all seven. At the spelling bee, `NOEL.game.bee.text` is the word. In the clouds, `NOEL.game.heaven.end = 0` makes him mad. `NOEL.game.scare('Rush')` plays the fast one.

Everything in the game is drawn or synthesised by its own code. Libraries: [three.js](https://threejs.org) and
[three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (both MIT). Fonts: Special Elite and Reenie Beanie.
The tune is "The First Noel" (traditional).
