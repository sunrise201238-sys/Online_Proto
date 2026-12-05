# The built maps' tiles

`make_concept_tiles.py` draws the 24 tile pictures the built maps wear (`client/public/maps/tiles/`, b1105qa; user 2026-12-05: "i want you
to make new textures and use them according to what they suit in concept maps instead of looping the existing ones unconditionally.
current issue is that sometimes the texture is so mild i can't even notice."). Every picture is drawn by code here; none is taken from a
bought scene or a model.

```
python -I make_concept_tiles.py <out dir> [name ...]
```

It writes `<name>.jpg` for each tile (all of them, or the names given) and `tiles.json` beside them. With numpy 1.26.4 and Pillow 13.0.0
it gives the served files byte for byte (`shared/test/concept_look.test.js` pins each one's size and hash); another version of either can
change the bytes a little but not the drawing.

## How a tile is drawn

Each tile is a grey 512 px picture that repeats without a seam, drawn the way Town's own paving is: a height field (each piece raised, its
rim bevelled, the joints sunk) lit from the upper left, the pieces' tones apart, a little grime and wear. The pattern then reads at a
distance, which the old tiles did not. The game tints each tile by its surface's own colour, so the picture is grey and the colour stays
the map's.

| Floors | Walls and things |
|---|---|
| asphalt, pavers, setts, flagstone, gravel, grass, dirt, sand, factory_floor, marble, floor_tiles, diamond | bricks, blocks, stone, corrugated, plates, container, painted, hazard, planks, crate, roof_tiles, fabric |

## From `tiles.json` to the game

`client/src/townstyle.js` keeps each tile's line in `TS_TILES`:

- `m`: the tile's size in metres, across and down (set in the maker for each tile).
- `minFace`: the smallest face in m² that wears the pattern; a smaller face shows the picture's quiet place. Since b1105qe it is 0.2
  for every tile and 0.05 for `crate` and `hazard`, so a workbench's top, a small crate or a sleeper wears its tile too.
- `quiet`, `quietLin`: a place in the picture that barely changes, and its value in linear light. A face too small for the pattern is laid
  there, and a material shows that grey until its picture has come.
- `mean`: the picture's mean in linear light. A floor's colour is divided by it, so the floor keeps its own colour on average.
- `fit`: the picture is fitted to each face (a crate's face) instead of laid in metres.

A tile with flat pieces sets its colour by the pieces' faces (the 75th percentile); a tile with no flat faces (asphalt, grass, sand,
corrugated, container, diamond, fabric) by its mean (`calib: 'mean'` in the maker).

After drawing again, copy the pictures into `client/public/maps/tiles/`, copy the changed numbers from `tiles.json` into `TS_TILES`,
and update the pins in the two look tests.
