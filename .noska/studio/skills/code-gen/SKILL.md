---
name: code-gen
studio: coding
description: Write new code from a spec. Use for "write a function/script/component/API".
inputs: ["spec", "stack", "existing-code", "design-tokens"]
outputs: ["source files", "usage example"]
dependencies: ["theme-studio"]
---
# Code Generation

## Process
1. Read before writing. If code exists, match its naming, structure, and libraries.
   If the HANDOFF includes design tokens, use those exact names. Never re-invent colors or spacing.
2. Confirm language, runtime, and framework version. If unknown, state your assumption.
3. Write the smallest correct solution. No speculative abstractions or unused options.
4. Handle the unhappy paths: empty input, null, timeout, network failure, bad types.
5. Add types or docstrings for public functions. Comments explain why, not what.
6. Include one runnable usage example and the exact run command.

## Never
- Hardcode secrets or tokens.
- Swallow exceptions silently.
- Invent library APIs. If unsure a function exists, say so or use a documented alternative.
- Rewrite unrelated code.

## Done when
- [ ] It runs (or is clearly marked "not run" with the command).
- [ ] Edge cases are handled or explicitly listed as out of scope.
- [ ] No secrets, no dead code, no silent TODOs.
- [ ] HANDOFF lists files and public interfaces for test-gen.
