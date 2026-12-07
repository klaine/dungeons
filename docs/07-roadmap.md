# 7. Where it goes next

Asked (4 December 2026): "create a roadmap plan for where to take the game next".

Document 3 records what was asked for and built, item by item, and document 6 the world and the six steps by which it is to
become the game. This one looks forward: what to do next, in what order, why in that order, and what has to be decided on the way.
It is a plan, not a record. When a stage is begun or done, say so here in a line; what was built is recorded in document 3 or 6 as
it always has been.

## Where it stands

- **Four kinds of place**, each generated whole and drawn closely: a castle over its village at the head of a valley, an island, a
  harbour town with its cathedral (or, two in five, a city laid out as watabou's are), and a hospice on a mountain top. Each has its
  house and its game: locks and keys, a lever and portcullis, a secret chamber, a goal, and a solver that proves it can be won.
- **A world**, six kilometres by ten, its land lifted and worn by its rivers, in which up to four of each kind are found and joined by
  roads, tracks, paths and ferries. The walk page streams its land in at a metre, builds each place into it as the walker comes, and
  plays that place's game there. Steps 1 to 4 of *The world as the game* (document 6) are done; 5 and 6 are not.
- **Caves** in the world's hillsides with dungeons behind them, in pairs joined by the deeps, brought from the downhill game: no foes,
  no loot, on no map, and no check without a browser.
- **Figures and horses** that walk, run, sit, lie down, climb, ride and ski, in the labs and in *Grand Horse Mountain*; in neither the
  game nor the world.
- **Labs** for materials, buildings and figures, a gallery, maps and exports, all working.

What holds it back:

- **It is not yet one game.** The front page still builds one place at a time; the world is a second page. Each place's game is its
  own: nothing found in one place matters in another, and nothing the walker does is kept past a reload.
- **It is heavy.** On the M2 Pro laptop a frame on the walk page took 31 to 56 milliseconds (some 18 to 30 frames a second), 32 of them
  the picture's own steps with nothing in the scene; two places standing took the page's process to 3.4 gigabytes; a place is built
  whole, 3 to 10 million triangles, from 1.5 kilometres off. The floor document 3 assumes is 60 frames a second on a mid-range laptop.
  Nothing has been tried on an iPad since the cliffs went in, and the WebGL 2 fallback has never been timed.
- **Work in flight.** This branch is twelve commits ahead of the default branch (villages and towns grown, cities, the lighter frames,
  the castle's doors, the caves and the deeps), and eleven of them are not pushed, so none of it is published. The last whole run of
  `npm run check` (document 6, step 4) failed two mountain tops (`peak-check-48`, `-49`) and three towns (`town-check-18`, `-22`, `-24`),
  and `tools/buildingLab.ts 300` one classical building and two canal houses; the towns have changed since and have only been checked
  in smaller runs. The browser checks (`tools/browser/*.cjs`) could not be run in recent work: playwright is not installed.
- **Sound has never been heard.** Its levels are set from numbers.

## The order, and why

Make the world the one game first, and light enough to be that (in that order, as asked on 4 December 2026: the world was to be
made light before it became the front page, but the person does not want the walk page kept apart, so it is folded in first); then
give the walker a reason to cross it; then bring in the people and the horse that are already made; deepen the places and look for
wonder after. Each stage leaves the game, the world's pages and the labs working, as the steps in document 6 have, and each brings a
check that runs without a browser.

| Stage | What | Size | Done when |
|---|---|---|---|
| **0** | Land what is in flight | small | The default branch holds everything, every check passes, the caves are on the map |
| **1** | The world the default | medium | The published page opens on a quay of the world; every kind of place can be reached and played; a reload loses nothing |
| **2** | Light enough to open on | medium | 60 frames on the ways and 30 in a town on the M2 Pro at medium; under 2 gigabytes with a place standing; it plays on an iPad at low |
| **3** | A reason to cross the world | large | On ten worlds the end is reached only through three places or more, in an order the world sets, with a shortcut found on the way; the world's solver passes a thousand worlds |
| **4** | People and the horse in the world | medium | The horse is ridden from the harbour to a castle's gate; every place has people going about it, none through a wall |
| **5** | Places that fit, and more of them | ongoing | The *Second seed* and *Approach* tests pass on most places, walked |
| **6** | Wonder | ongoing | The *"Wait, what?"* and *Postcard* tests pass on most worlds, walked |

### Stage 0. Land what is in flight

- Push this branch and merge it into the default branch, so the caves, the deeps and the grown villages and cities are published.
- Run `npm run check` whole and `tools/buildingLab.ts 300`, and mend what fails, so that a new failure stands out.
- Install playwright as a development dependency, so that `play.cjs`, `houses.cjs`, `crew.cjs` and the rest run again.
- The caves: a check without a browser (each cave's dungeon and its deeps walked by the body, as `tools/places.ts` walks a place);
  the deeps built in a worker, not on the page's own thread, where they stall the walker for a second; the caves and the deeps drawn
  on the world's ink map and on the place's plan; the frame timed at a cave.
- Listen to the sound once, in the game and on the walk page. Only the person can.
- Look through the stale branches on the remote (`great-albattani`, `inspiring-einstein`, `tender-darwin`, a few commits each) and
  delete those whose work is already here or in klaine/horsemountain, when asked.

*Done* (4 December 2026), but for the sound, which only the person can hear, and the stale branches, not yet asked about. Merged into
the default branch and published. `npm run check` passes (the valleys and islands in the whole run, the towns and mountain tops run
again by kind after the mends): the two mountain tops' gallery way eased at the grade it needs over the top, the town's house in the
sea from a wharf dug past its end, the town's house in the waterfront from a block whose front crossed it (document 3, item 95);
`tools/buildingLab.ts 300` passes (two trees whose outer limbs went under the ground). Playwright is a development dependency. The caves: `tools/caves.ts` walks every cave and the deeps of four worlds; the deeps are made a step at a time
on the page's thread, not in a worker (document 6, *Made over frames*, says why); the caves and the deeps are on the ink map and the
plan; a frame at a cave's camp takes about what one at a place's door does, and a quarter of that in the dungeon. What is left of
their cost is listed under stage 2.

### Stage 1. The world the default

Step 6 of *The world as the game*, with the part of step 5 that shows most. Asked (4 December 2026): "I dont want the "walk page" be
something separate", and, told what each has that the other has not, "Yes, after stage 0". The walk page plays a place no
differently; what it adds is the world between the places and the ways about it: the land streamed in all round, places built as
they are come to and remembered when left, the ways ridden and the ferry, the caves and the deeps, weather eased from place to place,
the finer ground, its own touch controls. The game has what the walk page lacks: the opening card, the weather and hour menu, the end
of a run with *Another place*, the keys `L`, `H`, `F`, `G` and `B`, the exports, a place outside any world and the gallery, the
browser checks that walk every doorway and play a place through, and lakes and the mountain's sea of cloud.

- `index.html` opens on the world; `?place=`, the gallery and the labs keep the single places for making and checking them.
- Until stage 2 is done, a bound on memory: on a smaller machine one place built whole at a time, not two.
- The browser checks (`play.cjs`, `roam.cjs` and the rest) able to play a place where it stands in the world.
- The opening card chooses a world (or takes one from the seed) and says where the walker stands; while the first place is built, the
  land is already there to look at.
- **Progress kept** in the browser for each world: where the walker stands, the places reached, the keys held, doors opened, levers
  thrown, finds and secrets. A place's game already goes on where it was left when it is built again; this keeps it across a reload.
  `worldStore.ts` already keeps the world itself.
- **The world's lakes and rivers drawn.** The most visible gap between places: a lake at sea level is bare shore now.
- The game's menu for the weather and the hour on the world's page, which now takes them only from the address.
- The README and `how-it-works.html` changed to open on the world.
- Left for stage 5: how much sky each point of the land sees, and the crags near the walker carved.

*Done on its branch* (4 December 2026), not yet published: `index.html` opens on the world, at a harbour town's quay the first
time; one place alone is `place.html`; the card, the bound on memory, what is kept across a reload, the weather menu, the lakes and
rivers, and the play-through in the world (`worldplay.cjs`) are in; a harbour town, an island, a valley head and a mountain top of
`w2` are each played through where they stand. Document 6, step 6, says how, and document 3, item 96, what was checked. In the app's
own browser the page crashed with two valley heads of ten million triangles standing: stage 2 is not to wait.

### Stage 2. Light enough to open on

It was to come before the world became the front page, since the front page is what anyone opens, on whatever they have, and two
places standing fill a modest laptop's memory. It comes straight after instead (asked, 4 December 2026), so until it is done the
published page asks more of a machine than one place did.

- **Places from afar as shells.** A place built twice in the worker: first coarse, when it comes within reach (its land, its
  buildings' walls and roofs with no rooms, glazing or furniture, its trees as the far land's cards); whole only within some
  400 metres, and the whole let go of again at 600. Now the whole is built from 1.5 kilometres off. The game already leaves out what is
  slight from 60 metres and the rooms from 50; this carries the same idea a step further out.
- **The picture's own 32 milliseconds** divided among its steps (the clouds, the air, the hollows, the smoothing over frames, the
  glow, the pictures from the sun) and each made cheaper at the lower levels of detail. The level chosen by the machine the first time
  the page opens, and remembered.
- **Memory.** The bake's six workers sharing one copy of the house rather than holding six; a place's solid part and its tree of
  bounds (130 megabytes for a valley head, 320 for Halhaven) made smaller; a budget the page keeps to: two places whole, the rest
  shells.
- **Rock by distance.** Cliffs, boulders and rubble in tiers, as grass and leaves already are (document 3, *Left to do*).
- **Timed** on the WebGL 2 fallback, on a laptop of 8 gigabytes with the processor's own graphics, and on an iPad, at the same points
  each time: Halhaven's quay, Strath Norith's gate, Elith Fell's door, a cave.
- **The caves' long frames** (document 6, *Made over frames*): building a cave, 100 to 230 milliseconds; laying one, 100 to 150;
  planning a pair's deeps, 80 to 125; the deeps' heaviest steps, 50 to 75. Built in the worker that builds places, or cut finer.

### Stage 3. A reason to cross the world

The places each have a game; the world has none. What document 1 asks of a house (loops, locks and keys, a shortcut back to a known
place, a question carried, a reason to prefer one way at a fork) holds as well for a world, and the generator and the solver already
think in those terms. The world is a house whose rooms are places and whose passages are ways.

- **A premise for the world:** what happened here, in one sentence that tells it from the last five worlds (the *Sentence* test). The
  places' goals are drawn from it: each sanctum's chest holds a part of the answer, not the end.
- **Locks between places.** Some ways shut at first: a ferry that sails once the harbour master's seal is found, a pass under snow
  until the hospice's bell is rung, a castle's postern barred from within, the far door of a pair of caves opened only from the deeps
  behind it (a shortcut home, the *Return* test). The world laid out with them as a house is, and the solver run over the world as it
  is over a house: every world winnable from its start, each place still winnable alone.
- **Things that point elsewhere:** something in each place that names another (a scrap of map, a carving, a name on a tomb), so that
  the walker always carries a question (the *Question* test) and has a reason to choose one way over another (the *Fork* test). Drawn
  from the site documents, not written by hand.
- **The end:** the world's own goal, and an end of the run that says how much was found and how long it took.
- **A check without a browser:** the world's solver over a thousand worlds, and the body walked over one world's whole route.

Whether foes come with this is the first decision below.

### Stage 4. People and the horse in the world

The figures and the horse are finished work waiting in the labs.

- **The horse:** met at the first town and ridden on the ways, its gaits by the ground and the speed asked (`steed.ts`), in place of
  the gliding along a way that `R` does now; the gliding kept as a quicker way along ways already ridden.
- **People in the places:** a few in each, going about it: villagers in the square and the lanes, a priest in the cathedral, fishermen
  on the jetty, a monk at the hospice, finding their way with `nav.ts`, sitting on its benches, going in at doors; let go of with
  their place. They can carry stage 3's pointers, if words are wanted.
- **Checked** as `crew.cjs` checks the lab: every figure gets round, in and up, and none stands in a wall.

### Stage 5. Places that fit, and more of them

Taken up as wanted, between and after the stages above.

- **Places laid out from the land found** (document 6, *Places that fit the land*): the landing in the cove the coast has, the way up
  the ridge the land has, outbuildings where there is room.
- **The house:** plans that are not rectangles; the mission as a grammar rather than a few fixed plans (milestone 3); biomes as data
  and zones within a place (milestone 4); the castle's dungeon furnished as one; the brick and canal houses furnished.
- **A wild place** (milestone 5): a ruin in a wood with a delve beneath, walked end to end. It is the one milestone test not yet met.
- **Dungeons deeper:** every dungeon now lies at the least depth behind a tunnel of some fifteen metres; let them go down under the
  hills, on more than one level.
- **Things seen far off** (item 18): towers, ruins, a castle on the hills, here the world's own and reachable.
- **The rest of step 5:** the sky each point of the land sees, for the land no bake reaches; the crags near the walker carved.

### Stage 6. Wonder

Milestone 7, at the scale of a world.

- **A set piece in each world** that it is remembered by, drawn from what its land offers: a drowned village at low water, a bridge
  across a gorge, a great hall under the mountain.
- **Puzzles beyond keys and levers:** a cistern let out to open a way, a counterweight, light through a window at an hour, the hour
  itself as a lock.
- **Surprises spent sparingly:** a few breaks in the pattern in each world, far apart.

### Not now

- Assets beyond what is there (milestone 9: the illustrated map, vector maps, an example in a game engine). Kept working, not
  extended, unless using the places outside the game comes back.
- Multiplayer and character progression, which document 3 left out of scope.
- Phones, unless the hardware floor is changed.

## Decisions to make on the way

Document 3's *Still open*, asked again with the world in mind. Each has a default this plan assumes.

1. **What the game is.** Default: exploring and solving across the world (stage 3), with no foes. The other way is to bring
   *Grand Horse Mountain*'s foes and loot, which wants a fight, health, and room for it in the places (arenas, cover), and changes how
   they are laid out. Recommended: build stage 3 without foes; if they are wanted, try them first in the deeps alone, where the downhill
   game has them and the space is made for them.
2. **Camera.** Default: first person, with flying. With the figures and the horse to hand: first person on foot, from behind and
   above on horseback?
3. **Hardware floor.** Default: 60 frames on a mid-range laptop, a lower level for the processor's own graphics, no phones. Is an
   iPad to be held to?
4. **How large a world.** Six by ten kilometres with up to four of each kind, some sixteen places: hours of play. Larger is more of
   the same; smaller and closer may play better.
5. **Words.** Authored narrative text is out of scope. Stage 3's pointers need a few words, made from the site documents (names, what
   is where). Is that enough?
6. **Grand Horse Mountain.** It stays its own game, with its sixteen shared files carried over by hand; or the world's winter run
   becomes something to do in the world, on the mountain it was found on.

## How each stage is checked

- A check without a browser for whatever a stage adds, as the world's steps brought `tools/body.ts` and `tools/places.ts`, with its
  numbers in document 3 or 6.
- Frames timed after each stage on the same machine at the same points, so that a stage that costs shows.
- Each stage judged by walking it, against the tests in document 1, by the person who asked for it.
