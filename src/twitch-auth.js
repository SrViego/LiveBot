/**
 * Renovação automática do token da Twitch.
 *
 * Liga sozinho quando o .env tem os três:
 *   TWITCH_CLIENT_ID · TWITCH_CLIENT_SECRET · TWITCH_REFRESH_TOKEN
 * (o Painel Hallownest gera o refresh token: LiveBot → card "Token da Twitch" → renovação automática)
 *
 * - Antes de conectar ao chat e a cada 20 min: valida; se faltar < 1h (ou inválido) → renova.
 * - Grava o token novo em process.env e no .env (só as linhas TWITCH_OAUTH / TWITCH_REFRESH_TOKEN).
 * - O tmi.js lê a senha por função → reconexões já usam o token novo.
 * Sem os três: não faz nada (comportamento antigo, token manual).
 */

const fs = require('node:fs');
const path = require('node:path');

const ENV_FILE = path.join(__dirname, '..', '.env');
const ID_URL = 'https://id.twitch.tv/oauth2';
const CHECK_MS = 20 * 60 * 1000;
const RENEW_BEFORE_S = 60 * 60;

let timer = null;
let renewing = null;
let log = { info() {}, ok() {}, warn() {}, err() {} };

const strip = (t) => String(t || '').replace(/^oauth:/i, '').trim();

function enabled() {
  return Boolean(
    (process.env.TWITCH_CLIENT_ID || '').trim() &&
      (process.env.TWITCH_CLIENT_SECRET || '').trim() &&
      (process.env.TWITCH_REFRESH_TOKEN || '').trim()
  );
}

/** senha pro tmi.js (sempre o token mais recente) */
function chatPassword() {
  return `oauth:${strip(process.env.TWITCH_OAUTH)}`;
}

/** troca só estas linhas no .env, sem mexer no resto (escrita atómica) */
function writeEnv(updates) {
  let raw = '';
  try {
    raw = fs.readFileSync(ENV_FILE, 'utf8');
  } catch {
    /* sem .env */
  }
  const lines = raw.split('\n');
  for (const [key, value] of Object.entries(updates)) {
    if (!/^[A-Za-z0-9:_-]+$/.test(value)) throw new Error(`valor inesperado pra ${key}`);
    const i = lines.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
    if (i >= 0) lines[i] = `${key}=${value}`;
    else lines.splice(lines.length && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length, 0, `${key}=${value}`);
  }
  let mode = 0o600;
  try {
    mode = fs.statSync(ENV_FILE).mode & 0o777;
  } catch {
    /* novo */
  }
  const tmp = `${ENV_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, lines.join('\n'), { mode });
  fs.renameSync(tmp, ENV_FILE);
}

async function validate() {
  const res = await fetch(`${ID_URL}/validate`, {
    headers: { Authorization: `OAuth ${strip(process.env.TWITCH_OAUTH)}` }
  });
  if (res.status === 401) return { valid: false };
  if (!res.ok) throw new Error(`validate ${res.status}`);
  const j = await res.json();
  return { valid: true, expiresIn: j.expires_in, login: j.login };
}

async function renew() {
  if (renewing) return renewing;
  renewing = (async () => {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: process.env.TWITCH_REFRESH_TOKEN.trim(),
      client_id: process.env.TWITCH_CLIENT_ID.trim(),
      client_secret: process.env.TWITCH_CLIENT_SECRET.trim()
    });
    const res = await fetch(`${ID_URL}/token`, { method: 'POST', body });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.access_token) {
      // 400 "Invalid refresh token": o usuário revogou ou trocou a senha → precisa reconectar no painel
      throw new Error(j.message || `token ${res.status}`);
    }
    process.env.TWITCH_OAUTH = `oauth:${j.access_token}`;
    if (j.refresh_token) process.env.TWITCH_REFRESH_TOKEN = j.refresh_token;
    writeEnv({ TWITCH_OAUTH: process.env.TWITCH_OAUTH, TWITCH_REFRESH_TOKEN: process.env.TWITCH_REFRESH_TOKEN });
    log.ok(`Token da Twitch renovado (vale ~${Math.round((j.expires_in || 0) / 3600)}h)`);
    return true;
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

/** valida e renova se preciso. Nunca lança. */
async function ensureFresh() {
  if (!enabled()) return false;
  try {
    const v = await validate();
    if (v.valid && v.expiresIn > RENEW_BEFORE_S) return true;
    return await renew();
  } catch (err) {
    log.warn(`Renovação do token: ${err.message} — se persistir, reconecte no painel (card Token da Twitch).`);
    return false;
  }
}

/** chama antes de conectar ao chat; depois fica checando sozinho */
async function start(ui) {
  if (ui) log = ui;
  if (!enabled()) return false;
  log.info('Token da Twitch: renovação automática ligada');
  await ensureFresh();
  clearInterval(timer);
  timer = setInterval(ensureFresh, CHECK_MS);
  if (typeof timer.unref === 'function') timer.unref();
  return true;
}

function stop() {
  clearInterval(timer);
  timer = null;
}

module.exports = { start, stop, ensureFresh, enabled, chatPassword, _writeEnv: writeEnv, _ID_URL: ID_URL };
