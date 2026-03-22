# Local LLM Setup

## Ollama

1. Install [Ollama](https://ollama.com/).
2. Pull a model, for example:

```bash
ollama pull llama3.1:8b
```

3. Start Ollama so the REST API is available on `http://localhost:11434`.

Optional environment variables:

- `VITE_OLLAMA_URL`
- `VITE_OLLAMA_MODEL`
- `VITE_HF_TEXT_MODEL`
- `VITE_HF_AUDIO_ASR_MODEL`
- `VITE_HF_AUDIO_CLASSIFICATION_MODEL`
- `VITE_HF_PROXY_URL`
- `VITE_HF_MODEL`
- `VITE_HF_TOKEN` for development-only direct HF calls

## Hardware guidance

- `8GB RAM`: small models only, limited headroom
- `16GB RAM`: workable for `7B` to `8B` class models
- `32GB RAM`: much more comfortable for local experimentation
- GPU acceleration is strongly recommended for `13B+` models

## Privacy model

- Local Ollama tips stay on the machine.
- Hugging Face fallback only receives structured numeric analysis and session data.
- Raw audio buffers are never forwarded to the LLM layer.

## Diagnostics

Run:

```bash
npm run ai:diagnostics
```

This checks:

- whether a Hugging Face token is configured
- which text, ASR, and audio classification models are active
- whether those Hugging Face model ids resolve
- whether Ollama is reachable on the configured base URL hsdajdsdkjasdkjadkasdkansd