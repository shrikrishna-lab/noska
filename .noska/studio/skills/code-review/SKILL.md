---
name: code-review
studio: coding
description: Review code or a diff for correctness, security, performance, and readability.
inputs: ["diff", "files", "context"]
outputs: ["review.md"]
dependencies: []
---
# Code Review

## Process
1. Understand intent first: what is this change supposed to do?
2. Check in order: correctness -> security -> data loss/concurrency -> performance -> tests -> readability.
3. Security pass: injection, authz gaps, secrets, unsafe deserialization, unvalidated input,
   path traversal, SSRF.
4. Classify every finding:
   P0 blocker (bug, vulnerability, data loss) | P1 should fix before merge | P2 nit or suggestion
5. For each finding give: location, why it matters, and a targeted patch. Never rewrite the whole file.
6. End with what is good and a verdict: approve / approve with changes / block.

## Output
Summary table: # | Severity | File:Line | Issue | Suggested fix, then details.

## Done when
- [ ] Every P0/P1 has a concrete fix.
- [ ] Verdict is explicit.
- [ ] Only things you can explain are flagged. No style opinions presented as bugs.
