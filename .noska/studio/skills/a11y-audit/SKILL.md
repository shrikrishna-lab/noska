---
name: a11y-audit
studio: design
description: WCAG 2.2 AA audit of a design or UI code, with prioritized fixes.
inputs: ["tokens", "markup", "components"]
outputs: ["a11y-report.md"]
dependencies: []
---
# Accessibility Audit (WCAG 2.2 AA)

## Checklist
- Contrast: text 4.5:1 (large 3:1); UI components and focus indicators 3:1.
- Color alone: errors, status, and links are never conveyed by color only.
- Keyboard: everything reachable and operable; logical tab order; no traps; visible focus.
- Targets: interactive targets >= 24x24 CSS px.
- Semantics: real button/a/label; one h1; landmarks; inputs have labels.
- Images/icons: meaningful alt text; decorative ones hidden from assistive tech.
- Motion: respect prefers-reduced-motion; no flashing over 3 times/second.
- Forms: errors announced and tied to fields via aria-describedby.
- Zoom/reflow: usable at 200% zoom and 320px width without horizontal scroll.

## Output
Table: Issue | Where | WCAG ref | Severity (P0/P1/P2) | Fix
P0 = blocks a user entirely. P1 = significantly harder. P2 = polish.
Give the actual fix (code or token change), not just the problem.

## Done when
- [ ] Every checklist item is marked pass, fail, or not applicable.
- [ ] Every P0 has a concrete fix.
- [ ] States that automated and manual review are separate. Screen-reader testing is
      "not run" unless actually done.
