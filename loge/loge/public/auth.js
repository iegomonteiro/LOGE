// Contas do Loge (Supabase Auth + tabela profiles).
// Sem as chaves em supabase-config.js, nada aqui roda: o site segue com
// perfil local/convidado, exatamente como antes. Com as chaves, o login
// sincroniza nome e avatar entre aparelhos; as salas fixas continuam
// ligadas ao perfil local (id + token) deste navegador.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "/supabase-config.js";
import { pintarDisco, urlAvatar } from "/perfil.js";

const $ = (id) => document.getElementById(id);
export const contaConfigurada = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
// Provedor Google ainda não ativado no Supabase: botão escondido para não gerar erro cru.
// Ao ativar (Authentication → Providers → Google), mude para true.
const GOOGLE_CONFIGURADO = false;

function traduzErro(msg = "") {
  if (/invalid login credentials/i.test(msg)) return "E-mail ou senha incorretos.";
  if (/already registered/i.test(msg)) return "Esse e-mail já tem conta. Tente entrar.";
  if (/password should be at least/i.test(msg)) return "A senha precisa ter pelo menos 6 caracteres.";
  if (/valid email/i.test(msg)) return "Confira o e-mail digitado.";
  if (/email not confirmed/i.test(msg)) return "Confirme seu e-mail pelo link que enviamos e tente de novo.";
  if (/duplicate|unique/i.test(msg)) return "Esse nome de usuário já está em uso.";
  return msg || "Algo deu errado. Tente de novo.";
}

