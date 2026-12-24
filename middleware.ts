import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If Supabase is not configured, allow requests through without auth.
  // This supports local development before a real Supabase project is set up.
  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  let supabase;
  try {
    supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });
  } catch {
    return response;
  }

  let user = null;
  try {
    const {
      data: { user: loggedInUser },
    } = await supabase.auth.getUser();
    user = loggedInUser;
  } catch {
    user = null;
  }

  const pathname = request.nextUrl.pathname;

  // Public routes - no session required
  // SIS routes use bearer-token auth (SIS_READ_TOKEN)
  // /results is the public results landing page
  // /, /about, /gallery, /contact are the public school website pages
  const publicRoutes = [
    "/",
    "/about",
    "/gallery",
    "/contact",
    "/results",
  ];
  const isPublicRoute = publicRoutes.some((route) =>
    pathname === route || pathname.startsWith(route + "/")
  );
  if (isPublicRoute || pathname.startsWith("/api/sis/")) {
    return response;
  }

  // Auth routes - redirect to dashboard if already logged in
  const authRoutes = ["/login", "/register", "/auth/callback"];
  if (authRoutes.includes(pathname)) {
    if (user) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return response;
  }

  // Protected routes - redirect to login if not authenticated
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*|api/sync|api/health).*)"],
};
