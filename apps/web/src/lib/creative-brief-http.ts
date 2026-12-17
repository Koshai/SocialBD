import { NextResponse } from "next/server";
import {
  CreativeBriefNotFoundError,
  CreativeBriefValidationError,
  type CreativeBriefRecord,
} from "@socialbd/db";

export function presentBrief(brief: CreativeBriefRecord) {
  return {
    id: brief.id,
    productName: brief.productName,
    description: brief.description,
    facts: brief.facts,
    audience: brief.audience,
    offer: brief.offer,
    price: brief.price,
    certifications: brief.certifications,
    cta: brief.cta,
    disclaimer: brief.disclaimer,
    effectiveCta: brief.effectiveCta,
    effectiveDisclaimer: brief.effectiveDisclaimer,
    language: brief.language,
    aspectRatio: brief.aspectRatio,
    visualStyle: brief.visualStyle,
    productGalleryImageId: brief.productGalleryImageId,
    referenceGalleryImageId: brief.referenceGalleryImageId,
  };
}

export function briefError(error: unknown) {
  if (error instanceof CreativeBriefNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof CreativeBriefValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  throw error;
}
