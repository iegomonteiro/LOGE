// Perfil do Loge: nome + foto/avatar, guardado só neste navegador. Sem senha.
// O "código secreto" (token) prova ao servidor que você é o dono das suas salas fixas.
// Quem tiver o código vira você: trate como uma senha.

const CHAVE = "loge:perfil";
const FOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const AVATAR_RE = /^\/avatars_loge\/avatars\/(historicas|cinema|monstros)\/foto_\d{2}\.png$/;
// Avatares gerados pelo DiceBear (https://www.dicebear.com): a URL guarda estilo + seed,
// então o mesmo avatar aparece em qualquer aparelho sem hospedar imagem nenhuma.
export const CATEGORIAS_AVATAR = [
  { id: "pessoas", nome: "Pessoas", estilos: [
    { id: "notionists", nome: "Notionists" },
    { id: "notionists-neutral", nome: "Notionists neutro" },
    { id: "micah", nome: "Micah" },
    { id: "personas", nome: "Personas" },
    { id: "lorelei", nome: "Lorelei" },
    { id: "lorelei-neutral", nome: "Lorelei neutro" },
    { id: "dylan", nome: "Dylan" },
    { id: "miniavs", nome: "Miniavs" },
  ] },
  { id: "personagens", nome: "Personagens", estilos: [
    { id: "adventurer", nome: "Adventurer" },
    { id: "adventurer-neutral", nome: "Adventurer neutro" },
    { id: "avataaars", nome: "Avataaars" },
    { id: "avataaars-neutral", nome: "Avataaars neutro" },
    { id: "open-peeps", nome: "Open Peeps" },
    { id: "croodles", nome: "Croodles" },
    { id: "croodles-neutral", nome: "Croodles neutro" },
    { id: "big-smile", nome: "Big Smile" },
    { id: "big-ears", nome: "Big Ears" },
    { id: "big-ears-neutral", nome: "Big Ears neutro" },
  ] },
  { id: "robos", nome: "Robôs e divertidos", estilos: [
    { id: "bottts", nome: "Bottts" },
    { id: "bottts-neutral", nome: "Bottts neutro" },
    { id: "fun-emoji", nome: "Fun Emoji" },
    { id: "pixel-art", nome: "Pixel Art" },
    { id: "pixel-art-neutral", nome: "Pixel Art neutro" },
    { id: "thumbs", nome: "Thumbs" },
  ] },
  { id: "abstratos", nome: "Abstratos e iniciais", estilos: [
    { id: "shapes", nome: "Shapes" },
    { id: "rings", nome: "Rings" },
    { id: "glass", nome: "Glass" },
    { id: "identicon", nome: "Identicon" },
    { id: "initials", nome: "Iniciais" },
  ] },
];
export const ESTILOS_AVATAR = CATEGORIAS_AVATAR.flatMap((c) =>
  c.estilos.map((e) => ({ ...e, categoria: c.id })));
const DICEBEAR_RE = /^https:\/\/api\.dicebear\.com\/9\.x\/(notionists-neutral|adventurer-neutral|avataaars-neutral|pixel-art-neutral|croodles-neutral|big-ears-neutral|lorelei-neutral|bottts-neutral|notionists|adventurer|open-peeps|avataaars|big-smile|fun-emoji|pixel-art|identicon|personas|croodles|big-ears|initials|lorelei|miniavs|bottts|thumbs|shapes|micah|dylan|rings|glass)\/svg\?seed=([A-Za-z0-9_-]{1,64})$/;
export const urlAvatar = (estilo, seed) =>
  `https://api.dicebear.com/9.x/${estilo}/svg?seed=${encodeURIComponent(seed)}`;
export function dadosDoAvatar(foto) {
  const m = typeof foto === "string" && foto.match(DICEBEAR_RE);
  return m ? { estilo: m[1], seed: m[2] } : null;
}
export const fotoValida = (foto) =>
  typeof foto === "string" && (FOTO_RE.test(foto) || AVATAR_RE.test(foto) || DICEBEAR_RE.test(foto)) ? foto : null;

