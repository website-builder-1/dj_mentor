export interface AudioTranscriptResult {
  text: string;
  source: 'huggingface-asr';
  model: string;
}

export interface AudioClassificationLabel {
  label: string;
  score: number;
}

export interface AudioClassificationResult {
  labels: AudioClassificationLabel[];
  source: 'huggingface-audio-classification';
  model: string;
}

export interface AICompatibilityReport {
  huggingFaceTokenConfigured: boolean;
  huggingFaceProxyConfigured: boolean;
  ollamaConfigured: boolean;
  textModel: string;
  audioAsrModel: string;
  audioClassificationModel: string;
}

const DEFAULT_ASR_MODEL = 'openai/whisper-large-v3-turbo';
const DEFAULT_AUDIO_CLASSIFICATION_MODEL = 'MIT/ast-finetuned-audioset-10-10-0.4593';
const DEFAULT_TEXT_MODEL = 'mistralai/Mistral-7B-Instruct-v0.3';

function getEnvString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function getHuggingFaceToken() {
  return getEnvString(import.meta.env.VITE_HF_TOKEN);
}

function getTextModel() {
  return getEnvString(import.meta.env.VITE_HF_TEXT_MODEL) ?? getEnvString(import.meta.env.VITE_HF_MODEL) ?? DEFAULT_TEXT_MODEL;
}

function getAsrModel() {
  return getEnvString(import.meta.env.VITE_HF_AUDIO_ASR_MODEL) ?? DEFAULT_ASR_MODEL;
}

function getAudioClassificationModel() {
  return getEnvString(import.meta.env.VITE_HF_AUDIO_CLASSIFICATION_MODEL) ?? DEFAULT_AUDIO_CLASSIFICATION_MODEL;
}

async function postBinaryToModel<T>(
  model: string,
  audio: Blob,
  token: string,
  contentType = 'audio/mpeg',
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const body =
    typeof audio.arrayBuffer === 'function'
      ? await audio.arrayBuffer()
      : await new Response(audio).arrayBuffer();

  const response = await fetchImpl(`https://api-inference.huggingface.co/models/${model}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': contentType,
    },
    body,
  });

  if (!response.ok) {
    throw new Error(`Hugging Face audio request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

export function getAICompatibilityReport(): AICompatibilityReport {
  return {
    huggingFaceTokenConfigured: Boolean(getHuggingFaceToken()),
    huggingFaceProxyConfigured: Boolean(getEnvString(import.meta.env.VITE_HF_PROXY_URL)),
    ollamaConfigured: Boolean(getEnvString(import.meta.env.VITE_OLLAMA_URL)),
    textModel: getTextModel(),
    audioAsrModel: getAsrModel(),
    audioClassificationModel: getAudioClassificationModel(),
  };
}

export async function transcribeAudioWithHuggingFace(audio: Blob, fetchImpl: typeof fetch = fetch): Promise<AudioTranscriptResult> {
  const token = getHuggingFaceToken();
  if (!token) {
    throw new Error('Missing VITE_HF_TOKEN for Hugging Face ASR.');
  }

  const model = getAsrModel();
  const data = await postBinaryToModel<{ text?: string }>(model, audio, token, audio.type || 'audio/mpeg', fetchImpl);
  return {
    text: (data.text ?? '').trim(),
    source: 'huggingface-asr',
    model,
  };
}

export async function classifyAudioWithHuggingFace(
  audio: Blob,
  fetchImpl: typeof fetch = fetch,
): Promise<AudioClassificationResult> {
  const token = getHuggingFaceToken();
  if (!token) {
    throw new Error('Missing VITE_HF_TOKEN for Hugging Face audio classification.');
  }

  const model = getAudioClassificationModel();
  const data = await postBinaryToModel<Array<{ label?: string; score?: number }>>(
    model,
    audio,
    token,
    audio.type || 'audio/mpeg',
    fetchImpl,
  );

  const labels = Array.isArray(data)
    ? data
        .map((item) => ({
          label: item.label ?? 'unknown',
          score: Number(item.score ?? 0),
        }))
        .sort((left, right) => right.score - left.score)
        .slice(0, 5)
    : [];

  return {
    labels,
    source: 'huggingface-audio-classification',
    model,
  };
}
