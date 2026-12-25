# Starfighter Valley

A flyable, film-style chase through an autumn mountain valley, in the browser with [three.js](https://threejs.org).

![Ship flying into sunlit fog with an explosion behind the trees](img/wing.jpg)

| Your cockpit | A pursuer's cockpit |
| --- | --- |
| ![Cockpit with orange displays](img/cockpit.jpg) | ![Six-sided cockpit window with yellow-green scopes](img/chaser.jpg) |

## Run it

There is no build step. Serve the folder and open it:

```sh
npx serve
```

You need a browser with WebGL 2 and an internet connection, because three.js r147 loads from jsDelivr.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Take control | **Take the stick** | **Take the stick** |
| Steer | Arrows, WASD or drag | Drag anywhere |
| Boost | Space or Shift | Hold **Boost** |
| Hand back | Esc | **Hand back** |

- **Film cuts** switches cameras by itself, and **Full screen** plays them without buttons.
- **Options** covers resolution, detail, shadows, clouds, fog and lens effects.
- **HDR** needs WebGPU and an HDR screen.

## What is in it

- Endless terrain, a reflective river, and forest that reacts to every craft
- Volumetric clouds that cast matching shadows, and fog the jets cut tunnels through
- Volumetric explosions that shatter and burn trees
- Two detailed cockpits with working instruments: a live wireframe terrain map, radar, systems and a gunsight that turns red when it fires
- Temporal supersampling, motion blur, depth of field, bloom and lens flare

## Files

| File | Contents |
| --- | --- |
| `index.html` | Page, controls, options, HDR output and design notes |
| `valley.js` | The scene: terrain, forest, sky, ships, effects and cameras |
| `pits.js` | Cockpit geometry with baked lighting (generated) |
| `tools/build-cockpits.js` | Generates `pits.js` |

To rebuild the cockpits:

```sh
npm install three@0.147.0
node tools/build-cockpits.js
```
