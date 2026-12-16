import { canPublishWithoutApproval, getOrganizationMemberRole } from "@socialbd/db";
import { NextResponse } from "next/server";

import { getDashboardSession } from "@/lib/dashboard-session";

async function requireBrandKitSession() {
  const session = await getDashboardSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const organizationId = session.session.activeOrganizationId;
  if (!organizationId) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const role = await getOrganizationMemberRole(session.user.id, organizationId);
  if (!role) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  return { organizationId, userId: session.user.id, role };
}

export async function requireBrandKitReader() {
  return requireBrandKitSession();
}

export async function requireBrandKitEditor() {
  const session = await requireBrandKitSession();
  if (session instanceof NextResponse) return session;
  if (!canPublishWithoutApproval(session.role)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  return session;
}
