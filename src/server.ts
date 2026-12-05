import "./lib/error-capture";
import { requestContext, logRequestError } from "./lib/request-context.server";
import { secureResponse, takeRequest, RATE_MESSAGE } from "./workos/server/request-security.server";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  consumeLastCapturedError();
  logRequestError("ssr_error");
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
async function handleRequest(request: Request, env: unknown, ctx: unknown) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/health") {
      const { checkHealth } = await import("./workos/server/health.server");
      const result = await checkHealth();
      return Response.json(result, { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
    }
    if (request.method === "POST" && url.pathname === "/api/jobs/notification-outbox") {
      const { handleNotificationOutboxJob } = await import("./workos/server/notification-outbox-job.server");
      return await handleNotificationOutboxJob(request);
    }
    if (url.pathname === "/api/mcp") {
      const limit = takeRequest(request, "api:mcp");
      if (!limit.allowed) return Response.json({ error: RATE_MESSAGE }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
      const { handleMcpRequest } = await import("./workos/server/mcp.server");
      return await handleMcpRequest(request);
    }
    if (request.method === "POST" && url.pathname === "/api/webhooks/payment") {
      const { handlePaymentWebhookRequest } = await import("./workos/server/payment-webhook.server");
      return await handlePaymentWebhookRequest(request);
    }
    if (request.method === "GET" && url.pathname.startsWith("/api/local-media")) {
      const { serveLocalMediaRequest } = await import("./workos/server/local-backend.server");
      const mediaResponse = serveLocalMediaRequest(request);
      if (mediaResponse) return mediaResponse;
    }
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      logRequestError();
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const requestId = crypto.randomUUID();
    return requestContext.run({ requestId }, async () => {
      try { return secureResponse(await handleRequest(request, env, ctx), requestId); }
      catch {
        logRequestError();
        return secureResponse(new Response(renderErrorPage(), { status: 500, headers: { "content-type": "text/html; charset=utf-8" } }), requestId);
      }
    });
  },
};
