import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic route protection only (cookie presence). The real authorization —
 * session validity, account status and permissions — is enforced on the server
 * in every layout, page, server action and route handler.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/account")) {
    if (!request.cookies.has("ms_session")) {
      const url = new URL("/login", request.url);
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
  }

  for (const portal of ["/super-admin", "/admin"]) {
    if (pathname === portal || pathname.startsWith(portal + "/")) {
      if (!request.cookies.has("ms_staff")) {
        const url = new URL("/login", request.url);
        url.searchParams.set("next", pathname === `${portal}/login` ? portal : pathname + search);
        return NextResponse.redirect(url);
      }
      break;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/admin", "/super-admin/:path*", "/super-admin"],
};
