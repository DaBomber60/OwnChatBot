# OwnChatBot: self-hosted AI character chat

Create characters, personas and lorebooks, chat with them using your own AI provider key, and keep every conversation in your own PostgreSQL database.

![A chat in OwnChatBot](https://raw.githubusercontent.com/DaBomber60/OwnChatBot/main/docs/screenshots/chat.png)

Source code, screenshots, the full feature list and issues: **https://github.com/DaBomber60/OwnChatBot**

## Highlights

- Streaming chat with variants (pick a model and temperature per variant), editing, continue and branching
- Characters and personas, plus an AI character generator with 50+ trait sliders
- Lorebooks with keyword triggers and priorities, and a view of the lore used in each reply
- DeepSeek (including thinking mode), OpenAI, OpenRouter or any OpenAI-compatible endpoint
- Summaries and notes for long chats, ZIP export and import, and importing from JanitorAI
- Works on desktops, tablets and phones, and installs as a home-screen app

## About this image

- **Tags:** `latest` is the newest release. Version tags such as `3.4.2` let you pin a release.
- **Platforms:** `linux/amd64` and `linux/arm64`.
- **On start**, it waits for PostgreSQL, applies database migrations and creates a session secret if you didn't set one, then runs as a non-root user. A health check polls `/api/health`.
- **Needs PostgreSQL.** The compose file below runs PostgreSQL 16 alongside the app.

## Quick start

You need Docker with the Compose plugin. Run these commands to create a folder, write a `.env` with a random database password, download the compose file and start everything.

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

Open http://localhost:3000, create your password, then add your AI provider's API key in **Settings**.

## Configuration

Set these in the `.env` file next to `docker-compose.yml`, then run `docker compose up -d` to apply changes.

| Variable | Default | Notes |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | `ownchatbot_secure_password` | Use a random value (the quick start does). It only takes effect when the database is first created. |
| `POSTGRES_USER`, `POSTGRES_DB` | `ownchatbot` | Database user and name. |
| `APP_PORT` | `3000` | Port on your machine. |
| `APP_IMAGE` | `dabomber/ownchatbot:latest` | Pin a release, for example `dabomber/ownchatbot:3.4.2`. |
| `JWT_SECRET` | Generated | Signs login sessions. Leave it empty to have one generated and kept in the app volume. Set it yourself if you run more than one replica. |
| `COMPOSE_PROJECT_NAME` | Folder name | Keep it the same (the quick start uses `ownchatbot`) so updates reuse your containers. |

AI provider keys, models and everything else are set on the app's **Settings** page.

## Updating

In the folder with your `.env` and `docker-compose.yml`:

```bash
docker compose pull
docker compose up -d
```

Your data is kept and database migrations run automatically.

## Backups

The easiest backup is built in: **Settings → Database Management → Export Database** downloads a ZIP of your characters, personas, chats, lorebooks, pictures and settings. **Import** loads it into any instance.

For a full PostgreSQL dump:

```bash
docker compose exec postgres pg_dump -U ownchatbot -Fc -f /tmp/ownchatbot.dump ownchatbot
docker compose cp postgres:/tmp/ownchatbot.dump ./ownchatbot.dump
```

To restore a dump (this replaces the current data):

```bash
docker compose stop app
docker compose cp ./ownchatbot.dump postgres:/tmp/ownchatbot.dump
docker compose exec postgres pg_restore -U ownchatbot -d ownchatbot --clean --if-exists /tmp/ownchatbot.dump
docker compose start app
```

If you changed `POSTGRES_USER` or `POSTGRES_DB`, use your values in place of `ownchatbot`.

## Forgot your password?

Remove the stored password, then open OwnChatBot to choose a new one. This command works in bash and PowerShell, and doesn't touch your characters or chats.

```bash
docker compose exec app node -e 'const{PrismaClient}=require(`@prisma/client`);const p=new PrismaClient();p.setting.deleteMany({where:{key:{in:[`authPassword`,`authPasswordVersion`]}}}).then(()=>console.log(`Password removed. Open OwnChatBot to set a new one.`)).finally(()=>p.$disconnect())'
```

To make sure every other device is signed out as well, rotate the session secret as described below.

## Signing out every device

When `JWT_SECRET` is empty, the generated secret is kept in the app volume. Delete it and restart to create a new one, which signs everyone out:

```bash
docker compose exec app rm /app/data/jwt-secret
docker compose restart app
```

If you set `JWT_SECRET` yourself, change it in `.env` and run `docker compose up -d` instead.

## Data and volumes

| Volume | Contents |
| --- | --- |
| `ownchatbot_pg_data` | The PostgreSQL database |
| `ownchatbot_app_data` | The generated session secret |

`docker compose down` keeps your data. `docker compose down --volumes` deletes it permanently.

The volume names are fixed, so a second copy of the compose file on the same machine would share them. To run more than one instance, give each copy its own volume names and `APP_PORT`.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| The page doesn't load | Check `docker compose ps` and `docker compose logs app`. |
| Database authentication errors | `POSTGRES_PASSWORD` only applies when the database is first created, so put the original password back in `.env`. |
| Port already in use | Set `APP_PORT` in `.env`, then run `docker compose up -d`. |
| Can't log in | See "Forgot your password?" above. |
| Want a completely fresh start | Run `docker compose down --volumes` (this deletes all data). |

## License

GPL-3.0. Source code: https://github.com/DaBomber60/OwnChatBot
