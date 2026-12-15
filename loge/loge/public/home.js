import { lerPerfil, salvarPerfil, sairDoPerfil, novoPerfil, credenciais, codigoDe, perfilDoCodigo, pintarDisco, reduzirFoto, avataresDoEstilo, dadosDoAvatar, urlAvatar, CATEGORIAS_AVATAR, ESTILOS_AVATAR } from "/perfil.js";
import { iniciarConta } from "/auth.js";

const $ = (id) => document.getElementById(id);
const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");

let perfil = lerPerfil();
let fotoNova = null;
let sufixoAvatar = ""; // muda ao embaralhar: gera outra leva de seeds
let salaAtual = null; // sala aberta na folha de ações

/* ---------- app: abas inferiores + folhas ----------
   Home como app de celular: Início, Salas e Perfil, cada tela curta;
   criar/entrar/ações abrem em folha inferior (diálogo centrado no PC). */
function irPara(aba) {
  for (const nome of ["inicio", "salas", "perfil"]) {
    $("tela-" + nome).hidden = nome !== aba;
  }
  document.querySelectorAll("#abas .aba").forEach((b) => {
    const ativa = b.dataset.aba === aba;
    b.classList.toggle("ativa", ativa);
    if (ativa) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  window.scrollTo({ top: 0 });
}
document.querySelectorAll("#abas .aba").forEach((b) => { b.onclick = () => irPara(b.dataset.aba); });

function abrirFolha(id) {
  $("folha-fundo").hidden = false;
  document.querySelectorAll("#folha-fundo .folha").forEach((f) => { f.hidden = f.id !== id; });
  document.body.classList.add("folha-aberta");
  $(id).querySelector("input:not([type=file])")?.focus({ preventScroll: true });
}
function fecharFolhas() {
  $("folha-fundo").hidden = true;
  document.querySelectorAll("#folha-fundo .folha").forEach((f) => { f.hidden = true; });
  document.body.classList.remove("folha-aberta");
}
$("folha-fundo").addEventListener("click", (e) => { if (e.target === $("folha-fundo")) fecharFolhas(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharFolhas(); });
document.querySelectorAll("[data-fechar]").forEach((b) => { b.onclick = fecharFolhas; });

let avisoTimer = null;
function avisar(texto) {
  const el = $("aviso-app");
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

function mostrar(qual) {
  const comPerfil = qual === "com-perfil";
  $("sem-perfil").hidden = comPerfil;
  $("com-perfil").hidden = !comPerfil;
  $("minhas-salas").hidden = !comPerfil;
  $("salas-sem-perfil").hidden = comPerfil;
  $("salas-nova").hidden = !comPerfil;
  $("inicio-visitante").hidden = comPerfil;
  $("nova-fixa").hidden = !comPerfil;
  $("criar-sem-perfil").hidden = comPerfil;
  pintarIdentidade();
}

function pintarIdentidade() {
  if (perfil) {
    $("saudacao-foto").hidden = false;
    pintarDisco($("saudacao-foto"), perfil.nome, perfil.foto);
    $("saudacao-titulo").textContent = `Olá, ${perfil.nome}`;
    $("saudacao-sub").textContent = "Pronto para a sessão de hoje?";
    pintarDisco($("meu-foto"), perfil.nome, perfil.foto);
    $("meu-nome").textContent = perfil.nome;
  } else {
    $("saudacao-foto").hidden = true;
    $("saudacao-titulo").textContent = "Seu camarote particular";
    $("saudacao-sub").textContent = "Crie uma sala, mande o link e aperte o play.";
  }
}

// Trava botão principal durante a ação: sem duplo toque, com estado de carregando.
function travarBotao(b, texto) {
  if (!b || b.disabled) return null;
  const antes = b.textContent;
  b.disabled = true;
  b.setAttribute("aria-busy", "true");
  if (texto) b.textContent = texto;
  return () => { b.disabled = false; b.removeAttribute("aria-busy"); b.textContent = antes; };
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
   divertidos, Abstratos e iniciais), 24 opções por estilo. Categorias e
   estilos em rolagem horizontal, miniaturas pequenas e inteiras. */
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
      const nome = isEdit ? perfil.nome : ($("novo-nome").value || "+");
      pintarDisco(preview, nome, src);
      if (isEdit) aplicarFotoEditada(src); // reflete na hora em tudo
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

$("trocar-avatar").onclick = () => {
  const galeria = $("galeria-novo");
  galeria.hidden = !galeria.hidden;
  $("trocar-avatar").setAttribute("aria-expanded", String(!galeria.hidden));
};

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

/* ---------- sem perfil (nome na aba Perfil, avatar em folha) ---------- */
const erroPerfil = (t) => { $("erro-perfil").hidden = !t; $("erro-perfil").textContent = t || ""; };
const erroAvatar = (t) => { $("erro-avatar").hidden = !t; $("erro-avatar").textContent = t || ""; };

$("ir-avatar").onclick = () => {
  const nome = $("novo-nome").value.trim();
  if (!nome) return erroPerfil("Digite seu nome.");
  erroPerfil("");
  erroAvatar("");
  if (!fotoNova) fotoNova = urlAvatar("notionists", nome);
  pintarDisco($("novo-foto"), nome, fotoNova);
  $("galeria-novo").hidden = false;
  $("trocar-avatar").setAttribute("aria-expanded", "true");
  abrirFolha("passo-avatar");
  setupSeletor("#passo-avatar", "avatar-grid", "novo-foto");
};

$("voltar-nome").onclick = () => {
  fecharFolhas();
  erroAvatar("");
  $("novo-nome").focus({ preventScroll: true });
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
  if ($("criar-perfil").disabled) return;
  const nome = $("novo-nome").value.trim();
  if (!nome) return erroAvatar("Digite seu nome.");
  if (!fotoNova) return erroAvatar("Escolha um avatar ou envie uma foto.");
  perfil = novoPerfil(nome, fotoNova);
  if (!salvarPerfil(perfil)) {
    perfil = null;
    return erroAvatar("Seu navegador não deixou guardar o perfil (modo privado?).");
  }
  fotoNova = null;
  fecharFolhas();
  abrirPainel();
  irPara("inicio");
  avisar("Perfil criado. Bem-vindo ao Loge!");
};

$("novo-nome").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("ir-avatar").click();
});

$("recuperar-ok").onclick = () => {
  const nome = $("novo-nome").value.trim();
  if (!nome) return erroPerfil("Digite seu nome primeiro.");
  const p = perfilDoCodigo($("codigo-in").value, nome, fotoNova);
  if (!p) return erroPerfil("Esse código não está certo: ele tem 48 letras/números, em grupos separados por hífen. Confira se copiou inteiro, sem faltar nem sobrar nada.");
  perfil = p;
  salvarPerfil(perfil);
  abrirPainel();
  irPara("inicio");
  avisar("Perfil recuperado.");
};
$("mostrar-recuperar").onclick = () => { $("recuperar").hidden = !$("recuperar").hidden; };

const irCriarPerfil = () => {
  fecharFolhas();
  irPara("perfil");
  $("novo-nome").focus({ preventScroll: true });
};
$("inicio-criar-perfil").onclick = irCriarPerfil;
$("salas-criar-perfil").onclick = irCriarPerfil;
$("criar-ir-perfil").onclick = irCriarPerfil;
$("conta-perfil").onclick = () => irPara("perfil");

/* ---------- ações do Início (folhas) ---------- */
const abrirCriarSala = () => {
  $("nova-fixa").hidden = !perfil;
  $("criar-sem-perfil").hidden = Boolean(perfil);
  erroFixa("");
  abrirFolha("folha-criar");
};
$("abrir-criar-sala").onclick = abrirCriarSala;
$("salas-nova").onclick = abrirCriarSala;
$("abrir-codigo").onclick = () => abrirFolha("folha-codigo");
$("abrir-rapida").onclick = () => abrirFolha("folha-rapida");
$("criar").onclick = () => { if (travarBotao($("criar"), "Abrindo…")) criarSalaRapida($("senha-sala")); };

/* entrar com código ou link de sala */
$("entrar-codigo-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const bruto = $("codigo-sala").value.trim();
  const erro = $("codigo-sala-erro");
  // Código de perfil é secreto (48 hexadecimais): nunca pode virar endereço de sala.
  const soHex = bruto.toLowerCase().replace(/[-\s]/g, "");
  if (/^[a-f0-9]{32,}$/.test(soHex) && /^[a-f0-9\-\s]+$/i.test(bruto)) {
    $("codigo-sala").value = "";
    erro.hidden = false;
    erro.textContent = "Isso parece seu código de perfil secreto — ele não é código de sala e não deve ir para o endereço. Para recuperar o perfil: Perfil → Já tenho um código de perfil.";
    return;
  }
  const m = bruto.match(/\/sala\/([A-Za-z0-9-]+)/) || bruto.match(/^([A-Za-z0-9-]{4,64})$/);
  if (!m) { erro.hidden = false; erro.textContent = "Cole o código ou o link da sala."; return; }
  erro.hidden = true;
  location.href = "/sala/" + m[1];
});

/* ---------- com perfil ---------- */
function abrirPainel() {
  erroPerfil("");
  erroAvatar("");
  mostrar("com-perfil");
  $("sair-perfil-txt").textContent = conta?.logado ? "Sair da conta" : "Sair deste perfil";
  carregarSalas();
}

$("sair-perfil").onclick = () => {
  if (conta?.logado) {
    if (!confirm("Sair da sua conta neste aparelho?")) return;
    $("conta-sair").click(); // auth.js encerra a sessão do Supabase
    $("sair-perfil-txt").textContent = "Sair deste perfil";
    avisar("Você saiu da conta.");
    return;
  }
  if (!confirm("Sair deste perfil neste aparelho? Guarde seu código de recuperação antes, senão você perde o acesso às suas salas fixas.")) return;
  sairDoPerfil();
  perfil = null;
  fotoNova = null;
  mostrar("sem-perfil");
  irPara("inicio");
};

/* trocar avatar: folha própria, escolha reflete na hora */
$("trocar-avatar-ed").onclick = () => {
  fotoNova = perfil.foto;
  pintarDisco($("ed-foto"), perfil.nome, perfil.foto);
  abrirFolha("bloco-editar");
  setupSeletor("#bloco-editar", "avatar-grid-ed", "ed-foto", true, dadosDoAvatar(perfil.foto)?.estilo || null);
};

async function aplicarFotoEditada(foto) {
  const av = dadosDoAvatar(foto);
  perfil = { ...perfil, foto, avatarEstilo: av?.estilo || null, avatarSeed: av?.seed || null };
  salvarPerfil(perfil);
  pintarIdentidade();
  pintarDisco($("ed-foto"), perfil.nome, perfil.foto);
  if (conta?.logado && av) {
    // Foto enviada do aparelho fica só local; avatar DiceBear vai para a conta.
    const r = await conta.salvarPerfilRemoto({ avatar_style: av.estilo, avatar_seed: av.seed });
    if (!r.ok && r.motivo !== "sem-conta") alert("Salvei neste aparelho, mas a conta recusou: " + r.motivo);
  }
}

$("ed-arquivo").addEventListener("change", async () => {
  const foto = await escolherFoto($("ed-arquivo"), $("ed-foto"), perfil.nome);
  if (foto) {
    fotoNova = foto;
    document.querySelectorAll("#avatar-grid-ed .avatar-opcao").forEach((b) => b.classList.remove("selecionado"));
    aplicarFotoEditada(foto);
  }
});

/* editar nome: folha curta */
$("editar-perfil").onclick = () => {
  $("ed-nome").value = perfil.nome;
  abrirFolha("folha-nome");
};

$("ed-salvar").onclick = async () => {
  const nome = $("ed-nome").value.trim();
  if (!nome) return;
  const destravar = travarBotao($("ed-salvar"), "Salvando…");
  if (!destravar) return;
  const av = dadosDoAvatar(perfil.foto);
  perfil = { ...perfil, nome: nome.slice(0, 24) };
  salvarPerfil(perfil);
  pintarIdentidade();
  fecharFolhas();
  avisar("Nome salvo.");
  if (conta?.logado) {
    const r = await conta.salvarPerfilRemoto({
      username: perfil.nome,
      ...(av ? { avatar_style: av.estilo, avatar_seed: av.seed } : {}),
    });
    if (!r.ok && r.motivo !== "sem-conta") alert("Salvei neste aparelho, mas a conta recusou: " + r.motivo);
  }
  destravar();
};
$("ed-nome").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("ed-salvar").click();
});

