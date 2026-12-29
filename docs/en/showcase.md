# Showcase

## Lots of Cubes

![Lots of Cubes running in WebGPU with 1,000 cubes and live CPU timing metrics](/showcase/lots-of-cubes.png)

Lots of Cubes is a browser-based 3D demonstration of ForgeECS at a larger entity count. ForgeECS owns the simulation: position, rotation, spin, phase, and palette data use numeric components, and a stable query updates typed-array columns in one batch pass. The simulation publishes a packed transform snapshot that the renderer uploads separately.

PixiJS 3D draws actual cube geometry through `BatchedMesh3D`. The project is inspired by the common “lots of cubes” stress-demo format, while its simulation and visuals are original to this project.

### Controls

- Choose a 1,000 or 10,000 cube preset, or use the count slider from 1,000 to 10,000 in steps of 1,000.
- Pause or resume the simulation.
- Reset the simulation and camera to their initial state.
- Adjust rotation speed from 0× to 3× in steps of 0.1.
- Drag to orbit, scroll to zoom, and use supported touch gestures to orbit the camera.

### What the metrics mean

The overlay reports frame rate and measured CPU time for simulation, transform upload, and render-call submission. GPU execution time is not measured. The backend label reports whether the app selected WebGPU or WebGL2. These timings do not attribute frame cost to the GPU.

### Browser support

The renderer is experimental and uses PixiJS 3D beta APIs. It prefers WebGPU when available and falls back to WebGL2. Rendering support and performance vary by browser, device, and backend. A WebGL2 session should not be read as a WebGPU performance result.

### Links

- [Open the Lots of Cubes demo](https://vitprog.github.io/forge-ecs-cubes/)
- [Browse the source repository](https://github.com/VitProg/forge-ecs-cubes)

The demo URL is configured for GitHub Pages and may remain unavailable until its first deployment completes.
