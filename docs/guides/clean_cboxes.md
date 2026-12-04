# Clean collision boxes: a guide

*Written 2026-12-04 (b1105pv) for whoever builds or mends a map's collision next: a person, a later session of the same
assistant, or another tool. It holds what the project has learnt about collision boxes ("cboxes") from Town's first
readings in October 2026 to CQB, Camp and Town's rework in December: what the user asks of them, in their own words;
what a box is to the game; the rules the clean ones are built by; the two ways of building them; the checks that have to
pass; and the traps that were fallen into. Read it before making or changing any map's boxes.*

*Every number here was true of the build named beside it. The game changes: read a number again from the code or
measure it again before relying on it. The records behind each statement are named, so the full story can be read.*

---

## 1. What is asked, in the user's own words

The same two demands come back through the whole history, always together. They are quoted here as the records hold
them, because the wording is the specification.

**Simple.**

- "remake the whole TOWN map again, with very simple geometry cboxes that MATCH THE VISUAL" and, the same day, "very
  simple geometry cboxes that MATCH THE VISUAL … I bloody mean it" (2026-10-29, Town; `docs/history/maps.md`,
  `shared/tools/maps/README.md`)
- "use simple c boxes in this map, simple geometries" (2026-10-29; `docs/history/maps.md`)
- "This two vehicles' cboxes are too complicated and have weird gaps not matching its visual. Simplified these two
  vehicle's cboxes. No need to be pixel accurate." (`docs/history/9.9.md`)
- "the crate cboxes are too complicated; a simple square there would do." (`docs/history/9.6.md`)
- "Replace the cboxes of these two cube clutches to one simple cube cbox for each." (`docs/history/9.9.md`)
- "The cboxes are way too much for a thin pole." (`docs/history/9.6.md`)
- "I want very simple cbox layout for the tunnel ... no weird layers inside" (2026-11-01; `docs/history/maps.md`)
- "simple geometry cboxes will do. I want to make the map lightweight to make the online games as smooth as possible.
  No need to be pixel level accurate." (2026-12-03, CQB; `docs/history/1.0.2.md`, b1105pd)

**And as big as what is seen, no bigger and no smaller.**

- "keep the cbox geometry simple, but they gotta match the visuals" (2026-10-29; `box_audit.mjs`)
- "This cbox seems unnecessary. no object visual here" · "blocking the way when there's nothing there." · "These are some
  more un-needed high pillar cboxes." (`docs/history/9.6.md`, `9.9.md`)
- "I don't like invisible cbox here." · "i hate the invisible cbox as well. so adjust the mini fence visual to match the
  cbox." (`docs/history/9.9.md`)
- "These few cboxes should be as high as the container instead of being higher than container." (`docs/history/maps.md`)
- "The neon sign attached to the catwalk needs no cboxes at all" (`docs/history/9.6.md`)
- After playing the first CQB, which had been built on "No need to be pixel level accurate." alone: "Make these cboxes
  more similar to the visual; they should be jump-over-able", "make the corner cboxes more aligned with their
  visuals.", "cbox not aligned with the visual enough.", "These cboxes pieces are too big; not matchging the visual
  enough.", "this specific one's cboxes should be a bit more accurate." (2026-12-03; b1105pe to b1105pg)
- Of Town's first rework trial, where a wall under a sloping skylight had become two steps standing over the slope:
  "the rightest one is not good. This kind of accuracy is still needed." (2026-12-04; b1105pt)

**And a body must behave as the picture promises.**

- "sometimes i can jump through a window, sometimes i can't. should be abled" · "unit can slip through this wall by
  jumping on the object next to it." (CQB, b1105pe)
- "seal this gap with cbox so the unit won't fall into the gap between two containers with no route to get out. Unit
  should be able to walk between this gap on the top of two containers" (2026-11-02; `shared/tools/maps/README.md`)
- "unit will stuck in some kind of layer when jump in this tunnel" (2026-11-01) · "how hard is it to make an un-fallable
  roof with simple cbox geometry" · "the sides are not blocked so the unit walks into the cboxes" (`docs/history/maps.md`)
- "the barrels should be able to jump onto" (CQB, b1105pf) · "The bottom legs of this water tower should be passable.",
  "Make the tent enterable.", "this vehicle should be gradually jump-on-able." (Camp, b1105pk)

