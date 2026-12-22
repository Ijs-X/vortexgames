/* Vortex Games · contas (Firebase Auth + Firestore)
   Tudo opcional: sem login o site funciona exatamente como antes (saves ficam no navegador).
   Com login: o progresso dos jogos sincroniza entre aparelhos e o recorde entra no ranking. */
(() => {
'use strict';
if (window.__contaOn) return; window.__contaOn = 1;

// ---------- configuração ----------
const CFG = {
  apiKey: "AIzaSyCTgIn8tRgBrVM9bBuchfwK4hpLyi4PyfM",
  authDomain: "vortex-games-91e14.firebaseapp.com",
  projectId: "vortex-games-91e14",
  storageBucket: "vortex-games-91e14.firebasestorage.app",
  messagingSenderId: "571735029942",
  appId: "1:571735029942:web:ab0e4fe41d05a895c00e17"
};
const FB_V = '10.14.1';
// chaves do localStorage que o Vortex sincroniza (as mesmas que o painel de saves do site lê)
const SYNC = ['abyssal_save', 'spellbound_meta', 'sbr_3d_desert_save_v2', 'lumi_save_v1', 'ember-save-v1', 'vortex-rumble',
  'kindle-save-v1', 'faisca-best-v1', 'vortex-snake', 'vortex-opened', 'vortex-konami', 'vortex-levi', 'vortex-ach'];
const MAXNUM = ['faisca-best-v1', 'vortex-snake', 'vortex-konami'];           // números: vale o maior
const UNIAO = ['vortex-opened', 'vortex-levi', 'vortex-ach'];                  // listas/objetos: junta tudo
const AVATARES = ['🔥', '🌀', '👾', '🎮', '🐉', '🦊', '🐺', '🐸', '🐙', '🦄', '🚀', '⭐', '🌙', '⚡', '🍀', '💎', '🎸', '🧙', '🤖', '👻'];

// ---------- utilidades ----------
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lsg = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
const lss = (k, v) => { try { localStorage.setItem(k, v); return true } catch (e) { return false } };
const lsd = k => { try { localStorage.removeItem(k) } catch (e) { } };
const J = k => { try { return JSON.parse(lsg(k) || 'null') } catch (e) { return null } };
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + '.' + s.length.toString(36) };
const ft = sec => { if (!(sec > 0)) return '--'; const m = Math.floor(sec / 60), s = Math.floor(sec % 60), c = Math.floor(sec * 100 % 100); return m + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0') };
const fnum = n => { n = +n || 0; if (n < 1e6) return String(Math.floor(n)); const e = Math.floor(Math.log10(n)); return (n / 10 ** e).toFixed(2) + 'e' + e };
const meta = () => { const m = J('vortex-sync-meta'); return m && typeof m === 'object' ? m : {} };
const saveMeta = m => lss('vortex-sync-meta', JSON.stringify(m));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nomeLimpo = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const nomeOk = s => /^[\p{L}\p{N} _.\-]{3,16}$/u.test(s);

// ---------- recordes que entram no ranking (lidos dos saves, sem mexer nos jogos) ----------
const METRICAS = [
  { id: 'drizzle', nome: 'DRIZZLE', get: () => { const v = +lsg('faisca-best-v1'); return v > 0 ? { ord: v, txt: v + ' pts' } : null } },
  { id: 'spellbound', nome: 'Spellbound', get: () => { const b = J('spellbound_meta'); return b && b.best > 0 ? { ord: b.best, txt: b.best + 'º andar' } : null } },
  { id: 'rumble', nome: 'VORTEX RUMBLE', get: () => { const f = J('vortex-rumble'); return f && f.wins > 0 ? { ord: f.wins, txt: f.wins + ' vitórias' } : null } },
  { id: 'ember', nome: 'EMBER', get: () => { const e = J('ember-save-v1'); const n = e && e.rooms ? Object.keys(e.rooms).length : 0; return n > 0 ? { ord: n, txt: n + '/24 salas' } : null } },
  { id: 'lumi', nome: 'LUMI', get: () => { const d = J('lumi_save_v1'); const n = d && d.done ? Object.keys(d.done).length : 0; return n > 0 ? { ord: n, txt: n + '/30 lanternas' } : null } },
  { id: 'abyssal', nome: 'Abyssal', get: () => { const a = J('abyssal_save'); if (!a || !a.team) return null; const p = a.pearls || 0, c = Object.keys(a.caught || {}).length; return p || c ? { ord: p * 1000 + c, txt: p + '/8 pérolas · ' + c + ' capturadas' } : null } },
  { id: 'iron-frontier', nome: 'Iron Frontier', get: () => { const c = J('sbr_3d_desert_save_v2'); const t = c && c.records && c.records.classic; return t > 0 ? { ord: -t, txt: ft(t) } : null } },
  { id: 'snake', nome: 'Snake secreto', get: () => { const v = +lsg('vortex-snake'); return v > 0 ? { ord: v, txt: v + ' pts' } : null } }
];

// descrição curta de um save (pra mostrar na tela de conflito)
function descreve(chave, str) {
  let o = null; try { o = JSON.parse(str) } catch (e) { }
  switch (chave) {
    case 'abyssal_save': return o ? (o.name || 'treinador') + ' · ' + (o.pearls || 0) + '/8 pérolas · ' + Object.keys(o.caught || {}).length + ' capturadas' : '?';
    case 'spellbound_meta': return o ? 'melhor andar ' + (o.best || 0) + ' · ' + (o.runs || 0) + ' partidas' : '?';
    case 'sbr_3d_desert_save_v2': return o && o.stats ? (o.stats.races || 0) + ' corridas · ' + (o.stats.wins || 0) + ' vitórias' : '?';
    case 'lumi_save_v1': return o ? Object.keys(o.done || {}).length + '/30 lanternas' : '?';
    case 'ember-save-v1': return o ? Object.keys(o.rooms || {}).length + '/24 salas · ' + (o.deaths || 0) + ' mortes' : '?';
    case 'vortex-rumble': return o ? (o.wins || 0) + ' vitórias · ' + (o.matches || 0) + ' partidas' : '?';
    case 'kindle-save-v1': return o ? fnum(o.total) + ' brasas no total · ' + (o.resets || 0) + ' renascimentos' : '?';
    default: return String(str).slice(0, 40);
  }
}
const NOMEJOGO = { abyssal_save: 'Abyssal', spellbound_meta: 'Spellbound', sbr_3d_desert_save_v2: 'Iron Frontier', lumi_save_v1: 'LUMI', 'ember-save-v1': 'EMBER', 'vortex-rumble': 'VORTEX RUMBLE', 'kindle-save-v1': 'KINDLE' };

// junta dois valores quando dá pra decidir sozinho (números e listas); null = precisa perguntar
function mescla(chave, a, b) {
  try {
    if (MAXNUM.includes(chave)) return String(Math.max(+a || 0, +b || 0));
    if (UNIAO.includes(chave)) {
      const x = JSON.parse(a), y = JSON.parse(b);
      if (Array.isArray(x) && Array.isArray(y)) return JSON.stringify([...new Set([...x, ...y])]);
      if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) return JSON.stringify({ ...y, ...x });
      return b;
    }
  } catch (e) { return b }
  return null;
}

// ---------- mensagens de erro em português ----------
function msgErro(e) {
  const c = (e && (e.code || e.message) || '') + '';
  const t = {
    'auth/invalid-email': 'Esse e-mail não parece certo.',
    'auth/missing-email': 'Digite o e-mail.',
    'auth/missing-password': 'Digite a senha.',
    'auth/user-not-found': 'Não achei conta com esse e-mail.',
    'auth/wrong-password': 'Senha errada.',
    'auth/invalid-credential': 'E-mail ou senha errados.',
    'auth/invalid-login-credentials': 'E-mail ou senha errados.',
    'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Tente entrar.',
    'auth/weak-password': 'Senha fraca: use pelo menos 6 caracteres.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem internet (ou o Firebase não respondeu). Tente de novo.',
    'auth/popup-closed-by-user': 'Você fechou a janela do Google antes de terminar.',
    'auth/cancelled-popup-request': 'A janela do Google foi cancelada.',
    'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups pra este site.',
    'auth/unauthorized-domain': 'Este endereço do site ainda não foi autorizado no Firebase (Authentication › Configurações › Domínios autorizados).',
    'auth/operation-not-allowed': 'Esse tipo de login ainda não foi ligado no Firebase (Authentication › Método de login).',
    'auth/requires-recent-login': 'Por segurança, saia, entre de novo e repita essa ação.',
    'auth/user-disabled': 'Essa conta foi desativada.',
    'permission-denied': 'O Firebase recusou (confira se as regras do Firestore foram publicadas).',
    'unavailable': 'O Firebase está fora do ar ou sem internet. Tente de novo.'
  };
  for (const k in t) if (c.includes(k)) return t[k];
  if (/Failed to fetch|dynamically imported|Importing a module|NetworkError|load failed/i.test(c)) return 'Não consegui carregar o Firebase (sem internet?).';
  return 'Algo deu errado (' + c.slice(0, 80) + ').';
}

// ---------- backend (Firebase de verdade; os testes trocam por um falso) ----------
function backendReal() {
  let M = null;
  const load = async () => {
    if (M) return M;
    const b = 'https://www.gstatic.com/firebasejs/' + FB_V + '/';
    const [a, au, fs] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-auth.js'), import(b + 'firebase-firestore.js')]);
    const app = a.initializeApp(CFG);
    M = { au, fs, auth: au.getAuth(app), db: fs.getFirestore(app) };
    return M;
  };
  const U = u => u ? { uid: u.uid, email: u.email || '', nome: u.displayName || '' } : null;
  return {
    async init() { await load(); },
    onAuth(cb) { return M.au.onAuthStateChanged(M.auth, u => cb(U(u))) },
    async signUp(email, pw) { return U((await M.au.createUserWithEmailAndPassword(M.auth, email, pw)).user) },
    async signIn(email, pw) { return U((await M.au.signInWithEmailAndPassword(M.auth, email, pw)).user) },
    async google() { return U((await M.au.signInWithPopup(M.auth, new M.au.GoogleAuthProvider())).user) },
    async reset(email) { await M.au.sendPasswordResetEmail(M.auth, email) },
    async signOut() { await M.au.signOut(M.auth) },
    async getProfile(uid) { const s = await M.fs.getDoc(M.fs.doc(M.db, 'users', uid)); return s.exists() ? s.data() : null },
    async setProfile(uid, p) { await M.fs.setDoc(M.fs.doc(M.db, 'users', uid), p) },
    async getSaves(uid) { const s = await M.fs.getDocs(M.fs.collection(M.db, 'users', uid, 'saves')); const o = {}; s.forEach(d => { o[d.id] = d.data() }); return o },
    async putSave(uid, chave, v) { await M.fs.setDoc(M.fs.doc(M.db, 'users', uid, 'saves', chave), v) },
    async putRank(jogo, uid, d) { await M.fs.setDoc(M.fs.doc(M.db, 'ranking', jogo, 'entradas', uid), d) },
    async getRank(jogo, n) {
      const q = M.fs.query(M.fs.collection(M.db, 'ranking', jogo, 'entradas'), M.fs.orderBy('ord', 'desc'), M.fs.limit(n));
      const s = await M.fs.getDocs(q); const l = []; s.forEach(d => l.push({ uid: d.id, ...d.data() })); return l;
    },
    async deleteAll(uid) {
      const sv = await M.fs.getDocs(M.fs.collection(M.db, 'users', uid, 'saves'));
      for (const d of sv.docs) await M.fs.deleteDoc(d.ref);
      for (const m of METRICAS) { try { await M.fs.deleteDoc(M.fs.doc(M.db, 'ranking', m.id, 'entradas', uid)) } catch (e) { } }
      await M.fs.deleteDoc(M.fs.doc(M.db, 'users', uid));
      await M.au.deleteUser(M.auth.currentUser);
    }
  };
}
const B = window.__CONTA_MOCK || backendReal();

// ---------- estado ----------
const S = {
  user: null, perfil: null, aberto: false, aba: 'login', ocupado: false, erro: '', info: '', pendNome: '',
  sync: { estado: 'off', quando: 0, msg: '' }, conf: null, travado: false,
  rk: { jogo: 'drizzle', cache: {}, carregando: false }
};
let pronto = null, sincOcupado = false, ultimoPull = 0;

function toast(m, ms) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el) }
  el.textContent = m; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms || 2800);
}

