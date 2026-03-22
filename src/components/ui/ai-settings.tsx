import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Settings2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { AICompatibilityReport } from '@/lib/huggingFaceAudioService';
import { AIProviderMode, detectOllama } from '@/lib/aiProviderService';
import { APP_VERSION } from '@/lib/version';

interface AISettingsProps {
  enabled: boolean;
  allowHuggingFaceFallback: boolean;
  status: 'idle' | 'generating-tip' | 'generating-summary' | 'error';
  compatibility: AICompatibilityReport;
  providerMode: AIProviderMode;
  openaiKey: string;
  ollamaModel: string;
  onEnabledChange: (enabled: boolean) => void;
  onAllowHuggingFaceFallbackChange: (enabled: boolean) => void;
  onOpenAIKeyChange: (key: string) => void;
  onOllamaModelChange: (model: string) => void;
  onRefreshProvider: () => Promise<unknown> | void;
}

export const AISettings = ({
  enabled,
  allowHuggingFaceFallback,
  status,
  compatibility,
  providerMode,
  openaiKey,
  ollamaModel,
  onEnabledChange,
  onAllowHuggingFaceFallbackChange,
  onOpenAIKeyChange,
  onOllamaModelChange,
  onRefreshProvider,
}: AISettingsProps) => {
  const [ollamaRunning, setOllamaRunning] = useState<boolean | null>(null);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const statusLabel =
    status === 'generating-tip'
      ? 'Generating live tip'
      : status === 'generating-summary'
        ? 'Generating summary'
        : status === 'error'
          ? 'Using fallback tips'
          : 'Idle';
  const providerLabel =
    providerMode === 'ollama'
      ? '🟢 Ollama (local)'
      : providerMode === 'openai'
        ? '🔵 OpenAI'
        : '⚪ Rules only';
  const lastCheckedLabel = useMemo(
    () => (lastCheckedAt ? new Date(lastCheckedAt).toLocaleTimeString() : 'Not checked yet'),
    [lastCheckedAt],
  );

  const refreshOllamaStatus = useCallback(async (withProviderRefresh = false) => {
    setCheckingOllama(true);
    try {
      const detected = await detectOllama();
      setOllamaRunning(detected);
      setLastCheckedAt(Date.now());
      if (withProviderRefresh) {
        await onRefreshProvider();
      }
    } finally {
      setCheckingOllama(false);
    }
  }, [onRefreshProvider]);

  useEffect(() => {
    void refreshOllamaStatus(false);
  }, [refreshOllamaStatus]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="deck" size="sm" className="h-6 gap-1 text-[9px]">
          <Settings2 className="h-3 w-3" />
          AI
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4">
        <div>
          <div className="text-xs font-semibold text-foreground">AI Tip Settings</div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Genre-aware coaching and library highlighting stay local. These settings control the provider used for live coaching decisions and review text.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-md border border-border/50 p-3">
          <div>
            <div className="text-xs font-medium text-foreground">Enable AI coach</div>
            <p className="text-[11px] text-muted-foreground">Uses Ollama first, then OpenAI if cloud fallback is allowed.</p>
          </div>
          <Switch checked={enabled} onCheckedChange={onEnabledChange} />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-md border border-border/50 p-3">
          <div>
            <div className="text-xs font-medium text-foreground">Allow cloud fallback</div>
            <p className="text-[11px] text-muted-foreground">Uses your pasted OpenAI key only when Ollama is unavailable.</p>
          </div>
          <Switch checked={allowHuggingFaceFallback} onCheckedChange={onAllowHuggingFaceFallbackChange} />
        </div>

        <div className="space-y-2 rounded-md border border-border/50 p-3">
          <div className="text-[11px] font-medium text-foreground">OpenAI API Key</div>
          <Input
            value={openaiKey}
            onChange={(event) => onOpenAIKeyChange(event.target.value)}
            placeholder="sk-..."
            autoComplete="off"
            spellCheck={false}
            className="h-8 font-mono text-[11px]"
          />
          <p className="text-[11px] text-muted-foreground">
            Paste your own key to enable OpenAI when local Ollama is unavailable.
          </p>
        </div>

        <div className="space-y-2 rounded-md border border-border/50 p-3">
          <div className="text-[11px] font-medium text-foreground">Ollama model</div>
          <Input
            value={ollamaModel}
            onChange={(event) => onOllamaModelChange(event.target.value)}
            placeholder="mistral"
            autoComplete="off"
            spellCheck={false}
            className="h-8 font-mono text-[11px]"
          />
          <p className="text-[11px] text-muted-foreground">
            Local model used when Ollama is available.
          </p>
        </div>

        <div className="rounded-md bg-secondary/60 px-3 py-2 text-[11px] text-muted-foreground">
          Active: <span className="text-foreground">{providerMode === 'ollama' ? 'OLLAMA' : providerMode === 'openai' ? 'OPENAI' : 'RULES'}</span>
        </div>

        <div className="rounded-md bg-secondary/60 px-3 py-2 text-[11px] text-muted-foreground">
          Model status: <span className="text-foreground">{statusLabel}</span>
        </div>

        <div className="space-y-2 rounded-md border border-border/50 p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium text-foreground">Ollama status</div>
              <p className={`text-[11px] ${ollamaRunning ? 'text-neon-green' : 'text-muted-foreground'}`}>
                {ollamaRunning === null ? 'Checking Ollama…' : ollamaRunning ? '🟢 Ollama is running' : '⚪ Ollama not detected'}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-[10px] font-mono"
              onClick={() => void refreshOllamaStatus(true)}
              disabled={checkingOllama}
            >
              <RefreshCw className={`h-3 w-3 ${checkingOllama ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
          {!ollamaRunning && ollamaRunning !== null && (
            <p className="text-[11px] text-muted-foreground">
              To use local AI: install Ollama and run <span className="font-mono text-foreground">'ollama serve'</span> in your terminal
            </p>
          )}
          <div className="text-[11px] text-muted-foreground">
            Last checked: <span className="text-foreground">{lastCheckedLabel}</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            Provider: <span className="text-foreground">{providerLabel}</span>
          </div>
        </div>

        <div className="space-y-2 rounded-md border border-border/50 p-3 text-[11px] text-muted-foreground">
          <div>
            Hugging Face token:{' '}
            <span className="text-foreground">{compatibility.huggingFaceTokenConfigured ? 'configured' : 'missing'}</span>
          </div>
          <div>
            Text model: <span className="text-foreground">{compatibility.textModel}</span>
          </div>
          <div>
            Audio to text: <span className="text-foreground">{compatibility.audioAsrModel}</span>
          </div>
          <div>
            Audio classification: <span className="text-foreground">{compatibility.audioClassificationModel}</span>
          </div>
        </div>

        <div className="text-center text-[10px] text-muted-foreground">
          DJ Mentor v{APP_VERSION}
        </div>
      </PopoverContent>
    </Popover>
  );
};
