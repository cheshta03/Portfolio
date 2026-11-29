# Portfolio with an AI assistant

A personal portfolio with a React front end and a Node.js backend. Visitors can chat with an assistant that answers questions about you, and paste a job description to get an honest fit analysis. Both features are powered by Claude and fall back to a built-in demo mode when no API key is set.

## Run it

```bash
node server.js
```

Open http://localhost:3000. Needs Node 18 or newer. There is nothing to install.

For live AI answers:

1. Copy `.env.example` to `.env`.
2. Paste your key from https://console.anthropic.com into `ANTHROPIC_API_KEY`.
3. Restart the server. The badge on the chat panel changes from "Demo mode" to "Live AI".

## Make it yours

**Edit `data/profile.json`.** The sample content (Aarav Sharma, the four projects, the jobs) is placeholder text. Everything on the site comes from this one file, and so does everything the AI knows. If a fact is not in the file, the assistant says it does not know rather than inventing it.

Fields worth changing first: `name`, `tagline`, `intro`, `email`, `links`, `projects`, `experience`, `availability`.

Colours and fonts are CSS variables at the top of `public/styles.css`.

## How it fits together

```
server.js            Node backend, no dependencies
data/profile.json    your content, the single source of truth
public/index.html    page shell, loads React from a CDN
public/app.js        the React app
public/styles.css    design tokens and layout
```

| Route | What it does |
| --- | --- |
| `GET /api/profile` | Profile data and whether live AI is on |
| `POST /api/chat` | Streams an answer to a visitor question (Server-Sent Events) |
| `POST /api/fit` | Returns a score, strengths, gaps and a suggested cover letter opening |
| `POST /api/contact` | Validates and saves a message to `data/messages.json` |
| `GET /api/messages` | Reads saved messages. Needs `ADMIN_TOKEN` in `.env`, sent as `Authorization: Bearer <token>` |
| `GET /api/health` | Liveness check |

## Built-in protections

- The API key stays on the server and is never sent to the browser.
- Per-visitor rate limits on chat, fit check and contact, plus a daily cap on AI calls (`AI_DAILY_LIMIT`) to protect your bill.
- Contact form has a honeypot field and server-side validation.
- Content Security Policy and other security headers.
- Visitor text is rendered as plain text, never as HTML.

## Deploying

Any host that runs Node works (Render, Railway, Fly.io, a VPS). Set the start command to `node server.js` and add your environment variables in the host's dashboard. If the host puts a proxy in front of your app, set `TRUST_PROXY=1` so rate limits see real visitor addresses.

Free hosts often wipe the disk on restart, which would delete `data/messages.json`. For a lasting inbox, use a host with a persistent disk or replace `saveMessage` in `server.js` with an email or database call.

## Notes

- The React app uses [htm](https://github.com/developit/htm) for JSX-style templates so it runs with no build step. To move to Vite later, the components in `public/app.js` convert to JSX directly.
- Fonts (Bricolage Grotesque, Instrument Sans) and React load from public CDNs, so the page needs internet access to render.
