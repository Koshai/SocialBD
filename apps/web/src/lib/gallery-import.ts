import { readFile } from "node:fs/promises";
import path from "node:path";

import { saveOrganizationMedia } from "@socialbd/db";
import sharp from "sharp";

import { getGalleryImageById } from "@/lib/idea-gallery";

export async function importGalleryImageForOrganization(
  organizationId: string,
  galleryImageId: string,
) {
  const image = getGalleryImageById(galleryImageId);
  if (!image) {
    throw new Error("Gallery image not found.");
  }

  if (!image.src.startsWith("/gallery/") || image.src.includes("..") || image.src.includes("\\")) {
    throw new Error("Gallery image not found.");
  }
  const publicGallery = path.resolve(process.cwd(), "public", "gallery");
  const absolutePath = path.resolve(process.cwd(), "public", image.src.slice(1));
  const relative = path.relative(publicGallery, absolutePath);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Gallery image not found.");
  }
  const source = await readFile(absolutePath);
  const png = await sharp(source).resize(1080, 1080, { fit: "cover" }).png().toBuffer();

  return saveOrganizationMedia({
    organizationId,
    buffer: png,
    mimeType: "image/png",
  });
}
