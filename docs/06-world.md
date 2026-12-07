# 6. The world

A world is one stretch of country, six kilometres east and west by ten from the sea to the hills (its
size is a setting: `?size=8x8` on the world page, `SIZE=8x8` before `tools/world.ts`), in which every
kind of place is found rather than drawn, as many as the land holds up to four of each: islands in its sea, valley heads in its upland, mountain tops in its
range, and later other kinds in its low country. Its mountains stand up to 800 metres. Each
place keeps its own detailed land, made when someone goes there; the world is what lies between
them and round about them, and what is seen from them.

This document says what a world holds, how it is made, what has been measured, and the plan for
joining the places to it, with the land streamed in at a metre where it is walked.

## What was asked

The notes, as given:

- "Would it be possible to generate such terrains that the same 'world iteration' could contain areas for all locations? each separately of course then having the detailed close area"
- "so we would need to generate a 'world' height map which would contain: islands; coast; placeholder for forest / farmlands / plains?; valley; mountain tops"
- "Yes proceed! and write a plan as well. I will want also ink map of the world as a deliverable showing the spots for each and imaginary roads(?) or paths(?)"
- "would prefer orientation of having the ocean and islands in south and mountains in the north"
- "how could we have a large bay on the world map extending inland and having possibly fjord coasts also?"
- "would some kind of mesh optimization be good to have for the terrain? more triangles where there is detail and combine into larger triangles where there is little detail?"
- "could we have mesh optimization AND way smaller total world size, lets say 8km x 8 km with 4 locations of each type? 8000x8000 1 pixel per meter?"
- "maybe the overall scale would have to come down, from 1.5-2km tall mountains to 400-600m tall? ... no need to make all at once ... some kind of streaming / adaptive detail"
- "would 6x10 rectangular instead of 8x8 straight square be better?", then "ok target default 6x10 and do the 1 m streaming"

The answer given before starting: yes. Valleys and islands were already found, not drawn: each in
a frame of its own made by noise and worn (`highlands.ts`, `archipelago.ts`), drawn from a pool of
such frames. Only the mountain top was the other way round, its top drawn first and the country made
round it (`mountain.ts`); but that country is already made as a world needs to be, coarse and then
finer near the mountain. What was missing was one land holding them all.

The first world was forty-eight kilometres square, with mountains of two kilometres and twelve places
of each kind. It was brought down to eight kilometres and hills of four to six hundred metres, as
asked, so that its land can be had at a metre where it is walked (below); then made six kilometres by
ten, the long way from the sea to the hills, so that each zone has more depth (the range most, which
had been the tightest fit: 3.2 kilometres, not 2.6) and the world is a journey from the islands up to
the summits.

## What a world holds

All in `src/core/world.ts`, decided from the world's seed alone; nothing in it depends on which
place asks for it.

- **The plan** (`planWorld`): inland is north, turned up to 17 degrees either way, so the sea and its
  islands lie to the south and the hills to the north; where the coast lies (some 800 metres of open
  sea, then a shelf 1.7 to 2.3 kilometres broad); how broad the low country (0.6 to 1.8 kilometres)
  and the upland (2.4 to 3.2) are, the range taking the rest, some 3.2 (these for a world ten kilometres
  deep; for another, in proportion); and where a great bay comes in. Nothing else is planned: no peak,
  no island, no place.
- **The zones.** Going inland: open sea; a shelf; the coast; the low country; the upland; the range.
  Every point belongs to each zone in a share (`zonesAt`), the shares adding to one and blending over a
  few hundred metres where zones meet. The boundaries wander: the coast in bays and headlands a kilometre
  or two across, the foot of the upland so far that in places it comes down to the sea. The zones say
  only how fast the ground rises there and how far the sea has come up over it.
