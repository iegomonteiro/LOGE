import { lerPerfil, salvarPerfil, sairDoPerfil, novoPerfil, credenciais, codigoDe, perfilDoCodigo, pintarDisco, reduzirFoto, avataresDoEstilo, dadosDoAvatar, urlAvatar, CATEGORIAS_AVATAR, ESTILOS_AVATAR } from "/perfil.js";
import { iniciarConta } from "/auth.js";

const $ = (id) => document.getElementById(id);
const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");

let perfil = lerPerfil();
let fotoNova = null;
let sufixoAvatar = ""; // muda ao embaralhar: gera outra leva de seeds

function mostrar(qual) {
  const comPerfil = qual === "com-perfil";
  $("sem-perfil").hidden = comPerfil;
  $("com-perfil").hidden = !comPerfil;
  $("minhas-salas").hidden = !comPerfil;
  $("nova-fixa").hidden = !comPerfil;
  $("criar-sem-perfil").hidden = comPerfil;
}

function criarSalaRapida(senhaEl) {
  const id = novoId();
  if (senhaEl.value) sessionStorage.setItem("senha:" + id, senhaEl.value);
  location.href = "/sala/" + id;
}

async function pedir(url, corpo) {
  const r = await fetch(url, { method: "POST", body: JSON.stringify({ perfil: credenciais(perfil), ...corpo }) });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro || "Algo deu errado.");
  return dados;
}

/* ---------- seletor de avatares ----------
   29 estilos DiceBear em 4 categorias (Pessoas, Personagens, Robôs e
   divertidos, Abstratos e iniciais), 24 opções por estilo. */
const seletores = {}; // raiz -> { estilo, remontar }

function montarGrid(gridEl, estilo, onSelect) {
  gridEl.textContent = "";
  for (const src of avataresDoEstilo(estilo, sufixoAvatar)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "avatar-opcao" + (fotoNova === src ? " selecionado" : "");
    btn.title = src.split("/").pop();
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.loading = "lazy";
    btn.append(img);
    btn.onclick = () => {
      fotoNova = src;
      onSelect(src);
      gridEl.querySelectorAll(".avatar-opcao").forEach((b) => b.classList.toggle("selecionado", b === btn));
    };
    gridEl.append(btn);
  }
}

function setupSeletor(raizSel, gridId, previewId, isEdit = false, estiloInicial = null) {
  const raiz = document.querySelector(raizSel);
  const catsEl = raiz.querySelector(".avatar-cats");
  const tabsEl = raiz.querySelector(".avatar-tabs");
  const grid = $(gridId);
  const preview = $(previewId);
  const contador = raiz.querySelector(".avatar-contador");
  const totalEstilos = ESTILOS_AVATAR.length;
  const porEstilo = avataresDoEstilo(ESTILOS_AVATAR[0].id).length;
  if (contador) contador.textContent = `${totalEstilos} estilos · ${totalEstilos * porEstilo} opções`;

  const estado = seletores[raizSel] || (seletores[raizSel] = {});
  estado.estilo = estiloInicial || estado.estilo || "notionists";

  const ativarEstilo = (estilo) => {
    estado.estilo = estilo;
    tabsEl.querySelectorAll(".avatar-tab").forEach((t) => t.classList.toggle("ativo", t.dataset.estilo === estilo));
    montarGrid(grid, estilo, (src) => {
      const nome = isEdit ? ($("ed-nome").value || "?") : ($("novo-nome").value || "+");
      pintarDisco(preview, nome, src);
    });
  };

  const ativarCategoria = (catId) => {
    catsEl.querySelectorAll(".avatar-cat").forEach((c) => c.classList.toggle("ativo", c.dataset.cat === catId));
    const cat = CATEGORIAS_AVATAR.find((c) => c.id === catId);
    tabsEl.textContent = "";
    for (const e of cat.estilos) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "avatar-tab";
      tab.dataset.estilo = e.id;
      tab.textContent = e.nome;
      tab.onclick = () => ativarEstilo(e.id);
      tabsEl.append(tab);
    }
    const atual = cat.estilos.some((e) => e.id === estado.estilo) ? estado.estilo : cat.estilos[0].id;
    ativarEstilo(atual);
  };

  catsEl.textContent = "";
  for (const cat of CATEGORIAS_AVATAR) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "avatar-cat";
    chip.dataset.cat = cat.id;
    chip.textContent = cat.nome;
    chip.onclick = () => ativarCategoria(cat.id);
    catsEl.append(chip);
  }

  const catDoEstilo = ESTILOS_AVATAR.find((e) => e.id === estado.estilo)?.categoria || CATEGORIAS_AVATAR[0].id;
  ativarCategoria(catDoEstilo);
  estado.remontar = () => ativarEstilo(estado.estilo);
}

