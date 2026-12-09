import {
  createWorkspaceGalleryImage,
  findWorkspaceGalleryImageByPath,
  settleGalleryInsert,
  getMediaMaxBytes,
  isAllowedImageMimeType,
  listWorkspaceGalleryImages,
  removeUnassociatedMedia,
  saveOrganizationMedia,
  withImageAdmission,
} from "@socialbd/db";
import { NextResponse } from "next/server";

import { readBoundedFormData } from "@/lib/bounded-form";
import { requireActiveOrganization } from "@/lib/dashboard-session";
import { isGalleryCategory } from "@/lib/idea-gallery";
import { serializeWorkspaceGalleryImage } from "@/lib/workspace-gallery-api";

export async function GET(request: Request) {
  const { organizationId } = await requireActiveOrganization();
  const { searchParams } = new URL(request.url);
  const categoryRaw = searchParams.get("category") ?? "all";
  const category = categoryRaw === "all" || isGalleryCategory(categoryRaw) ? categoryRaw : "all";
  const search = searchParams.get("q")?.trim() || undefined;

  const images = await listWorkspaceGalleryImages({
    organizationId,
    category,
    search,
  });

  return NextResponse.json({
    images: images.map(serializeWorkspaceGalleryImage),
  });
}

export async function POST(request: Request) {
  const { organizationId, userId } = await requireActiveOrganization();

  let formData: FormData;
  try {
    formData = await withImageAdmission(() =>
      readBoundedFormData(request, ["file", "category", "name"]),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid upload.";
    const status = message === "Upload is too large." ? 413 : message === "Image processing is busy." ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }

  const file = formData.get("file");
  const categoryRaw = String(formData.get("category") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
  }
  if (!isGalleryCategory(categoryRaw)) {
    return NextResponse.json({ error: "Choose a valid category." }, { status: 400 });
  }

  const mimeType = file.type || "application/octet-stream";
  if (!isAllowedImageMimeType(mimeType)) {
    return NextResponse.json(
      { error: "Only JPEG, PNG, GIF, and WebP images are supported." },
      { status: 400 },
    );
  }
  if (file.size > getMediaMaxBytes()) {
    return NextResponse.json({ error: "Image must be 8 MB or smaller." }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveOrganizationMedia({ organizationId, buffer, mimeType });
    const settled = await settleGalleryInsert({
      insert: () =>
        createWorkspaceGalleryImage({
          organizationId,
          uploadedByUserId: userId,
          name: name || file.name.replace(/\.[^.]+$/, "") || "Uploaded image",
          category: categoryRaw,
          mediaPath: saved.relativePath,
          mediaMimeType: saved.mimeType,
        }),
      confirm: () => findWorkspaceGalleryImageByPath(organizationId, saved.relativePath),
      remove: () => removeUnassociatedMedia(saved.relativePath, organizationId),
    });
    if (settled.kind === "inserted" || settled.kind === "kept") {
      return NextResponse.json({ image: serializeWorkspaceGalleryImage(settled.image) });
    }
    if (settled.kind === "unknown" || settled.kind === "cleanup-failed") {
      return NextResponse.json({ error: "Upload could not be confirmed." }, { status: 500 });
    }
    return NextResponse.json({ error: "Upload failed." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
