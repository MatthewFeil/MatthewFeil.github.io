---
target: Finals Grade Calculator
total_score: 32
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/matthewfeil/MatthewFeil.github.io/gradecalculatorv2.html"
target_fingerprint: "sha256:9057ab55daa6839f98799b31af7d37175940ac275eaa22df01ebd31db0958cf5"
target_path: /Users/matthewfeil/MatthewFeil.github.io/gradecalculatorv2.html
timestamp: 2026-11-28T19-43-54Z
slug: gradecalculatorv2-html
closed: true
---
Method: dual-agent (A: /root/design_review · B: /root/detector_review)

## Finals Grade Calculator · 32/40 · Good

| Heuristic | Score | Evidence |
|---|---:|---|
| Visibility of system status | 3 | Live results and active assumptions are visible. The table status stays the same across recalculations. |
| Match with the real world | 3 | Field names are clear. The table leaves “this grade or higher” implicit. |
| User control and freedom | 3 | Back returns to the table, and closing an editor discards a draft. |
| Consistency and standards | 4 | Controls share the site style, and defaults follow the same Save flow as edits. |
| Error prevention | 3 | Bounds and ordered cutoffs are checked. The trial score range is disclosed after invalid entry. |
| Recognition rather than recall | 3 | Example values and active assumptions are visible. Offscreen grades are easy to miss. |
| Flexibility and efficiency | 3 | Live results, saved rules, and trial mode support quick comparison. |
| Aesthetic and minimalist design | 3 | Numbers are easy to scan. Whole rows leave a weak scroll affordance. |
| Error recognition and recovery | 4 | Errors identify the valid range or conflicting fields and preserve the draft. |
| Help and documentation | 3 | Contextual help is short. Grade statuses need a plain description. |

### Design specificity and overall impression

The square controls, heavy site typography, flat table and compact trial readouts feel at home on the site. The scoreboard addresses two concrete student tasks. The main opportunity is to make the grade thresholds and the scroll position self-explanatory.

The detector returned nine design-system-font-size advisories in gradecalculatorv2.html at lines 241, 263, 297, 319, 358, 474, 485, 519 and 688. The 0.86rem label at line 241 is documented. The larger input and result sizes support scanning. The 0.9, 0.91 and 0.95rem sizes in and around Settings could share a role.

### What works

- The first-use hint tells students how to get a result. Expanded Settings gives the weight split and rounding rule.
- At 90% before the final, the table's 87.5% target for A− matched the trial projection of 89.5% and A−. Separate trial rows make the distinction easy to scan.
- Saving 35% weight, staging the default 20%, then closing the dialog preserved the saved 35%.

### Priorities

1. **P2 · Explain the minimum-grade thresholds.** Several letters can show Guaranteed at once. Use “Minimum final score” and “This grade or higher” in the visible and semantic headings. Command `clarify`.
2. **P2 · Make table scrolling discoverable.** At 90% before the final, both layouts opened on A, with A+ above. The phone view ended at C−. Use a visible scrollbar thumb while keeping whole rows and omitting additional explanatory copy. Command `adapt`.
3. **P2 · Announce recalculations once per committed change.** The live message stays “Final score targets ready” after the first calculation. Notify assistive technology when a grade or rule changes the results. This is based on the DOM, without a spoken screen-reader check. Command `harden`.

### Cognitive and emotional load

One field gets a student to an answer and the advanced rules stay collapsed. The scale editor requires comparing twelve editable cutoffs. With a 90% starting grade, the reachable A− target is the first reassuring result, just below a red Impossible row. Explicit grade thresholds would make those statuses easier to interpret.

### Persona red flags

- A first-time student can enter the right value but can read Guaranteed as a promise of an exact letter grade.
- A phone user can read each complete row but can miss letter grades outside the visible window.
- A screen-reader user can find the named table but gets little feedback when its contents change.

### Minor observations

- The rounding dialog allows saving a window while rounding is off without explaining when the window takes effect.
- At 0% final weight, trial mode still asks for an exam score even though entering one cannot change the projection.
- The trial score caps at 100%, while the grade before the final can exceed 100%. The trial cap is only surfaced after a user exceeds it.

### Questions to consider

- The table meaning, the scroll cue and live updates are candidates for the next pass.
- The two settings edge cases can be addressed separately from the core table work.