function embaralhar(raizSel) {
  sufixoAvatar = Math.random().toString(36).slice(2, 8);
  seletores[raizSel]?.remontar();
}
$("embaralhar").onclick = () => embaralhar("#passo-avatar");
$("embaralhar-ed").onclick = () => embaralhar("#bloco-editar");

/* galeria recolhida atrás de "Trocar avatar": a home não despeja
   categorias, estilos e grade de uma vez; monta na primeira abertura. */
const galeriaMontada = {};
function alternarGaleria(botaoId, galeriaId, montar) {
  const galeria = $(galeriaId);
  const abrir = galeria.hidden;
  galeria.hidden = !abrir;
  $(botaoId).setAttribute("aria-expanded", String(abrir));
  if (abrir && !galeriaMontada[galeriaId]) { galeriaMontada[galeriaId] = true; montar(); }
}
function recolherGaleria(botaoId, galeriaId) {
  $(galeriaId).hidden = true;
  $(botaoId).setAttribute("aria-expanded", "false");
}
$("trocar-avatar").onclick = () =>
  alternarGaleria("trocar-avatar", "galeria-novo", () => setupSeletor("#passo-avatar", "avatar-grid", "novo-foto"));
$("trocar-avatar-ed").onclick = () =>
  alternarGaleria("trocar-avatar-ed", "galeria-ed", () =>
    setupSeletor("#bloco-editar", "avatar-grid-ed", "ed-foto", true, dadosDoAvatar(perfil?.foto)?.estilo || null));

async function escolherFoto(input, alvo, nome) {
  const f = input.files[0];
  input.value = "";
  if (!f) return null;
  try {
    const foto = await reduzirFoto(f);
    pintarDisco(alvo, nome || "?", foto);
    return foto;
  } catch {
    alert("Não consegui usar essa foto. Tente outra.");
    return null;
  }
}

/* ---------- sem perfil (fluxo em 2 passos) ---------- */
const erroPerfil = (t) => { $("erro-perfil").hidden = !t; $("erro-perfil").textContent = t || ""; };
const erroAvatar = (t) => { $("erro-avatar").hidden = !t; $("erro-avatar").textContent = t || ""; };

$("ir-avatar").onclick = () => {
  const nome = $("novo-nome").value.trim();
  if (!nome) return erroPerfil("Digite seu nome.");
  erroPerfil("");
  $("passo-nome").hidden = true;
  $("passo-avatar").hidden = false;
  if (!fotoNova) fotoNova = urlAvatar("notionists", nome);
  pintarDisco($("novo-foto"), nome, fotoNova);
  recolherGaleria("trocar-avatar", "galeria-novo");
};

$("voltar-nome").onclick = () => {
  $("passo-avatar").hidden = true;
  $("passo-nome").hidden = false;
  erroAvatar("");
};

$("novo-arquivo").addEventListener("change", async () => {
  const nome = $("novo-nome").value.trim() || "+";
  const foto = await escolherFoto($("novo-arquivo"), $("novo-foto"), nome);
  if (foto) {
    fotoNova = foto;
    document.querySelectorAll("#avatar-grid .avatar-opcao").forEach((b) => b.classList.remove("selecionado"));
  }
});

$("criar-perfil").onclick = () => {
  const nome = $("novo-nome").value.trim();
  if (!nome) return erroAvatar("Digite seu nome.");
  if (!fotoNova) return erroAvatar("Escolha um avatar ou envie uma foto.");
  perfil = novoPerfil(nome, fotoNova);
  if (!salvarPerfil(perfil)) {
    perfil = null;
    return erroAvatar("Seu navegador não deixou guardar o perfil (modo privado?).");
  }
  fotoNova = null;
  abrirPainel();
};

$("novo-nome").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("ir-avatar").click();
});

