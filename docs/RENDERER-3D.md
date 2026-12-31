# Lingus — Three.js and Blender migration

Status: approved direction; architecture specification only. No 3D renderer or models have been integrated yet.

## Architecture contract

The game engine remains authoritative. The renderer consumes GameState and existing motion samples; it must not mutate simulation entities, grant knowledge, issue commands or change saves. Keep React UI and existing target callbacks. A renderer-neutral adapter maps world coordinates (x, y) to Three.js (x, height, z), with height initially visual only. Preserve original distances and picking semantics. Use stable entity IDs, interpolation and existing visibility rules. A click returns the same Target shape as Canvas; selection and Pronuncia remain separate.

Prototype behind an opt-in development flag, not a save field. Canvas remains default and fallback for unsupported WebGL, failed assets or context loss. Dispose renderer resources on unmount. Do not mount both renderers continuously.

## Production packages

| ID | Deliverable | Gate |
| --- | --- | --- |
| 3D.0 | Adapter contract and isolated prototype plan | No simulation or save changes |
| 3D.1 | Three.js scene, terrain and water | Same geography and fog |
| 3D.2 | Camera, touch and picking | Equivalent target selection |
| 3D.3 | Blender nature and building kit | Consistent materials and anchors |
| 3D.4 | Modular rigged people | Actual action-driven clips |
| 3D.5 | Fauna and environment | Real events, pause and speed |
| 3D.6 | Full opening integration | Real orders, delivery and discovery |
| 3D.7 | Mobile optimization | Measured frame time and memory |
| 3D.8 | Comparative vertical slice | Real captures and playtest |
| 3D.9 | Default renderer decision | All regression and deploy gates pass |

## Blender asset contract

Use meters, Z-up authoring and glTF Y-up export. Apply transforms, keep origin at ground contact, export named meshes and reusable materials. People share a compatible skeleton where practical; clip names are idle, walk, gather, carry, build, teach, sleep and react. Use only clips supported by actual simulation actions. Preserve age and equipment distinctions. Retain .blend sources, export settings, provenance and licenses. No copied competitor assets.

Initial prototype budgets are targets, not measured results: people 2k–5k triangles at near LOD, small props 300–1500, buildings 2k–8k, textures typically 512–1024 with shared atlases. Reassess after device profiling. Prefer instancing for repeated vegetation, shared materials, frustum culling, capped DPR, limited shadow casters and adaptive quality. Do not sacrifice readable silhouettes or hide gameplay objects to reach frame targets.

## Acceptance

Compare Canvas and Three.js using the same seed and state. Capture real opening gameplay at 360×640, 390×744, 844×390 and desktop. Test unknown, learned and forgotten Numero, neutral unknown resources, selection, orders, physical delivery, discovery, pause, speed, save roundtrip and context-loss fallback. Target 30 fps minimum and 60 where feasible on named mobile hardware; report measured frame times, memory and scene complexity. No default migration until visual review and CI pass.
