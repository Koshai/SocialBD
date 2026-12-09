import {
  assertMediaBelongsToOrganization,
  isAllowedImageMimeType,
  readOrganizationMedia,
  userBelongsToOrganization,
} from "@socialbd/db";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId;
  if (!session || !organizationId || !(await userBelongsToOrganization(session.user.id, organizationId))) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const { path: segments } = await context.params;
  let relativePath: string;
  try {
    relativePath = segments.map((segment) => {
      if (segment.includes("%")) {
        throw new Error("Invalid media path.");
      }
      return decodeURIComponent(segment);
    }).join("/");
  } catch {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  try {
    assertMediaBelongsToOrganization(relativePath, organizationId);
  } catch {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  try {
    const buffer = await readOrganizationMedia(relativePath);
    const ext = relativePath.split(".").pop()?.toLowerCase();
    const mimeType =
      ext === "png"
        ? "image/png"
        : ext === "gif"
          ? "image/gif"
          : ext === "webp"
            ? "image/webp"
            : ext === "jpg" || ext === "jpeg"
              ? "image/jpeg"
              : null;

    if (!mimeType || !isAllowedImageMimeType(mimeType)) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
}
