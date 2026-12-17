import { BrandKitNotFoundError, BrandKitValidationError, getBrandKit, updateBrandKit } from "@socialbd/db";
import { NextResponse } from "next/server";

import { requireBrandKitEditor, requireBrandKitReader } from "@/lib/brand-kit-auth";

function present(kit: Awaited<ReturnType<typeof getBrandKit>>) {
  return {
    logoGalleryImageId: kit.logoGalleryImageId,
    primaryColor: kit.primaryColor,
    secondaryColor: kit.secondaryColor,
    accentColor: kit.accentColor,
    defaultCta: kit.defaultCta,
    defaultDisclaimer: kit.defaultDisclaimer,
    prohibitedPhrases: kit.prohibitedPhrases,
  };
}

export async function GET() {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  return NextResponse.json(present(await getBrandKit(reader.organizationId)));
}

export async function PUT(request: Request) {
  const editor = await requireBrandKitEditor();
  if (editor instanceof NextResponse) return editor;
  const body = (await request.json()) as {
    logoGalleryImageId?: string | null;
    primaryColor?: string | null;
    secondaryColor?: string | null;
    accentColor?: string | null;
    defaultCta?: string | null;
    defaultDisclaimer?: string | null;
    prohibitedPhrases?: unknown;
  };
  try {
    const kit = await updateBrandKit({ organizationId: editor.organizationId, ...body });
    return NextResponse.json(present(kit));
  } catch (error) {
    if (error instanceof BrandKitNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof BrandKitValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