**How to read the three together.** "Simple" and "no need to be pixel accurate" are about HOW MANY boxes a thing takes
and how finely its surface is followed. They were never leave to let a box stand where nothing is seen, to leave a seen
thing without a box, or to make a thing behave unlike what it looks like. Every time simplicity was bought with a box
that stood out of its thing, the user sent it back. So:

> **A box is as big as what is seen and stands only where something is seen. One box says a thing where one box can;
> where it cannot, a few boxes do, each still the size of what is seen. What a player expects to cross, climb, enter,
> stand on or shoot through works that way every time.**

How fine is "what is seen"? The records give working measures, not a law: a box standing 20 cm out of a wall was seen
and refused; 5 cm passed; a sandbag wall's end stepping down a layer at a time (25 to 30 cm a step) had to be followed;
gaps under half a metre between two rails could be closed; a mound 0.3 m high is looks alone. When in doubt, make a
picture of the model with the boxes over it (section 6) and look at it the way a player would. If it would be reported,
it is wrong.

---

## 2. What a box is to the game

A builder needs these facts before drawing one box. They are read from `shared/src/sim/physics.js`, `arena.js` and
`constants.js` as they stood at b1105pv.

**The data.** A modelled map's collision is one file, `client/public/maps/<mapKey>_data.json`, with two lists. Lengths
are in **units, 4 to a game metre**, about the map's own origin, with the street at height 0.

```json
{ "obstacles": [ { "minX": 0, "maxX": 8, "minZ": 0, "maxZ": 2, "minY": 0, "maxY": 12 },
                 { "minX": 10, "maxX": 14, "minZ": 0, "maxZ": 4, "minY": 0, "maxY": 5.2, "topBuffer": 0.8 },
                 { "minX": 20, "maxX": 30, "minZ": 0, "maxZ": 0.5, "minY": 0, "maxY": 4, "topBuffer": 0.8, "noProjectile": true } ],
  "surfaces":  [ { "minX": 9.92, "maxX": 14.08, "minZ": -0.08, "maxZ": 4.08, "maxTop": 5.2, "type": "flat", "top": 5.2, "lid": 1 } ] }
```

| In the file | What it is | What the game does with it |
|---|---|---|
| a box with no `topBuffer` | **a wall** | holds a body until the body's middle is 4 units over its top; never stepped onto |
| a box with `topBuffer` (0.8 in the data) | **a thing with a top** | holds a body only until its middle is that far over the top, so a jump clears a low one |
| `noProjectile: true` | **a box for bodies alone** | rounds and eyes pass it: a rail, a low fence, a pad, a slot filler |
| a box with `maxY` of 90 or more | the world's edge | left alone by every tool |
| a surface, `type: "flat"` | **a floor** at height `top` | a body stands on it |
| a surface, `type: "plane"` | **a slope** | the same, its height read at the point |
| a flat surface with `lid: 1` | **a lid**: the floor on a box's top | written 0.08 units wider than its box on each side |

At load (`markFloorTops`) a box with a `topBuffer` and a floor within 0.3 units of its top is marked a floor top: a body
whose feet are within a step of that top is not held by the box and is stepped onto it. **A thing without a lid is a
thing nothing can stand on**: a body that jumps at it is held against it until it is far over the top, or slides off.

**What a body is.** A cylinder of radius 1.15 units (`FIGHTER_RADIUS`) with its middle 2.45 units over its feet
(`GROUND_BASE_Y`). It walks onto any floor no more than 2.6 units (0.65 m) over the one it stands on
(`SURFACE_STEP_HEIGHT`); anything higher takes a jump. A jump's top was measured on b1105pe at 5.10 units with 33 ms
steps, 5.37 with 16 ms and 5.61 at the limit, and the step rule adds 2.6: a top about 7.97 units up is the highest an
ordinary unit lands on from the ground, and the high-jumping unit reaches about 10.5 to 11. Measure these again
(`movetest`-style, section 6) before placing tops by them.

**How a box holds a body** (`boxHoldsAt`, `resolveUnitObstacleCollisions`):

- A box holds a body whose middle is no more than 2 units under its bottom and no more than its `topBuffer` (4 for a
  wall) over its top. A body passes under a box whose bottom is 2 units over its middle, about 4.45 units over its feet.
