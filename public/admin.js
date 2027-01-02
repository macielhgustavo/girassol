const $ = (q) => document.querySelector(q),
  main = $("main");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icons = {
  Agenda: "M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2",
  Pedidos: "M4 4h16v16H4z M8 9h8M8 13h8M8 17h4",
  Site: "M3 4h18v16H3z M3 9h18M9 9v11",
  add: "M12 4v16M4 12h16",
  prev: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  sair: "M10 4H4v16h6M9 12h12m-5-5 5 5-5 5",
  link: "M6 18 18 6M7 6h11v11",
  sync: "M20 9a8 8 0 1 0 0 6m0-12v6h-6",
  close: "M6 6l12 12M6 18 18 6",
  done: "M4 12l5 5 11-11",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3",
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
const logo = `<div class="logo"><svg viewBox="-22 -22 44 44" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<ellipse cy="-14" rx="2.9" ry="7" transform="rotate(${(360 * i) / 14})"/>`).join("")}<circle r="6"/></svg>Girassol</div>`;
const statuses = ["Novo", "Em contato", "Confirmado", "Cancelado"];
const fmt = (d, opts = { day: "2-digit", month: "short" }) =>
  new Date(d + "T12:00:00")
    .toLocaleDateString("pt-BR", opts)
    .replaceAll(".", "");
const iso = (d) => d.toLocaleDateString("sv-SE");
const range = (p) =>
  p.inicio === p.fim ? fmt(p.inicio) : fmt(p.inicio) + " – " + fmt(p.fim);
const fields = (f) => Object.fromEntries(new FormData(f));
let state,
  selected,
  month,
  tab = "Agenda",
  filter = "",
  query = "",
  page = 0,
  busy = false,
  dirty = false,
  toastTimer,
  refreshed;
document.title = "Girassol · Painel do proprietário";
document.body.insertAdjacentHTML("beforeend", "<dialog></dialog>");
const modal = $("dialog");
function notify(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3800);
}
function abandon() {
  return !busy && (!dirty || confirm("Descartar alterações ainda não salvas?"));
}
window.onbeforeunload = (e) => {
  if (dirty || busy) {
    e.preventDefault();
    e.returnValue = true;
  }
};
function dismiss() {
  if (!abandon()) return;
  modal.close();
  dirty = false;
}
modal.oncancel = (e) => {
  e.preventDefault();
  dismiss();
};
async function request(route, payload) {
  const r = await fetch("/api/" + route, {
    method: payload ? "POST" : "GET",
    headers: { "X-Girassol": "1", "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });
  if (r.status === 401 && route !== "login") {
    login();
    throw Error(
      route === "admin" && !state ? "" : "Sessão encerrada. Entre novamente.",
    );
  }
  if (r.status === 413)
    throw Error("Foto muito grande. Escolha uma imagem menor.");
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Falha ao salvar.");
  return result;
}
async function task(fn) {
  if (busy) return;
  busy = true;
  const container = modal.open ? modal : main;
  container.inert = true;
  document.body.classList.add("waiting");
  const error = container.querySelector("[role=alert]");
  if (error) error.textContent = "";
  try {
    await fn();
  } catch (e) {
    const msg =
      e instanceof TypeError || e.name === "TimeoutError"
        ? "Conexão interrompida. Atualize e confira se a ação foi salva."
        : e.message;
    if (msg) {
      const box = (modal.open ? modal : main).querySelector("[role=alert]");
      if (box) {
        box.textContent = msg;
        box.scrollIntoView({ block: "nearest" });
      } else notify(msg);
    }
  } finally {
    busy = false;
    container.inert = false;
    document.body.classList.remove("waiting");
  }
}
function login() {
  modal.close();
  dirty = false;
  state = null;
  query = filter = "";
  tab = "Agenda";
  month = selected = null;
  main.innerHTML = `<div class="login"><form>${logo}<h1>Área do proprietário</h1><label>Senha<div class="password"><input type="password" required name="senha" autocomplete="current-password"><button type="button">Mostrar</button></div></label><div role="alert"></div><button class="primary">Entrar no painel ${icon("next")}</button><a href="/">Voltar ao site</a></form></div>`;
  $(".password button").onclick = (e) => {
    const el = $("input");
    el.type = el.type === "password" ? "text" : "password";
    e.target.textContent = el.type === "password" ? "Mostrar" : "Ocultar";
  };
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const body = fields(e.target);
    task(async () => accept(await request("login", body)));
  };
}
let lastUpdate = 0;
function accept(data) {
  lastUpdate = Date.now();
  state = data;
  dirty = false;
  modal.close();
  selected ??= state.today;
  month ??= selected.slice(0, 7);
  refreshed = new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  render();
}
function update() {
  if (!abandon()) return;
  task(async () => accept(await request("admin")));
}
function save(route, body, message, after) {
  task(async () => {
    const next = await request(route, body);
    after?.();
    accept(next);
    notify(message);
  });
}
function navigate(name) {
  if (!abandon()) return;
  dirty = false;
  tab = name;
  render();
  scrollTo(0, 0);
}
function render() {
  const count = state.pedidos.filter((p) => p.status === "Novo").length;
  main.innerHTML = `<aside>${logo}<nav>${["Agenda", "Pedidos", "Site"].map((k) => `<button data-tab="${k}" aria-current="${tab === k}">${icon(k)}${k}${k === "Pedidos" && count ? `<em>${count}</em>` : ""}</button>`).join("")}</nav><a href="/" target="_blank" rel="noopener">${icon("link")} Abrir site</a><button id="exit">${icon("sair")} Sair</button></aside>
 <section><header><div><small>${state.demo ? "Demonstração · use dados fictícios" : "Área do proprietário"}</small><h1>${tab === "Site" ? "Editar site" : tab}</h1></div>
 <div class="tools"><button id="refresh" aria-label="Atualizar dados" title="Atualizar dados">${icon("sync")}<span>${refreshed}</span></button>${tab === "Site" ? '<button class="primary" form="edit">Publicar</button>' : `<button class="primary" id="new">${icon("add")} Nova reserva</button>`}</div></header>
 <div role="alert"></div><div id="area"></div></section>`;
  $("#refresh").onclick = update;
  $("#exit").onclick = () => {
    if (abandon())
      task(async () => {
        await request("logout", {});
        login();
      });
  };
  document
    .querySelectorAll("[data-tab]")
    .forEach((el) => (el.onclick = () => navigate(el.dataset.tab)));
  if ($("#new"))
    $("#new").onclick = () =>
      reservation(
        null,
        tab === "Agenda" && selected >= state.today && !occupied(selected)
          ? selected
          : state.today,
      );
  if (tab === "Agenda") agenda();
  else if (tab === "Pedidos") orders();
  else editor();
}
const occupied = (d) => state.agenda.find((a) => a.dia === d);
const pending = (p) => ["Novo", "Em contato"].includes(p.status);
function row(p) {
  return `<button class="order" data-id="${p.id}"><span><strong>${esc(p.nome)}</strong><small>#${p.id} · ${p.tipo} · ${range(p)} ${p.fim.slice(0, 4)}</small></span><i class="s${statuses.indexOf(p.status)}">${p.status}</i>${icon("next")}</button>`;
}
function bindRows() {
  document
    .querySelectorAll("[data-id]")
    .forEach(
      (el) =>
        (el.onclick = () =>
          reservation(state.pedidos.find((p) => p.id === +el.dataset.id))),
    );
}
function agenda() {
  const first = new Date(month + "-01T12:00:00"),
    days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const dates = Array.from(
    { length: days },
    (_, i) => month + "-" + String(i + 1).padStart(2, "0"),
  );
  const booked = state.agenda.filter((a) => a.dia.startsWith(month)),
    confirmed = booked.filter((a) => a.pedido).length;
  const queue = state.pedidos.filter(pending);
  const upcoming = state.pedidos
    .filter((p) => p.status === "Confirmado" && p.fim >= state.today)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const current = occupied(selected);
  const matches = queue.filter(
    (p) => p.inicio <= selected && selected <= p.fim,
  );
  const status = current?.pedido
    ? "Reservado"
    : current
      ? "Bloqueado"
      : "Livre";
  $("#area").innerHTML = `<div class="layout"><div class="card calendar">
 <div class="line"><h2>${fmt(month + "-01", { month: "long", year: "numeric" })}</h2><div class="tools"><button id="now">Hoje</button><button id="prev" aria-label="Mês anterior">${icon("prev")}</button><button id="next" aria-label="Próximo mês">${icon("next")}</button></div></div>
 <div class="metrics"><span>${days - booked.length} livre${days - booked.length === 1 ? "" : "s"}</span><span>${confirmed} reservado${confirmed === 1 ? "" : "s"}</span><span>${booked.length - confirmed} bloqueado${booked.length - confirmed === 1 ? "" : "s"}</span></div>
 <div class="grid">${["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => "<small>" + d + "</small>").join("")}${"<div></div>".repeat(first.getDay())}${dates
   .map((d, i) => {
     const a = occupied(d),
       note = a?.pedido
         ? state.pedidos.find((p) => p.id === a.pedido)?.nome
         : a?.motivo || "Bloqueado";
     const waiting = queue.some((p) => p.inicio <= d && p.fim >= d);
     return `<button aria-label="${d} ${a?.pedido ? "Reservado" : a ? "Bloqueado" : "Livre"}${waiting ? ", pedido pendente" : ""}" data-day="${d}" aria-pressed="${selected === d}" class="${a?.pedido ? "booked" : a ? "blocked" : ""} ${d === state.today ? "today" : ""}">${i + 1}${waiting ? "<u></u>" : ""}${a ? `<small>${esc(note)}</small>` : ""}</button>`;
   })
   .join(
     "",
   )}</div><small class="hint"><u></u> Pedido pendente · Selecione um dia para ver detalhes</small></div>
 <div class="rail"><div class="card detail"><div class="line"><small>${fmt(selected, { weekday: "long" })}</small><i class="${current?.pedido ? "s2" : current ? "s3" : "s1"}">${status}</i></div><h2>${fmt(selected, { day: "numeric", month: "long" })}</h2>
 ${current?.pedido ? row(state.pedidos.find((p) => p.id === current.pedido)) : current ? `<p>${esc(current.motivo || "Bloqueio manual")}</p><button id="free">Liberar datas</button>` : `<button class="primary" id="reserve">${icon("add")} Reservar este dia</button><button id="block">${icon("lock")} Bloquear datas</button>`}
 ${matches.map(row).join("")}</div>
 <button class="inbox" id="inbox"><span><strong>${queue.length} ${queue.length === 1 ? "pedido pendente" : "pedidos pendentes"}</strong><small>Novos e em contato</small></span>${icon("next")}</button>
 <div class="card"><h3>Próximas reservas</h3>${upcoming.slice(0, 4).map(row).join("") || "<p>Nenhuma reserva confirmada a partir de hoje.</p>"}</div></div></div>`;
  function select(d) {
    month = d.slice(0, 7);
    selected = d;
    agenda();
  }
  for (const [id, n] of [
    ["#prev", -1],
    ["#next", 1],
  ])
    $(id).onclick = () => {
      first.setMonth(first.getMonth() + n);
      select(iso(first));
    };
  $("#now").onclick = () => select(state.today);
  $("#inbox").onclick = () => {
    filter = "Pendentes";
    query = "";
    page = 0;
    navigate("Pedidos");
  };
  document.querySelectorAll("[data-day]").forEach(
    (el) =>
      (el.onclick = () => {
        select(el.dataset.day);
        if (innerWidth < 860) $(".detail").scrollIntoView({ block: "nearest" });
      }),
  );
  if ($("#reserve")) $("#reserve").onclick = () => reservation(null, selected);
  if ($("#block")) $("#block").onclick = () => block(false);
  if ($("#free")) $("#free").onclick = () => block(true);
  bindRows();
}
function orders() {
  $("#area").innerHTML =
    `<div class="card"><div class="filters"><input type="search" value="${esc(query)}" aria-label="Buscar pedidos" placeholder="Nome, telefone ou nº do pedido"><select aria-label="Filtrar por status">${["", "Pendentes", ...statuses].map((k) => `<option value="${k}" ${k === filter ? "selected" : ""}>${k || "Todos os status"}</option>`).join("")}</select></div><div id="results"></div></div>`;
  const norm = (v) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  function list() {
    const items = state.pedidos.filter(
      (p) =>
        (!filter ||
          (filter === "Pendentes" ? pending(p) : p.status === filter)) &&
        norm(p.nome + " " + p.telefone + " #" + p.id).includes(
          norm(query.trim()),
        ),
    );
    page = Math.min(page, Math.max(0, Math.ceil(items.length / 15) - 1));
    $("#results").innerHTML =
      `<div class="line"><small>${items.length} resultado(s)</small><div class="tools"><button id="prev" aria-label="Anterior" ${!page ? "disabled" : ""}>${icon("prev")}</button><button id="next" aria-label="Próximo" ${items.length <= (page + 1) * 15 ? "disabled" : ""}>${icon("next")}</button></div></div>` +
      (items
        .slice(page * 15, page * 15 + 15)
        .map(row)
        .join("") ||
        "<p>Nenhum pedido encontrado. Tente outro filtro ou crie uma reserva.</p>");
    $("#prev").onclick = () => {
      page--;
      list();
    };
    $("#next").onclick = () => {
      page++;
      list();
    };
    bindRows();
  }
  $("input").oninput = (e) => {
    query = e.target.value;
    page = 0;
    list();
  };
  $("select").onchange = (e) => {
    filter = e.target.value;
    page = 0;
    list();
  };
  list();
}
function sheet(title, html, action, submit) {
  modal.innerHTML = `<form><div class="line"><h2>${title}</h2><button type="button" aria-label="Fechar">${icon("close")}</button></div>${html}<div role="alert"></div><button class="primary">${action}</button></form>`;
  $("dialog button").onclick = dismiss;
  $("dialog form").oninput = () => (dirty = true);
  $("dialog form").onsubmit = (e) => {
    e.preventDefault();
    submit(fields(e.target));
  };
  modal.showModal();
  const start = $("[name=inicio]"),
    end = $("[name=fim]");
  start.onchange = () => {
    if (
      start.value > end.value ||
      (end.value === end.defaultValue &&
        start.defaultValue === end.defaultValue)
    )
      end.value = start.value;
    end.min = start.value;
  };
}
function dates(start, end = start) {
  return `<div class="pair"><label>Início<input name="inicio" type="date" required value="${start}"></label><label>Último dia<input name="fim" type="date" required min="${start}" value="${end}"></label></div><small>O último dia também entra no período.</small>`;
}
function block(free) {
  const acao = free ? "Liberar" : "Bloquear";
  sheet(
    acao + " datas",
    dates(selected) +
      (free
        ? "<p>Somente bloqueios manuais podem ser liberados aqui.</p>"
        : '<label>Motivo interno<input name="motivo" maxlength="120" placeholder="Ex. Manutenção da piscina"></label>'),
    acao + " período",
    (b) => {
      if (free && !confirm("Liberar todos os dias selecionados?")) return;
      const bloqueios = state.agenda.filter(
        (a) => a.dia >= b.inicio && a.dia <= b.fim,
      );
      save(
        "agenda",
        { ...b, acao, bloqueios },
        free ? "Datas liberadas" : "Datas bloqueadas",
        () => {
          selected = b.inicio;
          month = selected.slice(0, 7);
        },
      );
    },
  );
}
function reservation(p, d) {
  sheet(
    p ? "Pedido #" + p.id : "Nova reserva",
    (p
      ? `<h3>${esc(p.nome)}</h3><p>${p.tipo} · ${esc(p.telefone || "Sem telefone")}</p>${!state.demo && p.telefone ? `<a href="https://wa.me/${p.telefone.length <= 11 ? "55" : ""}${p.telefone}" target="_blank" rel="noopener">Abrir WhatsApp ↗</a>` : ""}<label>Status<select name="status">${statuses.map((k) => `<option ${p.status === k ? "selected" : ""}>${k}</option>`).join("")}</select></label>`
      : `<label>Nome<input name="nome" required maxlength="120" placeholder="${state.demo ? "Use um nome fictício" : "Nome do cliente"}"></label><label>Telefone (opcional)<input name="telefone" type="tel" maxlength="22"></label><label>Modalidade<select name="tipo"><option>Day Use</option><option>Pernoite</option></select></label>`) +
      dates(p?.inicio ?? d, p?.fim ?? d) +
      `<label>Notas internas<textarea name="nota" maxlength="3000" rows="3">${esc(p?.nota)}</textarea></label>`,
    p ? "Salvar alterações" : "Confirmar reserva",
    (b) => {
      if (
        p?.status === "Confirmado" &&
        b.status !== "Confirmado" &&
        !confirm("Essa mudança libera as datas da reserva. Continuar?")
      )
        return;
      if (!p) b.telefone = b.telefone.replace(/\D/g, "");
      const confirmed = !p || b.status === "Confirmado";
      save(
        p ? "crm" : "reserva",
        p ? { ...b, id: p.id, anterior: p.status, revision: p.revision } : b,
        confirmed ? "Reserva confirmada" : "Pedido atualizado",
        () => {
          if (confirmed) {
            selected = b.inicio;
            month = selected.slice(0, 7);
          }
          if (!p) {
            tab = "Agenda";
            scrollTo(0, 0);
          }
        },
      );
    },
  );
  if (p) {
    const status = $("dialog select");
    function sync() {
      document
        .querySelectorAll("dialog input[type=date]")
        .forEach((el) => (el.disabled = status.value !== "Confirmado"));
    }
    status.onchange = sync;
    sync();
  }
}
function editor() {
  const site = state.site;
  const groups = [
    [
      "Apresentação",
      {
        nome: "Nome",
        local: "Localização",
        chamada: "Texto da capa",
        titulo: "Título",
        descricao: "Descrição",
        estrutura: "Estrutura (um item por linha)",
      },
    ],
    [
      "Valores e capacidade",
      {
        dia: "Capacidade Day Use",
        semanaDia: "Day Use · semana (R$)",
        fimDia: "Day Use · fim de semana (R$)",
        noite: "Capacidade Pernoite",
        semanaNoite: "Pernoite · semana (R$)",
        fimNoite: "Pernoite · fim de semana (R$)",
      },
    ],
    [
      "Contato",
      {
        anfitria: "Anfitriã",
        whatsapp: "WhatsApp com código do país, só números",
        instagram: "Instagram sem @",
      },
    ],
    ["Depoimento", { depoimento: "Depoimento", autor: "Autor" }],
  ];
  const fotos = structuredClone(site.fotos);
  $("#area").innerHTML =
    `<form id="edit"><small id="changes">As mudanças aparecem no site após publicar.</small>${groups
      .map(
        ([name, fields], i) =>
          `<details class="card" ${i ? "" : "open"}><summary>${name}</summary>${Object.entries(
            fields,
          )
            .map(
              ([k, label]) =>
                `<label>${label}${["chamada", "descricao", "estrutura", "depoimento"].includes(k) ? `<textarea rows="4" required name="${k}">${esc(site[k])}</textarea>` : `<input required name="${k}" value="${esc(site[k])}" ${/^(semana|fim)/.test(k) ? 'inputmode="decimal"' : ""}>`}</label>`,
            )
            .join("")}</details>`,
      )
      .join(
        "",
      )}<details class="card"><summary>Galeria e capa</summary><p>A primeira foto é a capa.</p><div id="gallery"></div><label>Adicionar foto<input type="file" accept="image/*" id="upload"></label></details></form>`;
  function changed() {
    dirty = true;
    $("#changes").textContent = "Alterações ainda não publicadas";
  }
  $("#edit").oninput = changed;
  $("#edit").addEventListener(
    "invalid",
    (e) => (e.target.closest("details").open = true),
    true,
  );
  function gallery() {
    $("#gallery").innerHTML = fotos
      .map(
        (f, i) =>
          `<div class="photo"><img src="${f.src}" alt=""><input aria-label="Legenda" required maxlength="200" value="${esc(f.alt)}"><button type="button" data-cover="${i}" ${i ? "" : "disabled"}>${i ? "Usar na capa" : "Capa"}</button><button type="button" data-remove="${i}" ${fotos.length === 1 ? "disabled" : ""}>Remover</button></div>`,
      )
      .join("");
    document
      .querySelectorAll(".photo input")
      .forEach((el, i) => (el.oninput = () => (fotos[i].alt = el.value)));
    document.querySelectorAll("[data-cover]").forEach(
      (el) =>
        (el.onclick = () => {
          fotos.unshift(...fotos.splice(+el.dataset.cover, 1));
          changed();
          gallery();
        }),
    );
    document.querySelectorAll("[data-remove]").forEach(
      (el) =>
        (el.onclick = () => {
          if (confirm("Remover esta foto da galeria?")) {
            fotos.splice(+el.dataset.remove, 1);
            changed();
            gallery();
          }
        }),
    );
  }
  gallery();
  $("#upload").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    task(async () => {
      const image = await createImageBitmap(file),
        c = document.createElement("canvas"),
        scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      c.width = image.width * scale;
      c.height = image.height * scale;
      c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
      image.close();
      const { src } = await request("foto", {
        imagem: c.toDataURL("image/jpeg", 0.8).split(",")[1],
      });
      fotos.push({ src, alt: site.nome });
      changed();
      gallery();
    });
  };
  $("#edit").onsubmit = (e) => {
    e.preventDefault();
    const b = fields(e.target);
    for (const key of ["semanaDia", "semanaNoite", "fimDia", "fimNoite"])
      b[key] = b[key].trim().replace(",", ".");
    save("site", { ...b, fotos, revision: state.revision }, "Site atualizado");
  };
}
main.innerHTML =
  '<div class="login"><div>Carregando painel…<div role="alert"></div><button>Tentar novamente</button></div></div>';
$("button").onclick = update;
update();

window.addEventListener("online", () => {
  if (!dirty && !modal.open && state && !busy) update();
});
window.addEventListener("offline", () =>
  notify("Sem conexão. Aguarde para salvar."),
);
window.addEventListener("focus", () => {
  if (
    state &&
    !busy &&
    !dirty &&
    !modal.open &&
    tab === "Agenda" &&
    Date.now() - lastUpdate > 60000
  )
    update();
});
