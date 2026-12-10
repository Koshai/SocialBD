import { and, desc, eq, ilike } from "drizzle-orm";

import { db } from "./db";
import { workspaceGalleryImage } from "./schema/workspace-gallery-image";

export type WorkspaceGalleryImageRow = {
  id: string;
  organizationId: string;
  uploadedByUserId: string;
  name: string;
  category: string;
  mediaPath: string;
  mediaMimeType: string;
  createdAt: Date;
};

export async function listWorkspaceGalleryImages(input: {
  organizationId: string;
  category?: string | "all";
  search?: string;
}) {
  const conditions = [eq(workspaceGalleryImage.organizationId, input.organizationId)];

  if (input.category && input.category !== "all") {
    conditions.push(eq(workspaceGalleryImage.category, input.category));
  }

  const search = input.search?.trim();
  if (search) {
    conditions.push(ilike(workspaceGalleryImage.name, `%${search}%`));
  }

  const rows = await db
    .select()
    .from(workspaceGalleryImage)
    .where(and(...conditions))
    .orderBy(desc(workspaceGalleryImage.createdAt));

  return rows as WorkspaceGalleryImageRow[];
}

export async function getWorkspaceGalleryImage(id: string, organizationId: string) {
  const [row] = await db
    .select()
    .from(workspaceGalleryImage)
    .where(
      and(
        eq(workspaceGalleryImage.id, id),
        eq(workspaceGalleryImage.organizationId, organizationId),
      ),
    )
    .limit(1);

  return (row as WorkspaceGalleryImageRow | undefined) ?? null;
}

export async function findWorkspaceGalleryImageByPath(organizationId: string, mediaPath: string) {
  const [row] = await db
    .select()
    .from(workspaceGalleryImage)
    .where(
      and(
        eq(workspaceGalleryImage.organizationId, organizationId),
        eq(workspaceGalleryImage.mediaPath, mediaPath),
      ),
    )
    .limit(1);
  return (row as WorkspaceGalleryImageRow | undefined) ?? null;
}

export type GalleryPersistResult =
  | { kind: "inserted" | "kept"; image: WorkspaceGalleryImageRow }
  | { kind: "removed" | "cleanup-failed" | "unknown" };

function postgresCode(error: unknown) {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth += 1) {
    if ("code" in current && typeof current.code === "string" && /^\d{5}$/.test(current.code)) {
      return current.code;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return undefined;
}

/** Statement abort that cannot commit. Connection and unknown failures are not in this set. */
function definitiveDatabaseAbort(error: unknown) {
  const code = postgresCode(error);
  return code !== undefined && (code.startsWith("22") || code.startsWith("23"));
}

/**
 * Delete the new file only after a definitive database abort and a lookup that finds no row.
 * A null lookup after an unresolved insert keeps the file, because the earlier operation may still commit.
 */
export async function settleGalleryInsert(input: {
  insert: () => Promise<WorkspaceGalleryImageRow>;
  confirm: () => Promise<WorkspaceGalleryImageRow | null>;
  remove: () => Promise<void>;
}): Promise<GalleryPersistResult> {
  try {
    const image = await input.insert();
    return { kind: "inserted", image };
  } catch (error) {
    if (!definitiveDatabaseAbort(error)) {
      return { kind: "unknown" };
    }
    try {
      const existing = await input.confirm();
      if (existing) return { kind: "kept", image: existing };
    } catch {
      return { kind: "unknown" };
    }
    try {
      await input.remove();
      return { kind: "removed" };
    } catch {
      return { kind: "cleanup-failed" };
    }
  }
}

export async function createWorkspaceGalleryImage(input: {
  organizationId: string;
  uploadedByUserId: string;
  name: string;
  category: string;
  mediaPath: string;
  mediaMimeType: string;
}) {
  const name = input.name.trim() || "Untitled image";
  const now = new Date();
  const id = crypto.randomUUID();

  const [row] = await db
    .insert(workspaceGalleryImage)
    .values({
      id,
      organizationId: input.organizationId,
      uploadedByUserId: input.uploadedByUserId,
      name,
      category: input.category,
      mediaPath: input.mediaPath,
      mediaMimeType: input.mediaMimeType,
      createdAt: now,
    })
    .returning();

  return row as WorkspaceGalleryImageRow;
}

export async function deleteWorkspaceGalleryImage(id: string, organizationId: string) {
  const [deleted] = await db
    .delete(workspaceGalleryImage)
    .where(
      and(
        eq(workspaceGalleryImage.id, id),
        eq(workspaceGalleryImage.organizationId, organizationId),
      ),
    )
    .returning({ id: workspaceGalleryImage.id });

  return Boolean(deleted);
}