- A body that overlaps a box is pushed out by the shortest way. If its MIDDLE is inside the box and it was outside at
  the tick's start, it is put back; if it was not, it goes out through the box's **nearest face**, a radius beyond it.
  That is how a body gets through a thin wall: pushed out of a thing standing against the wall, it lands past the
  wall's middle, and the wall then puts it out on the far side.
- The boxes push **in the list's order**. The last box to push has the last word of the tick.
- A body never rests in a box: if the pushes leave it inside one, it is put back where the tick began.
- Where no floor covers a point, the street (height 0) is the ground. A floor over a hole has to be in the data.

**What boxes cost.** Every body's move, every round's flight and every bot's line of sight asks the boxes near it. On
Town's first data (7,084 boxes) a tick of a bots' 2v2 cost 0.45 to 0.48 ms on the test machine and 48% of that was
asking the boxes; on CQB (1,023) and Camp (848) a tick cost about 0.1 ms, a quarter of Town's. Town's rework (4,420)
took 30% off its tick (b1105pt). So fewer boxes do make the game's own work lighter and its files smaller.

**What they do not buy.** On 2026-12-04 the live server's stalls were measured and found to be its hosting plan's
processor allowance, enforced in 100 ms windows, not the time a tick takes: they came as often on Camp's 848 boxes as on
Town's 7,084. Do not promise smoother online play from fewer boxes on that plan. Clean boxes are worth having for what
they are: right behaviour, small files, a lighter tick.

---

## 3. The rules

Each rule carries the case that taught it. The cases are in `docs/history/1.0.2.md` (b1105pd to b1105pg for CQB,
b1105pj and b1105pk for Camp, b1105pt for Town) unless another record is named.

**R1. Build from things, not from triangles.** A box stands for a thing a player would name: a wall panel, a crate, a
barrel, a car, a tent, a lamp. Town's first data was a reading of the model's triangles: a wall came out as a row of
slices a quarter metre long, each to its own height, and 78% of its 7,084 boxes were under 0.25 m² on the plan. Where a
scene has its things as objects, start from the objects (section 4). Where there is only a merged model, find the things
first (pieces joined by shared corners, pieces that touch joined into things) and work thing by thing (section 5).

**R2. A box is its own thing's size, about its own thing's middle.** Not the bounds of a leaning or lumpy thing, not one
box round several things. Cases: barrels standing together as ONE box as tall as the tallest made a whole huddle 1.7 m
high because one barrel stood on another (now a barrel is its own box, from its own foot to its own top); a pallet
leaning on a wall as its bounds was a block as high as its top edge; a turned crate needs three slabs, a tyre is 0.86 of
its square, a heap of sand 0.7.

**R3. Where one box cannot say a thing, follow its own shape in a few boxes.** Sample the thing's mesh and cut it into
runs, each run a box to its own height:

- a thing no one box tells (a leaning pallet, a heap, rubble, a sandbag arc): its faces on 10 cm cells, cut into rows,
  a run ending where the height steps 0.3 m;
- a sandbag wall: its LEVELS are the heights that 10 cm or more of its length agree on; each run of one level is a box
  as wide as the mesh is there. Its ends then step down a layer at a time, and each step (0.25 to 0.30 m in the scene)
  is under what a body walks up, so the end is a stair;
- a vehicle: its height on its middle line every quarter metre, parts of one height each a box of the vehicle's own
  width there: a jeep is bonnet, cab and tail, each a thing to stand on;
- a panel set askew to the axes: a stair of small boxes along its own line (every 0.2 to 0.3 m), never two fat boxes.

**R4. Join boxes only where nothing of the shape changes.** Several boxes become the one box around them only when that
box stands out of them NOWHERE: each of its six faces is made of the boxes' own faces there. This is the rule Town's
rework was accepted on. Measures that passed: faces within 5 cm; gaps between the boxes no wider than half a metre
closed. What follows from it: a facade's slices of one height in one plane are one wall; a block and the block on it
are one block; **a wall under a slope stays the row of slices that follows the slope**; a doorway stays open; an L
stays two walls. Two looser rules were tried first and refused: *every point of the joined box within 25 cm on the plan
and 50 cm in height of a box* made steps stand over a gable; *25 cm on the plan, heights kept* left a wall's box 20 cm
out of its wall.

**R5. Never join across kinds.** A wall, a thing with a top, a box for bodies alone and the world's edge are four kinds.
Join a kind with itself. A box carrying a mark a tool does not know is left exactly as it is.

