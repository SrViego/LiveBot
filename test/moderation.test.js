const test = require('node:test');
const assert = require('node:assert/strict');
const m = require('../src/moderation');
const cs = require('../src/chat-settings');
const catalog = require('../src/catalog');

test('detecta bots de venda de viewers (inclusive disfarçados)', () => {
  for (const t of [
    'Best viewers on streamboo .com',
    'Wanna become famous? Buy followers, primes and viewers on bigfollows .com',
    'Вest vіеwеrs оn strеаmbоо.соm', // letras cirílicas
    'I want to offer promotion of your channel, viewers, followers. Go to wаtсhеr .shop',
    'compre já seguidores baratos em bigfollows'
  ]) assert.equal(m.isSpamBot(t), true, t);
});

test('não confunde conversa normal com spam', () => {
  for (const t of ['oi gente boa live!', 'quantos viewers tem agora?', 'segue o canal do meu amigo twitch.tv/fulano', 'comprei o jogo ontem'])
    assert.equal(m.isSpamBot(t), false, t);
  assert.equal(m.isSpamBot('viewers em promo.com', { firstMsg: true }), true, '1ª mensagem com viewers+link é suspeita');
});

test('palavras proibidas: palavra inteira, sem acento/maiúscula, frases', () => {
  assert.equal(m.badWord('que CHATÔ isso', ['chato']), 'chato');
  assert.equal(m.badWord('chatonildo', ['chato']), null);
  assert.equal(m.badWord('fala sério mano', ['serio mano']), 'serio mano');
});

test('links: só os permitidos passam (subdomínios valem)', () => {
  assert.equal(m.badLink('olha https://evil.example.com/x', ['twitch.tv']), 'evil.example.com');
  assert.equal(m.badLink('clips.twitch.tv/abc', ['twitch.tv']), null);
});

test('chat-settings valida e completa', () => {
  const s = cs.sanitize({ commands: { disabled: ['MORTE', 'inexistente'] }, moderation: { enabled: true, words: ['Feio', 'feio'] } });
  assert.deepEqual(s.commands.disabled, ['morte'], 'só nomes do catálogo, minúsculo');
  assert.deepEqual(s.moderation.words, ['feio']);
  assert.equal(s.moderation.spamBots, true, 'padrão');
  assert.throws(() => cs.sanitize({ moderation: { wordsAction: 'explodir' } }), /ação inválida/);
  assert.throws(() => cs.sanitize({ moderation: { timeoutSec: 0 } }), /timeout/);
});

test('catálogo resolve apelidos e não tem nomes repetidos', () => {
  assert.equal(catalog.canonical('mortes'), 'morte');
  assert.equal(catalog.canonical('naoexiste'), null);
  const words = catalog.CATALOG.flatMap((c) => [c.name, ...c.aliases]);
  assert.equal(new Set(words).size, words.length);
});

test('check: mods nunca são moderados', () => {
  assert.equal(m.check('Best viewers on streamboo .com', {}, { mod: true }), null);
});

test('mensagens automáticas: respeitam intervalo, chat ativo e rodízio', () => {
  const cs = require('../src/chat-settings');
  const auto = require('../src/auto-messages');
  const orig = cs.load;
  cs.load = () => ({ ...orig(), autoMessages: { enabled: true, intervalMin: 10, minLines: 3, messages: ['A', 'B'] } });
  try {
    const t0 = 1_000_000;
    auto._reset({ lines: 5, sentAt: t0 });
    assert.equal(auto.due(t0 + 5 * 60_000), null, 'antes do intervalo');
    assert.equal(auto.due(t0 + 11 * 60_000), 'A');
    auto._reset({ lines: 1, sentAt: t0, idx: 1 });
    assert.equal(auto.due(t0 + 11 * 60_000), null, 'chat parado');
    auto._reset({ lines: 3, sentAt: t0, idx: 1 });
    assert.equal(auto.due(t0 + 11 * 60_000), 'B', 'rodízio');
  } finally {
    cs.load = orig;
  }
});
