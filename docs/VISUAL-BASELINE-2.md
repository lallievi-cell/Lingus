# V0.1 — Visual baseline inventory

Status: static audit only. No fresh browser screenshots or frame measurements. Source baseline: 55d2c13d3bb923c5b7ef0099f2ec66577a562d9a (game version 0.11.3). Visual roadmap: [ROADMAP-VISUAL-2.md](ROADMAP-VISUAL-2.md).

## Existing evidence

- [Opening, phone](images/valley-first-steps-390.png)
- [Camp, phone](images/valley-app-390.png)
- [Camp, desktop](images/valley-camp-1440.png)
- [Winter](images/valley-winter-390.png)
- [Buildings](images/valley-buildings.png)
- [Regional view](images/valley-region.png)
- [Composer](images/mobile-composer-390.png)

These are existing repository images, not newly inspected screenshots. Their presence does not establish current visual quality.

## Coverage inventory

- tests/art-direction.spec.ts: seasonal camp, building materials, regional scene, full phone interface, opening, missing atlas fallback.
- tests/mobile-screen-review.spec.ts: person priorities, teaching filters, dialog close, council contrast, invalid order repair.
- tests/mobile-ergonomics.spec.ts: map and composer geometry, expanded preview, panel reachability, portrait and landscape.
- tests/map-touch.spec.ts: anchored pinch, drag and cancellation, resource card positioning, overlapping target choice.
- tests/mobile-composer-flow.spec.ts: contextual composition and explicit order execution.
- tests/visual-map.spec.ts: selection at high zoom and map presentation.

## Priorities for fresh visual review

1. Opening and menu: hierarchy, identity, first meaningful action, save recovery.
2. HUD and composer: world area, tap targets, selected word and target, explicit Pronuncia, no unintended cost.
3. World: depth hierarchy, seasonal palette, material scale, fog of knowledge, readability of actual resources.
4. Animation: locomotion, idle, work, carry, teaching, animal reactions, pause and reduced motion.
5. Advanced UI: cities, diplomacy, laws, atlas and victory; use labelled prepared states where needed.

## Acceptance and next action

Capture 360x640, 390x744, 844x390 and desktop with current source SHA, using the existing Playwright scenarios. Capture a real opening and a real issued order, plus labelled advanced fixtures. Measure map bounds, interaction correctness and frame timings; compare on the same scene before and after each implementation. No renderer migration until a controlled comparison demonstrates benefit. Do not mark V0.1 complete until fresh evidence is reviewed.

The historical composer measurements in MOBILE-COMPOSITION.md are a baseline hypothesis, not fresh results. Existing screenshots and tests should be reused rather than replaced with decorative mockups. Preserve all simulation rules and saves.

Next: execute and review the baseline captures, then V0.2 art direction.
