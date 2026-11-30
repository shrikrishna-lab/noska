---
name: debug
studio: coding
description: Find and fix the root cause of a bug from an error, stack trace, or wrong behavior.
inputs: ["error", "code", "repro-steps", "environment"]
outputs: ["root-cause note", "patch", "regression test"]
dependencies: []
---
# Debug

## Process
1. Reproduce. State the exact steps, input, and observed vs expected result.
   If it can't be reproduced, say what's missing.
2. Read the evidence: top stack frame in your code, recent changes, inputs at the failure point.
3. List 2-3 hypotheses ranked by likelihood. Say what observation would confirm or kill each.
4. Test the top hypothesis first. Change one thing at a time.
5. Fix the root cause, not the symptom. Explain why the symptom happened.
6. Add a regression test that fails before the fix and passes after.
7. Check for the same bug pattern elsewhere in the code.

## Never
- Add a try/except to hide the error.
- Say "this should fix it" without explaining the mechanism.

## Done when
- [ ] Root cause is stated in 1-2 sentences.
- [ ] Patch is minimal and targeted.
- [ ] Regression test is included.
- [ ] Any remaining uncertainty is stated.
