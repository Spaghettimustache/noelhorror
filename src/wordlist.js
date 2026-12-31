// ===== The spelling bee's words: fifty easy ones, then fifty hard ones. Each has a clue, for anybody who can't hear him properly.
// (A new word needs its sound too: add it here, then run  node tools/make-words.mjs)
export const EASY = [
  ['mirror', 'you see yourself in it'], ['candle', 'wax, with a little flame on top'], ['ghost', 'somebody who is dead and still here'], ['witch', 'she has a broom and a black hat'], ['spider', 'eight legs and a web'],
  ['pumpkin', 'orange, with a face cut into it'], ['monster', 'it lives under your bed'], ['window', 'glass in a wall. he looks in'], ['school', 'where you are right now'], ['forest', 'a lot of trees'],
  ['teacher', 'the one at the front of the class'], ['pencil', 'you write with it and sharpen it'], ['winter', 'the coldest part of the year'], ['angel', 'it has wings and it lives in the clouds'], ['shadow', 'it follows you when the sun is out'],
  ['zombie', 'dead, slow, and wants your brain'], ['banana', 'a long yellow fruit'], ['orange', 'a fruit and a color'], ['rabbit', 'long ears, and it hops'], ['kitten', 'a baby cat'],
  ['garden', 'where the flowers grow'], ['dragon', 'it has wings and breathes fire'], ['castle', 'where a king lives'], ['pirate', 'he sails a ship and steals gold'], ['rocket', 'it flies to the moon'],
  ['basket', 'you carry a picnic in it'], ['button', 'it holds your shirt shut'], ['blanket', 'you hide under it at night'], ['pillow', 'your head goes on it in bed'], ['ladder', 'you climb it, one step at a time'],
  ['hammer', 'it hits nails'], ['bottle', 'you drink water out of it'], ['cookie', 'you leave one out for Santa'], ['cheese', 'mice love it'], ['apple', 'a red fruit for the teacher'],
  ['pizza', 'round, and cut into slices'], ['monkey', 'it swings in trees and has a tail'], ['gorilla', 'you are one'], ['turtle', 'slow, with a shell'], ['penguin', 'a bird that swims and cannot fly'],
  ['music', 'songs are made of it'], ['ticket', 'you need one to get on the train'], ['table', 'you eat your dinner at it'], ['clock', 'it tells the time. tick tock'], ['doctor', 'you go there when you are sick'],
  ['summer', 'the hottest part of the year'], ['yellow', 'the color of the sun'], ['purple', 'red mixed with blue'], ['jacket', 'you wear it when it is cold'], ['finger', 'you have ten. count them'],
];
export const HARD = [
  ['skeleton', 'all of your bones'], ['chandelier', 'a fancy light that hangs from the ceiling'], ['scissors', 'two blades. they cut paper'], ['nightmare', 'a very bad dream'], ['graveyard', 'full of stones with names on'],
  ['cemetery', 'where the dead are buried'], ['mysterious', 'strange, and nobody knows why'], ['whisper', 'to talk very, very quietly'], ['library', 'full of books. be quiet in there'], ['calendar', 'it shows all the days of the year'],
  ['necessary', 'you really need it'], ['separate', 'apart, not together'], ['definitely', 'for sure, a hundred percent'], ['embarrass', 'to make somebody go red in the face'], ['rhythm', 'the beat in a song'],
  ['restaurant', 'you pay to eat there'], ['beautiful', 'very, very pretty'], ['chocolate', 'brown, sweet, and it melts'], ['dinosaur', 'they all died a long time ago'], ['crocodile', 'long jaws, and it waits in the river'],
  ['telescope', 'you look at the stars with it'], ['umbrella', 'it keeps the rain off you'], ['lightning', 'the bright flash in a storm'], ['vampire', 'he drinks blood and hates garlic'], ['werewolf', 'a man, until the moon is full'],
  ['hospital', 'where they take you when you are hurt'], ['ambulance', 'it comes fast, with a siren'], ['emergency', 'when you need help right now'], ['temperature', 'how hot or cold it is'], ['vacuum', 'it sucks up the dust'],
  ['sandwich', 'two pieces of bread with something in between'], ['knife', 'sharp. it cuts your food'], ['island', 'land with water all the way round'], ['tomorrow', 'the day after today'], ['wednesday', 'the day in the middle of the week'],
  ['february', 'the shortest month'], ['surprise', 'you did not see it coming'], ['strawberry', 'a red fruit with seeds on the outside'], ['mosquito', 'a tiny fly that bites you'], ['broccoli', 'a vegetable like a little green tree'],
  ['spaghetti', 'long thin pasta'], ['silhouette', 'only the dark shape of somebody'], ['disappear', 'to be gone, all of a sudden'], ['exaggerate', 'to say it was bigger than it was'], ['catastrophe', 'a very big disaster'],
  ['labyrinth', 'a maze you may never get out of'], ['parachute', 'you jump out of a plane with it'], ['caterpillar', 'it turns into a butterfly'], ['photograph', 'a picture you take with a camera'], ['alphabet', 'A to Z'],
];
export const WORDS = [...EASY, ...HARD];
