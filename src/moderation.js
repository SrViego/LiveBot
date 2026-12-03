/**
 * Moderação automática do chat (painel → Knight → Chat → Moderação).
 *
 * - palavras proibidas → apagar / timeout / ban (ação escolhida no painel)
 * - bots de venda de viewers/seguidores ("Best viewers on streamboo .com") → ban
 * - links de quem não é sub/VIP (opcional)
 *
 * Mods e a dona do canal nunca são afetados. As ações usam a API da Twitch (Helix):
 * o bot precisa ser MODERADOR do canal e o token precisa dos scopes
 * moderator:manage:banned_users + moderator:manage:chat_messages.
 */

const fs = require('node:fs');
const path = require('node:path');
const api = require('./twitch-api');
const settings = require('./chat-settings');

const LOG_FILE = path.join(__dirname, '..', 'data', 'modlog.json');
const LOG_MAX = 200;

/* ─────────────────────────── normalização ─────────────────────────── */

// letras "disfarçadas" que os bots usam (cirílico/grego parecidos com latim)
const HOMO = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', һ: 'h', к: 'k', м: 'm', т: 't', в: 'b', н: 'h',
  α: 'a', ε: 'e', ο: 'o', ρ: 'p', τ: 't', υ: 'u', ν: 'v', κ: 'k', ι: 'i'
};

