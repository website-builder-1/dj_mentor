# Contributing to DJ Mentor

Thank you for contributing to DJ Mentor! This document outlines our guidelines for contributions, with a particular focus on transparency around AI-assisted development.

## AI-Assisted Contributions

Many contributors use AI coding assistants (Claude, ChatGPT, Codex, GitHub Copilot, etc.). We welcome this, but require transparency about how contributions are produced.

### Commit Message Guidelines

When code is AI-assisted, note this in the commit message:

```
Refactored transition engine (generated with Claude, edited by @username)
```

Or use the co-author convention:

```
Add gamification XP system

Co-authored-by: Claude <noreply@anthropic.com>
```

### What to Include

- **Which AI tool** was used (Claude, ChatGPT, Codex, Copilot, etc.)
- **What was generated** vs. what was manually written or reviewed
- **Whether the contributor reviewed and tested** the AI-generated code

### Why This Matters

- **Security:** AI-generated code may contain subtle vulnerabilities that differ from human-written patterns. Knowing the source helps reviewers focus their attention.
- **Reproducibility:** Understanding how code was produced helps others maintain and extend it.
- **Accountability:** Clear attribution ensures we know who reviewed and approved each change.

## Code Review Requirements

All contributions must go through pull request review before merging. For each file in a PR, reviewers should assess:

### Security
- No hardcoded secrets or API keys
- Input validation on all external data
- No unsafe DOM manipulation (e.g., `dangerouslySetInnerHTML` with user content)
- No unvalidated URLs or protocols in IPC handlers

### Correctness
- Logic handles edge cases
- Async operations have proper error handling
- No race conditions in state management
- Audio engine calls use validated, bounded values

### Quality
- Code is readable and well-structured
- No dead code or unused imports
- Tests cover new functionality
- No `console.log` statements in production code

## Critical Files — Do Not Modify Without Discussion

These files are the real-time audio and MIDI backbone. Changes require explicit discussion and testing:

- `src/lib/audioEngine.ts` — Web Audio API engine
- `src/lib/midiController.ts` — Web MIDI abstraction
- `src/lib/ddjFlx2Mapping.ts` — Hardware MIDI bindings
- `src/lib/essentiaWrapper.ts` — WASM audio analysis

## Commit Message Policy

All commits must have a message of **at least 160 characters** (subject + body combined). This is enforced by CI and a local git hook.

Use a blank line after the subject, then explain **why** the change was made:

```
Fix crossfader curve interpolation for scratch mode

The cubic bezier curve was using the wrong control points, causing
the crossfader to jump at the midpoint during scratch transitions.
Updated to match the Pioneer DDJ-FLX2 hardware curve profile.

Co-authored-by: Claude <noreply@anthropic.com>
```

**AI attribution** is required for AI-assisted commits. Add one of:
- `Co-authored-by: Claude <noreply@anthropic.com>` (or the relevant AI tool)
- A note like `generated with Claude, edited by @username`

The CI pipeline warns (but does not block) when attribution is missing. The local git hook does the same.

## Development Setup

```bash
git clone https://github.com/ricardotwumasi/dj_mentor.git
cd dj_mentor
npm install        # Also installs git hooks automatically
cp .env.example .env
npm run dev
```

### Git Hooks

Git hooks are installed automatically when you run `npm install` (via the `prepare` script). They live in `.githooks/` and are checked into the repo.

To install manually:
```bash
git config core.hooksPath .githooks
```

Currently installed hooks:
- **`commit-msg`** — Rejects commits with <160 character messages. Warns if no AI attribution is detected.

## CI Pipeline

Every PR targeting `main` runs two GitHub Actions workflows:

### Quality (`ci.yml`)
| Check | Command | Blocks merge? |
|-------|---------|---------------|
| TypeScript | `npm run typecheck` | Yes |
| ESLint | `npm run lint` | Yes |
| Vitest | `npm run test` | Yes |
| Commit messages | 160-char minimum | Yes |
| AI attribution | Co-authored-by check | Warning only |

### Security (`security.yml`)
| Check | Tool | Blocks merge? |
|-------|------|---------------|
| Dependency audit | `npm audit --audit-level=high` | Yes |
| Secrets scan | TruffleHog | Yes |
| SAST | Semgrep (JS/TS/React rulesets) | Yes |

The security workflow also runs weekly on a schedule.

**If CI fails**, fix the issue locally and push again. Run `npm run typecheck && npm run lint && npm run test` before pushing to catch issues early.

## Testing

```bash
npm run test        # Run Vitest suite
npm run typecheck   # TypeScript type checking
npm run lint        # ESLint
```

All tests must pass before submitting a PR.
