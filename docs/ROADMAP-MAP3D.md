# MAP3D — Simulation parity roadmap

Baseline: live Three.js renderer following a0042d3. This is an inventory and implementation plan, not a claim of visual completion.

## MAP3D.01 — Inventory (source: src/game/types.ts)
Entities: tree (existing), stone (existing), ore (generic rock), berries, seedling, ground, fishery, deer, wolf, alpha, mammoth, corpse (remaining).
Buildings: campfire (existing completed structure); storage, depot, menhir, stele, farm, pen, foundry, hut, palisade, house, grave, temple, walls, archive, palace, market, court, school, workshop, harbor (remaining).
Resources: food, meat, cooked, fish, cookedFish, wood, stone, pelt, seed, ore, ingot, tool, spear, pottery, metalArms, coin. Cargo currently generic except wood.
Additional collections: units, boats, cities, battalions, caravans, regionalRoutes. World geography and fog must follow actual current region and exploration.
Animals: deer, wolf, alpha, mammoth; domestication, death and movement are state changes, not additional invented populations.

## Implementation sequence
- MAP3D.02: berries, seedlings, ore differentiation, fisheries. Stable identity, reveal, depletion, regrowth and picking.
- MAP3D.03: ground resources, storage and depot silhouettes; actual inventory, never exact visual quantity before Numero.
- MAP3D.04: Blender animal assets with consistent scale, distinct species.
- MAP3D.05: animal rig, locomotion, idle, feeding, domestication, death.
- MAP3D.06: early buildings, including menhir, stele, grave, hut, palisade.
- MAP3D.07: construction states driven by real progress, not wall clock.
- MAP3D.08: farms and pens; seasonal states and real livestock.
- MAP3D.09: remaining advanced buildings.
- MAP3D.10: harbor, boats, maritime activity.
- MAP3D.11: cities, caravans, battalions, routes.
- MAP3D.12: dynamic lifecycle for all collections, region changes, births and age changes, reveal/forgetting.
- MAP3D.13: interaction anchors, tool contact, foot IK, actual equipment eligibility.
- MAP3D.14: shared geometry/materials, silhouette-preserving LOD, mobile performance budgets and disposal.
- MAP3D.15: real campaign parity, mobile visual review, accessibility, fallback and default-renderer decision.

## Acceptance gates for each batch
- Actual state IDs, no invented interactive resources, no simulation mutations.
- Spawn/update/remove or hide on depletion and visibility changes; no residual shadows or picking.
- Use existing map target and Pronuncia flow; do not bypass knowledge gates.
- Exact quantities/percentages remain gated by O_08, including loss; no unknown names in labels or accessibility.
- Procedural placeholders explicitly marked as such; final art via Blender where appropriate.
- Test build, production route and representative state transitions; verify deploy separately from commit.
- Keep 2D fallback and save compatibility. No gameplay balance changes.
