// Write cap for the public demo in HubSpot mode: user-created records sent to the
// shared HubSpot test account. In memory, resets on restart. Seed records are exempt
// (fixed keys, so repeating them never grows the CRM). Simulated mode has no cap.

const PER_IP_PER_DAY = 10;
const PER_SERVER_PER_DAY = 200;

type Counter = { day: string; server: number; byIp: Map<string, number> };

const g = globalThis as unknown as { __orderSyncWriteLimit?: Counter };

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function counter(): Counter {
  const d = today();
  if (!g.__orderSyncWriteLimit || g.__orderSyncWriteLimit.day !== d) {
    g.__orderSyncWriteLimit = { day: d, server: 0, byIp: new Map() };
  }
  return g.__orderSyncWriteLimit;
}

export const HELD_REASON = "Held: demo limit (10 new records a day)";

/** Counts one new record for this IP. Returns false when the cap is reached (the record is held, not sent). */
export function allowCrmWrite(ip: string): boolean {
  const c = counter();
  const used = c.byIp.get(ip) ?? 0;
  if (used >= PER_IP_PER_DAY || c.server >= PER_SERVER_PER_DAY) return false;
  c.byIp.set(ip, used + 1);
  c.server += 1;
  return true;
}

/** First x-forwarded-for address (Railway's proxy sets it), else "local". */
export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  const first = fwd?.split(",")[0]?.trim();
  return first || headers.get("x-real-ip") || "local";
}
