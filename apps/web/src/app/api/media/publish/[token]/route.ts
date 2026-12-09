import {
  isAllowedImageMimeType,
  parseCanonicalMediaPath,
  readOrganizationMedia,
  verifySignedMediaToken,
} from "@socialbd/db";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ token: string }>;
};

/** Public, short-lived URL for Meta to fetch images (Instagram publishing). */
export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;

  try {
    const relativePath = verifySignedMediaToken(token);
    parseCanonicalMediaPath(relativePath);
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
      return new NextResponse("Not found", { status: 404 });
    }

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
