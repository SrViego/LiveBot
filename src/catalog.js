/**
 * Catálogo dos comandos nativos do Knight (LiveBot).
 * Usado pra: ligar/desligar pelo painel, montar o !comandos e resolver apelidos.
 * `mod: true` = só moderadores usam (pros outros o comando é ignorado).
 */

const CATALOG = [
  // ── conversa ──
  { name: 'comandos', aliases: ['commands', 'ajuda', 'help'], group: 'Conversa', desc: 'Lista os comandos' },
  { name: 'oi', aliases: ['ola', 'olá', 'hello', 'hey'], group: 'Conversa', desc: 'Cumprimenta quem chamou' },
  { name: 'citacao', aliases: ['citação', 'quote', 'lore'], group: 'Conversa', desc: 'Citação de Hallownest' },
  { name: 'lurk', aliases: ['lurkando'], group: 'Conversa', desc: 'Avisa que a pessoa está só assistindo' },
  { name: 'uptime', aliases: [], group: 'Conversa', desc: 'Há quanto tempo a live está no ar' },
  { name: 'ping', aliases: [], group: 'Conversa', desc: 'Testa se o bot está vivo' },
  { name: 'tema', aliases: ['theme'], group: 'Conversa', desc: 'Tema de cores do terminal do bot' },

  // ── jogos ──
  { name: 'jogo', aliases: ['game', 'jogando', 'playing'], group: 'Jogos', desc: 'Jogo atual' },
  { name: 'jogos', aliases: ['playlist', 'lista', 'roteiro'], group: 'Jogos', desc: 'Lista de jogos da live' },
  { name: 'setjogo', aliases: ['setgame', 'jogonow'], group: 'Jogos', desc: 'Troca o jogo atual', mod: true },
  { name: 'addjogo', aliases: ['addgame'], group: 'Jogos', desc: 'Põe um jogo na lista', mod: true },
  { name: 'rmjogo', aliases: ['deljogo', 'remjogo'], group: 'Jogos', desc: 'Tira um jogo da lista', mod: true },
  { name: 'setlista', aliases: ['setplaylist'], group: 'Jogos', desc: 'Define a lista inteira', mod: true },
  { name: 'proximo', aliases: ['próximo', 'next', 'nextgame'], group: 'Jogos', desc: 'Vai pro próximo jogo', mod: true },
  { name: 'anterior', aliases: ['prev', 'prevgame'], group: 'Jogos', desc: 'Volta pro jogo anterior', mod: true },
  { name: 'dica', aliases: ['note', 'setdica'], group: 'Jogos', desc: 'Nota/dica do jogo atual' },

  // ── contadores ──
  { name: 'morte', aliases: ['mortes', 'death', 'deaths'], group: 'Contadores', desc: 'Mortes (mod soma +1)' },
  { name: 'win', aliases: ['wins', 'vitoria', 'vitória'], group: 'Contadores', desc: 'Vitórias (mod soma +1)' },
  { name: 'hype', aliases: ['hypetrain'], group: 'Contadores', desc: 'Contador de hype (qualquer um soma)' },
  { name: 'stats', aliases: ['contadores'], group: 'Contadores', desc: 'Todos os contadores' },
  { name: 'reset', aliases: ['resetcontadores'], group: 'Contadores', desc: 'Zera contadores', mod: true },

  // ── apoio ──
  { name: 'pix', aliases: ['doar', 'donate', 'cafe', 'café', 'apoio'], group: 'Apoio', desc: 'Como apoiar a live' },
  { name: 'apoios', aliases: ['thanks', 'obrigados'], group: 'Apoio', desc: 'Agradecimentos da sessão' },
  { name: 'obrigado', aliases: ['agradecimento', 'thx'], group: 'Apoio', desc: 'Agradece alguém', mod: true },
  { name: 'meta', aliases: ['goal'], group: 'Apoio', desc: 'Meta da live' },
  { name: 'setmeta', aliases: [], group: 'Apoio', desc: 'Define a meta', mod: true },
  { name: 'meta+', aliases: ['metaadd', 'addmeta'], group: 'Apoio', desc: 'Soma na meta', mod: true },
  { name: 'meta-', aliases: ['metasub'], group: 'Apoio', desc: 'Tira da meta', mod: true },

  // ── pedidos ──
  { name: 'pedido', aliases: ['request', 'sugestao', 'sugestão'], group: 'Pedidos', desc: 'Pedir jogo/desafio' },
  { name: 'pedidos', aliases: ['requests', 'fila'], group: 'Pedidos', desc: 'Fila de pedidos' },
  { name: 'proximopedido', aliases: ['próximopedido', 'nextpedido'], group: 'Pedidos', desc: 'Atende o próximo pedido', mod: true },

  // ── live ──
  { name: 'titulo', aliases: ['title'], group: 'Live', desc: 'Título da live' },
  { name: 'settitulo', aliases: ['settitle'], group: 'Live', desc: 'Muda o título', mod: true },
  { name: 'brb', aliases: [], group: 'Live', desc: 'Modo "já volto"', mod: true },
  { name: 'voltar', aliases: ['back', 'voltei'], group: 'Live', desc: 'Sai do "já volto"', mod: true },
  { name: 'so', aliases: ['shoutout'], group: 'Live', desc: 'Shoutout pra outro canal', mod: true },
  { name: 'poll', aliases: ['enquete'], group: 'Live', desc: 'Enquete da Twitch', mod: true },
  { name: 'pred', aliases: ['prediction', 'aposta'], group: 'Live', desc: 'Palpite da Twitch', mod: true },
  { name: 'obs', aliases: ['obsstatus'], group: 'Live', desc: 'Estado do OBS', mod: true },
  { name: 'cena', aliases: ['scene'], group: 'Live', desc: 'Troca a cena do OBS', mod: true }
];

const byWord = new Map();
for (const c of CATALOG) for (const w of [c.name, ...c.aliases]) byWord.set(w, c);

/** Nome canônico de uma palavra (`mortes` → `morte`) ou null se não é nativo. */
function canonical(word) {
  return byWord.get(String(word || '').toLowerCase())?.name || null;
}

module.exports = { CATALOG, canonical };