**R6. Every thing a body can land on carries a lid, whatever its width.** The first CQB left thin sills and sliced props
without one, and they were never crossed. A joined box has ONE top and one lid: the height most of its top FACE lies at
(asked of the boxes that make the top face, not of every box: asking every box cut a truck down to its chassis). So a
terrace's block joined with a kerb stone 2 cm taller stays under its own floor instead of standing over it.

**R7. Decide what a body does at each kind of thing, then prove it.** Nothing is left to how the numbers fall.

| The thing | What a body must do | How it is built |
|---|---|---|
| a window in a panel | jump onto the sill and through, every time | two sides, a sill with a lid, a lintel; the opening found in the mesh by rays, not by the panel's name |
| a low thing (bags, a barrel, a low wall) | jump onto or over it | its own height, with a lid |
| a stair, a stepped end | walk up with no jump | steps under 2.6 units each |
| a doorway, a tent's door | walk through | 1.1 m wide or more: room for a body and for the route grid's cell |
| a thing on legs | walk under | a post where each leg stands, the body a box in the air, nothing between |
| what hangs over a way through | pass under, also at the top of a jump | no lower than 2.12 m in the scene (at 2.00 the high jumper's head met it) |
| a row of blocks a hand over a jump's reach | be stopped (the high jumper gets on) | one box the row; say so in the record |
| a rail or a low fence | be stopped; rounds pass | `noProjectile` |

**R8. No top at the edge of a jump's reach.** A top a body just reaches at one tick length and just misses at another
lets the body in for a tick and holds it the next. On b1105pe a lidded top between 7.55 and 8.30 units (10.40 to 11.10
for the high jumper) was moved to the nearer end of that band, 6 cm at the most.

**R9. No way through a wall.** Four things together, each from a measured failure:

1. **A pad between a thing and the wall it stands against**: a box for bodies alone from the wall's far face to just
   short of its near one, as tall as the thing, with a lid, along the thing's own span only. The thing's box ends at
   the pad. A body pushed into it rests on the thing's side.
2. **The walls and pads last in the list**, so theirs is the last push of every tick.
3. **No slot narrower than a body between two things**: a slot under 0.42 m in the scene (a body is 2.3 units wide) is
   a box of its own for bodies alone, as tall as the lower neighbour, lidded. A hand-wide gap is closed by moving the
   thing's own face to its neighbour's.
4. **Every thing's box stands on the ground.** A crate on a crate as a box in the air let a body on the ground in under
   it where it hung a hand past the lower one.

Tried and dropped, so do not try them again: the thing's box cut clear of the wall with the slot left open; a box of
its own in that slot; the wall made thick behind the thing (it cut every wall into pieces and stopped rounds short);
the walls first in the list.

**R10. What a body stands on must not be within reach of boxes that throw it.** A tent's stove was a lidded thing under
the roof's overhang: a body on it was inside the roof's boxes' reach and was put out through the tent's end wall. It is
a block now. Roof boxes that began at the ground stood as an unseen wall under the eaves: a roof's boxes begin at its
eaves.

**R11. What nothing can touch is not in the data.** A reading of triangles keeps a wall's inner face, a window bay
behind its glass, the floor of a shut house. Flood the open air from the sky (section 5, step 1) and drop every box
and floor it does not reach; after joining, drop a box held wholly inside another of a kind that stops at least as
much. The flood errs toward keeping: a crack one cell wide lets the air in.

**R12. Leave no trap.** A place a body can get into and not out of is a fault of the data: a slot between two
containers, a pit beside a trailer, a trench under a slit 9 cm wide. Seal it or give it a way out, and look for such
places with the route grid (a floor no walk or jump link leaves) and with bots' matches that run to their time cap.

**R13. A thing comes whole or not at all.** A vehicle's wheels, turret, gun and load go where its body goes: a first
Camp had a tank's gun without its tank. At the map's edge a thing either stands inside with all its parts or is left
out of model and data alike.

**R14. Looks alone stay looks.** A mound 0.3 m high, tall grass, a tent's ropes, a gun barrel over every head, a neon
sign on a catwalk carry no box. Low flat things (a pallet lying flat, a tyre) are walked over. Say in the record what
was left without a box.

**R15. In a rework, give nothing up unseen.** The new data is compared with the old on the open air (section 6): no
box of the old may stand in the new data's open air, and every place the new holds that the old left open is listed and
looked at. What changes on purpose is named in the record.

**R16. A thing taken out goes whole, from the picture and from the data alike.** Its triangles leave the model; its box
and its lid leave the data; and what was built against it is made again: a neighbour's face that had been moved to
meet it, a slot box or a pad beside it. Make the data again from the plain boxes without the thing rather than cutting
the data by hand, then compare: only that thing's own entries may differ. Camp's one block between two rows of blocks
(b1105pw; user: "Remove this one specific sand basket (is it what it's called?) visually and physically in Camp."):
one box and one lid fewer, every other entry the same and in the same order; in the model the block's own two pieces,
119 triangles (`shared/tools/maps/glb_drop_pieces.mjs`), and no other byte of the file changed. Then the grid is built
again, the tests that count are set, and a body is walked through where the thing stood.

---

## 4. The first way: build from a scene's own things

This is how CQB and Camp were made, from the bought *Military Forest* scene's Blender file. It is the cleanest way and
the one to choose whenever a map's source still has its things as separate objects.

1. **Read the scene with its scripts off** and list its objects inside the map's crop: name, mesh, place, turn, size.
2. **Write one plain box, or a few, for each thing**, in the scene's own metres, each tagged with its kind: `wall`,
   `askew`, `lintel`, `sill`, `prop`, `bags`, and a group name where several boxes are one thing. This list of plain
   boxes (the session called it the proxy) is the thing to look at, test and argue about. The rules of section 3 are
   applied here, kind by kind:
   - a straight run of panels in one plane is one box; a panel with an opening is its two sides, sill and lintel;
   - a prop is its own size about its own middle; a barrel its own box; a pile of flat things one box from the ground;
   - whatever no box tells follows its mesh (R3);
   - a row of like blocks standing in line is one box (Camp: 237 blocks, 17 boxes);
   - a tent is its walls read from the mesh between 0.25 and 1.3 m, where a body meets them, with a doorway, and its
     roof from 2.2 m up; a building its walls' outline and its roof in steps from the eaves.
3. **Write the data from the plain boxes** at the map's size: walls plain, things and sills lidded, then the pads, the
   slot boxes and the hand-wide gaps (R9), the tops moved off the edge of a jump's reach (R8), and the list ordered
   with walls and pads last.
4. **Join only what touches** (within 3 cm) and makes one box. A gap between two panels stays a gap.
5. **Build the route grid** (`shared/tools/maps/navgrid_build.mjs`) and set the homes (`spawn_set.mjs`).
6. **Run the checks** of section 6. Then play it, or have the user play it, with the collision view on.

Scale once, at the end, and scale the model and the data together: CQB and Camp are drawn 1.5513 times the scene (the
user's pick with PT's map scale test), so a scene metre is 6.2053 units there and every height rule has to be worked
in units at that size.

The generators that did this (`build_cqb.py`, `build_camp.py`, `proxy_data.mjs`) read the bought scene and are kept
with it, outside this repository; `shared/tools/maps/README.md` names them in its table. The rules above are what they
do.

---

## 5. The second way: rework a reading

This is how Town's 7,084 boxes became 4,420 (b1105pt). Use it when a map's data is a reading of a merged model and
the model has no objects to build from. The four steps ran in this order.

**Before anything: find the things.** Each mesh's triangles are joined into pieces by shared corners (corners welded
by position), and pieces whose boxes touch or lie within 10 cm are one thing. Town's 52 merged meshes fell into 3,107
pieces and 192 things: a building, a car, a lamp, a terrace. Each thing gets its bounds, its node's group name and from
that a kind (building, vehicle, prop, tree, billboard, ground). A box belongs to the smallest thing whose bounds,
grown by 0.3 m, hold the box's middle. A box that belongs to no thing is left as it is.

