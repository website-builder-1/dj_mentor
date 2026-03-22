/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_HF_TOKEN?: string;
  readonly VITE_HF_TEXT_MODEL?: string;
  readonly VITE_HF_MODEL?: string;
  readonly VITE_HF_AUDIO_ASR_MODEL?: string;
  readonly VITE_HF_AUDIO_CLASSIFICATION_MODEL?: string;
  readonly VITE_HF_PROXY_URL?: string;
  readonly VITE_OLLAMA_URL?: string;
  readonly VITE_OLLAMA_MODEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface DesktopAudioFileDescriptor {
  name: string;
  path: string;
  type: string;
  size: number;
  lastModified: number;
  arrayBuffer: ArrayBuffer;
}

interface Window {
  desktop?: {
    platform: string;
    versions: Record<string, string>;
    openAudioFiles: () => Promise<DesktopAudioFileDescriptor[]>;
    openExternal?: (url: string) => Promise<boolean>;
    getApiBaseUrl?: () => Promise<string | null>;
    ollamaRequest?: (url: string, body: unknown) => Promise<{ ok: boolean; status?: number; text?: string; error?: string }>;
    ollamaPing?: () => Promise<{ ok: boolean; error?: string }>;
  };
  electronAPI?: {
    platform: string;
    versions: Record<string, string>;
    openAudioFiles: () => Promise<DesktopAudioFileDescriptor[]>;
    openExternal?: (url: string) => Promise<boolean>;
    getApiBaseUrl?: () => Promise<string | null>;
    ollamaRequest?: (url: string, body: unknown) => Promise<{ ok: boolean; status?: number; text?: string; error?: string }>;
    ollamaPing?: () => Promise<{ ok: boolean; error?: string }>;
  };
}
