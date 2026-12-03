/**
 * Configurações do chat editáveis pelo painel (aba "Chat" do Knight):
 *   - comandos desligados
 *   - moderação (palavras proibidas, bots de venda de viewers, links)
 *   - mensagens automáticas (a cada X min, só com o chat ativo)
 *   - o que zerar quando uma live nova começa (o painel detecta a live)
 *
 * Fica em data/chat-settings.json. O bot relê sozinho quando o ficheiro muda
 * (vale na hora, sem reiniciar). Sem dependências — o painel usa este módulo também.
 */

const fs = require('node:fs');
const path = require('node:path');
const { CATALOG } = require('./catalog');

const FILE = path.join(__dirname, '..', 'data', 'chat-settings.json');
const ACTIONS = ['delete', 'timeout', 'ban'];

const DEFAULTS = {
  commands: {
    disabled: []
  },
  moderation: {
    enabled: false,
    words: [],
    wordsAction: 'timeout',
    timeoutSec: 600,
    spamBots: true,
    spamAction: 'ban',
    extraSpam: [],
    links: false,
    linksAction: 'delete',
    allowedDomains: ['twitch.tv', 'clips.twitch.tv', 'youtube.com', 'youtu.be'],
    exemptSubs: true,
    warn: true
  },
  autoMessages: {
    enabled: false,
    intervalMin: 15,
    minLines: 5,
    messages: []
  },
  liveStart: {
    resetCounters: false,
    resetRequests: false,
    resetThanks: false
  }
};

const clone = (v) => JSON.parse(JSON.stringify(v));

function list(v, { max, itemMax, lower = true }) {
  if (!Array.isArray(v)) throw new Error('esperava uma lista');
  const out = [...new Set(v.map((x) => String(x).trim()).map((x) => (lower ? x.toLowerCase() : x)).filter(Boolean))];
  if (out.length > max) throw new Error(`máximo ${max} itens`);
  if (out.some((x) => x.length > itemMax)) throw new Error(`cada item com no máximo ${itemMax} caracteres`);
  return out;
}
const bool = (v, name) => {
  if (typeof v !== 'boolean') throw new Error(`${name}: esperava sim/não`);
  return v;
};
const action = (v, name) => {
  if (!ACTIONS.includes(v)) throw new Error(`${name}: ação inválida`);
  return v;
};

/**
 * Valida e completa. Lança Error com mensagem legível se algo estiver errado.
 * @param {object} input
 */
function sanitize(input = {}) {
  const errors = [];
  const out = clone(DEFAULTS);
  const tryset = (fn) => {
    try {
      fn();
    } catch (err) {
      errors.push(err.message);
    }
  };

  const known = new Set(CATALOG.map((c) => c.name));
  const c = input.commands || {};
  if (c.disabled !== undefined) {
    tryset(() => {
      out.commands.disabled = list(c.disabled, { max: 200, itemMax: 40 }).filter((n) => known.has(n));
    });
  }

  const m = input.moderation || {};
  const M = out.moderation;
  for (const k of ['enabled', 'spamBots', 'links', 'exemptSubs', 'warn']) {
    if (m[k] !== undefined) tryset(() => (M[k] = bool(m[k], k)));
  }
  for (const k of ['wordsAction', 'spamAction', 'linksAction']) {
    if (m[k] !== undefined) tryset(() => (M[k] = action(m[k], k)));
  }
  if (m.timeoutSec !== undefined) {
    tryset(() => {
      const n = Math.round(Number(m.timeoutSec));
      if (!Number.isFinite(n) || n < 1 || n > 1209600) throw new Error('timeout entre 1 s e 14 dias');
      M.timeoutSec = n;
    });
  }
  if (m.words !== undefined) tryset(() => (M.words = list(m.words, { max: 500, itemMax: 60 })));
  if (m.extraSpam !== undefined) tryset(() => (M.extraSpam = list(m.extraSpam, { max: 100, itemMax: 80 })));
  if (m.allowedDomains !== undefined) {
    tryset(() => (M.allowedDomains = list(m.allowedDomains, { max: 100, itemMax: 100 }).map((d) => d.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''))));
  }

  const a = input.autoMessages || {};
  const A = out.autoMessages;
  if (a.enabled !== undefined) tryset(() => (A.enabled = bool(a.enabled, 'mensagens automáticas')));
  if (a.intervalMin !== undefined) {
    tryset(() => {
      const n = Math.round(Number(a.intervalMin));
      if (!Number.isFinite(n) || n < 2 || n > 240) throw new Error('intervalo entre 2 e 240 minutos');
      A.intervalMin = n;
    });
  }
  if (a.minLines !== undefined) {
    tryset(() => {
      const n = Math.round(Number(a.minLines));
      if (!Number.isFinite(n) || n < 0 || n > 200) throw new Error('mínimo de mensagens entre 0 e 200');
      A.minLines = n;
    });
  }
  if (a.messages !== undefined) {
    tryset(() => {
      if (!Array.isArray(a.messages)) throw new Error('mensagens: esperava uma lista');
      const msgs = a.messages.map((x) => String(x).replace(/[\r\n]+/g, ' ').trim()).filter(Boolean);
      if (msgs.length > 30) throw new Error('máximo 30 mensagens automáticas');
      if (msgs.some((x) => x.length > 450)) throw new Error('cada mensagem automática com no máximo 450 caracteres');
      A.messages = msgs;
    });
  }

  const l = input.liveStart || {};
  for (const k of ['resetCounters', 'resetRequests', 'resetThanks']) {
    if (l[k] !== undefined) tryset(() => (out.liveStart[k] = bool(l[k], k)));
  }

  if (errors.length) throw new Error(errors.join(' · '));
  return out;
}

let cache = null;
let cacheMtime = -1;

/** Lê (com cache por mtime — barato o suficiente pra cada mensagem). */
function load() {
  let mtime = 0;
  try {
    mtime = fs.statSync(FILE).mtimeMs;
  } catch {
    mtime = 0;
  }
  if (cache && mtime === cacheMtime) return cache;
  cacheMtime = mtime;
  try {
    cache = mtime ? sanitize(JSON.parse(fs.readFileSync(FILE, 'utf8'))) : clone(DEFAULTS);
  } catch (err) {
    console.error(`[chat-settings] ficheiro inválido, usando o padrão: ${err.message}`);
    cache = clone(DEFAULTS);
  }
  return cache;
}

/** Grava (atómico). Devolve o que foi gravado. */
function save(input) {
  const clean = sanitize(input);
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(clean, null, 2)}\n`);
  fs.renameSync(tmp, FILE);
  cache = null;
  return clean;
}

function isDisabled(name) {
  return load().commands.disabled.includes(name);
}

module.exports = { FILE, DEFAULTS, ACTIONS, sanitize, load, save, isDisabled };
