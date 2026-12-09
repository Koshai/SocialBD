import { constants } from "node:fs";
import { lstat, mkdir, open, readFile, realpath, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isAllowedImageMimeType, validateImageBytes } from "./image-bytes";

const MAX_BYTES = 8 * 1024 * 1024;
const ORG_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}\.(jpg|jpeg|png|gif|webp)$/;

export { isAllowedImageMimeType, withImageAdmission, imageAdmissionLimits } from "./image-bytes";

export function getMediaMaxBytes() {
  return MAX_BYTES;
}

export function isOrganizationStorageId(value: string) {
  return ORG_ID.test(value);
}

function getMonorepoRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
}

export function getMediaStorageRoot() {
  const configured = process.env.MEDIA_STORAGE_PATH?.trim();
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(getMonorepoRoot(), configured);
  }
  return path.join(getMonorepoRoot(), "storage", "uploads");
}

/** Stored contract: `{organizationId}/{fileId}.{ext}` using forward slashes. Organization ids are text, not assumed UUIDs. */
export function parseCanonicalMediaPath(relativePath: string) {
  if (typeof relativePath !== "string" || relativePath.length === 0 || relativePath.length > 180) {
    throw new Error("Invalid media path.");
  }
  if (relativePath.includes("\0") || relativePath.includes("\\") || relativePath.includes(":")) {
    throw new Error("Invalid media path.");
  }
  if (relativePath.startsWith("/") || relativePath.includes("//") || relativePath.includes("%")) {
    throw new Error("Invalid media path.");
  }
  const segments = relativePath.split("/");
  if (segments.length !== 2) {
    throw new Error("Invalid media path.");
  }
  const [organizationId, fileName] = segments;
  if (
    !organizationId ||
    !fileName ||
    organizationId === "." ||
    organizationId === ".." ||
    fileName === "." ||
    fileName === ".." ||
    !ORG_ID.test(organizationId) ||
    !FILE_NAME.test(fileName)
  ) {
    throw new Error("Invalid media path.");
  }
  return { organizationId, fileName, relativePath: `${organizationId}/${fileName}` };
}

function containedAbsolute(relativePath: string) {
  const parsed = parseCanonicalMediaPath(relativePath);
  const root = path.resolve(getMediaStorageRoot());
  const absolute = path.resolve(root, parsed.organizationId, parsed.fileName);
  const rel = path.relative(root, absolute);
  const parts = rel.split(path.sep);
  if (
    !rel ||
    rel.startsWith("..") ||
    path.isAbsolute(rel) ||
    parts.length !== 2 ||
    parts[0] !== parsed.organizationId ||
    parts[1] !== parsed.fileName
  ) {
    throw new Error("Invalid media path.");
  }
  return { ...parsed, root, absolute };
}

/**
 * The configured root may be a deployment link. The organization directory and the file must not be.
 * The file's real path must be the named file inside that organization directory, not another workspace reached by a junction.
 */
async function assertPhysicalOrganizationFile(organizationId: string, absolute: string) {
  const root = path.resolve(getMediaStorageRoot());
  let trustedRoot: string;
  try {
    trustedRoot = await realpath(/*turbopackIgnore: true*/ root);
  } catch {
    throw new Error("Invalid media path.");
  }
  const orgPath = path.join(root, organizationId);
  let orgStat;
  try {
    orgStat = await lstat(orgPath);
  } catch {
    throw new Error("Invalid media path.");
  }
  if (orgStat.isSymbolicLink() || !orgStat.isDirectory()) {
    throw new Error("Invalid media path.");
  }
  const orgReal = await realpath(orgPath);
  if (path.relative(trustedRoot, orgReal) !== organizationId) {
    throw new Error("Invalid media path.");
  }
  let fileStat;
  try {
    fileStat = await lstat(absolute);
  } catch {
    throw new Error("Invalid media path.");
  }
  if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
    throw new Error("Invalid media path.");
  }
  if (fileStat.nlink > 1) {
    throw new Error("Invalid media path.");
  }
  if (fileStat.size > MAX_BYTES) {
    throw new Error("Image must be 8 MB or smaller.");
  }
  const fileReal = await realpath(absolute);
  if (path.relative(orgReal, fileReal) !== path.basename(absolute)) {
    throw new Error("Invalid media path.");
  }
}

export function resolveMediaAbsolutePath(relativePath: string) {
  return containedAbsolute(relativePath).absolute;
}

export function assertMediaBelongsToOrganization(relativePath: string, organizationId: string) {
  const parsed = parseCanonicalMediaPath(relativePath);
  if (!isOrganizationStorageId(organizationId) || parsed.organizationId !== organizationId) {
    throw new Error("Media does not belong to this workspace.");
  }
}

export async function readOrganizationMedia(relativePath: string) {
  const located = containedAbsolute(relativePath);
  const { absolute } = located;
  await assertPhysicalOrganizationFile(located.organizationId, absolute);
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);
  const handle = await open(absolute, flags);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_BYTES) {
      throw new Error("Invalid media path.");
    }
    return await readFile(handle);
  } finally {
    await handle.close();
  }
}

export async function saveOrganizationMedia(input: {
  organizationId: string;
  buffer: Buffer;
  mimeType: string;
}) {
  if (!isOrganizationStorageId(input.organizationId)) {
    throw new Error("Invalid media path.");
  }
  const validated = await validateImageBytes(input.buffer, input.mimeType);
  const fileId = crypto.randomUUID();
  const relativePath = `${input.organizationId}/${fileId}.${validated.extension}`;
  const { absolute } = containedAbsolute(relativePath);
  const directory = path.dirname(absolute);
  await mkdir(directory, { recursive: true });
  const trustedRoot = await realpath(/*turbopackIgnore: true*/ path.resolve(getMediaStorageRoot()));
  const directoryStat = await lstat(directory);
  if (directoryStat.isSymbolicLink() || !directoryStat.isDirectory()) {
    throw new Error("Invalid media path.");
  }
  const directoryReal = await realpath(directory);
  if (path.relative(trustedRoot, directoryReal) !== input.organizationId) {
    throw new Error("Invalid media path.");
  }

  const handle = await open(absolute, "wx");
  try {
    await handle.writeFile(input.buffer);
  } catch (error) {
    await handle.close();
    await rm(absolute, { force: true });
    throw error;
  }
  await handle.close();
  return { relativePath, mimeType: validated.mimeType };
}

/** Delete a file this call just created. Do not use when a database commit outcome is unknown. */
export async function removeUnassociatedMedia(relativePath: string, organizationId: string) {
  assertMediaBelongsToOrganization(relativePath, organizationId);
  const { absolute } = containedAbsolute(relativePath);
  await rm(absolute, { force: true });
}

export async function requireOwnedStoredImage(
  relativePath: string,
  organizationId: string,
  declaredMimeType: string,
) {
  assertMediaBelongsToOrganization(relativePath, organizationId);
  const buffer = await readOrganizationMedia(relativePath);
  const validated = await validateImageBytes(buffer, declaredMimeType);
  return validated.mimeType;
}