// ---------- fluxo de usuário ----------
const garante = () => pronto || (pronto = B.init().then(() => { B.onAuth(aoMudarUsuario) }).catch(e => { pronto = null; throw e }));

async function aoMudarUsuario(u) {
  S.user = u;
  if (!u) {
    S.perfil = null; S.sync = { estado: 'off', quando: 0, msg: '' }; S.conf = null;
    lsd('vortex-conta-on'); lsd('vortex-conta-nome'); lsd('vortex-conta-avatar');
    if (S.aberto && !['login', 'criar', 'esqueci'].includes(S.aba)) S.aba = 'login';
    pinta(); return;
  }
  lss('vortex-conta-on', '1');
  try { S.perfil = await B.getProfile(u.uid) } catch (e) { S.perfil = null }
  if (!S.perfil && S.pendNome) {
    try { S.perfil = await gravaPerfil(u.uid, S.pendNome, AVATARES[Math.floor(Math.random() * 6)]) } catch (e) { }
  }
  S.pendNome = '';
  if (S.perfil) { lss('vortex-conta-nome', S.perfil.nome); lss('vortex-conta-avatar', S.perfil.avatar || '🔥') }
  if (!S.perfil) { S.aba = 'novo'; abre() }
  else if (S.aberto && ['login', 'criar', 'esqueci'].includes(S.aba)) { S.aba = 'perfil'; toast('Bem-vindo, ' + S.perfil.nome + '!') }
  pinta();
  await sincroniza(true);
}