**Step 1. Drop what nothing can touch (R11).** Cut the map into cells a quarter metre a side. A cell is shut where a
box stands in it (a box for bodies alone does not shut it), where a floor or a slope lies in it, and under the street
where no floor lies lower. The open air is every cell joined, face to face, to the sky over the map. Keep a box with
open air in a cell beside it or in it, and a floor with open air over it. Town lost 455 boxes and 252 floors here.

**Step 2. Join by faces (R4, R5, R6).** Within one thing, group the boxes by kind: a wall; a thing with a top (and
which `topBuffer`); either of these for bodies alone. Each box starts as a group of its own. Then, pass after pass
until a pass joins nothing:

- for each group, smallest first, list the groups of the same thing and kind within reach of it (half a metre);
- try them in order of how little empty room the box round both would add, eight at the most;
- join the first pair whose box round both passes the faces test: for each of the box's six faces, take the member
  boxes that reach that face within 5 cm, lay their outlines on the face (each grown by 5 cm), close gaps up to half a
  metre, and ask that the face be wholly covered.

A joined box takes the kind's marks, one top by R6 and, where half or more of its members' plan carried lids, one lid
0.08 units wider than itself; the members' lids go. Floors that are no thing's lid (the ground's own) are joined the
same way, each height by itself, within 6 cm on the plan; two slopes join only where both lie in one plane and tile a
rectangle.

**Step 3. Drop a box in another's shadow (R11).** A box goes when one other box holds it but for 0.05 units and stops
at least what it stopped (a wall for a wall or a thing; a thing for a thing). Never a box for bodies alone, the world's
edge or a box with a mark of its own. Its lid goes with it. Town lost 51.

**Step 4. Step 1 once more**, for what the joining shut in.

**What came of it on Town**: 4,420 boxes and 4,818 floors from 7,084 and 7,538; the file 947 KB from 1,518. Some 1,400
of the boxes left are rows of slices under slopes, kept on purpose (R4). An earlier guess of about a thousand boxes
was what Town would hold if every thing were one box, which the accuracy asked for does not allow: say so before
promising a count.

The scripts that ran these steps are kept in `shared/tools/maps/rework/` since 2026-12-04. Its README has the two
commands that make Town's stored data again, byte for byte, and what another map needs changed in them.

---

## 6. The checks

Data is not done until these are shown. The pass marks are the ones the accepted maps met.

| The check | How | The mark |
|---|---|---|
| **The fit** (a new map) | the things' own footprints on 5 cm cells against the boxes | boxes cover 95% of what stands half a metre or more; no thing's box lies 30% or more where nothing is seen |
| **The picture** | the model with the boxes drawn over it, from several sides: `shared/tools/maps/box_view.cjs`; the game's own collision view on PT | looked at as a player would; anything that would be reported is mended first |
| **Boxes where the model shows room** | `shared/tools/maps/box_audit.mjs`, `phantom_boxes.mjs` | none that fills a place a body could stand by the model's look; no pillar with no face in it |
| **The open air, old against new** (a rework) | `shared/tools/maps/rework/town_reach.mjs` with `AUDIT=`: one data's boxes laid on the other's open air in 25 cm cells, both ways | nothing of the old in the new's open air; the other way listed and looked at (Town: 9 boxes, 1.6 m³, all closed gaps) |
| **The floors, old against new** (a rework) | the same tool with `FLOORS=`: each data's floors under its open air asked of the other, point by point | the differences listed in m² and looked at (Town: 10.6 m² gone, 26.4 m² new, strips in closed gaps) |
| **The route grid, old against new** | the grid built again; `shared/tools/maps/rework/nav_diff.mjs` compares the nodes on EVERY layer, not the highest floor alone | Town: 21 old-only and 15 new-only of 15.5 thousand, each at a wall's foot or a high top |
| **Windows and low things** | a body driven by the sim's own rules at every window from both sides, walking and sprinting, the jump pressed at three distances; at every low thing from four sides | every window every time (CQB: 496 of 496), with the ordinary unit, the high jumper, and 16 and 33 ms ticks |
| **The random test** | bodies that turn, sprint, jump and dodge at random, half the time straight at the nearest box, over millions of ticks at 16 and at 33 ms | no tick with a body's middle in or through a wall (CQB: none in 4.98 million ticks; Camp: none in 4 million at 16 ms, and one at 33 ms, a low thing a third of a metre wide crossed by a landing body) |
| **The bots, from both homes** | thousands of duels and 2v2 each way | the homes' shares near even and close to the old data's; no match running to its time cap (one that does is a trap, R12) |
| **The cost** | the same matches timed on each data in turn, twice | stated as measured; never promised ahead |
| **The map's own tests** | `npm test` | behaviour tests hold; a test that counts boxes or asks the file to be a tool's own output is rewritten with the data, on purpose |
| **On the page** | an offline 1v1 and 2v2 start at their homes, the grid is read from its file, no error | so |

Run the random test and the windows test at 33 ms as well as 16 ms a tick. Most slips were found only at the slow
tick, where a move carries a body further into a box before the push.

---

## 7. Traps that were fallen into

- **Reading "No need to be pixel accurate." as leave to be loose.** It cost CQB three passes. Loose is allowed in how
  many boxes a thing takes, never in where a box stands (section 1).
- **A rule read too wide.** *A thing's box ends at its pad*, applied along the thing's WHOLE length, halved a 5.9 m
  sandbag wall because a 2 m panel stood behind one end. Apply a rule over the span it is true for.
- **A tolerance in place of a test of shape.** Joining "within 25 cm" is what put steps over a gable. Ask whether the
  joined box stands out of its members, not how near they are.
- **Trusting a name.** CQB's window panels are four meshes stretched to any size, two with a hole; the first pass
  opened only the ones whose name it knew (16 of 48). Find an opening in the mesh.
- **A highest point that is not the thing's.** Read by a cell's highest point, a tent's roof hid the stove under its
  overhang. Read a thing's height below what hangs over it.
- **A count promised before the rule was known** (Town's thousand, section 5).
- **A reason written down before it was run.** The note of the tool that took Camp's block out first said the older tool
  would have taken the neighbours' faces with it. Run, the older tool named the same 119 triangles. Say what a tool
  does after running it.
- **A tool that says nothing and is believed.** `shared/tools/maps/walk_diff.mjs` reported no difference between two
  grids because it reads the grid's fields as they were before the grid became lists. A check that finds nothing has to
  be seen finding something first.
- **Tests that pin the data.** Town's tests that count its boxes fail on any other data. They are not a reason to keep
  bad boxes, and not something to bend the data to: they are rewritten when the data changes, in the same commit.
- **A trap that was there all along.** Town's rework showed a bot standing in a trench under a 9 cm slit (model x −27
  to −23, z −36.1). It is in the game's data exactly as in the reworked one. New data inherits the old data's faults
  unless they are looked for.
- **Mending more than was pointed at.** The user's reports name a box by the collision view's line (box #244, "model
  x 5.46..6.21 z -16.75..-10.53 top 1.67 m"). Mend that thing. "No need looking for other spots." was said in so many
  words. Where the right mend is a rule that would change other things too, say so and let the user choose.

---

## 8. Where things are

| What | Where |
|---|---|
| A map's data, as the game reads it | `client/public/maps/<mapKey>_data.json`, its grid `<mapKey>_nav.nav` |
| Town's reworked data, kept and **not used by the game** | `docs/stored_maps/town_reworked/` (its README says what was and was not tested) |
| How each map's data was made, and every tool | `shared/tools/maps/README.md` |
| The readers of a merged model | `shared/tools/glb_collision.mjs`, `shared/tools/maps/glb_parts_collision.mjs`, `glb_solid_collision.mjs` |
| Hand-made boxes for one thing | `shared/tools/maps/data_boxes.mjs`, `data_solid.mjs` |
| A thing taken out of a merged model | `shared/tools/maps/glb_drop_pieces.mjs` (by its own pieces), `glb_delete_boxes.mjs` (by a box) |
| The scripts of a rework (Town's) | `shared/tools/maps/rework/`, with the commands in its README |
| The picture and the audits | `shared/tools/maps/box_view.cjs`, `box_audit.mjs`, `phantom_boxes.mjs`, `boxes_in.mjs` |
| The route grid and the homes | `shared/tools/maps/navgrid_build.mjs`, `spawn_set.mjs`, `spot_check.mjs` |
| The records | `docs/history/maps.md`; `docs/history/1.0.2.md`, b1105pd to b1105pg (CQB), b1105pj and b1105pk (Camp), b1105pt (Town's rework) |
| The sim's rules for a box | `shared/src/sim/physics.js` (`boxHoldsAt`, `resolveUnitObstacleCollisions`, `groundHeightAt`), `arena.js` (`markFloorTops`), `constants.js` |

The generators for CQB and Camp read the bought scene and are kept with it, outside the repository; section 4 is their
description. The scripts of Town's rework are in the repository since 2026-12-04 (the row above).
