export type ParsedPostMedia =
  | { ok: true; mediaPath: string | null; mediaMimeType: string | null }
  | { ok: false; error: string };

function readMediaField(value: unknown, present: boolean): { ok: true; value: string | null } | { ok: false; error: string } {
  if (!present || value === null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "Invalid image." };
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed === "null" || trimmed === "undefined") return { ok: false, error: "Invalid image." };
  return { ok: true, value: trimmed };
}

export function parsePostMediaFields(input: object): ParsedPostMedia {
  const record = input as Record<string, unknown>;
  const path = readMediaField(record.mediaPath, "mediaPath" in record);
  if (!path.ok) return path;
  const mime = readMediaField(record.mediaMimeType, "mediaMimeType" in record);
  if (!mime.ok) return mime;
  if (path.value && !mime.value) return { ok: false, error: "Image type is missing. Upload again." };
  if (!path.value && mime.value) return { ok: false, error: "Image is missing." };
  return { ok: true, mediaPath: path.value, mediaMimeType: mime.value };
}
