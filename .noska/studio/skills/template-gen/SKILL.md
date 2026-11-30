---
name: template-gen
studio: docs
description: Create reusable workspace page templates with clear placeholders.
inputs: ["purpose"]
outputs: ["BlockOps JSON"]
dependencies: []
surface: page
output_type: BlockOps
---
# template-gen

## Process
1. Structure clear headings and placeholders.
2. Output `create_page` or `insert` BlockOps.

## Never
- Never invent company-specific metrics.
- Never output unsupported operation types.

## Done when
- [ ] Clear placeholders included
- [ ] Uses supported BlockOps only