async function gravaPerfil(uid, nome, avatar) {
  const p = { nome, avatar, criado: (S.perfil && S.perfil.criado) || Date.now() };
  await B.setProfile(uid, p); return p;
}

// ---------- sincronização do progresso ----------
async function sincroniza(inicial) {
  if (!S.user || sincOcupado) return;
  sincOcupado = true; S.sync.estado = 'sync'; pintaBadge();
  try {
    const uid = S.user.uid, nuvem = await B.getSaves(uid);
    const m = meta(); if (m.uid !== uid) { m.uid = uid; m.b = {}; m.r = {} } m.b = m.b || {}; m.r = m.r || {};
    const conf = [], sobe = [], desce = [];
    for (const k of SYNC) {
      const L = lsg(k), C = nuvem[k] && typeof nuvem[k].v === 'string' ? nuvem[k].v : null;
      if (L == null && C == null) continue;
      if (C == null) { sobe.push([k, L]); continue }
      if (L == null) { desce.push([k, C]); continue }
      if (L === C) { m.b[k] = hash(L); continue }
      const hl = hash(L), hc = hash(C), base = m.b[k];
      if (base === hl) desce.push([k, C]);
      else if (base === hc) sobe.push([k, L]);
      else {
        const mg = mescla(k, L, C);
        if (mg != null) { if (mg !== L) { guardaBackup(k, L); lss(k, mg) } sobe.push([k, mg]) }
        else conf.push({ k, L, C, escolha: 'nuvem' });
      }
    }
    for (const [k, C] of desce) { const L = lsg(k); if (L != null) guardaBackup(k, L); lss(k, C); m.b[k] = hash(C) }
    saveMeta(m);
    S.sync.pendentes = conf.map(c => c.k);
    await envia(sobe.map(([k]) => k), m);
    if (conf.length) { S.conf = conf; S.aba = 'conflito'; abre() }
    await enviaRanking();
    S.sync = { estado: conf.length ? 'conf' : 'ok', quando: Date.now(), msg: '', pendentes: S.sync.pendentes };
    ultimoPull = Date.now();
    if (desce.length) { window.dispatchEvent(new Event('storage')); toast('Progresso da nuvem carregado neste aparelho') }
    else if (inicial && sobe.length) toast('Progresso deste aparelho salvo na sua conta');
  } catch (e) { S.sync = { estado: 'erro', quando: Date.now(), msg: msgErro(e), pendentes: S.sync.pendentes } }
  finally { sincOcupado = false; pintaBadge(); if (S.aberto) pinta() }
}
function guardaBackup(k, v) { lss('vortex-bkp-' + k, v) }

