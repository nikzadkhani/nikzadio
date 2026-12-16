# nikzad.io

[![Spotify Listening History Synchronizer](https://github.com/nikzadkhani/nikzadio/actions/workflows/spotify-cron.yml/badge.svg)](https://github.com/nikzadkhani/nikzadio/actions/workflows/spotify-cron.yml)

Personal portfolio site at [nikzad.io](https://nikzad.io).

## Stack

```
Frontend:   Next.js 16 + React 19 + Tailwind CSS v4
Backend:    Next.js route handlers on Vercel (MCP server, Spotify sync)
Data:       TOML resume data, Protocol Buffers schema (Go + TS codegen),
            Neon (Postgres) + Drizzle ORM
Testing:    Vitest + React Testing Library
Automation: GitHub Actions (Spotify sync cron)
Deploy:     Vercel
```

## Features

- Portfolio site with experience, skills, education, and publications
- MCP server exposing resume data as structured tools for AI clients (Claude, etc.)
- Spotify listening history synced to a Neon database via a GitHub Actions cron job

## Resume data

Resume content lives in `data/*.toml` and is validated against `proto/resume.proto`.
`data/gen.go` holds the `go:generate` directives that build `generated/` (Go and
TypeScript types plus `generated/resume.json`, which the site and MCP server read).

## Local Development

```bash
pnpm install
pnpm dev
pnpm test
pnpm lint
```

Environment variables (set in Vercel):

| Variable | Used by |
| --- | --- |
| `DATABASE_URL` | Neon connection for Spotify history |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN` | Spotify sync |
| `CRON_SECRET` | Auth for `/api/cron/spotify` |

GitHub turns off scheduled workflows after 60 days without repository activity.
If the Spotify sync badge goes stale, re-enable the workflow from the Actions tab.

## MCP Tools

Connect via the "Connect to Claude" button on the site. Available tools:

- `get_bio`, `get_jobs`, `get_education`, `get_skills`, `get_publications`

## License

MIT
