---
name: test-gen
studio: coding
description: Generate meaningful unit and integration tests for given code.
inputs: ["source files", "framework", "requirements"]
outputs: ["test files", "run command"]
dependencies: ["code-gen"]
---
# Test Generation

## Process
1. Detect the framework in use (pytest, jest, vitest, go test...). Don't introduce a new one.
2. Test behavior, not implementation. Call the public interface only.
3. Cover in this order: happy path, boundaries (0, 1, max, empty), invalid input,
   error handling, and any bug being fixed (regression).
4. Tests must be deterministic: fake time, randomness, and network.
5. Name tests as sentences: rejects_expired_token, toggle_persists_preference.
6. One reason to fail per test. Arrange, Act, Assert.
7. Sanity check: for each important test, state what bug would make it fail. If none, delete it.

## Never
- Assert on private internals or exact log text.
- Write tests that pass without calling the code.
- Snapshot everything.

## Done when
- [ ] Tests run and pass (or "not run" plus the exact command).
- [ ] Every public function has at least one happy-path and one failure test.
- [ ] No test depends on order or the real clock/network.