async function envia(chaves, m) {
  const uid = S.user.uid; m = m || meta();
  for (const k of chaves) {
    const v = lsg(k); if (v == null) continue;
    if (v.length > 340000) { if (!envia.avisou) { envia.avisou = 1; toast('Um save está grande demais pra nuvem e ficou só neste aparelho') } continue }
    await B.putSave(uid, k, { v, t: Date.now() });
    m.b[k] = hash(v);
  }
  saveMeta(m);
}

// sobe o que mudou desde a última sincronização
async function sobeMudancas() {
  if (!S.user || sincOcupado || S.sync.estado === 'off') return;
  const m = meta(); if (m.uid !== S.user.uid) return; m.b = m.b || {};
  const bloq = S.sync.pendentes || [];
  const mudou = SYNC.filter(k => { const v = lsg(k); return v != null && !bloq.includes(k) && m.b[k] !== hash(v) });
  if (!mudou.length && !(await temRecordeNovo())) return;
  sincOcupado = true;
  try { await envia(mudou, m); await enviaRanking(); S.sync = { ...S.sync, estado: 'ok', quando: Date.now(), msg: '' } }
  catch (e) { S.sync = { ...S.sync, estado: 'erro', quando: Date.now(), msg: msgErro(e) } }
  finally { sincOcupado = false; pintaBadge(); if (S.aberto && S.aba === 'conta') pinta() }
}

// traz mudanças feitas em outro aparelho (só com nenhum jogo aberto, pra não pisar no save em andamento)
function jogoAberto() { const o = document.getElementById('ov'); return !!(o && o.classList.contains('on')) }
async function puxaSeParado() {
  if (!S.user || jogoAberto() || Date.now() - ultimoPull < 60000 || S.conf) return;
  await sincroniza(false);
}

// ---------- ranking ----------
async function temRecordeNovo() {
  const m = meta(); const r = m.r || {};
  return METRICAS.some(x => { const v = x.get(); return v && (r[x.id] == null || v.ord > r[x.id]) });
}
async function enviaRanking(forcaNome) {
  if (!S.user || !S.perfil) return;
  const uid = S.user.uid, m = meta(); if (m.uid !== uid) return; m.r = m.r || {};
  for (const x of METRICAS) {
    const v = x.get(); if (!v) continue;
    const jaTem = m.r[x.id];
    if (jaTem != null && (v.ord < jaTem || (v.ord === jaTem && !forcaNome))) continue;
    const ord = v.ord;
    try {
      await B.putRank(x.id, uid, { ord, txt: v.txt.slice(0, 40), nome: S.perfil.nome, avatar: S.perfil.avatar || '🔥', t: Date.now() });
      m.r[x.id] = ord; delete S.rk.cache[x.id];
    } catch (e) {
      // se a nuvem já tem um recorde melhor (outro aparelho), só anota pra não insistir
      if (String(e && e.code).includes('permission-denied')) m.r[x.id] = Math.max(v.ord, m.r[x.id] == null ? -Infinity : m.r[x.id]); else throw e;
    }
  }
  saveMeta(m);
}
async function carregaRank(jogo) {
  const c = S.rk.cache[jogo];
  if (c && Date.now() - c.t < 45000) return;
  S.rk.carregando = true; pinta();
  try { S.rk.cache[jogo] = { t: Date.now(), l: await B.getRank(jogo, 20), erro: '' } }
  catch (e) { S.rk.cache[jogo] = { t: Date.now(), l: [], erro: msgErro(e) } }
  S.rk.carregando = false; if (S.aberto && S.aba === 'ranking') pinta();
}