- **The land: lifted, and worn by its rivers** ("yes lets fix how the land is made"). The land is made
  as land is made: on a lattice of 24 metres (251 points by 417), the ground is lifted, at a rate each
  zone sets, and worn by the river through each point in proportion to the ground draining through it
  and the fall to the next point down (the stream power law), over some seven million years in steps of
  fifty thousand (`liftAndErode` in `terrain.ts`, solved as Braun and Willett showed, from the outlets
  upward, so that a step may be long; Cordonnier and others made land this way in 2016). The rivers end
  in the open sea beyond the shelf. Between them the slopes creep down. Each point's water goes to a
  neighbour downhill chosen afresh each step, the steeper the likelier (always the steepest, the water ran
  only along the lattice's eight ways and the ridges came out squared to them); a river wears only where
  two and a half hectares or more drain through, and above that it is hillside, which only creeps (wearing
  every point, the hillsides were cut into combs of gullies). Then every height is brought in proportion
  so that the highest three points in a thousand stand at 650 metres; and then the mountains are raised,
  the ground over 250 metres the more the higher it stands (as the cube of the square root of its height
  over that), until the highest summit stands at 800, so that the coast, the low country and the fells
  stay as they were and only the mountains rise higher over them ("should the maximum mountain height be
  scaled to around 800m for more dramatic looks?"; raising every height alike, tried, made the fells a
  quarter steeper and rockier and moved the places found).

  | Zone | How fast it rises | What comes of it |
  |---|---|---|
  | Range | 0.6 to 1.6 millimetres a year, more in some stretches, so its mountains stand in massifs | branching valleys and sharp ridges; summits 650 to 800 m, the highest at 800, the floors of its valleys 100 to 250 |
  | Upland | about 0.3, uneven | fells cut by the range's rivers and their own; tops 250 to 400 |
  | Low country | about 0.07 | gentle ground the rivers cross, 0 to 80 m |
  | Shelf | 0.03, and more in patches at two sizes, some 700 and 260 metres across | the patches rise into hills, which the sea leaves as an archipelago, islands of every size |
  | The bay | an eighth as fast as about it, and the shelf in front of its mouth not at all | low ground running far inland for the sea to come into, open to the sea |

  Then the sea comes up over it (`drownAt`): nothing inland of the coast, 35 metres over the shelf, more
  beyond it, 30 more over the bay; so the shore is where the land's own shape meets the sea: valleys
  drowned into inlets, spurs left as headlands, hills as islands. Then, on the world's lattice of 8 metres,
  detail finer than the land at 24 holds, next to nothing on level ground (on a valley's floor, more of it
  dammed the floor with sills into lakes one after another) and some metres on the steep; worn by water
  drops and frost as before. What this took the place of: zones each with a land of noise, two families of
  drawn valley lines, a bay sunk as a hollow, fjords cut down the lines, and planned peaks, islands and
  summits. The great peaks are now found: a map names the three highest summits, each the highest ground
  within a kilometre.
- **Only found places.** Every place is found in the land as the land came out; none is planned
  ("no planned locations, only found! if only two locations are found for island or other type, then
  be it"; then "if the great peaks are planned, remove them").
- **Worn** by water drops and frost on the lattice of 8 metres (751 points by 1,251), as every other land
  is (`terrain.ts`), the floor of the sea spared, and nothing built up more than six metres. Its shape
  from before the drops is kept too.
- **Water.** The sea is whatever lies below its level joined to the world's edge. Then the water is
  followed: hollows are filled to where they would spill, each point drains to its steepest neighbour
  downhill, and what drains through each point is counted (`drain`). A hollow deeper than four metres
  keeps its water as a loch; a shallower one has an outlet cut from its lowest point out through where
  it would spill, as a river cuts through a low sill (`breach`). Rivers are drawn from where forty hectares drain through a
  point, down to the sea.
- **Cover**: what lies at each point, from its height, its slope, how wet it is and its zone:
  sea, lake, shore, marsh, fields, pasture, forest, heath, rock or snow (`COVER`). Fields on gentle low
  ground; woods on slopes and in patches, thinning up the upland, whose higher ground is heath with the
  woods down in its glens; heath above the trees (the treeline wanders about 300 metres); rock where it
  is steep or high; snow lying late only on the highest summits.
- **Tiles**: a finer lattice, 5 metres (as the islands' and the valleys' own frames are), in tiles
  2.4 kilometres square on a fixed grid, a tile every two kilometres (three by five), each reaching 200
  metres over its neighbours (`worldTile`). A tile is the world's land as worn, with detail laid on finer
  than 8 metres holds (more on the steep); worn again at its own scale; and drained. Because the grid is the world's, a tile's land is the same whichever place asks.
- **Places**, looked for where their kind of land is, four hundred metres in from the world's edge at
  least; each list best first, up to four of each kept, the search stopping when it has them, and
  however few it has when the land is searched through. A place asks the land for ground a house can
  stand on and a way to it, not for a shape; and its house's ground is fitted to the land found
  (`fit.ts`, below):
  - *Islands*: every island the land made (land standing out of the sea, apart from the mainland and
    the world's edge, on the world's own lattice, so none is lost where it crosses a tile's edge) of
    six hectares or more and no more than twenty-five, whatever its shape (three was the least, until one of three or four, a hundred metres from its middle to its furthest shore, had no room for any house and a cove); on each, the house where its ground fits best,
    well in from the cliffs, a little up from the sea, facing its landing; the landing the nearest shore
    gentle enough to come ashore and walk up (rising no more than four in ten), or the gentlest if none
    is. One house to an island. (Before, an island had to be of a size, near round, with a shoulder at a
    set height, level within twelve metres; few were.) (Twenty-five hectares at most since the game
    builds on them: it builds an island whole, its cliffs all round and what grows over all of it, and
    the cost grows faster than the land; one of 55 hectares made six and a half million triangles of
    rock and took eight minutes. Of six worlds, `w2` now holds two islands, `w4` one, the rest none.)
  - *Valley heads*: in the tiles of the upland, by the valleys' own search (`findValleys`) on the
    tile's drainage, their ground fitted there; turned down if more than three metres of earth would
    have to move on average. No two within seven hundred metres.
  - *Mountain tops*: on the world's lattice, in the range: a summit with nothing higher within 300
    metres, standing alone over the cloud (nothing higher joined to it above a level forty metres under
    its top, within 1.2 kilometres), 180 metres or more over the valleys a kilometre off, with a ridge
    down from it that a way could come up (falling steadily for 450 metres along a crest, the ground
    lower on both hands); and the hospice's ground on a shoulder of that ridge, 40 to 320 metres along it
    from the summit, its front turned down the ridge, where it fits best and stands some fifty metres or
    more under the summit (the flattest ground is on the summit's own dome, a few metres under it, and a
    hospice there had hardly a summit to climb to; taken still where nothing lower will do).
  - *Coastal towns* (asked: "Include the coastal towns also"; then "That doesnt seem to be the proper
    coastal town format we developed in another session earlier"): where on the mainland's shore (the land
    joined over dry ground to the world's northern edge, so not an island's) the harbour town (`town.ts`)
    would stand, judged by the town's own search (`findTowns` in `coastland.ts`) on the world's lattice of
    eight metres, for a house of middling size: open water before the quay, a quay's line neither high nor
    drowned, low ground behind rising gently for the square and its streets, the house's ground a few metres
    over the square, country rising behind; better with a headland beside it and land on either hand, so
    that the harbour lies in a bay. Seven hundred metres in from the world's edges and nine hundred apart;
    recorded as the town's search found it (`WorldPlace.town`), `x` and `z` the middle of its quay. Named as
    harbours are. Every world tried has four. (They were first sought where a stream came down to the
    shore, and built as a valley whose foot was the shore, since the harbour town, made at the same time on
    another branch, was not yet in this one.)
- **Grounds fitted to the land** (`fit.ts`; asked: "locations need to be adaptable, best found location
  can be then slightly flattened or smoothed in places for a town or other needs if must, but terraced
  adaptations are good also"). A house's ground, 46 metres across by 62 deep, is made level where the
  land is near level, and terraced where it slopes: one, two or three level steps down its depth, each at
  the middle height of the land under it (which moves the least earth), no step higher than three metres,
  a terrace more counted as worth half a metre of earth moved. Round it the land is eased back into its
  own shape over a bank half again as broad as it is high (six metres at least), so nothing stands as a
  cliff. Each ground is made on the land in the squares at a metre (after their wear; each point's height
  a function of where it lies alone, so neighbouring squares still meet), and drawn on the ink map to
  scale, with its terraces and, on an island, the dotted way up from the landing.
- **Towns**, as placeholders for what the low country will one day hold: a harbour at a river's
  mouth, the nearer the islands the better; up to two market towns on rivers in the low country; up to
  eight villages by water on fields and pasture.
- **Ways**: roads joining the towns by the shortest set of links; tracks from the villages and the
  valley heads to the nearest way; paths up each mountain top's ridge and from its foot to the nearest
  way; ferries from the harbour to each island, round the land. Each laid over the land as a walker or
  a cart would: round a hill rather than over it, along a slope rather than up it, across a river
  where it must, onto a way already made where one goes the right way.
- **Names** (`names.ts`): the world, its sea, its bay, its upland and its range, the great peaks, every
  town, every place. Each drawn from a stream of its own keyed by what it names and where it is, to fifty
  metres, so that a place keeps its name whatever else the world finds or loses (drawn one after another,
  as they first were, every name after a place gained or lost was another).

## The ink map

`world.html` makes a world in a worker (`src/worldmap/`) and draws it (`src/maps/inkWorld.ts`), in
the hand of the place's own ink map: the coast a firm line with the sea in lines following it; the
relief in hachures, heavier where it is steeper, higher, and turned away from the light, none on the
snow; woods as little trees, fields as strips, heath and marsh by their marks; rivers and lakes; roads
as a pair of lines, tracks single, paths dotted, ferries broken lines over the water; towns as huddles
of buildings. The places of adventure are in red and listed under the map with the key. The names of
the sea, the bay, the upland and the range are lettered across them, each near its zone's middle where
it covers no mark or name. **Relief** shows the same world as shaded relief coloured by cover. A
kilometre's scale; the frame barred every half kilometre. `?world=<seed>` names the world;
`tools/browser/worldmap.cjs` saves both pictures. Over the map, each place found is listed with two
ways to it: **Build a house here** opens the game on it (`?world=<seed>&place=<kind>&n=<k>`), and **Walk
the land** the walk page there; the walk page has a **Build a house here** of its own, for the place its
menu shows; and the game, built on a world's place, has a **World map** link back.

![The ink map of a world](images/world-ink.jpg)

## Measured

Without a browser, in a cloud container with four cores (`npx tsx tools/world.ts`), November 2026,
six kilometres by ten, the land lifted and worn by its rivers: a world builds in 34 to 41 seconds: the
lifting and wearing 7 to 9, the shape on the lattice of 8 metres 1, the wear by drops and frost on it
about 10, following the water 1, the cover 0.5, and eight to ten tiles for islands and valley heads 15 to
17. In the browser (headless) the world page made and drew `w3` in 35. Five worlds (`w0` to `w4`) gave
four valley heads each and four mountain tops each (one gave two before the creep was mended), and
islands 0, 0, 0, 1 and 0: the sea now leaves hills as islands of every size, but most of them a kilometre
and more across, larger than the island's search will take (it wants 200 to 400 metres across and a
shoulder at a set height), which is the next thing (*Where next*). The squares at a metre made from this
land still meet their neighbours exactly (96 shared edges about `w0`'s places).

Then with places that fit the land (islands looked for on the world's own lattice, any shape and size;
grounds fitted): a world in 23 to 32 seconds (fewer tiles are made now); six worlds gave islands 0, 2, 3,
2, 1 and 1, valley heads four each, mountain tops 2, 4, 2, 4, 4 and 3. Of the places of three worlds
(`w1`, `w2`, `w3`), most valley heads stand on one level, moving 0.2 to 1 metre of earth on average; the
hospices on one to three terraces, moving 1 to 2.4; islands on one level, or three terraces down a slope,
moving 0.2 to 0.8, their landings 40 to 190 metres off. The squares at a metre with the grounds made on
them still meet their neighbours exactly (108 shared edges about `w2`'s places).

Before, with the land drawn (zones of noise, drawn valley lines): 20 to 28 seconds; with only found
places, valley heads four each, islands 0 to 2 and mountain tops 0 to 3.

What the time goes on, nine tenths of it: the drops of water that wear the land, a million on the
world's lattice and some quarter of a million on each tile. (Since fewer: a third as many on the world's
lattice and an eighth on a tile. A drop to every point, wearing two points wide, combed every slope of the fells
and mountains into gullies all alike, close together, and a tile combed them again, closer; asked: "the
creases / ripples in the mountains or fells look a bit too frequent and uniform". Fewer and broader, following
the ground more closely, they gather into fewer gullies of different sizes, and a tile only softens what the
world wore; and nothing is built up more than a metre, where a drop running up the far side of a valley's floor
had put down all it carried in a line along it. And then: "the gullies can be deep, but I'd prefer not so
frequent", and "I would also prefer the landscape mountains to be a bit more rugged and sharp than round fell
style". Lifted and worn by its rivers alone, the high ground comes out in round ridges like worms, all alike;
the rivers' valleys made closer, or the creep less, only folded the mountains into an even maze, and sharpening
the land as it was did little. So the high ground is given crests of its own as it is shaped (`crestsAt`):
ridged noise at two sizes, 380 and 150 metres, a hundred and thirty-five metres at the most, nothing below 120
metres and all of it from some 470 up; sharp crests and spurs at no even spacing, as harder and softer rock
would leave them, into which the drops wear fewer gullies. Every world's places moved with the land: `w0`, `w1`
and `w2` still have four valley heads, three or four mountain tops and four coastal towns each, and `w2` three
islands.) What could be done about it: keep a world
once made (in the browser's storage), so only the first visit pays; wear the tiles side by side, a
worker to a core, since each is made alone; fewer drops; or the drops run on the graphics card.

**Land at a metre** (measured on 512-metre squares of a world, about a valley head, an island and a
mountain top, before the world was made smaller): shaping one takes about half a second and wearing it
two, so some two and a half seconds a square. Eight kilometres at a metre is 64 million points, about
250 such squares: ten minutes on one core and 256 megabytes of heights alone; which is why it is to be
streamed and not made at once.

**Meshing land at a metre by its detail** (a hierarchy of right triangles, as Mapbox's Martini makes
them, split only where the ground departs from a triangle by more than a tolerance), against the 524,000
triangles of the full grid on each square:

| Tolerance | Valley | Island | Mountain |
|---|---|---|---|
| 2 cm | 72% | 70% | 89% |
| 5 cm | 54% | 51% | 78% |
| 10 cm | 40% | 35% | 64% |
| 25 cm | 24% | 17% | 39% |

Where the land really has detail at a metre, a mesh true to it saves less than one might hope; the
saving comes from distance, the tolerance growing as the ground lies further off.

What it took to make the land drain, for whoever changes it next: the range made of ridged noise's
crests alone filled its hollows as lakes, 29% of the first world. Valleys made as networks of ridged
noise turned over had floors that rose and fell along their length. Valleys made where smooth noise
crosses its middle had level floors but closed in rings round hills. The great valleys and the straths
are now level lines of the distance along the coast, pushed about by noise too gently to close, in two
families turned apart so that they cross and join; and every lesser network fades out on the floor of
the greater. A count of one world's hollows deeper than 160 metres went from 94 to 3. `breach` cuts
what is left.

## The plan, in steps

Each step is a slice that can be judged on its own. Nothing a site already makes changes until a
world is asked for: a world is a mode, `?world=<seed>`, beside the seeds already seen.

1. **The world, and its map.** *Done*: everything above. The game reads it since step 3.
2. **Land streamed in at a metre, meshed by its detail.** *Done as a test, on a page of its own*
   (below, *The land at a metre*); the game does not use it yet. As planned: the world's land to a metre, made where it
   is wanted and not before: squares of 256 or 512 metres on a fixed grid (so a square is the same
   whoever asks), each made from the 5-metre tile under it as that is made from the world (its fine
   shape, with what the coarser wear did laid on it, worn again at its own scale), drained, and kept
   once made (in the browser's storage, as heights to a centimetre or so). Each square meshed by its
   detail, its tolerance by how far it lies from the player (a couple of centimetres near, a quarter of a
   metre a hundred metres off, more beyond), and meshed again as the player moves; neighbours at
   different tolerances closed by skirts hanging from their edges, or by sharing their edges' points.
   Squares made in workers, a core each, so the page never waits on one. What is planted, the track
   and the wet and bare ground are read from the same squares, so they agree with the mesh. Checks:
   frame time and triangles as the player walks, against the valley's sheet of 1.2 metres; the seams
   seen close; the time a square takes in a worker.
3. **Valleys and islands built from the world.** With `?world=<seed>&place=island&n=3` (or `valley`),
   the site is made on the third island (valley head) of that world, its house still from its own seed,
   its land the streamed squares instead of a pooled frame and its own lattices; the island's sea at
   the world's level. Checks: `tools/island.ts` and `tools/land.ts` with a world, the browser scripts.
   *Done, from the world's tiles of 5 metres rather than the squares at a metre* (below, *Places built in
   the world*).
4. **Mountain tops fitted to the world's summits.** The mountain top's rim, ridge and summits laid on
   the summit found, turned to its ridge, at this country's scale (its cloud forty to sixty metres under
   the top, the valleys three hundred metres under that, not seven hundred); its country the world's.
   *Done, the near way* (below, *Places built in the world*): the top as the game draws it, laid on the
   world's summit, its country the world's. *Then the land's way* (19 November 2026): the top's land the world's,
   the house's ground fitted into it, the ridge and the climb laid on what is there (*Places built in the world*).
5. **One far land, from the world.** From a place, the rest of the world and the land beyond its edge
   (the shape continued, unworn), in place of the three kinds of far sheet each place has now.
6. **The map leads to the places**, and **more kinds of place** where the world has room (the low
   country, the coast). *Done, the map's links and coastal towns* (above).

## The land at a metre

`src/core/stream.ts` makes the land a square at a time: 256 metres on a side, 257 points a side at a
metre, on a fixed grid from the world's north-west corner. A square is the world's tiles of 5 metres
under it, each weighed by how far inside its own lattice the point lies, so that across the strip
where two tiles overlap (each worn alone, and differing there) the land passes from one to the other;
then detail finer than the tiles hold (`detailAt`: knolls and hollows tens of metres across, a metre
or two high where the ground is rough, less where it is gentle, and small unevenness on that); then a
light wear by water and frost at a metre, made over the square and a strip of 24 metres about it, and
faded out over the last 20 metres towards the square's edge. So along its edge a square is the plain
function of the tiles and the detail, which its neighbour shares, and the two meet exactly. Then how
far each point may be left out of a mesh (`errorsOf`: the square cut into right triangles, each split
at the middle of its long side, down to a metre, as Mapbox's Martini makes them).

`src/render/streamMesh.ts` meshes a square true to within a given distance (`meshTriangles`), with
normals from the ground at a metre whatever the mesh keeps, and a skirt six metres deep hanging from
its edge, which fills the slit where a neighbour meshed to another distance keeps other points along
the same edge.

`walk.html` (`src/worldwalk/`) is the page to try it on, not the game: the world made in a worker,
which then makes its tiles as they are asked for; squares made in a few more workers, a core each,
nearest first, within 700 metres of where one stands (`?radius=`); each meshed to a distance chosen
by how far off it lies (2 centimetres within a dozen metres, 5 within thirty, 10, 20, 40, 80 and 160
centimetres at 60, 125, 250, 500 and a thousand), and meshed again, a few a frame, as one moves;
squares let go of beyond a kilometre; beyond them the world's lattice of 8 metres, read every 32, in
blocks of a kilometre with holes where squares are, a metre low. One walks on the squares' heights
(or flies, `V`, rising with Space and sinking with `C`); two menus choose the world (`#w3` after the
address does too) and the place to go to, `P` goes on to the next place, `1` to `4` to the valley heads
and with Shift to the islands; `M` shows the triangles. By touch (`touch.ts`, after the game's own): a
thumb stick wherever the left of the screen is touched, pushed well past its rim to run; looking about by
dragging on the right; buttons to fly, to rise and sink while flying, and to go on to the next place.
`tools/stream.ts` makes squares about each place without a browser and checks that neighbours meet;
`tools/browser/walk.cjs` walks the page to places and keeps pictures.

**Drawn as the game draws** ("2 first": the game's ground, grass and trees on the walk page, to judge the
land as it will look before anything is built on it; `src/worldwalk/dress.ts`). The game's own textures
and materials, made as `main.ts` makes them: each square meshed as the game's turf and rock (a triangle
to rock where it is steep, as the valley's sheet is laid, `squareBuilders`), with the colours and the four
fields the ground material reads, from what the world says lies at each point: pasture the valley's turf;
hay fields paler and yellower; heath brown, the purple of heather in it; marsh wet; the floor of a wood
under litter; the shore bare sand and shingle; bare earth and stones where it grows steep. The far land the
same, laid every 32 metres. Lit by the sky as the game lights what it does not bake, the sun with shadows
over 160 metres about the walker, the game's sky, its air (`Atmosphere`, with haze thinner than a valley's,
since here the eye sees ten kilometres) and its pipeline, the eye adjusting to the picture. What grows:
grass, flowers, ferns and reeds grown about the walker out to 90 metres, in blocks of 32 (as the lab's meadow
is grown: thick in pasture, tall and pale in hay, short and brown or purple on heath, sparse in woods, none
on rock, shingle or water; flowers by kind in drifts of their own that overlap, grass in seed where it stands
long, and bracken in stands on the dry banks of the pasture and the heath, as the game's meadows have them); trees
where the world has woods (`treesIn`: one to a cell of seven metres, close in a wood's heart, with now and then
a second in the cell, and thinning tree by tree towards its edge, from some 200 a hectare in the heart to 70 in
its last ten metres; past the edge single trees in the pasture and on the heath, some 40 a hectare in the first
ten metres out and fewer further, and a few anywhere in the open; how far inside a wood a point lies worked out
once for the whole world from its cover, `woodDepth`; the trees at an edge a little shorter; oak and ash low
down, spruce and pine higher, pine alone near the treeline; the same trees whoever asks), with bramble, bushes
and young trees in a belt along every wood's edge near by. Trees are drawn three ways: whole as the valley's are,
grown more simply (a trunk and its main limbs, with a sixth as many leaf sprays, each larger; asked: "the trees
change too near to very low detail fillers ... there needs to be something between"), and as single painted
cards out to 1.8 kilometres, as the valley's far hillsides have them. Each tree gives way from whole to simple
at a distance of its own between 110 and 150 metres, and from simple to painted between 300 and 360 (`treeLevels`
in `vegetation.ts`), its cards shrinking to nothing where they stand over four metres either way as the next
way's grow from nothing in the same place, and its wood changing once at the middle; every way of a tree reads
the tree's own foot and number (`aTree`, given to its cards and to every point of its wood), so the two ways of
a tree always add up to one tree. Each way's blocks are grown a little past where it is seen, both ways standing
in a block within a band, and the painted cards are made once a square, for every tree in it. The shader is told
which blocks are grown each way (`treeGrownMap`, a texture of the world in blocks of 32 metres): a tree whose
nearer way is not grown yet is drawn the next way out until it is, so that nothing is missing at the start, after
going somewhere at once, or flying fast (in the first try without it, a wood seen from above was bare ground past
the whole trees until its simpler blocks came in), and a block just grown comes in over some 0.6 seconds. (A block of 32
metres used to stand whole or simply, never both, changing whole at once at 120 and 320 metres, a block a frame,
and the painted squares were painted again whenever one of their blocks changed: asked, "the pop in of more
detailed trees is too evident!") `?hour=`, `?season=`, `?haze=`, `?tex=`.
Not yet: water but the sea (lakes and rivers are not drawn), snow, roads on the ground but the route page's
way, the places' houses; nor the game's far material (`makeFarMaterial`), which paints its own woods from the lie
of the land rather than the world's, so the far land here is the near ground's material laid every 32 metres.

**At half a metre** (asked: "add touch controls and maybe a toggle to build with higher 0.5m
resolution?"). The page's box **Half-metre ground** (`?fine`, `?fine=0`; the browser remembers it) splits
each square within 150 metres of the walker into four of 128 metres at half a metre, and lets them go
again beyond 230 (`refineSquare` in `stream.ts`, made in the same workers). The land at a metre has no
detail finer than a metre (the valley tried at 0.8 metres looked as it did at 1.2), so made again at half
a metre it would look the same: the half metre brings its own. A square's heights are drawn out between
its points (Catmull-Rom, each way in turn, reading only points of the square, so along an edge only the
edge); tussocks and stones are laid on (`fineAt`: bumps some two metres across and up to a hand high,
thicker in some patches than others, a function of where a point lies alone); and rills are worn at half
a metre, cutting 35 centimetres at most and filling 20, faded out over the last 12 metres towards the
square's edge. None of it is laid on the houses' grounds (`groundsOpen` in `fit.ts`: none on a ground, all
of it six metres beyond), which are in the square already; laying the grounds a second time moved their
banks by up to 73 centimetres. So finer squares meet each other exactly, and meet a square at a metre to
within the tussocks, which the skirts hide. A split square is drawn only once all four quarters are meshed
(each to its own distance, `squareBuilders` with the spacing given), and the square at a metre is drawn
again before they are let go of, so no hole shows between. Grass and trees wait for the ground they stand
on to be what it will be drawn as, and are grown again when the box is changed.

*Measured*, November 2026, in the cloud container of four cores, on `w2`:

- A square takes 0.32 to 0.41 seconds to make (without a browser; 0.37 to 0.40 in a worker of the
  page). 147 edges shared between neighbouring squares about the twelve places differed by nothing.
- Split into four at half a metre (`tools/stream.ts`, the nine squares about the first place, an
  island): 0.85 to 0.98 seconds a square. The 60 edges the quarters share differed by nothing. From the
  squares at a metre they were made from, at the points both have: 16 centimetres at most along the
  squares' outer edges (the tussocks); inside, 3.7 centimetres on the whole and 40 at most (a rill). Of a
  quarter's full lattice (131,072 triangles over a quarter of the ground), a mesh true to 2 centimetres
  keeps 58%; to 5, 30%; 10, 11%; 20, 3%.
- Of the 131,072 triangles of a square's full lattice, a mesh true to 2 centimetres keeps 84%; to 5,
  68%; 10, 53%; 20, 36%; 40, 19%; 80, 6%; 160, 1%. (More than measured before the detail was laid on:
  the ground at a metre now has a metre's worth of detail in it.)
- In the page (Chromium, headless, drawing in software), the world ready in 22 seconds; then about a
  valley head 33 squares made and meshed in 7 seconds, holding 495,000 triangles, of which 297,000
  were drawn in the view; about an island 33 squares in 8 seconds, 444,000 (360,000 drawn); about a
  mountain top 38 in 13 seconds, 658,000 (441,000 drawn). (A valley's walked ground in the game is
  some 500,000 triangles of turf and scree at 1.2 metres, over a smaller area.) No frame has been timed
  on a graphics card: software drawing says nothing of it. `REAL_GPU=1 node tools/browser/walk.cjs
  <folder> w2 valley1` does it on a machine with one.

Not done: keeping squares once made (the browser's storage); the land beyond the squares is the world's
lattice of 8 metres, which can lie some metres off the tiles' land where they meet, a step the skirts
may not hide far off.

## Places built in the world

Asked: "make the locations adapt and the game work with this kind of world creation". The game builds
its places on a world's when asked (`?world=w2&n=2`, with `place=island` for an island): the world made
in a worker (the walk page's, `worldWorker.ts`) while the surfaces are painted, then the world's tiles of
5 metres about the place, each a second or two (`src/app/worldPlace.ts`); then the site, as it is built
anywhere, on that land. A world once made, and its tiles, are kept in the browser (`worldStore.ts`, the last
three worlds), so that going on to another place of the same world does not make it again; they are kept
under the name of the program's own module, which in a build carries a hash of its code, so a world made by
code since changed is never read back (in development nothing is kept).

The seam was already there: a found valley read its land from an upland made by noise, a found island
from a sea of islands, each through a frame (`terrain`: a point of the land under the house, a turn, the
land's height there). A world is a third such land (`src/core/worldLand.ts`): its tiles where they are
made, each weighed by how far inside its own lattice a point lies, as the squares at a metre weigh them;
the world's lattice of 8 metres for the share of a tile not made, so that it passes from one to the other
without a seam; and beyond the world's edge the world in a mirror laid along it, but the open sea beyond its southern edge. The frame's point and
turn are the world's own coordinates and the place's turn as the world found it (a valley head turned to
run south from the house; an island's house turned to face its landing), and the land is at its own
height: an upland's glens were three tenths of theirs, since its hills stood two hundred metres sheer, but
a world's are its own, and the rest of the world must meet them. A world valley's hills are the world's out
to the far land's last ring, three kilometres off; an island's land across the water is the rest of the
world, its mainland and its other islands.

What the places had to give. An island's coast was read where the land stands three to sixteen metres
over the sea, its core nine metres up: written for islands whose house stands twenty to thirty metres over
the sea. A world's islands are lower (the first of `w2` puts its house eight metres up), and nothing on it
stood high enough to be read as land. The heights are now in proportion to how high the house's ground
stands, against twenty-four metres (`cliffScale` in `island.ts`): a low island has a low coast of rock a
metre to five high, which is what low islands have. A house is still the site's own seed's, so its size is
not the world's; a draft that will not go on the place (its cove will not fit, say) gives way to the next
best draft of the same seed, and if none will, the place says why rather than quietly being made elsewhere.

A mountain top (`place=mountain`) is now the world's land, as the islands and the valley heads are. Until
19 November 2026 the game drew its top whole, an oval plateau with precipices round it, a drawn ridge and a
drawn summit horn, stretched from the house to the world's summit and set down on the world wherever it stood the
higher: a platform out of all proportion to the house, and a seam all round it ("the platform where the 'house' is,
is way too large"; "i want this location to seamlessly fade/blend into the 'real world'"). Now its land is the world's
(`worldTop` in `mountain.ts`): the house's level ground cut and made up to the forecourt's floor where the world found
ground for the hospice, and eased back into the land over a bank half again as broad as it is high, as `fit.ts` eases
a fitted ground; and the summit, its ridges and its flanks as the world has them, with a little finer detail and a
light wearing on the top's own lattice. What the layout leans on is read from that land rather than drawn: the rim is
where the ground reached from the top's middle falls more than ten metres under the forecourt, within a band some
sixty-five metres either side of the line from the house up to the summit; the drops are how far the land falls in the
thirty metres past it; the ridge the way comes up is the way of least effort over the land (`worldDescent`) from the
head of the top to the first ground fifty-five to seventy-five metres under the forecourt and a hundred and sixty metres
off, climbing and steep descents and gullies made dear, so that it keeps to a crest where there is one; and the cloud
lies over where it arrives, some thirty to forty metres under the house. (The ridge the world found, from the summit
through the hospice's ground, seldom falls far below the house: followed, it went into a saddle and up the next
mountain.) The climb to the summit keeps to the land it rises over: of the routes tried, the one whose even grade lies
nearest the land. Left out, as drawn things on land that is not drawn: the cleft across the ridge with its bridge, the
lesser drawn summits, and the needles. The rock is carved only where the land is steep, on the top and its ridge and
twenty-four metres off them; further off it is laid as a sheet. Beyond, the country round about is the world's, read from its
tiles and its lattice directly (read through a lattice of twenty-four metres, as the drawn country is, the nearest
mountains were blurred and rounded); and where the near ground ends, over a band of fifty metres inside its edge, it
breaks up into the far land in patches a couple of metres across, the far land laid under it there (`nearFarCut` in
`siteMaterial.ts`), so that no straight edge shows. No far range is drawn, since the world has its own, and its sea is
the water.

A coastal town (`?world=w2&place=town&n=2`; `place=coast`, as the first links said, is the same) is the
harbour town (`town.ts`), laid on the world's land instead of a coast country of its own: the house on its
terrace at the head of the market square, the harbour with its quay, moles and light, where the player
arrives, the streets and blocks, shacks and storehouses, fields, woods and the outlook, all as a town is
anywhere. Its tiles of five metres are made about the world's spot, and the town's search is run again on
them, within three hundred metres of it, for this house's own square and ground; the best spot there nearest
the world's is taken, or failing any, the world's own (`inWorldSpot` in `town.ts`). Its land is the world's
(`frameAt`: the world's sea is at nought, as the coast country's is), made fine and worn again by the town as
its own country is, and the country seen from it is the world's. Four houses built on `w2`'s four coastal
towns without a browser (`WORLD=w2 npx tsx tools/town.ts 4`) were sound, each laid out in 9 to 18 seconds and
built in 20 to 34, with 44 to 150 timber-framed houses, 4 to 28 classical, and their quays 20 to 230 metres
from the world's spots.

**Worlds by default, places built beforehand, and the world's map in the game.** Asked: "'Worlds' should be now the default
mode"; "Can we show built locations footprint on the ink map also during game? when player is in a location"; and "on the entry
page also add a button that enables the player to prebuild all the found locations for the world. Then switching between them
should be quicker and the ink map could show all the footprints". The game now builds on a world's place unless `?world=none`
asks for a place of its own; with no world named, `w2`'s. In a world each place's house is its own (`placeSeed`: the world's seed
and the place's kind and number), unless a `seed` is given, so that the same place is the same house wherever it is gone to from;
**New place** goes on to the world's next place, of the same kind and then of the next, and the button for another kind passes
over kinds the world has none of. A place's footprint (`footprintOf` in `maps/footprint.ts`) is what was built there, laid where
the place lies in the world by its frame (`siteFrame` in `worldLand.ts`: the forecourt's middle for a valley, the level ground's
for an island or a mountain top, the quay's for a town, over the world's point, turned): the ground it takes (a valley's sides
from the house to the gap, an island's coast, a mountain top's rim; a town's is its streets and buildings), its ways (track and paths, a town's streets,
quay and moles) and what stands on it (the house's rooms on the ground, buildings, storehouses, shacks, cottages). In the game `M`
enlarges the plan and then shows the world's ink map about the place (`WorldView` in `app/worldView.ts`; a kilometre and four fifths
across at the least, kept within the world's edges): the place's footprint, the footprints of the world's other places built beforehand, and the player, an arrow
the way they face; it zooms, by the wheel or `+` and `-`, out to the whole world and back; another place clicked on it (near its mark, or inside its footprint if it was built) is gone to, its house its own, and on the world page a place clicked on the ink map, or **Go there** on its card, opens the game on it (asked: "how do jump into any of the locations after the build all is completed? and how do i return to the world map page from ingame to choose another location?"; **World map** in the game's row of buttons opens the world page); the map is drawn the first time it is shown, which holds the page a moment. The world page's **Build every
place** runs `placesWorker.ts`: the world made again as the game's worker makes it, then every place laid out as the game would,
its tiles of five metres with it, all handed to the page and kept in the browser (`worldStore.ts`), each place's footprint drawn
on the map as it comes and its card marked; the game, going to a place whose house was built so, takes its layout from the browser
and neither makes the world nor its tiles nor lays it out again. The browser's store is kept under the address of that worker,
whose name in a build carries a hash of its code, the world's and the generator's, so the game and the world page keep in one
place and nothing made by older code is read back. The world's data handed over and kept now carries what its ink map needs
(`WorldData` in `worldmap/worldData.ts`), which the game draws too.

**The world's lakes about a place.** A world records each lake as a body of water: a point in it, the level
of its surface, and its shore as a ring of points where rays from that point first leave it (`World.lakes`).
About a place built in the world they are drawn out to three kilometres, at their own levels, in the place's
own frame, as still water that does not mirror (a mirror is a second drawing of the scene, and a lake a
kilometre off is not worth one): the water shows only where the land lies under it, so each fills its own
hollow. `w2`'s places have six to twenty-one each, its islands none. A town's frame lays the middle of its quay
on the world's point, and its lakes are laid by that (asked: "ok implement the lakes as well"): `w2`'s four coastal
towns have six to eighteen each within three kilometres. Within the tiles' reach, a kilometre and a half or so
about a place, the lakes had been under the land: a tile is the world's land worn again at five metres, and its
drops laid down what they carried in the still water, filling every lake some ten metres over its surface. A
tile's wear now spares the world's lakes, and less and less for twenty metres or so past their shores, so that a
shore is worn land (`worldTile`); putting the beds back after the wear instead left them in pits with banks ten
metres high, on the world's eight-metre squares. The tile's streams are worked out over the lakes' surfaces. Every
lake about `w2`'s fourth town now lies three to four metres deep at its point, its shores sloping one in five to
one in three, two in five at the steepest. Since the drops wander differently over the whole tile when any of it
is spared, the valley heads, which are looked for on the tiles, came out other than they were: of `w2`'s four,
only Strath Normere is still one, now the first, with Glen Valvie, Glen Selmere and Rosdendale; all four built
sound without a browser. Its rivers are not drawn: the largest are a few metres across, and from a place the land about
it is read at five and eight metres.

Measured, November 2026, in the cloud container of four cores: the four valley heads of `w2` each built
(`WORLD=w2 npx tsx tools/land.ts 4`) with nothing wrong, laid out in 0.1 to 6 seconds (the tiles about it
made first) and built in 18 to 23, with 730,000 to 950,000 triangles of rock; its first island laid out in
8 and built in 38, 513,000 of rock; its second found room for a cove on the third draft of its house. In the
browser, drawing in software, the game built the house at the first valley head of `w2` from the world in some ten minutes, of
which the world was about one. Its four mountain tops built without fault, laid out in 13 to 23 seconds
and built in 63 to 102, with 2.5 to 3.8 million triangles of rock, the summits 50 to 60 metres over the
forecourts, and 19 on the one whose only ground for a hospice is on its summit's dome (the same seed's top
drawn alone has 3.7 million and takes 94). In the browser, drawing in software, houses at three world valley
heads, on a world island and on two world summits were played through to the end (`WORLD=w2 node
tools/browser/play.cjs`, with `PLACE=island` or `mountain`). In a second world, `w4`, its four valley heads,
its one island and its first two summits built without fault too (valleys 29 to 37 seconds and 0.7 to 1
million triangles of rock; the island 85 and 1 million; the summits 83 and 100, and 2.7 and 3.7 million). Not yet: the squares
at a metre under a place (the
site reads the tiles at 5 metres, as it read its upland at 5, and lays its own detail); a world's lakes and
rivers in its places.

## A way between places

Asked: "if we were to build traversable roads between the destinations (like sailable way from an island to nearest town and from a
town to nearest valley and from there to the nearest mountain location), lets say 200-400m wide path following playable areas, how long
would the routes be in km?", "These would be mostly just traversal where the next area can be built and loaded while travelling
there?"; then "I think town-to-town routes would be realistic also to have", "so nothing should be totally unlinked; valley to valley
would be ok"; then "lets try this with one traversable path from a town to a valley? find a shorter such a route and deploy it as a
page accessible in a ./lab/ folder path", and "inkmap for the area covering the route and a bit of the surroundings of the locations
in one map".

**How long the ways are.** Measured on six worlds (`w0` to `w5`) with the world's own way of laying a track (`leastPath` on its lattice
of 16 metres, the cost of a step rising with the square of its slope, a bridge counted as ninety metres more, water not crossed;
ferries over water only). From an island's landing to the nearest town's quay by sea, 0.6 to 1.8 kilometres (only `w2` and `w4` have
islands); from a town to the valley head nearest it by way, 0.7 to 6.9, some 2.7 in the middle; from a valley head's mouth to the
foot of the nearest mountain top's ridge, 3.6 to 8.1, some 5.6 in the middle, climbing 390 to 920 metres, with 450 metres more up the
ridge. Over land a way is 1 to 3 times as long as the line between its ends, the mountains' the most. A network joining every place
(roads between the towns, the shortest set of links; each valley head and mountain top joined to whatever of it is cheapest to reach,
which is another valley's way for one or two valley heads in each world and another mountain's for most mountain tops; each island by
sea to its nearest town) left nothing unjoined in any of the six: 22 to 28 kilometres over land and up to 3.6 by sea, a corridor of 300
metres about it some 6 to 8 square kilometres, a sixth of the world's land, some 200 to 240 squares of 256 metres. Along it, the average
journey between two places is 6.6 to 8.2 kilometres and the longest 13 to 18. Towns on either side of the bay are 6 to 11 kilometres
apart by road and 2 to 4 by sea; towns on the same shore 1 to 3. The nearest place to any place along the network is 0.6 to 3
kilometres off for a town (1.5 in the middle), 1 to 4 for a valley head (2), 1.1 to 5.4 for a mountain top (2.5): so the next place is
always several minutes off on foot, longer than the half minute to a minute and a half a place takes to lay out and build, but often
close enough to be seen from the last.

**The way, as built** (`src/core/route.ts`, `src/core/way.ts`). `townValleyRoutes` lays, for each coastal town, the way from its quay
to every valley head's house and keeps the shortest; `layRoute` lays one between any two places, as the world's tracks are laid, its
line smoothed and its points set four metres apart. `wayOf` grades its bed on the land the squares at a metre are made from (the
world's tiles of 5 metres, blended where they overlap), drawn out smooth along the way over some thirty metres either side, the land's
own height at its ends, where it comes onto the places' grounds. `withWay` makes the bed in the land: level across for 2.4 metres either
side of its middle and a shoulder of 0.6, then a bank out to the land as it was, half again as broad as it is high, from two metres to
sixteen. It is a function of where a point lies and of the land there alone, so that every square it passes through makes it alike,
and squares still meet exactly; it is laid after a square's wear and before the houses' grounds, which a way comes onto as they lie.
Each point of the bed and four metres either side is kept in the square's mesh to half a metre (`keep` in `errorsOf`), so that it is
kept in every mesh within some 250 metres: the ground's material reads the track from a number that changes by a metre to the metre
across it (how far to one side of the middle, plus a hundred, as a valley's track has it), and a triangle broader than the track would
smear that number over the grass. The page fills that number in and keeps grass off the bed and trees four metres back from it.

**The route page** (`lab/route.html`, published with the tool; the walk page's program with its body marked `data-walk="route"`,
`src/worldwalk/routeMode.ts`). The world `w0` unless another is chosen, and in it the shortest town's way to a valley head, or any
town's (the menu, or `?from=coast2&to=valley2`). The walker is set down on the town's quay facing along the way, and held within a
corridor about it (`?broad=`, 300 metres); squares are made only within reach of the corridor and as far again beyond its edge
(`?beyond=`, 200 metres), the world's own lattice further off. A panel says how far has been walked and how far is left, a small map
shows the way, the corridor and the walker, and on coming to the valley head the link into it lights. **Map** (or `M`) opens an ink
map of the stretch of country the way crosses, the world's own ink map (`drawInkWorld` with an `area`, at the scale that fills the
sheet with it: its hachures, woods, fields, heath, rivers and the world's other ways) of the way and its two places with 450 metres
about them, the way in red, the walker on it, and both places' streets, buildings and grounds as they are laid out. While one walks,
once the squares about the start are in, both places are laid out for the game in a worker of their own (`placesWorker.ts`, asked only
for those two, the valley head first), and kept in the browser with the world and its tiles, as the world page's *Build every place*
keeps them; **Enter** at either end opens the game on that place, which then neither makes the world nor lays the place out, but
builds what was laid out (in a build only: in development nothing is kept, and the places are laid out only for the map).

*Measured* (`npx tsx tools/route.ts w0`, without a browser, in the cloud container of four cores): every town's way to its nearest
valley head laid in 0.7 seconds for the four towns of `w0`; the shortest, from Halhaven to Strath Norith, 0.93 kilometres as against
0.88 as the crow flies, rising 47 metres, at its steepest 8.7% over twenty metres; graded in 2 seconds (most of it making two tiles).
The 17 squares a corridor of 300 metres touches meet exactly along their 25 shared edges; on the bed the land is the bed's height to the
millimetre; the bed is cut 1.1 metres into the land at most and built 1.1 metres over it; a square takes 612 milliseconds in the middle
with the way through it and 588 without; keeping the bed's points in the mesh adds some 7% of triangles at 20 centimetres, 26% at 40,
and almost nothing nearer, where the mesh keeps them anyway. In the browser (Chromium, headless, drawing in software, so slowly that
grass and trees come in at seconds a block, so that its frames say nothing of a real one) the page made the world and laid the way in
73 to 78 seconds; the 18 squares within 700 metres of the start (of the 26 within reach of the corridor) were made and meshed in a
minute or two more; from the quay the way showed as a cart track, ruts and bare earth, grass along its verges and none on its bed;
put four hundred metres off the way, the walker was held at the corridor's edge, 150 metres from its middle; and both places were laid
out ahead and kept in 195 seconds, while the page was drawing. Not yet tried on a graphics card.

*Not yet:* the places themselves are not drawn on the page, only their grounds in the land, and they are built only on entering them;
nothing marks the corridor's edge on the ground (the panel and the small map say where it is); the half-metre ground is off on this page,
since its tussocks and rills would be laid on the bed too; a way crosses a river where it must without a bridge drawn, and goes round
lakes; and only a way from a town to a valley head is laid for walking, though `layRoute` lays one between any two places over land.

## The world as the game

Asked: "so adapt the game engine to this, as this would eventually become the game (instead of current single locations)". The
game builds one place at a time, whole (`src/app/main.ts`: a site laid out, meshed, its light baked, walked by the body in its one
mesh), and goes from one to another by loading a page. The world as the game is the walk over the world's land streamed in at a metre
(`src/worldwalk/`), with the places built into it as one comes to them, and the game's rules in each. It is made in steps, each of which
leaves both the game and the walk working:

1. **The game's body in the world.** *Done:* the walk and route pages move the game's own body (`Player`: its pace, 3.2 metres a second
   and 6.5 running, its weight, the steps it climbs, its jump, `V` to fly), not a camera slid over the ground. What it walks on and is
   stopped by is a set of meshes asked in turn (`Colliders`, which a site's one mesh is too), here `WorldColliders`
   (`src/worldwalk/body.ts`): a patch of ground 64 metres across at a metre about the body, from the land as it is drawn, made again when
   the body has gone a quarter of the way to its edge or land under it has come in finer; and the trunks of the trees on it, each a
   six-sided post (bushes and young trees stop nobody, as in the game). The page keeps the body in the world, in the way's corridor on
   the route page, out of the sea (which stops one at the depth of a knee), and never under the ground. Touch drives the same body.
   *Checked* without a browser (`npx tsx tools/body.ts w0`): the body ran the whole way from Halhaven to Strath Norith, 0.93 kilometres,
   in 141 seconds against 143 at its running pace, never stopped; then straight through a wood 160 metres deep and back, coming no nearer
   a trunk's bark than its own breadth; never more than 6 centimetres under the ground or 14 over it; a patch takes some 5 milliseconds
   (43 at most).
2. **Places built into the world.** *Done, for every kind* (`src/worldwalk/places.ts`, `src/render/placePack.ts`): within 1.5
   kilometres of a valley head, a harbour town, an island or a mountain top the walk and route pages have it laid out and built in a worker of their own (`placesWorker.ts`, which
   keeps its world between requests: the world made there once), meshed as the game meshes it (`meshSite`), its far land and the
   painted trees on it left out, and everything turned into the world's coordinates (its frame: a turn about its forecourt, and its
   heights shifted to the world's), so that light baked in the world's directions reads as it should; its solid part gathered there into
   one mesh with its tree of bounds, sent as numbers; and the height of its land read all round the edge of the square it was laid over
   (its sheet of turf), every two metres; what stands about its house cut into tiles of 64 metres there, as the game cuts it, so that what
   is out of view is not drawn. On the page its meshes are made with the game's materials, some six milliseconds' worth a frame, lit as the game
   lights what it does not bake, with its grass, flowers, leaves and water; then its house's light is baked as the game bakes it, in
   workers, its lamps and fires baked in. It is built in the page's season and at its hour, whatever its own seed gave it (its leaves
   came out autumn's in a summer world). The world's squares are made with the place's hole (`Hole`, `withHole` in `stream.ts`):
   inside its square a little under the place's own land and not drawn (`squareBuilders`'s `skip`), outside it brought to the place's
   land at the edge over a band of thirty metres and three times more the height the place's land stands off the world's at that point
   of the edge (`gap`, measured in the worker: behind a valley's head it stands up to some thirty metres over the world's, and over
   thirty metres it was a cliff; taken from each point's own height instead, a way's bed and the grass beside it were brought in by
   different shares, and the way stood up as a causeway). A way through the band is graded again on the land as the place leaves it
   (`wayThroughHoles`), its bed the land's own near the edge, and the squares meet the place first and cut the way in after, the bed
   fading out over the last twenty-five metres (the place's land can fall steeply across a way's breadth, and a level bed stood off it
   by metres). The far land, what grows and the body's ground patch leave the square to the place; the body walks on the place's solid
   part there; and the way's corridor gives way to it. Past
   2.3 kilometres it is let go of, and all about it made again. The layouts are kept as the world page keeps them, so that the game,
   entering the place from the route page, does not lay it out again. *Checked* without a browser (`npx tsx tools/places.ts w0`): Strath
   Norith laid out and built in 35 seconds (31 of them meshing), 4.8 million triangles, over a square 495 metres a side; 27 squares about
   it with its hole still meet exactly; along the square's edge the world's land stands within 3 centimetres of the place's on the whole
   and 47 at worst; the band is nowhere steeper than the land was of itself (133% at most against 159%), and much steeper than one in
   two over 0.6% of it; the way through it tilts across its bed by 5 centimetres at most over four metres; the body, walked from
   Halhaven's quay along the way, crossed into the valley after 104 seconds and came to the house in 142, never more than a few
   centimetres into or over what it stood on. In the browser (headless, drawing in software, at 480 by 270), the valley was built in the
   worker within two minutes of the page opening, its 54 meshes put in a few a frame, its light baked; no fault reported.

   *Then towns, islands and mountain tops.* A harbour town and an island bring their sea: the world's sea is now the game's (`Sea`, in
   `worldSea.ts`: the swell, the road of glitter, light through the crests, the shallows seen into, white where it breaks), laid in rings
   about the walker over the world's own land as its bed, 1.6 kilometres square, and laid again when the walker has gone 600 metres;
   where a place with a sea of its own stands, its sea is drawn instead, about it, with its harbour's and its cliffs' own bed (turned into
   the world's axes in the worker) and spray. A town brings the brown brick of its classical buildings, and a mountain top its frost-split
   talus, which the places' materials now have. A mountain top's land does not fill the square it was laid over: it stops where the game's
   cloud would hide it (some 34 metres under the cloud's top) and where its rock is carved, and below that the world's land must go on;
   round Elith Fell's square, 792 of 886 heights found no land of the place's under them. So a place whose edge is not all land has a
   hole that follows its land instead (`HoleGrid` in `stream.ts`, made by `gridHole` in the worker): a lattice of a metre in the
   world's own axes, each point holding how far it lies outside the place's land, the place's height there, and how far that stands off
   the world's land at the nearest point of its edge; read for every point of a square as the square's edge is (`holeAt`), so the same
   `withHole` brings the world's land in. The land is found by looking down on the place's sheet, scree and carved rock (its rock only
   where it stands no more than twelve metres over the world's land: a mountain's needles stand out of its cloud on nothing the world has,
   and the world's land drawn up to their tops made cones of them; below, down to forty, for the place's land is worn deeper than the
   world's by ten metres and more in places, and cut off at twelve both ways the rock counted in patches); taken in by a point all round, so that the world's land runs in under the
   place's; its hollows filled (where the house stands, the sheet is left out). Just outside, the place's height is carried on down the
   world's own slope (held level from the edge, the world's land was brought up to a shelf on a mountainside; read every two metres,
   the edge could not follow a carved cliff). *Checked* (`npx tsx tools/places.ts w0 mountain 1`, the join alone; the edge now measured
   as how far the world's land lies from the nearest of the place's within a metre and a half, not straight up, which on a slope four
   times as steep as it is broad differs by four): Elith Fell laid out and built in 110 seconds, 3.5 million triangles; its land stands
   off the world's at its edge by up to 13 metres (worn on its own lattice, lower than the world's by four and a half on the whole), and
   the world's land lies within 10 centimetres of it on the whole; 4 of 400 points of the edge lie more than a metre from it, at worst
   3.3, at the foot of a carved crag where the rock stands over the land. The band about it is steeper than one in two, and half as
   steep again as the land was, over 8.4% of it: the land is brought down some metres over a band some tens of metres broad on slopes
   already steep. Halhaven (`w0 coast 1`, 6.0 million triangles over a square 919 by 525 metres) and Selrin Island (`w2 island 1`, 2.7
   million, 458 by 275) join as a valley does: 2 centimetres on the whole, 6 and 8 at worst, the band nowhere much steeper than the land.
   Strath Norith's join and the body's walk into it are as before (2 centimetres on the whole, 46 at worst; the house reached in 142
   seconds).

   At most two places stand in the world at once, the nearest: a nearer one wanted takes the place of the furthest, once that one is
   in and lies 300 metres further off than it (`MOST`, `YIELD` in `places.ts`). On the route page's first world, from Halhaven's quay,
   three came within reach together, Halhaven, Strath Norith and Falyhaven, two towns and a valley head of 6.0, 4.8 and 5.2 million
   triangles: more than a modest machine holds.
3. **One renderer.** *Done, for the sky and the air.* The game's sky, its air and its weather are now one code (`src/render/air.ts`),
   which the game and the walk and route pages both call: the sky painted for the hour (`skyMesh`); the picture made in steps
   (`airPipeline`: the air put into the scene with the game's clouds, the hollows of what is seen darkened, wet ground mirroring, smoothed
   over the frames, the glow of what is bright); the air lit for the hour (`lightAir`); the weather (`weatherOf`: cloud heaped or in
   banks and how much, mist, haze, rain); and the clouds drifting (`driftClouds`). So the world now has what the game was given while
   the world was being made: clouds of many sizes, heaped high or in banks, with soft-edged shadows on the land, ice cloud over them,
   mist that glows towards a low sun, the frames smoothed into one another, rain with its rings on water and wet ground. The levels of
   detail are the game's (`QUALITY`, chosen on the game's opening card and remembered; `?quality=` and each of its settings in the
   address), and the sun's shadow is the game's (`SunShadow`): drawn finely in a square of 128 metres about the eye wherever it goes, and
   beyond that read from the air's picture taken from the sun over the whole world, so that a mountain's shadow falls on the valley
   under it. What differs is said where it is called: the world's air is thinner (the eye sees ten kilometres, not one), its floor is the
   sea, its sky twice as large. The places' water mirrors the sky and cloud as the game's does. The world's weather is fair unless the
   address says otherwise (`?cloud=`, `?layered=1`, `?mist=`, `?haze=`, `?rain=`; `?hour=` for another hour than morning).

   *What lives and burns in a place* (asked: "the places' lamps as lights, smoke, birds, sheep"): a place's pack now carries it, moved
   into the world as the rest is (`PlaceLife` in `placePack.ts`), and the page makes it as the game does (`living` in `places.ts`):
   smoke over its chimneys and fires (drawn with its water); birds, gulls off a coast's cliffs, rooks over a valley's woods, choughs off
   a mountain's precipices; sheep, or on a mountain goats, standing on the place's solid part and kept out of its rooms (taken back
   into the site's own ways, `intoSite`), its ponds and its sea; its torches, candles and fires, their flames flickering; at dusk and
   by night its lighthouse's turning beam, and on a warm evening its fireflies. Its street lamps light the ground and walls about them
   after dark, all the places' lamps in the one lattice the game uses (`setLamps`), switched on before anything is drawn, since
   whether a material reads them is settled when it is first drawn (`lightLamps`). The lamps and fires inside are baked into the
   house's light, as before, not lit. Seen in the browser: Halhaven at dusk with 37 smokes over its chimneys, gulls, a flock of
   eight sheep, 27 torches, its lighthouse's beam, and at night its 45 street lamps lit along the lanes; `tools/places.ts` reports
   what each place brings (Strath Norith rooks, three sheep, 24 torches and 863 fireflies' homes; Elith Fell two smokes, choughs,
   five goats, 39 torches). *Not yet:* lit windows' haze after dark (`WindowGlow`), the boats riding the swell, the sheep's bleating
   and every other sound; the game's tone choices; its lantern.

   *The land drawn with the game's materials* (asked: "make this use the same materials for distant land and near land and
   buildings etc. as the default game ... the looks should match pretty closely"). Pictures from the same point in both, the game
   built on the world's Strath Norith and the walk page, in the same air, showed the buildings, rock and walked ground already the
   game's own, and the land beyond the place not: the game draws it with its far-land material (pasture in drifts, bracken, heather,
   woods as crowns, rock in beds, snow), the walk page drew all the world's land as walked turf, bright and yellow, with dark dots for
   trees. Now:
   - The world's land near the walker is the game's walked ground and rock sheet, as before, and from 520 metres off the game's far
     land (`makeFarMaterial`), the two passing into each other in patches across a band 220 metres broad that moves with the walker
     (`nearEyeUniforms`, `fadesAtNearEdge(…, 'eye')`): as about a place in the game, where the near ground gives way to the far land
     at the far ring. A square reaching into the band is drawn both ways, its far half a little lower (`farMesh`); the blocks beyond
     the squares as far land alone. The game's near ground is brighter than its far land there too; the band is broad so that no
     ring shows from the air.
   - The far land reads the world rather than a height: each point carries the bare stone's colour, as the game's far sheet does,
     how much of a hollow it is, how much of a wood (from the world's woods), and how high in the game's sense, which the world says
     by its cover: low and green, heath at four tenths, rock at a half, snow over seven (`farLook` in `dress.ts`; the material's
     `cover`). Heather covers more of the moor than the game's own far land has, matching the brown the near ground draws it. Its
     woods and grass are the season's, as the game sets them (`setFarCover`).
   - Each kind of place's ground as the game draws that kind's: an island's bare ground sand, a mountain top's loose stone split by
     frost (`placeTurf`, `islandTurf`, `mountainTurf`); never cut by the band, since a place's land is all near ground.
   - Trees shade themselves past the near map: the places' leaves and the world's whole trees cast into the sun's middle picture.
     Without it every crown beyond 64 metres stood in full sun inside itself, pale and flecked with white, where the game's (whose sun
     map covers the whole place) are dark and full.
   - The world's fields a little paler than pasture, no more: at six tenths of a pale yellow they made a pale ring at the band.
   Timed against the last commit at the same two points (`places=0`, 1103 by 955): 47.5 milliseconds a frame at eye height against
   48.3, and 41.1 from 120 metres up against 40.2, within the noise. *Not the same yet:* the haze lies thicker in the game's pictures
   in the same air; the world's lakes are not drawn (a lake at sea level is bare shore); the game's ground shows a fine moiré on a
   mountain's slopes seen from some tens of metres, in the game's places and the world's land alike; the way a town's road is drawn
   stops at the band; and three WebGPU validation errors about a half-size picture read while drawn into come and go on the walk
   page, older than this.

   *The game's air, light and weather, its speedups and the mountain's tunings* (asked: "bring to world-as-the-game everything that
   makes it look closer"; "do we have the default game's atmosphere, light and weather ... the default places' recent optimizations ...
   mountain location specific tunings"). The air was already one code (`air.ts`); what each page set in it differed. Now:
   - *Haze* as thick as the game's: the walk page had thinned it to four tenths (`thin`, for its ten-kilometre views) on a haze of
     0.4 against the game's 0.5, three times clearer; it lies thickest low down, so the heights still see far (`?thin=` for the old).
   - *Each place's own weather and tones, eased into* (`PlaceLook` in `placePack.ts`, `easeLook` in `main.ts`): its cloud and their kind,
     its mist and haze, on its own floor in the world's heights; the colours the game gives its far woods and grass, its distant
     sward and its bare ground (a mountain top's browner and stonier). Whole within 150 metres of a place's land, none from 800 out;
     two places near share it; between places the world's fair weather on the sea's level. Strath Norith is in its banks of cloud and
     thick haze (0.58, 0.95), as the game draws it unasked; Halhaven clear with a mist on the water; on Elith Fell (mist 0.6 on the
     cloud's level, 709 metres) the land below goes white, as the game's sea of cloud does. An address asking for weather fixes it.
   - *Winter on the heights*, as the game draws and lays its winter mountains (asked: "incorporate the default game's winter mountain
     materials and how it is laid out on winter mountains ... above the snow line"; the line tried at 600, 500 and 400 metres, then
     with winter at 600 and 500, and set at 500: "500 default!"; `?snowline=`). The materials' snow follows height (`snowUniforms`' `uSnowWinter`): none below the line, then over
     sixty metres patchy and then the game's whole winter cover, white on all but the steep faces, the rock's hollows filled, trodden
     on the tracks. What grows over it is the game's winter (`winterAt` in `dress.ts`, each tree and tuft its own way in across the
     band): nothing but a few dry heads of grass on the crests where the wind has the snow thin, broadleaves bare, an oak with a few
     dead leaves, two in five of a conifer's sprays under snow, far conifers green and white and far broadleaves twig-grey, no
     bramble or bushes. The far land over it stands as high as the game's winter range (`farLook`), snow on all but the steep. And a
     mountain top whose house stands over the line (all three of `w0`'s: Mor Pike at 559 metres, Elith Fell at 760, Ben Cal at 791) is built by the
     game as a winter mountain (`placesWorker.ts`, `winterAbove`): its gentler rock buried in smooth snowfields with only what
     stands out showing, cornices over its rim, snow cushioned on its stair, its winter colours and weather eased in. Seen against the
     game's own winter Elith Fell from the same point, it is the same house in the same snow, roofs white on their lower slopes; its
     front stands in its own shadow, since the world's sun is the world's and the place is turned some 169 degrees into it.
   - *A town's paving* laid by its streets, as the game lays it: the town's frame, in the site's measures, read by the ground through
     the town's turn into the world (`setPaving`'s `frame`; the nearest town's, one at a time). Halhaven's flags were laid along the
     world's axes, nine degrees off its houses.
   - *Light thrown up from the ground* on the world's land, as the game lights what lies beyond its place (`meshOf`); the sanctum's
     glass glowing with the day as the game sets it (it was ten times as bright); the paving's joints shaded from the sun's side.
   - *The valley's speedups*: a castle's valley built in half the time comes with the game's builder; the leaves' thinning with
     distance was the places' already, and now the world's whole trees' too (a wood, at 1103 by 955: 48.1 milliseconds a frame against
     50.6 unthinned); and the resolution follows the frame rate as the game's does (`?adapt=0` keeps it), which on this laptop
     settles at three quarters (about 30 milliseconds at Strath Norith where 41 to 44 were measured at the full).
   - *The mountain's tunings that suit the world*: its ground's frost-split stone, its tones and weather as above, its snow line.
     Not its sea of cloud as a deck, which would hide the world below the summit (its mist stands in for it), nor its own band from
     near ground to far land (the world's follows the walker), nor its wear (the world's land is worn by its own rivers).
   *Not yet:* the game's weather menu (the walk page takes the address); the cloud deck itself; winter.

   *Mended from pictures of the mountain tops and of the country between* (asked: "first solve spotted issues like the patchwork"):
   - *The patchwork.* The world's squares were laid as rock or turf a triangle at a time by each triangle's own slope, as the valley's
     fine sheet is; meshed to a distance, a square's triangles are large, and on a slope near the line they tipped one way or the other
     at random, a hillside of grey and brown triangles. Each corner is now judged by how steep the ground is about it over three metres
     (`STEEP_REACH` in `streamMesh.ts`), and a triangle is rock when two of its corners are, so neighbours agree and the two lie in
     patches; the world's far land the same, over 24 metres (`layTerrain`'s `byCorners`). The places' own sheets are as they were.
     The patches' edges still follow the triangles.
   - *Dark walls.* The bake takes the house's solid masses as boxes square to the axes; a place turned off them (Elith Fell by 168.7
     degrees) gave each mass as the box about it turned, which stood out past the walls' own faces, and the bake, finding those faces
     inside stone, drew them dark: a black blot on a gable and fronts nearly black in shade, with blocky light about the windows. Each
     mass is now cut into near-square pieces and given as the largest box square to the axes within each (`packPlace`), never past it.
     (The sun's near shadow is also drawn again when a place comes or goes, which it was not.)
   - *A slab in the air.* A mountain top's loose stones were laid level at the height of the ground under their middle; on a world's
     summit, steeper than the tops they were laid on, the larger stood clear of the slope on its downhill side. Each corner now stands
     on the ground under it (`mountain.ts`), in the game's mountains too.
   - *Another stone.* A place's own rock, its cliffs, sheet of rock, scree and loose stones, is now coloured with the world's grey
     stone (`packPlace`), not its site's sandstone or limestone; its house keeps its stone. The line round under a mountain top's
     plateau where the two met is gone.
   - *The comb along a rim.* Where a crag is taken for the place's land, the world's land is brought to the land at the crag's foot,
     not its top (`gridHole`'s `meets`); on Elith Fell that is 55 of 1,564 cells of the edge, and what remains of the comb from below is
     mostly the arrival's walls standing over the rim's low points.
   - *The sky through a valley's edge.* The walk page leaves out a triangle whose middle lies well inside a place; meshed coarsely, a
     triangle across the edge had its middle inside, and its part outside went with it, a hole in the ground at the place's edge seen
     from a hundred metres and more (`tools/places.ts` found it at Strath Norith's edge once it looked from the side). The land within
     four metres either side of a place's edge is now kept in every mesh (`EDGE_KEEP` in `stream.ts`). The check finds no sky through
     the join at Strath Norith or Elith Fell, meshed to five centimetres or to forty, from under the ground or from the side.
   - The small flickers in Halhaven were not seen again from the views they were seen from.

   *Looked at with a graphics card* (20 November 2026: an Apple M2 Pro laptop, its 16 gigabytes shared by the processor and the card,
   in the app's embedded browser at 1103 by 955, WebGPU on Metal; the route page on `w0` from Halhaven's quay, at the high level of
   detail). With Halhaven and Strath Norith standing and their light baked, a frame drawn back to back and waited for on the card
   (`__walk.time()`) took 51 milliseconds, some 11 of them the program's and 41 the card's, and the browser's own frames came as far
   apart. With every mesh in the scene hidden it still took 32: the picture's own steps (the clouds, the air, the hollows, the
   smoothing, the glow, the sun's maps), not yet told apart. The places' meshes were some 16 (Halhaven's, in view; Strath Norith lay
   behind) and the cards 4. Two places standing are too heavy for such a machine: the page's heap held 4.1 of the 4.4 gigabytes it may
   have (139 megabytes before the places came), its process 5.9 and the browser's graphics process 3.5, and with other programs open
   the machine was eleven gigabytes into its swap. Every point of a place's meshes is kept in the page after it has gone to the card,
   with its light, some 124 bytes a point at about two points to a triangle: a gigabyte and a half for Halhaven alone, and as much
   again on the card. *Mended:* each mesh's points now go to the card as it is made, as drawing it first would send them, and the
   page's copies are let go of (`toCard` in `places.ts`; the house's once its light is baked); only the index is kept, which the view
   of the triangles needs. With the same two places standing the page's process then held 3.4 gigabytes, not 5.9. Each place still
   keeps its solid part and its tree of bounds for the body, some 130 megabytes for a valley head and 320 for Halhaven. (Chrome's own
   count of the heap, `performance.memory`, takes in the page's workers too: it rose to six gigabytes while a house's light was baked,
   each of the six bake workers holding the house and its bounds, and the next place was built in its own worker at the same time, and
   fell back after. Places let go of are collected: a count of them, `WorldPlaces.collected`, went up by one each time.) (A frame first timed at a millisecond and a half: three's count of frames had not gone on, so only the last of
   the picture's steps was drawn again. And the page's own frame time then read thirteen milliseconds, the timing's frames left in its
   average.)

   The sun's shadow near the eye is right: in the near square every stall, tree and fountain and the obelisk throws its shadow on the
   paving. Far off, the places throw none: from 110 metres nothing in Halhaven's square threw a shadow that had from 50. The air's
   picture from the sun, which the shadow is read from beyond the near square, is drawn once, when the far land is first all in, over
   the whole world at some 5.7 metres a point, and holds only the world's land; a place that comes later is never drawn into it, nor is
   the far land as it changes. *Mended:* a third picture from the sun lies between the two (`SunPicture` in `sunShadow.ts`): a
   kilometre square about the walker, 2048 points across, half a metre a point as the game's town has it, of what is on its layer, the
   places standing and the squares of land near the walker. It is drawn again when the walker has gone a hundred metres, and when a
   place or land within its reach has come or gone, then no oftener than every three seconds; and read, without a filter as the far
   picture is, between the near square and its own edge, where it can only darken the far picture's reading, which still holds the
   mountain whose shadow falls from kilometres off. From 110 metres the obelisk, the fountain, the stalls and the lamp posts of
   Halhaven's square throw their shadows again. It costs no more than a millisecond or two a frame, within the measure's noise
   (`?midshadow=0` leaves it out). Trees are not in it yet: their crowns are cards.

   Found and mended. *The sea:* the world's flat sheet of sea lay 0.6 metres under the game's sea over all of it, and the swell's
   troughs go down 0.82 metres, so the dark sheet showed through in ovals, each ringed with the foam the sea draws against anything
   standing in it; and the game's sea, drawn as seen into, saw the sheet under it everywhere instead of its bed. The sheet is now a ring
   beyond the sea's disc of 3.4 kilometres, moved with its middle (`SEA_RING` in `worldSea.ts`). *Flickering in a town*, seen by the
   person who asked: the house's terrace walls are built the wrong way about (their frame faces out into the square, where `masonry`
   wants it facing into the wall, as the quay's and the moles' do), so the square sees the backs of the stones, which lay in one plane
   with the back of the dark block of joints behind them, and the block came through in patches that changed from frame to frame. The
   block now stops short of the stones' backs and ends as it does of their faces. And the walls are built again, the right way about.
   Measured on thirteen towns, the ground at the terrace's edge had never been sharp: read smoothly from a lattice of a metre and a half,
   it fell to the square over some three metres about the edge, and stood up to 0.66 metres over the square against the wall's foot
   in front, and lay up to 0.96 metres under the floor just behind the balustrade. The ground is now made sharp where the terrace is
   walled (`terraceGround` and `terraceWalls` in `core/town.ts`, read by `townGround`, which the drawing and the maps read and the
   layout does not): the floor within, and without, the land carried straight in from four metres out, as it slopes there. Its sheet
   is still laid in triangles of 1.2 metres, so the one across the edge slopes within that either side; the walls stand astride the
   edge over all of it, 1.25 metres out and as far in, their dressed faces to the square and the lanes, coped on top, the balustrade
   at their outer edge and round the corners, the front's walls ending inside the stair's cheeks. The ground at the walls' faces is
   now level with the square and the floor, in all thirteen towns. And the glass of a classical building's basement windows lay in one plane with the block of stone under its
   ground floor, 0.2 metres in; it is now 0.15 in, before the block and behind the bars. Both are the game's own builders, so the game's
   towns had them too. Still flickering a little: some three thousand small pieces of stone lying flush on one large stone face beside
   that same building, not yet traced.

   *Checked again without a browser, the same day:* `tools/places.ts w0` as before (Strath Norith's land within 3 centimetres of the
   world's at its edge on the whole and 47 at worst; the body into the valley after 104 seconds and to the house in 142), and
   `w0 mountain 1` as before (Elith Fell's within 10 centimetres on the whole and 3.3 metres at worst, 4 of 400 points of the edge more
   than a metre off, the band steeper than one in two over 8.4% of it), built in 54 seconds; `tools/town.ts 3`, all sound. `npm run
   check` passes every valley head and island and fails two mountain tops (`peak-check-48`, `-49`: the gallery way breaks, rising 3.8
   and 2.3 metres over two) and two towns (`town-check-13`, `-14`: a building in the street); `tools/buildingLab.ts 300` fails one
   classical building and two canal houses (a point that is not a number). None is of this work: the lab's three fail alike on the
   state before it, and the check's four are in code this branch has not changed from the default branch's. After the terrace's ground and walls
   were changed: the towns' part of the check (`tools/sites.ts 200 town`, 25 towns) fails the same two and no more; `tools/town.ts`
   builds sound; `tools/places.ts w0 coast 1`, Halhaven's land within 2 centimetres of the world's at its edge on the whole and 6 at
   worst, as before.

   *The walk page to Elith Fell*, pressing P from place to place, with all the above: Strath Norith stood and was baked 40 seconds
   after it was asked for, Norishdale 86 (6.2 million triangles; the worker was building another meanwhile), Strath Talston, Haledale
   and Elith Fell some 40 each, the mountain's light baked in 32. A frame drawn back to back at each place's door: 38, 38, 36, 38 and
   31 milliseconds, two places standing at most of them. (In the same run the route page's frame at Halhaven's quay took 57 to 58,
   against 51 earlier: the machine was by then twelve gigabytes into its swap.) *The mountain's edge:* the two lands meet without
   ledges or holes. Seen from below Elith Fell's south-western rim there seemed to be gaps, pale patches along the top of the face;
   rays taken through them in the browser and followed in `tools/places.ts` (`RAYS=`) met the house's own stone and plaster a few
   metres inside the place's edge, at its arrival, seen through notches in the world's land. Along a crag the place's carved rock
   counts as its land only where it stands within twelve metres of the world's (`gridHole`), so from one metre to the next the world's
   land is brought up to the rock's top or not, and stands along the rim as a comb. `tools/places.ts` now also sends rays up from under
   the ground across the edge and in at it from the side, with the squares meshed as the walk page meshes them: none gets through at
   the finest meshing; at the coarser, one point in some three thousand. Close under that rim the world's land in the band is near
   upright and its material stretched into stripes over large flat triangles; and the place's rock is the site's own warm bedded
   stone, the world's a cooler grey, so a line runs round under the plateau where one meets the other. Not yet mended: the comb, the
   steep band and the stone. The arrival stands at the rim over that band, which no one could climb: a way to it is step 4.
   Still to look at: how the picture's 32 milliseconds divide among its steps, and the other levels of detail; a small flicker on the
   front of one timber-framed house some sixty metres across Halhaven's square, not yet traced.
4. **The game in the world.** *Done* (20 November 2026; below): each place's mission (keys, locks, the goal) as the game has it now;
   the maps (the world's, and the place's plan); sound; the ways joining every place (towns to towns, valleys to valleys, mountains to
   valleys, islands by sea), and a boat for the sea legs; and something faster than walking for the kilometres between.

   *Each place's game: done.* A place built in the world brings its game with it: the worker sends what the game needs of its site
   (its rooms, ways, keys, levers, start, goal and secret), its doors with each leaf's mesh as numbers, and where its keys, levers,
   finds and goal stand (`PlaceGame` in `placePack.ts`). The page gives each standing place the game's own rules (`Game`, unchanged) in
   a group turned and lifted by the place's frame, so that doors, keys and levers stand where the site put them, and tells it where
   the walker is in the site's own measures (`intoSite`) each frame (`playing` in `places.ts`). A door's shut leaf stops the body as
   the game's does: its box is the site's, square to the site's axes, and the body is pushed out of it in those axes (`Player`'s
   blockers may carry a frame, `BlockerFrame`). The leaves take the rooms' light (`leafGeometry`). What the game says comes up low in
   the view, as in the game, and the keys held are in the panel by place (`gameUi` in `main.ts`). A place let go of takes its game,
   its doors and their boxes with it.
   *Played in the browser* (20 November 2026, `walk.html?world=w0&at=valley1`): at Strath Norith the body walked into the gold door,
   stopped 0.37 metres from its middle and was told it wants a gold key; the lever in the west passage raised the portcullis; the
   gold key was taken in the cave's last chamber and named in the panel; the door opened as the body walked into it, and in the
   sanctum the place said it was reached. Halhaven's house (seven doors, a key) and Elith Fell's (eight doors, one of them secret, a
   gold lock and a lever) have their games too; Elith Fell's gold door, turned with the place nearly half round, stands true in its
   doorway. `tools/body.ts w0` walks as it did, and `tools/places.ts w0` (and `w0 mountain 1`) finds no sky through either join. The
   game's own doors, which carry no frame, stop the body as before: its play-through (`__dbg.walkTest` and `playthrough`, what
   `play.cjs` runs) walks every doorway of `ink-7` and `moss-3` both ways and wins.
   Since: each door's leaf takes the bake's light a step in front of each face once the place's light is baked, as the game gives it
   (`applyBake`); and a place's game goes on where it was left when the place is built again (its keys, the rooms found, the doors
   opened, the keys taken, the levers thrown, whether won; tried in the browser on Elith Fell: its gold key taken, the place let go of and
   built again, the key held and gone from where it lay). *Not yet:* the game's hour, its relic and its secret are as the site has
   them, unchecked in the world.

   *Castles' valleys, merged in* (20 November 2026, from the default branch: every valley a castle over its village, with forest,
   fields and pasture below; leaves thinned with distance; the game's resolution following its frame rate; the guided tour). A
   valley head built in the world is a castle's valley too, laid out the same way on the world's land, its game with it (Strath
   Norith: six doors, the gold key, the lever). The walk page paints the castle's coursed stone for the places, and the bake knows how
   much light it gives back; the places' leaves thin as the game's do, `cullCards` being told where the walker is. What changes in
   the world: the castle stands on the land's own high ground near where the valley head was found (`findSeat`), and the valley is
   reckoned down from it, so the house moves. Strath Norith's stands 265 metres from where the world found it and 55 metres higher;
   its land fills a square 1,574 metres across where it was 495, with 10.2 million triangles where there were 4.8, built in 66 to 98
   seconds. The join still holds: no sky through it, meshed to five centimetres or to forty. But the town's way from Halhaven (and
   Falyhaven's) is laid to the world's spot for the valley head, which is now out on the valley's side, 180 metres from its middle
   and 190 below the castle, and the body walked along it does not come to its end (`tools/places.ts w0`, which now says where the body stopped: held among the trees of the valley's forest at its foot, 355 metres
   short, where the way runs straight through the place's own wood and no road is cut for it). The ways must lead to the valley's
   foot, where its own road begins: the first of this step's ways. Frames on the walk page, drawn back to back with Halhaven standing
   too: 44 milliseconds by the castle's gate, 56 looking up the whole valley from the old spot, where each place's door had cost 31
   to 38. The resolution following the frame rate is the game's page's alone; the walk page's is still fixed (since: it follows too).

   *The ways joining every place* (asked: "proceed autonomously to finish step 4"). The world lays its own ways (`layWays` in
   `world.ts`): roads joining its towns, tracks from its villages and valley heads, paths up each mountain top's ridge, ferries to the
   islands. The walk page now draws them (`networkLines`, `gradeNetwork` in `route.ts`): graded in the world's worker on the land at a
   metre before any square is asked for (twenty ways, thirty-three kilometres, on `w0` in some seven seconds), cut into the squares as
   the route page's one way was, drawn as cart tracks and, a path, as a footpath (`PATH_HALF`, `trackField`); nothing grows on them,
   no tree stands close, and each is graded again where a place's edge crosses it (`wayThroughHoles`). Left out: the tracks to the old
   spots of the valley heads, and the paths straight up a ridge, which ran over the places' own land. Added: a leg from each coastal
   town to the nearest of them; and from each castle's valley and each mountain top, once it is laid out, a leg from where its own
   road begins (the last point of its `track`, or of its `mountain.way`: where the game puts its player) to the nearest way (`legTo`,
   asked of the world's worker on `onSite`). The leg crosses the place's own land before it reaches the world's: the places' worker,
   laying the place out, lays the same leg and has the place's trees cleared off it, their wood out of what stops the body, its grass
   off it, and its ground drawn as a track (`packPlace`'s `clear`). Walked by the game's body (`tools/places.ts w0`, which now walks
   from the town to where the valley's road begins and up that road, close along it, to the house's door): from Halhaven through the
   castle's valley's forest, up its road and through its gate to Strath Norith's door, two metres short, in 185 seconds. (Found on the
   way: tors, which the game raises on the hills about a castle's valley, cut by the place's square into a sliver standing in the air;
   they are a group of their own now, `tor`, soft in the game as before and left out of a place in the world, as its far land is.)
   Up a mountain top: Elith Fell's way down its ridge ends a few metres from the world's path up from below, and the body walks from
   the path up its leg and its way to the hospice's door, two metres short, in 38 seconds (`tools/places.ts w0 mountain 1`).
   (`tools/route.ts w0` as before; `tools/land.ts 3`, all sound; `npm run check`: valleys 200 of 200, islands 50 of 50, and the same
   two mountain tops and two towns failing as before this work, `peak-check-48` and `49`, `town-check-13` and `14`.)

   *Getting about* (`travel.ts`): the world's ink map (`M`, the world page's own drawing), with the ways drawn over it, the places
   standing marked and those reached in red, and the walker's arrow; a place clicked on is gone to (a castle's valley at where its road
   begins). The plan of the place one is in, in the corner, as the game draws it as one goes (`drawPlan`: the rooms found, the doors
   shut, the keys and levers still there; a click for a larger one). Riding (`R`): carried along the way one stands on, the way one
   faces, at thirteen metres a second (thirty with Shift), on along the way that goes on most nearly straight at its end; stopped by
   `R`, a step, a place's edge or the end of the ways. The ferry (`R` on the shore at either end): the game's own boat (`layBoat`) along
   the world's ferry, the walker sitting in her, at twelve metres a second (twenty-four with Shift), set ashore at the far end;
   tried on `w2`'s, out from its harbour. (`T` the triangles now, as on the route page.)

   *Sound* (`Sound`, the game's own): wind and leaves out of doors and a room's tone under a place's roof (`roofed`), footsteps by what
   is underfoot (a way's earth, a room's stone, grass, the sea), the sea along the shore as near as it is, the places' sheep and goats
   (`onBleat`), and their games' doors, locks, keys, levers and the end; started at the first click or key, `N` to mute. Started and
   running in the browser; still never heard, as the game's is not.

   *The cathedral, merged in* (24 November 2026, from the default branch: a harbour town's house a cathedral, what is built made in
   one place, `builtMaterials.ts`, for the game and the building lab; the figures, the downhill run and the horse). The walk page's
   places now take what is built from that same code, painted from the same seeds and at the same sizes (the castle's stone at twice
   the breadth), so Halhaven's cathedral stands in the world in its ashlar, its light baked in 90 seconds. Checked on the merged
   code: `tools/places.ts w0` (Strath Norith, the body to the house's door in 186 seconds; its edge within 4 centimetres of the
   world's on the whole and 0.67 metres at worst, the same as on this branch before the merge), `w0 coast 1` and `w0 mountain 1` as
   before, `tools/body.ts w0`, `tools/route.ts w0`, `tools/town.ts 3`; `npm run check`: valleys 200 of 200, islands 50 of 50,
   mountain tops failing `peak-check-48` and `49` as before, towns failing `town-check-18`, `22` and `24` (a building in the street,
   two in the water), which fail alike on the default branch alone, where its cathedral changed the towns' layouts.
5. **The world's own light, water and rock.** How much sky each point of the land sees, worked out in the workers that make the squares
   (from the heights about it), for the land between places that no bake reaches; lakes and rivers; the crags near the walker carved.
   *Lakes and rivers: done* (4 December 2026, with step 6; below, *Lakes and rivers*). The light of the sky and the crags are left for
   stage 5 of [document 7](07-roadmap.md).
6. **The world the default.** The game's own page opens on the world; single places stay, for making and checking them.
   *Done* (4 December 2026), as stage 1 of [document 7](07-roadmap.md). Asked: "I dont want the "walk page" be something separate",
   then "Start stage 1".
   - **The pages.** `index.html` is the world's program (`src/worldwalk/main.ts`, which the route page shares); the game of one place
     alone is `place.html` (`src/app/main.ts`), and an address that asks for a seed, a kind of place, `world=none` or the test scene is
     sent there, so that old links to a place still open it. The gallery's cards, the world page's **Alone** and the world's own
     **Alone** open places there; the world page's **Go there** and a click on its map open the world at that place (`?at=valley1`).
     `walk.html` leads to `index.html`, keeping what was asked. The browser checks that play one place (`play.cjs`, `roam.cjs` and the
     rest) open `place.html`.
   - **The opening card.** It names the country, chooses the world (`w0` to `w5`, or the one asked) and the level of detail, and says
     where the walker stands: the first time on the quay of a harbour town, six metres in from its edge, facing up into the town with
     the sea behind (`onQuay`); after that where it was left, with how many of the country's places have been reached. Behind it the
     world is made and its land drawn, and the first place begins to build; **Begin** waits only for the world. `?nointro` leaves it
     out, and so does coming back from a change of hour or season (`dungeons.again`, for the session alone).
   - **Kept in the browser.** `dungeons.world.<seed>` (and the size, if not the usual) holds where the walker stands, and on what
     floor, so that once the place there stands again it is stood on that floor and not on the roof or the land under it
     (`standOn`); the places reached; each place's game (`PlaceState` in `places.ts`: its keys, the rooms visited, the doors opened,
     the keys taken, the levers thrown, whether won, the finds taken and whether its secret was found); and the caves and the deeps
     (`CaveProgress` in `caves.ts`: each cave visited and its chest opened, each pair's deeps walked and which of their chests opened,
     by where they lie). It is written every two seconds and when the page is hidden or left; while flying, sailing or under the land the last spot
     on it is kept instead. `?fresh`, or *Forget this world and begin again* on the card, forgets it.
   - **A bound on memory.** One place stands at a time on a smaller machine: where the browser says it has four gigabytes or less
     (`navigator.deviceMemory`), on a touch screen, or at the low level of detail; two elsewhere (`?most=` either). Until places far off
     are built as shells (stage 2), two places standing whole are what fill a modest machine's memory.
   - **Weather.** The game's menu, under **Weather** in the row of menus: the hour and the season build the world's places again (the
     page loads again where the walker stood, without the card), and cloud, its form, mist, haze, rain and wind change as one watches.
     What it chooses is kept (`dungeons.air`), and the address may still ask for any of them. *Each place's own*, ticked, leaves the
     weather to the places, eased from one to the next as before.
   - **Played where it stands.** The game's play-through, the solver's route walked room by room by the player's body with doors and
     keys answering as in play, is its own module now (`src/app/playthrough.ts`), told by its caller how to steer the body and where
     it is. `__dbg.playthrough()` runs it in a place alone; `__walk.playthrough('valley1')` runs it in the world, from where that
     place's player arrives, with the walker's own body and the place's game turned through its frame; `tools/browser/worldplay.cjs`
     plays places so and then loads the page again and checks that the first one won is still won. Played so, `w2`'s first harbour
     town, Rosmouth, stuck coming down from its cathedral's tower top, and stuck alike played alone (`play.cjs w2-coast1:1` with
     `WORLD=w2 PLACE=town`): an older fault of the play-through, not of the world. On that tower top the well of the stair lies on one
     side of the spire's plinth with too little room between them to pass, so the head of the stair is reached only round the other
     side. The play-through goes round a room by its corners, and after a walk on from one corner failed it tried the next corner from
     wherever that walk had stopped, here wedged between the plinth and the well; it now walks back to the corner first
     (`reachIn` in `playthrough.ts`). Rosmouth is then won in the world, both keys, the crypt and the shrine, in six seconds.
     `w2`'s first island stuck at once, and this was the world's fault: its player arrives at the far end of its jetty, out over the
     sea beyond the island's land, and there the world's rule for the sea held the walker, its ground being the sea's floor; nearer in,
     the place's own rule for its sea did the same, its single ray down the jetty's middle running along the joint between its blocks
     wherever a course is two across, and seeing the sea's floor. Both now look for a floor the place has built within a step of the
     feet, under the foot's middle and six centimetres about it (`floorUnder` in `places.ts`), so that the jetty is walked to its end
     in the world as in the game. (Looked for further out, 22 centimetres, the walker slipped off the edge of Rosmouth's quay before
     the sea's rule turned it back, into the quay's stone, and fell through it.) A place is played only once it stands whole
     (`playOf`): its game comes in before the last of its meshes, and a body set going then fell through it. And wherever the walker
     is put (`teleport`), that is where it last stood dry: turned back from the sea after a jump across the world, it went to its old
     dry spot at the new height, inside whatever stood there, and fell. Selrin Island is then won from the jetty's end, its gold key
     taken and its sanctum reached; walked off either side of the jetty or its end, or off Rosmouth's quay, the walker is turned back
     at the edge and stays on the stone. Strath Yrrin (`valley1`) and Ben Bran (`mountain1`) are won too, each from where its player
     arrives. In software (`worldplay.cjs` without `REAL_GPU`) a valley head of ten million triangles did not stand within half an
     hour, its meshes still going in; these four were played in the app's own browser, on the graphics card. There, with Strath
     Yrrin standing and Glen Lorden (10.8 million) being put in beside it, the page crashed, most likely for want of memory; with one
     place standing (`?most=1`) it did not. That is the weight stage 2 of document 7 is to take off.

   **Lakes and rivers.** A river is graded on the land at a metre in the world's worker, as a way is (`gradeRiver` in
   `src/core/river.ts`): its course taken four metres a point, its breadth along it, its surface the land under its line drawn out smooth,
   never rising downstream, and a quarter of a metre under that, and its bed under its surface by 0.25 to 0.95 metres as it is
   broad; where it runs through a lake or into the sea it stops, and goes on beyond as a stretch of its own. It is a `Way` with a half
   breadth and a surface at each point, and is cut into the squares after the ways (`withRivers` in `way.ts`): its bed level across
   its breadth, its banks rising to twelve centimetres over its water within a metre (`RIVER_EDGE`) and easing back to the land as a
   way's bank does. Cut before the ways, a road beside a river filled its channel; cut after them, a bridge is still to come where a
   way crosses one. Its water is the game's `Water` (`src/worldwalk/worldWater.ts`): a ribbon at its surface out to a metre past its
   bed, laid within 1.1 kilometres of the walker, where the land at a metre is, and laid again every 350 metres. A lake is a flat
   sheet at its level out to its shore (`World.lakes`). Both mirror the sky, not the scene, and none of them is drawn inside a place
   standing, which draws its own. The walker wades in both, and is stopped where a lake's floor lies half a metre under its surface.
   `?rivers=0` cuts and draws no rivers. A cave's camp is levelled after the rivers are cut, and is kept eight metres clear of a
   river's bed (`caveSpots` asked so by the page, and by `tools/caves.ts`): on `w2` that leaves seven caves and two pairs of the ten and
   four there were, all walked to their chests and through their deeps by `tools/caves.ts w2`. `tools/rivers.ts w2`: 29 rivers in 74 stretches, 38.3 kilometres, graded in two seconds after
   the ways' nine; 52 squares about six points along them meet to the millimetre; the water over a river's middle is 0.38 metres at
   the least, 0.47 in the middle of the range and under 0.85 at nine points in ten (the few deeper lie where one river runs into
   another's bed or into a lake); at the edge of the water as drawn, the land lies under its surface at 4.3% of points, leaving out
   bends and the joins of rivers.

## Caves and dungeons in the world

Asked (27 November 2026): "Fetch the dungeon and depts generator from horsemountain repo and adapt for this, I think it is more
advanced than what we have here in dungeons", and then "I think it could be a good fit for this main game world". The downhill game,
split from this repository into klaine/horsemountain, had grown a cave halfway down each run with a camp before it, leading into a
dungeon grown as watabou's One Page Dungeon grows one, by tags, and the deeps, a way under the mountain from one dungeon to another.
The first part is brought here, into the walk page: caves in the world's hillsides and their dungeons. The deeps, and the foes and loot
that came with them there, are left for later (the world game has none of either yet; its play is keys and locks).

*What a dungeon is* (`src/core/dungeon.ts`, the downhill game's own layout, unchanged but for the odds of its size): a lattice of
squares three metres broad, up to 19 across and 17 deep; rooms grown off one another down straight corridors from an antechamber
inside the gate, each where it and its corridor fit in solid rock with a square of rock about them, as a tree, and a few corridors cut
after between rooms that face each other, for ways round. Its tags: *size* (small, medium, large: five to thirteen rooms, one or two
stairs down), *layout* (ordered, winding, chaotic, compact: the rooms' sizes, how often one is set off the last laid, how long the
corridors run, how many ways round), *levels* (flat, or a level down by a stair, 2.6 metres), and *theme* (a tomb, a temple, a prison,
a vault: what its rooms are, the last room, whether its largest is a hall of pillars, how its doorways are hung, a prison's small rooms
cells). The last room, furthest from the gate, behind a portcullis, holds a chest; the place is named (*The Barrow of Hrothgar the
Unbowed*) and each room given a line said as it is come into. In the world medium is dealt more often than small or large (on the run
small was most often had, a dungeon there being a stop on the way down).

*Where caves stand* (`src/core/cave.ts`). First roughly, when the ways are laid (`caveSpots`): beside each way every thirty metres, on
either side, a mouth 22 or 27 metres off it facing it, the way in square to it or turned 25 degrees, tried on the world's lattice
(`trySite`): the land must rise from the mouth into the hill steeply enough for the tunnel's roof, five metres over its floor, to come
under it within sixteen metres; the camp before the mouth, a round 7.5 metres across its middle, must want less than a metre and a
fifth of cutting and filling on the whole; the land either side of the mouth must stand near the face's height (where it falls away,
the face of rock stood out from the hillside beside the mouth, a wall with nothing behind it); nothing may stand within reach: the
ways' beds, the water, and any place (a kilometre and a tenth from a valley head or a harbour town, whose land fills a square up to a
kilometre and a half across, eight hundred metres from the rest). The best spot of each stretch of eighty metres, kept 700 metres apart,
up to eight to a world (`?caves=` another number, `0` none). On `w2`, six spots, found in a quarter of a second. Then exactly, when
the walker comes within 500 metres and the land at a metre is in for ninety metres about a spot (`findCaveSite`, `src/worldwalk/caves.ts`):
the same test on the land as it is drawn, for mouths a few metres either way about the spot's and ways in turned up to twenty degrees
from it, the best kept; how deep the dungeon lies under the mouth (at least 2.5 metres, and 2.4 metres of land over every roof), and
so how long the tunnel is, at a grade of three in ten; and how far in the hole behind the mouth reaches. On `w2`, five of the six
spots took a cave; the sixth found none on the land at a metre. Each dungeon's seed is the world's and where its spot is (from its
number alone, seeds alike but for their last letter gave dungeons alike).

*How it is cut into the land.* The land at a metre is a lattice of heights, which can have no overhang, so the cave's first metres are
not under it but under a mound of their own (as on the run): the camp is levelled, and under the mouth and the tunnel's first metres
(`withCave`, laid into the squares after the houses' grounds, as one of them, and left level at half a metre, `caveOpen`); behind the
mouth a hole in the land as far as the tunnel is too near the surface (`inCaveHole`), where the squares' triangles are not drawn
(`squareBuilders`'s `skip`) and the body is not held by the ground (`WorldColliders`' `skip`); every point within three metres of the
hole is kept in every mesh of its square, as at a place's edge, so that no coarse triangle is drawn over the mouth from far off. Once a
cave is laid the land it changes is made again (`remakeAbout`, as when a place comes in), and a square that was asked for before a cave
near it was laid, and comes back without it, is asked for again. Nothing grows on the camp or the mound, and no tree stands within four
metres of them.

*What is drawn* (`src/render/cave.ts`, the downhill game's `Cave` less the skiing's: the ski rack, the horse, the orcs' ways, the snow):
the mound over the hole, turfed where it faces up, and the face of rock across its front with the mouth in it, the rock darkened and
warmed from the torchlit picture it is painted with; the camp, a fire in a ring of stones with its smoke and its light, logs to sit on,
wood stacked, a torch on a post either side of the mouth; the tunnel, its rock and its floor of trodden earth; the gate, a wall of
dressed stone; the dungeon, its floors, roofs, walls, stairs and doorways, a hall's pillars, its doors standing open and its
portcullises drawn up; what stands in each room as its kind has it (`src/render/dungeonProps.ts`, the run's props unchanged: barrels,
crates, coffins, bones, altars, candles, bookcases, banners, braziers, gold); and the chest. Inside, everything is lit by its torches,
worked out once for each point (`bake`), and by the day at the mouth, the light carried in and the campfire's, and by nothing else: the
world's pages light every standard material with their sky's picture of the world about it (`scene.environment`), which lit the
stone grey-blue as if in the open, so what is inside is made with a material that takes none (`CaveMaterial`). The mound and its face cast the sun's shadow from both their sides
(a material drawn from its front alone casts from its back faces alone: the mound cast none, and the face its own outline, the mouth a
hole of light in the shadow before it), and into the finer picture from the sun about the walker as a place does. A cave is built when the
walker comes within 240 metres, in 20 to 60 milliseconds (300 the first time, when its pictures are painted), and let go of past 360.

*Walking it.* What is solid of a cave, its stone, the mound and its face, and everything one would walk round as a post of six sides,
is one mesh with its tree of bounds among `WorldColliders.others`, so the game's own body walks in at the mouth, down the tunnel, up and
down the stairs and round what stands about, as it walks a place. The page keeps the body from sinking under the land, and lets it be
under the land where it is inside a cave. What each room is comes up as it is come into, the dungeon's name and tags at its camp, and
the chest opens when the walker comes to it. *Checked* in the browser on `w2`: the body, steered by a script along the way from the
camp to the chest (`__walk.caveWay(n)`: the fewest squares by the corridors, doorways and stairs), walked from the camp of the second cave (then seeded by its number:
*The Temple of the Winter King*, a medium chaotic temple on two levels, nine rooms, seventy torches) in at the mouth, down the tunnel from 75.9 to
73.4 metres, through the dungeon, down its stair to 70.8 and to the sanctum's chest, which opened, held up once only where the way's
point lay inside the sanctum's dais; and in the fifth, *The Hoard of the Mountain Witch* (five rooms on two levels), the same way with nothing in its way. In the console:
`__walk.caves()` (each spot, whether laid, how deep, what its dungeon is), `__walk.goCave(n, 'camp' | 'gate' | 'tomb' | 'room' |
'stair', room)`, and `?dungeon=small,tomb` asks every dungeon for those tags. `npx tsx tools/dungeonPlans.ts <out.html> [n] [seed]`
draws the plans of `n` dungeons of each size, of every layout and theme in turn, without a browser.

*The deeps* (asked: "Deeps next"). Caves now come in pairs where they can: to each cave kept, the best spot found 170 to 380 metres
from it and clear of every other cave (`caveSpots`, `PAIR`); on the downhill run the two caves of a run that parts were a hundred to
three hundred metres apart, and the world's caves, seven hundred and more, would have had the deeps run under valleys and a hundred
metres down. Each dungeon of a pair has a way out cut toward the other (`dungeonOf` with `toward`, `cutDeepDoor`), and the deeps
between the two doors (`deepDoorOf`) are planned once both caves are laid and the walker is near either (`planDeeps`,
`src/core/deeps.ts`, horsemountain's plan unchanged: ways down and up of seven kinds, among them a chain lift; chambers of eight; side
ways to named rooms and ways round; torches, braziers, pools and chests), under the world's lattice less three metres, which is the
same however much of the land at a metre is in. A cave waits for its partner to be laid before it is built (its dungeon is laid with
or without its way out), up to half a minute; a cave whose partner finds no place on the land at a metre has no deeps. They are drawn
by `src/render/deeps.ts` (horsemountain's `Deeps`, less its foes), with the material that takes no light from the sky's picture.

The body does not walk the deeps' stone, which is open over the chasms and the shafts, but a floor made for it from the plan
(`Deeps.solid`): at each metre of every line as broad as may be walked there, sloping as the line rises and falls, with a rail either
side a little over a head high, left out where another stretch may be walked just past it (where a side way leaves, inside a bend, in
a chamber), the lines' ends closed but at a door and where a side way leaves or comes back; as horsemountain's `walk` kept one on foot
within that breadth. A lift carries the body on its platform (`stepLifts`; its platform among what the body stands on, made again as
it moves, `liftSolid`), comes when called from along the way, and will not carry one again until they have stepped off it (stood
still on it once there, they were carried straight back). Walls stand about its well on the three sides the way does not come from,
the platform's breadth out (a wall across the way's end, through the well's middle, stood where the lift sets one down: put out of it
into the well, the body fell, was put back and fell again, found by the person trying it). One fallen from the ways all the same is
put back on the floor of the stretch nearest, judged by height as well as place (`rescue`; judged by place alone, one come down a lift
was put back at its top). What each place is called is said as it is come into, and a chest opens when the walker comes to it.

What is drawn underground (asked: "it draws over a million triangles in the depths, so culling is not working?"): of some five million
triangles in the scene, the world above was drawn behind the rock, and the deeps' stone was four meshes reaching from one end of them
to the other, never left out. Now every cave and the deeps are drawn on a layer of their own as well (`UNDER_LAYER`), and while the eye
is shut in under the land (in the deeps, or in a dungeon out of sight of its mouth: `WorldCaves.buried`, `Cave.shutIn`) the camera
draws that layer alone; the finer picture from the sun is not drawn again (a million triangles every few seconds, as the land about
changed); the world's air is off (its haze and its mist, reckoned by distance and height, lay over the deeps' halls as over a valley,
pale from end to end). The deeps' stone is cut into pieces fifty metres square, and every instanced mesh of what stands about in them
into as many as there are such squares its copies stand in (`splitByCell`, `splitInstances`). *Measured* by the renderer's own count, standing in
`w2`'s deeps between caves 8 and 9: 100,000 to 440,000 triangles a frame, as much of the deeps as is in view, with no frame more,
where every frame had been 350,000 to 440,000 and one in three some 1.3 to 1.6 million.

*Checked* in the browser on `w2`: four pairs found; deeps between caves 1 and 2 (1,074 metres, 620 of them the way through, seven side
ways, planned in 32 milliseconds and built in 1.2 seconds) and between 8 and 9 (815 metres; built in 0.9 to 1.3 seconds); caves 4 and
5 found no place, and their partners have none. The body, steered along the way through by a script (`__walk.deepsWay(n)`), walked
the deeps between 8 and 9 from the way out of cave 8's dungeon to cave 9's door, 623 metres, never under the way's floor, stepping
round five boulders standing on the line; and, with another seed (`?deeps=lift 2`), rode its chain lift down from 36.6 metres to 7.0,
stood still on it at the foot and at the top, ten seconds each, without being carried off or falling, rode it up again, and walked
the rest, 691 metres, through cave 9's door into its dungeon. In the console: `__walk.caves()` (now `{ caves, deeps }`),
`__walk.deeps(n)`, `__walk.deepsWay(n)`, `__walk.goCave(n, 'exit')`, `__walk.lattice(x, z)`; `?deeps=<seed>` lays every pair's deeps
from that seed instead.

*Checked without a browser* (stage 0 of document 7, 4 December 2026). `npx tsx tools/caves.ts <world> [most]` makes a world and its
squares at a metre about each cave spot as the walk page does (their pictures are not painted where there is no canvas), and drives
the page's own `WorldCaves` frame by frame with the game's body standing where a walker would: each cave laid on the land at a metre
and built, each pair's deeps planned and made; the body walked from the camp in at the mouth, down the tunnel and through the dungeon
to the chest, which must open, and through each pair's deeps from one dungeon's way out to the other's, on the deeps' floor. It
reports where the body stopped and any frame the caves held longer than a tenth of a second, with what was done in it (`DEBUG=1`
before it says what the body ran into, and draws the dungeon's lattice about it). The way to the chest is now found on a grid of a
quarter of a metre over the dungeon's floors, round what stands in the rooms (`Cave.wayToChest`, which `__walk.caveWay(n)` uses too);
from square to square by their middles, it ran into the furniture. On `w0`, `w1`, `w2` and `w3` every cave was walked to its opened
chest (six, six, eight and four caves) and every pair's deeps walked through (six). What it found, all mended:

- A shrine's altar, a library's or a guardroom's tables, or the last room's furniture could stand across a doorway or before the
  chest, so that the body could not get by. Each room's floor is now a grid of a fifth of a metre of where a body fits (`RoomFloor` in
  `src/render/cave.ts`), and a piece is laid only if every opening of the room, and the spot before the chest, stay joined with it
  standing; an altar is set against whichever wall leaves them so. What stands on a table is laid only with its table, a crate stacked
  only on its crate; the random draws are made in the same order whether a piece is laid or not, so nothing else in the dungeon moves.
- In the deeps, a mine cart could fill a narrow way: carts are laid only where the way is a metre and three quarters broad there and
  either side. A hall's statues and the rest of a chamber's set pieces could stand on the way: they are kept off it by their own reach
  (`DungeonProps.reach`).
- With two caves within building distance of the walker only the first was attended to, and the other's deeps never came: the cave
  attended to is the one the walker is in, else the nearest built.
- A cave spot found past the edge of the squares at a metre never had its land, and so no camp and no hole: spots are kept 150 metres
  inside them (`insideSquares`).

*Made over frames.* The deeps were built in one go, about a second on the page's thread, felt as a stall. Document 7 had them built in
a worker; that would want their meshes and pictures made away from the page and sent across, so they are made a step at a time instead
(`Deeps.steps`, as `meshSiteSteps` makes a place), some four milliseconds a frame (`MAKING`), and hurried only when the walker is in the
cave within fifteen metres of its way out to them (`HURRY`; hurried wherever in the cave, one frame took 385 milliseconds). And no
frame lays a cave, plans deeps and builds besides: one long piece of work to a frame. The longest frames left, measured by
`tools/caves.ts`: building a cave, 100 to 230 milliseconds; laying one, 100 to 150; planning deeps, 80 to 125; the deeps' heaviest
single steps, laying their vaults some 75, their furniture 65 and what is strewn about 50. These are left for document 7's stage 2.

*On the maps.* The world's ink map (`M` on the walk page) draws each cave by its mouth (or its spot, until it is laid), as an arch, red
once it has been visited and with a gold mark once its chest is opened; and the deeps once walked, as a dotted line between their caves.
The plan in the corner draws the dungeon's plan in a cave and at its camp, and the deeps' in the deeps, with the walker on it
(`src/maps/underPlan.ts`, from `Cave.planOf` and `Deeps.planOf`).

*Timed* (`__walk.time()`, frames drawn back to back, on `w2` at cave 8, *The Hoard of the Mountain Witch*, at 1228 by 921 with
WebGPU, in a pane that was not shown and with two checks running beside it, so roughly): at the camp, 33 milliseconds a frame (the
worst 62), as the walk page takes at a place's door; in the dungeon before the chest, 9 (the worst 18), where only the caves' layer is
drawn.

*Not done.* The foes and the loot are horsemountain's still; every dungeon so far lies at the least depth, its tunnel some fifteen
metres long, the hills beside the ways rising well over it.

## A ski run in winter

Asked, of the downhill run's page (`lab/slope.html`): "a 100m wide nearland slice of our actual winter gameworld starting on high
slopes at suitable location, no buildings or locations"; and, earlier, that skiing, by people and by horses, is heading for "the
world game winter mountains and hills". A run is found in a world (`src/core/skiRun.ts`, `npx tsx tools/skiRun.ts w2 [folder]`) and
its slice kept for the page (`src/core/skiSlice.ts`, `public/slopes/w2.json`): the world's near land at a metre as the walk page
makes it, under snow, fifty metres either side of the run's line, and the land and country about it coarser. What the search showed
of the world's land: its range is walls, at 200 to 500 metres seven tenths or more of it steeper than 36 degrees over sixteen metres,
its glens floored flat, its tops rounded but narrow; nowhere in the range does a band a hundred metres broad stay skiable for long, and
the first run found in `w2` started at the range's foot, at 319 metres, and crossed the upland to the sea (`plan`, item 74). Asked
then for a skiable path of twenty metres within the hundred drawn, down a crest if it could, and allowed to bring the land above 300
metres lower, the run found comes from beside the highest summit, at 832 metres, down a spur's crest into a glen (item 75), on land
brought to half its height above 300 metres in the slice alone. A world whose mountains could be skied as they stand would want its
range worn into broader shoulders and cirques, or less high. The page does not stream the world; it is a slice, made once, of the land
as it is now, and is made again when the land changes. Its kickers stand where the land after them falls away enough to land on,
and the page's demo run is flown over them by a pilot, landing a 720, a backflip, a backflip 360, a ski jumper's flight, a cork 540
(to switch), a switch 540 and a mute grab off the seven on `w2`'s run (`plan`, items 79 to 82): on this land, at a lined-up 61 km/h, each comes round at the
first try but the backflip 360, which off its kicker at that speed has too little time in the air and is taken again faster.

## Where next: the land, and places that fit it

Asked: "do we need better noise/fractal/erosion algorithm for terrain? also we should adapt the
locations maybe better to the landscapes generated somehow; the location layouts should be anyway
adaptable".

**The land.** *Done: it is now lifted and worn by its rivers, as described above.* What it was made of before: value noise summed in octaves (plain, Quilez's eroded, and ridged),
its coordinates warped; worn by drops of water and by frost on each lattice; the great valleys and the
straths drawn as two families of wandering lines running inland, the bay a sunk hollow, the fjords cut
down the straths, and hollows breached where they would not drain. What shows of its limits: the
drainage is drawn, not formed, and its valleys come at an even spacing two ways; the shelf's islands come
out of one noise with a narrow range of sizes, few of a house's size at the one sea level; value noise
keeps something of its lattice, and the drops, worn at one scale within fixed limits, cut gullies all
alike. The one change that would answer most of it is to make the land as land is made: lift and
erosion by rivers, solved together (Cordonnier, Braun, Cani and others, "Large Scale Terrain Generation
from Tectonic Uplift and Fluvial Erosion", 2016): the ground lifted at a rate the zones set (fast under
the range, slow by the coast, sinking at sea), each point worn by the river through it in proportion to
the ground draining through it and the fall, step after step, with the slopes crept down between; so
that rivers branch as rivers do, ridges stand between them, valleys drain to the sea by their own making,
and a sea level drowns their mouths into inlets and their hilltops into islands of every size. It would
take the place of the drawn valley lines, the bay's hollow, the fjords' cuts and most of the breaching;
the drops would stay for the finer wear. On a lattice of 16 metres (some 235,000 points) a step is some
tens of milliseconds, and a hundred or two steps are needed: seconds, as the wear takes now. Smaller
things: gradient noise in place of value noise where the lattice shows; at a metre, detail laid along
the way water runs rather than the same every way.

**Places that fit the land.** *Begun: the searches ask for ground a house can stand on, and its ground
is fitted (levelled, terraced) to the land found, as above. The places' own layouts (where the sites put
their cottages, ways, landings and the rest) are still each site's own, and are fitted when the sites are
built from the world (step 3).* As it was: each kind of place still wants a shape: an island of so many hundred
metres with a shoulder at a set height, level within twelve metres over the house's ground; a valley head
with walls and a fall; a mountain top drawn whole, its rim and ridge and summits. The land is searched for
that shape, and seldom has it. The other way round: find ground a house can stand on and a way to come to
it, and let the place take its layout from what is there: the house's level ground fitted to the flattest
ground near, terraced where it must be, and the plan of the house chosen from several to suit it; the
landing in the nearest sheltered cove the coast actually has; the way up a ridge the land actually has, or
round the hill if it has none; the outbuildings where there is room. So a search asks less (ground that
can be built on, and a way to it) and finds more, and every place is the land's. This is step 3 below, and
it should come before step 4: the mountain top, which was drawn whole, was the furthest from it. (Since 19 November 2026
its land is the world's, its house's ground fitted into it, and its ridge the one the land has: below.)

## Open questions

- **How the squares are kept.** Heights to a centimetre in sixteen bits are half a megabyte a square of
  512 metres; the whole world 128 megabytes, if every square were visited. Kept by the browser for the
  world's seed, and dropped when another world is wanted, or kept for a few worlds.
- **Whether the tiles of 5 metres are still needed** once the squares at a metre are: the searches for
  islands and valley heads are written for 5 metres, and the squares are made from them.
- **Whether a place's own land should be changed where it was found.** An island's cliffs are cut and
  its house's ground levelled in the island's own land; seen from elsewhere, the world shows the island as
  found. With the squares at a metre, that cutting could be done in the squares themselves.
