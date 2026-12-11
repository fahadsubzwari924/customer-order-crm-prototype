import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecordView } from "@/components/record-view";

const ID_SHAPE = /^(CUS|ORD)-\d{4}(-[A-Z0-9]{4})?$/;

export async function generateMetadata({ params }: PageProps<"/records/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: ID_SHAPE.test(id) ? `${id} | OrderSync` : "Record not found | OrderSync" };
}

// One record's sync history. proxy.ts answers 404 for ids this browser doesn't have.
export default async function RecordPage({ params }: PageProps<"/records/[id]">) {
  const { id } = await params;
  if (!ID_SHAPE.test(id)) notFound();
  return <RecordView id={id} />;
}
