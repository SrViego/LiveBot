# ✦ Knight (LiveBot) — bot de chat da Twitch

Bot de chat pra lives com vários jogos · Hallownest Bots

Contadores, roteiro de jogos, pedidos, metas, polls/palpites, agradecimentos, OBS,
**moderação automática** e **mensagens automáticas**. O nome que aparece no terminal/painel vem de `BOT_NAME`
(no chat aparece sempre o nome da conta da Twitch).

## Subir

```bash
cd ~/Documentos/HallownestBots/LiveBot
nix develop              # dev shell do flake.nix (Node 22) — ou use o Node >= 20 do sistema
cp .env.example .env     # ou pelo painel: Knight → Ajustes
npm ci                   # ou: npm install
npm start
```

O `flake.nix` usa `github:NixOS/nixpkgs/nixos-unstable` (o mesmo canal do sistema), então funciona em
qualquer máquina com flakes — não depende de um caminho do `/nix/store` local.

Mínimo no `.env`: `TWITCH_USERNAME` · `TWITCH_OAUTH` · `TWITCH_CHANNEL`.
Com `TWITCH_CLIENT_ID` ganha polls, palpites, `!so` com jogo, follows e a moderação.

O jeito mais fácil é pelo **Painel** (`../Painel`): ele liga/desliga o Knight, mostra os contadores,
configura tudo e renova o token sozinho.

## Comandos

Todos podem ser ligados/desligados no painel (**Knight → Chat → Comandos**); desligados somem do `!comandos`.

| Para todos | |
|--|--|
| `!comandos` | lista (só o que está ligado) · mods: `!comandos mod` |
| `!jogo` `!jogos` `!dica` | jogo atual e roteiro · `!dica` mostra a dica do jogo (mod define com `!dica <texto>`) |
| `!morte` `!win` `!stats` | contadores (mod soma +1) · `!hype` qualquer um soma |
| `!meta` | meta + barra `███░░ 60%` |
| `!pedido …` / `!pedidos` | pedir jogo/desafio · fila |
| `!pix` `!apoios` | como apoiar · agradecimentos da sessão |
| `!lurk` `!citacao` `!oi` `!uptime` `!titulo` `!ping` `!tema` | conversa · `!ping` testa se o bot está vivo · `!tema` mostra as cores do terminal |
| comandos próprios | `data/commands.json` (editáveis no painel) — `{user}` `{jogo}` `{meta}` `{mortes}` · `"vip": true` · `"mod": true` |

| Mods | |
|--|--|
| `!setjogo` `!addjogo` `!rmjogo` `!setlista A \| B` `!proximo` `!anterior` | multi-jogo (+ troca a cena do OBS) |
| `!setmeta 50/100 reais` · `!meta+ 10` · `!meta- 5` | meta com progresso |
| `!pedido next` / `skip` / `limpar` · `!proximopedido` | fila de pedidos |
| `!poll Pergunta \| A \| B` · `!poll end` | enquete da Twitch |
| `!pred Título \| Sim \| Não` · `!pred end` | palpite da Twitch |
| `!so @canal` · `!obrigado @nick R$10` | shoutout · agradece doação |
| `!brb` `!voltar` `!cena` `!obs` `!reset` `!settitulo` | live / OBS |

## Moderação automática

Configurada no painel (**Knight → Chat → Moderação**, com caixa pra testar mensagens). `src/moderation.js`:

- **Palavras proibidas** → apagar, timeout ou banir (palavra inteira, ignora maiúsculas/acentos; frases valem).
- **Bots que vendem viewers/seguidores** ("Best viewers on streamboo .com"…) → banidos. Pega disfarces:
  letras de outros alfabetos, letras riscadas, espaço no link, "remove the space".
- **Links** (opcional) com lista de sites permitidos; subs/VIPs podem ficar liberados.
- Mods e a dona do canal nunca são afetados. Cada ação vai pro registro (`data/modlog.json`, visível no painel).

Requisitos: o bot precisa ser **moderador** do canal (`/mod nomedobot`) e o token precisa dos scopes
`moderator:manage:banned_users` e `moderator:manage:chat_messages` (a autorização do painel já pede).

## Mensagens automáticas

A cada X minutos (2–240) manda a próxima mensagem da lista, em rodízio — **só se o chat teve pelo menos
N mensagens** desde a última, então não fala sozinho com a live parada. `src/auto-messages.js`.

