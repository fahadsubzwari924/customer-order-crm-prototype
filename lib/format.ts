// Display helpers: GBP as £1,234.50, en-GB dates as 11 Dec 2026, times in Europe/London.

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 2 });

export function money(pence: number): string {
  return gbp.format(pence / 100);
}

/** CRM amount string with 2 decimals, e.g. "37.00". */
export function amountString(pence: number): string {
  return (pence / 100).toFixed(2);
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/London" });

/** "2026-12-11" -> "11 Dec 2026" (read as a UK calendar date). */
export function day(iso: string): string {
  return dateFmt.format(new Date(`${iso}T12:00:00Z`));
}

/** Epoch ms -> "11 Dec 2026, 15:04:05". */
export function stamp(ms: number): string {
  const d = new Date(ms);
  return `${dateFmt.format(d)}, ${timeFmt.format(d)}`;
}