// ---------- ações dos botões ----------
async function acao(nome, el) {
  S.erro = ''; S.info = '';
  const f = el && el.closest('form'), val = n => f && f.elements[n] ? f.elements[n].value : '';
  try {
    if (nome === 'fechar') return fecha();
    if (nome === 'aba') { S.aba = el.dataset.v; if (S.aba === 'ranking') carregaRank(S.rk.jogo); return pinta() }
    if (nome === 'jogo') { S.rk.jogo = el.dataset.v; carregaRank(S.rk.jogo); return pinta() }
    if (nome === 'avatar') { f.dataset.av = el.dataset.v; f.querySelectorAll('.av').forEach(b => b.classList.toggle('sel', b === el)); return }
    if (nome === 'esc') { const c = S.conf[+el.dataset.i]; c.escolha = el.dataset.v; return pinta() }
    S.ocupado = true; pinta();
    await garante();
    if (nome === 'entrar') await B.signIn(val('email').trim(), val('senha'));
    else if (nome === 'criar') {
      const n = nomeLimpo(val('nome')); if (!nomeOk(n)) throw { code: 'x', texto: 'O nome precisa ter de 3 a 16 letras, números, espaço, _ . ou -' };
      S.pendNome = n; await B.signUp(val('email').trim(), val('senha'));
    }
    else if (nome === 'google') await B.google();
    else if (nome === 'esqueci') { await B.reset(val('email').trim()); S.info = 'Mandei um e-mail pra você criar uma senha nova (olhe também o spam).'; S.aba = 'login' }
    else if (nome === 'novo' || nome === 'perfil') {
      const n = nomeLimpo(val('nome')); if (!nomeOk(n)) throw { code: 'x', texto: 'O nome precisa ter de 3 a 16 letras, números, espaço, _ . ou -' };
      const av = f.dataset.av || (S.perfil && S.perfil.avatar) || '🔥';
      const mudouNome = !S.perfil || S.perfil.nome !== n || S.perfil.avatar !== av;
      S.perfil = await gravaPerfil(S.user.uid, n, av);
      lss('vortex-conta-nome', n); lss('vortex-conta-avatar', av);
      S.info = 'Perfil salvo!'; if (nome === 'novo') { S.aba = 'perfil'; toast('Bem-vindo, ' + n + '!') }
      if (mudouNome) { await enviaRanking(true); sincroniza(false) }
    }
    else if (nome === 'sync') { ultimoPull = 0; await sincroniza(false); S.info = S.sync.estado === 'ok' ? 'Tudo sincronizado!' : '' }
    else if (nome === 'sair') { if (confirm('Sair da conta? O progresso salvo neste aparelho continua aqui.')) { await B.signOut(); S.aba = 'login'; toast('Você saiu da conta') } }
    else if (nome === 'limpar') {
      if (confirm('Apagar o progresso dos jogos SÓ DESTE APARELHO? O que está salvo na sua conta não é apagado.')) {
        SYNC.forEach(lsd); const m = meta(); m.b = {}; saveMeta(m); window.dispatchEvent(new Event('storage')); S.info = 'Progresso deste aparelho apagado.';
      }
    }
    else if (nome === 'excluir') {
      if (confirm('EXCLUIR a conta? Isso apaga o progresso na nuvem, o seu lugar no ranking e o login. Não dá pra desfazer.') && confirm('Tem certeza mesmo? O progresso neste aparelho continua aqui.')) {
        await B.deleteAll(S.user.uid); lsd('vortex-sync-meta'); S.aba = 'login'; toast('Conta excluída');
      }
    }
    else if (nome === 'resolver') await resolveConflitos();
  } catch (e) { S.erro = e && e.texto ? e.texto : msgErro(e) }
  S.ocupado = false; pinta();
}

async function resolveConflitos() {
  const m = meta(); m.b = m.b || {}; const subir = [];
  for (const c of S.conf) {
    if (c.escolha === 'nuvem') { guardaBackup(c.k, c.L); lss(c.k, c.C); m.b[c.k] = hash(c.C) }
    else { subir.push(c.k) }
  }
  saveMeta(m); await envia(subir, m);
  S.conf = null; S.sync = { ...S.sync, estado: 'ok', quando: Date.now(), pendentes: [] };
  window.dispatchEvent(new Event('storage'));
  S.aba = 'perfil'; toast('Progresso resolvido!');
  await enviaRanking();
}

