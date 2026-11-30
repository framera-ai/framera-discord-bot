# Framera Discord bot

A Discord bot with a `/film` slash command that makes a finished AI film from a prompt with the [Framera API](https://developer.framera.ai/docs) and posts the video link in the channel.

Highest quality, lowest price.

## Setup

1. Create an API key at [developer.framera.ai/console/keys](https://developer.framera.ai/console/keys). Then create a Discord application and bot at [discord.com/developers/applications](https://discord.com/developers/applications), copy the bot token and the application ID, and invite the bot to your server with the `bot` and `applications.commands` scopes.
2. Install and configure: `npm install`, then copy `.env.example` to `.env` and fill it in.
3. Register the command: `npm run register`
4. Start the bot: `npm run build && npm start`

Then type `/film` in your server. Every film spends the Framera balance behind the key, so only invite the bot where you are happy for people to use it. A film that fails is not charged.

## Environment variables

| Name | Required | What it is |
|---|---|---|
| `FRAMERA_API_KEY` | yes | Your Framera API key |
| `DISCORD_TOKEN` | yes | The bot token |
| `DISCORD_CLIENT_ID` | yes | The application ID |
| `DISCORD_GUILD_ID` | no | Register `/film` in this one server only, so it shows up straight away. Leave it empty to register it in every server the bot is in. |

## The command

`/film prompt:<text> [duration:<5 to 60 seconds>] [resolution:<480p | 720p | 1080p>]`

Duration defaults to 15 seconds and resolution to 720p.

## How it works

- `src/film.ts` defines `/film` and runs it. It replies "Making your film…", calls `framera.videos.create({ prompt, durationSeconds, resolution, metadata })`, then `framera.jobs.wait(job.id)` until the film has finished.
- When the job starts running, the reply says so. When it succeeds, the reply is edited with the video link. If it failed or was cancelled, the reply says why, and that nothing was charged.
- Discord lets a bot edit its reply for 15 minutes. If a film takes longer, the bot posts a new message in the channel and mentions the person who asked.
- `src/errors.ts` turns SDK errors into short messages: `InsufficientBalanceError` (top up the balance), `ContentRefusedError`, `RateLimitError`, `PermissionDeniedError`, `AuthenticationError`, `ModelPausedError` and `WaitTimeoutError`.
- `src/register-commands.ts` registers the command with Discord's REST API.
- The Discord user and channel ids are saved on the job as `metadata`, so you can find a film later with `framera.jobs.list()`.

Video links are signed and work for an hour. Save the file to your own storage if people need it longer. If you run many films at once, pass a `webhookUrl` to `videos.create` and post the result from your webhook handler instead of waiting.

## Scripts

```bash
npm run build      # compile to dist/
npm start          # run the bot
npm run register   # register /film with Discord
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm test           # Vitest, with the SDK mocked (no API calls)
```

## Links

- API docs: [developer.framera.ai/docs](https://developer.framera.ai/docs)
- Node SDK: [@framera/sdk on npm](https://www.npmjs.com/package/@framera/sdk) and [github.com/framera-ai/framera-node](https://github.com/framera-ai/framera-node)
- Python SDK: [framera on PyPI](https://pypi.org/project/framera/) and [github.com/framera-ai/framera-python](https://github.com/framera-ai/framera-python)
- Other starters: [framera-nextjs-film-app](https://github.com/framera-ai/framera-nextjs-film-app) (a web app with price, progress and player) and [framera-shopify-ugc](https://github.com/framera-ai/framera-shopify-ugc) (UGC ads from Shopify products)

## Licence

MIT, © Framera AI
