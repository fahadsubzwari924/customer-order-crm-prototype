// The sync engine: a queue of customers and orders, a worker that sends them to the
// CRM once (update or create by a fixed key), automatic retries for temporary errors,
// and a "Needs attention" list for anything that didn't go through.
//
// Demo storage: one in-memory workspace per browser (cookie demo_ws), kept on
// globalThis so every route bundle sees the same copy. In the real build the queue
// is a table in your PostgreSQL, written in the same transaction as the customer or
// order, so a restart can't lose a record.

import { randomBytes } from "node:crypto";
import { CrmError, serverCrmMode, type CrmAdapter } from "@/lib/crm/adapter";
import { hubspotAdapter } from "@/lib/crm/hubspot";
import { HELD_REASON } from "@/lib/crm/write-limit";
import { toContact, toDeal } from "@/lib/crm-mapping";
import {
  FIRST_NEW_CUSTOMER,
  FIRST_NEW_ORDER,
  productById,
  seedCustomers,
  seedOrders,
  type Customer,
  type Order,
} from "@/lib/demo-data";
import { day, money } from "@/lib/format";
import { isEmailShape } from "@/lib/validation";

export type SyncStatus = "not_in_crm" | "on_its_way" | "retrying" | "waiting" | "in_crm" | "failed" | "held";

export type Attempt = { n: number; round: number; at: number; ok: boolean; result: string };

export type SyncItem = {
  id: string;
  kind: "customer" | "order";
  seq: number; // creation order, newest has the highest
  status: SyncStatus;
  tries: number; // tries in the current round (a resend starts a new round)
  round: number;
  attempts: Attempt[];
  nextAt: number;
  reason: string | null;
  crmId: string | null;
  created: boolean | null; // first successful write created the CRM record (false: matched an existing one)
  savedOnce: boolean;
  updatedAt: number | null;
};

export type MoveState = { state: "idle" | "running" | "done"; batch: string[]; summary: string | null; runs: number };

export type Workspace = {
  id: string;
  createdAt: number;
  lastSeen: number;
  tag: string; // added to new ids so visitors never overwrite each other's demo deals in the shared HubSpot account
  customers: Customer[];
  orders: Order[];
  items: Map<string, SyncItem>;
  seq: number;
  nextCustomer: number;
  nextOrder: number;
  outage: boolean;
  loseNextReply: boolean;
  move: MoveState;
  busy: boolean;
};

// Demo timings (compressed; production would wait minutes between retries).
export const RETRY_DELAYS_MS = [2000, 4000, 8000];
export const MAX_TRIES = 4;
const SENDS_PER_TICK = 3;
const TICK_MS = 1000;
const FIRST_SEND_DELAY_MS = 1200;

// Caps for the public demo.
const MAX_WORKSPACES = 500;
const IDLE_MS = 24 * 60 * 60 * 1000;
export const MAX_CUSTOMERS = 100;
export const MAX_ORDERS = 200;

type Registry = { workspaces: Map<string, Workspace>; worker: ReturnType<typeof setInterval> | null; lastPrune: number };
const g = globalThis as unknown as { __orderSync?: Registry };

function registry(): Registry {
  if (!g.__orderSync) g.__orderSync = { workspaces: new Map(), worker: null, lastPrune: Date.now() };
  return g.__orderSync;
}

const SEED_IDS = new Set([...seedCustomers.map((c) => c.id), ...seedOrders.map((o) => o.id)]);

