# AGENTS.md — AI Agent Instructions for DJ Mentor

This file defines the operational constraints and expectations for AI agents (including Claude, Codex, and similar systems) contributing to the DJ Mentor codebase.

---

## Project Overview

DJ Mentor is an AI-powered desktop DJ coaching system built with React 18, TypeScript, Zustand, and Electron. It provides real-time guidance on mixing, timing, transitions, and track selection.

---

## Core Architecture

The system follows strict unidirectional data flow:

MIDI/UI Input → Zustand Store → Audio Engine → UI/MIDI LED Output

All state mutations MUST pass through the Zustand store:

src/store/useDjSessionStore.ts

Agents must not introduce alternative state pathways or bypass this architecture.

---

## Critical Files — PROTECTED

The following files form the real-time audio and MIDI backbone. They are hardware-calibrated and must NOT be modified without explicit human approval:

- src/lib/audioEngine.ts
- src/lib/midiController.ts
- src/lib/ddjFlx2Mapping.ts
- src/lib/essentiaWrapper.ts

Agents may read these files for context but must not edit them.

---

## Security Constraints

Agents must enforce the following at all times:

1. Never hardcode secrets. Use import.meta.env exclusively.
2. Validate all external input, including:
   - LLM outputs
   - IPC messages
   - User inputs
   - Track metadata
3. Sanitize DOM selectors using CSS.escape().
4. Restrict Electron IPC handlers:
   - Allow localhost only for Ollama
   - Allow http/https only for external URLs
5. Limit AI auto-execution:
   - Allowed: sync_bpm, nudge_tempo
   - Require confirmation: play, pause, volume, crossfader, EQ
6. Clamp all values before calling audioEngine methods.
7. Do not use unsafe-eval in production CSP.

---

## Testing Requirements

All changes must pass:

npm run test
npm run typecheck
npm run lint

Agents must not propose commits that would fail these checks.

---

## Key Directories

src/store/               — Zustand store (single source of truth)
src/lib/                 — Audio engine, MIDI, AI services
src/hooks/               — React hooks
src/components/session/  — DJ session UI
src/pages/               — Route pages
electron/                — Electron main/preload

---

## AI System Architecture

The AI system uses a fallback hierarchy:

Ollama (local) → OpenAI (cloud) → Rules (deterministic)

Key modules:

- aiProviderService.ts — entry point for AI operations
- aiActionExecutor.ts — validates AI actions
- aiCoach.ts — rule-based coaching engine

All AI operations must be asynchronous and must never block the real-time audio loop.

---

## Development Principles for Agents

Agents must:

- Preserve real-time performance guarantees
- Avoid introducing blocking operations in audio-critical paths
- Prefer minimal, surgical changes over broad refactors
- Maintain type safety and existing patterns
- Respect existing abstractions and boundaries

Agents must NOT:

- Introduce new global state systems
- Bypass Zustand
- Modify protected files
- Add unsafe or unvalidated execution paths

---

## Commit Attribution

All AI-assisted commits must include attribution:

Co-authored-by: Codex <codex@openai.com>

---

## Final Instruction

When uncertain, agents must default to non-action and request human clarification rather than risking instability in the audio or MIDI pipeline.
