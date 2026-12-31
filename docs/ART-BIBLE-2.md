# Lingus 2.0 — Production art bible

Status: design specification, not approved production art. Builds on ART-DIRECTION.md, GRAPHICS.md and ANIMATION.md. Existing screenshots are historical evidence; fresh captures remain required.

## Creative identity

The dawn of language. A living valley seen through the emerging understanding of its inhabitants. The emotional arc is observation, curiosity, discovery, shared knowledge and civilization. Avoid generic fantasy magic, cartoon dashboard styling and decorative pseudo-writing that could be mistaken for actual words.

## Visual hierarchy

The world is the primary surface. People and their current actions come first, selectable resources and buildings second, terrain detail third. UI should frame the world, not compete with it. Reserve gold for actual discovery and important confirmations; use terracotta for genuine danger, never routine decoration.

| Role | Color |
| --- | --- |
| Forest surface | #1c3028 |
| Deep shadow | #14251e |
| Parchment | #eee7d8 |
| Sage | #4b594b |
| Stone | #b6aa90 |
| Discovery gold | #e7bd7d |
| Danger | #a3492e |

Typography: restrained editorial serif for ceremonial headings, highly readable sans serif for controls and body. Use the existing font stack until licensed replacements are reviewed. Keep touch targets at least 44 CSS px where feasible. Preserve high contrast, large text and reduced motion.

## World asset production

Keep the existing Canvas renderer until a measured comparison justifies migration. Maintain actual geography, entity anchors, selection hit regions, camera scale and simulation state. Use the existing natural atlas as a compatibility baseline.

- Terrain: broad irregular painted masses, restrained fine detail, consistent biome transitions and water edges.
- Vegetation: coherent species silhouettes, season variants, consistent light from upper left; no repetitive identical stamps.
- People: recognizable silhouettes by age, clothing and hair variation, visible task poses and stable ground contact. No unsupported demographic or knowledge labels.
- Buildings: material and structural logic appropriate to each era; construction, damage and activity reflect real state.
- Fauna: recognizable species and movement, no visual attack or death without corresponding events.
- UI assets: original glyph family, consistent optical weight, no generic decorative icons masquerading as linguistic concepts.

Asset review requires transparent edges where appropriate, consistent scale and light, clean silhouettes, no accidental text, no copied competitor art, source provenance and license record. Retain source files and atlas metadata. Check assets at actual mobile display size, not only enlarged previews.

## Motion language

Use short responsive UI transitions, deliberate discovery emphasis and state-driven world movement. Discovery celebration occurs only after successful learning or recall. No invented delivery, work, damage or progress. Preserve pause, simulation speed and reduced motion. Avoid animation that delays routine controls.

## Knowledge and gameplay contract

Numero (O_08) gates exact simulation quantities and is reversible. Unknown and forgotten states must remain qualitative, including accessible names and tooltips. Technical camera controls are distinct from in-world knowledge. Preserve actual word recipes, explicit Pronuncia, Guided and Classic, costs, custody, memory, fog, saves and physical delivery. No new gameplay mechanics are authorized by this art bible.

## Vertical slice acceptance

The slice starts from an ordinary new game and follows a real order, work, delivery, cognitive spark, successful discovery and return to the valley. Capture portrait, landscape and desktop at the same source revision. Verify both modes, unknown and learned knowledge, touch targets, camera gestures, accessibility, actual order outcomes and stable save roundtrip. Record frame timing on named hardware and distinguish prepared art fixtures from genuine play.

Review gate: actual screenshots and playable build must demonstrate consistent art, legible interactions, coherent motion and no gameplay regressions. Do not assign a commercial quality score without evidence. If a criterion fails, revise the slice before extending the style across later eras.

## 3D production addendum

The preferred visual target is stylized naturalistic 3D with painterly materials, not generic low-poly geometry. Blender is the source asset tool and GLB/glTF the runtime interchange format. Preserve the existing Canvas renderer during the prototype. Use consistent scale, lighting, ground anchors, rig conventions and texture budgets; see [RENDERER-3D.md](RENDERER-3D.md). This addendum supersedes the earlier renderer preference, not the requirement to measure and validate before migration.
