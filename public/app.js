const $ = (s) => document.querySelector(s),
  main = $("main");
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll(">", "&gt;");
const admin = location.pathname.startsWith("/admin");
const br = (d) => d.split("-").reverse().join("/");
const money = (n) =>
  Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pad = (n) => String(n).padStart(2, "0");
const data = (form) => Object.fromEntries(new FormData(form));
let timer;
function tell(msg) {
  $("#toast").textContent = msg;
  $("#toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").hidden = true), 4500);
}
async function api(route, body) {
  const r = await fetch(
    "/api/" + route,
    body
      ? {
          method: "POST",
          headers: { "X-Girassol": "1", "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) {
    if (r.status === 401 && admin && route === "admin") {
      login();
      return null;
    }
    if (r.status === 401 && admin && route !== "login") login();
    throw Error(result.error || "Entre com a senha da administração.");
  }
  return result;
}
window.addEventListener("unhandledrejection", (e) => tell(e.reason.message));
let demo,
  site,
  busy,
  today,
  month,
  inicio = "",
  fim = "",
  privateData,
  tab = "Agenda";
const flower = `<svg width="36" height="36" viewBox="-22 -22 44 44" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<ellipse fill="#ffca51" cy="-14" rx="2.9" ry="7" transform="rotate(${(360 * i) / 14})"/>`).join("")}<circle r="6" fill="currentColor"/></svg>`;
function brand() {
  return `<a class="brand" href="/">${flower}${esc(site.nome)}</a>`;
}
async function load() {
  ({ demo, site, busy, today } = await api("site"));
  month ??= new Date(today.slice(0, 7) + "-01T12:00:00");
  if (demo && !$("#demo")) {
    const notice = document.createElement("aside");
    notice.id = "demo";
    notice.textContent = "Demonstração · Datas fictícias, sem reservas reais";
    document.body.prepend(notice);
  }
  if (admin) {
    privateData = await api("admin");
    if (privateData) panel();
  } else home();
}
function reset() {
  inicio = fim = "";
}
function calendar() {
  const y = month.getFullYear(),
    m = month.getMonth();
  let html = `<div class="row"><button type="button" id="prev" aria-label="Mês anterior">‹</button><strong>${month.toLocaleString("pt-BR", { month: "long", year: "numeric" })}</strong><button type="button" id="next" aria-label="Próximo mês">›</button></div><div class="grid">${[..."DSTQQSS"].map((d) => "<small>" + d + "</small>").join("")}`;
  html += "<i></i>".repeat(month.getDay());
  for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) {
    const d = y + "-" + pad(m + 1) + "-" + pad(n),
      taken = busy.includes(d);
    html += `<button type="button" aria-label="${br(d)}${taken ? " indisponível" : ""}" data-day="${d}" class="${taken ? "taken " : ""}${inicio <= d && d <= fim ? "picked" : ""}" ${!admin && (taken || d < today) ? "disabled" : ""}>${n}</button>`;
  }
  $("#cal").innerHTML =
    html + "</div><small>○ Livre　 <s>12</s> Indisponível　 ● Seleção</small>";
  for (const [id, step] of [
    ["#prev", -1],
    ["#next", 1],
  ])
    $(id).onclick = () => {
      month.setMonth(m + step);
      calendar();
    };
  document.querySelectorAll("[data-day]").forEach(
    (btn) =>
      (btn.onclick = () => {
        const d = btn.dataset.day;
        if (!inicio || inicio !== fim || d < inicio) inicio = fim = d;
        else if (!admin && busy.some((x) => inicio <= x && x <= d)) {
          tell("Há uma data indisponível nesse período.");
          return;
        } else fim = d;
        calendar();
      }),
  );
  $("#selection").textContent = inicio
    ? br(inicio) + (inicio !== fim ? " até " + br(fim) : "")
    : "Escolha uma data";
  $("#clear").onclick = () => {
    reset();
    calendar();
  };
}
function picker() {
  return `<div id="cal"></div><div><h3 id="selection"></h3><p>Toque em um dia ou selecione o primeiro e o último dia do período, inclusive.</p><button id="clear" type="button" class="link">Limpar seleção</button></div>`;
}
function home() {
  const s = Object.fromEntries(
    Object.entries(site).map(([k, v]) => [k, esc(v)]),
  );
  const wa = "https://wa.me/" + s.whatsapp;
  const insta = "https://instagram.com/" + s.instagram;
  main.innerHTML = `
 <div id="hero">
 <img id="cover" src="${site.fotos[0].src}" alt="${esc(site.fotos[0].alt)}">
 <header>${brand()}<nav><a href="#sobre">A chácara</a><a href="#galeria">Galeria</a><a href="#valores">Valores</a><a href="#reservar">Calendário</a></nav><a class="pill" href="${wa}">WhatsApp</a></header>
 <div class="intro"><b>☀　${s.local}</b><h1>${s.nome}</h1><p>${s.chamada}</p>
 <div class="actions"><a class="btn" href="#reservar">Ver disponibilidade　↓</a><a class="underline" href="#valores">Ver valores</a></div></div>
 <div class="row bottom"><span id="caption"></span><div class="actions"><button id="back" aria-label="Foto anterior">←</button><button id="forward" aria-label="Próxima foto">→</button></div></div>
 </div>
 <section id="sobre" class="split"><img loading="lazy" src="${(site.fotos[1] || site.fotos[0]).src}" alt="${esc((site.fotos[1] || site.fotos[0]).alt)}"><div><b>A experiência</b><h2>${s.titulo}</h2><p>${s.descricao}</p>${s.estrutura
   .split("\n")
   .filter(Boolean)
   .map((x) => '<div class="feature">✳　' + x + "</div>")
   .join("")}</div></section>
 <section id="galeria"><b>Galeria</b><div class="row"><h2>Cada canto da chácara</h2><a href="${insta}">Instagram ↗</a></div>
 <div class="photos">${site.fotos.map((f, i) => `<button data-photo="${i}"><img loading="lazy" src="${f.src}" alt="${esc(f.alt)}"></button>`).join("")}</div>
 <dialog><button aria-label="Fechar">×</button><img alt=""><p></p></dialog></section>
 <section id="valores"><b>Valores de locação</b><h2>Escolha como aproveitar</h2><div class="split">
 ${["Dia", "Noite"].map((k, i) => `<article><h3>${i ? "Pernoite" : "Day Use"}</h3><p>${i ? s.noite : s.dia}</p><div class="row feature">Segunda a sexta<strong>${money(s["semana" + k])}</strong></div><div class="row feature">Sábado e domingo<strong>${money(s["fim" + k])}</strong></div><a class="btn type" href="#reservar">Escolher datas　↓</a></article>`).join("")}</div></section>
 <div class="green"><section id="reservar"><b>Disponibilidade</b><h2>Escolha suas datas</h2>
 <div class="split">${picker().replace("</button></div>", '</button><form id="pedido"><label>Modalidade<select name="tipo"><option>Day Use</option><option>Pernoite</option></select></label><label>Seu nome<input name="nome" autocomplete="name" required maxlength="120"></label><label>WhatsApp com DDD<input name="telefone" type="tel" required autocomplete="tel"></label><button class="btn">Solicitar reserva →</button><p>O pedido envia seus dados à administração para contato. Aguarde a confirmação da reserva.</p></form></div>')}</div></section></div>
 <section class="quote"><b>Depoimentos</b><h3>“${s.depoimento}”</h3>${s.autor}</section>
 <footer>${brand()}<a href="${wa}">Falar com ${s.anfitria} ↗</a><a href="${insta}">@${s.instagram}</a><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.local)}">${s.local}</a><a href="/admin">Administração</a></footer>`;
  if (demo) {
    document.querySelectorAll('a[href^="https://"]').forEach((a) => a.remove());
    $("#pedido [name=nome]").closest("label").remove();
    $("#pedido [name=telefone]").closest("label").remove();
    $("#pedido button").textContent = "Simular pedido";
    $("#pedido p").textContent =
      "O painel receberá um pedido fictício para você testar.";
  }
  let index = 0;
  function slide(step) {
    index = (index + step + site.fotos.length) % site.fotos.length;
    const f = site.fotos[index];
    $("#cover").src = f.src;
    $("#cover").alt = f.alt;
    $("#caption").textContent =
      pad(index + 1) + " / " + pad(site.fotos.length) + "　 ·　" + f.alt;
  }
  slide(0);
  $("#back").onclick = () => slide(-1);
  $("#forward").onclick = () => slide(1);
  document.querySelectorAll("[data-photo]").forEach(
    (btn) =>
      (btn.onclick = () => {
        const f = site.fotos[btn.dataset.photo];
        $("dialog img").src = f.src;
        $("dialog p").textContent = f.alt;
        $("dialog").showModal();
      }),
  );
  $("dialog").onclick = () => $("dialog").close();
  document
    .querySelectorAll(".type")
    .forEach((a, i) => (a.onclick = () => ($("select").selectedIndex = i)));
  calendar();
  $("#pedido").onsubmit = async (e) => {
    e.preventDefault();
    if (!inicio) return tell("Selecione uma data no calendário.");
    const form = e.target,
      b = data(form);
    if (demo) {
      b.nome = "Visitante de teste";
      b.telefone = "00000000000";
    }
    b.telefone = b.telefone.replace(/\D/g, "");
    if (!/^\d{10,13}$/.test(b.telefone))
      return tell("Confira seu número com DDD.");
    const message =
      "Olá, " +
      site.anfitria +
      "! Sou " +
      b.nome +
      " e solicitei " +
      b.tipo +
      " para " +
      $("#selection").textContent +
      ". Pode confirmar?";
    const submit = form.querySelector("button");
    submit.disabled = true;
    try {
      await api("pedido", { ...b, inicio, fim });
      form.innerHTML = demo
        ? "<h3>Simulação concluída</h3><p>Veja o pedido de teste no painel.</p>"
        : `<h3>Pedido recebido</h3><p>A reserva ainda depende de confirmação.</p><a class="btn" href="${wa}?text=${encodeURIComponent(message)}">Continuar no WhatsApp ↗</a>`;
    } finally {
      submit.disabled = false;
    }
  };
  if (location.hash)
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
function login() {
  main.innerHTML = `<div class="login">${brand()}<form><h3>Área do proprietário</h3><label>Senha<input type="password" name="senha" autocomplete="current-password" required></label><button class="btn">Entrar →</button></form></div>`;
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    await api("login", data(e.target));
    await load();
  };
}
function panel() {
  const { pedidos, agenda } = privateData;
  main.innerHTML = `<header class="green">${brand()}<button id="logout">Sair</button></header><section class="admin"><b>Painel do proprietário</b><h2>${tab}</h2><div class="tabs">${["Agenda", "Pedidos", "Editar site"].map((t) => `<button class="${t === tab ? "active" : ""}" data-tab="${t}">${t}${t === "Pedidos" ? " (" + pedidos.filter((p) => p.status === "Novo").length + ")" : ""}</button>`).join("")}</div><div id="area"></div></section>`;
  $("#logout").onclick = async () => {
    await api("logout", {});
    location.reload();
  };
  document.querySelectorAll("[data-tab]").forEach(
    (el) =>
      (el.onclick = () => {
        tab = el.dataset.tab;
        load();
      }),
  );
  const area = $("#area");
  if (tab === "Agenda") {
    area.innerHTML = `<div class="split">${picker().replace("</button></div>", '</button><label>Motivo interno (opcional)<input id="reason" maxlength="120"></label><button class="btn" id="block">Bloquear</button> <button class="link" id="free">Liberar</button><p>Para liberar reservas confirmadas, altere o status em Pedidos.</p></div>')}</div><h3>Datas ocupadas</h3>${agenda.map((a) => `<div class="feature">${br(a.dia)} · ${a.pedido ? "Reserva #" + a.pedido + " — " + esc(pedidos.find((p) => p.id === a.pedido)?.nome) : esc(a.motivo || "Bloqueio manual")}</div>`).join("") || "Nenhuma data bloqueada."}`;
    calendar();
    for (const id of ["#block", "#free"])
      $(id).onclick = async () => {
        if (!inicio) return tell("Selecione uma data.");
        const acao = $(id).textContent;
        if (!confirm(acao + " " + $("#selection").textContent + "?")) return;
        await api("agenda", { inicio, fim, acao, motivo: $("#reason").value });
        reset();
        await load();
        tell("Agenda atualizada.");
      };
  } else if (tab === "Pedidos") {
    area.innerHTML =
      '<label>Buscar por nome, telefone ou status<input type="search"></label><div id="list"></div>';
    function list() {
      $("#list").innerHTML =
        pedidos
          .filter((p) =>
            (p.nome + " " + p.telefone + " " + p.status)
              .toLowerCase()
              .includes($("input").value.toLowerCase()),
          )
          .map(
            (p) =>
              `<form data-id="${p.id}"><h3>#${p.id} · ${esc(p.nome)}</h3><a class="link" href="https://wa.me/${p.telefone.length <= 11 ? "55" : ""}${p.telefone}" target="_blank" rel="noopener">${p.telefone} ↗</a><p>${p.tipo} · ${br(p.inicio)} até ${br(p.fim)}</p><label>Status<select name="status">${["Novo", "Em contato", "Confirmado", "Cancelado"].map((x) => `<option ${x === p.status ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>Notas internas<textarea name="nota" maxlength="3000">${esc(p.nota)}</textarea></label><button class="btn">Salvar pedido</button></form>`,
          )
          .join("") || "<p>Nenhum pedido encontrado.</p>";
      if (demo) document.querySelectorAll("#list a").forEach((a) => a.remove());
      document.querySelectorAll("[data-id]").forEach(
        (f) =>
          (f.onsubmit = async (e) => {
            e.preventDefault();
            const id = Number(f.dataset.id),
              anterior = pedidos.find((p) => p.id === id).status;
            if (
              anterior === "Confirmado" &&
              data(f).status !== anterior &&
              !confirm("Liberar as datas desta reserva?")
            )
              return;
            await api("crm", { id, anterior, ...data(f) });
            await load();
            tell("Pedido salvo.");
          }),
      );
    }
    $("input").oninput = list;
    list();
  } else editor(area);
}
function editor(area) {
  const labels = {
    nome: "Nome",
    local: "Localização",
    chamada: "Texto da capa",
    titulo: "Título",
    descricao: "Descrição",
    estrutura: "Estrutura (um item por linha)",
    anfitria: "Anfitriã",
    whatsapp: "WhatsApp com código do país, só números",
    instagram: "Instagram sem @",
    dia: "Capacidade Day Use",
    noite: "Capacidade Pernoite",
    semanaDia: "Day Use · semana (R$)",
    fimDia: "Day Use · fim de semana (R$)",
    semanaNoite: "Pernoite · semana (R$)",
    fimNoite: "Pernoite · fim de semana (R$)",
    depoimento: "Depoimento",
    autor: "Autor",
  };
  const fotos = structuredClone(site.fotos);
  area.innerHTML = `<form id="edit">${Object.entries(labels)
    .map(
      ([k, label]) =>
        `<label>${label}${["chamada", "descricao", "estrutura", "depoimento"].includes(k) ? `<textarea rows="4" required name="${k}">${esc(site[k])}</textarea>` : `<input required name="${k}" value="${esc(site[k])}">`}</label>`,
    )
    .join(
      "",
    )}<h3>Galeria</h3><p>A primeira foto é a capa. Salve para publicar as mudanças.</p><div id="gallery"></div><label>Adicionar foto<input id="upload" type="file" accept="image/*"></label><button class="btn">Salvar e publicar</button></form>`;
  function render() {
    $("#gallery").innerHTML = fotos
      .map(
        (f, i) =>
          `<div class="photo"><img src="${f.src}" alt=""><input aria-label="Legenda" required maxlength="200" value="${esc(f.alt)}"><button type="button" data-cover="${i}">Usar na capa</button><button type="button" data-remove="${i}">Remover</button></div>`,
      )
      .join("");
    document
      .querySelectorAll(".photo input")
      .forEach((el, i) => (el.oninput = () => (fotos[i].alt = el.value)));
    document.querySelectorAll("[data-cover]").forEach(
      (el) =>
        (el.onclick = () => {
          fotos.unshift(...fotos.splice(+el.dataset.cover, 1));
          render();
        }),
    );
    document.querySelectorAll("[data-remove]").forEach(
      (el) =>
        (el.onclick = () => {
          fotos.splice(+el.dataset.remove, 1);
          render();
        }),
    );
  }
  render();
  $("#upload").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    $("#edit .btn").disabled = true;
    try {
      const bitmap = await createImageBitmap(file),
        c = document.createElement("canvas"),
        scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
      c.width = bitmap.width * scale;
      c.height = bitmap.height * scale;
      c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
      const { src } = await api("foto", {
        imagem: c.toDataURL("image/jpeg", 0.82).split(",")[1],
      });
      fotos.push({ src, alt: "Chácara Girassol" });
      render();
    } finally {
      $("#edit .btn").disabled = false;
      e.target.value = "";
    }
  };
  $("#edit").onsubmit = async (e) => {
    e.preventDefault();
    await api("site", { ...data(e.target), fotos });
    await load();
    tell("Site atualizado.");
  };
}
load();

async function refreshCalendar() {
  if (admin || !$("#cal")) return;
  const state = await api("site");
  busy = state.busy;
  today = state.today;
  if (inicio && (inicio < today || busy.some((d) => inicio <= d && d <= fim))) {
    reset();
    tell("A disponibilidade mudou. Escolha outra data.");
  }
  calendar();
}
window.addEventListener("focus", refreshCalendar);
setInterval(() => {
  if (!document.hidden) refreshCalendar();
}, 60000);
