# Showcase

## ForgeECS City

![ForgeECS City, a 3D city simulation with residents, buses, cars, and streets](/showcase/city.png)

ForgeECS City is an interactive 3D city simulation built with PixiJS 3D. ForgeECS owns resident and vehicle state, fixed-step movement, pedestrian routes, bus queues and capacity, and traffic signals. Residents choose between walking and bus trips, board in FIFO order, and continue to their destinations after alighting.

### Links

- [Open the City demo](showcase/city.md)
- [Browse the source repository](https://github.com/VitProg/forge-ecs-city)

## Settlement

![Settlement with a quarry and a patrol](/showcase/settlement.png)

A settlement builds a bridge to the other island, then equips and trains five patrol members. GOAP reroutes work when a tree blocks the crossing. Workers keep supplying a furnace as harvested trees regrow.

[Open Settlement](showcase/settlement.md)

## Lots of Cubes

![Lots of Cubes running in WebGPU with 1,000 cubes and live CPU timing metrics](/showcase/lots-of-cubes.jpg)

Lots of Cubes is a browser-based 3D demonstration of ForgeECS at a larger entity count. ForgeECS owns the simulation: position, rotation, spin, phase, and palette data use numeric components, and a stable query updates typed-array columns in one batch pass. The simulation publishes a packed transform snapshot that the renderer uploads separately.

PixiJS 3D draws shared cube, sphere, or torus-knot geometry through `BatchedMesh3D`. The project is inspired by the common “lots of cubes” stress-demo format, while its simulation and visuals are original to this project.

### Controls

- Choose a 1,000, 10,000, 100,000, or 500,000 object preset, or use the count slider from 1,000 to 500,000 in steps of 1,000.
- Select cubes, spheres, or torus knots.
- Adjust the distance between objects and their size.
- Pause or resume the simulation.
- Reset the simulation and camera to their initial state.
- Adjust rotation speed from 0× to 3× in steps of 0.1.
- Drag to orbit, scroll to zoom, and use supported touch gestures to orbit the camera.

### What the metrics mean

The overlay reports frame rate and measured CPU time for simulation, transform upload, and render-call submission. GPU execution time is not measured. The backend label reports whether the app selected WebGPU or WebGL2. These timings do not attribute frame cost to the GPU.

### Browser support

The renderer is experimental and uses PixiJS 3D beta APIs. It prefers WebGPU when available and falls back to WebGL2. Rendering support and performance vary by browser, device, and backend. A WebGL2 session should not be read as a WebGPU performance result.

### Links

- [Open the Cubes demo](showcase/cubes.md)
- [Browse the source repository](https://github.com/VitProg/forge-ecs-cubes)

## N-body

![N-body running with 100 cells, 291 active bodies, and live CPU metrics](/showcase/nbody-fennecs.jpg)

N-body is a 2D browser adaptation of the Fennecs N-body example. Its default scene creates 100 independent cells. Every cell has five source body slots with spawn chances of 1, 1, 0.5, 0.3, and 0.2, so the active body count is reported separately and varies with the seed.

Each cell forms its own `Attractor` relation clique, including a self edge that the force pass skips. Bodies interact only with siblings in the same cell. The simulation keeps local positions, masses, velocities, and accelerations in ForgeECS numeric columns. It follows the source force law and semi-implicit Euler update, including the repeated inward term. Render positions apply each cell's grid location and scale. The fixed-step physics is interpolated into a persistent render snapshot between steps. That interpolation smooths display updates and does not change the physics model.

### Controls and metrics

- Choose 1, 25, 100, or 400 cells. The active body count is shown separately.
- Pause or resume, reset the seeded initial state, and adjust time scale from 0× to 3×.
- Drag to pan and scroll to zoom.
- The overlay shows frame rate, simulation CPU, renderer-update CPU, and render-call CPU. GPU execution time is not measured.

### Links

- [Open the N-body demo](showcase/nbody.md)
- [Source repository](https://github.com/VitProg/forge-ecs-nbody)
- [Fennecs N-body walkthrough](https://github.com/outfox/fennecs/blob/main/doc/examples/NBody.md)
- [Fennecs Godot update loop](https://github.com/outfox/fennecs/blob/main/src/demos/godot/N-Body/NBodyDemo.cs)
- [Fennecs stellar body setup](https://github.com/outfox/fennecs/blob/main/src/demos/godot/N-Body/StellarBody.cs)
- [Fennecs SimCell scene](https://github.com/outfox/fennecs/blob/main/src/demos/godot/N-Body/SimCell.tscn)
