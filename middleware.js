export const config = {
  matcher: "/",
};

const API_DOC_UPSTREAM = "https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/api-v1";

/**
 * Vercel serves dist/index.html for `/` before evaluating vercel.json rewrites.
 * Intercept `/` on api.noska.me before static filesystem resolution so `GET https://api.noska.me/`
 * reaches the api-v1 doc endpoint instead of the SPA shell.
 */
export default async function middleware(request) {
  const url = new URL(request.url);
  if (url.hostname === "api.noska.me") {
    return fetch(`${API_DOC_UPSTREAM}${url.search}`, {
      method: request.method,
      headers: request.headers,
    });
  }
  return new Response(null, {
    headers: { "x-middleware-next": "1" },
  });
}
