# DJ Mentor — Local Install Guide (bun)

Get DJ Mentor running locally on macOS with [bun](https://bun.sh).

## Prerequisites

- **macOS** (tested on Apple Silicon / macOS 15 Sequoia)
- **Git**

## 1. Install bun

```bash
curl -fsSL https://bun.sh/install | bash
```

Then restart your terminal (or run `exec /bin/zsh`) so the `bun` command is available.

Verify:

```bash
bun --version   # should print 1.x
```

## 2. Clone the repo

```bash
git clone <repo-url>
cd dj_mentor/dj-mentor/dj-mentor
```

> All commands below assume you're in the `dj-mentor/dj-mentor/` directory (the one containing `package.json`).

## 3. Install dependencies

```bash
bun install
```

This reads the existing `bun.lock` / `bun.lockb` and installs everything into `node_modules`.

## 4. Environment setup

```bash
cp .env.example .env
```

The `.env` file configures AI coaching features. **None of these variables are required to start the app.** The DJ interface, MIDI controller support, and audio engine all work without them.

| Variable | Purpose | Required? |
|---|---|---|
| `VITE_HF_TOKEN` | Hugging Face API token for LLM-powered coaching tips | No — coaching falls back to rule-based mode |
| `VITE_HF_TEXT_MODEL` | HF model for text generation | No — has a default |
| `VITE_HF_AUDIO_ASR_MODEL` | HF model for audio speech recognition | No |
| `VITE_HF_AUDIO_CLASSIFICATION_MODEL` | HF model for audio classification | No |
| `VITE_OLLAMA_URL` | Local Ollama server URL | No — only needed for local LLM mode |
| `VITE_OLLAMA_MODEL` | Ollama model name | No |
| `VITE_HF_PROXY_URL` | Proxy URL for HF API calls | No |

## 5. Start the app

```bash
bun run dev
```

Opens the Vite dev server at **http://localhost:8080**. Hot-reload is enabled.

## 6. Optional: Electron desktop mode

```bash
bun run electron:dev
```

This starts the Vite dev server and launches Electron pointing at it. Useful if you need native OS integration or Web MIDI access outside the browser.

## 7. Optional: Run tests

```bash
bun run test          # single run
bun run test:watch    # watch mode
```

## 8. Other commands

```bash
bun run build         # typecheck + production build
bun run build:dev     # dev build (no typecheck)
bun run typecheck     # TypeScript check only
bun run lint          # ESLint
```

## Troubleshooting

### `bun install` fails or is slow

If you previously used npm, you may have a stale `node_modules`. Delete it and retry:

```bash
rm -rf node_modules
bun install
```

### Port 8080 already in use

Kill the existing process or set a different port:

```bash
lsof -i :8080                      # find the PID
kill <pid>                         # free the port
# or
VITE_PORT=3000 bun run dev         # use a different port
```

### Homebrew-based install (alternative)

If you prefer Homebrew:

```bash
brew install oven-sh/bun/bun
```

> Note: This requires write access to `/opt/homebrew/Cellar`. If you see permission errors, use the `curl` method above instead.

### MIDI controller not detected

Web MIDI requires a secure context. In the browser, `localhost` counts as secure. If you're accessing the dev server over the network, use HTTPS or switch to Electron mode (`bun run electron:dev`).
