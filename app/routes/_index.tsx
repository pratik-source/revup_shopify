import { redirect, type LoaderFunctionArgs } from "@remix-run/node";

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  // Redirect root requests to your admin page while preserving search parameters (shop, host, id_token, etc.)
  throw redirect(`/admin${url.search}`);
}