/** marcas de acento + caracteres invisíveis (zero-width, BOM…), montado por código pra ficar legível */
const range = (a, b) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`;
const INVISIBLE = new RegExp(
  `[${range(0x300, 0x36f)}${range(0x200b, 0x200f)}${String.fromCharCode(0x2060, 0xfeff, 0x34f)}]`,
  'g'
);

/** minúsculas, sem acento, sem caracteres invisíveis, homóglifos → latim */
function norm(text) {
  const plain = String(text || '')
    .normalize('NFKD')
    .replace(INVISIBLE, '')
    .toLowerCase();
  let out = '';
  for (const ch of plain) out += ch.charCodeAt(0) > 127 ? (HOMO[ch] ?? ch) : ch;
  return out;
}

/* ─────────────────────────── detectores ─────────────────────────── */

// serviços de venda de viewers/follows que aparecem em spam na Twitch
const KNOWN_SPAM = [
  'streamboo', 'dogehype', 'bigfollows', 'streamrise', 'viewerlabs', 'twitchboost', 'streamviewers',
  'growyourstream', 'promotwitch', 'followerfy', 'buyfollowers', 'buyviewers', 'viewbot', 'streamskill',
  'twitchviewbot', 'cheapviewers', 'streamerboost', 'fanstwitch', 'viewerboost'
];
const SELL = /\b(buy|cheap|best|get|wanna|want|need|boost|promot\w*|compr\w*|barat\w*|ganh\w*|quer\w*|aument\w*)\b/;
const GOODS = /\b(viewers?|followers?|follows?|primes?|subs?|views?|espectador\w*|seguidor\w*|visualiza\w*|famous|famos\w*)\b/;
const LINKY = /(https?:\/\/|www\.|\b[a-z0-9-]{3,}\s?(\.|\(dot\)|\[dot\]| dot )\s?(com|ru|net|io|xyz|store|shop|top|online|pro|site|biz|cc|me|gg)\b|remove\s+(the\s+)?space|tire\s+o\s+espa)/;

/** É mensagem de bot vendendo viewers/seguidores? */
function isSpamBot(text, { firstMsg = false, extra = [] } = {}) {
  const t = norm(text);
  const compact = t.replace(/[^a-z0-9]/g, '');
  if (KNOWN_SPAM.some((k) => compact.includes(k))) return true;
  if (extra.some((k) => t.includes(k) || compact.includes(k.replace(/[^a-z0-9]/g, '')))) return true;
  const sell = SELL.test(t);
  const goods = GOODS.test(t);
  const linky = LINKY.test(t);
  if (sell && goods && linky) return true;
  // 1ª mensagem no canal falando de viewers + link já é suspeito demais
  if (firstMsg && goods && linky) return true;
  return false;
}

/** Palavra proibida (palavra inteira; frases com espaço por trecho). Devolve a palavra ou null. */
function badWord(text, words) {
  if (!words.length) return null;
  const t = norm(text);
  const tokens = new Set(t.split(/[^a-z0-9À-ɏ]+/).filter(Boolean));
  for (const w of words) {
    const nw = norm(w);
    if (nw.includes(' ') ? t.includes(nw) : tokens.has(nw)) return w;
  }
  return null;
}

const URL_RE = /\b(?:https?:\/\/)?((?:[a-z0-9-]+\.)+(?:com|net|org|io|gg|tv|be|ru|xyz|me|co|br|app|dev|ly|link|site|store|shop|top|online)\b)/gi;
function badLink(text, allowed) {
  for (const m of norm(text).matchAll(URL_RE)) {
    const host = m[1].replace(/^www\./, '');
    if (!allowed.some((d) => host === d || host.endsWith(`.${d}`))) return host;
  }
  return null;
}

/**
 * @returns {{ kind: 'spam'|'word'|'link', reason: string, action: 'delete'|'timeout'|'ban' } | null}
 */
function check(text, tags, { mod = false, subOrVip = false } = {}) {
  const cfg = settings.load().moderation;
  if (!cfg.enabled || mod) return null;
  if (cfg.spamBots && !subOrVip && isSpamBot(text, { firstMsg: tags?.['first-msg'] === true, extra: cfg.extraSpam })) {
    return { kind: 'spam', reason: 'bot de venda de viewers/seguidores', action: cfg.spamAction };
  }
  const w = badWord(text, cfg.words);
  if (w) return { kind: 'word', reason: `palavra proibida (${w})`, action: cfg.wordsAction };
  if (cfg.links && !(cfg.exemptSubs && subOrVip)) {
    const host = badLink(text, cfg.allowedDomains);
    if (host) return { kind: 'link', reason: `link não permitido (${host})`, action: cfg.linksAction };
  }
  return null;
}

/* ─────────────────────────── ações (Helix) ─────────────────────────── */

let ids = null;
async function getIds() {
  if (ids) return ids;
  const broadcaster = await api.getBroadcaster();
  const me = await api.getUserByLogin(process.env.TWITCH_USERNAME || '');
  if (!broadcaster || !me) throw new Error('não achei os IDs do canal/bot (TWITCH_CLIENT_ID certo?)');
  ids = { b: broadcaster.id, m: me.id };
  return ids;
}

function explain(r) {
  if (r.status === 401) return 'token sem permissão de moderação — reconecte a Twitch no painel';
  if (r.status === 403) return 'o bot não é moderador do canal (/mod no chat)';
  if (r.status === 400 && /already banned/i.test(r.error)) return null; // já estava banido: ok
  return r.error || `erro ${r.status}`;
}

/**
 * Executa a ação. Devolve { ok, error? }.
 * @param {'delete'|'timeout'|'ban'} action
 */
async function act(action, { userId, messageId, reason }) {
  if (!api.isReady()) return { ok: false, error: 'falta TWITCH_CLIENT_ID no .env' };
  let i;
  try {
    i = await getIds();
  } catch (err) {
    return { ok: false, error: err.message };
  }
  const q = `broadcaster_id=${i.b}&moderator_id=${i.m}`;
  let r;
  if (action === 'delete') {
    r = await api.helix(`/moderation/chat?${q}&message_id=${encodeURIComponent(messageId)}`, { method: 'DELETE' });
  } else {
    const data = { user_id: userId, reason: String(reason || '').slice(0, 500) };
    if (action === 'timeout') data.duration = settings.load().moderation.timeoutSec;
    r = await api.helix(`/moderation/bans?${q}`, { method: 'POST', body: { data } });
  }
  if (r.ok) return { ok: true };
  const error = explain(r);
  return error ? { ok: false, error } : { ok: true };
}

/* ─────────────────────────── registro ─────────────────────────── */

function readLog() {
  try {
    const j = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

function writeLog(entry) {
  const list = readLog();
  list.unshift(entry);
  list.length = Math.min(list.length, LOG_MAX);
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    const tmp = `${LOG_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list, null, 1));
    fs.renameSync(tmp, LOG_FILE);
  } catch {
    /* registro é opcional */
  }
  return entry;
}

const ACTION_TXT = { delete: 'mensagem apagada', timeout: 'timeout', ban: 'banido' };

/**
 * Checa e age. Devolve true se a mensagem foi tratada (não processar comandos).
 */
async function handle({ text, tags, mod, subOrVip, say, onLog }) {
  const hit = check(text, tags, { mod, subOrVip });
  if (!hit) return false;
  const login = tags.username;
  const name = tags['display-name'] || login;
  const res = await act(hit.action, { userId: tags['user-id'], messageId: tags.id, reason: `Knight: ${hit.reason}` });
  const entry = writeLog({
    t: Date.now(),
    user: name,
    login,
    kind: hit.kind,
    reason: hit.reason,
    action: hit.action,
    ok: res.ok,
    error: res.error || null,
    text: String(text).slice(0, 200)
  });
  onLog?.(entry);
  if (res.ok && settings.load().moderation.warn && hit.kind !== 'spam') {
    const txt = hit.action === 'ban' ? `${name} foi banido: ${hit.reason}.` : `@${name}, ${ACTION_TXT[hit.action]}: ${hit.reason}.`;
    await say?.(txt);
  }
  return true;
}

module.exports = { norm, isSpamBot, badWord, badLink, check, act, handle, readLog, LOG_FILE };
