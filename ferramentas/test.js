// Testes da Colmeia. Uso: node ferramentas/test.js (de dentro de /mnt/project-files/soletra)
// Abre colmeia.html num Chromium sem tela e confere dados, regras, diários, tema e layout.
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
let chromium;
try { ({ chromium } = require("playwright")); } catch (e) { ({ chromium } = require("/opt/node22/lib/node_modules/playwright")); }

const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "colmeia.html"), "utf8");
const file = path.join(os.tmpdir(), "colmeia-test.html");
fs.writeFileSync(file, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + page + "</body></html>");
// as páginas abrem por um servidor local, como no site: em file:// o Chromium às vezes perde o localStorage ao recarregar
const servidor = http.createServer((q, r) => { const f = path.join(os.tmpdir(), path.basename(new URL(q.url, "http://x").pathname));
  if (!/^colmeia-test[\w-]*\.html$/.test(path.basename(f)) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(fs.readFileSync(f)); });
let url = "";   // definida quando o servidor sobe
const endereco = f => `http://127.0.0.1:${servidor.address().port}/${path.basename(f)}`;

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "  ok   " : "  FALHOU ") + msg); if (!cond) fails++; };

(async () => {
  await new Promise(r => servidor.listen(0, "127.0.0.1", r)); url = endereco(file);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, colorScheme: "light" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.goto(url);
  await p.waitForTimeout(300);
  console.log("Primeira visita (spec 004)");
  ok(await p.$eval("#overlay", e => !e.hidden && e.textContent.includes("Como jogar")), "ajuda abre sozinha na primeira visita");
  await p.keyboard.press("Escape");

  console.log("Lista de palavras (spec 006)");
  {
    const { spawnSync } = require("child_process");
    const r = spawnSync("python3", [path.join(__dirname, "listas", "diagnostico.py"), path.join(__dirname, ".cache")], { encoding: "utf8" });
    const res = (r.stdout || "").split("\n").filter(l => /de \d+ ok|ainda valem|faltam/.test(l));
    ok(r.status === 0, "deve_valer.txt e nao_deve_valer.txt batem com a lista (" + res.map(l => l.trim()).join("; ") + ")");
  }
  const lista = await p.evaluate(() => ["abelha", "rainha", "leao", "leoa", "sopa", "suco", "tesouro", "bale"].map(w => w + ":" + (typeof WORDS !== "undefined" && WORDS.includes(w))));
  ok(lista.slice(0, 7).every(x => x.endsWith("true")), "abelha, rainha, leão, leoa, sopa, suco e tesouro valem no jogo (" + lista.join(" ") + ")");

  console.log("Dados (SC-002)");
  const data = await p.evaluate(() => {
    const bit = c => 1 << (c.charCodeAt(0) - 97);
    const masks = WORDS.map(w => [...w].reduce((m, c) => m | bit(c), 0));
    const today = Math.floor((Date.now() - Date.UTC(2026, 9, 1)) / 864e5) + 1;   // em UTC, como data.py: os dois precisam concordar sobre quais dias já estão fixos
    // Regra da constituição, sempre com pangrama: Livre com 22 a 65 palavras e dias futuros com 40 a 80 (spec 021).
    // Dias que já foram ao ar ficam fixos mesmo que a lista mude (spec 008, FR-001): só precisam ter pangrama e
    // pelo menos 15 palavras. Contamos quantos estão fora da faixa 40 a 80 (a de antes da spec 021 era 22 a 65) para a mudança de lista não passar em silêncio.
    const faixa = { livre: [22, 65], dia: [40, 80] }, medida = { livre: [0, 1e9, 0], dia: [0, 1e9, 0] };   // [fora da regra, menor, maior]
    let pubBad = 0, pubFora = 0, pubN = 0, pubMin = 1e9, pubMax = 0;
    const check = (code, tipo) => {
      const M = [...code].reduce((m, c) => m | bit(c), 0), cb = bit(code[0]);
      let n = 0, pg = 0;
      masks.forEach(m => { if ((m & ~M) === 0 && (m & cb)) { n++; if (m === M) pg++; } });
      const letrasOk = new Set(code).size === 7 && pg >= 1;
      if (tipo === "publicado") {
        pubN++; pubMin = Math.min(pubMin, n); pubMax = Math.max(pubMax, n);
        if (!letrasOk || n < 15) pubBad++;
        if (n < 40 || n > 80) pubFora++;
      } else {
        const m = medida[tipo]; if (!letrasOk || n < faixa[tipo][0] || n > faixa[tipo][1]) m[0]++;
        m[1] = Math.min(m[1], n); m[2] = Math.max(m[2], n);
      }
    };
    LIVRE.forEach(c => check(c, "livre")); DAYS.forEach((c, i) => check(c, i < (today + 2) * 3 ? "publicado" : "dia"));
    const key = c => [...c].sort().join(""), ds = new Set(DAYS.map(key));
    return { words: WORDS.length, days: DAYS.length / 3, livre: LIVRE.length, medida, pubBad, pubFora, pubN, pubMin, pubMax,
      overlap: LIVRE.filter(c => ds.has(key(c))).length, pinned: DAYS.slice(3, 6).join(","), size: document.documentElement.outerHTML.length };
  });
  const [lf, lmin, lmax] = data.medida.livre, [df, dmin, dmax] = data.medida.dia;
  ok(lf === 0 && data.livre > 1000, `${data.livre} desafios do Livre, todos com 7 letras, 22–65 palavras e pangrama (min ${lmin}, max ${lmax})`);
  ok(df === 0 && data.days * 3 > data.pubN + 1000, `${data.days * 3 - data.pubN} desafios dos dias futuros, todos com 7 letras, 40–80 palavras e pangrama (min ${dmin}, max ${dmax}) (spec 021)`);
  ok(data.pubBad === 0 && data.pubN > 0, `${data.pubN} desafios de dias já publicados, todos com pangrama e 15 palavras ou mais (min ${data.pubMin}, max ${data.pubMax}; ${data.pubFora} fora de 40–80, programação fixa)`);
  ok(data.overlap === 0, `${data.days} dias de diários e ${data.livre} desafios no Livre, sem conjunto de letras em comum (spec 008)`);
  ok(data.pinned === "obeilrs,dceiort,caeintv", "diários de 02/10/2026 continuam os mesmos (programação fixa em diarios.txt)");
  ok(data.words > 5000, `${data.words} palavras na lista`);
  ok(data.size < 1e6, `página com ${Math.round(data.size / 1024)} KB (< 1 MB)`);
  const blocked = await p.evaluate(() => ["baal", "maria", "john", "porno", "blog"].filter(w => WORDS.includes(w)));
  const rev = await p.evaluate(() => ({
    in: ["sonho", "erro", "faca", "garota", "filha", "amanha", "politica", "garfo", "domingo", "segredo"].filter(w => !WORDS.includes(w)),
    out: ["franca", "adele", "caddie", "freelancer", "rins", "arranca", "olha", "deve", "putaria", "crioulo", "artefatos", "migalhas"].filter(w => WORDS.includes(w)) }));
  ok(rev.in.length === 0, "palavras comuns da revisão valem (sonho, erro, faca, garota…)" + (rev.in.length ? ": faltam " + rev.in : ""));
  ok(rev.out.length === 0, "nomes, estrangeirismos, plurais, verbos e ofensas da revisão ficam de fora" + (rev.out.length ? ": " + rev.out : ""));
  ok(blocked.length === 0, "palavras bloqueadas fora da lista" + (blocked.length ? ": " + blocked : ""));

  console.log("Diários (FR-002, FR-003)");
  const day = await p.evaluate(() => {
    const d = Math.round((new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) - new Date(2026, 9, 1)) / 864e5) + 1;
    const codes = [0, 1, 2].map(k => DAYS[((d - 1) * 3 + k) % DAYS.length]);
    const words = codes.map(code => { const L = new Set(code); return WORDS.filter(w => w.includes(code[0]) && [...w].every(c => L.has(c))); });
    return { codes, words };
  });
  ok(new Set(day.codes).size === 3, "três desafios diferentes hoje: " + day.codes.join(", "));
  const hive = await p.$$eval(".hex", h => h.map(x => x.dataset.l).sort().join(""));
  ok(hive === [...day.codes[0]].sort().join(""), "colmeia mostra as letras do desafio Manhã");

  console.log("Regra e pontuação (FR-001, FR-005)");
  const found = () => p.$$eval("#words li", l => l.length).catch(() => 0);
  const pts = () => p.$eval("#pts", e => +e.textContent);
  const typeWord = async w => { await p.keyboard.type(w); await p.keyboard.press("Enter"); await p.waitForTimeout(450); };
  const w4 = day.words[0].find(w => w.length === 4), w6 = day.words[0].find(w => w.length >= 6 && w.length < 8 && new Set(w).size < 7);
  await typeWord(w4);
  ok((await found()) === 1 && (await pts()) === 1, `"${w4}" aceita e vale 1 ponto`);
  await typeWord(w4);
  ok((await found()) === 1, "palavra repetida não conta de novo");
  const outer = day.codes[0].slice(1, 5);
  await typeWord(outer.slice(0, 3));
  ok((await found()) === 1, "palavra com menos de 4 letras é recusada");
  const noCenter = day.words[0].length && [...day.codes[0].slice(1)].join("").slice(0, 4);
  await typeWord(noCenter);
  ok((await found()) === 1, "palavra sem a letra central é recusada");
  console.log("Validade estilo g1 (spec 002)");
  const rules = await p.evaluate(code => {
    const L = new Set(code), fits = w => w.length >= 4 && w.includes(code[0]) && [...w].every(c => L.has(c));
    const pick = t => Object.keys(REJ).find(w => REJ[w] === t && fits(w));
    return { overlap: WORDS.filter(w => REJ[w]).length, p: pick("p"), v: pick("v"), f: pick("f"),
      has: ["aluno", "aluna", "correr", "jogar", "laranja"].filter(w => WORDS.includes(w)).length,
      not: ["laranjas", "correu", "jogou", "casas", "eles"].filter(w => WORDS.includes(w)) };
  }, day.codes[0]);
  ok(rules.overlap === 0, "nenhuma palavra válida está marcada como recusada");
  ok(rules.has === 5, "aluno, aluna, correr, jogar e laranja valem");
  ok(rules.not.length === 0, "laranjas, correu, jogou, casas e eles não valem" + (rules.not.length ? ": " + rules.not : ""));
  for (const [t, msg] of [["p", "Plural não vale"], ["v", "Só verbos no infinitivo"], ["f", "Pronomes não valem"]]) {
    if (!rules[t]) continue;
    const n0 = await found();
    await p.keyboard.type(rules[t]); await p.keyboard.press("Enter");
    await p.waitForTimeout(80);
    const shown = await p.$eval("#toast span", e => e.textContent);
    await p.waitForTimeout(400);
    ok((await found()) === n0 && shown === msg, `"${rules[t]}" recusada com "${msg}"`);
  }
  const w8 = day.words[0].find(w => w.length >= 8 && new Set(w).size < 7);
  if (w8) {
    const before = await pts();
    await typeWord(w8);
    ok((await pts()) - before === w8.length + 3, `"${w8}" (${w8.length} letras) vale ${w8.length} + 3 de bônus de palavra longa`);
  }
  const pg8 = await p.evaluate(() => { const w = WORDS.find(w => w.length >= 8 && new Set(w).size === 7); return w; });
  ok(!!pg8, `pangrama longo existe na lista ("${pg8}" valeria ${pg8 && pg8.length} + 7 + 3)`);
  if (w6) {
    const before = await pts();
    await typeWord(w6);
    ok((await pts()) - before === w6.length, `"${w6}" vale ${w6.length} pontos`);
  }
  const accented = await p.evaluate(ws => ws.find(w => DISP[w] && w.length >= 4), day.words[0]);
  if (accented) {
    await typeWord(accented);
    const shown = await p.$$eval("#words li span", s => s.map(x => x.textContent));
    const disp = await p.evaluate(w => DISP[w], accented);
    ok(shown.includes(disp), `digitar "${accented}" aceita e mostra "${disp}"`);
  }
  console.log("Preposições, conjunções e palavras extras (spec 011)");
  const s11 = await p.evaluate(code => {
    const L = new Set(code), fits = w => w.length >= 4 && w.includes(code[0]) && [...w].every(c => L.has(c));
    const W = new Set(WORDS), X = new Set(EXTRA);
    return {
      func: ["para", "pelo", "porque", "quando", "embora", "sobre", "entre", "desde", "contra", "porem", "apos"].filter(w => !W.has(w)),
      pron: ["eles", "voce", "isso", "nosso", "comigo", "neste", "aquilo"].filter(w => W.has(w) || X.has(w)),
      semAviso: ["eles", "isso", "nosso"].filter(w => REJ[w] !== "f"),
      repetidas: EXTRA.filter(w => W.has(w) || REJ[w]).length, n: EXTRA.length,
      ex: EXTRA.filter(w => fits(w) && w.length >= 5 && new Set(w).size < 7).sort((a, b) => a.length - b.length || a.localeCompare(b))[0] || null,
    };
  }, day.codes[0]);
  ok(s11.func.length === 0, "preposições e conjunções valem (para, pelo, porque, quando, embora, sobre, após, porém…)" + (s11.func.length ? ": faltam " + s11.func : ""));
  ok(s11.pron.length === 0 && s11.semAviso.length === 0, "pronomes continuam de fora, com o aviso de pronome" + (s11.pron.length ? ": valem " + s11.pron : "") + (s11.semAviso.length ? "; sem aviso: " + s11.semAviso : ""));
  ok(s11.n > 3000 && s11.repetidas === 0, `${s11.n} palavras extras, nenhuma repetida da lista principal ou das recusadas`);
  {
    // listas de regressão: termos técnicos valem (na lista ou como extra) e nada de nao_deve_valer.txt virou extra
    const lerLista = nome => fs.readFileSync(path.join(__dirname, "listas", nome), "utf8").split("\n").filter(l => !l.startsWith("#")).join(" ").split(/\s+/)
      .map(w => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()).filter(w => w.length >= 4 && /^[a-z]+$/.test(w) && new Set(w).size <= 7);
    const fx = await p.evaluate(([tec, nao]) => {
      const W = new Set(WORDS), X = new Set(EXTRA), bit = c => 1 << (c.charCodeAt(0) - 97), mk = w => [...w].reduce((m, c) => m | bit(c), 0);
      const puz = DAYS.concat(LIVRE).map(c => [mk(c), bit(c[0])]), cabe = w => { const m = mk(w); return puz.some(([M, cb]) => (m & ~M) === 0 && (m & cb)); };
      const t = tec.filter(cabe);   // o jogo só leva as extras que cabem em algum desafio
      return { n: t.length, fora: t.filter(w => !W.has(w) && !X.has(w)), extra: t.filter(w => X.has(w)).length, nao: nao.filter(w => X.has(w)) };
    }, [lerLista("termos_tecnicos.txt"), lerLista("nao_deve_valer.txt")]);
    ok(fx.n > 50 && fx.fora.length === 0, `termos técnicos valem (${fx.n - fx.fora.length} de ${fx.n} que cabem em algum desafio, ${fx.extra} como extra)` + (fx.fora.length ? ": faltam " + fx.fora : ""));
    ok(fx.nao.length === 0, "nada de nao_deve_valer.txt virou palavra extra" + (fx.nao.length ? ": " + fx.nao : ""));
  }
  if (s11.ex) {
    const n0 = await found(), t0 = await p.$eval("#foundtitle", e => e.textContent), before = await pts();
    await p.keyboard.type(s11.ex); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    const shown = await p.$eval("#toast span", e => e.textContent);
    await p.waitForTimeout(400);
    const t1 = await p.$eval("#foundtitle", e => e.textContent), gain = (await pts()) - before;
    const expect = (s11.ex.length === 4 ? 1 : s11.ex.length) + (s11.ex.length >= 8 ? 3 : 0);
    ok(shown.startsWith("Palavra extra! +" + expect) && gain === expect, `extra "${s11.ex}" aceita ("${shown}") e soma ${gain} pontos`);
    // spec 018: a extra soma no contador de palavras (o "de M" é o tamanho do desafio e não muda)
    const cont = t => { const m = /^(\d+) de (\d+) palavras/.exec(t); return m ? [+m[1], +m[2]] : [NaN, NaN]; };
    const [c0, m0] = cont(t0), [c1, m1] = cont(t1);
    ok((await found()) === n0 + 1 && c1 === c0 + 1 && m1 === m0 && /\(1 extra\)/.test(t1), `extra soma no contador de palavras sem mudar o tamanho do desafio ("${t0}" → "${t1}")`);
    const aba = await p.$eval("#dailies button[aria-pressed=true] small", e => e.textContent), share = await (async () => { await p.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: t => { window.__copied = t; return Promise.resolve(); } } }); }); await p.click("#b-share"); await p.waitForTimeout(150); return p.evaluate(() => window.__copied || ""); })();
    ok(aba.endsWith(`${c1}/${m1}`) && share.includes(`${c1}/${m1} palavras (1 extra)`), `aba do desafio e resultado compartilhado também somam a extra ("${aba}"; "${share.split("\n")[2]}")`);
    ok(!(await p.$$eval(".sheet h2", h => h.some(x => /completa/i.test(x.textContent)))), "somar no contador não completa a colmeia");
    ok(await p.$eval("#words li.ex .tag", e => e.textContent).catch(() => "") === "extra", "palavra extra aparece marcada na lista (leitor de tela diz \"extra\")");
    await p.waitForTimeout(1000);   // o aviso de conquista ou nível da jogada anterior chega até 0,9 s depois e cobriria o "Já encontrada"
    await p.keyboard.type(s11.ex); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    const again = await p.$eval("#toast span", e => e.textContent);
    await p.waitForTimeout(400);
    ok(again === "Já encontrada" && (await found()) === n0 + 1, "a mesma palavra extra não conta de novo");
  } else ok(false, "nenhuma palavra extra cabe no desafio Manhã de hoje");
  const nManha = await found();
  await p.click("#dailies button:nth-child(2)");
  await p.waitForTimeout(200);
  ok((await found()) === 0, "desafio Tarde começa vazio");
  await p.click("#dailies button:nth-child(1)");
  await p.waitForTimeout(200);
  ok((await found()) === nManha, "voltar para Manhã mantém o progresso");
  await p.reload(); await p.waitForTimeout(300);
  ok((await found()) === nManha && await p.$$eval("#words li.ex", l => l.length) === 1, "progresso recuperado ao recarregar, com a palavra extra (SC-005)");

  console.log("Acessibilidade (spec 007)");
  ok(await p.evaluate(() => document.documentElement.lang) === "pt-BR", "página declara idioma pt-BR");
  await p.keyboard.press("Tab"); await p.focus("#m-livre"); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  ok(await p.$eval("#m-livre", e => e.getAttribute("aria-pressed")) === "true", "Enter com foco de teclado em Livre troca de modo");
  await p.focus("#m-diario"); await p.keyboard.press(" "); await p.waitForTimeout(250);
  ok(await p.$eval("#m-diario", e => e.getAttribute("aria-pressed")) === "true", "Espaço com foco de teclado em Diário troca de modo");
  await p.focus("#b-help"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const dlg = await p.evaluate(() => ({ open: !document.getElementById("overlay").hidden, inert: document.querySelector(".app").inert,
    name: (document.getElementById(document.getElementById("sheet").getAttribute("aria-labelledby")) || {}).textContent,
    inside: document.getElementById("sheet").contains(document.activeElement) }));
  ok(dlg.open && dlg.inert && dlg.inside, "ajuda abre pelo teclado, foco fica dentro e o jogo por trás fica inerte");
  ok(dlg.name === "Como jogar", `janela tem nome ("${dlg.name}")`);
  for (let i = 0; i < 6; i++) await p.keyboard.press("Tab");
  ok(await p.evaluate(() => document.getElementById("sheet").contains(document.activeElement) || document.activeElement === document.body), "Tab não sai da janela para o jogo");
  await p.keyboard.press("Escape"); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.activeElement.id === "b-help" && !document.querySelector(".app").inert), "fechar devolve o foco para o botão de ajuda");
  await p.focus(".hex.center"); await p.waitForTimeout(250);
  const ring = await p.$eval(".hex.center", e => getComputedStyle(e).backgroundColor);
  const plum = await p.evaluate(() => { const d = document.createElement("div"); d.style.color = "var(--plum)"; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  ok(ring === plum, "letra com foco de teclado muda de cor (foco visível)");
  await p.keyboard.press("Enter"); await p.waitForTimeout(80);
  const center = await p.$eval(".hex.center", e => e.dataset.l);
  ok(await p.$eval("#entrysr", e => e.textContent) === "Palavra: " + center.toUpperCase(), "Enter na letra com foco digita a letra e a palavra é anunciada");
  await p.keyboard.press("Backspace"); await p.click("#b-del", { force: true });
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.type(center.repeat(2)); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
  ok(await p.$eval("#toast", e => e.textContent) === (center + center).toUpperCase() + ": Muito curta", "aviso diz qual palavra foi recusada");
  await p.waitForTimeout(2000);
  ok(await p.$eval("#toast span", e => +getComputedStyle(e).opacity >= 0.6), "aviso continua visível depois de 2 segundos");
  await p.keyboard.type(center);
  ok(await p.$eval("#toast", e => e.textContent === ""), "aviso some quando a próxima palavra começa");
  await p.keyboard.press("Backspace");

  console.log("Enter depois de clicar (spec 013)");
  {
    // clicar ou tocar e depois usar o teclado: Enter envia a palavra e Espaço embaralha; só o foco que chegou pelo Tab aciona o botão
    const novo = async () => {
      const c = await browser.newContext({ viewport: { width: 1200, height: 900 } });
      await c.addInitScript(() => localStorage.setItem("colmeia:seenHelp", "true"));
      const pg = await c.newPage(); pg.on("pageerror", e => errors.push(e.message));
      await pg.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await pg.goto(url); await pg.waitForTimeout(300);
      return { c, pg };
    };
    const palavra = pg => pg.evaluate(() => { const c = document.querySelector("#hive .hex.center").dataset.l, L = new Set([...document.querySelectorAll("#hive .hex")].map(h => h.dataset.l));
      return WORDS.find(w => w.includes(c) && [...w].every(x => L.has(x)) && w.length >= 5); });
    const estado = pg => pg.evaluate(() => ({ n: document.querySelectorAll("#words li").length, entrada: document.getElementById("entry").textContent.trim(),
      janela: !document.getElementById("overlay").hidden, livre: document.getElementById("m-livre").getAttribute("aria-pressed") === "true" }));
    const digita = async (pg, w) => { await pg.keyboard.type(w); await pg.keyboard.press("Enter"); await pg.waitForTimeout(450); };
    let { c, pg } = await novo(), w = await palavra(pg);
    for (const l of w) await pg.click(`#hive .hex[data-l="${l}"]`);
    await pg.keyboard.press("Enter"); await pg.waitForTimeout(450);
    let e = await estado(pg);
    ok(e.n === 1 && e.entrada === "", `letras clicadas e Enter no teclado enviam "${w}" (sem repetir a última letra)` + (e.n !== 1 ? ": " + JSON.stringify(e) : ""));
    await pg.click(`#hive .hex[data-l="${w[0]}"]`); await pg.keyboard.press(" "); await pg.waitForTimeout(100);
    e = await estado(pg);
    ok(e.entrada.length === 1, "letra clicada e Espaço no teclado embaralham, sem repetir a letra" + (e.entrada.length !== 1 ? ` (entrada "${e.entrada}")` : ""));
    await c.close();
    ({ c, pg } = await novo());
    await pg.click("#m-livre"); await pg.waitForTimeout(200); w = await palavra(pg);
    await digita(pg, w); e = await estado(pg);
    ok(e.n === 1 && e.livre, `clicar em Livre, digitar e Enter envia a palavra` + (e.n !== 1 ? ": " + JSON.stringify(e) : ""));
    await c.close();
    ({ c, pg } = await novo());
    await pg.click("#m-relampago"); await pg.waitForTimeout(3500); w = await palavra(pg);
    await digita(pg, w); e = await estado(pg);
    ok(e.n === 1 && !e.janela, "clicar em Relâmpago, digitar e Enter envia a palavra (sem perguntar se quer abandonar)" + (e.n !== 1 || e.janela ? ": " + JSON.stringify(e) : ""));
    await c.close();
    ({ c, pg } = await novo());
    await pg.keyboard.press("Tab"); await pg.focus("#m-livre"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(250);
    const trocou = (await estado(pg)).livre; w = await palavra(pg);
    await digita(pg, w); e = await estado(pg);
    ok(trocou && e.n === 1 && e.livre, "só teclado: Tab e Enter trocam para Livre, e depois de digitar, Enter envia a palavra" + (!trocou || e.n !== 1 ? ": " + JSON.stringify({ trocou, ...e }) : ""));
    await c.close();
  }

  console.log("Toque rápido nas letras (spec 014)");
  ok(await p.$$eval("#hive .hex, #b-enter, #b-del, #b-shuffle", l => l.every(e => getComputedStyle(e).touchAction === "manipulation")),
    "letras e botões com touch-action: manipulation (toque duplo não espera nem dá zoom)");

  console.log("Acessibilidade, itens 7 a 14 (spec 015)");
  {
    const hoje = Math.round((new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) - new Date(2026, 9, 1)) / 864e5) + 1;
    const comuns = day.words[0].filter(w => new Set(w).size < 7), [wA, wB, wC] = comuns;
    // progresso de hoje (Manhã): uma palavra achada, a dica dela (já encontrada) e uma dica de outra palavra
    const semear = (extra = {}) => ({ "colmeia:seenHelp": "true", "colmeia:stats": JSON.stringify({ streak: 1, lastDay: 1, best: 10, pangs: 1, badges: ["pang"] }),
      ["colmeia:d" + hoje + "-0"]: JSON.stringify({ code: day.codes[0], found: [wA], clues: [wA, wB], hintsUsed: 2, ...extra }) });
    const abrir = async (scheme, viewport, store, relogio = false) => {
      const c = await browser.newContext({ viewport, colorScheme: scheme });
      await c.addInitScript(st => { for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); }, store);
      const pg = await c.newPage(); pg.on("pageerror", e => errors.push(e.message));
      if (relogio) await pg.clock.install();
      await pg.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await pg.goto(url); await pg.waitForTimeout(300);
      return { c, pg };
    };
    // spec 019: palavras do desafio + extras chegando ao total (N de N) completam o desafio, e o contador não passa disso
    {
      const L = day.words[0], M = L.length, code = day.codes[0];
      const exs = await p.evaluate(c => { const W = new Set(WORDS); return EXTRA.filter(w => w.length >= 4 && w.includes(c[0]) && [...w].every(ch => c.includes(ch)) && !W.has(w)).slice(0, 2); }, code);
      if (exs.length === 2 && M > 6) {
        const { c, pg } = await abrir("light", { width: 420, height: 800 }, { "colmeia:seenHelp": "true",
          ["colmeia:d" + hoje + "-0"]: JSON.stringify({ code, found: L.slice(0, M - 2), extra: [exs[0]], clues: [], hintsUsed: 0 }) });
        await pg.click("#dailies button:first-child"); await pg.waitForTimeout(200);
        const titulo = () => pg.$eval("#foundtitle", e => e.textContent), folha = () => pg.$$eval(".sheet h2", h => h.map(x => x.textContent).join("|"));
        const t0 = await titulo(), sem = !/completa/i.test(await folha());
        await pg.keyboard.type(exs[1]); await pg.keyboard.press("Enter"); await pg.waitForTimeout(1200);
        const t1 = await titulo(), f1 = await folha();
        ok(sem && t0.startsWith(`${M - 1} de ${M} palavras`) && t1.startsWith(`${M} de ${M} palavras (2 extras)`) && /completa/i.test(f1),
          `extras completam o desafio ao chegar a ${M} de ${M} ("${t0}" → "${t1}"; ${f1})`);
        await pg.keyboard.press("Escape"); await pg.waitForTimeout(150);
        await pg.keyboard.type(L[M - 2]); await pg.keyboard.press("Enter"); await pg.waitForTimeout(300);
        const t2 = await titulo(), aviso = await pg.$eval("#toast span", e => e.textContent).catch(() => "");
        ok(t2.startsWith(`${M} de ${M} palavras`) && /completo/i.test(aviso), `depois de completo o contador não passa de ${M} ("${t2}"; "${aviso}")`);
        await c.close();
      } else ok(true, "sem duas extras para o desafio de Manhã neste dia (teste do total pulado)");
    }
    // contraste entre uma propriedade de cor de um elemento e o fundo de outro (cores já resolvidas pelo navegador)
    const razao = (pg, sel, prop, fsel, fprop = "backgroundColor") => pg.evaluate(([sel, prop, fsel, fprop]) => {
      const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
      const a = lum(rgb(getComputedStyle(document.querySelector(sel))[prop])), b = lum(rgb(getComputedStyle(document.querySelector(fsel))[fprop]));
      return +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2);
    }, [sel, prop, fsel, fprop]);
    const celular = { width: 375, height: 740 };

    for (const scheme of ["light", "dark"]) {
      const nome = scheme === "dark" ? "escuro" : "claro";
      const { c, pg } = await abrir(scheme, celular, semear());
      // item 7: textos esmaecidos
      const parado = await razao(pg, "#combo", "color", "#combo"), op = await pg.$eval("#combo", e => getComputedStyle(e).opacity);
      ok(parado >= 4.5 && op === "1", `${nome}: "Combo: acerte em sequência" parado tem contraste ${parado}:1, sem opacidade (item 7)`);
      const dica = await razao(pg, "#clues li.done", "color", "#clues li.done");
      const dinfo = await pg.$eval("#clues li.done", e => ({ op: getComputedStyle(e).opacity, marca: getComputedStyle(e, "::before").content, risco: getComputedStyle(e.firstElementChild).textDecorationLine }));
      ok(dica >= 4.5 && dinfo.op === "1" && dinfo.marca.includes("✓") && dinfo.risco === "line-through", `${nome}: dica encontrada com contraste ${dica}:1, riscada e com ✓ (item 7)`);
      await pg.keyboard.type(wC); await pg.keyboard.press("Enter"); await pg.waitForTimeout(500);
      const vivo = await razao(pg, "#combo.live", "color", "#combo.live");
      ok(vivo >= 4.5, `${nome}: combo ativo com contraste ${vivo}:1 (item 7)`);
      // item 8: desafio selecionado; item 11: barra de nível
      const ativo = await razao(pg, '#dailies button[aria-pressed="true"]', "borderTopColor", '#dailies button[aria-pressed="true"]');
      ok(ativo >= 3, `${nome}: desafio selecionado com borda de contraste ${ativo}:1, mínimo 3 (item 8)`);
      const fill = await razao(pg, "#track .fill", "backgroundColor", ".card.o1");
      ok(fill >= 3, `${nome}: preenchimento da barra de nível com contraste ${fill}:1, mínimo 3 (item 11)`);
      // item 14: alvos de toque no celular
      const alvos = await pg.evaluate(() => [".modes button", "#dailies button", ".iconbtn", "#b-share", "#b-grid"].flatMap(s => [...document.querySelectorAll(s)].map(e => { const r = e.getBoundingClientRect(); return [s, Math.round(r.width), Math.round(r.height)]; })));
      const pequenos = alvos.filter(([, w, h]) => w < 44 || h < 44);
      ok(alvos.length >= 10 && !pequenos.length, `${nome}: abas, desafios, ícones e links com pelo menos 44×44 px no celular (item 14)` + (pequenos.length ? ": " + JSON.stringify(pequenos) : ""));
      await c.close();
    }

    {
      const { c, pg } = await abrir("light", celular, semear());
      // item 8: conquistas
      const emb = await pg.$$eval("#badges .badge", l => l.map(b => ({ got: b.classList.contains("got"), sr: (b.querySelector(".sr") || {}).textContent || "", marca: getComputedStyle(b, "::before").content })));
      ok(emb.length === 7 && emb.some(b => b.got) && emb.every(b => b.got ? /obtida/.test(b.sr) && !/não/.test(b.sr) && b.marca.includes("✓") : /não obtida/.test(b.sr)),
        "conquistas dizem \"obtida\" ou \"não obtida\" para o leitor, e as obtidas ganham ✓ (item 8)");
      // item 9: dicas e mapa
      const dicas = await pg.$$eval("#clues li", l => l.map(x => ({ escondido: x.firstElementChild.getAttribute("aria-hidden"), fala: x.querySelector(".sr").textContent })));
      const fala = w => `Começa com ${w.slice(0, 2).toUpperCase()}, ${w.length} letras`;
      ok(dicas.length === 2 && dicas.every(d => d.escondido === "true") && dicas[0].fala === fala(wA) + ", já encontrada" && dicas[1].fala === fala(wB),
        "dica é lida como \"Começa com XX, N letras\" e não como pontos" + (dicas.length ? ": " + JSON.stringify(dicas.map(d => d.fala)) : ""));
      await pg.click("#b-grid"); await pg.waitForTimeout(100);
      const mapa = await pg.$eval("#grid table", t => ({ cap: ((t.querySelector("caption") || {}).textContent || "").length, col: t.querySelectorAll('th[scope="col"]').length,
        linhas: [...t.querySelectorAll("tr")].slice(1).every(r => r.firstElementChild.tagName === "TH" && r.firstElementChild.getAttribute("scope") === "row"),
        total: [...t.querySelectorAll("th")].some(h => /Total/.test(h.textContent)),
        zeros: [...t.querySelectorAll("td")].filter(d => d.textContent.includes("–")).every(d => /nenhuma/.test(d.textContent) && d.querySelector('[aria-hidden="true"]')) }));
      ok(mapa.cap > 10 && mapa.col >= 3 && mapa.linhas && mapa.total && mapa.zeros, "mapa tem legenda, títulos de linha e coluna, \"Total\" no lugar de Σ e \"nenhuma\" no lugar de – (item 9)" + (mapa.col ? "" : ": " + JSON.stringify(mapa)));
      // item 10: região principal
      const reg = await pg.evaluate(() => ({ n: document.querySelectorAll("main").length, dentro: !!document.querySelector("main #hive") && !!document.querySelector("main #words"), canvas: document.getElementById("fx").getAttribute("aria-hidden") }));
      ok(reg.n === 1 && reg.dentro && reg.canvas === "true", "página tem uma região <main> com a colmeia e a lista, e o confete fica fora do leitor (item 10)");
      // item 11: barra de nível como progresso
      const lerBarra = () => pg.evaluate(() => { const t = document.getElementById("track"); return { papel: t.getAttribute("role"), nome: t.getAttribute("aria-label"), agora: +t.getAttribute("aria-valuenow"), max: +t.getAttribute("aria-valuemax"),
        texto: t.getAttribute("aria-valuetext"), pts: +document.getElementById("pts").textContent, nivel: document.getElementById("rankname").textContent }; });
      const b0 = await lerBarra();
      await pg.keyboard.type(wC); await pg.keyboard.press("Enter"); await pg.waitForTimeout(500);
      const b1 = await lerBarra();
      const textoOk = x => x.texto.startsWith(`${x.nivel}, ${x.pts} ${x.pts === 1 ? "ponto" : "pontos"}. `);
      ok(b0.papel === "progressbar" && b0.nome === "Nível" && b0.max > 0 && b0.agora === Math.min(b0.pts, b0.max) && textoOk(b0) && b1.pts > b0.pts && b1.agora === Math.min(b1.pts, b1.max) && textoOk(b1),
        "barra de nível é lida como progresso, com \"Nível, N pontos, faltam M para X\" atualizado a cada palavra (item 11)" + (textoOk(b1) ? "" : ": " + JSON.stringify([b0, b1])));
      // item 12: botão de som
      const som = async () => pg.$eval("#b-sound", e => ({ premido: e.getAttribute("aria-pressed"), riscado: e.classList.contains("off") && getComputedStyle(e, "::after").content !== "none", nome: e.getAttribute("aria-label") }));
      const s0 = await som(); await pg.click("#b-sound"); const s1 = await som(); await pg.click("#b-sound"); const s2 = await som();
      ok(s0.premido === "true" && !s0.riscado && s1.premido === "false" && s1.riscado && s2.premido === "true" && !s2.riscado && s0.nome === "Som" && s1.nome === "Som",
        "botão de som tem aria-pressed e ícone riscado quando desligado, não só opacidade (item 12)" + (s1.riscado ? "" : ": " + JSON.stringify([s0, s1, s2])));
      await c.close();
    }

    {
      // item 8 e item 15: depois de "Ver respostas", pangramas e palavras que faltaram falam e têm símbolo; a lista rola pelo teclado
      const { c, pg } = await abrir("light", celular, semear({ gaveUp: true }));
      const lista = await pg.$$eval("#words li", l => l.map(x => ({ pg: x.classList.contains("pg"), miss: x.classList.contains("miss"), sr: [...x.querySelectorAll(".sr")].map(s => s.textContent).join("|"), marca: getComputedStyle(x.firstElementChild, "::before").content })));
      const pgs = lista.filter(x => x.pg), faltam = lista.filter(x => x.miss);
      ok(pgs.length > 0 && pgs.every(x => /pangrama/.test(x.sr) && x.marca.includes("★")) && faltam.length > 0 && faltam.every(x => /não encontrada/.test(x.sr)),
        "pangramas ganham ★ e \"pangrama\", e palavras que faltaram dizem \"não encontrada\" (item 8)");
      const rol = await pg.$eval("#wordsbox", e => ({ tab: e.tabIndex, vertical: e.scrollHeight > e.clientHeight, lateral: e.scrollWidth > e.clientWidth + 1, nome: e.getAttribute("aria-labelledby") }));
      await pg.focus("#wordsbox"); await pg.keyboard.press("PageDown"); await pg.waitForTimeout(200);
      const dep = await pg.$eval("#wordsbox", e => ({ topo: e.scrollTop, contorno: getComputedStyle(e).outlineStyle }));
      ok(rol.tab === 0 && rol.vertical && !rol.lateral && rol.nome === "foundtitle" && dep.topo > 0 && dep.contorno !== "none",
        "lista de palavras rola na vertical (sem colunas escondidas à direita) e pelo teclado, com foco visível (itens 15 e 16, achados pelo axe-core)" + (dep.topo > 0 && !rol.lateral ? "" : ": " + JSON.stringify([rol, dep])));
      await c.close();
    }

    {
      // item 16: no computador a lista também rola na vertical; palavra nova fora da área visível aparece sozinha
      const todas = day.words[0], ultima = todas[todas.length - 1];
      const { c, pg } = await abrir("light", { width: 1200, height: 900 }, semear({ found: todas.slice(0, -1), clues: [] }));
      const rol = await pg.$eval("#wordsbox", e => ({ vertical: e.scrollHeight > e.clientHeight, lateral: e.scrollWidth > e.clientWidth + 1 }));
      await pg.keyboard.type(ultima); await pg.keyboard.press("Enter"); await pg.waitForTimeout(500);
      const nova = await pg.evaluate(() => { const b = document.getElementById("wordsbox"), li = document.querySelector("#words li.new"); if (!li) return null;
        const bb = b.getBoundingClientRect(), r = li.getBoundingClientRect(); return { dentro: r.top >= bb.top - 1 && r.bottom <= bb.bottom + 1, topo: b.scrollTop }; });
      ok(rol.vertical && !rol.lateral && nova && nova.dentro, `computador: lista rola na vertical e a palavra nova ("${ultima}") fica visível sem rolar à mão (item 16)` + (nova && nova.dentro ? "" : ": " + JSON.stringify([rol, nova])));
      await c.close();
    }

    {
      // item 13: relógio do Relâmpago anunciado aos 30 s e aos 10 s (relógio de mentira do Playwright)
      const { c, pg } = await abrir("light", { width: 1200, height: 900 }, { "colmeia:seenHelp": "true" }, true);
      const lido = () => pg.$eval("#timesr", e => ({ texto: e.textContent, vivo: e.getAttribute("aria-live"), papel: e.getAttribute("role") }));
      await pg.click("#m-relampago"); await pg.clock.runFor(1000);
      const t1 = await lido(); await pg.clock.runFor(40000);
      const t41 = await lido(); await pg.clock.runFor(6000);
      const t47 = await lido(); await pg.clock.runFor(20000);
      const t67 = await lido();
      ok(t1.texto === "" && t41.texto === "" && t47.texto === "Faltam 30 segundos" && t67.texto === "Faltam 10 segundos" && t47.vivo === "polite" && t47.papel === "status",
        "Relâmpago anuncia \"Faltam 30 segundos\" e \"Faltam 10 segundos\" numa região educada (item 13)" + (t47.texto ? "" : ": " + JSON.stringify([t1, t41, t47, t67])));
      await c.close();
    }
  }

  console.log("Compartilhar, Livre e sugestão (spec 008)");
  const hiveSet = () => p.$$eval(".hex", h => h.map(x => x.dataset.l).sort().join(""));
  const hiveCode = () => p.evaluate(() => { const c = document.querySelector(".hex.center").dataset.l;
    return c + [...document.querySelectorAll(".hex:not(.center)")].map(x => x.dataset.l).sort().join(""); });
  await p.evaluate(() => { window.__copied = null;
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: t => { window.__copied = t; return Promise.resolve(); } } }); });
  const code0 = await hiveCode();
  await p.click("#b-share"); await p.waitForTimeout(150);
  const shared = await p.evaluate(() => window.__copied || "");
  ok(shared.includes("yago-ananias.github.io/colmeia/?c=" + code0) && shared.includes("Manhã"), "Compartilhar copia o resultado com link para o mesmo desafio");
  ok([...(shared.split("\n")[1] || "")].filter(ch => ["🟨", "⬜", "🍯"].includes(ch)).length === 7, "resultado tem a grade de 7 casas do nível: " + (shared.split("\n")[1] || ""));
  const daySets = await p.evaluate(() => DAYS.map(c => [...c].sort().join("")));
  const isDaily = new Set(daySets);
  await p.click("#m-livre"); await p.waitForTimeout(200);
  const seenSets = [await hiveSet()];
  for (let i = 0; i < 25; i++) { await p.click("#b-new"); await p.waitForTimeout(40); seenSets.push(await hiveSet()); }
  ok(seenSets.every(s => !isDaily.has(s)), "Livre nunca sorteia as letras de um diário (26 desafios seguidos)");
  ok(new Set(seenSets).size === seenSets.length, "Livre não repete conjunto de letras já jogado");
  await p.goto(url + "?c=" + day.codes[1]); await p.waitForTimeout(300);
  ok(await p.$eval("#m-diario", e => e.getAttribute("aria-pressed")) === "true" && await p.$eval("#dailies button:nth-child(2)", e => e.getAttribute("aria-pressed")) === "true",
    "link de um desafio de hoje abre o Diário no desafio certo (Tarde)");
  const lc = await p.evaluate(() => LIVRE[7]);
  await p.goto(url + "?c=" + lc); await p.waitForTimeout(300);
  ok(await p.$eval("#m-livre", e => e.getAttribute("aria-pressed")) === "true" && (await hiveCode()) === lc, "link de outro desafio abre no Livre com as mesmas letras e a mesma central");
  await p.goto(url + "?c=" + lc + "&m=relampago&p=95"); await p.waitForTimeout(300);
  const rl = await p.evaluate(() => ({ mode: document.getElementById("m-relampago").getAttribute("aria-pressed"),
    sheet: !document.getElementById("overlay").hidden && document.getElementById("sheet").textContent }));
  ok(rl.mode === "true" && !!rl.sheet && rl.sheet.includes("95 pontos") && (await hiveCode()) === lc, "link do Relâmpago abre a partida com as letras e os pontos a bater");
  const clock0 = await p.$eval("#clock", e => e.textContent); await p.waitForTimeout(1300);
  ok(await p.$eval("#clock", e => e.textContent) === clock0, "relógio só começa quando a janela do desafio fecha");
  await p.goto(url + "?c=zzzzzzz"); await p.waitForTimeout(300);
  ok(await p.$eval("#m-diario", e => e.getAttribute("aria-pressed")) === "true", "link inválido abre o jogo normalmente");
  const cen = await p.$eval(".hex.center", e => e.dataset.l), bogus = cen.repeat(5);
  await p.keyboard.type(bogus); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  ok(await p.$eval("#toast .sug", e => e.textContent).catch(() => null) === "Sugerir", "palavra fora da lista mostra o botão Sugerir");
  await p.click("#toast .sug"); await p.waitForTimeout(100);
  const href = await p.$eval("#sheet a[data-act=suggest]", a => a.href).catch(() => "");
  ok(href.startsWith("https://github.com/yago-ananias/colmeia/issues/new?title=") && decodeURIComponent(href).includes("Sugestão de palavra: " + bogus),
    "Sugerir abre uma sugestão pronta no GitHub com a palavra");
  await p.$eval("#sheet a[data-act=suggest]", a => a.addEventListener("click", e => e.preventDefault()));
  await p.click("#sheet a[data-act=suggest]"); await p.waitForTimeout(100);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.type(bogus); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  ok(await p.$eval("#toast .sug", e => e.textContent).catch(() => null) === "Já sugerida", "a mesma palavra aparece como já sugerida");
  await p.keyboard.type(cen + cen); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  ok(!(await p.$("#toast .sug")), "palavra curta não mostra Sugerir");

  console.log("Tema (FR-004)");
  const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const lightBg = await bg();
  await p.emulateMedia({ colorScheme: "dark" });
  const darkBg = await bg();
  ok(lightBg !== darkBg, `segue o tema do aparelho (${lightBg} → ${darkBg})`);
  // spec 005 US1 / spec 016: a assinatura do cabeçalho troca de versão com o tema (só uma visível, com tamanho e texto alternativo)
  const logo = () => p.evaluate(() => {
    const v = c => { const e = document.querySelector(".brand ." + c); return !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 0 && !!e.alt; };
    return { claro: v("lg-l"), escuro: v("lg-d") };
  });
  const logoEscuro = await logo();
  ok(!logoEscuro.claro && logoEscuro.escuro, `tema escuro mostra só a assinatura escura do cabeçalho (${JSON.stringify(logoEscuro)})`);
  await p.click("#b-theme");
  ok((await p.evaluate(() => document.documentElement.dataset.theme)) === "light", "botão troca para claro mesmo com aparelho escuro");
  const logoClaro = await logo();
  ok(logoClaro.claro && !logoClaro.escuro, `tema claro mostra só a assinatura clara do cabeçalho (${JSON.stringify(logoClaro)})`);
  await p.reload(); await p.waitForTimeout(300);
  ok((await bg()) === lightBg, "escolha de tema salva após recarregar");
  await p.click("#b-theme");

  console.log("Relâmpago (FR-007)");
  await p.click("#m-relampago");
  await p.waitForTimeout(600);
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  const c1 = await p.$eval("#clock", e => e.textContent);
  await p.waitForTimeout(2200);
  const c2 = await p.$eval("#clock", e => e.textContent);
  ok(c1 === c2, `relógio parado com a aba oculta (${c1} → ${c2})`);
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForTimeout(1300);
  const c3 = await p.$eval("#clock", e => e.textContent);
  ok(c3 !== c2, `relógio volta a correr (${c2} → ${c3})`);

  console.log("Relâmpago: pausa na ajuda e confirmação (spec 004)");
  await p.click("#m-relampago"); await p.waitForTimeout(400);
  await p.click("#b-help");
  const h1 = await p.$eval("#clock", e => e.textContent);
  await p.waitForTimeout(2200);
  const h2 = await p.$eval("#clock", e => e.textContent);
  ok(h1 === h2, `relógio parado com a ajuda aberta (${h1} → ${h2})`);
  await p.keyboard.press("Escape"); await p.waitForTimeout(3500);
  await p.click("#m-diario"); await p.waitForTimeout(200);
  ok(await p.$eval("#overlay", e => !e.hidden && e.textContent.includes("Abandonar")), "trocar de modo no meio da partida pede confirmação");
  await p.click('#sheet button[data-act="close"]'); await p.waitForTimeout(200);
  ok(await p.$eval("#m-relampago", e => e.getAttribute("aria-pressed") === "true"), "\"Continuar jogando\" mantém a partida");
  await p.click("#m-diario"); await p.click('#sheet button[data-act="leave"]'); await p.waitForTimeout(200);
  ok(await p.$eval("#m-diario", e => e.getAttribute("aria-pressed") === "true"), "\"Abandonar\" vai para o modo escolhido");

  console.log("Celular 375×740 (spec 004)");
  for (const scheme of ["light", "dark"]) {
    const m = await browser.newPage({ viewport: { width: 375, height: 740 }, colorScheme: scheme });
    await m.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await m.goto(url); await m.waitForTimeout(200); await m.keyboard.press("Escape"); await m.waitForTimeout(100);
    const box = await m.evaluate(() => ({ enter: document.getElementById("b-enter").getBoundingClientRect().bottom, hive: document.getElementById("hive").getBoundingClientRect().bottom }));
    ok(box.enter <= 740 && box.hive <= 740, `colmeia e botões visíveis sem rolar (${scheme === "dark" ? "escuro" : "claro"}; Enviar termina em ${Math.round(box.enter)}px)`);
    await m.close();
  }

  console.log("Layout (SC-004)");
  for (const [w, scheme] of [[360, "light"], [360, "dark"], [1440, "light"], [1440, "dark"]]) {
    const q = await browser.newPage({ viewport: { width: w, height: 800 }, colorScheme: scheme });
    await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await q.goto(url); await q.waitForTimeout(200);
    const sw = await q.evaluate(() => document.documentElement.scrollWidth);
    ok(sw <= w, `${w}px ${scheme === "dark" ? "escuro" : "claro"}: sem rolagem lateral (${sw}px)`);
    await q.close();
  }

  console.log("Pacote da revisão de 29/12 (spec 020)");
  {
    const dia = Math.round((new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) - new Date(2026, 9, 1)) / 864e5) + 1;
    // o mesmo navegador (contexto) com uma ou mais abas; store entra só na primeira abertura
    const nav = async (store = {}, opts = {}) => {
      const c = await browser.newContext({ viewport: { width: 1200, height: 900 }, ...opts });
      const s = await c.newPage(); await s.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await s.goto(url); await s.evaluate(st => { localStorage.clear(); localStorage.setItem("colmeia:seenHelp", "true"); for (const [k, v] of Object.entries(st)) localStorage.setItem("colmeia:" + k, JSON.stringify(v)); }, store);
      await s.close();
      const aba = async () => { const q = await c.newPage(); q.on("pageerror", e => errors.push(e.message)); await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await q.goto(url); await q.waitForTimeout(150); return q; };
      return { c, aba };
    };
    const joga = async (q, ws) => { for (const w of ws) { await q.keyboard.type(w); await q.keyboard.press("Enter"); } await q.waitForTimeout(80); };
    const salvo = (q, k) => q.evaluate(k => JSON.parse(localStorage.getItem("colmeia:" + k)), k);
    const titulo = q => q.$eval("#foundtitle", e => e.textContent);
    const ativo = q => q.evaluate(() => (document.querySelector('#dailies button[aria-pressed="true"] b') || document.querySelector('.modes button[aria-pressed="true"]')).textContent);
    const cod = [0, 1, 2].map(k => day.codes[k]), W = day.words;

    // palavras
    const val = await p.evaluate(() => { const n = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); const L = new Set(WORDS), E = new Set(EXTRA);
      return { faltam: "outono taça coelho romã lava fofoca tosse chama toca vale tira gosto seis treze vinte oitenta noventa".split(" ").filter(w => !L.has(n(w))), sobram: "floor madagascar roadie andrei aluguer lesoto mossoro faustao tiatira pissa".split(" ").filter(w => L.has(w) || E.has(w)), roma: DISP.roma }; });
    ok(!val.faltam.length, "palavras comuns que eram recusadas valem (outono, taça, coelho, tosse, chama, seis, vinte...)" + (val.faltam.length ? ": faltam " + val.faltam : ""));
    ok(!val.sobram.length, "floor, Madagascar, roadie, Lesoto e outras saíram da lista e das extras" + (val.sobram.length ? ": sobram " + val.sobram : ""));
    ok(val.roma === "romã", "romã aparece com acento");

    // celular baixo: Enviar visível sem rolar, no começo do desafio e no nível mais alto
    for (const [w, h] of [[390, 664], [375, 667], [360, 640]]) for (const cheio of [false, true]) {
      const t = await nav(cheio ? { ["d" + dia + "-0"]: { code: cod[0], found: W[0].slice(0, W[0].length - 1), extra: [], bonus: 99, clues: [], hintsUsed: 0, gaveUp: false } } : {}, { viewport: { width: w, height: h } });
      const q = await t.aba(), b = await q.$eval("#b-enter", e => Math.round(e.getBoundingClientRect().bottom)), sw = await q.evaluate(() => document.documentElement.scrollWidth);
      ok(b <= h && sw <= w, `${w}×${h}${cheio ? " no nível mais alto" : ""}: Enviar visível sem rolar (termina em ${b}px)`);
      // letra mais larga (fonte reserva do aparelho): a linha do nível quebra em duas
      const b2 = await q.evaluate(() => { document.querySelector("#ranksub").innerHTML = "Dia 120 · Manhã<br>Faltam 123 pts para Exploradora"; return Math.round(document.querySelector("#b-enter").getBoundingClientRect().bottom); });
      ok(b2 <= h, `${w}×${h}${cheio ? " no nível mais alto" : ""}, linha do nível em duas: Enviar visível (termina em ${b2}px)`);
      await t.c.close();
    }

    // duas abas no mesmo desafio: nada se perde
    let t = await nav({ stats: { streak: 5, lastDay: dia - 2, best: 50, pangs: 2, badges: ["pang"] } });
    let a = await t.aba(), b = await t.aba();
    await joga(a, W[0].slice(0, 4)); await joga(b, W[0].slice(4, 5));
    let sv = await salvo(a, "d" + dia + "-0");
    ok(W[0].slice(0, 5).every(w => sv.found.includes(w)), `duas abas: 4 palavras numa e 1 na outra ficam as 5 salvas (${sv.found.length})`);
    ok((await titulo(a)).startsWith("5 de"), "a outra aba mostra as palavras na hora");
    await t.c.close();
    // sem o aviso entre abas (aba congelada no celular), a jogada relê o que está salvo antes de gravar
    t = await nav({ stats: { streak: 5, lastDay: dia - 2, best: 50, pangs: 2, badges: ["pang"] } });
    a = await t.aba(); await a.evaluate(() => addEventListener("storage", e => e.stopImmediatePropagation(), true));
    b = await t.aba();
    await a.evaluate(() => { window.__antes = document.getElementById("foundtitle").textContent; });
    await b.evaluate(([k, v, s]) => { localStorage.setItem(k, v); localStorage.setItem("colmeia:stats", s); }, ["colmeia:d" + dia + "-0", JSON.stringify({ code: cod[0], found: W[0].slice(0, 4), extra: [], bonus: 7, clues: [], hintsUsed: 1, gaveUp: false }), JSON.stringify({ streak: 6, lastDay: dia - 1, best: 300, pangs: 9, badges: ["pang", "rainha"] })]);
    await joga(a, W[0].slice(4, 5));
    sv = await salvo(a, "d" + dia + "-0"); let st = await salvo(a, "stats");
    ok(sv.found.length === 5 && sv.hintsUsed === 1 && sv.bonus >= 7, `aba antiga junta o salvo antes de gravar (${sv.found.length} palavras, ${sv.hintsUsed} dica)`);
    ok(st.streak === 7 && st.lastDay === dia, `aba antiga continua a sequência de dias (${st.streak})`);
    ok(st.best === 300 && st.pangs >= 9 && st.badges.includes("rainha"), "aba antiga não apaga recorde, pangramas nem conquistas da outra");
    await t.c.close();
    // respostas vistas numa aba valem na outra
    t = await nav(); a = await t.aba(); b = await t.aba();
    await joga(a, W[0].slice(0, 1)); await b.click("#b-giveup"); await b.click('#sheet [data-act="reveal"]'); await joga(a, W[0].slice(1, 2));
    sv = await salvo(a, "d" + dia + "-0");
    ok(sv.gaveUp && sv.found.length === 1, "respostas vistas numa aba encerram o desafio na outra");
    await t.c.close();

    // abre onde a pessoa parou
    t = await nav(); a = await t.aba();
    ok(await ativo(a) === "Manhã", "primeira visita abre na Manhã");
    await a.click("#dailies button:nth-child(3)"); await a.reload(); await a.waitForTimeout(150);
    ok(await ativo(a) === "Noite", "recarregar na Noite volta para a Noite");
    await a.click("#m-relampago"); await a.reload(); await a.waitForTimeout(150);
    ok(await ativo(a) === "Noite", "depois do Relâmpago, abre no último desafio do dia");
    await a.click("#m-livre"); await a.waitForTimeout(100);
    const lc = await a.$eval(".hex.center", h => h.dataset.l), lw = await a.evaluate(() => { const L = new Set([...document.querySelectorAll(".hex")].map(h => h.dataset.l)), c = document.querySelector(".hex.center").dataset.l; return WORDS.find(w => w.includes(c) && [...w].every(x => L.has(x))); });
    await joga(a, [lw]); await a.reload(); await a.waitForTimeout(150);
    ok(await ativo(a) === "Livre" && await a.$eval(".hex.center", h => h.dataset.l) === lc && (await titulo(a)).startsWith("1 de"), "Livre com palavras achadas reabre no mesmo desafio");
    await a.click("#m-diario"); ok(await ativo(a) === "Noite", "do Livre, Diário volta para a Noite");
    await t.c.close();
    t = await nav({ ultimo: { modo: "diario", dia: dia - 1, k: 2 } }); a = await t.aba();
    ok(await ativo(a) === "Manhã", "dia novo abre na Manhã");
    await t.c.close();

    // terminou a Manhã: a janela leva para a Tarde, e recarregar também
    const quase = ws => ({ found: ws.slice(0, -1), extra: [], bonus: 0, clues: [], hintsUsed: 0, gaveUp: false });
    t = await nav({ ["d" + dia + "-0"]: { code: cod[0], ...quase(W[0]) } }); a = await t.aba();
    await joga(a, W[0].slice(-1)); await a.waitForTimeout(1100);
    ok(/Ir para a Tarde/.test(await a.$eval("#sheet", e => e.textContent)), "ao completar a Manhã, a janela oferece a Tarde");
    await a.click('#sheet [data-act="next"]'); ok(await ativo(a) === "Tarde", "\"Ir para a Tarde\" abre a Tarde");
    await a.click("#dailies button:nth-child(1)"); await a.reload(); await a.waitForTimeout(150);
    ok(await ativo(a) === "Tarde", "com a Manhã completa, recarregar abre no próximo que falta");
    await t.c.close();
    const fim = k => ({ code: cod[k], found: [], extra: [], bonus: 0, clues: [], hintsUsed: 0, gaveUp: true });
    t = await nav({ ["d" + dia + "-0"]: { code: cod[0], ...quase(W[0]) }, ["d" + dia + "-1"]: fim(1), ["d" + dia + "-2"]: fim(2) }); a = await t.aba();
    await joga(a, W[0].slice(-1)); await a.waitForTimeout(1100);
    ok(!(await a.$('#sheet [data-act="next"]')) && !!(await a.$('#sheet [data-act="close"]')), "com os três terminados, a janela só tem Fechar");
    await a.keyboard.press("Escape"); await a.reload(); await a.waitForTimeout(150);
    ok(await ativo(a) === "Manhã", "com os três terminados, abre no último usado");
    await t.c.close();
    // dado com defeito
    t = await nav({ ultimo: { modo: "diario", dia, k: 9 } }); a = await t.aba();
    ok(await ativo(a) === "Manhã" && (await a.$$(".hex")).length === 7, "\"onde parou\" com defeito: abre na Manhã");
    await t.c.close();
  }

  console.log("Meia-noite e fim do desafio (spec 022)");
  {
    // relógio de mentira: 28/12/2026, na hora pedida
    const abre = async (hora, opts = {}) => {
      const c = await browser.newContext({ viewport: { width: 1200, height: 900 }, ...opts });
      const q = await c.newPage(); q.on("pageerror", e => errors.push(e.message)); await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await q.clock.install({ time: new Date(2026, 11, 28, ...hora) });
      await q.addInitScript(() => localStorage.setItem("colmeia:seenHelp", "true"));
      await q.goto(url); await q.clock.runFor(200); return { c, q };
    };
    const D = 89;   // dia 1 = 01/10/2026, então 28/12 = dia 89
    const letras = q => q.$$eval(".hex", h => h.map(x => x.dataset.l).join(""));
    const palavras = q => q.evaluate(() => { const L = new Set([...document.querySelectorAll(".hex")].map(h => h.dataset.l)), c = document.querySelector(".hex.center").dataset.l, cabe = w => w.includes(c) && [...w].every(x => L.has(x)); return { W: WORDS.filter(cabe), E: EXTRA.filter(cabe) }; });
    const joga = async (q, ws) => { for (const w of ws) { await q.keyboard.type(w); await q.keyboard.press("Enter"); } await q.clock.runFor(100); };
    const texto = (q, s) => q.$eval(s, e => e.textContent), linha = q => texto(q, "#ranksub");
    const salvo = (q, k) => q.evaluate(k => JSON.parse(localStorage.getItem("colmeia:" + k)), k);
    const copia = q => q.evaluate(() => { navigator.clipboard.writeText = async t => { window.__txt = t; }; });

    // no meio da Noite, o dia vira: o desafio continua e a palavra digitada fica
    let { c, q } = await abre([23, 58]);
    await q.click("#dailies button:nth-child(3)"); let P = await palavras(q); const antes = await letras(q);
    await joga(q, P.W.slice(0, 2)); await q.keyboard.type(P.W[2].slice(0, 3)); await q.clock.runFor(150e3);
    ok((await linha(q)).startsWith(`Dia ${D} · Noite`) && await letras(q) === antes && await texto(q, "#entry") === P.W[2].slice(0, 3), "meia-noite no meio da Noite: o desafio e a palavra digitada continuam");
    ok(/Noite de ontem/.test(await texto(q, "#dailies")) && /Ir para hoje/.test(await texto(q, "#dailies")), `o topo diz de que dia é e leva aos de hoje (${await texto(q, "#dailies")})`);
    await q.keyboard.type(P.W[2].slice(3)); await q.keyboard.press("Enter"); await q.clock.runFor(100);
    ok((await salvo(q, "d" + D + "-2")).found.length === 3 && !(await salvo(q, "d" + (D + 1) + "-2")), "palavra achada depois da meia-noite vai para o desafio de ontem");
    await copia(q); await q.click("#b-share"); await q.clock.runFor(100);
    ok(/28\/12 · Noite/.test(await q.evaluate(() => window.__txt)), "o resultado compartilhado leva a data do desafio (28/12)");
    await q.click("#dailies button");
    ok((await linha(q)).startsWith(`Dia ${D + 1} · Manhã`) && (await q.$$("#dailies button")).length === 3, "\"Ir para hoje\" abre a Manhã do dia novo");
    await c.close();

    // parada há mais de 30 minutos, ou sem nada feito: abre os de hoje
    ({ c, q } = await abre([23, 20])); P = await palavras(q); await joga(q, P.W.slice(0, 2)); await q.clock.runFor(45 * 60e3);
    ok((await linha(q)).startsWith(`Dia ${D + 1} · Manhã`), "sem jogar há mais de 30 minutos, o dia novo abre sozinho");
    await c.close();
    ({ c, q } = await abre([23, 59])); await q.click("#dailies button:nth-child(2)"); await q.clock.runFor(95e3);
    ok((await linha(q)).startsWith(`Dia ${D + 1} · Manhã`), "desafio sem nenhuma jogada: o dia novo abre sozinho");
    await c.close();
    ({ c, q } = await abre([23, 58])); await q.click("#dailies button:nth-child(3)"); await q.click("#m-livre"); await q.clock.runFor(180e3); await q.click("#m-diario");
    ok((await linha(q)).startsWith(`Dia ${D + 1} · Manhã`), "do Livre, depois da meia-noite, o Diário abre na Manhã");
    await c.close();

    // janela aberta na virada: nada troca por baixo dela
    ({ c, q } = await abre([23, 20])); P = await palavras(q); await joga(q, P.W.slice(0, 2)); await q.click("#b-giveup"); await q.clock.runFor(45 * 60e3);
    ok((await linha(q)).startsWith(`Dia ${D} · Manhã`), "com \"Ver respostas\" aberta, o desafio não troca");
    await q.click('#sheet [data-act="reveal"]'); await q.clock.runFor(100);
    ok((await salvo(q, "d" + D + "-0")).gaveUp && !(await salvo(q, "d" + (D + 1) + "-0")), "confirmar mostra as respostas do desafio de ontem, não do novo");
    await c.close();
    ({ c, q } = await abre([23, 20])); P = await palavras(q); await joga(q, P.W.slice(0, 2)); await q.click("#b-help"); await q.clock.runFor(45 * 60e3); await q.keyboard.press("Escape"); await q.clock.runFor(100);
    ok((await linha(q)).startsWith(`Dia ${D + 1} · Manhã`), "ao fechar a janela, o dia novo abre na hora");
    await c.close();

    // completar com extras: dica desligada, palavras que faltaram na lista, sem contar como respostas vistas
    ({ c, q } = await abre([12, 0], { viewport: { width: 390, height: 664 } })); P = await palavras(q); const M = P.W.length, nE = Math.min(P.E.length, 5);
    await q.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), ["colmeia:d" + D + "-0", { found: P.W.slice(0, M - nE), extra: P.E.slice(0, nE - 1), bonus: 0, clues: [], hintsUsed: 1, gaveUp: false }]);
    await q.reload(); await q.clock.runFor(200);
    ok(!(await q.$eval("#b-hint", b => b.disabled)) && await q.$eval("#wordsmiss", e => e.hidden) && !(await q.$$("#words li.miss")).length, `falta 1 (${await texto(q, "#foundtitle")}): dica ligada e nada revelado`);
    await joga(q, P.E.slice(nE - 1, nE)); await q.clock.runFor(1100);
    const f = await texto(q, "#sheet");
    ok(/Colmeia completa/.test(f) && f.includes(`As ${nE} palavras do desafio que faltaram estão na lista`), `a janela avisa quantas palavras faltaram (${nE})`);
    ok((await q.$$("#words li.miss")).length === nE && await q.$$eval("#words li", (l, n) => l.slice(0, n).every(x => x.classList.contains("miss")), nE) && await q.$eval("#wordsbox", e => e.scrollTop) === 0 && (await texto(q, "#wordsmiss")).includes(`as ${nE} palavras`), "a lista mostra primeiro, em itálico, as palavras que faltaram, com legenda");
    ok(await q.$eval("#b-hint", b => b.disabled) && await q.$eval("#b-giveup", b => b.disabled) && /Desafio completo/.test(await texto(q, "#hintsub")), "dica e \"Ver respostas\" desligadas");
    ok(/Desafio completo/.test(await linha(q)) && !/Máximo/.test(await linha(q)), `a linha do nível não fala mais em máximo (${await linha(q)})`);
    ok((await salvo(q, "d" + D + "-0")).gaveUp === false, "completar não conta como respostas vistas");
    // compartilhar na janela: copia, e a janela continua aberta
    await q.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true })); await copia(q);
    const b = await q.$$eval("#sheet .btn", l => l.map(x => x.textContent).join(", "));
    ok(b === "Ir para a Tarde, Compartilhar, Fechar", `botões da janela: ${b}`);
    ok(await q.evaluate(() => { const s = document.querySelector("#sheet"); return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), "a janela com três botões cabe no celular");
    await q.click('#sheet [data-act="share"]'); await q.clock.runFor(100);
    const tx = await q.evaluate(() => window.__txt);
    ok(/🍯/.test(tx) && !/respostas vistas/.test(tx) && /Copiado!/.test(await texto(q, "#sheet")) && !(await q.$eval("#overlay", e => e.hidden)), "Compartilhar na janela copia o resultado completo e deixa a janela aberta");
    await q.click('#sheet [data-act="next"]');
    ok((await linha(q)).startsWith(`Dia ${D} · Tarde`), "depois de compartilhar, \"Ir para a Tarde\" funciona");
    await c.close();

    // celular baixo com o aviso do dia: Enviar continua visível
    ({ c, q } = await abre([23, 58], { viewport: { width: 360, height: 640 } })); P = await palavras(q); await joga(q, P.W.slice(0, 2)); await q.clock.runFor(150e3);
    const fundo = await q.$eval("#b-enter", e => Math.round(e.getBoundingClientRect().bottom));
    ok(/de ontem/.test(await texto(q, "#dailies")) && fundo <= 640 && await q.evaluate(() => document.documentElement.scrollWidth) <= 360, `360×640 com o aviso do dia: Enviar visível (termina em ${fundo}px)`);
    await c.close();
  }

  console.log("Métricas de uso (spec 009)");
  {
    // versão do site: com a tag do Umami (aqui um script vazio) e um umami.track de mentira que só anota
    const siteFile = path.join(os.tmpdir(), "colmeia-test-site.html");
    fs.writeFileSync(siteFile, '<!doctype html><html><head><meta charset="utf-8"><script defer src="data:text/javascript," data-website-id="teste"></script></head><body>' + page + "</body></html>");
    const mctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, colorScheme: "dark" });
    await mctx.addInitScript(() => { window.__ev = []; window.umami = { track: (n, d) => window.__ev.push([n, d]) }; });
    const m = await mctx.newPage();
    const merr = []; m.on("pageerror", e => merr.push(e.message));
    await m.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await m.goto(endereco(siteFile)); await m.waitForTimeout(400); await m.keyboard.press("Escape");
    await m.evaluate(() => document.activeElement && document.activeElement.blur());   // o foco volta para um botão ao fechar a ajuda; Enter nele não envia a palavra
    const ev = () => m.evaluate(() => window.__ev.map(([n, d]) => n + JSON.stringify(d)));
    let e = await ev();
    ok(e.some(x => x.startsWith('partida{"modo":"Diário","desafio":"Manhã","origem":"normal"')), "partida no Diário é registrada com modo e desafio");
    ok(e.some(x => /^carregamento\{"ms":\d+,"tema":"escuro"\}$/.test(x)), "tempo de carregamento e tema são registrados");
    const pg = day.words[0].find(w => new Set(w).size === 7);
    await m.keyboard.type(pg); await m.keyboard.press("Enter"); await m.waitForTimeout(1200);
    await m.click("#b-hint"); await m.waitForTimeout(100);
    await m.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.resolve() } }));
    await m.click("#b-share"); await m.waitForTimeout(150);
    await m.click("#m-relampago"); await m.waitForTimeout(150);
    e = await ev();
    ok(e.includes('pangrama{"modo":"Diário"}'), "pangrama é registrado");
    ok(e.some(x => /^nivel\{"modo":"Diário","nivel":"[^"]+","palavras":1\}$/.test(x)), "subida de nível é registrada com o nível e as palavras");
    ok(e.includes('dica{"modo":"Diário"}') && e.includes('compartilhar{"modo":"Diário","via":"copia"}'), "dica e compartilhamento são registrados");
    ok(e.some(x => x.startsWith('partida{"modo":"Relâmpago"')), "partida no Relâmpago é registrada");
    ok(e.every(x => !x.includes(pg)), "nenhuma palavra do jogador vai junto");
    ok(!e.some(x => x.startsWith("erro")), "jogo normal não registra erro");
    ok(merr.length === 0, "versão do site sem erro de script" + (merr.length ? ": " + merr.join(" | ") : ""));
    // versão sem a tag (Artifact e colmeia.html): nada é enviado, mesmo que exista um umami na página
    const n = await mctx.newPage();
    await n.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await n.goto(url); await n.waitForTimeout(400); await n.keyboard.press("Escape");
    await n.keyboard.type(pg); await n.keyboard.press("Enter"); await n.waitForTimeout(300);
    ok(await n.evaluate(() => window.__ev.length) === 0, "sem a tag do Umami nenhum evento é enviado (Artifact)");
    await mctx.close();
  }

  console.log("Erros (spec 010)");
  {
    // cada cenário num contexto novo: o erro é provocado quebrando uma função do navegador (matchMedia, normalize, data) ou bloqueando a gravação;
    // progresso salvo corrompido não gera mais erro de script desde a spec 012, só o aviso "DadoInvalido"
    const siteFile = path.join(os.tmpdir(), "colmeia-test-erros.html");
    fs.writeFileSync(siteFile, '<!doctype html><html><head><meta charset="utf-8"><script defer src="data:text/javascript," data-website-id="teste"></script></head><body>' + page + "</body></html>");
    const abre = async (init, opts = {}) => {
      const c = await browser.newContext({ viewport: { width: 1200, height: 900 } });
      await c.addInitScript(([cfg, umamiTarde]) => {
        window.__ev = []; window.__calls = 0;
        for (const [k, v] of Object.entries(cfg.store || {})) localStorage.setItem(k, v);
        localStorage.setItem("colmeia:seenHelp", "true");
        const u = { track: (n, d) => { window.__calls++; if (cfg.quebrado) throw new Error("umami quebrado"); window.__ev.push([n, d]); } };
        if (umamiTarde) setTimeout(() => { window.umami = u; }, umamiTarde); else window.umami = u;
        if (cfg.semGravar) Storage.prototype.setItem = function () { throw new DOMException("Setting the value of 'colmeia:livre' exceeded the quota.", "QuotaExceededError"); };
        if (cfg.semMatchMedia) window.matchMedia = () => null;
      }, [init, opts.tarde || 0]);
      const pg = await c.newPage(), falhas = [];
      pg.on("pageerror", e => falhas.push(e.message));
      await pg.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await pg.goto(opts.url || endereco(siteFile) + (opts.query || "")); await pg.waitForTimeout(opts.espera || 500);
      return { c, pg, falhas, erros: () => pg.evaluate(() => window.__ev.filter(([n]) => n === "erro").map(([, d]) => d)) };
    };
    const recusa = async (pg, vezes = 1) => { const c = await pg.$eval("#hive .hex.center", h => h.dataset.l);
      for (let i = 0; i < vezes; i++) { await pg.keyboard.type(c.repeat(4)); await pg.keyboard.press("Enter"); await pg.waitForTimeout(120); } };
    const hoje = new Date().toDateString();

    // erro ao abrir (matchMedia quebrado no título do botão de tema), com o Umami chegando 1,5 s depois
    let t = await abre({ semMatchMedia: true }, { tarde: 1500, espera: 3000 });
    let r = await t.erros();
    ok(r.length === 1 && r[0].fase === "inicio" && r[0].tipo === "erro" && /^TypeError: .* @ themeTitle@\d+:\d+$/.test(r[0].erro), "erro ao abrir o jogo é registrado, mesmo com o Umami chegando depois" + (r.length ? ": " + JSON.stringify(r) : ""));
    await t.c.close();

    // erro jogando (normalize quebrado: cada letra digitada falha), repetido 4 vezes: vai uma vez só
    t = await abre({});
    await t.pg.evaluate(() => { String.prototype.normalize = function () { return undefined; }; });
    await recusa(t.pg, 4); await t.pg.waitForTimeout(300);
    r = await t.erros();
    ok(r.length === 1 && r[0].fase === "jogo" && r[0].modo === "Diário" && /^TypeError: .* @ \S+@\d+:\d+$/.test(r[0].erro), "erro jogando vai com fase e modo, uma vez só" + (r.length ? ": " + JSON.stringify(r) : ""));
    // erros de fora do jogo (extensões, scripts injetados) não contam
    await t.pg.evaluate(() => { const s = document.createElement("script"); s.src = 'data:text/javascript,throw new Error("de fora")'; document.head.appendChild(s); setTimeout(() => { throw new Error("injetado"); }); });
    await t.pg.waitForTimeout(300);
    ok((await t.erros()).length === 1, "erros de fora do jogo são ignorados");
    await t.c.close();

    // promessa rejeitada ao compartilhar, com link e palavra na mensagem e lixo no endereço: nada disso vai junto
    t = await abre({}, { query: "?c=zzzzzzz&fbclid=ABC123456" });
    const centro = await t.pg.$eval("#hive .hex.center", h => h.dataset.l);
    await t.pg.keyboard.type(centro.repeat(2));
    await t.pg.evaluate(() => { Date.prototype.toLocaleDateString = function () { throw new RangeError('locale "maria" https://x.y/?q=1 maria@ex.com 1234567'); }; });
    await t.pg.click("#b-share"); await t.pg.waitForTimeout(300);
    r = await t.erros();
    const tudo = JSON.stringify(r);
    ok(r.length === 1 && r[0].tipo === "promessa" && /(dataDe|shareText)@\d+:\d+/.test(r[0].erro), "promessa rejeitada é registrada" + (r.length ? ": " + tudo : ""));
    ok(!/maria|x\.y|\?q=|fbclid|ABC123456|1234567|file:|colmeia-test/.test(tudo) && !tudo.includes(centro.repeat(2)), "nenhum dado pessoal, endereço ou texto digitado vai junto");
    await t.c.close();

    // gravação bloqueada: avisa uma vez, só com o nome do erro
    t = await abre({ semGravar: true });
    for (let i = 0; i < 3; i++) await t.pg.click("#b-theme");
    await t.pg.waitForTimeout(200);
    r = await t.erros();
    ok(r.length === 1 && r[0].tipo === "armazenamento" && r[0].erro === "QuotaExceededError: salvar", "falha ao gravar o progresso é avisada uma vez, sem a mensagem" + (r.length !== 1 || r[0].tipo !== "armazenamento" ? ": " + JSON.stringify(r) : ""));
    await t.c.close();

    // limite por carregamento (4 avisos diferentes: som e sugestões com defeito, gravação bloqueada e promessa; vão 3)
    // e por aparelho por dia (já com 10 hoje, vai 0)
    const quatro = { "colmeia:sugeridas": '{"x":1}', "colmeia:sound": "{quebrado" };
    t = await abre({ store: quatro, semGravar: true });
    await recusa(t.pg, 1); await t.pg.click("#b-theme");
    await t.pg.evaluate(() => { Date.prototype.toLocaleDateString = function () { throw new RangeError("x"); }; });
    await t.pg.click("#b-share"); await t.pg.waitForTimeout(300);
    ok((await t.erros()).length === 3, "no máximo 3 erros por carregamento");
    await t.c.close();
    t = await abre({ store: { "colmeia:stats": '{"badges":null}', "colmeia:erros": JSON.stringify({ d: hoje, n: 10 }) } });
    ok((await t.erros()).length === 0, "no máximo 10 erros por aparelho por dia");
    await t.c.close();

    // Umami quebrado: sem laço, e o jogo continua
    t = await abre({ store: quatro, quebrado: true, semGravar: true });
    await recusa(t.pg, 5); await t.pg.waitForTimeout(1500);
    const chamadas = await t.pg.evaluate(() => window.__calls);
    await t.pg.keyboard.type(centro.repeat(2));
    const jogo = await t.pg.evaluate(() => ({ hex: document.querySelectorAll("#hive .hex").length, entrada: document.getElementById("entry").textContent.trim().length }));
    ok(chamadas <= 8 && jogo.hex === 7 && jogo.entrada > 0, `com o Umami quebrado não entra em laço e o jogo segue (${chamadas} chamadas)`);
    await t.c.close();

    // sem a tag (Artifact e colmeia.html): nada é enviado
    t = await abre({ store: { "colmeia:sugeridas": '{"x":1}' } }, { url });
    await recusa(t.pg, 1); await t.pg.waitForTimeout(300);
    ok(await t.pg.evaluate(() => window.__ev.length) === 0, "sem a tag do Umami nenhum erro é enviado (Artifact)");
    await t.c.close();

    console.log("Progresso salvo à prova de falhas (spec 012)");
    // cada dado salvo com defeito: o jogo abre com as 7 letras, sem erro de script, avisa o jogador, aceita palavra
    // e o monitoramento só recebe o nome do dado
    const AVISO = "Progresso com defeito descartado";
    const dia = Math.round((new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) - new Date(2026, 9, 1)) / 864e5) + 1, DIA = "colmeia:d" + dia + "-0";
    const [w1, w2] = day.words[0], letras = [...day.codes[0]].sort().join(""), DIA_OK = JSON.stringify({ code: day.codes[0], found: [w1] });
    const aceita = async (pg, evita) => {
      const w = await pg.evaluate(evita => { const c = document.querySelector("#hive .hex.center").dataset.l, L = new Set([...document.querySelectorAll("#hive .hex")].map(h => h.dataset.l));
        return WORDS.find(w => w.includes(c) && [...w].every(x => L.has(x)) && !evita.includes(w)); }, evita);
      const n0 = await pg.$$eval("#words li", l => l.length);
      await pg.keyboard.type(w); await pg.keyboard.press("Enter"); await pg.waitForTimeout(450);
      return (await pg.$$eval("#words li", l => l.length)) === n0 + 1;
    };
    const caso = async (nome, store, { livre, recusar, evita = [], aviso = true, confere, url: u } = {}) => {
      const t = await abre({ store }, u ? { url: u } : {});
      if (livre) await t.pg.click("#m-livre");
      if (recusar) await recusa(t.pg, 1);
      await t.pg.waitForTimeout(1500);
      const msg = await t.pg.$eval("#toast", e => e.textContent), hex = await t.pg.$$eval("#hive .hex", h => h.length);
      const extra = confere ? await confere(t.pg) : true, joga = await aceita(t.pg, evita), r = await t.erros();
      const certo = hex === 7 && joga && !t.falhas.length && msg === (aviso ? AVISO : "") && extra === true && r.every(e => e.tipo === "armazenamento" && /^DadoInvalido: \w+$/.test(e.erro));
      ok(certo, nome + (certo ? "" : ": " + JSON.stringify({ hex, joga, msg, falhas: t.falhas, extra, r })));
      await t.c.close();
    };
    const titulo = pg => pg.$eval("#foundtitle", e => e.textContent);
    await caso("estatísticas com defeito: o jogo abre, avisa e mantém o recorde que estava certo", { "colmeia:stats": '{"streak":4,"best":30,"badges":null}' },
      { confere: async pg => (await pg.$eval("#s-best", e => e.textContent)) === "30" || "recorde " + (await pg.$eval("#s-best", e => e.textContent)) });
    await caso("estatísticas que não são objeto: começam do zero", { "colmeia:stats": '"x"' });
    await caso("diário com lista de palavras quebrada: abre vazio", { [DIA]: '{"found":null}' }, { confere: async pg => /^0 de \d+ palavras/.test(await titulo(pg)) || await titulo(pg) });
    await caso("diário com letras inválidas: abre com as letras de hoje", { [DIA]: '{"code":"zz","found":["abc"]}' },
      { confere: async pg => (await pg.$$eval("#hive .hex", h => h.map(x => x.dataset.l).sort().join(""))) === letras || "letras erradas" });
    await caso("diário com letras que não formam palavra: abre com as letras de hoje", { [DIA]: '{"code":"qwxyzkj","found":["casa"]}' },
      { confere: async pg => (await pg.$$eval("#hive .hex", h => h.map(x => x.dataset.l).sort().join(""))) === letras || "letras erradas" });
    await caso("som salvo com JSON quebrado", { "colmeia:sound": "{quebrado" });
    await caso("tema salvo inválido: volta ao tema do aparelho", { "colmeia:theme": '"roxo"' },
      { confere: async pg => (await pg.evaluate(() => document.documentElement.getAttribute("data-theme"))) === null || "tema aplicado" });
    await caso("Livre com lista de letras vistas quebrada", { "colmeia:vistos": '{"a":1}' },
      { livre: true, confere: async pg => (await pg.evaluate(() => JSON.parse(localStorage.getItem("colmeia:vistos")).length)) === 1 || "vistos não refeito" });
    await caso("Livre salvo com letras que não formam palavra: abre outro desafio", { "colmeia:livre": '{"code":"qwxyzkj","found":["casa"]}' },
      { livre: true, confere: async pg => /^0 de [1-9]\d* palavras/.test(await titulo(pg)) || await titulo(pg) });
    await caso("palavras sugeridas quebradas: aviso depois de uma palavra recusada", { "colmeia:sugeridas": '{"x":1}' }, { recusar: true });
    await caso("progresso em parte com defeito: fica a parte certa", { [DIA]: JSON.stringify({ code: day.codes[0], found: [w1, w2, 42, w1], bonus: -5, hintsUsed: "x" }) },
      { evita: [w1, w2], confere: async pg => {
        const n = await pg.$$eval("#words li", l => l.length), salvo = await pg.evaluate(k => JSON.parse(localStorage.getItem(k)), DIA);
        return n === 2 && salvo.found.join() === [w1, w2].join() && salvo.bonus === 0 && salvo.hintsUsed === 0 || JSON.stringify({ n, salvo }); } });
    await caso("palavra salva que saiu da lista: some sem aviso", { [DIA]: JSON.stringify({ code: day.codes[0], found: [w1, day.codes[0][0].repeat(4)] }) },
      { aviso: false, evita: [w1], confere: async pg => (await pg.$$eval("#words li", l => l.length)) === 1 || "palavras: " + await titulo(pg) });
    await caso("progresso certo não gera aviso", { [DIA]: DIA_OK }, { aviso: false, evita: [w1] });
    {
      // tudo o que o jogo salva de verdade (palavras, dica, desistência, tema, som, Livre, sugestão) volta sem aviso ao recarregar
      const t = await abre({});
      for (const w of [w1, w2]) { await t.pg.keyboard.type(w); await t.pg.keyboard.press("Enter"); await t.pg.waitForTimeout(450); }
      await t.pg.click("#b-hint"); await t.pg.click("#b-theme"); await t.pg.click("#b-sound");
      await t.pg.click("#dailies button:nth-child(2)"); await t.pg.waitForTimeout(200);
      await t.pg.click("#b-giveup"); await t.pg.waitForTimeout(200); await t.pg.click('#sheet [data-act="reveal"]').catch(() => {}); await t.pg.waitForTimeout(200);
      await t.pg.click("#m-livre"); await t.pg.waitForTimeout(200); await aceita(t.pg, []);
      await t.pg.evaluate(() => localStorage.setItem("colmeia:sugeridas", JSON.stringify(["abcd"])));
      const antes = await t.pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("colmeia:")).sort());
      await t.pg.reload(); await t.pg.waitForTimeout(1600);
      const msg = await t.pg.$eval("#toast", e => e.textContent), r = await t.erros(), nl = await t.pg.$$eval("#words li", l => l.length);
      // parou no Livre com 1 palavra: reabre ali (spec 020); a Manhã continua com as 2 palavras
      await t.pg.click("#m-diario"); await t.pg.click("#dailies button:nth-child(1)"); await t.pg.waitForTimeout(150);
      const n = await t.pg.$$eval("#words li", l => l.length);
      const certo = msg === "" && !r.length && !t.falhas.length && nl === 1 && n === 2 && antes.length >= 8;
      ok(certo, `progresso salvo de verdade (${antes.length} dados) volta sem aviso ao recarregar` + (certo ? "" : ": " + JSON.stringify({ msg, r, nl, n, antes, falhas: t.falhas })));
      await t.c.close();
    }
    await caso("versão sem monitoramento (Artifact) também abre e avisa", { "colmeia:stats": '{"badges":null}' }, { url });
    t = await abre({ store: { "colmeia:stats": '{"badges":"segredo","best":"maria"}' } });
    r = await t.erros();
    ok(r.length === 1 && r[0].tipo === "armazenamento" && r[0].erro === "DadoInvalido: stats" && r[0].fase === "inicio" && !/segredo|maria/.test(JSON.stringify(r)),
      "dado com defeito é avisado ao painel só pelo nome, nunca pelo conteúdo" + (r.length !== 1 ? ": " + JSON.stringify(r) : ""));
    await t.c.close();
  }

  ok(errors.length === 0, "nenhum erro de script" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `\n${fails} teste(s) falharam` : "\nTodos os testes passaram");
  process.exit(fails ? 1 : 0);
})();