function randomTag(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(4);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

function newItem(id: string, kind: SyncItem["kind"], seq: number, status: SyncStatus, nextAt: number): SyncItem {
  return {
    id,
    kind,
    seq,
    status,
    tries: 0,
    round: 1,
    attempts: [],
    nextAt,
    reason: null,
    crmId: null,
    created: null,
    savedOnce: false,
    updatedAt: null,
  };
}

function buildWorkspace(id: string): Workspace {
  const now = Date.now();
  const customers = structuredClone(seedCustomers);
  const orders = structuredClone(seedOrders);
  const ws: Workspace = {
    id,
    createdAt: now,
    lastSeen: now,
    tag: randomTag(),
    customers,
    orders,
    items: new Map(),
    seq: 0,
    nextCustomer: FIRST_NEW_CUSTOMER,
    nextOrder: FIRST_NEW_ORDER,
    outage: false,
    loseNextReply: false,
    move: { state: "idle", batch: [], summary: null, runs: 0 },
    busy: false,
  };
  // Oldest first, customers before orders on the same day, so "newest first" reads naturally.
  const all = [
    ...customers.map((c) => ({ id: c.id, kind: "customer" as const, date: c.signedUp, group: c.group })),
    ...orders.map((o) => ({ id: o.id, kind: "order" as const, date: o.date, group: o.group })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? 0 : a.kind === "customer" ? -1 : 1) || a.id.localeCompare(b.id));
  // Seed records start outside HubSpot; only "Move existing records" queues them.
  for (const r of all) {
    ws.items.set(r.id, newItem(r.id, r.kind, ++ws.seq, "not_in_crm", now + FIRST_SEND_DELAY_MS));
  }
  return ws;
}

export function findWorkspace(id: string | undefined): Workspace | undefined {
  if (!id) return undefined;
  return registry().workspaces.get(id);
}

export function createWorkspace(): Workspace {
  const reg = registry();
  if (reg.workspaces.size >= MAX_WORKSPACES) {
    let oldest: Workspace | undefined;
    for (const w of reg.workspaces.values()) if (!oldest || w.lastSeen < oldest.lastSeen) oldest = w;
    if (oldest) reg.workspaces.delete(oldest.id);
  }
  const ws = buildWorkspace(randomBytes(12).toString("hex"));
  reg.workspaces.set(ws.id, ws);
  ensureWorker();
  return ws;
}

/** "Reset demo": the app side of this browser's demo goes back to seed v1. Records already in HubSpot stay there. */
export function resetWorkspace(ws: Workspace): Workspace {
  const fresh = buildWorkspace(ws.id);
  registry().workspaces.set(ws.id, fresh);
  ws.items = new Map(); // an in-flight tick on the old copy finds nothing more to do
  return fresh;
}

/** Used by proxy.ts: does this record page exist for this browser? */
export function recordExists(wsId: string | undefined, recordId: string): boolean {
  const ws = findWorkspace(wsId);
  return ws ? ws.items.has(recordId) : SEED_IDS.has(recordId);
}

/** The real HubSpot test account. There is no simulated CRM: without the key, nothing is sent. */
export function crmAdapter(): CrmAdapter {
  return hubspotAdapter;
}

export function customerName(c: Customer): string {
  return `${c.firstName} ${c.lastName}`;
}

// ---------- Creating records ----------

function newId(ws: Workspace, prefix: "CUS" | "ORD", n: number): string {
  return `${prefix}-${n}-${ws.tag}`;
}

export function addCustomer(ws: Workspace, fields: Omit<Customer, "id" | "signedUp" | "group">, held: boolean): Customer {
  const c: Customer = { ...fields, id: newId(ws, "CUS", ws.nextCustomer++), signedUp: todayIso(), group: "new" };
  ws.customers.push(c);
  const item = newItem(c.id, "customer", ++ws.seq, held ? "held" : "on_its_way", Date.now());
  if (held) markHeld(item);
  ws.items.set(c.id, item);
  return c;
}

export function addOrder(ws: Workspace, customerId: string, productId: string, quantity: number, held: boolean): Order {
  const p = productById(productId);
  const o: Order = {
    id: newId(ws, "ORD", ws.nextOrder++),
    customerId,
    productId,
    quantity,
    totalPence: (p?.pricePence ?? 0) * quantity,
    status: "Awaiting payment",
    date: todayIso(),
    group: "new",
  };
  ws.orders.push(o);
  const item = newItem(o.id, "order", ++ws.seq, held ? "held" : "on_its_way", Date.now());
  if (held) markHeld(item);
  ws.items.set(o.id, item);
  return o;
}

function markHeld(item: SyncItem) {
  item.reason = HELD_REASON;
  item.updatedAt = Date.now();
}

function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}

