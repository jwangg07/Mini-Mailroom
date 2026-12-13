# Mailroom art

The source is a 250 × 250 pixel scene. The palette and hand-masked props in
`props/` come from the original `moonlit-room.webp` in revision `b0c0a82`.
The furniture, window and room shell are drawn on a shared isometric grid.
The dimensions are inferred from the illustration. They describe the artwork
and have no physical unit.

![Isolated furniture and characters in the original colors and a daylight palette](../../../docs/room-pieces.png)

The upper row shows the default assets. The lower row uses the daylight
palette from the [room comparison](../../../docs/room-lighting.png). The metal
pulls, letters, plants, skin and character accessories keep their own colors
in both rows. The cool window light and warm lamp still affect those details.

## Regenerate and check

Use Node.js 24 in `client/`. After installing the locked dependencies with
`npm ci`, run these commands when changing the artwork.

```sh
npm run room:export
npm run room:test
npm run build
npm run lint
```

The exporter writes the registered files under `src/features/room/assets/`.
Use `npm run room:export -- dist/room-layers` to inspect a separate copy.
Vite clears `dist/` on the next build. Keep source changes and their generated
assets together. The Docker frontend build verifies the checked-in exports.

Use **Settings** in the running app to download a finished room, piece or
character. PNG downloads preserve transparency and enlarge each source pixel
to an exact 4 × 4 block. Piece exports include their attached props but omit
the floor and other actors. For example, the chair and assistant can be saved
separately, and the desk includes its lamp and tray.

## Edit the artwork

1. Set the footprint in `pixels.mjs`. Each entry is
   `[u, v, width, depth, support height]`. Both axes run from the back corner
   towards the open side on a 106 × 106 floor. The screen position is
   `x = 125 + u − v` and `y = 110 + (u + v) / 2 − z`. A chair's height here
   is the seat height. Its back extends above that plane.
2. Draw furniture in `cabinets.mjs` or `furniture.mjs`. Use `Sprite.paint`
   for a shaded material and `Sprite.detail` for protected ink, brass, mail
   or other accents. Each write replaces the underlying tint at that pixel.
   The grayscale tint encodes tone and its alpha marks paintable pixels.
3. Anchor props in `scene.mjs` using
   `[support, local u, local v, pivot x, pivot y]`. The pivot is measured
   from the upper left of the cropped source sprite. A null support uses the
   floor. Keep the character tint PNG the same size as its source.
4. For a new selection, add a stable ID and label to
   `src/features/room/roomFurniture.ts`. Register its initial color in
   `RoomSettings.tsx`. A mail station can span more than one piece.
   `outlines.mjs` derives the interaction contours from the visible objects.
5. Adjust light sources and contacts in `lighting.mjs`. The floor projection
   uses the window geometry in `shell.mjs`. Desk and chair geometry interrupt
   the rays. Only light and shadows are softened, so neighboring materials
   keep their own color.

## Read the exports

| Asset | Contents |
| --- | --- |
| `appearance/` | Empty shell, surface IDs, finishes, window views and light masks |
| `furniture/sprites/`, `decor/` | Separate furniture, character and prop layers in room coordinates |
| `furniture/tints/`, `lighting/` | Tone masks and lamp and window contributions per piece |
| `furniture/floor-shadows.png`, `decor/shadows/` | Furniture, carrier and parcel ground shadows |
| `furniture/scene-color.png` | Unlit, fully assembled room |
| `furniture/scene-material.png` | Red holds the paint ID, green the tone and blue the selection ID |
| `furniture/scene-light.png` | Red holds lamplight, green window light and blue occlusion |
| `furniture/pieces.png` | Cropped, unobstructed sprites in three horizontal strips for color, material and light |
| `furniture/layout.json` | Projection, furniture footprints, prop anchors, material IDs, crop coordinates, strip offsets and visible station contours |
| `furniture/room-decorated.png` | Default render produced by the same compositor as the browser |

To place a sprite from the sheet, read its rectangle from `atlas.frames[id]`.
Use `offset` as its left edge on the sheet and `x`, `y` as its position
in the room. The three strips start at rows 0, `atlas.height` and twice
`atlas.height`. The `grid`, `footprints` and `props` fields follow the
coordinate conventions above. Look up IDs in `pieceIds` and `surfaces`.

Zero in the paint channel protects a detail from recoloring. Its selection
channel can still point at an object, so clicking a letter selects its shelf.
Keep the maps in lossless PNG and avoid resizing or color correction.
The compositor uses the selected color as a material midtone. Shadows,
reflected light and highlights change the displayed RGB values.

## Review a change

The tests regenerate the registered files in memory, compare the default
render, check footprints and contacts, and compare the isolated sprites with
their visible pixels in the room. They try every swatch plus opposite bright
colors and black and white in each lighting mode. They check paint gaps,
off-target changes, protected details, dark color contrast, finish boundaries
and station hit areas. All 432 combinations of surface finishes and lighting
are checked against the individual surfaces.

Also inspect the desk, plants, parcel ribbons, sleeves and chair rail at a
large zoom. Try a light floor with dark furniture and reverse the colors.
Check that the lamp stays warm, the panes cast soft light and the feet meet
the floor. Update landmark tests only after checking the new positions.

### Reproduce the comparison

Use Sage walls with smooth plaster, a `#AC5730` wood plank floor and Honey
trim with a stained wood finish. Keep the original window frame finish.
Use the following paint colors and switch between Daylight and Moonlit.

| Piece | Paint | Piece | Paint |
| --- | --- | --- | --- |
| Filing cabinet | `#507250` | Mail shelf | `#647C9C` |
| Wall shelf | `#9F5437` | Parcel shelf | `#648260` |
| Compose desk | `#BF5F3D` | Assistant chair | Walnut |
| Trash can | `#758E72` | Outgoing cart | `#588573` |
| Carrier uniform | Rose | Assistant shell | `#F8CDA3` |
