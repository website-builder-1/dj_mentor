import fs from 'node:fs/promises';
import path from 'node:path';

const cwd = process.cwd();
const envPath = path.join(cwd, '.env');

function parseEnv(raw) {
  return raw
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith('#'))
    .reduce((acc, line) => {
      const separatorIndex = line.indexOf('=');
      if (separatorIndex === -1) {
        return acc;
      }
      const key = line.slice(0, separatorIndex).trim();
      const value = line.slice(separatorIndex + 1).trim();
      acc[key] = value;
      return acc;
    }, {});
}

async function readEnvFile() {
  try {
    const raw = await fs.readFile(envPath, 'utf8');
    return parseEnv(raw);
  } catch {
    return {};
  }
}

async function checkModel(modelId) {
  try {
    const response = await fetch(`https://huggingface.co/api/models/${modelId}`);
    if (!response.ok) {
      return {
        modelId,
        ok: false,
        status: response.status,
      };
    }
    const data = await response.json();
    return {
      modelId,
      ok: true,
      pipelineTag: data.pipeline_tag ?? 'unknown',
      private: Boolean(data.private),
    };
  } catch (error) {
    return {
      modelId,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function checkOllama(baseUrl) {
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/tags`);
    if (!response.ok) {
      return { ok: false, status: response.status };
    }
    const data = await response.json();
    return {
      ok: true,
      models: Array.isArray(data.models) ? data.models.length : 0,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main() {
  const env = await readEnvFile();
  const tokenConfigured = Boolean(env.VITE_HF_TOKEN);
  const ollamaUrl = env.VITE_OLLAMA_URL || 'http://localhost:11434';
  const textModel = env.VITE_HF_TEXT_MODEL || env.VITE_HF_MODEL || 'mistralai/Mistral-7B-Instruct-v0.3';
  const asrModel = env.VITE_HF_AUDIO_ASR_MODEL || 'openai/whisper-large-v3-turbo';
  const classificationModel = env.VITE_HF_AUDIO_CLASSIFICATION_MODEL || 'MIT/ast-finetuned-audioset-10-10-0.4593';

  const [textModelCheck, asrModelCheck, classificationModelCheck, ollamaCheck] = await Promise.all([
    checkModel(textModel),
    checkModel(asrModel),
    checkModel(classificationModel),
    checkOllama(ollamaUrl),
  ]);

  const report = {
    env: {
      tokenConfigured,
      ollamaUrl,
      textModel,
      asrModel,
      classificationModel,
    },
    huggingFaceModels: [textModelCheck, asrModelCheck, classificationModelCheck],
    ollama: ollamaCheck,
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
