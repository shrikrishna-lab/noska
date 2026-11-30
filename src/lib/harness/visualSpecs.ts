export interface VisualValidationResult {
  valid: boolean;
  kind: "mermaid" | "vega_lite" | "svg_spec" | "none";
  errors: string[];
  checksRun: string[];
}

const MERMAID_HEADER_RE =
  /^\s*(?:graph\s+(?:TB|TD|BT|RL|LR)|flowchart\s+(?:TB|TD|BT|RL|LR)|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|mindmap|timeline|gitGraph)\b/i;

/**
 * Structural syntax check for Mermaid blocks (no LLM call required).
 */
export function validateMermaidSpec(code: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const trimmed = code.trim();
  if (!trimmed) {
    return { valid: false, errors: ["Mermaid block is empty."] };
  }
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
  if (lines.length === 0 || !MERMAID_HEADER_RE.test(lines[0])) {
    errors.push(`Invalid or missing Mermaid diagram declaration header: "${lines[0] ?? ""}".`);
  }

  // Check balanced delimiters across non-comment lines
  let sq = 0;
  let round = 0;
  let curly = 0;
  let quoteCount = 0;
  for (const ch of lines.join("\n")) {
    if (ch === "[") sq += 1;
    else if (ch === "]") sq -= 1;
    else if (ch === "(") round += 1;
    else if (ch === ")") round -= 1;
    else if (ch === "{") curly += 1;
    else if (ch === "}") curly -= 1;
    else if (ch === '"') quoteCount += 1;
    if (sq < 0 || round < 0 || curly < 0) break;
  }
  if (sq !== 0) errors.push("Unbalanced square brackets `[...]` in Mermaid syntax.");
  if (round !== 0) errors.push("Unbalanced parentheses `(...)` in Mermaid syntax.");
  if (curly !== 0) errors.push("Unbalanced braces `{...}` in Mermaid syntax.");
  if (quoteCount % 2 !== 0) errors.push("Unterminated double quote in Mermaid syntax.");

  if (/-->\s*$/m.test(trimmed)) {
    errors.push("Dangling Mermaid edge (`-->` without target node).");
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates compact Vega-Lite / chart JSON specs client-side.
 */
export function validateVegaLiteSpec(rawJson: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      return { valid: false, errors: ["Chart JSON must be an object."] };
    }
    if (!parsed.mark && !Array.isArray(parsed.layer)) {
      errors.push("Vega-Lite spec missing `mark` or `layer`.");
    }
    if (!parsed.data && !parsed.datasets) {
      errors.push("Vega-Lite spec missing `data` payload.");
    }
  } catch (err) {
    errors.push(err instanceof Error ? `Invalid Vega-Lite JSON: ${err.message}` : "Invalid Vega-Lite JSON.");
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Rejects hand-drawn pixel/path SVG dumps (`<svg>...`) in favor of compact declarative specs,
 * or validates compact JSON `svg_spec` primitives (`shapes` array).
 */
export function validateStructuredSvgSpec(rawJson: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  try {
    const parsed = JSON.parse(rawJson) as { shapes?: unknown[]; width?: number; height?: number };
    if (!Array.isArray(parsed.shapes) || parsed.shapes.length === 0) {
      errors.push("Structured SVG spec must contain a non-empty `shapes` array.");
    }
  } catch {
    errors.push("Invalid JSON in `svg_spec` block.");
  }
  return { valid: errors.length === 0, errors };
}

export function validateVisualOutput(text: string): VisualValidationResult {
  const checksRun: string[] = [];
  const errors: string[] = [];
  let kind: VisualValidationResult["kind"] = "none";

  const mermaidRegex = /```mermaid\s*([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = mermaidRegex.exec(text)) !== null) {
    kind = "mermaid";
    checksRun.push("mermaid syntax validation");
    const res = validateMermaidSpec(m[1]);
    errors.push(...res.errors);
  }

  const vegaRegex = /```(?:vega-lite|vega|chart-json)\s*([\s\S]*?)```/gi;
  while ((m = vegaRegex.exec(text)) !== null) {
    kind = "vega_lite";
    checksRun.push("vega-lite JSON validation");
    const res = validateVegaLiteSpec(m[1]);
    errors.push(...res.errors);
  }

  const svgSpecRegex = /```svg-spec\s*([\s\S]*?)```/gi;
  while ((m = svgSpecRegex.exec(text)) !== null) {
    kind = "svg_spec";
    checksRun.push("structured svg-spec validation");
    const res = validateStructuredSvgSpec(m[1]);
    errors.push(...res.errors);
  }

  // Detect unclosed ```mermaid blocks
  if (/```mermaid\b/i.test(text) && !/```mermaid[\s\S]*?```/i.test(text)) {
    kind = "mermaid";
    checksRun.push("mermaid syntax validation");
    errors.push("Unclosed ```mermaid code block.");
  }

  return {
    valid: errors.length === 0,
    kind,
    errors,
    checksRun,
  };
}
