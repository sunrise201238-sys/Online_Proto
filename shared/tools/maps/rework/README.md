# The scripts of Town's rework

Kept here since 2026-12-04. The user, asked whether the scripts that reworked Town's collision boxes should be kept in
1.0.2 beside the data they made: "okay". They were written in the session of that rework (b1105pt, 2026-12-04) and lay
in its scratch space until then.

They are the working form of `docs/guides/clean_cboxes.md`, section 5 (*The second way: rework a reading*): a map's
collision data that is a reading of a merged model's triangles, made cleaner without changing what a body or a round
meets. Read the guide first; this page is how to run them.

**Nothing here is part of the game.** No file of the client, the server or the shared sim reads this folder. What
these scripts made for Town is kept in `docs/stored_maps/town_reworked/`, not used by the game and not fully play
tested.

## The files

| File | What it does |
|---|---|
| `town_things.py` | the THINGS a merged model is made of: each mesh's triangles joined into pieces by shared corners, pieces that touch into things; writes a list of things with their bounds and their node's group. Needs `glbio.py` and `meshparts.py` beside it, and numpy |
| `town_reach.mjs` | drops the boxes and floors NOTHING CAN TOUCH: the open air is flooded from the sky in quarter-metre cells, and what it does not reach goes. With `AUDIT=` and `FLOORS=` it is also the check of one data against another (below) |
| `town_simplify.mjs` | JOINS BY FACES: within one thing, boxes of one kind become the box round them only where that box stands out of them nowhere; one top and one lid for a joined box; floors of one height joined the same way |
| `town_shadow.mjs` | drops a box held wholly inside another that stops at least as much |
| `town_rework.sh` | the four steps in order: reach, simplify, shadow, reach |
| `nav_diff.mjs` | two datas' route grids compared node by node on every layer |
| `overshoot.mjs`, `floor_diff.mjs` | two datas' boxes and floors compared cell by cell and point by point, everywhere: cruder than the open-air check, since they also count room nothing can reach, but they list the largest differences with their places |

## Making Town's stored data again

From the tree's root, with node 22 and a Python 3 that has numpy. The work folder is anywhere outside the tree.

```sh
W=/some/work/folder; mkdir -p $W
# 1. the things of Town's model: the crop in the model's metres (x0 x1 z0 z1), the ground's height, a ceiling
python3 -I shared/tools/maps/rework/town_things.py client/public/maps/invasion.glb -68 67 -60 40 -0.5 9 $W/things.json
#    -> "in all: pieces 3107 -> things 192"
# 2. the rework, from the game's own Town data
bash shared/tools/maps/rework/town_rework.sh client/public/maps/town_data.json $W/things.json $W/town_data.json $W
sha256sum $W/town_data.json docs/stored_maps/town_reworked/town_data.json
```

Run this way on 2026-12-04, from this folder, on the game's Town data as it stood (7,084 boxes, sha256 `44c6b960…`):
the output is `docs/stored_maps/town_reworked/town_data.json` **byte for byte** (sha256
`1488c1f95b98ba8d3108c6d0b74161db25398864ee5dbbd38a0e3a893d0eb1e6`), in 73 seconds. What the steps print:

```
cells 553 x 110 x 413 of 1 units: shut 5587359, open air 19493552, shut in 41879 | boxes 7084 -> 6629 (455 nothing can touch) | floors 7538 -> 7286 (252)
boxes 6629 -> 4472 (left as they are: 48; tried 150332, joined 2157) | by kind: building 2800 -> 2295, tree 15 -> 12, ground 1805 -> 1142, prop 1562 -> 690, vehicle 260 -> 170, billboard 139 -> 115
floors 7286 -> 4869: flat 950 of the ground's own and 3943 lids (5716 before the boxes were joined) -> 4257, slopes 619 -> 611, others 1 | 935 KB (was 1411)
in a larger box's shadow (within 0.05 units on the plan, 0.05 in height): 51 boxes of 4472 go, 48 lids with them -> 4421 boxes, 4821 floors
cells 553 x 110 x 413 of 1 units: shut 5590517, open air 19490391, shut in 41882 | boxes 4421 -> 4420 (1 nothing can touch) | floors 4821 -> 4818 (3)
```

The route grid for it is the tree's own builder's (`shared/tools/maps/navgrid_build.mjs`, with the data set in the
map's place in a copy of the tree).

## Checking a reworked data against the one it came from

The four numbers after the files are the map's own: the model's metres at the arena's middle (`cx`, `cz`), the
ground's height and the scale, as its row of `GLB_MAPS` in `client/src/main.js` has them. Town: −0.5, −10, −0.5, 4.

```sh
OLD=client/public/maps/town_data.json; NEW=docs/stored_maps/town_reworked/town_data.json; R=shared/tools/maps/rework
# what the new data GIVES UP: the old data's boxes laid on the new data's open air; and the new data's floors the old has not
AUDIT=$OLD FLOORS=$OLD AUDIT_AT=-0.5,-10,-0.5,4 node --max-old-space-size=3000 $R/town_reach.mjs $NEW $W/_a.json
# what the new data HOLDS that was open: its boxes laid on the old data's open air; and the old data's floors it has not
AUDIT=$NEW FLOORS=$NEW AUDIT_AT=-0.5,-10,-0.5,4 node --max-old-space-size=3000 $R/town_reach.mjs $OLD $W/_b.json
# the route grids, every layer (the first argument is the tree's root)
node $R/nav_diff.mjs . $OLD $NEW -0.5 -10 -0.5
```

For Town's stored data these print, as they did in the session: no box of the game's data in the stored data's open
air; nine boxes of the stored data, 1.6 m³, in the game's open air (closed gaps); 26.4 m² of floor the stored data has
and the game's has not, 10.6 m² the other way; 21 grid nodes the game's data walks and the stored one does not, 15 the
other way. The pass marks are in the guide, section 6. The other checks named there (the bots from both homes, the
tick's cost, the map's own tests, the page) use the tree's own harnesses and are not in this folder.

## For another map

These were written for Town and say so in their names. To use them on another map's reading:

- `town_things.py` takes a thing's group from its node's name by a rule written for Town's names (`Building_…`,
  `Cars_…`, `Decor_…`, `Background_…`, `tree_…`), and `town_simplify.mjs` turns a group into a kind (`kindOf`:
  building, vehicle, prop, tree, billboard, ground). Give both the other model's names.
- The four numbers (`cx cz ground scale`) and the crop are the other map's.
- `town_simplify.mjs` still carries its first rule, `RULE=near` with `TXZ` and `TY`: every point of the joined box
  within a distance of a box. It let a joined box stand out of its boxes, which the user refused on the first trial's
  picture: "the rightest one is not good. This kind of accuracy is still needed." Do not use it; `town_rework.sh`
  runs `RULE=faces`.
- The measures of the rule that was accepted are in `town_rework.sh`'s one line: `GAP=1` (gaps to 2 units, half a
  metre, closed), `EXZ=0.2 EY=0.2` (a face made of the boxes' own faces within 5 cm), `TOP=face`, `FTXZ=0.25`.