const hex = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");

export function lerPerfil() {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE));
    if (p && /^[a-f0-9]{16}$/.test(p.id) && /^[a-f0-9]{32}$/.test(p.token) && typeof p.nome === "string") {
      const foto = fotoValida(p.foto);
      const av = dadosDoAvatar(foto);
      return { id: p.id, token: p.token, nome: p.nome.slice(0, 24), foto,
               avatarEstilo: av?.estilo || null, avatarSeed: av?.seed || null };
    }
  } catch {}
  return null;
}

export function salvarPerfil(p) {
  try { localStorage.setItem(CHAVE, JSON.stringify(p)); return true; } catch { return false; }
}

export const sairDoPerfil = () => { try { localStorage.removeItem(CHAVE); } catch {} };

export const novoPerfil = (nome, foto) => ({ id: hex(8), token: hex(16), nome: nome.trim().slice(0, 24), foto: foto || null });

// O que vai ao servidor para provar quem é o dono (nunca a foto nem o nome aqui)
export const credenciais = (p) => ({ id: p.id, token: p.token });

// Código de recuperação: id + token em grupos de 6 letras/números, fácil de copiar e colar
export const codigoDe = (p) => (p.id + p.token).match(/.{1,6}/g).join("-");

export function perfilDoCodigo(texto, nome, foto) {
  const bruto = String(texto).trim().toLowerCase();
  // Só o formato do código: 48 hexadecimais, com ou sem hífens/espaços entre os grupos.
  // Qualquer outro caractere invalida — nada de "recuperar" com código colado errado.
  if (!/^[a-f0-9]+(?:[-\s][a-f0-9]+)*$/.test(bruto)) return null;
  const h = bruto.replace(/[-\s]/g, "");
  if (h.length !== 48) return null;
  return { id: h.slice(0, 16), token: h.slice(16), nome: nome.trim().slice(0, 24), foto: foto || null };
}

// Reduz a foto escolhida para um quadrado de 128 px (cerca de 8 mil caracteres), cortando o excesso do centro
export async function reduzirFoto(arquivo) {
  const bmp = await createImageBitmap(arquivo);
  const lado = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  c.getContext("2d").drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, 128, 128);
  bmp.close?.();
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < 30_000) return url;
  }
  throw new Error("foto");
}

/* ---------- bolinha com foto ou inicial ---------- */
const PALETAS = [
  ["#7a4a35", "#3d2418"],
  ["#2f5560", "#16292f"],
  ["#5b4678", "#2a2038"],
  ["#6a5a2e", "#2f2713"],
  ["#3f6a52", "#1b2f24"],
];

export function corDe(texto) {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETAS[h % PALETAS.length];
}

export function pintarDisco(disco, nome, foto) {
  disco.textContent = "";
  if (fotoValida(foto)) {
    disco.style.background = `center / cover no-repeat url("${foto}")`;
    return;
  }
  const [c1, c2] = corDe(nome);
  disco.style.background = `radial-gradient(circle at 30% 25%, ${c1}, ${c2})`;
  const inicial = document.createElement("span");
  inicial.textContent = (nome.trim()[0] || "?").toUpperCase();
  disco.append(inicial);
}

// Opções do seletor: 24 seeds por estilo do DiceBear (o botão "Embaralhar" troca as seeds)
const SEEDS = ["cine", "loge", "pipoca", "tela", "noite", "filme", "sofa", "luz", "cena", "palco", "vinil", "lua",
  "estrela", "maratona", "ingresso", "poltrona", "projetor", "roteiro", "elenco", "creditos", "estreia", "sessao", "trilha", "final"];
export const avataresDoEstilo = (estilo, sufixo = "") =>
  SEEDS.map((s) => urlAvatar(estilo, sufixo ? `${s}-${sufixo}` : s));
export const AVATARES = Object.fromEntries(ESTILOS_AVATAR.map((e) => [e.id, avataresDoEstilo(e.id)]));
export const CATEGORIAS = CATEGORIAS_AVATAR;
