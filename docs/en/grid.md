# Grid

Use a grid to validate multi-cell placement and track exclusive occupancy. The application decides which terrain is traversable.

<!--@include: ../../packages/grid/README.md{5,}-->

## Examples

The placement example rotates a building and rejects conflicts. The tactics example moves a unit while preserving other units' cells.

<<< ../../packages/grid/examples/placement.ts

<<< ../../packages/grid/examples/tactics.ts

Use [Path Finding](path-finding.md) to calculate routes from your own terrain and occupancy rules.
