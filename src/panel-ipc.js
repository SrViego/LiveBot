/**
 * Canal com o Painel Hallownest (só existe quando o bot é iniciado pelo painel).
 *
 * Usa o canal IPC do próprio Node (process.send / 'message') — sem portas de rede.
 * Se o LiveBot rodar no terminal (npm start), process.send não existe e nada disto liga.
 *
 * Painel → bot:
 *   { type: 'counter', key: 'morte'|'win'|'hype', op: 'inc'|'dec'|'reset' }
 *   { type: 'obs-sync' }                 reenvia os contadores pro OBS (depois de mudar a config)
 *   { type: 'requests', op: 'clear' }    zera a fila de pedidos
 *   { type: 'live-start', reset: { counters, requests, thanks } }  live nova começou (o painel detecta)
 *   { type: 'requests', op: 'remove', at } tira um pedido (identificado pela hora em que foi feito)
 * Bot → painel:
 *   { type: 'counters', counters, by }   sempre que um contador muda (chat, painel, !proximo…)
 *   { type: 'reply', id, ok, error? }    resposta a um pedido com id
 *   { type: 'modlog', entry }            ação da moderação automática
 */

const state = require('./state');
const obs = require('./obs');

const KEYS = new Set(['morte', 'win', 'hype']);

/** Manda uma mensagem pro painel (se o bot foi iniciado por ele). */
function notifyPanel(msg) {
  if (typeof process.send !== 'function') return;
  try {
    if (process.connected) process.send(msg);
  } catch {
    /* painel fechou */
  }
}

function attachPanelIpc({ log } = {}) {
  if (typeof process.send !== 'function') return { active: false };

  const send = notifyPanel;

  let last = JSON.stringify(state.get().counters || {});
  state.onChange((st) => {
    const now = JSON.stringify(st.counters || {});
    if (now === last) return;
    last = now;
    send({ type: 'counters', counters: st.counters });
  });

  process.on('message', async (m) => {
    if (!m || typeof m !== 'object') return;
    const reply = (ok, error) => m.id && send({ type: 'reply', id: m.id, ok, error });

    if (m.type === 'counter') {
      if (!KEYS.has(m.key) || !['inc', 'dec', 'reset'].includes(m.op)) return reply(false, 'pedido inválido');
      const s = state.get();
      s.counters ||= {};
      const cur = s.counters[m.key] || 0;
      s.counters[m.key] = m.op === 'reset' ? 0 : Math.max(0, cur + (m.op === 'inc' ? 1 : -1));
      state.persist();
      log?.(`painel: ${m.key} ${m.op === 'inc' ? '+1' : m.op === 'dec' ? '−1' : 'zerado'} → ${s.counters[m.key]}`);
      return reply(true);
    }

    if (m.type === 'requests') {
      const s = state.get();
      const before = (s.requests || []).length;
      if (m.op === 'clear') s.requests = [];
      else if (m.op === 'remove') s.requests = (s.requests || []).filter((r) => r.at !== m.at);
      else return reply(false, 'pedido inválido');
      state.persist();
      log?.(`painel: pedidos ${m.op === 'clear' ? 'zerados' : 'removido 1'} (${before} → ${s.requests.length})`);
      return reply(true);
    }

    if (m.type === 'live-start') {
      const s = state.get();
      const r = m.reset || {};
      const done = [];
      if (r.counters) {
        s.counters = { morte: 0, win: 0, hype: 0 };
        done.push('contadores');
      }
      if (r.requests) {
        s.requests = [];
        done.push('pedidos');
      }
      if (r.thanks) {
        s.thanks = { follow: 0, sub: 0, gift: 0, bits: 0, raid: 0, donation: 0 };
        done.push('agradecimentos');
      }
      if (done.length) state.persist();
      log?.(`painel: live nova começou${done.length ? ` — zerados: ${done.join(', ')}` : ''}`);
      return reply(true);
    }

    if (m.type === 'obs-sync') {
      const r = await obs.syncCounters({ force: true });
      return reply(r.ok !== false, r.error);
    }
  });

  // estado inicial
  send({ type: 'counters', counters: state.get().counters });
  return { active: true };
}

module.exports = { attachPanelIpc, notifyPanel };
