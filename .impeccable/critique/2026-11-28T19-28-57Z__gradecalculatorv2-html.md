---
target: the calculator
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 1
target_identity: "file:/Users/matthewfeil/MatthewFeil.github.io/gradecalculatorv2.html"
target_fingerprint: "sha256:4d910b1449abf65f549100d161b93af661619ee150961c658a4ffd771e96fb8d"
target_path: /Users/matthewfeil/MatthewFeil.github.io/gradecalculatorv2.html
timestamp: 2026-11-28T19-28-57Z
slug: gradecalculatorv2-html
---
# Finals Grade Calculator critique

Method: dual-agent (design_review and detector_review)

**27/40.** The calculator’s strongest feature is its side-by-side comparison of final-exam targets in a clear list. Its most consequential design issue is that defaults are saved immediately inside dialogs that otherwise require Save.

| Heuristic | Score | Main observation |
|---|---:|---|
| Visibility of status | 3/4 | Results update visibly. The table announces the initial result, with no announcement of subsequent recalculations. |
| Match with the real world | 3/4 | Familiar grade terms. Current grade could specify the grade before the final. |
| User control | 2/4 | Trial mode is reversible. Default resets persist on dismissal. |
| Consistency | 3/4 | Controls are cohesive. Reset and Save imply different timing. |
| Error prevention | 2/4 | Ordered cutoffs help. Persisted custom scales and immediate resets are easy to overlook. |
| Recognition | 3/4 | Inputs stay in view. Clean table edges obscure the scroll range. |
| Efficiency | 3/4 | Live results and local persistence make repeat use quick. |
| Minimalism | 3/4 | Square controls, flat surfaces, and right-aligned scores suit the site. |
| Error recovery | 3/4 | Error messages name the issue. The scale editor focuses the affected input. |
| Help | 2/4 | Settings examples and breakdowns work. First-use guidance is sparse. |

## Design specificity

The comparison table and the trial view match the two questions the calculator is for. The site’s flat styling, heavy title, red initial, and square inputs give both views a consistent identity. The grade target is the strongest moment. Supporting context should help students trust the assumptions behind that target. The detector flagged nine font-size advisories. The 0.86rem field label is within the documented label range, and the compact desktop title and prominent score values serve an intentional hierarchy. The remaining size variations are lower priority than the interaction findings.

## Strengths

- Right-aligned target percentages scan easily. Impossible and Guaranteed have written labels in addition to color.
- Trial mode keeps the current grade visible and has a clear way back to the table.
- The settings breakdown and rounding example communicate concrete calculation assumptions.

## Priority issues

1. **P1 · Stage defaults until Save.** With a 90% current grade, resetting the final weight from 35% to 20% and closing with × persisted the reset, changing the A target from 97.15% to Impossible. Treat all three defaults as pending edits and commit them through Save. Suggested command: $impeccable harden.
2. **P2 · Make first use clear.** The 92.5 placeholder can look like a prefilled score. Identify it as an example and say the current grade is before the final. Use neutral guidance if a trial value is blank. Suggested command: $impeccable clarify.
3. **P2 · Surface custom grading rules.** The collapsed bar shows final weight and rounding. Add a compact Custom scale indicator when cutoffs differ from the defaults, so returning students can identify settings saved for a different class. Suggested command: $impeccable clarify.
4. **P2 · Show the table’s scroll range.** At 390px with a 90% current grade, the visible table began at A even though A+ was directly above. Keep the opening range and use a subtle scrollbar to expose the full range without extra instructions. Suggested command: $impeccable adapt.
5. **P2 · Announce revised targets.** The table’s status stays at Final score targets ready during later recalculations. Announce a short update when a valid grade is committed without reading the entire table. Suggested command: $impeccable harden.

## Persona and flow checks

- A first-time student needs to know the bare number is an example and to enter the grade before the final.
- A student on a phone needs to see that rows exist above and below the visible range.
- A screen-reader user needs to know that an edit recalculated the table after the initial announcement.

The main flow has one required input and two optional controls. Settings disclose advanced choices on demand. The table is reference material, so all the grades can stay visible through scrolling. The design should bring existing assumptions closer to the result without adding a new choice before calculation.

## Questions to consider

Which matters first: predictable settings changes, clearer first use, or easier results discovery? Should the next pass cover that priority alone or the five findings?
