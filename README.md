<p align="center">
  <img src="docs/images/dj_mentor_logo.png" alt="DJ Mentor" width="400">
</p>

<h1 align="center">DJ Mentor</h1>

<p align="center">
  An intelligent DJ coaching system that helps beginners mix like professionals in real time.
</p>

---

## About

DJ Mentor connects to your DJ controller, analyzes music structure, and provides live guidance on timing, transitions, and track selection -- while explaining why each decision works. Unlike traditional DJ software, it acts as both a coach and a collaborative partner, adapting to your skill level and helping you learn, improve, and perform simultaneously.

The system enforces a strict unidirectional data flow (MIDI/UI input to centralized state to audio engine to UI/MIDI LED output) to ensure deterministic behavior and eliminate desynchronization between hardware and software.

<p align="center">
  <img src="docs/images/landing_page.webp" alt="DJ Mentor Landing Page" width="800">
</p>

<p align="center">
  <img src="docs/images/session_view.webp" alt="DJ Mentor Session View" width="800">
</p>

## Features

### Real-Time Audio Engine
- Dual-deck playback with independent tempo, pitch, and time-stretching (SoundTouch)
- Three-band EQ (Hi/Mid/Low) with kill switches per deck
- High-pass and low-pass filters with resonance control
- Effects rack: Echo, Reverb, Stutter, Flanger, Sweep, Roll, Brake
- Beat-synced looping with adjustable loop lengths
- Sampler mode with one-shot and loop playback
- Crossfader with adjustable curve
- Master/headphone split monitoring
- Session recording to WAV

### DJ Controller Integration (Pioneer DDJ-FLX2)
- Full MIDI mapping: jog wheels, tempo sliders, play/cue, pads, EQ knobs, crossfader
- 14-bit high-resolution control for jog wheels and tempo faders
- Four pad modes: Hot Cue, Pad FX, Beat Loop, Sampler
- Real-time LED feedback to controller (pad colors, button states)
- MIDI learn for custom controller mappings
- Automatic device detection and reconnection

### AI Coaching System
- Two operating modes: Learn (detailed feedback) and Assist (minimal nudges)
- Real-time detection of timing errors, EQ clashes, and bass conflicts
- Transition suggestions with step-by-step instructions
- Performance scoring with streak tracking
- Post-session review with score timeline, mistake analysis, and improvement tips
- LLM-powered tips via Hugging Face Inference API or local Ollama
- Audio classification and transcription of recorded sessions

### Waveform Visualization
- WaveSurfer.js-powered scrollable waveform display per deck
- Beat grid overlay with phrase markers
- Three-band frequency coloring (low/mid/high)
- Beat-match view showing alignment between decks

### Track Library
- Drag-and-drop or file picker audio import (MP3, WAV, OGG, M4A, FLAC, AAC, WebM)
- Automatic BPM and key detection via Essentia.js
- Search and filter across loaded tracks
- Desktop mode: native file dialog via Electron IPC

### Responsive UI
- Fluid layout system using CSS Grid and Flexbox with clamp-based scaling
- Breakpoints for mobile (< 768px), tablet (768-1024px), and desktop (> 1024px)
- Electron desktop shell with fullscreen support and minimum resolution (1280x720)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 18 + TypeScript |
| Build | Vite (SWC plugin) |
| State | Zustand |
| Styling | Tailwind CSS + shadcn/ui (Radix primitives) |
| Audio | Web Audio API + SoundTouchJS |
| Waveforms | WaveSurfer.js |
| Analysis | Essentia.js |
| MIDI | Web MIDI API |
| AI/LLM | Hugging Face Inference API, Ollama (local) |
| Desktop | Electron |
| Testing | Vitest + Testing Library + Playwright |
| Routing | React Router v6 (HashRouter in Electron, BrowserRouter in web) |

## Getting Started

### Prerequisites

- Node.js 18+
- npm or bun

### Installation

```bash
git clone https://github.com/ricardotwumasi/dj_mentor.git
cd dj_mentor
npm install
```

### Environment Setup

Copy the example environment file and add your API tokens:

```bash
cp .env.example .env
```

Configure the following variables in `.env`:

| Variable | Description |
|----------|-------------|
| `VITE_HF_TOKEN` | Hugging Face API token for LLM tips and audio analysis |
| `VITE_HF_TEXT_MODEL` | Text generation model (default: `mistralai/Mistral-7B-Instruct-v0.3`) |
| `VITE_HF_AUDIO_ASR_MODEL` | Speech recognition model (default: `openai/whisper-large-v3-turbo`) |
| `VITE_HF_AUDIO_CLASSIFICATION_MODEL` | Audio classification model (default: `MIT/ast-finetuned-audioset-10-10-0.4593`) |
| `VITE_OLLAMA_URL` | Local Ollama server URL (default: `http://localhost:11434`) |
| `VITE_OLLAMA_MODEL` | Local LLM model (default: `llama3.1:8b`) |
| `VITE_HF_PROXY_URL` | Optional proxy URL for Hugging Face requests |

