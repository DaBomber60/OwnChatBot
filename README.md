# OwnChatBot

A self-hosted web app for long-form chats with AI characters. Build characters, personas and lorebooks, bring your own API key (DeepSeek, OpenAI, OpenRouter or any OpenAI-compatible endpoint), and keep every conversation in your own PostgreSQL database.

[![Docker image](https://img.shields.io/docker/v/dabomber/ownchatbot?sort=semver&label=docker)](https://hub.docker.com/r/dabomber/ownchatbot) [![Docker pulls](https://img.shields.io/docker/pulls/dabomber/ownchatbot)](https://hub.docker.com/r/dabomber/ownchatbot) [![License: GPL-3.0](https://img.shields.io/github/license/DaBomber60/OwnChatBot)](LICENSE)

<p align="center">
  <img src="docs/screenshots/chat.png" alt="A chat on desktop, with the reply toolbar showing the lore, edit, variant and continue buttons" width="72%">
  &nbsp;
  <img src="docs/screenshots/chat-mobile.png" alt="The same chat on a phone" width="22%">
</p>

## ✨ Features

### Chat
- **Streaming replies** with a smooth typewriter reveal, a Stop button, and a live indicator while reasoning models think.
- **Variants:** generate alternative replies and flip between them. Long-press the variant button to pick a model and temperature for just that variant.
- **Full control over the story:** edit any message, continue a reply, retry, or delete from any point, and clone a chat to branch it.
- **Switch the model for all chats** right from the chat menu.
- **Built for long chats:** private notes, AI summaries you can update incrementally, and a clear warning when a chat outgrows the context budget and older messages start being trimmed.
- **Helpful errors:** plain-language messages for timeouts, rate limits and bad keys, plus automatic retries when a reasoning model replies with thinking but no text.

### Characters and personas
- Characters with a bio, scenario, personality, first message and example dialogue. **Personas** describe who you are in the story, and any persona works with any character.
- **AI character generator:** describe a concept, pick first or third person, and tune 50+ trait sliders (or leave them on Auto).
- Organize characters into **groups** with drag and drop, clone them, and bulk-delete characters, personas and chats.
- **Pictures** for characters and groups: upload and crop your own, or generate one with Cloudflare Workers AI using your own Cloudflare account. Initials are shown until you add one.

### Lorebooks
- World info that joins the conversation only when it's relevant: entries trigger on keywords (whole-word or part-word) or are **always** included.
- Priorities from Critical to Minor and a per-reply lore budget, with triggered entries staying active for a few replies.
- A **global lorebook**, default lorebooks for each character, and per-chat selection.
- **AI keyword suggestions**, and a 📖 badge on replies that shows which entries were used and why.

### Providers and settings
- **DeepSeek** (default), **OpenAI**, **OpenRouter**, or any **OpenAI-compatible** endpoint. API keys are entered in the app, not in config files.
- Model lists for DeepSeek and OpenAI, a connection test, and your remaining DeepSeek balance.
- **DeepSeek thinking mode** with adjustable reasoning effort and thinking guidance.
- Adjustable temperature, reply length, context size and timeouts, plus global prompt templates and a custom summary prompt.

### Your data
- Everything lives in PostgreSQL. **Export** the whole database (including pictures and lorebooks) as a ZIP and **import** it anywhere. Imports add what's new without touching your existing characters or chats, and bringing settings along is optional.
- **Import from JanitorAI:** bring in a character, your persona and the chat history through OwnChatBot's import endpoint (the Import page walks you through it).
- Protected by a password, with an HttpOnly session cookie, rate limiting and security headers.

### Looks good everywhere
- Responsive layouts for phones, tablets, foldables and short landscape screens, and installable to your home screen as an app.
- Optional **seasonal themes** for Christmas, New Year, Lunar New Year, Valentine's Day, Easter and Halloween, which respect reduced-motion settings.

## 🖼️ Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/home.png" alt="Home dashboard with recent chats"><br><sub><b>Home:</b> recent chats and shortcuts</sub></td>
    <td width="50%"><img src="docs/screenshots/lorebook.png" alt="Lorebook with always-on and keyword-triggered entries"><br><sub><b>Lorebooks:</b> always-on and keyword entries with priorities</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/character-generator.png" alt="AI character generator with trait sliders"><br><sub><b>Character generator:</b> a concept plus tunable traits</sub></td>
    <td><img src="docs/screenshots/settings.png" alt="Provider, reasoning and generation settings"><br><sub><b>Settings:</b> provider, model and reasoning options</sub></td>
  </tr>
</table>

<sub>Screenshots use placeholder names and lorem ipsum text.</sub>

## 🚀 Quick start

You need Docker with the Compose plugin. These commands create a folder, write a `.env` with a random database password, download the compose file and start OwnChatBot with PostgreSQL.

**Linux / macOS**
```bash
mkdir ownchatbot && cd ownchatbot
printf "POSTGRES_PASSWORD=%s\nCOMPOSE_PROJECT_NAME=ownchatbot\n" "$(openssl rand -hex 16)" > .env
curl -fsSL https://raw.githubusercontent.com/DaBomber60/OwnChatBot/main/docker-compose.simple.yml -o docker-compose.yml
docker compose up -d
```

**Windows (PowerShell)**
```powershell
mkdir ownchatbot; cd ownchatbot
$pw = -join (1..32 | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })
"POSTGRES_PASSWORD=$pw`nCOMPOSE_PROJECT_NAME=ownchatbot" | Set-Content .env
Invoke-WebRequest https://raw.githubusercontent.com/DaBomber60/OwnChatBot/main/docker-compose.simple.yml -OutFile docker-compose.yml
docker compose up -d
```

Then open http://localhost:3000 and:
1. Create the password that protects your instance.
2. Open **Settings**, choose your AI provider and paste your API key.
3. Create a persona and a character (or generate one), then start chatting.

To update, run these in the same folder (your data is kept):
```bash
docker compose pull
docker compose up -d
```

The [Docker Hub page](https://hub.docker.com/r/dabomber/ownchatbot) covers changing the port, pinning a version, backups and password resets.

## 🧩 What the AI sees

Every reply is put together fresh from your persona, character, lorebooks, settings and chat history, so most edits take effect from the next reply. This is what each request contains, and for how long:

| Text | Where it's written | When the AI sees it |
| --- | --- | --- |
| Persona profile | Personas | Every reply |
| Character personality, scenario and example dialogue | Characters | Every reply |
| "Always" lore entries | A lorebook added to the chat | Every reply |
| Active global prompt | Settings → Prompts | Every reply |
| Chat summary | Chat menu → Summary | Every reply, once a summary exists |
| Keyword lore entries | A lorebook added to the chat, or the Global Lorebook | When one of its keywords is in your latest message, then for a few more replies |
| First message | Characters | Copied in as the opening message of each new chat |
| Chat history | The chat | As many recent messages as fit the context budget |
| Thinking guidance | Settings → Reasoning | Every reply while DeepSeek thinking mode is on |
| Bios, profile names, chat notes, chat descriptions and disabled lore entries | Characters, personas, chats and lorebooks | Never; they're only for you |

- **Order:** the system prompt holds the persona profile, character personality, summary, scenario, example dialogue, "Always" lore and then the global prompt. Keyword lore is attached to your newest message instead, so the system prompt stays the same from reply to reply. Your messages are sent as `Persona name: message`.
- **Keyword lore:** keywords are matched against your latest message only, not the AI's replies. A triggered entry stays for 5 more replies by default, and mentioning it again restarts the count. Triggered entries share a lore budget (20,000 characters by default): Critical entries are always added, then the rest by priority. Both defaults can be changed in Settings → Lorebooks. "Always" entries don't count toward the budget. Entry titles are sent along with their content, and the Global Lorebook only holds keyword entries.
- **Long chats:** when a chat outgrows **Max characters in context** (Settings → Generation), the oldest messages are dropped first, starting with the first message, and the AI is told to rely on the summary. Keep the summary up to date in long chats.
- **Edits:** changes to personas, characters, lorebooks and prompts apply to existing chats from the next reply. The first message is copied when a chat starts, so editing it only affects new chats. A character's default lorebooks are also copied into new chats (with an option to add newly linked ones to existing chats), and after that each chat's lorebooks are managed from its menu.
- **Placeholders:** `{{char}}` and `{{user}}` are replaced with the character's and persona's names in persona profiles, character fields, lore entries, summaries, the global prompt and thinking guidance.

## 🛠️ Development

Requirements: Node.js 20.9 or newer, and Docker for the development database.

```bash
git clone https://github.com/DaBomber60/OwnChatBot.git
cd OwnChatBot
npm install
cp .env.example .env
```

In `.env`, set `JWT_SECRET` to a long random string (for example, the output of `openssl rand -hex 32`). The default `DATABASE_URL` already matches the bundled Postgres service.

Postgres isn't published to your machine by default, so create a `docker-compose.override.yml` (it's git-ignored) that exposes it on localhost:

```yaml
services:
  postgres:
    ports:
      - "127.0.0.1:5432:5432"
```

Then start the database, apply the migrations and run the dev server:

```bash
docker compose up -d postgres
npx prisma migrate deploy
npm run dev
```

The app runs at http://localhost:3000.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Build and serve a production build |
| `npm test` | Run the Jest unit tests |
| `npm run lint` / `npm run type-check` | ESLint and TypeScript checks |
| `npm run prisma:migrate` | Create and apply a migration after changing `prisma/schema.prisma` |
| `npm run prisma:studio` | Browse the database |
| `npm run db:reset` | Drop and recreate the development database (deletes all data) |

Built with Next.js 16 (Pages Router), React 19, TypeScript, Prisma 6, PostgreSQL 16 and Tailwind CSS.

### Docker images

To build your own image:

```bash
docker build --build-arg APP_VERSION=v1.2.3 -t ownchatbot:local .
```

`APP_VERSION` must be a semver version (a leading `v` is dropped) and is shown on the Settings page. It defaults to `0.0.0-untagged`.

The repository's `docker-compose.yml` builds from source and adds a daily database backup service (written to `./backups`) and an optional nginx reverse proxy (`docker compose --profile nginx up -d`). `./deploy.sh` wraps it, generating secrets and waiting until the app is healthy.

Pushing a `vX.Y.Z` tag publishes `linux/amd64` and `linux/arm64` images to Docker Hub and syncs [DOCKERHUB_README.md](DOCKERHUB_README.md) to the Docker Hub description.

## 📚 More docs

- [Docker Hub page](https://hub.docker.com/r/dabomber/ownchatbot): configuration, updates, backups and password resets
- [LOREBOOK_DESIGN.md](LOREBOOK_DESIGN.md): the original design spec for lorebooks
- [LOREBOOK_DEVELOPER_REFERENCE.md](LOREBOOK_DEVELOPER_REFERENCE.md): the lorebook data model and APIs
- [SEASONAL_THEMES.md](SEASONAL_THEMES.md): theme dates and how to add a new theme

## 📄 License

[GPL-3.0](LICENSE)
