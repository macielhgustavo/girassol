import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { randomUUID } from "node:crypto";

test("Agenda privada, conflitos e cancelamento", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/girassol-"),
    senha = randomUUID();
  const proc = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: "0",
      DATA_DIR: dir,
      ADMIN_PASSWORD: senha,
      NODE_ENV: "test",
    },
  });
  t.after(async () => {
    proc.kill();
    await once(proc, "exit");
    rmSync(dir, { recursive: true });
  });
  const port = (await once(proc.stdout, "data"))[0]
    .toString()
    .trim()
    .split(" ")[1];
  let cookie = "";
  const api = (path, body) =>
    fetch("http://127.0.0.1:" + port + "/api/" + path, {
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      headers: { "x-girassol": "1", cookie },
    });
  const range = { inicio: "2099-01-01", fim: "2099-01-03" };
  const block = { ...range, acao: "Bloquear", motivo: "privado" };
  const p = {
    ...range,
    nome: "Cliente",
    telefone: "42999999999",
    tipo: "Day Use",
  };
  assert.equal((await api("admin")).status, 401);
  assert.equal((await api("agenda", block)).status, 401);
  for (let i = 0; i < 2; i++) assert.ok((await api("pedido", p)).ok);
  cookie = (await api("login", { senha })).headers
    .get("set-cookie")
    .split(";")[0];
  assert.ok((await api("agenda", block)).ok);
  assert.equal((await api("pedido", p)).status, 409);
  const state = await (await api("site")).json();
  assert.equal(state.busy.length, 3);
  assert.doesNotMatch(JSON.stringify(state), /privado|Cliente|42999999999/);
  assert.ok((await api("agenda", { ...range, acao: "Liberar" })).ok);
  const crm = { status: "Confirmado", anterior: "Novo", nota: "interno" };
  const results = await Promise.all(
    [1, 2].map((id) => api("crm", { ...crm, id })),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.ok((await api("agenda", { ...range, acao: "Liberar" })).ok);
  assert.equal((await (await api("site")).json()).busy.length, 3);
  const id = results.findIndex((r) => r.ok) + 1;
  assert.ok(
    (
      await api("crm", {
        ...crm,
        id,
        status: "Cancelado",
        anterior: "Confirmado",
      })
    ).ok,
  );
  assert.deepEqual((await (await api("site")).json()).busy, []);
});
