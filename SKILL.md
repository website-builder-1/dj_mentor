# DJ Mentor — Codebase Skill Guide for AI Assistants

## READ THIS BEFORE TOUCHING ANYTHING

This is a professional DJ web application with a real-time audio engine, MIDI controller support, and an AI coaching layer. Wrong changes WILL break real-time audio or MIDI.

---

## 🚨 NEVER TOUCH THESE FILES WITHOUT EXPLICIT INSTRUCTION

- `src/lib/audioEngine.ts` — Real-time WebAudio graph. Breaking this = no sound. No MIDI.
- `src/lib/ddjFlx2Mapping.ts` — Hardware MIDI bindings. Breaking this = controller goes dead.
- `src/lib/midiController.ts` — MIDI ingress. Do not restructure.
- `src/lib/essentiaWrapper.ts` — WASM audio analysis. Do not add extra decode passes.

---

## Architecture Overview

```
MIDI Input
  └→ midiController.ts (ingress + mapping)
      └→ useDjSessionStore.ts (mappedListener — Zustand actions)
          └→ audioEngine.ts (DSP, deck graph, transport)
              └→ useAudioEngine.ts (React bridge, facade)
                  └→ Session.tsx (main UI)

AI Layer (separate, async, never in audio loop):
  aiProviderService.ts → getMixDecision() every 2s
      ├→ Ollama (local, preferred)
      ├→ OpenAI (cloud, user key)
      └→ Rules fallback (always works)

Coaching Layer (deterministic, fast):
  aiCoach.ts + aiTransitionEngine.ts + mixAdvisor.ts
  → These are heuristic rule engines, NOT AI models
  → Do NOT label them as AI in UI copy
```

## Key Rules

1. **AI calls are async and non-blocking.** Never put model calls inside requestAnimationFrame or the 900ms coach timer directly. Use throttled async calls with try/catch.

2. **waveformBands already exists.** `analyzeBuffer()` already produces low/mid/high band data. Do NOT add another FFT pass.

3. **Beat data already exists.** `beats` array from Essentia/buildBeatGrid is in deck state. Do NOT re-extract.

4. **Library recommendations run every 900ms.** Do NOT add more work inside `runCoach()` without throttling.

5. **Double analysis risk.** `inspectFile()` and `loadFile()` both call `analyzeBuffer()`. Do not add a third path.

6. **MIDI master gain** bypasses the Zustand store setter and calls audioEngine directly. This is intentional.

7. **ai-settings.tsx** is mounted in SessionHeader.tsx. It is wired. Do not try to mount it again.

## State Shape Reference

```typescript
// Key Zustand slices (useDjSessionStore)
ai: {
  decision: AIDecision | null,     // from aiProviderService
  overlays: [],                     // from aiTransitionEngine
  suggestion: string,               // from aiCoach
  energy: number,                   // heuristic 0-100
  providerMode: 'ollama' | 'openai' | 'rules',
  openaiKey: string,
  ollamaModel: string,
}

deckA / deckB: {
  currentTime, duration, bpm, key,
  volume, eq: { low, mid, high },
  isPlaying, beats, waveformBands,
  beatPhase, waveformPosition
}

mixer: {
  crossfader, masterGain,
  volumeA, volumeB, cueMix
}
```

## Component Map

| What you want to change | File |
|---|---|
| Session main layout | `src/pages/Session.tsx` |
| Deck controls UI | `src/components/session/DeckPanel.tsx` |
| Mixer (crossfader, EQ) | `src/components/session/MixerPanel.tsx` |
| Waveform display | `src/components/session/WaveformDisplay.tsx` |
| Waveform per-deck | `src/components/session/SeekableWaveform.tsx` |
| AI HUD overlay | `src/components/session/AIHud.tsx` |
| AI settings panel | `src/components/ui/ai-settings.tsx` |
| Track library | `src/components/session/TrackLibrary.tsx` |
| Session review page | `src/pages/SessionReview.tsx` |
| AI provider (Ollama/OpenAI) | `src/lib/aiProviderService.ts` |
| Coaching rules engine | `src/lib/aiCoach.ts` |
| Store + orchestration | `src/store/useDjSessionStore.ts` |
| React bridge | `src/hooks/useAudioEngine.ts` |

## Adding New AI Features

Always route through `aiProviderService.ts`. Never call Ollama or OpenAI directly from components or the store. The provider handles fallback automatically.

## Adding New UI Elements

If the AI needs to reference a UI element for highlighting, add `data-ai-target="your-target-name"` to the element and add the target name to the SKILL.md target list below.

## AI Highlight Targets

| data-ai-target | Element |
|---|---|
| crossfader | Main crossfader slider |
| deck-a-volume | Deck A channel volume |
| deck-b-volume | Deck B channel volume |
| deck-a-eq-low | Deck A low EQ |
| deck-a-eq-mid | Deck A mid EQ |
| deck-a-eq-high | Deck A high EQ |
| deck-b-eq-low | Deck B low EQ |
| deck-b-eq-mid | Deck B mid EQ |
| deck-b-eq-high | Deck B high EQ |
| deck-a-play | Deck A play/pause |
| deck-b-play | Deck B play/pause |
| deck-a-sync | Deck A sync button |
| deck-b-sync | Deck B sync button |
| deck-a-tempo | Deck A tempo slider |
| deck-b-tempo | Deck B tempo slider |
| track-library | Track library panel |

## AI Action Execution System

AI decisions can now include executable actions via `executableActions[]`.

### Executor: `src/lib/aiActionExecutor.ts`
- `executeAIAction(action, getState)` — executes a single action
- `executeAIDecisionActions(actions, getState, options)` — executes a batch

### Safety rules (DO NOT REMOVE):
- Tempo changes limited to 10% of current BPM
- Nudge limited to ±2 BPM
- All values range-checked before calling audioEngine
- Failed actions logged but never throw to UI
- Auto-execution only when assist mode is active

### Available action types:
set_crossfader | set_volume | set_eq | set_tempo | nudge_tempo |
sync_bpm | set_filter | play | pause | set_loop

### Adding new action types:
1. Add to AIAction.type union in aiProviderService.ts
2. Add case to executeAIAction switch in aiActionExecutor.ts
3. Add to the AI prompt's available actions list
4. Add to formatActionLabel in AIHud.tsx
5. Update this SKILL.md section
