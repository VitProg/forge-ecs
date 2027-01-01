# GOAP action planning

Watch the [settlement](showcase/settlement.md) change goals after losing a route. [Utility AI](utility-ai.md) selects the goal, GOAP plans actions and [path finding](path-finding.md) connects locations.

In the settlement, [Jobs](jobs.md) tracks work assignments, [Inventory](inventory.md) holds and transfers supplies, and [Grid](grid.md) tracks occupied cells. The application supplies the goals, terrain and building rules.

<!--@include: ../../packages/goap/README.md{2,}-->

## How the settlement recovers a delivery

One planner controls the settlement. Workers deliver 10 units of wood from the forest to the first stockpile site, then build it. Later projects get a separate bill of materials. The barracks, for example, needs 20 wood and 10 stone. A worker carries one unit per trip and a site can start construction only after receiving its full allocation. The dispatcher can send one worker for wood while another gathers stone.

Workers mark out the bridge on the near bank and deliver six units of wood. The far island becomes reachable when construction finishes. Later a tree falls while a worker is carrying stone. Path finding detects that the crossing is closed and the worker keeps the cargo. Utility AI prioritizes clearing the road. The controller receives `{ roadOpen: true }` and selects `clear-road`.

Once the road reopens, the dispatcher schedules a cargo return. The stone becomes available for construction only after delivery. If a worker carries stone while the stock panel shows zero, inspect the active job and reservations to distinguish a transport delay from an incorrect precondition.

The armory makes one set of equipment per order. A set is delivered to the stockpile, then carried to the barracks and used to train one patrol member. The dispatcher repeats this cycle until five patrol members are in the field. After that, a supply goal keeps workers active. The furnace burns one log every 12 simulation seconds while fueled, and workers carry replacement fuel from storage. Harvested trees become available again after a delay.