$("recuperar-ok").onclick = () => {
  const nome = $("novo-nome").value.trim();
  if (!nome) return erroPerfil("Digite seu nome primeiro.");
  const p = perfilDoCodigo($("codigo-in").value, nome, fotoNova);
  if (!p) return erroPerfil("Esse código não está certo. Confira se copiou inteiro.");
  perfil = p;
  salvarPerfil(perfil);
  abrirPainel();
};
$("so-rapida").onclick = () => {
  $("cartao-rapida").scrollIntoView({ behavior: "smooth", block: "center" });
  $("senha-sala").focus({ preventScroll: true });
};
$("mostrar-recuperar").onclick = () => { $("recuperar").hidden = !$("recuperar").hidden; };

/* entrar com código ou link de sala */
$("entrar-codigo-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const bruto = $("codigo-sala").value.trim();
  const m = bruto.match(/\/sala\/([A-Za-z0-9-]+)/) || bruto.match(/^([A-Za-z0-9-]{4,64})$/);
  const erro = $("codigo-sala-erro");
  if (!m) { erro.hidden = false; erro.textContent = "Cole o código ou o link da sala."; return; }
  erro.hidden = true;
  location.href = "/sala/" + m[1];
});

/* ---------- com perfil ---------- */
function abrirPainel() {
  erroPerfil("");
  erroAvatar("");
  mostrar("com-perfil");
  pintarDisco($("meu-foto"), perfil.nome, perfil.foto);
  $("meu-nome").textContent = perfil.nome;
  carregarSalas();
}

$("sair-perfil").onclick = () => {
  if (!confirm("Sair deste perfil neste aparelho? Guarde seu código de recuperação antes, senão você perde o acesso às suas salas fixas.")) return;
  sairDoPerfil();
  perfil = null;
  fotoNova = null;
  $("passo-nome").hidden = false;
  $("passo-avatar").hidden = true;
  mostrar("sem-perfil");
};

$("editar-perfil").onclick = () => {
  $("bloco-codigo").hidden = true;
  const abrir = $("bloco-editar").hidden;
  $("bloco-editar").hidden = !abrir;
  if (abrir) {
    fotoNova = perfil.foto;
    $("ed-nome").value = perfil.nome;
    pintarDisco($("ed-foto"), perfil.nome, perfil.foto);
    recolherGaleria("trocar-avatar-ed", "galeria-ed");
    // se a galeria já foi montada antes, remonta no estilo do avatar atual
    if (galeriaMontada["galeria-ed"]) {
      setupSeletor("#bloco-editar", "avatar-grid-ed", "ed-foto", true, dadosDoAvatar(perfil.foto)?.estilo || null);
    }
  }
};

$("ed-arquivo").addEventListener("change", async () => {
  const foto = await escolherFoto($("ed-arquivo"), $("ed-foto"), $("ed-nome").value);
  if (foto) {
    fotoNova = foto;
    document.querySelectorAll("#avatar-grid-ed .avatar-opcao").forEach((b) => b.classList.remove("selecionado"));
  }
});

$("ed-salvar").onclick = async () => {
  const nome = $("ed-nome").value.trim();
  if (!nome) return;
  const av = dadosDoAvatar(fotoNova);
  perfil = { ...perfil, nome: nome.slice(0, 24), foto: fotoNova,
             avatarEstilo: av?.estilo || null, avatarSeed: av?.seed || null };
  salvarPerfil(perfil);
  $("bloco-editar").hidden = true;
  abrirPainel();
  if (conta.logado) {
    // Foto enviada do aparelho fica só local; nome e avatar DiceBear vão para a conta.
    const r = await conta.salvarPerfilRemoto({
      username: perfil.nome,
      ...(av ? { avatar_style: av.estilo, avatar_seed: av.seed } : {}),
    });
    if (!r.ok && r.motivo !== "sem-conta") alert("Salvei neste aparelho, mas a conta recusou: " + r.motivo);
  }
};

$("ver-codigo").onclick = () => {
  $("bloco-editar").hidden = true;
  $("bloco-codigo").hidden = !$("bloco-codigo").hidden;
  $("codigo-txt").textContent = codigoDe(perfil);
};
$("copiar-codigo").onclick = async () => {
  try { await navigator.clipboard.writeText(codigoDe(perfil)); $("copiar-codigo").textContent = "Copiado!"; }
  catch { const r = document.createRange(); r.selectNodeContents($("codigo-txt")); getSelection().removeAllRanges(); getSelection().addRange(r); $("copiar-codigo").textContent = "Selecionado: copie"; }
  setTimeout(() => ($("copiar-codigo").textContent = "Copiar código"), 2500);
};

