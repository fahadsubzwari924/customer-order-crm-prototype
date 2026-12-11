import type { Metadata } from "next";
import { CrmView } from "@/components/crm-view";

export const metadata: Metadata = { title: "What HubSpot holds | OrderSync" };

export default function CrmPage() {
  return <CrmView />;
}
