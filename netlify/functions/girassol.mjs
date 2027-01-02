import { getStore } from "@netlify/blobs";
import { handler } from "../../handler.js";

export const config = { path: ["/api/*", "/media/*"] };

export default async function route(request, context) {
  if (context.deploy.context !== "production")
    return Response.json(
      { error: "Disponível apenas no site principal." },
      { status: 403 },
    );
  if ((process.env.ADMIN_PASSWORD || "").length < 12)
    return Response.json(
      { error: "O proprietário precisa configurar a senha do painel." },
      { status: 503 },
    );
  const store = getStore({ name: "girassol-comercial", consistency: "strong" });
  return serve(request, context.ip, store);
}

export async function serve(request, ip, store) {
  const url = new URL(request.url);
  const headers = Object.fromEntries(request.headers);
  headers.host = url.host;
  headers["x-real-ip"] = ip;
  const req = {
    method: request.method,
    url: url.pathname,
    headers,
    body: await request.text(),
  };
  const out = new Headers();
  let status = 200,
    body;
  const res = {
    writeHead(code, values) {
      status = code;
      for (const [k, v] of Object.entries(values)) out.set(k, v);
    },
    setHeader(k, v) {
      out.set(k, v);
    },
    end(value) {
      body = value;
    },
  };
  await handler(req, res, store);
  return new Response(body, { status, headers: out });
}
