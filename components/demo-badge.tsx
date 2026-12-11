// The one place the "Demo data" note is rendered. Keep it visible on every page.
// Wording from build-spec §2: in HubSpot mode the demo does talk to a real CRM
// test account, so it says "sample records" instead of "not connected".
export function DemoBadge() {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-sm border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted"
      title="Sample customers and orders only. The sample app resets when the server restarts."
    >
      <span aria-hidden className="size-2 shrink-0 rounded-sm bg-success" />
      Demo data: sample records, not your live systems
    </span>
  );
}
