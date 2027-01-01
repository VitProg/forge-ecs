# GOAP action planning

Watch the [settlement](showcase/settlement.md) change goals after losing a route. [Utility AI](utility-ai.md) selects the goal, GOAP plans actions and [path finding](path-finding.md) connects locations.

In the settlement, [Jobs](jobs.md) tracks work assignments, [Inventory](inventory.md) holds and transfers supplies, and [Grid](grid.md) tracks occupied cells. The application supplies the goals, terrain and building rules.

<!--@include: ../../packages/goap/README.md{2,}-->

## How the settlement recovers a delivery

The settlement uses one planner for development goals. Workers build the stockpile and furnace, then housing takes priority over the bridge and armory. A site has its own material budget. Workers carry one unit per trip and start building after the full delivery. The stockpile needs 7 wood, the bridge 4 wood, and the barracks 13 wood and 7 stone.

The bridge opens access to the eastern island. If a tree blocks a crossing while a worker carries stone, the worker keeps the cargo. Utility AI prioritizes clearing the road. The planner receives the goal `{ roadOpen: true }` and can select `clear-road`. After the crossing reopens, the dispatcher schedules a cargo return. Stone becomes available for construction after delivery to the stockpile.

The armory produces equipment for training five patrol members. Residents enter their houses when idle and leave when assigned work. The furnace burns one log every 12 simulation seconds while fueled, and workers continue supplying it after training.

The port follows the barracks and occupies both land and water. Ship construction waits for the five patrol members to be trained. The finished ship sails beyond the visible map for 105 simulation seconds and returns to the pier. Select the port or ship to inspect its state and completed voyages.
