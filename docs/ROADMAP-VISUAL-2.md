# Lingus 2.0 — Visual-first roadmap

Decision 2026-12-31: prioritize UI/UX, world art and animation before gameplay expansion. Preserve the language-driven simulation, existing saves, Guided/Classic distinction, fog of knowledge and all command semantics. This roadmap supplements ROADMAP.md and DESIGN.md; it does not supersede their gameplay rules.

## Baseline and evidence

Version 0.11.3. Read ART-DIRECTION.md, GRAPHICS.md, ANIMATION.md, MOBILE-SCREEN-REVIEW.md and MOBILE-COMPOSITION.md before editing. Existing direction is naturalistic painterly 2D; do not assume 3D is inherently superior. Existing mobile composer is contextual and must preserve target selection and explicit Pronuncia. Documented initial map height during composition is 173 CSS px at 360×640, 277 at 390×744, 149 at 844×390; these are historical measurements, not fresh benchmarks. Existing animation interpolates 250 ms simulation samples and uses actual action and damage events. Keep pause, reduced motion and semantic concealment. Existing Pages pipeline runs format, unit, build, production and browser checks.

## Work packages

| ID    | Scope                                                                                                                                     | Acceptance                                                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| V0.1  | Capture baseline: start, new game, early map, composer, spark, tribe, teaching, atlas, laws, diplomacy, late city; portrait and landscape | Reproducible screenshots, interaction traces, frame timing, source commit; prepared states labelled                                  |
| V0.2  | Art direction and visual design system                                                                                                    | Palette, typography, icon grammar, material studies, character silhouettes, seasonal and era references; no copied competitor assets |
| UX1.1 | Main menu, logo, new game, save selection                                                                                                 | Clear primary action, coherent game identity, accessible touch targets, no clipped controls                                          |
| UX1.2 | HUD and camera controls                                                                                                                   | World-first layout; no root scrolling; readable alerts; map selection and pinch remain available                                     |
| UX1.3 | Language composer                                                                                                                         | Two to six slots, contextual suggestions, explicit target and Pronuncia; no accidental orders or costs; measure map area             |
| UX1.4 | Tribe, person, work and inventory                                                                                                         | Clear priorities and actionable blockers; progressive disclosure; preserve unknown concepts                                          |
| UX1.5 | Spark, lexicon, teaching, dogma                                                                                                           | Distinct discovery ceremony, accessible controls, clear cause/effect, no hidden rule changes                                         |
| UX1.6 | Atlas, cities, diplomacy, laws and victory                                                                                                | Consistent advanced-era UI, test six-slot orders and all late panels                                                                 |
| G1.1  | Terrain, water, vegetation and lighting                                                                                                   | Four biomes and seasons, day/night, stable seed, readable terrain and selectable resources                                           |
| G1.2  | Character and fauna asset studies                                                                                                         | Distinct age, silhouettes, clothing and species; consistent scale and ground anchors                                                 |
| G1.3  | Buildings, camp and settlement evolution                                                                                                  | All existing building kinds and states, visible stock and work, no collision changes                                                 |
| G1.4  | Renderer decision spike                                                                                                                   | Compare improved Canvas against isolated 3D prototype using same state; no production migration until measured                       |
| G1.5  | Regional world, coast, cities and routes                                                                                                  | Preserve geography, fog, targets, travel and strategic readability                                                                   |
| A1.1  | Locomotion and idle                                                                                                                       | Smooth starts/stops, no foot sliding where feasible, pause and speed correctness                                                     |
| A1.2  | Work, carry, construction and teaching                                                                                                    | Pose follows actual task phase, grip and target; no false resource delivery                                                          |
| A1.3  | Wildlife, combat and reactions                                                                                                            | Event-driven attacks and damage; no phantom hits; carcasses remain still                                                             |
| A1.4  | Environmental and UI animation                                                                                                            | Wind, water, fire, weather, transitions and discovery feedback; reduced motion                                                       |
| Q1.1  | Integrated visual and interaction regression                                                                                              | Desktop and mobile screenshots, performance, long-session memory, save roundtrip and real orders                                     |

## Execution rules

First actionable package: V0.1. No package is complete based on a screenshot alone. Record changed files, source SHA, actual test results, limitations and next package. Keep visual state out of saves. Never grant knowledge or resources to make a normal playthrough appear successful. Use prepared states only for explicitly labelled visual coverage. Test 360×640, 390×744, 844×390 and desktop; include a real mobile device when available. Target stable 30 fps minimum on representative mobile hardware and 60 fps where feasible; report measured frame times, device and scene, not invented scores. Touch targets aim for 44 CSS px; retain keyboard and reduced-motion support. No forced full-screen modal for routine commands; local scrolling is allowed for long catalogues. Preserve existing explicit pause and command semantics.