## Ao começar uma live

Quem detecta a live é o painel (a cada minuto, mesmo com o Knight desligado). Numa live nova ele pode zerar
contadores, pedidos e/ou agradecimentos (Chat → *Ao começar a live*) e pede pra Hornet avisar no Discord.

## Configuração do chat

`data/chat-settings.json` (escrito pelo painel, validado por `src/chat-settings.js`, relido sozinho a cada
mudança — sem reiniciar): comandos desligados, moderação, mensagens automáticas, o que zerar na live.
Não vai pro git (é pessoal), assim como `data/modlog.json`.

## Outras features

- **Visitantes:** conta visitas entre lives (`FIRST_CHAT_GREET=1` cumprimenta a 1ª; `VISITOR_GREET=0` desliga revisitas).
- **Lembrete de clip** a cada 30 min (`CLIP_REMINDER=0` desliga · `CLIP_REMINDER_MS`).
- **Agradecimentos:** sub/bits/raid (IRC), follow (EventSub), PIX (chat/mod/webhook LivePix).
- **LivePix webhook:** `LIVEPIX_WEBHOOK_PORT` + `LIVEPIX_WEBHOOK_SECRET` (obrigatório) — `POST` com header `X-Livebot-Secret`.
- **Cooldowns:** `COMMAND_COOLDOWN_MS` (por comando) e `USER_COOLDOWN_MS` (por pessoa); mods ignoram (menos `!hype`).
- **Terminal:** status a cada 15 s (`DASHBOARD=0` desliga); ao sair, resumo + backup em `data/backups/`
  (`SESSION_SUMMARY_CHAT=1` manda o resumo no chat).

## OBS

`OBS_ENABLED=1` + `data/obs-scenes.json` (configurável no painel → Ajustes → Cenas do OBS):
cena do `!brb`, cena por jogo, fonte de texto com o jogo e contadores em fontes de texto (`{n}` = número).
Overlays de navegador (servidos pelo painel): contadores animados `/overlay` e fila de pedidos `/pedidos`.

## Token que se renova sozinho

Com `TWITCH_CLIENT_ID` + `TWITCH_CLIENT_SECRET` + `TWITCH_REFRESH_TOKEN`, `src/twitch-auth.js` renova o token
antes de entrar no chat e a cada 20 min (quando faltar < 1 h) e grava no `.env`. O refresh token é gerado pelo
painel (card *Token da Twitch* → *ligar renovação automática*). Com o Knight desligado, o painel renova por ele.

## Painel (IPC)

Iniciado pelo painel, o Knight ganha um canal IPC (`src/panel-ipc.js`, sem portas): contadores, pedidos,
"live começou" e o registro da moderação chegam/vão na hora.

## Desenvolvimento, testes e CI

| Comando | O que faz |
|--|--|
| `npm start` | Liga o Knight |
| `npm run dev` | Liga com `node --watch` (reinicia ao salvar) |
| `npm test` | Testes (`node --test test/*.test.js`): config do chat, catálogo/apelidos, moderação, mensagens automáticas |
| `npm run lint` | ESLint |
| `npm run check` | `node --check` em todos os arquivos de `src/` |

O **CI** (GitHub Actions, `.github/workflows/ci.yml`) roda em todo push na `main` e em pull requests:
`npm ci` → `npm run lint` → `npm run check` → `npm test`.

## Ficheiros

| Path | |
|------|--|
| `src/index.js` | conexão com o chat, fluxo de cada mensagem |
| `src/commands.js` · `src/catalog.js` | comandos nativos · catálogo (nomes, apelidos, grupos) |
| `src/chat-settings.js` · `src/moderation.js` · `src/auto-messages.js` | config do chat · moderação · mensagens automáticas |
| `src/twitch-api.js` · `src/twitch-auth.js` | Helix · renovação do token |
| `src/obs.js` · `src/panel-ipc.js` | OBS · canal com o painel |
| `src/session.js` · `src/visitors.js` · `src/clips-reminder.js` · `src/webhook-livepix.js` · `src/dashboard.js` | meta/backup · visitas · clips · LivePix · status |
| `data/commands.json` | comandos próprios |
| `data/alerts.json` | mensagens de agradecimento |
| `data/state.json` | estado da live (contadores, pedidos, roteiro…) — fora do git |

🕯️ *O fogo está aceso. Bom stream no hall.*
