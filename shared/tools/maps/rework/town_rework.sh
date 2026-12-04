#!/bin/bash
# Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
# town_rework.sh — TOWN'S COLLISION DATA REWORKED (user 2026-12-04: "Rework Town cboxes. PT first.", and of the first trial's
# picture, where a wall under the skylight's slope had become two steps standing over it: "the rightest one is not good. This kind
# of accuracy is still needed."). Outside the project: the session's tools, in this folder. From the game's own data:
#   1  town_reach.mjs      the boxes and floors nothing can touch — shut in on every side by walls, a roof and the ground — go
#   2  town_simplify.mjs   RULE=faces: boxes of one thing and one kind are joined into the box around them only where that box
#                          stands out of them nowhere (each of its faces made of their faces within 5 cm, gaps to 0.5 m closed);
#                          a joined box's lid is one lid; floors of one height are joined the same way
#   3  town_shadow.mjs     a box held wholly inside another (within 0.05 units) goes
#   4  town_reach.mjs      once more, for what the joining shut in
# usage: bash town_rework.sh <in data.json> <things.json (town_things.py)> <out data.json> <work dir>
set -e
IN=$1; TH=$2; OUT=$3; W=$4; mkdir -p $W; T=$(cd "$(dirname "$0")" && pwd)   # (the tools lie beside this file)
node --max-old-space-size=3000 $T/town_reach.mjs $IN $W/1_reach.json
RULE=faces GAP=1 EXZ=0.2 EY=0.2 TOP=face FTXZ=0.25 LIDS=join REPORT=$W/2_joined_report.json node --max-old-space-size=3000 $T/town_simplify.mjs $W/1_reach.json $TH $W/2_joined.json -0.5 -10 -0.5 4
D=0.05 DY=0.05 node $T/town_shadow.mjs $W/2_joined.json $W/3_shadow.json
node --max-old-space-size=3000 $T/town_reach.mjs $W/3_shadow.json $OUT
