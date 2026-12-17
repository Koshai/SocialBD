import { getCreativeBrief, updateCreativeBrief } from "@socialbd/db";
import { NextResponse } from "next/server";

import { requireBrandKitReader } from "@/lib/brand-kit-auth";

import { briefError, presentBrief } from "@/lib/creative-brief-http";

type Context = { params: Promise<{ briefId: string }> };

export async function GET(_request: Request, context: Context) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const { briefId } = await context.params;
  const brief = await getCreativeBrief(reader.organizationId, briefId);
  if (!brief) return NextResponse.json({ error: "Brief was not found." }, { status: 404 });
  return NextResponse.json({ brief: presentBrief(brief) });
}

export async function PUT(request: Request, context: Context) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const { briefId } = await context.params;
  const body = await request.json();
  try {
    const brief = await updateCreativeBrief({ ...body, organizationId: reader.organizationId, id: briefId });
    if (!brief) return NextResponse.json({ error: "Brief was not found." }, { status: 404 });
    return NextResponse.json({ brief: presentBrief(brief) });
  } catch (error) {
    return briefError(error);
  }
}
