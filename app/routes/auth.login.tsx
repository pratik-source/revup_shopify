import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "@remix-run/node";
import { login } from "../shopify.server";

export async function loader({ request }: LoaderFunctionArgs) {
  // Embedded auth login is expected to be handled as an HTTP POST.
  // If Shopify/clients hit this route with GET, give a clear response.
  const method = request.method.toUpperCase();
  if (method !== "POST") {
    return new Response("Use POST to /auth/login", { status: 405 });
  }

  // If somehow GET/loader is invoked for POST requests, delegate to the action behavior.
  // (Remix typically routes POST to `action`, but we keep this as a safety net.)
  return login(request) as any;
}

export async function action({ request }: ActionFunctionArgs) {
  // Delegate to Shopify Remix auth login handler.
  // With the correct embedded auth wiring, this should return the proper redirect/response.
  return login(request) as any;
}