$("ver-codigo").onclick = () => {
  $("codigo-txt").textContent = codigoDe(perfil);
  abrirFolha("bloco-codigo");
};
$("copiar-codigo").onclick = async () => {
  try { await navigator.clipboard.writeText(codigoDe(perfil)); $("copiar-codigo").textContent = "Copiado!"; }
  catch { const r = document.createRange(); r.selectNodeContents($("codigo-txt")); getSelection().removeAllRanges(); getSelection().addRange(r); $("copiar-codigo").textContent = "Selecionado: copie"; }
  setTimeout(() => ($("copiar-codigo").textContent = "Copiar código"), 2500);
};

/* ---------- salas fixas ---------- */
const slugDe = (t) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

const erroFixa = (t) => { $("fx-erro").hidden = !t; $("fx-erro").textContent = t || ""; };

$("nova-fixa").addEventListener("submit", async (e) => {
  e.preventDefault();
  erroFixa("");
  const destravar = travarBotao(e.target.querySelector("button.btn.primario"), "Criando…");
  if (!destravar) return;
  let slug = slugDe($("fx-nome").value);
  if (slug.length < 4) slug = (slug + "-" + novoId()).replace(/^-/, "").slice(0, 40);
  try {
    await pedir("/api/salas", { slug, nome: $("fx-nome").value, senha: $("fx-senha").value });
    $("nova-fixa").reset();
    fecharFolhas();
    await carregarSalas();
    irPara("salas");
    avisar("Sala criada.");
  } catch (err) { erroFixa(err.message); }
  finally { destravar(); }
});