// ---------- interface ----------
const CSS = `
.cta-b{position:relative}.cta-b .vnm{max-width:110px;overflow:hidden;text-overflow:ellipsis}
.cta-b i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-left:7px;background:#6d6480}
.cta-b i.ok{background:#3ee27a}.cta-b i.sync{background:#f2b705;animation:bl 1s steps(1) infinite}.cta-b i.erro{background:#ff5d6c}.cta-b i.conf{background:#f2b705}
@media(max-width:560px){.cta-b .vnm,.cta-b i{display:none}}
.cta{position:fixed;inset:0;z-index:125;background:rgba(5,4,8,.78);display:flex;align-items:center;justify-content:center;padding:14px;backdrop-filter:blur(3px)}
.cta[hidden]{display:none}
.cta .cb{position:relative;width:min(460px,100%);max-height:min(92vh,720px);overflow:auto;background:var(--bg2,#121018);border:2px solid var(--p,#8b5cf6);box-shadow:0 14px 50px rgba(0,0,0,.6);padding:20px 20px 18px}
.cta h2{margin:0 0 4px;font:30px/1 var(--hud,monospace);color:var(--p2,#c4b5fd);letter-spacing:.04em}
.cta p.s{margin:0 0 14px;color:var(--mut,#a39cb2);font-size:14px;line-height:1.45}
.cta .vx{position:absolute;top:8px;right:8px;width:34px;height:34px;border:1px solid var(--line,#2d2738);background:var(--bg3,#1c1824);color:var(--ink,#eee);cursor:pointer;font:18px var(--hud,monospace)}
.cta .tabs{display:flex;gap:6px;margin:12px 0 14px;flex-wrap:wrap}
.cta .tabs button,.cta .chip{border:1px solid var(--line,#2d2738);background:var(--bg3,#1c1824);color:var(--mut,#a39cb2);font:20px var(--hud,monospace);padding:4px 12px;cursor:pointer}
.cta .tabs button.sel,.cta .chip.sel{border-color:var(--p,#8b5cf6);color:#fff;background:var(--p3,#4c2a94)}
.cta label{display:block;margin:10px 0 4px;font:19px var(--hud,monospace);color:var(--p2,#c4b5fd);letter-spacing:.04em}
.cta input[type=text],.cta input[type=email],.cta input[type=password]{width:100%;box-sizing:border-box;padding:10px 12px;background:#0b0a10;border:1px solid var(--line,#2d2738);color:var(--ink,#eee);font:16px Inter,system-ui,sans-serif}
.cta input:focus{outline:2px solid var(--p,#8b5cf6);outline-offset:1px}
.cta .vbtn{display:block;width:100%;margin-top:14px;padding:11px 14px;border:2px solid var(--p,#8b5cf6);background:var(--p3,#4c2a94);color:#fff;font:24px var(--hud,monospace);letter-spacing:.05em;cursor:pointer}
.cta .vbtn:hover:not(:disabled){background:var(--p,#8b5cf6)}.cta .vbtn:disabled{opacity:.55;cursor:wait}
.cta .vbtn.gg{background:#fff;color:#222;border-color:#fff;font:600 15px Inter,system-ui,sans-serif}
.cta .vbtn.dd{border-color:#ff5d6c;background:transparent;color:#ff8f99;font-size:20px}
.cta .vbtn.mm{background:transparent;color:var(--p2,#c4b5fd);font-size:20px;border-color:var(--line,#2d2738)}
.cta .er{margin:12px 0 0;padding:9px 11px;border:1px solid #ff5d6c;background:rgba(255,93,108,.1);color:#ffb3ba;font-size:14px}
.cta .if{margin:12px 0 0;padding:9px 11px;border:1px solid #3ee27a;background:rgba(62,226,122,.08);color:#a8f0c1;font-size:14px}
.cta .lk{background:none;border:0;color:var(--p2,#c4b5fd);text-decoration:underline;cursor:pointer;font:14px Inter,system-ui,sans-serif;padding:8px 0 0}
.cta .ou{text-align:center;color:var(--mut,#a39cb2);font-size:13px;margin:12px 0 0}
.cta .avs{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin-top:4px}
.cta .av{aspect-ratio:1;border:1px solid var(--line,#2d2738);background:var(--bg3,#1c1824);font-size:20px;cursor:pointer;padding:0}
.cta .av.sel{border-color:var(--p,#8b5cf6);background:var(--p3,#4c2a94)}
.cta .vrk{margin-top:10px}.cta .rr{display:grid;grid-template-columns:34px 30px 1fr auto;gap:8px;align-items:center;padding:7px 8px;border-bottom:1px solid var(--line,#2d2738)}
.cta .rr.me{background:rgba(139,92,246,.18);border-color:var(--p,#8b5cf6)}
.cta .rr b{font:22px var(--hud,monospace);color:var(--p2,#c4b5fd)}.cta .rr span.n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cta .rr em{font-style:normal;color:var(--mut,#a39cb2);font-size:13px;white-space:nowrap}
.cta .vvz{padding:18px 8px;text-align:center;color:var(--mut,#a39cb2);font-size:14px}
.cta .cf{border:1px solid var(--line,#2d2738);padding:10px;margin-top:10px}
.cta .cf h3{margin:0 0 6px;font:22px var(--hud,monospace);color:var(--p2,#c4b5fd)}
.cta .vopt{display:block;width:100%;text-align:left;margin-top:6px;padding:8px 10px;border:1px solid var(--line,#2d2738);background:var(--bg3,#1c1824);color:var(--ink,#eee);cursor:pointer;font:14px Inter,system-ui,sans-serif}
.cta .vopt.sel{border-color:#3ee27a;background:rgba(62,226,122,.1)}.cta .vopt b{display:block;font:19px var(--hud,monospace);color:var(--p2,#c4b5fd)}
.cta .vst{display:flex;align-items:center;gap:8px;padding:10px;border:1px solid var(--line,#2d2738);background:var(--bg3,#1c1824);font-size:14px}
.cta .vst i{width:10px;height:10px;border-radius:50%;background:#6d6480;flex:none}.cta .vst i.ok{background:#3ee27a}.cta .vst i.sync{background:#f2b705}.cta .vst i.erro{background:#ff5d6c}.cta .vst i.conf{background:#f2b705}
.cta .fine{margin-top:14px;color:#7d7590;font-size:12.5px;line-height:1.45}
`;

let raiz = null, botao = null;
function monta() {
  if (raiz) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  raiz = document.createElement('div'); raiz.className = 'cta'; raiz.hidden = true; raiz.id = 'cta';
  raiz.innerHTML = '<div class="cb" role="dialog" aria-modal="true" aria-labelledby="cta-t"></div>';
  document.body.append(raiz);
  raiz.addEventListener('click', e => {
    if (e.target === raiz) return fecha();
    const el = e.target.closest('[data-a]'); if (!el) return;
    if (el.tagName === 'BUTTON' && el.type === 'submit') return; // submit é tratado no evento submit
    e.preventDefault(); acao(el.dataset.a, el);
  });
  raiz.addEventListener('submit', e => { e.preventDefault(); const f = e.target; acao(f.dataset.f, f) });
  addEventListener('keydown', e => { if (e.key === 'Escape' && S.aberto) fecha() });
  // botão no cabeçalho
  botao = document.createElement('button'); botao.type = 'button'; botao.className = 'hud-b cta-b'; botao.id = 'acc';
  const snd = document.getElementById('snd');
  if (snd && snd.parentNode) snd.parentNode.insertBefore(botao, snd); else { const h = document.querySelector('.top .w') || document.body; h.append(botao) }
  botao.addEventListener('click', () => { abre() });
  pintaBadge();
}
function abre() {
  monta(); S.aberto = true; raiz.hidden = false; document.body.style.overflow = 'hidden';
  if (S.user && ['login', 'criar', 'esqueci'].includes(S.aba)) S.aba = 'perfil';
  if (!S.user && !['login', 'criar', 'esqueci'].includes(S.aba)) S.aba = 'login';
  if (S.aba === 'ranking') carregaRank(S.rk.jogo);
  pinta();
  if (!S.user) garante().catch(() => { });   // já carrega o Firebase enquanto a pessoa digita
}
function fecha() { S.aberto = false; if (raiz) raiz.hidden = true; document.body.style.overflow = ''; S.erro = ''; S.info = '' }
function pintaBadge() {
  if (!botao) return;
  const nome = lsg('vortex-conta-nome'), av = lsg('vortex-conta-avatar') || '👤';
  const logado = S.user || (lsg('vortex-conta-on') === '1' && nome);
  const est = S.user ? S.sync.estado : 'off';
  botao.innerHTML = logado ? `<span>${esc(av)}</span><span class="vnm">&nbsp;${esc(nome || '')}</span><i class="${est}" title="${est === 'ok' ? 'Sincronizado' : est === 'sync' ? 'Sincronizando…' : est === 'erro' ? 'Erro ao sincronizar' : est === 'conf' ? 'Precisa de uma decisão' : ''}"></i>` : '<span>👤</span><span class="vnm">&nbsp;ENTRAR</span>';
  botao.setAttribute('aria-label', logado ? 'Minha conta' : 'Entrar ou criar conta');
}
const quando = t => { if (!t) return 'ainda não'; const s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'agora há pouco' : s < 60 ? 'há ' + s + ' s' : s < 3600 ? 'há ' + Math.round(s / 60) + ' min' : 'há ' + Math.round(s / 3600) + ' h' };

