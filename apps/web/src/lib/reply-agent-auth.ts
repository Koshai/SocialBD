import { canManageLiveAgents, getOrganizationMemberRole } from "@socialbd/db";
import { NextResponse } from "next/server";

import { getDashboardSession } from "@/lib/dashboard-session";

export async function requireLiveAgentManager() {
  const session = await getDashboardSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const organizationId = session.session.activeOrganizationId;
  if (!organizationId) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const role = await getOrganizationMemberRole(session.user.id, organizationId);
  if (!canManageLiveAgents(role)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  return { organizationId, userId: session.user.id };
}