async function carregarSalas() {
  const lista = $("minhas");
  try {
    const { salas } = await pedir("/api/minhas-salas", {});
    lista.textContent = "";
    if (!salas.length) {
      const vazio = document.createElement("div");
      vazio.className = "vazio";
      const p = document.createElement("p");
      p.textContent = "Nenhuma sala fixa ainda.";
      const b = document.createElement("button");
      b.className = "btn primario grande";
      b.type = "button";
      b.textContent = "Criar minha primeira sala";
      b.onclick = abrirCriarSala;
      vazio.append(p, b);
      lista.append(vazio);
    }
    for (const s of salas) lista.append(linhaDe(s));
  } catch (err) {
    // Não apaga o que já estava na tela: mostra o erro com "tentar de novo".
    lista.querySelector(".salas-erro")?.remove();
    const caixa = document.createElement("div");
    caixa.className = "vazio salas-erro";
    const p = document.createElement("p");
    p.textContent = "Não consegui carregar suas salas: " + err.message;
    const b = document.createElement("button");
    b.className = "btn primario grande";
    b.type = "button";
    b.textContent = "Tentar de novo";
    b.onclick = () => { if (travarBotao(b, "Carregando…")) carregarSalas(); };
    caixa.append(p, b);
    lista.prepend(caixa);
  }
}