function pinta() {
  pintaBadge(); if (!S.aberto || !raiz) return;
  const cb = raiz.querySelector('.cb'), d = S.ocupado ? ' disabled' : '';
  const msg = (S.erro ? `<div class="er" role="alert">${esc(S.erro)}</div>` : '') + (S.info ? `<div class="if" role="status">${esc(S.info)}</div>` : '');
  const x = '<button class="vx" data-a="fechar" aria-label="Fechar" type="button">✕</button>';
  const abas = a => `<div class="tabs" role="tablist">${[['perfil', 'PERFIL'], ['ranking', 'RANKING'], ['conta', 'CONTA']].map(([v, t]) => `<button type="button" role="tab" data-a="aba" data-v="${v}" class="${a === v ? 'sel' : ''}">${t}</button>`).join('')}</div>`;
  const googleOk = /^https?:$/.test(location.protocol);
  let h = '';
  if (!S.user && S.aba !== 'esqueci') {
    const criar = S.aba === 'criar';
    h = `${x}<h2 id="cta-t">${criar ? 'CRIAR CONTA' : 'ENTRAR'}</h2>
<p class="s">${criar ? 'Salve seu progresso na nuvem, jogue em qualquer aparelho e entre no ranking.' : 'Entre pra continuar seu progresso em qualquer aparelho.'}</p>
<div class="tabs" role="tablist"><button type="button" role="tab" data-a="aba" data-v="login" class="${criar ? '' : 'sel'}">ENTRAR</button><button type="button" role="tab" data-a="aba" data-v="criar" class="${criar ? 'sel' : ''}">CRIAR CONTA</button></div>
<form data-f="${criar ? 'criar' : 'entrar'}" novalidate>
${criar ? '<label for="c-nome">NOME DE JOGADOR</label><input id="c-nome" name="nome" type="text" maxlength="16" autocomplete="nickname" placeholder="aparece no ranking">' : ''}
<label for="c-email">E-MAIL</label><input id="c-email" name="email" type="email" autocomplete="email" inputmode="email">
<label for="c-senha">SENHA</label><input id="c-senha" name="senha" type="password" autocomplete="${criar ? 'new-password' : 'current-password'}" ${criar ? 'placeholder="mínimo 6 caracteres"' : ''}>
<button class="vbtn" type="submit"${d}>${S.ocupado ? 'AGUARDE…' : criar ? 'CRIAR CONTA' : 'ENTRAR'}</button></form>
${googleOk ? `<div class="ou">ou</div><button class="vbtn gg" type="button" data-a="google"${d}>Continuar com o Google</button>` : ''}
${criar ? '' : '<button class="lk" type="button" data-a="aba" data-v="esqueci">Esqueci minha senha</button>'}
${msg}
<p class="fine">Sem conta, tudo continua funcionando e salvo só neste aparelho. Seu nome de jogador e avatar aparecem no ranking; o e-mail nunca aparece.</p>`;
  } else if (!S.user) {
    h = `${x}<h2 id="cta-t">RECUPERAR SENHA</h2><p class="s">Digite o e-mail da conta e eu mando um link pra criar uma senha nova.</p>
<form data-f="esqueci" novalidate><label for="c-email">E-MAIL</label><input id="c-email" name="email" type="email" autocomplete="email" inputmode="email">
<button class="vbtn" type="submit"${d}>ENVIAR LINK</button></form><button class="lk" type="button" data-a="aba" data-v="login">Voltar</button>${msg}`;
  } else if (S.aba === 'novo' || S.aba === 'perfil') {
    const novo = S.aba === 'novo', p = S.perfil || {}, av = p.avatar || '🔥';
    const sug = novo ? nomeLimpo((S.user.nome || '').split(' ')[0]).slice(0, 16) : p.nome || '';
    h = `${x}<h2 id="cta-t">${novo ? 'ESCOLHA SEU NOME' : (esc(p.avatar || '🔥') + ' ' + esc(p.nome || ''))}</h2>
<p class="s">${novo ? 'Esse nome aparece no ranking. Dá pra mudar depois.' : esc(S.user.email || 'conta Google')}</p>${novo ? '' : abas('perfil')}
<form data-f="${novo ? 'novo' : 'perfil'}" data-av="${esc(av)}" novalidate>
<label for="c-nome">NOME DE JOGADOR</label><input id="c-nome" name="nome" type="text" maxlength="16" autocomplete="nickname" value="${esc(sug)}">
<label>AVATAR</label><div class="avs">${AVATARES.map(a => `<button type="button" class="av${a === av ? ' sel' : ''}" data-a="avatar" data-v="${a}" aria-label="Avatar ${a}">${a}</button>`).join('')}</div>
<button class="vbtn" type="submit"${d}>${S.ocupado ? 'SALVANDO…' : 'SALVAR'}</button></form>${msg}`;
  } else if (S.aba === 'ranking') {
    const c = S.rk.cache[S.rk.jogo];
    let lista = '';
    if (S.rk.carregando && !c) lista = '<div class="vvz">Carregando…</div>';
    else if (c && c.erro) lista = `<div class="er">${esc(c.erro)}</div>`;
    else if (!c || !c.l.length) lista = '<div class="vvz">Ninguém no ranking desse jogo ainda. Seja o primeiro!</div>';
    else lista = c.l.map((r, i) => `<div class="rr${r.uid === S.user.uid ? ' me' : ''}"><b>${i + 1}º</b><span>${esc(r.avatar || '🔥')}</span><span class="n">${esc(r.nome || '?')}</span><em>${esc(r.txt || '')}</em></div>`).join('');
    h = `${x}<h2 id="cta-t">RANKING</h2><p class="s">Os melhores de cada jogo. Seu recorde entra sozinho quando você joga.</p>${abas('ranking')}
<div class="tabs" role="tablist" aria-label="Jogo">${METRICAS.map(m => `<button class="chip${m.id === S.rk.jogo ? ' sel' : ''}" type="button" data-a="jogo" data-v="${m.id}">${esc(m.nome)}</button>`).join('')}</div>
<div class="vrk">${lista}</div>`;
  } else if (S.aba === 'conflito' && S.conf) {
    h = `${x}<h2 id="cta-t">QUAL PROGRESSO MANTER?</h2><p class="s">Achei progresso diferente neste aparelho e na nuvem. Escolha qual vale pra cada jogo. O outro fica guardado como cópia de segurança neste aparelho.</p>
${S.conf.map((c, i) => `<div class="cf"><h3>${esc(NOMEJOGO[c.k] || c.k)}</h3>
<button type="button" class="vopt${c.escolha === 'nuvem' ? ' sel' : ''}" data-a="esc" data-i="${i}" data-v="nuvem"><b>☁ DA NUVEM</b>${esc(descreve(c.k, c.C))}</button>
<button type="button" class="vopt${c.escolha === 'local' ? ' sel' : ''}" data-a="esc" data-i="${i}" data-v="local"><b>💻 DESTE APARELHO</b>${esc(descreve(c.k, c.L))}</button></div>`).join('')}
<button class="vbtn" type="button" data-a="resolver"${d}>${S.ocupado ? 'AGUARDE…' : 'CONFIRMAR'}</button>${msg}`;
  } else { // conta
    const e = S.sync.estado, tx = { ok: 'Sincronizado ' + quando(S.sync.quando), sync: 'Sincronizando…', erro: 'Erro: ' + (S.sync.msg || ''), conf: 'Esperando você escolher o progresso', off: 'Desligado' }[e];
    h = `${x}<h2 id="cta-t">MINHA CONTA</h2><p class="s">${esc(S.user.email || 'conta Google')}</p>${abas('conta')}
<div class="vst"><i class="${e}"></i><span>${esc(tx)}</span></div>
<button class="vbtn" type="button" data-a="sync"${d}>SINCRONIZAR AGORA</button>
<button class="vbtn mm" type="button" data-a="sair"${d}>SAIR DA CONTA</button>
<button class="vbtn mm" type="button" data-a="limpar"${d}>LIMPAR PROGRESSO DESTE APARELHO</button>
<button class="vbtn dd" type="button" data-a="excluir"${d}>EXCLUIR MINHA CONTA</button>${msg}
<p class="fine">Dica: jogue em um aparelho de cada vez. O progresso sobe sozinho a cada poucos segundos e quando você fecha o jogo.</p>`;
  }
  const antes = document.activeElement && document.activeElement.name;
  cb.innerHTML = h;
  const alvo = (antes && cb.querySelector(`[name="${antes}"]`)) || cb.querySelector('input:not([type=hidden])') || cb.querySelector('.x');
  if (alvo && !(S.aba === 'perfil' && !antes)) try { alvo.focus({ preventScroll: true }) } catch (e) { }
}

// ---------- gatilhos ----------
let adia = null;
const agenda = () => { clearTimeout(adia); adia = setTimeout(sobeMudancas, 8000) };
addEventListener('storage', e => { if (!e || !e.key || SYNC.includes(e.key)) agenda() });   // jogo (iframe) salvou algo
setInterval(sobeMudancas, 30000);
document.addEventListener('visibilitychange', () => { if (document.hidden) sobeMudancas(); else puxaSeParado() });
addEventListener('pagehide', () => { sobeMudancas() });

function inicia() {
  monta();
  // se a pessoa já estava logada, restaura a sessão sem esperar clique (carrega o SDK depois que a página assentou)
  if (lsg('vortex-conta-on') === '1') setTimeout(() => garante().catch(e => { S.sync = { estado: 'erro', quando: Date.now(), msg: msgErro(e) }; pintaBadge() }), 1200);
}
window.Conta = { abrir: abre, sincronizar: () => sincroniza(false), estado: () => ({ user: S.user, perfil: S.perfil, sync: S.sync }) };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicia); else inicia();
})();
