import { getMediaMaxBytes } from "@socialbd/db";

const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export function mediaRequestByteLimit() {
  return getMediaMaxBytes() + MULTIPART_OVERHEAD_BYTES;
}

export async function readBoundedFormData(
  request: Request,
  allowedFields: readonly string[],
) {
  const max = mediaRequestByteLimit();
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > max)) {
    throw new Error("Upload is too large.");
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new Error("Invalid upload.");
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new Error("Upload is too large.");
    }
    chunks.push(value);
  }

  const body = Buffer.concat(chunks);
  const headers = new Headers(request.headers);
  headers.set("content-length", String(body.byteLength));
  const replay = new Request(request.url, { method: request.method, headers, body });
  let formData: FormData;
  try {
    formData = await replay.formData();
  } catch {
    throw new Error("Invalid upload.");
  }

  const names = [...formData.keys()];
  if (names.length > 6 || names.some((name) => !allowedFields.includes(name))) {
    throw new Error("Invalid upload.");
  }
  const files = formData.getAll("file").filter((part) => part instanceof File);
  if (files.length > 1) {
    throw new Error("Choose one image file.");
  }
  for (const [name, value] of formData.entries()) {
    if (name !== "file" && value instanceof File) {
      throw new Error("Invalid upload.");
    }
  }
  return formData;
}
