/**
 * Mensagens automáticas (painel → Knight → Chat → Mensagens automáticas).
 *
 * A cada `intervalMin` minutos manda a próxima mensagem da lista (em rodízio),
 * mas só se o chat teve pelo menos `minLines` mensagens desde a última —
 * assim o bot não fala sozinho com a live parada.
 */

const settings = require('./chat-settings');
const state = require('./state');
const { formatMeta } = require('./session');

let linesSince = 0;
let lastSentAt = Date.now();
let index = 0;

/** Chamado a cada mensagem de gente no chat. */
function noteLine() {
  linesSince += 1;
}

function render(text) {
  const s = state.get();
  return text
    .replace(/\{jogo\}|\{game\}/gi, s.currentGame || 'jogo surpresa')
    .replace(/\{meta\}/gi, s.meta || formatMeta(s) || '—')
    .replace(/\{mortes\}/gi, String(s.counters?.morte || 0));
}

/** Próxima mensagem se estiver na hora (puro, pra testar). */
function due(now = Date.now()) {
  const a = settings.load().autoMessages;
  if (!a.enabled || !a.messages.length) return null;
  if (now - lastSentAt < a.intervalMin * 60_000) return null;
  if (linesSince < a.minLines) return null;
  const text = a.messages[index % a.messages.length];
  index = (index + 1) % a.messages.length;
  lastSentAt = now;
  linesSince = 0;
  return render(text);
}

function start({ say }) {
  const timer = setInterval(() => {
    const msg = due();
    if (msg) say(msg);
  }, 30_000);
  if (typeof timer.unref === 'function') timer.unref();
  return { stop: () => clearInterval(timer) };
}

/** só pros testes */
function _reset({ lines = 0, sentAt = Date.now(), idx = 0 } = {}) {
  linesSince = lines;
  lastSentAt = sentAt;
  index = idx;
}

module.exports = { start, noteLine, due, render, _reset };
