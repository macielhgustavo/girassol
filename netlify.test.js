import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { BlobsServer } from "@netlify/blobs/server";
import { setEnvironmentContext } from "@netlify/blobs";
import route from "./netlify/functions/girassol.mjs";

test("Site comercial com armazenamento Netlify isolado", async (t) => {
  const directory = mkdtempSync(tmpdir() + "/girassol-nl-");
  const token = randomUUID();
  const server = new BlobsServer({ directory, token });
  const { port } = await server.start();
  t.after(async () => {
    await server.stop();
    rmSync(directory, { recursive: true });
  });
  const url = "http://127.0.0.1:" + port;
  setEnvironmentContext({
    siteID: randomUUID(),
    edgeURL: url,
    uncachedEdgeURL: url,
    apiURL: url,
    token,
  });
  const senha = (process.env.ADMIN_PASSWORD = randomUUID().slice(0, 14));
  let cookie = "";
  const call = (path, b) =>
    route(
      new Request("https://example.org" + path, {
        method: b ? "POST" : "GET",
        headers: { cookie, origin: "https://example.org", "X-Girassol": "1" },
        body: JSON.stringify(b),
      }),
      { ip: "127.0.0.1", deploy: { context: "production" } },
    );
  const publicState = async () => (await call("/api/site")).json();
  assert.equal((await publicState()).demo, false);
  const p = {
    inicio: "2098-10-20",
    fim: "2098-10-22",
    nome: "Fictício",
    telefone: "42000000000",
    tipo: "Day Use",
  };
  assert.equal((await call("/api/pedido", p)).status, 200);
  assert.equal((await call("/api/pedido", p)).status, 409);
  assert.equal((await call("/api/admin")).status, 401);
  const login = await call("/api/login", { senha });
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie").split(";")[0];
  const state = await (await call("/api/admin")).json();
  assert.equal(state.pedidos.length, 1);
  assert.equal(state.pedidos[0].telefone, p.telefone);
  assert.equal(
    (
      await call("/api/crm", {
        ...state.pedidos[0],
        anterior: "Novo",
        status: "Confirmado",
      })
    ).status,
    200,
  );
  const pub = await publicState();
  assert.equal(pub.busy.length, 3);
  assert.ok(!JSON.stringify(pub).includes(p.telefone));
  const { src } = await (
    await call("/api/foto", { imagem: "/9j/2Q==" })
  ).json();
  assert.equal((await call(src)).status, 200);
  assert.equal((await call("/api/logout", {})).status, 200);
  assert.equal((await call("/api/admin")).status, 401);
});
