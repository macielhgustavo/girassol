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

  const panel = async () => (await api("admin")).json();
  const manual = { ...p, nota: "teste" };
  assert.ok((await api("reserva", manual)).ok);
  assert.equal((await api("reserva", manual)).status, 409);
  const first = await panel();
  const item = first.pedidos[0];
  const edit = { ...item, anterior: item.status, nota: "nota mais recente" };
  assert.ok((await api("crm", edit)).ok);
  assert.equal((await api("crm", { ...edit, nota: "antiga" })).status, 409);
  const fresh = (await panel()).pedidos[0];
  assert.equal(fresh.nota, "nota mais recente");
  const move = {
    ...fresh,
    anterior: fresh.status,
    inicio: "2099-02-01",
    fim: "2099-02-02",
  };
  assert.ok(
    (await api("agenda", { ...block, inicio: move.fim, fim: move.fim })).ok,
  );
  assert.equal((await api("crm", move)).status, 409);
  assert.equal(
    (await panel()).agenda.filter((a) => a.pedido === item.id).length,
    3,
  );
  assert.ok(
    (await api("agenda", { acao: "Liberar", inicio: move.fim, fim: move.fim }))
      .ok,
  );
  assert.ok((await api("crm", move)).ok);
  assert.deepEqual(
    (await panel()).agenda.map((a) => a.dia),
    [move.inicio, move.fim],
  );
  const payload = {
    ...first.site,
    revision: first.revision,
    nome: "Teste de conteúdo",
  };
  assert.ok((await api("site", payload)).ok);
  assert.equal(
    (await api("site", { ...payload, nome: "Versão antiga" })).status,
    409,
  );
  assert.equal((await panel()).site.nome, payload.nome);
  await api("logout", {});
  assert.equal((await api("reserva", manual)).status, 401);
  assert.equal((await api("admin")).status, 401);
});
