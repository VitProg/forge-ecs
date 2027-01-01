---
aside: false
---

# Settlement

Press **Play** once. Follow the goal and supplies on the panel. Use the speaker button to enable sound.

Pause to stop the simulation clock. While paused, **One tick** advances the simulation by exactly one fixed tick. Select **Resume** to continue at the selected speed. **Restart** rebuilds the same map with the current seed. **New world** picks another seed. Enter and apply a seed to replay a particular map.

Choose **×1**, **×2**, **×5**, or **×10** to change autoplay speed. The setting is retained while paused. A manual step always advances 50 ms of simulation time. A new world starts at ×1, and the camera and rendering keep real-time frame timing.

The camera follows events by default. Drag the map with a mouse or one finger to pan. Scroll to zoom toward the pointer, or zoom by pinching, double-tapping, or double-clicking. Use the camera button next to the speaker to resume automatic tracking. The simulation keeps running while you move the camera.

Click or tap a unit or building to highlight it and view its details. A selected unit's remaining route appears on the map while it is moving. To close the details and clear the highlight, use the button on the panel, select an empty spot on the map, or press **Esc** while the demo has focus.

Land buildings keep a one-cell margin from water, including diagonal neighbors. Houses use a dedicated residential sprite.

Select a house to see its occupancy out of ten places and the residents with their roles.

<NativeDemo demo="settlement" locale="en" />

The demo uses [Jobs](../jobs.md) to track orders and worker assignments. [Inventory](../inventory.md) reserves, consumes and transfers quantities for deliveries and production. [Grid](../grid.md) provides cell geometry and exclusive occupancy for placement. The settlement defines terrain and building rules, and [path finding](../path-finding.md) searches the resulting navigation graph.

The panel reads [State](../16-state.md) sections and reacts to change events. Pausing stops simulation time; selecting a unit or building still updates its details.

The settlement starts with eight homeless workers. It builds two houses with ten places each. After the furnace, housing takes priority over the bridge and armory. Residents are assigned to ready houses, walk to their doors and enter when idle. They leave home when assigned work. Each occupied house with a free place adds a resident after a seed-based interval of 180–300 simulation seconds. The five patrol members are trained from existing residents and retain their homes.

Construction costs in wood and stone are respectively stockpile 7/0, furnace 3/1, bridge 4/0, quarry 4/1, armory 5/3, barracks 13/7, each house 6/2, port 12/5 and ship 24/12. Workers mark out each site, carry one unit per trip and build after the full delivery. The bridge opens the eastern island.

The port is built on a coastal footprint spanning land and water, with a shore building and a pier. It follows the barracks, and the ship follows the port. Ship construction waits for the five patrol members to be trained. Once launched, the ship sails beyond the visible map, stays away for 105 simulation seconds and returns to the pier. Select the ship or port to inspect voyage status and completed voyages.

Wood cutting takes 5 simulation seconds, stone extraction 6 and equipment crafting 8. Construction takes 10–24 seconds depending on the building. Training takes 15 seconds per patrol member. Travel and delivery add time.

When a tree blocks the crossing, [GOAP](../goap.md) revises the plan to restore supply. Workers continue supplying the furnace after training, and harvested trees regrow after a delay.

Open **Settlement simulation** in the [ForgeECS DevTools extension](../devtools.md) to inspect workers, jobs and rendered views in one world. A rendered worker has a `PixiView` on its own entity. Use the **Scene** panel to focus its view.
