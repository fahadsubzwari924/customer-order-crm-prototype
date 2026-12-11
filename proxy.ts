import { NextResponse, type NextRequest } from "next/server";
import { recordExists } from "@/lib/sync";

// A record page for an unknown id answers HTTP 404 (not a 200 "soft 404").
// With Cache Components the page shell streams before the page can check the id,
// so the check runs here, before the response starts. It reads the same in-memory
// store as the route handlers (kept on globalThis).
export function proxy(req: NextRequest) {
  const id = decodeURIComponent(req.nextUrl.pathname.slice("/records/".length));
  if (id && !id.includes("/") && recordExists(req.cookies.get("demo_ws")?.value, id)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/record-not-found", req.url), { status: 404 });
}

export const config = {
  matcher: "/records/:id",
};
