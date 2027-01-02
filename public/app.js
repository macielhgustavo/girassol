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
  fim = "";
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
  home();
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
 <div class="split">${picker().replace("</button></div>", '</button><form id="pedido"><label>Modalidade<select name="tipo"><option>Day Use</option><option>Pernoite</option></select></label><label>Seu nome<input name="nome" autocomplete="name" required maxlength="120"></label><label>WhatsApp com DDD<input name="telefone" type="tel" required autocomplete="tel"></label><button class="btn">Solicitar reserva →</button><p>A Chácara Girassol usa seu nome, telefone e datas para atender o pedido. Para corrigir ou excluir seus dados, fale conosco pelo WhatsApp. A reserva depende de confirmação.</p></form></div>')}</div></section></div>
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
if (admin) {
  document.querySelector('link[href="/style.css"]').href = "/admin.css";
  await import("/admin.js");
} else
  load().catch(() => {
    main.innerHTML =
      '<section><h2>Não conseguimos abrir a agenda.</h2><p>Tente novamente em alguns instantes.</p><a class="btn" href="/">Recarregar</a></section>';
  });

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
