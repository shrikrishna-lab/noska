---
name: design-skill
studio: design
description: Core design thinking. Use first for any UI, page, theme, or brand request to set the thesis, tokens, and critique.
inputs: ["audience", "product", "mood", "existing-brand"]
outputs: ["DESIGN.md", "tokens.json"]
dependencies: []
---
# Design Skill

## Process
1. Thesis (one sentence): who it's for, the feeling it creates, and what it is NOT.
   Example: "A calm tool for night-shift nurses: quiet, dense, trustworthy. Not playful, not neon."
2. Pick 3 personality adjectives. Let them drive every later choice.
3. Define tokens: color roles, type scale (ratio 1.2-1.333), spacing (4 or 8 base), radius, shadow, motion durations.
4. Layout: state the one focal point per screen and the reading order. Use a grid and consistent gutters.
5. Critique pass before delivering:
   - Squint test: is the hierarchy still clear when blurred?
   - Could this be swapped onto any other product unchanged? If yes, add one distinctive decision.
   - Is every element earning its space?

## Anti-generic rules
- No default purple-to-blue gradient hero.
- No three identical feature cards with emoji icons.
- No lorem ipsum. Write real, plausible copy.
- Don't use one font at one weight for everything. Pair intentionally or justify one family.
- One accent hue. Neutrals carry the rest.

## Output
DESIGN.md (thesis, adjectives, layout notes, rationale) and tokens.json.

## Done when
- [ ] Thesis names an audience and a "not".
- [ ] Every token has a purpose. None are decorative leftovers.
- [ ] The critique pass is written down, with at least one change it caused.
- [ ] HANDOFF lists the token file and the key decisions.
