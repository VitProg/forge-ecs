---
aside: false
---

# Settlement

Press **Play** once. Follow the goal and supplies on the panel. Use the speaker button to enable sound.

Pause to stop the simulation clock. While paused, **One tick** advances the simulation by exactly one fixed tick. Select **Resume** to continue at the selected speed. **Restart** rebuilds the same map with the current seed. **New world** picks another seed. Enter and apply a seed to replay a particular map.

Choose **×1**, **×2**, **×5**, or **×10** to change autoplay speed. The setting is retained while paused. A manual step always advances 50 ms of simulation time. A new world starts at ×1, and the camera and rendering keep real-time frame timing.

The camera follows events by default. Drag the map with a mouse or one finger to pan. Scroll to zoom toward the pointer, or zoom by pinching, double-tapping, or double-clicking. Use the camera button next to the speaker to resume automatic tracking. The simulation keeps running while you move the camera.

Click or tap a unit or building to highlight it and view its details. A selected unit's remaining route appears on the map while it is moving. To close the details and clear the highlight, use the button on the panel, select an empty spot on the map, or press **Esc** while the demo has focus.

<NativeDemo demo="settlement" locale="en" />

The demo uses [Jobs](../jobs.md) to track orders and worker assignments. [Inventory](../inventory.md) reserves, consumes and transfers quantities for deliveries and production. [Grid](../grid.md) provides cell geometry and exclusive occupancy for placement. The settlement defines terrain and building rules, and [path finding](../path-finding.md) searches the resulting navigation graph.

The panel reads [State](../16-state.md) sections and reacts to change events. Pausing stops simulation time; selecting a unit or building still updates its details.

The settlement first builds a stockpile from 10 units of wood. Workers walk to each site and mark it out before it appears on the map or receives materials. They carry one unit per trip and start building after the full delivery. The bridge costs 6 wood and opens the eastern island. Later, the barracks takes 20 wood and 10 stone.

Workers spend 5 simulation seconds cutting wood, 6 extracting stone and 8 crafting a set of equipment. Construction takes 10–14 simulation seconds, depending on the building. The settlement equips and trains five patrol members individually, at 15 simulation seconds of training per recruit. Travel and delivery add to these times.

When a tree blocks the crossing, [GOAP](../goap.md) revises the plan to restore supply. After the fifth patrol member leaves the barracks, workers keep producing and delivering supplies. The furnace burns fuel, workers replenish it, and harvested trees regrow after a delay. Settlers without an order take short walks near the stockpile and return to work when assigned a job.

Open **Settlement simulation** in the [ForgeECS DevTools extension](../devtools.md) to inspect workers, jobs and rendered views in one world. A rendered worker has a `PixiView` on its own entity. Use the **Scene** panel to focus its view.
