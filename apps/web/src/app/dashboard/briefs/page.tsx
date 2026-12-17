import { AdvertisingBriefForm } from "@/components/creative/advertising-brief-form";
import { requireActiveOrganization } from "@/lib/dashboard-session";

export default async function BriefsPage() {
  await requireActiveOrganization();
  return <AdvertisingBriefForm />;
}