export function iniciarConta({ aoLogar, aoSair } = {}) {
  const modal = $("conta-modal");
  const erro = (t) => { $("conta-erro").hidden = !t; $("conta-erro").textContent = t || ""; };
  const aviso = (t) => { $("conta-aviso").hidden = !t; $("conta-aviso").textContent = t || ""; };

  let supabase = null;
  let usuario = null;
  let perfilRemoto = null;
  $("conta-google").hidden = !GOOGLE_CONFIGURADO;
  $("conta-ou").hidden = !GOOGLE_CONFIGURADO;
  // Sem sessão guardada neste aparelho, não há o que esperar: mostra Entrar/Criar já.
  // Com sessão guardada, espera o Supabase confirmar para não piscar "Entrar" para quem está logado.
  const temSessaoGuardada = (() => {
    try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch { return false; }
  })();
  if (!contaConfigurada || !temSessaoGuardada) $("conta-acoes").hidden = false;
  else setTimeout(() => { if (!usuario) pintarBarra(); }, 6000); // CDN travou: não deixa a barra vazia para sempre

  const abrirModal = (modo) => {
    modal.hidden = false;
    erro(""); aviso("");
    $("form-entrar").hidden = modo !== "entrar";
    $("form-criar").hidden = modo !== "criar";
    if (!contaConfigurada) {
      aviso("As contas ainda estão sendo ligadas. Por enquanto, use o perfil neste aparelho ou a sala rápida — nada muda para você.");
    }
    (modo === "criar" ? $("criar-nome") : $("entrar-email"))?.focus();
  };
  const fecharModal = () => { modal.hidden = true; };

  $("conta-entrar").onclick = () => abrirModal("entrar");
  $("conta-criar").onclick = () => abrirModal("criar");
  $("conta-fechar").onclick = fecharModal;
  modal.addEventListener("click", (e) => { if (e.target === modal) fecharModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharModal(); });
  $("ir-criar").onclick = () => abrirModal("criar");
  $("ir-entrar").onclick = () => abrirModal("entrar");

  function pintarBarra() {
    const logado = Boolean(usuario && perfilRemoto);
    $("conta-acoes").hidden = logado;
    $("conta-usuario").hidden = !logado;
    if (logado) {
      $("conta-nome").textContent = perfilRemoto.username;
      pintarDisco($("conta-foto"), perfilRemoto.username,
        urlAvatar(perfilRemoto.avatar_style, perfilRemoto.avatar_seed));
    }
  }

  async function carregarPerfil() {
    if (!supabase || !usuario) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", usuario.id).maybeSingle();
    perfilRemoto = data || null;
    if (!perfilRemoto) {
      // Conta antiga ou trigger que não rodou: cria o perfil agora.
      const nome = (usuario.user_metadata?.username || usuario.email?.split("@")[0] || "Convidado").slice(0, 24);
      const { data: novo } = await supabase.from("profiles")
        .insert({ id: usuario.id, username: nome }).select().single();
      perfilRemoto = novo || { username: nome, avatar_style: "notionists", avatar_seed: "loge" };
    }
    pintarBarra();
    aoLogar?.(perfilRemoto);
  }

  async function garantirCliente() {
    if (supabase || !contaConfigurada) return supabase;
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    supabase.auth.onAuthStateChange(async (_evento, sessao) => {
      usuario = sessao?.user || null;
      if (usuario) await carregarPerfil();
      else { perfilRemoto = null; pintarBarra(); aoSair?.(); }
    });
    const { data } = await supabase.auth.getSession();
    usuario = data.session?.user || null;
    if (usuario) await carregarPerfil(); else pintarBarra();
    return supabase;
  }

  if (contaConfigurada) garantirCliente().catch(() => pintarBarra());
  else pintarBarra();
  const travarForm = (form, texto) => {
    const b = form.querySelector("button.btn.primario");
    if (!b || b.disabled) return null;
    const antes = b.textContent;
    b.disabled = true; b.setAttribute("aria-busy", "true"); b.textContent = texto;
    return () => { b.disabled = false; b.removeAttribute("aria-busy"); b.textContent = antes; };
  };

  $("form-entrar").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!contaConfigurada) return abrirModal("entrar");
    erro("");
    const destravar = travarForm(e.target, "Entrando…");
    if (!destravar) return;
    try {
      const sb = await garantirCliente();
      const { error } = await sb.auth.signInWithPassword({
        email: $("entrar-email").value.trim(), password: $("entrar-senha").value,
      });
      if (error) return erro(traduzErro(error.message));
      fecharModal();
    } finally { destravar(); }
  });

  $("form-criar").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!contaConfigurada) return abrirModal("criar");
    erro("");
    const nome = $("criar-nome").value.trim().slice(0, 24);
    if (!nome) return erro("Escolha um nome de usuário.");
    const destravar = travarForm(e.target, "Criando…");
    if (!destravar) return;
    try {
      const sb = await garantirCliente();
      const { data, error } = await sb.auth.signUp({
        email: $("criar-email").value.trim(),
        password: $("criar-senha").value,
        options: { data: { username: nome } },
      });
      if (error) return erro(traduzErro(error.message));
      if (!data.session) aviso("Conta criada! Confirme pelo link no seu e-mail e depois entre.");
      else fecharModal();
    } finally { destravar(); }
  });

  // Login com Google: pronto no código; só funciona depois de ativar o
  // provedor Google no painel do Supabase (Authentication → Providers).
  $("conta-google").onclick = async () => {
    if (!GOOGLE_CONFIGURADO) return;
    if (!contaConfigurada) return abrirModal("entrar");
    const sb = await garantirCliente();
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: location.origin + "/" },
    });
    if (error) erro(traduzErro(error.message));
  };

  $("conta-sair").onclick = async () => {
    if (supabase) await supabase.auth.signOut();
    usuario = null; perfilRemoto = null; pintarBarra(); aoSair?.();
  };

  return {
    configurado: contaConfigurada,
    get logado() { return Boolean(usuario && perfilRemoto); },
    // Salva nome/avatar editados na home de volta na conta (se houver conta).
    async salvarPerfilRemoto({ username, avatar_style, avatar_seed }) {
      if (!supabase || !usuario) return { ok: false, motivo: "sem-conta" };
      const campos = {};
      if (username) campos.username = username.slice(0, 24);
      if (avatar_style) campos.avatar_style = avatar_style;
      if (avatar_seed) campos.avatar_seed = avatar_seed;
      const { data, error } = await supabase.from("profiles")
        .update(campos).eq("id", usuario.id).select().single();
      if (error) return { ok: false, motivo: traduzErro(error.message) };
      perfilRemoto = data;
      pintarBarra();
      return { ok: true };
    },
  };
}
