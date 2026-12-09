import { readBoundedFormData, mediaRequestByteLimit } from "../../apps/web/src/lib/bounded-form";
import { describe, expect, it } from "vitest";

function multipart(parts: Array<{ name: string; filename?: string; value: string }>, boundary = "----queueora") {
  const chunks = parts.map((part) => {
    const disposition = part.filename
      ? `Content-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\nContent-Type: image/png\r\n\r\n`
      : `Content-Disposition: form-data; name="${part.name}"\r\n\r\n`;
    return `--${boundary}\r\n${disposition}${part.value}\r\n`;
  });
  return Buffer.from(`${chunks.join("")}--${boundary}--\r\n`);
}

function requestFor(body: Buffer | null, headers: Record<string, string>, stream = false) {
  if (stream && body) {
    return new Request("http://127.0.0.1/upload", {
      method: "POST",
      headers,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(body);
          controller.close();
        },
      }),
      duplex: "half",
    } as RequestInit);
  }
  return new Request("http://127.0.0.1/upload", {
    method: "POST",
    headers: body ? { ...headers, "content-length": String(headers["content-length"] ?? body.byteLength) } : headers,
    body: body ?? undefined,
  });
}

describe("bounded multipart reader", () => {
  it("accepts the upload field contract and rejects unexpected or oversized bodies", async () => {
    const png = multipart([{ name: "file", filename: "a.png", value: "png" }]);
    const ok = await readBoundedFormData(
      requestFor(png, { "content-type": "multipart/form-data; boundary=----queueora" }),
      ["file"],
    );
    expect(ok.get("file")).toBeInstanceOf(File);

    const gallery = multipart([
      { name: "file", filename: "a.png", value: "png" },
      { name: "category", value: "product" },
      { name: "name", value: "One" },
    ]);
    const galleryForm = await readBoundedFormData(
      requestFor(gallery, { "content-type": "multipart/form-data; boundary=----queueora" }),
      ["file", "category", "name"],
    );
    expect(galleryForm.get("name")).toBe("One");

    const missingLength = multipart([{ name: "file", filename: "a.png", value: "png" }]);
    const streamed = await readBoundedFormData(
      requestFor(missingLength, { "content-type": "multipart/form-data; boundary=----queueora" }, true),
      ["file"],
    );
    expect(streamed.get("file")).toBeInstanceOf(File);

    await expect(
      readBoundedFormData(
        requestFor(png, {
          "content-type": "multipart/form-data; boundary=----queueora",
          "content-length": String(mediaRequestByteLimit() + 1),
        }),
        ["file"],
      ),
    ).rejects.toThrow(/too large/);

    const extra = multipart([
      { name: "file", filename: "a.png", value: "png" },
      { name: "other", filename: "b.png", value: "png" },
    ]);
    await expect(
      readBoundedFormData(
        requestFor(extra, { "content-type": "multipart/form-data; boundary=----queueora" }),
        ["file"],
      ),
    ).rejects.toThrow(/Invalid upload/);

    const many = multipart(Array.from({ length: 7 }, (_, index) => ({ name: "file", value: String(index) })));
    await expect(
      readBoundedFormData(
        requestFor(many, { "content-type": "multipart/form-data; boundary=----queueora" }),
        ["file"],
      ),
    ).rejects.toThrow(/Invalid upload/);

    await expect(
      readBoundedFormData(
        requestFor(Buffer.from("not-multipart"), { "content-type": "multipart/form-data; boundary=----queueora" }),
        ["file"],
      ),
    ).rejects.toThrow(/Invalid upload/);
  });

  it("cancels a body that grows past the cap", async () => {
    let cancelled = false;
    const max = mediaRequestByteLimit();
    const request = new Request("http://127.0.0.1/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=----queueora" },
      body: new ReadableStream({
        pull(controller) {
          controller.enqueue(new Uint8Array(64 * 1024));
        },
        cancel() {
          cancelled = true;
        },
      }),
      duplex: "half",
    } as RequestInit);
    await expect(readBoundedFormData(request, ["file"])).rejects.toThrow(/too large/);
    expect(cancelled).toBe(true);
    expect(max).toBeGreaterThan(8 * 1024 * 1024);
  });
});
