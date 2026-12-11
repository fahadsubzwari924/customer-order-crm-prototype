import type { Metadata } from "next";
import { YourApp } from "@/components/your-app";

export const metadata: Metadata = { title: "Your app (sample) | OrderSync" };

// Stand-in for the client's own Node.js app: sign up a customer, place an order.
export default function YourAppPage() {
  return <YourApp />;
}