Parallel work: UX owns interface components/styles, world art owns map drawing/assets, animation owns motion/pose modules. Shared App.tsx, WorldMap.tsx and game state changes require coordination and fresh branch inspection. Do not copy Aurelia's domain mechanics or platform-specific agent instructions. Reuse its workflow, camera and asset techniques only after compatibility checks. Keep main playable; use focused branches and verify CI before claiming deployment.

## Status

Roadmap authored after static review of existing visual documentation. No fresh screenshots, benchmarks, runtime tests or implementation completed yet. V0.1 pending.

## Q0 — Knowledge visibility gate (before UX1.5)

- Treat Numero (O_08) as a reversible knowledge gate, not a permanent UI setting.
- Audit visible text, accessible names, tooltips, summaries and numeric meters in the HUD, tribe, work teams, order previews, inventory and later civilization panels.
- Test unknown, learned and forgotten states; keep qualitative information and existing exceptions defined by gameplay.
- Never infer permission to expose a statistic from a visual redesign. Keep actual order acceptance distinct from draft readiness.
- Inventory regression coverage extended for incoming quantities, capacity details and loss of Numero. Existing semantic readability and knowledge-access tests remain required.
- Status: partial static review and test authoring only. Full browser audit and CI verification remain pending.

## Production reset — commercial mobile quality gate

The incremental UX sequence is paused after UX1.5a.3. The following production packages supersede its execution order, not its gameplay requirements. Prior CSS improvements are retained as a provisional baseline, not evidence of commercial quality.

### P0 — Evidence and art bible

- Capture the actual current build at 360×640, 390×744, 844×390 and desktop. Record source SHA, frame times and touch interaction traces.
- Define original visual identity: painterly naturalistic prehistoric valley, tempera-like material language, forest and ochre palette, restrained gold for genuine discoveries, readable silhouettes and consistent lighting.
- Specify typography, icon grammar, spacing, material treatments, asset scale, animation timing, accessibility and reduced motion. Reject generic dashboard styling, inconsistent generated art and ornamental clutter.
- Use Northgard, Bad North, The Bonfire 2, Civilization and Hades II as quality references, never as sources of copied assets.

### P1 — Vertical slice: first meaningful discovery

- Cover the opening, camera and selection, a real resource-gathering order, actual work and delivery, a genuine cognitive spark, discovery, and the return to the valley.
- Produce coherent world assets and character silhouettes, a world-first HUD, tactile command composition and event-driven feedback. Use real simulation events, not scripted fake success.
- Preserve explicit Pronuncia, fog of knowledge, reversible Numero gating, Guided/Classic rules, costs, custody, memory and save compatibility. Do not expose future words or exact statistics through labels, tooltips or decorative meters.
- Validate real gameplay in both modes. Prepared fixtures may supplement visual coverage but cannot replace ordinary playthroughs.

### P2 — Asset and motion production

- Establish source assets, licensing/provenance, atlas packing, consistent scale, anchors and visual review. Reject malformed or inconsistent generated imagery.
- Improve terrain, vegetation, water, characters, fauna and buildings as coherent families. Benchmark Canvas before considering a renderer migration.
- Animate locomotion, work, carrying, construction, teaching, weather and discovery using actual state. Preserve pause, speed and reduced motion.

### P3 — Extend the approved slice

Resume UX1.5b and the remaining UX/world packages only after P1 review. Apply the approved design system to every era, screen and interaction; avoid isolated cosmetic patches.

### P4 — Release readiness

Require formatting, unit tests, production build, browser tests, verified deployment, real mobile review, accessibility, save migration and long-session performance. Review dependency vulnerabilities and asset licensing. Commercial quality is a review outcome, not a percentage or an unverified AAA claim.

### Definition of done

Each package needs actual before/after captures, a source commit, verified test outcomes, known limitations and a playable build. No mockup may be presented as implemented gameplay. Do not claim performance targets without measurements. Avoid committing new work while a stabilization deployment is failing. Current status: production reset documented; P0 and P1 implementation and runtime evidence pending.

## Approved 3D direction

Three.js and Blender are the preferred production direction, subject to a playable vertical slice and mobile validation. Keep Canvas as the working default until the replacement passes the gates in [RENDERER-3D.md](RENDERER-3D.md). The 3D packages now take precedence over incremental cosmetic UX work. P0 evidence collection and Q0 knowledge protection remain mandatory.
