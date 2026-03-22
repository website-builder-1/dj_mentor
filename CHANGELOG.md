# DJ Mentor Changelog

> **Note:** This is pre-release software. See [Disclaimers](README.md#disclaimers) for important safety information.

## v2.0.0 — 2026-03-22

### New Features
- Real AI coaching via Ollama (local) and OpenAI (cloud)
- AI mix decisions with executable actions — AI can control deck controls
- AI Button Highlighting — AI points at UI elements with instructions
- AI Chat Panel — ask your DJ mentor anything during a session
- Audience Context — tell the AI who you're playing for
- Lessons System — 15 structured lessons from beginner to advanced
- Onboarding Assessment — personalized starting point
- Gamification — XP, levels, badges, streaks
- Session Review — AI-generated narrative with strengths and next challenge
- Frequency-colored waveforms with beat grid and phrase markers
- Center playhead with beat-phase flash
- Phase alignment indicator between decks
- Electron support with Ollama IPC bridge

### Improvements
- MIDI hot path optimized — direct audioEngine calls for zero-latency controls
- Jog wheel sensitivity tuned for DDJ-FLX2
- Zustand selector stability fixes — eliminated infinite re-render loops
- AI provider fallback chain: Ollama → OpenAI → Rules
- Non-neutral control filtering — AI only acts on controls that need changing

### Architecture
- aiProviderService.ts — single entry point for all AI
- aiActionExecutor.ts — safe AI-to-hardware action execution
- lessonSystem.ts — lesson data, progress, and completion logic
- xpSystem.ts — XP values, levels, badges
- SKILL.md — codebase guide for AI coding assistants

## v1.0.0 — Initial release
- Core DJ engine with WebAudio
- DDJ-FLX2 MIDI support
- Basic coaching with rule-based feedback
- Track analysis with Essentia.js