The AI coaching features work without any API keys (rule-based coaching is always available). API keys enable LLM-powered tips and audio analysis.

### Running the App

**Browser (development):**

```bash
npm run dev
```

Opens at `http://localhost:8080`.

**Electron (development):**

```bash
npm run electron:dev
```

Starts the Vite dev server and opens the app in an Electron window with native file import support.

**Electron (production):**

```bash
npm run desktop
```

Builds the renderer and launches Electron against the production bundle.

### Packaging A Downloadable Desktop Build

For hackathon/demo distribution, package the Electron app into an installable artifact:

```bash
npm run dist:mac
```

This creates desktop release files in `release/`, including a macOS `.dmg` and `.zip`.
The packaged Electron app is the recommended format for controller and MIDI demos.

If you only want the unpacked desktop bundle for quick testing:

```bash
npm run electron:pack
```

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server (browser, port 8080) |
| `npm run electron:dev` | Start Vite + Electron together |
| `npm run desktop` | Build and launch Electron production app |
| `npm run build` | Typecheck + Vite production build |
| `npm run build:dev` | Vite build without typecheck |
| `npm run typecheck` | Run TypeScript type checking |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest test suite |
| `npm run test:watch` | Run Vitest in watch mode |

## Architecture

```
src/
  store/
    useDjSessionStore.ts    -- Central Zustand store (all session state and actions)
  lib/
    audioEngine.ts          -- Web Audio API engine (dual decks, EQ, FX, loops, samplers)
    midiController.ts       -- Web MIDI abstraction (device detection, parsing, LED feedback)
    ddjFlx2Mapping.ts       -- DDJ-FLX2 hardware profile (note/CC mappings, LED messages)
    padSystem.ts            -- Pad mode definitions (Hot Cue, Pad FX, Beat Loop, Sampler)
    aiCoach.ts              -- Deterministic coaching engine
    aiProviderService.ts    -- Ollama / OpenAI / rules AI provider entry point
    aiActionExecutor.ts     -- Safe AI action execution against public audio engine methods
    huggingFaceAudioService.ts -- Audio classification and transcription
    essentiaWrapper.ts      -- BPM and key detection via Essentia.js
    lessonSystem.ts         -- Lesson library, progression, and completion checks
    desktopBridge.ts        -- Electron IPC bridge for native file access
  components/
    session/                -- DJ session UI (DeckPanel, MixerPanel, AIHud, TrackLibrary, etc.)
    landing/                -- Landing page components
    ui/                     -- shadcn/ui primitives
  pages/
    Index.tsx               -- Landing page
    Session.tsx             -- Main DJ interface
    SessionReview.tsx       -- Post-session analysis
  hooks/
    useAudioEngine.ts       -- React hook bridging audio engine to component lifecycle
electron/
  main.mjs                 -- Electron main process (window, IPC, file dialogs)
  preload.mjs              -- Electron preload script (context bridge)
```

### Data Flow

```
MIDI Controller / UI Events
        |
        v
  Zustand Store (useDjSessionStore)
        |
        v
  Audio Engine (audioEngine)
        |
        v
  UI Updates + MIDI LED Feedback
```

All state mutations flow through the Zustand store. The store dispatches to the audio engine for sound changes and to the MIDI controller for LED feedback. Components read from the store via hooks and dispatch actions back to it.

## Controller Setup

1. Connect a Pioneer DDJ-FLX2 via USB
2. Open DJ Mentor -- the controller is detected automatically
3. The MIDI debug panel (top bar) shows connection status
4. All physical controls (jog wheels, faders, pads, EQ knobs) map to their on-screen counterparts
5. LED feedback reflects the current state of pads, play/cue buttons, and mode selectors

Custom controllers can be mapped using the MIDI learn feature or by adding a new device profile in `src/lib/ddjFlx2Mapping.ts`.

## Roadmap

- Jog wheels working
- Scratching
- AI optimisation
- Add visual beats
- Update to UI
- Spotify integration for track browsing and metadata
- Stem separation (vocals, drums, bass, melody) using AI models
- Intel (x86_64) macOS build for older Macs commonly used by DJs

## Disclaimers

**Pre-release software.** DJ Mentor is under active development. Builds are unsigned and unaudited. Use at your own risk.

**No warranty.** This software is provided "as is" without warranty of any kind. The developers are not liable for any damages arising from its use.

**Unsigned binaries.** Desktop installers (.dmg, .exe) are not code-signed. Your operating system will show security warnings on first launch. See the Download page install guides for instructions.

**AI features.** AI coaching tips are generated by language models and may be inaccurate. They are intended as educational suggestions, not professional advice. AI actions that modify deck controls require user confirmation for destructive operations.

**Third-party services.** When using cloud AI providers (Hugging Face, OpenAI), structured session data is sent to their APIs. Use local Ollama for fully offline operation. See [Local LLM Setup](docs/local-llm-setup.md) for details.

**Audio files.** DJ Mentor does not distribute or stream music. Users must supply their own audio files and comply with applicable copyright laws.

## License

This project is proprietary. All rights reserved.