// ---------- Resend, fix, failure switches ----------

export type ResendResult = "queued" | "already" | "not_found";

/** "Resend" / "Save and resend": a new round of tries, queued now. Does nothing for a record already in the CRM. */
export function resend(ws: Workspace, id: string): ResendResult {
  const item = ws.items.get(id);
  if (!item) return "not_found";
  if (item.status === "in_crm") return "already";
  if (item.status === "on_its_way" || item.status === "retrying" || item.status === "waiting") return "queued";
  item.round += item.tries > 0 || item.attempts.length > 0 ? 1 : 0;
  item.tries = 0;
  item.status = "on_its_way";
  item.reason = null;
  item.nextAt = Date.now();
  item.updatedAt = Date.now();
  return "queued";
}

// ---------- The one-time move ----------

const SETTLED: SyncStatus[] = ["in_crm", "failed", "held"];

function isBlockedOrder(ws: Workspace, item: SyncItem): boolean {
  if (item.kind !== "order" || item.status !== "waiting") return false;
  const o = ws.orders.find((x) => x.id === item.id);
  const c = o ? ws.items.get(o.customerId) : undefined;
  return !!c && (c.status === "failed" || c.status === "held" || c.status === "not_in_crm");
}

export function isBlocked(ws: Workspace, item: SyncItem): boolean {
  return isBlockedOrder(ws, item);
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function alreadyInCrmText(ws: Workspace): string {
  const cust = ws.customers.filter((c) => c.group === "existing" && ws.items.get(c.id)?.status === "in_crm").length;
  const ord = ws.orders.filter((o) => o.group === "existing" && ws.items.get(o.id)?.status === "in_crm").length;
  return `Nothing new to move. Already in HubSpot: ${plural(cust, "customer", "customers")} and ${plural(ord, "order", "orders")}.`;
}

export type MoveStart = { ok: true } | { ok: false; message: string };

export function startMove(ws: Workspace): MoveStart {
  if (ws.move.state === "running") return { ok: false, message: "The move is still running. Give it a few seconds." };
  const batch = [...ws.items.values()].filter((i) => {
    if (i.status !== "not_in_crm") return false;
    const rec = i.kind === "customer" ? ws.customers.find((c) => c.id === i.id) : ws.orders.find((o) => o.id === i.id);
    return rec?.group === "existing";
  });
  ws.move.runs += 1;
  if (batch.length === 0) {
    ws.move = { ...ws.move, state: "done", batch: [], summary: alreadyInCrmText(ws) };
    return { ok: true };
  }
  const now = Date.now();
  for (const i of batch) {
    i.status = "on_its_way";
    i.nextAt = now + 400;
    i.updatedAt = now;
  }
  ws.move = { ...ws.move, state: "running", batch: batch.map((i) => i.id), summary: null };
  return { ok: true };
}

function finishMoveIfSettled(ws: Workspace) {
  if (ws.move.state !== "running") return;
  const items = ws.move.batch.map((id) => ws.items.get(id)).filter((i): i is SyncItem => !!i);
  const settled = items.every((i) => SETTLED.includes(i.status) || isBlockedOrder(ws, i));
  if (!settled) return;

  let customers = 0;
  let deals = 0;
  let needFix = 0;
  let waiting = 0;
  let other = 0;
  for (const i of items) {
    if (i.kind === "customer") {
      if (i.status === "in_crm") customers += 1;
      else if (i.status === "failed" && i.attempts.length === 0 && i.reason?.startsWith("Not sent")) needFix += 1;
      else other += 1;
    } else if (i.status === "in_crm") deals += 1;
    else if (isBlockedOrder(ws, i)) waiting += 1;
    else other += 1;
  }
  // Counted from app records, not from HubSpot's new-vs-existing answer, which changes with every
  // visitor in the shared test account. The keys still make sure nothing is created twice.
  let text = `Moved: ${plural(customers, "customer", "customers")} and ${plural(deals, "order", "orders")}.`;
  if (needFix > 0) {
    text += ` ${needFix} ${needFix === 1 ? "customer needs" : "customers need"} a fix`;
    if (waiting > 0) text += ` and ${waiting} ${waiting === 1 ? "order is" : "orders are"} waiting for ${needFix === 1 ? "it" : "them"}`;
    text += ".";
  } else if (waiting > 0) {
    text += ` ${waiting} ${waiting === 1 ? "order is" : "orders are"} waiting for its customer.`;
  }
  if (other > 0) text += ` ${plural(other, "record", "records")} didn't go through; see Needs attention.`;
  ws.move = { ...ws.move, state: "done", summary: text };
}

// ---------- The worker ----------

class LostReply extends Error {}

function resultText(item: SyncItem, created: boolean, wasSaved: boolean): string {
  if (created) return "Added to HubSpot";
  if (wasSaved) return "Already in HubSpot, updated";
  return item.kind === "customer" ? "Matched to an existing contact, updated" : "Already in HubSpot, updated";
}

async function send(ws: Workspace, item: SyncItem): Promise<void> {
  const adapter = crmAdapter();
  const now = Date.now();

  let customer: Customer | undefined;
  let order: Order | undefined;
  let contactCrmId: string | null = null;
  if (item.kind === "customer") {
    customer = ws.customers.find((c) => c.id === item.id);
    if (!customer) return;
    // Check the mapped fields before sending: a bad email never reaches the CRM.
    if (!isEmailShape(customer.email.trim())) {
      item.status = "failed";
      item.reason = `Not sent: email isn't valid for HubSpot (${customer.email})`;
      item.updatedAt = now;
      return;
    }
  } else {
    order = ws.orders.find((o) => o.id === item.id);
    if (!order) return;
    contactCrmId = ws.items.get(order.customerId)?.crmId ?? null;
    if (!contactCrmId) return;
  }

  item.tries += 1;
  const n = item.tries;
  try {
    if (ws.outage) throw new CrmError("temporary", "503", "HubSpot unavailable (demo outage)");
    let res;
    if (customer) {
      res = await adapter.upsertContact(toContact(customer));
    } else {
      res = await adapter.upsertDeal(toDeal(order!));
      await adapter.associate(res.id, contactCrmId!);
    }
    item.crmId = res.id;
    if (item.created === null) item.created = res.created;
    const wasSaved = item.savedOnce;
    item.savedOnce = true;
    if (ws.loseNextReply) {
      ws.loseNextReply = false;
      throw new LostReply();
    }
    item.attempts.push({ n, round: item.round, at: Date.now(), ok: true, result: resultText(item, res.created, wasSaved) });
    item.status = "in_crm";
    item.reason = null;
    item.updatedAt = Date.now();
  } catch (err) {
    const at = Date.now();
    item.updatedAt = at;
    if (err instanceof CrmError && err.kind === "permanent") {
      const msg = `HubSpot said: ${err.message}`;
      item.attempts.push({ n, round: item.round, at, ok: false, result: msg });
      item.status = "failed";
      item.reason = msg;
      return;
    }
    if (err instanceof CrmError && err.kind === "auth") {
      item.attempts.push({ n, round: item.round, at, ok: false, result: "HubSpot refused the access key" });
      item.status = "failed";
      item.reason = "HubSpot refused the access key";
      return;
    }
    const code = err instanceof LostReply ? "timeout" : err instanceof CrmError ? err.code : "error";
    const result = err instanceof LostReply ? "Saved in HubSpot, but no reply (timeout)" : `HubSpot didn't answer (${code})`;
    item.attempts.push({ n, round: item.round, at, ok: false, result });
    if (n >= MAX_TRIES) {
      item.status = "failed";
      item.reason = `HubSpot didn't answer (${code}) after ${MAX_TRIES} tries`;
    } else {
      item.status = "retrying";
      item.reason = null;
      item.nextAt = at + RETRY_DELAYS_MS[n - 1];
    }
  }
}

const ACTIVE: SyncStatus[] = ["on_its_way", "retrying", "waiting"];

async function tickWorkspace(ws: Workspace): Promise<void> {
  if (ws.busy) return;
  if (serverCrmMode() !== "hubspot") return; // CRM not connected yet: queue waits, nothing fake happens
  ws.busy = true;
  try {
    const now = Date.now();
    const due = [...ws.items.values()]
      .filter((i) => ACTIVE.includes(i.status) && i.nextAt <= now)
      .sort((a, b) => (a.kind === b.kind ? a.seq - b.seq : a.kind === "customer" ? -1 : 1));
    let sends = 0;
    for (const item of due) {
      if (sends >= SENDS_PER_TICK) break;
      if (item.kind === "order") {
        const order = ws.orders.find((o) => o.id === item.id);
        const cItem = order ? ws.items.get(order.customerId) : undefined;
        if (!cItem) continue;
        if (cItem.status !== "in_crm" || !cItem.crmId) {
          if (item.status !== "waiting") {
            item.status = "waiting";
            item.updatedAt = now;
          }
          // An order for a customer who was never sent: send the customer first, nothing is forgotten.
          if (cItem.status === "not_in_crm") {
            cItem.status = "on_its_way";
            cItem.nextAt = now;
            cItem.updatedAt = now;
          }
          continue;
        }
      }
      sends += 1;
      await send(ws, item);
    }
    finishMoveIfSettled(ws);
  } finally {
    ws.busy = false;
  }
}

function prune() {
  const reg = registry();
  const now = Date.now();
  if (now - reg.lastPrune < 60_000) return;
  reg.lastPrune = now;
  for (const [id, w] of reg.workspaces) if (now - w.lastSeen > IDLE_MS) reg.workspaces.delete(id);
}

export function ensureWorker() {
  const reg = registry();
  if (reg.worker) return;
  reg.worker = setInterval(() => {
    for (const ws of registry().workspaces.values()) void tickWorkspace(ws).catch(() => {});
    prune();
  }, TICK_MS);
}

// ---------- Snapshot for the pages ----------

export function statusLabel(ws: Workspace, item: SyncItem): string {
  switch (item.status) {
    case "not_in_crm":
      return "Not in HubSpot yet";
    case "on_its_way":
      return "On its way";
    case "retrying":
      return "Retrying";
    case "waiting": {
      const o = ws.orders.find((x) => x.id === item.id);
      return `Waiting for customer ${o?.customerId ?? ""}`.trim();
    }
    case "in_crm":
      return "In HubSpot";
    case "failed":
      return "Failed";
    case "held":
      return HELD_REASON;
  }
}

export type Row = {
  id: string;
  kind: "customer" | "order";
  name: string;
  detail: string;
  status: SyncStatus;
  statusLabel: string;
  tries: number;
  updatedAt: number | null;
  date: string;
};

export function rowFor(ws: Workspace, item: SyncItem): Row {
  if (item.kind === "customer") {
    const c = ws.customers.find((x) => x.id === item.id)!;
    return {
      id: item.id,
      kind: "customer",
      name: customerName(c),
      detail: c.company,
      status: item.status,
      statusLabel: statusLabel(ws, item),
      tries: item.tries,
      updatedAt: item.updatedAt,
      date: c.signedUp,
    };
  }
  const o = ws.orders.find((x) => x.id === item.id)!;
  const c = ws.customers.find((x) => x.id === o.customerId);
  const p = productById(o.productId);
  return {
    id: item.id,
    kind: "order",
    name: c ? customerName(c) : o.customerId,
    detail: `${p?.name ?? "Item"} × ${o.quantity}`,
    status: item.status,
    statusLabel: statusLabel(ws, item),
    tries: item.tries,
    updatedAt: item.updatedAt,
    date: o.date,
  };
}

export type AttentionItem = {
  id: string;
  kind: "customer" | "order";
  title: string; // "Dana Price (CUS-1004)" or "Order ORD-2013"
  reason: string;
  tries: number;
  email: string | null; // for the inline fix
  canFixEmail: boolean;
  canResend: boolean;
  waitingOrders: string[];
};

export function snapshot(ws: Workspace) {
  const items = [...ws.items.values()];
  // Sync activity lists only records that were queued or sent; untouched seed records live in the
  // "Records from before the sync" card until the move picks them up.
  const rows = items
    .filter((i) => i.status !== "not_in_crm")
    .sort((a, b) => b.seq - a.seq)
    .map((i) => rowFor(ws, i));

  const inCrm = items.filter((i) => i.status === "in_crm").length;
  const onItsWay = items.filter((i) => ACTIVE.includes(i.status) && !isBlockedOrder(ws, i)).length;
  const problems = items.filter((i) => i.status === "failed" || i.status === "held").sort((a, b) => (a.updatedAt ?? 0) - (b.updatedAt ?? 0));

  const attention: AttentionItem[] = problems.map((i) => {
    if (i.kind === "customer") {
      const c = ws.customers.find((x) => x.id === i.id)!;
      const waitingOrders = ws.orders
        .filter((o) => o.customerId === c.id)
        .filter((o) => {
          const oi = ws.items.get(o.id);
          return !!oi && isBlockedOrder(ws, oi);
        })
        .map((o) => o.id);
      return {
        id: i.id,
        kind: "customer",
        title: `${customerName(c)} (${c.id})`,
        reason: i.reason ?? "Didn't go through",
        tries: i.tries,
        email: c.email,
        canFixEmail: i.status === "failed" && !!i.reason?.startsWith("Not sent: email"),
        canResend: i.status === "failed",
        waitingOrders,
      };
    }
    return {
      id: i.id,
      kind: "order",
      title: `Order ${i.id}`,
      reason: i.reason ?? "Didn't go through",
      tries: i.tries,
      email: null,
      canFixEmail: false,
      canResend: i.status === "failed",
      waitingOrders: [],
    };
  });

  const existingCustomers = ws.customers.filter((c) => c.group === "existing" && ws.items.get(c.id)?.status === "not_in_crm").length;
  const existingOrders = ws.orders.filter((o) => o.group === "existing" && ws.items.get(o.id)?.status === "not_in_crm").length;

  const customers = [...ws.customers]
    .sort((a, b) => (ws.items.get(b.id)?.seq ?? 0) - (ws.items.get(a.id)?.seq ?? 0))
    .map((c) => ({ id: c.id, name: customerName(c) }));

  return {
    crm: serverCrmMode(),
    outage: ws.outage,
    loseNextReply: ws.loseNextReply,
    counters: { inCrm, onItsWay, needsAttention: problems.length },
    existing: { customers: existingCustomers, orders: existingOrders },
    move: { state: ws.move.state, summary: ws.move.summary, runs: ws.move.runs },
    attention,
    rows,
    customers,
  };
}

export type Snapshot = ReturnType<typeof snapshot>;

export function recordDetail(ws: Workspace, id: string) {
  const item = ws.items.get(id);
  if (!item) return null;
  const row = rowFor(ws, item);
  let fields: { label: string; value: string }[];
  if (item.kind === "customer") {
    const c = ws.customers.find((x) => x.id === id)!;
    fields = [
      { label: "Email", value: c.email },
      { label: "Phone", value: c.phone },
      { label: "Company", value: c.company },
      { label: "Signed up", value: day(c.signedUp) },
    ];
  } else {
    const o = ws.orders.find((x) => x.id === id)!;
    fields = [
      { label: "Customer", value: `${row.name} (${o.customerId})` },
      { label: "Item", value: row.detail },
      { label: "Total", value: money(o.totalPence) },
      { label: "Status in your app", value: o.status },
      { label: "Order date", value: day(o.date) },
    ];
  }
  return {
    ...row,
    reason: item.reason,
    attempts: item.attempts,
    canResend: item.status === "failed",
    fields,
  };
}

export type RecordDetail = NonNullable<ReturnType<typeof recordDetail>>;