function linhaDe(s) {
  const li = document.createElement("div");
  li.className = "sala-linha";

  const abrir = document.createElement("button");
  abrir.className = "sala-abrir";
  abrir.type = "button";
  abrir.setAttribute("aria-label", `Ações de ${s.nome}`);
  const nome = document.createElement("strong");
  nome.textContent = s.nome + (s.comSenha ? "  🔒" : "");
  const dica = document.createElement("small");
  dica.textContent = "Toque para copiar, editar ou excluir";
  abrir.append(nome, dica);
  abrir.onclick = () => abrirAcoesSala(s);

  const entrar = document.createElement("a");
  entrar.className = "btn primario";
  entrar.href = "/sala/" + s.slug;
  entrar.textContent = "Entrar";

  li.append(abrir, entrar);
  return li;
}

function abrirAcoesSala(s) {
  salaAtual = s;
  $("folha-sala-nome").textContent = s.nome + (s.comSenha ? "  🔒" : "");
  $("folha-sala-link").textContent = `${location.origin}/sala/${s.slug}`;
  $("folha-sala-entrar").href = "/sala/" + s.slug;
  $("folha-sala-copiar").querySelector("strong").textContent = "Copiar link";
  abrirFolha("folha-sala");
}

$("folha-sala-copiar").onclick = async () => {
  if (!salaAtual) return;
  const url = `${location.origin}/sala/${salaAtual.slug}`;
  const rotulo = $("folha-sala-copiar").querySelector("strong");
  try { await navigator.clipboard.writeText(url); rotulo.textContent = "Link copiado!"; }
  catch { prompt("Copie o link:", url); }
  setTimeout(() => (rotulo.textContent = "Copiar link"), 2000);
};

$("folha-sala-editar").onclick = () => {
  if (!salaAtual) return;
  const s = salaAtual;
  fecharFolhas();
  const novoNome = prompt("Nome da sala:", s.nome);
  if (novoNome === null) return;
  const corpo = { nome: novoNome };
  const troca = prompt(s.comSenha ? "Nova senha (deixe vazio para REMOVER a senha, Cancelar para manter):" : "Senha (opcional, vazio = sem senha):", "");
  if (troca !== null) corpo.senha = troca;
  pedir(`/api/salas/${s.slug}/editar`, corpo).then(carregarSalas).catch((e) => alert(e.message));
};

$("folha-sala-excluir").onclick = () => {
  if (!salaAtual) return;
  const s = salaAtual;
  if (!confirm(`Excluir "${s.nome}"? O link deixa de funcionar e quem estiver dentro será desconectado.`)) return;
  fecharFolhas();
  pedir(`/api/salas/${s.slug}/excluir`, {}).then(carregarSalas).catch((e) => alert(e.message));
};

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
const abaInicial = location.hash.replace("#", "");
if (["inicio", "salas", "perfil"].includes(abaInicial)) irPara(abaInicial);
