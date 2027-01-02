import { get, put, head } from "@vercel/blob";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";

const random = () => randomBytes(32).toString("hex");
const hash = (s) => createHash("sha256").update(s).digest();
const rates = new Map();
setInterval(() => {
  rates.clear();
}, 600000).unref();
function check(ok, message = "Confira os campos.", code = 400) {
  if (!ok) throw Object.assign(new Error(message), { codeHttp: code });
}
function days({ inicio, fim }) {
  const list = [];
  for (const d of [inicio, fim])
    check(
      typeof d === "string" &&
        /^20\d\d-\d\d-\d\d$/.test(d) &&
        Number.isFinite(Date.parse(d)) &&
        new Date(d).toISOString().startsWith(d),
      "Data inválida.",
    );
  for (
    let n = Date.parse(inicio);
    n <= Date.parse(fim) && list.length <= 366;
    n += 86400000
  )
    list.push(new Date(n).toISOString().slice(0, 10));
  check(
    list.length && list.length <= 366,
    "Escolha um intervalo de até 366 dias.",
  );
  return list;
}
export async function handler(req, res, store = null) {
  const cloud = !!store || !!process.env.VERCEL;
  const demo =
    !store && !!process.env.VERCEL && process.env.GIRASSOL_LIVE !== "true";
  const storage = demo ? "demo/" : "live/";

  const dir = cloud
    ? mkdtempSync(tmpdir() + "/girassol-")
    : process.env.DATA_DIR || "data";
  let db;
  try {
    const key = storage + "girassol.db";
    const version =
      !store && cloud && req.method === "POST"
        ? await head(key).catch((e) => {
            if (e.constructor.name === "BlobNotFoundError") return null;
            throw e;
          })
        : null;
    const snapshot = store
      ? await store.getWithMetadata(key, { type: "arrayBuffer" })
      : cloud
        ? await get(key, { access: "private", useCache: false })
        : null;
    if (snapshot)
      writeFileSync(
        dir + "/girassol.db",
        store
          ? Buffer.from(snapshot.data)
          : Buffer.from(await new Response(snapshot.stream).arrayBuffer()),
      );

    mkdirSync(dir, { recursive: true });
    db = new DatabaseSync(dir + "/girassol.db");
    db.exec(`CREATE TABLE IF NOT EXISTS site(id INTEGER PRIMARY KEY,json TEXT);
CREATE TABLE IF NOT EXISTS pedidos(id INTEGER PRIMARY KEY,nome TEXT,telefone TEXT,tipo TEXT,inicio TEXT,fim TEXT,status TEXT,nota TEXT,criado TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,expires INTEGER);
CREATE TABLE IF NOT EXISTS agenda(dia TEXT PRIMARY KEY,pedido INTEGER,motivo TEXT)`);
    const seed = JSON.parse(readFileSync("site.json"));
    seed.fotos = seed.fotos.map((alt, i) => ({
      src: "/photos/" + (5 + i) + ".webp",
      alt,
    }));
    const run = (sql, ...args) => db.prepare(sql).run(...args);
    const rows = (sql, ...args) => db.prepare(sql).all(...args);
    run("INSERT OR IGNORE INTO site VALUES(1,?)", JSON.stringify(seed));

    const revision = (value) => hash(JSON.stringify(value)).toString("hex");
    const siteData = () => JSON.parse(rows("SELECT json FROM site")[0].json);
    const state = () => {
      const site = siteData();
      return {
        demo,
        site,
        revision: revision(site),
        today: new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Sao_Paulo",
        }).format(new Date()),
        agenda: rows("SELECT * FROM agenda ORDER BY dia"),
        pedidos: rows("SELECT * FROM pedidos ORDER BY id DESC").map((p) => ({
          ...p,
          revision: revision(p),
        })),
      };
    };
    let next;
    function available(list) {
      for (const d of list)
        check(
          !rows("SELECT dia FROM agenda WHERE dia=?", d).length,
          "Uma das datas já está ocupada. Atualize a agenda.",
          409,
        );
    }
    function transaction(fn) {
      db.exec("BEGIN IMMEDIATE");
      try {
        fn();
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
    const valid = (v, max = 120) =>
      typeof v === "string" && v.trim() && v.length <= max;

    const path = req.url.split("?")[0];
    const send = (data, status = 200, type = "application/json") => {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": type.startsWith("image/")
          ? "public,max-age=86400"
          : "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      });
      res.end(type === "application/json" ? JSON.stringify(data) : data);
    };
    try {
      const token = req.headers.cookie?.match(
        /(?:^|; )girassol=([a-f0-9]{64})(?:;|$)/,
      )?.[1];
      const admin =
        !!token &&
        rows(
          "SELECT expires FROM sessions WHERE id=?",
          hash(token).toString("hex"),
        )[0]?.expires > Date.now();
      if (req.method === "GET") {
        if (["/", "/admin", "/admin/"].includes(path))
          return send(
            readFileSync("public/index.html"),
            200,
            "text/html; charset=utf-8",
          );
        if (["/app.js", "/style.css", "/admin.js", "/admin.css"].includes(path))
          return send(
            readFileSync("public" + path),
            200,
            path.endsWith("js") ? "text/javascript" : "text/css",
          );
        if (/^\/photos\/(?:[5-9]|1[0-3])\.webp$/.test(path))
          return send(readFileSync("public" + path), 200, "image/webp");
        if (/^\/media\/[a-f0-9]{64}\.jpg$/.test(path)) {
          if (!cloud)
            return send(
              readFileSync(dir + "/" + path.slice(7)),
              200,
              "image/jpeg",
            );
          if (store) {
            const bytes = await store.get(storage + path.slice(7), {
              type: "arrayBuffer",
            });
            return bytes
              ? send(Buffer.from(bytes), 200, "image/jpeg")
              : send({}, 404);
          }
          const img = await get(storage + path.slice(7), { access: "private" });
          if (!img) return send({}, 404);
          return send(
            Buffer.from(await new Response(img.stream).arrayBuffer()),
            200,
            "image/jpeg",
          );
        }
        if (path === "/api/site")
          return send({
            demo,
            site: JSON.parse(rows("SELECT json FROM site")[0].json),
            busy: rows("SELECT dia FROM agenda").map((x) => x.dia),
            today: new Intl.DateTimeFormat("sv-SE", {
              timeZone: "America/Sao_Paulo",
            }).format(new Date()),
          });
        if (path === "/api/admin" && admin) return send(state());
        return send({}, path === "/api/admin" ? 401 : 404);
      }
      check(
        req.method === "POST" &&
          req.headers["x-girassol"] === "1" &&
          (!req.headers.origin ||
            new URL(req.headers.origin).host === req.headers.host),
        "Origem inválida.",
        403,
      );
      const login = path === "/api/login",
        request = path === "/api/pedido";
      check(admin || login || request, "Entre novamente.", 401);
      if (login || request) {
        const key =
          (cloud ? req.headers["x-real-ip"] : req.socket.remoteAddress) + path;
        rates.set(key, (rates.get(key) || 0) + 1);
        check(
          rates.get(key) <= 30,
          "Muitas tentativas. Aguarde alguns minutos.",
          429,
        );
      }
      let raw = "";
      if (cloud && req.body != null)
        raw =
          typeof req.body === "string"
            ? req.body
            : Buffer.isBuffer(req.body)
              ? req.body.toString()
              : JSON.stringify(req.body);
      else {
        req.setEncoding("utf8");
        for await (const chunk of req) {
          raw += chunk;
          check(raw.length < (path === "/api/foto" ? 6000000 : 100000));
        }
      }
      check(
        raw.length < (path === "/api/foto" ? 4400000 : 100000),
        "Arquivo ou formulário muito grande.",
        413,
      );
      const b = JSON.parse(raw);
      if (login) {
        const secret = process.env.ADMIN_PASSWORD;
        check(
          secret?.length >= 12,
          "Configure ADMIN_PASSWORD no servidor.",
          503,
        );
        check(
          typeof b.senha === "string" &&
            timingSafeEqual(hash(secret), hash(b.senha)),
          "Senha incorreta.",
          401,
        );
        const id = random();
        run("DELETE FROM sessions WHERE expires<?", Date.now());
        run(
          "INSERT INTO sessions VALUES(?,?)",
          hash(id).toString("hex"),
          Date.now() + 28800000,
        );
        res.setHeader(
          "Set-Cookie",
          "girassol=" +
            id +
            "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800" +
            (cloud || process.env.NODE_ENV === "production" ? "; Secure" : ""),
        );
      } else if (path === "/api/logout")
        run("DELETE FROM sessions WHERE id=?", hash(token).toString("hex"));
      else if (request) {
        if (demo) {
          b.nome = "Visitante de teste";
          b.telefone = "00000000000";
          check(
            rows("SELECT count(*) as total FROM pedidos")[0].total < 100,
            "Limite da demonstração atingido.",
          );
        }
        check(
          valid(b.nome) &&
            /^\d{10,13}$/.test(b.telefone) &&
            typeof b.telefone === "string" &&
            ["Day Use", "Pernoite"].includes(b.tipo),
        );
        const list = days(b);
        check(
          b.inicio >=
            new Intl.DateTimeFormat("sv-SE", {
              timeZone: "America/Sao_Paulo",
            }).format(new Date()),
          "Data passada.",
        );
        transaction(() => {
          available(list);
          check(
            !store ||
              !rows(
                "SELECT id FROM pedidos WHERE telefone=? AND tipo=? AND inicio=? AND fim=? AND status IN ('Novo','Em contato') AND criado >= datetime('now','-10 minutes')",
                b.telefone,
                b.tipo,
                b.inicio,
                b.fim,
              ).length,
            "Já recebemos a solicitação para esse número e período. Aguarde o contato da equipe.",
            409,
          );
          run(
            "INSERT INTO pedidos(nome,telefone,tipo,inicio,fim,status,nota) VALUES(?,?,?,?,?,'Novo','')",
            b.nome,
            b.telefone,
            b.tipo,
            b.inicio,
            b.fim,
          );
        });
      } else if (path === "/api/reserva") {
        const list = days(b);
        check(
          valid(b.nome) &&
            typeof b.telefone === "string" &&
            (!b.telefone || /^\d{10,13}$/.test(b.telefone)) &&
            ["Day Use", "Pernoite"].includes(b.tipo) &&
            typeof b.nota === "string" &&
            b.nota.length <= 3000,
          "Confira o nome, o telefone e as datas.",
        );
        transaction(() => {
          available(list);
          const id = run(
            "INSERT INTO pedidos(nome,telefone,tipo,inicio,fim,status,nota) VALUES(?,?,?,?,?,'Confirmado',?)",
            b.nome.trim(),
            b.telefone,
            b.tipo,
            b.inicio,
            b.fim,
            b.nota,
          ).lastInsertRowid;
          for (const d of list)
            run("INSERT INTO agenda VALUES(?,?,NULL)", d, id);
        });
      } else if (path === "/api/agenda") {
        const list = days(b);
        transaction(() => {
          if (b.acao === "Bloquear") {
            available(list);
            for (const d of list)
              run(
                "INSERT INTO agenda VALUES(?,NULL,?)",
                d,
                String(b.motivo || "").slice(0, 120),
              );
          } else {
            check(b.acao === "Liberar");
            if (Array.isArray(b.bloqueios)) {
              const current = rows(
                "SELECT * FROM agenda WHERE dia BETWEEN ? AND ? ORDER BY dia",
                b.inicio,
                b.fim,
              );
              check(
                revision(current) === revision(b.bloqueios) &&
                  current.length === list.length &&
                  current.every((a) => !a.pedido),
                "O bloqueio mudou. Atualize a agenda.",
                409,
              );
            }
            for (const d of list)
              run("DELETE FROM agenda WHERE dia=? AND pedido IS NULL", d);
          }
        });
      } else if (path === "/api/crm") {
        check(
          ["Novo", "Em contato", "Confirmado", "Cancelado"].includes(
            b.status,
          ) &&
            typeof b.nota === "string" &&
            b.nota.length <= 3000,
        );
        transaction(() => {
          const p = rows("SELECT * FROM pedidos WHERE id=?", b.id)[0];
          check(p);
          check(
            p.status === b.anterior &&
              (!b.revision || revision(p) === b.revision),
            "Pedido alterado. Atualize a página.",
            409,
          );
          run("DELETE FROM agenda WHERE pedido=?", p.id);
          if (b.status === "Confirmado") {
            const list = days({
              ...p,
              inicio: b.inicio ?? p.inicio,
              fim: b.fim ?? p.fim,
            });
            available(list);
            for (const d of list)
              run("INSERT INTO agenda VALUES(?,?,NULL)", d, p.id);
          }
          run(
            "UPDATE pedidos SET nota=?,status=?,inicio=?,fim=? WHERE id=?",
            b.nota,
            b.status,
            b.status === "Confirmado" ? (b.inicio ?? p.inicio) : p.inicio,
            b.status === "Confirmado" ? (b.fim ?? p.fim) : p.fim,
            p.id,
          );
        });
      } else if (path === "/api/foto") {
        const jpg = Buffer.from(b.imagem, "base64");
        check(jpg[0] === 255 && jpg[1] === 216 && jpg[2] === 255);
        const file = random() + ".jpg";
        if (store) await store.set(storage + file, jpg, { onlyIfNew: true });
        else if (cloud)
          await put(storage + file, jpg, {
            access: "private",
            contentType: "image/jpeg",
          });
        else writeFileSync(dir + "/" + file, jpg);
        return send({ src: "/media/" + file });
      } else if (path === "/api/site") {
        for (const k of Object.keys(seed))
          if (k !== "fotos") check(valid(b[k], 3000));
        check(
          /^\d{10,15}$/.test(b.whatsapp) && /^[\w.]+$/.test(b.instagram),
          "Confira WhatsApp e Instagram.",
        );
        for (const k of ["semanaDia", "semanaNoite", "fimDia", "fimNoite"])
          check(/^\d{1,7}(\.\d{1,2})?$/.test(b[k]), "Confira os preços.");
        check(
          Array.isArray(b.fotos) && b.fotos.length && b.fotos.length <= 50,
          "Mantenha de 1 a 50 fotos.",
        );
        for (const f of b.fotos)
          check(
            valid(f.alt, 200) &&
              /^\/(photos\/(?:[5-9]|1[0-3])\.webp|media\/[a-f0-9]{64}\.jpg)$/.test(
                f.src,
              ) &&
              typeof f.src === "string",
            "Confira as legendas.",
          );
        transaction(() => {
          check(
            b.revision === revision(siteData()),
            "Outra pessoa publicou alterações. Atualize antes de editar.",
            409,
          );
          delete b.revision;
          run("UPDATE site SET json=?", JSON.stringify(b));
        });
      } else return send({}, 404);
      if ((admin || login) && !request && path !== "/api/logout")
        next = state();
      if (cloud) {
        db.close();
        db = null;
        try {
          if (store) {
            const result = await store.set(
              key,
              readFileSync(dir + "/girassol.db"),
              snapshot ? { onlyIfMatch: snapshot.etag } : { onlyIfNew: true },
            );
            if (!result.modified) throw Error("Concurrent update");
          } else
            await put(key, readFileSync(dir + "/girassol.db"), {
              access: "private",
              contentType: "application/octet-stream",
              ...(version?.etag
                ? { allowOverwrite: true, ifMatch: version.etag }
                : { allowOverwrite: false }),
            });
        } catch (err) {
          console.error(err.name, err.code);
          check(
            false,
            "Não foi possível salvar. Confira a conexão e atualize os dados antes de tentar de novo.",
            409,
          );
        }
      }
      send({ ok: true, ...next });
    } catch (e) {
      send(
        {
          error: e.codeHttp
            ? e.message
            : "Não foi possível concluir a operação.",
        },
        e.codeHttp || 400,
      );
    }
  } catch (err) {
    console.error(err.name, err.code);
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Armazenamento indisponível." }));
  } finally {
    db?.close();
    if (cloud) rmSync(dir, { recursive: true, force: true });
  }
}
