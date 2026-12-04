# Town's reworked collision boxes: kept here, not used

> **NOT USED BY THE GAME. NOT FULLY PLAY TESTED.**
> The game, offline and online, reads its own Town data from `client/public/maps/`. Nothing reads this folder.
> Do not put these files into use until the user says so and the map has been played through on them.

Stored 2026-12-04 (b1105pv) at the user's word: "the new Town cboxes actually looks good. It's a shame to keep it only
in PT. Can you save the new Town cboxes somewhere in 1.0.2? Also note in 1.0.2 that this version is not fully play
tested yet. It should be stored but not used in actual offline/online games." Earlier that day, of the same data: "i'm
not gonna use the new town cbox on render. keep it in PT only."

## What is here

Town's collision data after the rework of b1105pt (2026-12-04): the same map, the same model, its boxes joined wherever
nothing of their shape changes. It is the data the PT site has served for Town since that build.

| File | Bytes | sha256 | What it is |
|---|---|---|---|
| `town_data.json` | 946,907 | `1488c1f95b98ba8d3108c6d0b74161db25398864ee5dbbd38a0e3a893d0eb1e6` | the boxes and the floors, in the game's own format: PT's `maps/town_data.json`, byte for byte |
| `town_nav.nav` | 673,448 | `9fffa0699159246d74de210eb2f48f5d9cd7a3a5f74a7ecb14fd0b848dad5f5a` | the route grid built from that data: PT's `maps/town_nav.wasm`, byte for byte |

Both were read back from the PT site on 2026-12-04 for this folder. The grid is this tree's own build: with
`town_data.json` set in Town's place in a copy of the tree, `shared/tools/maps/navgrid_build.mjs` wrote the same bytes
(15,479 nodes, 705 jump links, 2,206 drop links).

| | The game's Town data | This data |
|---|---|---|
| boxes | 7,084 | 4,420 (523 walls, 3,829 things with tops, 60 for bodies alone, 8 at the world's edge) |
| floors | 7,538 | 4,818 (678 flat, 3,528 lids, 612 slopes) |
| the data file | 1,518 KB | 947 KB |
| a tick of a bots' 2v2, on the test machine | 0.48 ms | 0.33 ms |

## What was tested, and what was not

**Tested** (the record is `docs/history/1.0.2.md`, b1105pt):

- Against the game's data on the open air in 25 cm cells: no box of the game's data stands in this data's open air, so
  nothing a body or a round met is given up. Nine boxes here hold 1.6 m³ the game's data left open: closed gaps, such
  as two rails half a metre apart on a roof's edge that are one box here.
- Floors: 10.6 m² of the game's floors are not here within 6 cm (strips 0.3 m wide in those gaps) and 26.4 m² are here
  that the game's data has not (a joined lid over a gap).
- The route grid, node by node on every layer: 21 places the game's grid walks and this one does not, 15 the other way,
  of 15.5 thousand: places against a wall's foot and tops high up.
- Bots, 800 duels and 400 2v2 from each home on each data: team 1's home wins 55.4% of the duels and 53.6% of the 2v2
  here, 57.5% and 56.1% on the game's data; a duel 20.1 s (20.0), a 2v2 26.4 s (26.2).
- Town's behaviour tests, with this data set in Town's place in a copy of the tree: rounds stop at the trucks and pass
  the railing, a body is held at both, a jump clears the railing.
- On the PT page: a 1v1 and a 2v2 start at their places, the grid is read from its file, no error.

**Not tested:**

- **No one has played the whole map on it and passed it.** The user has looked at it on PT and found that it looks
  good. That is not a play test of every roof, stair, terrace and corner.
- It has never run on the server: no online match has been played on it.
- The trench under a 9 cm slit in the 2.37 m terrace (model x −27 to −23, z −36.1), where a bot can fall and stand
  until the match's time runs out, is in this data exactly as in the game's. It was found on this data and is not
  mended in either.

## Why the game cannot pick it up by accident

The game reads a modelled map's data by the map's key from `client/public/maps/<mapKey>_data.json` and its grid from
`<mapKey>_nav.nav` beside it (`shared/src/sim/arena.js` `generatedDataFile`, `navgrid.js` `navDataFile`). This folder
is outside `client/public`, so it is not in the built page nor served, and no line of the client, the server or the
shared sim names it. `shared/test/town_stored.test.js` holds both: the stored files are the ones named above, and the
game's Town data is its own.

## If it is ever to be used

Only on the user's word. Then, in one commit:

1. Play the map through on PT first, where this data already is.
2. Copy `town_data.json` over `client/public/maps/town_data.json` and `town_nav.nav` over
   `client/public/maps/town_nav.nav`. Build the grid again with `shared/tools/maps/navgrid_build.mjs` if the grid's
   builder has changed since 2026-12-04; `shared/test/navdata.test.js` says whether the file matches a fresh build.
3. Rewrite the three tests that are pinned to the game's present boxes. With this data in Town's place they are the
   only ones of the suite that fail (run 2026-12-04, 418 tests):
   - `shared/test/town_rail.test.js`, *the railing's boxes hold a body alone*: it counts 106 boxes that rounds pass
     (68 here: the railing's slices are joined) and finds the west bar by its two old boxes' own numbers;
   - `shared/test/town_rail.test.js`, *a round from the high pavement onto the road …*: its first half holds here
     (rounds pass the railing both ways); its second half looks for the same two old boxes;
   - `shared/test/town_trucks.test.js`, *the tool run over the installed data writes the same file*.
4. Run the checks of `docs/guides/clean_cboxes.md`, section 6, and `npm test`.
5. Move the note in the README's Maps chapter and write the build's entry in the history.

## How it was made

`docs/guides/clean_cboxes.md`, section 5, step by step; the record with every number is the b1105pt entry of
`docs/history/1.0.2.md`; the scripts are in `shared/tools/maps/rework/`, whose README has the two commands that make
`town_data.json` again from the game's Town data, byte for byte (run 2026-12-04, 73 seconds). In short: the boxes and floors nothing can touch were dropped (455 and 252); within each thing
of the model, boxes of one kind were joined into the box round them only where that box stands out of them nowhere
(each face made of their own faces within 5 cm, gaps to half a metre closed); a box wholly inside another was dropped
(51); and the floors of one height were joined the same way.
