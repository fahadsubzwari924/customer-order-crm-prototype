import type { NextRequest } from "next/server";

// Demo flags for manual QA (specialist-craft §1.4, §2.3 E-21/E-22).
//   ?simulate=slow    -> waits SLOW_MS before answering
//   ?simulate=error   -> answers 500 with a human-readable message
//   ?simulate=seeded  -> AI routes return the seeded output (label "Sample AI output" + note "Sample output shown")
//                        even when ANTHROPIC_API_KEY is set (no model call)
// Also honours a `simulate` cookie. Demo-only: documented in the README.

export type Simulation = "slow" | "error" | "seeded";

export const SLOW_MS = 4000;

export function readSimulation(req: NextRequest): Simulation | null {
  const value =
    req.nextUrl.searchParams.get("simulate") ?? req.cookies.get("simulate")?.value;
  return value === "slow" || value === "error" || value === "seeded" ? value : null;
}

/** True when an AI route must skip the model and return its seeded output. */
export function forceSeeded(req: NextRequest): boolean {
  return readSimulation(req) === "seeded";
}

/**
 * Call first in a route handler:
 *   const simulated = await simulate(req, "Could not load orders. Please try again.");
 *   if (simulated) return simulated;
 * Returns a 500 Response for `error`, waits for `slow`, otherwise returns null.
 * `seeded` is ignored here; AI routes check it with forceSeeded(req).
 */
export async function simulate(
  req: NextRequest,
  errorMessage = "Something went wrong. Please try again.",
): Promise<Response | null> {
  const sim = readSimulation(req);
  if (sim === "slow") await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
  if (sim === "error") return Response.json({ message: errorMessage }, { status: 500 });
  return null;
}
