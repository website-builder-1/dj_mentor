# CLAUDE.md — AI Assistant Project Context

This file provides context for AI coding assistants working on DJ Mentor.

## Project Overview

DJ Mentor is an AI-powered desktop DJ coaching system built with React 18, TypeScript, Zustand, and Electron. It provides real-time guidance on mixing, timing, transitions, and track selection.

## Architecture

Strict unidirectional data flow:
```
MIDI/UI Input → Zustand Store → Audio Engine → UI/MIDI LED Output
```

All state mutations flow through the Zustand store (`src/store/useDjSessionStore.ts`). The store dispatches to the audio engine for sound changes and to the MIDI controller for LED feedback.

## Critical Files — DO NOT MODIFY Without Explicit Permission

These files are the real-time audio and MIDI backbone. They are manually tuned and tested against hardware:

- `src/lib/audioEngine.ts` — Real-time Web Audio API graph
- `src/lib/midiController.ts` — Web MIDI ingress/egress
- `src/lib/ddjFlx2Mapping.ts` — Pioneer DDJ-FLX2 hardware profile
- `src/lib/essentiaWrapper.ts` — WASM-based audio analysis

## Security Requirements

When writing or modifying code:

1. **Never hardcode secrets.** All API keys come from `import.meta.env` variables.
2. **Validate all external input.** This includes LLM responses, IPC messages, user input, and track metadata.
3. **Sanitize DOM selectors.** Use `CSS.escape()` when inserting dynamic values into `querySelector()`.
4. **Restrict IPC handlers.** Validate URLs in Electron IPC handlers — only allow localhost for Ollama, only https/http for external links.
5. **Limit auto-execution.** AI `autoExecute` is restricted to safe actions (`sync_bpm`, `nudge_tempo`). Destructive actions (play, pause, volume, crossfader, EQ) require user confirmation.
6. **Bound audio engine values.** Always clamp values before passing to `audioEngine.*` methods.
7. **No `unsafe-eval` in production.** CSP only allows `unsafe-eval` in development mode.

## Testing

```bash
npm run test        # Vitest unit tests
npm run typecheck   # TypeScript type checking
npm run lint        # ESLint
```

All changes must pass these before committing.

## Key Directories

```
src/store/     — Zustand store (single source of truth)
src/lib/       — Audio engine, MIDI, AI services, game systems
src/hooks/     — React hooks bridging store to components
src/components/session/ — DJ session UI
src/pages/     — Route pages
electron/      — Electron main and preload scripts
```

## AI Provider Architecture

The AI system uses a fallback chain: Ollama (local) → OpenAI (cloud) → Rules (deterministic).

- `aiProviderService.ts` — Single entry point for all AI operations
- `aiActionExecutor.ts` — Validates and executes AI-suggested deck control actions
- `aiCoach.ts` — Deterministic rule-based coaching engine
- All AI operations are async and never block the real-time audio loop

## Commit Conventions

Note AI assistance in commit messages:
```
Co-authored-by: Claude <noreply@anthropic.com>
```
