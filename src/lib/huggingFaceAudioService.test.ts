import { describe, expect, it, vi } from 'vitest';

describe('huggingFaceAudioService', () => {
  it('reports configured model ids from the environment', async () => {
    vi.stubEnv('VITE_HF_TOKEN', 'hf_test_token');
    vi.stubEnv('VITE_HF_TEXT_MODEL', 'mistralai/Mistral-7B-Instruct-v0.3');
    vi.stubEnv('VITE_HF_AUDIO_ASR_MODEL', 'openai/whisper-large-v3-turbo');
    vi.stubEnv('VITE_HF_AUDIO_CLASSIFICATION_MODEL', 'MIT/ast-finetuned-audioset-10-10-0.4593');
    vi.stubEnv('VITE_OLLAMA_URL', 'http://localhost:11434');

    const { getAICompatibilityReport } = await import('@/lib/huggingFaceAudioService');
    expect(getAICompatibilityReport()).toEqual({
      huggingFaceTokenConfigured: true,
      huggingFaceProxyConfigured: false,
      ollamaConfigured: true,
      textModel: 'mistralai/Mistral-7B-Instruct-v0.3',
      audioAsrModel: 'openai/whisper-large-v3-turbo',
      audioClassificationModel: 'MIT/ast-finetuned-audioset-10-10-0.4593',
    });
  });

  it('sends raw audio bytes to the configured ASR model', async () => {
    vi.stubEnv('VITE_HF_TOKEN', 'hf_test_token');
    vi.stubEnv('VITE_HF_AUDIO_ASR_MODEL', 'openai/whisper-large-v3-turbo');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ text: 'drop on the one' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const { transcribeAudioWithHuggingFace } = await import('@/lib/huggingFaceAudioService');
    const result = await transcribeAudioWithHuggingFace(new Blob(['audio'], { type: 'audio/mpeg' }), fetchMock as typeof fetch);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('openai/whisper-large-v3-turbo');
    expect(result.text).toBe('drop on the one');
  });

  it('parses ranked audio classification labels', async () => {
    vi.stubEnv('VITE_HF_TOKEN', 'hf_test_token');
    vi.stubEnv('VITE_HF_AUDIO_CLASSIFICATION_MODEL', 'MIT/ast-finetuned-audioset-10-10-0.4593');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          { label: 'Electronic music', score: 0.91 },
          { label: 'Speech', score: 0.22 },
        ]),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    const { classifyAudioWithHuggingFace } = await import('@/lib/huggingFaceAudioService');
    const result = await classifyAudioWithHuggingFace(new Blob(['audio'], { type: 'audio/mpeg' }), fetchMock as typeof fetch);

    expect(result.labels[0]).toEqual({ label: 'Electronic music', score: 0.91 });
    expect(result.model).toBe('MIT/ast-finetuned-audioset-10-10-0.4593');
  });
});