$("criar").onclick = () => criarSalaRapida($("senha-sala"));

/* ---------- salas fixas ---------- */
const slugDe = (t) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

const erroFixa = (t) => { $("fx-erro").hidden = !t; $("fx-erro").textContent = t || ""; };

$("nova-fixa").addEventListener("submit", async (e) => {
  e.preventDefault();
  erroFixa("");
  let slug = slugDe($("fx-nome").value);
  if (slug.length < 4) slug = (slug + "-" + novoId()).replace(/^-/, "").slice(0, 40);
  try {
    await pedir("/api/salas", { slug, nome: $("fx-nome").value, senha: $("fx-senha").value });
    $("nova-fixa").reset();
    carregarSalas();
  } catch (err) { erroFixa(err.message); }
});

async function carregarSalas() {
  const lista = $("minhas");
  try {
    const { salas } = await pedir("/api/minhas-salas", {});
    lista.textContent = "";
    if (!salas.length) {
      const p = document.createElement("p");
      p.className = "sub peq";
      p.textContent = "Nenhuma sala fixa ainda.";
      lista.append(p);
    }
    for (const s of salas) lista.append(linhaDe(s));
  } catch (err) {
    lista.textContent = err.message;
  }
}

function botao(texto, fn, cls = "btn") {
  const b = document.createElement("button");
  b.className = cls;
  b.type = "button";
  b.textContent = texto;
  b.onclick = fn;
  return b;
}

function linhaDe(s) {
  const url = `${location.origin}/sala/${s.slug}`;
  const li = document.createElement("div");
  li.className = "sala-fixa";

  const info = document.createElement("div");
  info.className = "info";
  const nome = document.createElement("strong");
  nome.textContent = s.nome + (s.comSenha ? "  🔒" : "");
  const link = document.createElement("small");
  link.textContent = url;
  info.append(nome, link);

  const acoes = document.createElement("div");
  acoes.className = "acoes-fixa";
  const entrar = document.createElement("a");
  entrar.className = "btn primario";
  entrar.href = "/sala/" + s.slug;
  entrar.textContent = "Entrar";
  const copiar = botao("Copiar link", async () => {
    try { await navigator.clipboard.writeText(url); copiar.textContent = "Copiado!"; } catch { prompt("Copie o link:", url); }
    setTimeout(() => (copiar.textContent = "Copiar link"), 2000);
  });
  const editar = botao("Editar", () => {
    const novoNome = prompt("Nome da sala:", s.nome);
    if (novoNome === null) return;
    const corpo = { nome: novoNome };
    const troca = prompt(s.comSenha ? "Nova senha (deixe vazio para REMOVER a senha, Cancelar para manter):" : "Senha (opcional, vazio = sem senha):", "");
    if (troca !== null) corpo.senha = troca;
    pedir(`/api/salas/${s.slug}/editar`, corpo).then(carregarSalas).catch((e) => alert(e.message));
  });
  const excluir = botao("Excluir", () => {
    if (!confirm(`Excluir "${s.nome}"? O link deixa de funcionar e quem estiver dentro será desconectado.`)) return;
    pedir(`/api/salas/${s.slug}/excluir`, {}).then(carregarSalas).catch((e) => alert(e.message));
  });
  acoes.append(entrar, copiar, editar, excluir);
  li.append(info, acoes);
  return li;
}

/* ---------- conta (Supabase) ---------- */
// Logar traz nome + avatar da nuvem para o perfil local, sem trocar o
// id/token que provam a posse das salas fixas neste navegador.
const conta = iniciarConta({
  aoLogar(remoto) {
    const foto = urlAvatar(remoto.avatar_style, remoto.avatar_seed);
    if (!perfil) perfil = novoPerfil(remoto.username, foto);
    else perfil = { ...perfil, nome: remoto.username, foto,
                    avatarEstilo: remoto.avatar_style, avatarSeed: remoto.avatar_seed };
    salvarPerfil(perfil);
    abrirPainel();
  },
});

if (perfil) abrirPainel(); else mostrar("sem-perfil");
