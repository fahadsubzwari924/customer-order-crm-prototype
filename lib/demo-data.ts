// seed v1: sample data for the demo (UK trade customers ordering packaging supplies).
// The sync went live on 2026-12-10. "existing" records were created before that and
// are not in the CRM yet; "recent" records arrived today and sync on their own.
// Every workspace starts from a copy of this file; nothing here is real data.

export const SEED_VERSION = "seed v1";
export const SYNC_LIVE_DATE = "2026-12-10";

export type Group = "existing" | "recent" | "new";
export type OrderStatus = "Paid" | "Awaiting payment" | "Cancelled";

export type Product = { id: string; name: string; pricePence: number; orderable: boolean };

export const products: Product[] = [
  { id: "kraft-mailer", name: "Kraft mailer box (pack of 50)", pricePence: 1850, orderable: true },
  { id: "packing-tape", name: "Packing tape 48 mm (6 rolls)", pricePence: 990, orderable: true },
  { id: "void-fill", name: "Paper void fill 5 kg", pricePence: 1400, orderable: true },
  { id: "thermal-labels", name: "Thermal labels 100x150 (1,000)", pricePence: 2240, orderable: true },
  { id: "tissue-paper", name: "Branded tissue paper (500 sheets)", pricePence: 3175, orderable: true },
  { id: "sample-pack", name: "Free sample pack", pricePence: 0, orderable: false },
];

export function productById(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export type Customer = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string; // "" when not given
  company: string; // "" when not given
  signedUp: string; // YYYY-MM-DD
  group: Group;
};

export type Order = {
  id: string;
  customerId: string;
  productId: string;
  quantity: number;
  totalPence: number;
  status: OrderStatus;
  date: string; // YYYY-MM-DD
  group: Group;
};

export const seedCustomers: Customer[] = [
  { id: "CUS-1001", firstName: "Eleanor", lastName: "Hughes", email: "eleanor.hughes@example.com", phone: "+447700900101", company: "Hughes Candle Co", signedUp: "2026-10-14", group: "existing" },
  { id: "CUS-1002", firstName: "Priya", lastName: "Shah", email: "priya.shah@example.com", phone: "+447700900102", company: "Shah Home Goods", signedUp: "2026-10-20", group: "existing" },
  { id: "CUS-1003", firstName: "Callum", lastName: "Reid", email: "callum.reid@example.com", phone: "+447700900103", company: "Northern Fulfilment & Returns Processing Cooperative Ltd (Leeds)", signedUp: "2026-10-28", group: "existing" },
  // Bad email on purpose: the CRM won't take it, so it needs a fix before it can go.
  { id: "CUS-1004", firstName: "Dana", lastName: "Price", email: "dana.price@example", phone: "+447700900104", company: "Price & Daughters Bakery", signedUp: "2026-11-02", group: "existing" },
  { id: "CUS-1005", firstName: "Marek", lastName: "Nowak", email: "marek.nowak@example.com", phone: "", company: "", signedUp: "2026-11-15", group: "existing" },
  { id: "CUS-1006", firstName: "Tom", lastName: "Okafor", email: "tom.okafor@example.com", phone: "+447700900106", company: "Okafor Print Studio", signedUp: "2026-11-19", group: "existing" },
  { id: "CUS-1007", firstName: "Siobhan", lastName: "Gallagher", email: "siobhan.gallagher@example.com", phone: "+447700900107", company: "Gallagher Gifts", signedUp: "2026-11-30", group: "existing" },
  { id: "CUS-1008", firstName: "Aisha", lastName: "Rahman", email: "aisha.rahman@example.com", phone: "+447700900108", company: "Rahman Tea Rooms", signedUp: "2026-12-11", group: "recent" },
  { id: "CUS-1009", firstName: "George", lastName: "Whitfield", email: "george.whitfield@example.com", phone: "+447700900109", company: "Whitfield Bikes", signedUp: "2026-12-11", group: "recent" },
  { id: "CUS-1010", firstName: "Hannah", lastName: "Lloyd", email: "hannah.lloyd@example.com", phone: "+447700900110", company: "Lloyd & Co Florists", signedUp: "2026-12-11", group: "recent" },
];

function order(id: string, customerId: string, productId: string, quantity: number, status: OrderStatus, date: string, group: Group): Order {
  const p = productById(productId);
  return { id, customerId, productId, quantity, totalPence: (p?.pricePence ?? 0) * quantity, status, date, group };
}

export const seedOrders: Order[] = [
  order("ORD-2001", "CUS-1001", "kraft-mailer", 2, "Paid", "2026-11-03", "existing"),
  order("ORD-2002", "CUS-1002", "packing-tape", 1, "Paid", "2026-11-05", "existing"),
  order("ORD-2003", "CUS-1003", "void-fill", 8, "Paid", "2026-11-12", "existing"),
  order("ORD-2004", "CUS-1001", "thermal-labels", 1, "Paid", "2026-11-18", "existing"),
  order("ORD-2005", "CUS-1005", "tissue-paper", 2, "Awaiting payment", "2026-11-21", "existing"),
  order("ORD-2006", "CUS-1004", "thermal-labels", 2, "Paid", "2026-11-24", "existing"),
  order("ORD-2007", "CUS-1006", "sample-pack", 1, "Paid", "2026-11-27", "existing"),
  order("ORD-2008", "CUS-1007", "tissue-paper", 1, "Cancelled", "2026-12-02", "existing"),
  order("ORD-2009", "CUS-1003", "kraft-mailer", 10, "Paid", "2026-12-08", "existing"),
  order("ORD-2010", "CUS-1008", "kraft-mailer", 1, "Paid", "2026-12-11", "recent"),
  order("ORD-2011", "CUS-1009", "packing-tape", 5, "Awaiting payment", "2026-12-11", "recent"),
  order("ORD-2012", "CUS-1010", "kraft-mailer", 4, "Paid", "2026-12-11", "recent"),
];

// Simulated CRM only: two contacts someone typed in by hand before the sync existed.
// The one-time move must match these by email instead of creating second copies.
export const seedHandEnteredContacts = [
  { firstname: "Priya", lastname: "Shah", email: "priya.shah@example.com", phone: "+447700900102", company: "Shah Home Goods" },
  { firstname: "Tom", lastname: "Okafor", email: "tom.okafor@example.com", phone: "", company: "Okafor Print Studio" },
];

export const FIRST_NEW_CUSTOMER = 1011;
export const FIRST_NEW_ORDER = 2013;
