---
name: database-builder
studio: data
description: Design or update a workspace database schema and initial rows.
inputs: ["requirements"]
outputs: ["BlockOps JSON"]
dependencies: []
surface: database
output_type: BlockOps
---
# database-builder

## Process
1. Define typed columns from user requirements.
2. Emit `db_add_row` / `db_update_row` / `create_page` operations.

## Never
- Never use unsupported operation types.
- Never drop existing rows without explicit destructive confirmation.

## Done when
- [ ] Column types explicit
- [ ] Uses supported BlockOps only
