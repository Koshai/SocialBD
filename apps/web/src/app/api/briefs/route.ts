import { createCreativeBrief, listCreativeBriefs } from "@socialbd/db";
import { NextResponse } from "next/server";

import { requireBrandKitReader } from "@/lib/brand-kit-auth";
import { briefError, presentBrief } from "@/lib/creative-brief-http";

export async function GET() {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const briefs = await listCreativeBriefs(reader.organizationId);
  return NextResponse.json({ briefs: briefs.map(presentBrief) });
}

export async function POST(request: Request) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const body = await request.json();
  try {
    const brief = await createCreativeBrief({
      ...body,
      organizationId: reader.organizationId,
      userId: reader.userId,
    });
    return NextResponse.json({ brief: presentBrief(brief) });
  } catch (error) {
    return briefError(error);
  }
}
