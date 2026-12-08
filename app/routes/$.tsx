import type { LoaderFunctionArgs } from "@remix-run/node";

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);

  // Shopify embedded app previews may hit the app host root (`/`) with `embedded=1`.
  // Make sure we actually handle it by redirecting to an embedded route.
  if (url.searchParams.get("embedded") === "1") {
    const target = "/apps/revup/earnings";
    return new Response(`Embedded preview redirecting to: ${target}` + `\nRequested: ${url.pathname}${url.search}`, {
      status: 302,
      headers: {
        Location: target,
      },
    });
  }

  return new Response(
    `No route matched for ${url.pathname}. This is a fallback route added to prevent blank pages.`,
    {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    },
  );
}



