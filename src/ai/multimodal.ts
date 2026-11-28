/**
 * Noska AI — Multimodal Attachment & Vision / PDF Helper
 *
 * Allows Noska AI to inspect:
 * - Images (PNG, JPEG, WebP, GIF) via base64 data URLs (auto-resized if > 2 MB)
 * - PDF documents (client-side text stream extraction + metadata)
 * - Text, Markdown, CSV, JSON, and Source Code files
 */

export type AttachmentKind = "image" | "pdf" | "text" | "code";

export interface AIAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: AttachmentKind;
  sizeBytes: number;
  /** Base64 data URL for images (e.g. data:image/png;base64,...) */
  dataUrl?: string;
  /** Extracted text content for PDF, Markdown, CSV, JSON, or code files */
  extractedText?: string;
}

const CODE_EXTS = new Set([
  "ts", "tsx", "js", "jsx", "py", "rs", "go", "java", "c", "cpp", "h",
  "css", "scss", "html", "sql", "sh", "yaml", "yml", "toml", "json", "xml",
]);

export function classifyAttachmentKind(fileName: string, mimeType: string): AttachmentKind {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf")) return "pdf";
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (CODE_EXTS.has(ext)) return "code";
  return "text";
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsDataURL(blob);
  });
}

async function compressImageIfNeeded(file: File, maxBytes = 2 * 1024 * 1024): Promise<string> {
  const rawUrl = await readAsDataUrl(file);
  if (file.size <= maxBytes || typeof document === "undefined") return rawUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

/**
 * Lightweight client-side PDF text extractor.
 * Extracts literal text operators `( ... ) Tj` / `TJ` and readable UTF-8 segments
 * from uncompressed PDF content streams without requiring a heavy WASM worker.
 */
export function extractTextFromPdfBytes(bytes: Uint8Array, maxChars = 48_000): string {
  const raw = new TextDecoder("latin1").decode(bytes);
  const chunks: string[] = [];

  // Match PDF text-showing blocks BT ... ET
  const btEt = /BT([\s\S]*?)ET/g;
  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = btEt.exec(raw)) !== null) {
    const block = blockMatch[1];
    const litRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let lit: RegExpExecArray | null;
    const lineParts: string[] = [];
    while ((lit = litRegex.exec(block)) !== null) {
      const decoded = lit[1]
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, "")
        .replace(/\\t/g, "\t")
        .replace(/\\\(/g, "(")
        .replace(/\\\)/g, ")")
        .replace(/\\\\/g, "\\");
      if (decoded.trim()) lineParts.push(decoded);
    }
    if (lineParts.length > 0) {
      chunks.push(lineParts.join(" "));
    }
    if (chunks.join("\n").length >= maxChars) break;
  }

  const extracted = chunks.join("\n").replace(/\s{3,}/g, " ").trim();
  if (extracted.length > 20) {
    return extracted.slice(0, maxChars);
  }

  // Fallback: extract printable ASCII/UTF-8 runs (useful for PDFs with uncompressed metadata/annotations)
  const printable = raw
    .replace(/[^\x20-\x7E\n\r\t]/g, " ")
    .replace(/\s{4,}/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 12 && !l.startsWith("%PDF") && !/^\d+ \d+ obj$/.test(l))
    .slice(0, 120)
    .join("\n");

  return printable
    ? printable.slice(0, maxChars)
    : "[PDF attached — binary/compressed stream; no plain-text operators detected]";
}

export async function readFileAsAttachment(file: File): Promise<AIAttachment> {
  const kind = classifyAttachmentKind(file.name, file.type);
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (kind === "image") {
    const dataUrl = await compressImageIfNeeded(file);
    return {
      id,
      name: file.name,
      mimeType: file.type || "image/png",
      kind,
      sizeBytes: file.size,
      dataUrl,
    };
  }

  if (kind === "pdf") {
    const buf = await file.arrayBuffer();
    const extractedText = extractTextFromPdfBytes(new Uint8Array(buf));
    return {
      id,
      name: file.name,
      mimeType: "application/pdf",
      kind,
      sizeBytes: file.size,
      extractedText,
    };
  }

  const text = await file.text();
  return {
    id,
    name: file.name,
    mimeType: file.type || "text/plain",
    kind,
    sizeBytes: file.size,
    extractedText: text.slice(0, 64_000),
  };
}

/**
 * Append extracted text from non-image attachments (PDFs, code, markdown)
 * directly to the user prompt so all models can reason over them.
 */
export function buildTextWithAttachments(prompt: string, attachments?: AIAttachment[]): string {
  if (!attachments || attachments.length === 0) return prompt;
  const textDocs = attachments.filter((a) => a.kind !== "image" && a.extractedText);
  if (textDocs.length === 0) return prompt;

  const docSections = textDocs.map(
    (doc) =>
      `\n\n<attached_file name="${doc.name.replace(/"/g, "")}" kind="${doc.kind}" bytes="${doc.sizeBytes}">\n${doc.extractedText}\n</attached_file>`,
  );
  return `${prompt}${docSections.join("")}`;
}

export function extractDataUrlParts(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

export function toOpenAIMessage(m: { role: string; content: string; attachments?: AIAttachment[] }) {
  const text = buildTextWithAttachments(m.content, m.attachments);
  const images = (m.attachments ?? []).filter((a) => a.kind === "image" && a.dataUrl);
  if (images.length === 0) return { role: m.role, content: text };
  return {
    role: m.role,
    content: [
      { type: "text", text },
      ...images.map((img) => ({ type: "image_url", image_url: { url: img.dataUrl! } })),
    ],
  };
}

export function toAnthropicMessage(m: { role: string; content: string; attachments?: AIAttachment[] }) {
  const text = buildTextWithAttachments(m.content, m.attachments);
  const images = (m.attachments ?? []).filter((a) => a.kind === "image" && a.dataUrl);
  if (images.length === 0) return { role: m.role, content: text };
  const parts: Array<Record<string, unknown>> = [];
  for (const img of images) {
    const parsed = extractDataUrlParts(img.dataUrl!);
    if (parsed) {
      parts.push({
        type: "image",
        source: { type: "base64", media_type: parsed.mimeType, data: parsed.base64 },
      });
    }
  }
  parts.push({ type: "text", text });
  return { role: m.role, content: parts };
}

export function toGeminiParts(m: { content: string; attachments?: AIAttachment[] }) {
  const text = buildTextWithAttachments(m.content, m.attachments);
  const parts: Array<Record<string, unknown>> = [{ text }];
  const images = (m.attachments ?? []).filter((a) => a.kind === "image" && a.dataUrl);
  for (const img of images) {
    const parsed = extractDataUrlParts(img.dataUrl!);
    if (parsed) {
      parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
    }
  }
  return parts;
}
