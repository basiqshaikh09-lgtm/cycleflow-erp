import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password"];
const ALWAYS_ACCESSIBLE = ["/reset-password", "/terms", "/privacy", "/receipt", "/counter", "/api/keepalive"];

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const path = request.nextUrl.pathname;
  const isAlwaysAccessible = ALWAYS_ACCESSIBLE.some((p) => path.startsWith(p));

  if (isAlwaysAccessible) {
    return supabaseResponse;
  }

  // getClaims() checks the login token locally with the project's signing keys
  // (no round trip to Supabase on every request) and refreshes the session cookie when needed.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub as string } : null;

  const isPublicPath = PUBLIC_PATHS.some((p) => path.startsWith(p));

  if (!user && !isPublicPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && isPublicPath && !request.nextUrl.searchParams.has("expired")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  // A signed-in person with no shop yet is sent to /onboarding by getCurrentOrg() on every
  // page that needs a shop, so no extra database lookup is needed here on every request.

  return supabaseResponse;
}

// /monitoring is Sentry's own address (error reports): no login check needed, so skip it
export const config = {
  matcher: [
    "/((?!monitoring|sw\\.js|offline\\.html|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
