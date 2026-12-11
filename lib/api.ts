// Builds API URLs for client-side fetches. Same-origin route handlers here.
// Forwards the page's ?simulate= flag so demo flags reach the API.
// `seeded` is sticky for the tab (sessionStorage), so it survives in-app
// navigation that drops the query string; clearing sessionStorage ends it.

const API_BASE = "";

function simulateFlag(): string | null {
  const sim = new URLSearchParams(window.location.search).get("simulate");
  if (sim === "seeded") sessionStorage.setItem("simulate", "seeded");
  return sim ?? sessionStorage.getItem("simulate");
}

export function apiUrl(path: string): string {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  const sim = simulateFlag();
  if (sim) url.searchParams.set("simulate", sim);
  return url.toString();
}
