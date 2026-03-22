import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Circle, Headphones, MessageSquareMore, Minus, Search, TrendingDown, TrendingUp, Usb, Users } from 'lucide-react';

import { PerformanceData } from '@/lib/aiCoach';
import { AIProviderMode } from '@/lib/aiProviderService';
import { Button } from '@/components/ui/button';
import { AISettings } from '@/components/ui/ai-settings';
import { AICompatibilityReport } from '@/lib/huggingFaceAudioService';

interface SessionHeaderProps {
  smartFader: boolean;
  onSmartFaderToggle: () => void;
  mode: 'learning' | 'assist';
  onModeChange: (mode: 'learning' | 'assist') => void;
  mixScore: number;
  performance: PerformanceData;
  midiConnected: boolean;
  midiStatusMessage: string;
  midiDebug: boolean;
  onMidiDebugToggle: () => void;
  onMidiRefresh: () => void;
  isRecording: boolean;
  onRecordingToggle: () => void;
  llmEnabled: boolean;
  allowHuggingFaceFallback: boolean;
  llmStatus: 'idle' | 'generating-tip' | 'generating-summary' | 'error';
  aiCompatibility: AICompatibilityReport;
  aiProviderMode: AIProviderMode;
  openaiKey: string;
  ollamaModel: string;
  onLLMEnabledChange: (enabled: boolean) => void;
  onAllowHuggingFaceFallbackChange: (enabled: boolean) => void;
  onOpenAIKeyChange: (key: string) => void;
  onOllamaModelChange: (model: string) => void;
  onAIProviderRefresh: () => Promise<unknown> | void;
  audienceContextSet: boolean;
  onAudienceOpen: () => void;
  chatOpen: boolean;
  chatHasUnread: boolean;
  onChatToggle: () => void;
  onEndSession: () => void;
}

export const SessionHeader = ({
  smartFader,
  onSmartFaderToggle,
  mode,
  onModeChange,
  mixScore,
  performance,
  midiConnected,
  midiStatusMessage,
  midiDebug,
  onMidiDebugToggle,
  onMidiRefresh,
  isRecording,
  onRecordingToggle,
  llmEnabled,
  allowHuggingFaceFallback,
  llmStatus,
  aiCompatibility,
  aiProviderMode,
  openaiKey,
  ollamaModel,
  onLLMEnabledChange,
  onAllowHuggingFaceFallbackChange,
  onOpenAIKeyChange,
  onOllamaModelChange,
  onAIProviderRefresh,
  audienceContextSet,
  onAudienceOpen,
  chatOpen,
  chatHasUnread,
  onChatToggle,
  onEndSession,
}: SessionHeaderProps) => {
  const navigate = useNavigate();
  const providerDotClass =
    aiProviderMode === 'ollama'
      ? 'bg-primary animate-pulse-glow'
      : aiProviderMode === 'openai'
        ? 'bg-sky-400'
        : 'bg-white/35';
  const providerTextClass =
    aiProviderMode === 'ollama'
      ? 'text-primary border-primary/25 bg-primary/10'
      : aiProviderMode === 'openai'
        ? 'text-sky-300 border-sky-400/20 bg-sky-400/10'
        : 'text-white/65 border-white/10 bg-white/5';

  const TrendIcon = performance.trend === 'improving' ? TrendingUp : performance.trend === 'dropping' ? TrendingDown : Minus;
  const trendColor = performance.trend === 'improving'
    ? 'text-neon-green'
    : performance.trend === 'dropping'
      ? 'text-neon-red'
      : 'text-muted-foreground';

  return (
    <header className="session-header flex min-h-10 shrink-0 items-center justify-between gap-3 border-b border-border/30 bg-card px-3 py-1">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => navigate('/')}>
          <ArrowLeft className="h-3.5 w-3.5" />
        </Button>
        <div className="flex items-center gap-1.5">
          <Headphones className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">DJ Mentor</span>
        </div>
        {midiConnected && (
          <div className="ml-1 flex items-center gap-1 text-neon-green">
            <Usb className="h-3 w-3" />
            <span className="text-[8px] font-mono">MIDI</span>
          </div>
        )}
        <span className={`text-[8px] font-mono ${midiConnected ? 'text-neon-green' : 'text-muted-foreground'}`}>
          {midiStatusMessage}
        </span>
        <button
          onClick={onMidiDebugToggle}
          className={`rounded px-2 py-1 text-[8px] font-mono transition-colors ${
            midiDebug ? 'bg-primary/15 text-primary' : 'bg-dj-surface text-muted-foreground'
          }`}
        >
          MIDI DBG
        </button>
        <button
          onClick={onMidiRefresh}
          className="rounded bg-dj-surface px-2 py-1 text-[8px] font-mono text-muted-foreground transition-colors hover:text-foreground"
          title="Rescan MIDI devices"
        >
          <Search className="mr-1 inline-block h-3 w-3" />
          SCAN
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-mono text-muted-foreground">SCORE</span>
          <span className={`font-mono text-xs font-bold tabular-nums ${
            mixScore > 80 ? 'text-neon-amber' : mixScore < 40 ? 'text-neon-red' : 'text-white/90'
          }`}>{mixScore}</span>
          <TrendIcon className={`h-3 w-3 ${trendColor}`} />
          {performance.streak > 2 && (
            <span className="text-[8px] font-mono text-neon-amber">HOT {performance.streak}</span>
          )}
        </div>

        <div className="flex items-center gap-0.5 rounded bg-secondary p-0.5">
          <button
            onClick={() => onModeChange('learning')}
            className={`rounded px-2 py-0.5 text-[10px] font-medium transition-all duration-200 ${
              mode === 'learning' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Learn
          </button>
          <button
            onClick={() => onModeChange('assist')}
            className={`rounded px-2 py-0.5 text-[10px] font-medium transition-all duration-200 ${
              mode === 'assist' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Assist
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-mono text-muted-foreground">AI</span>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px] font-mono uppercase tracking-widest ${providerTextClass}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${providerDotClass}`} />
            {aiProviderMode === 'ollama' ? 'OLLAMA' : aiProviderMode === 'openai' ? 'OPENAI' : 'RULES'}
          </span>
          <AISettings
            enabled={llmEnabled}
            allowHuggingFaceFallback={allowHuggingFaceFallback}
            status={llmStatus}
            compatibility={aiCompatibility}
            providerMode={aiProviderMode}
            openaiKey={openaiKey}
            ollamaModel={ollamaModel}
            onEnabledChange={onLLMEnabledChange}
            onAllowHuggingFaceFallbackChange={onAllowHuggingFaceFallbackChange}
            onOpenAIKeyChange={onOpenAIKeyChange}
            onOllamaModelChange={onOllamaModelChange}
            onRefreshProvider={onAIProviderRefresh}
          />
          <Button
            variant="deck"
            size="sm"
            className="relative h-6 gap-1 text-[9px]"
            onClick={onAudienceOpen}
          >
            <Users className="h-3 w-3" />
            Audience
            {audienceContextSet && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
          </Button>
          <Button
            variant="deck"
            size="sm"
            className="relative h-6 gap-1 text-[9px]"
            onClick={onChatToggle}
          >
            <MessageSquareMore className="h-3 w-3" />
            {chatOpen ? 'Chat Open' : 'Chat'}
            {chatHasUnread && !chatOpen && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
          </Button>
          <button
            onClick={onSmartFaderToggle}
            className={`relative h-5 w-9 rounded-full transition-all duration-300 ${
              smartFader ? 'bg-primary glow-green' : 'bg-secondary'
            }`}
          >
            <div className={`absolute top-0.5 h-4 w-4 rounded-full transition-all duration-300 ${
              smartFader ? 'left-[18px] bg-primary-foreground' : 'left-0.5 bg-muted-foreground'
            }`} />
          </button>
        </div>

        <Button
          variant={isRecording ? 'destructive' : 'deck'}
          size="sm"
          className="h-6 text-[9px]"
          onClick={onRecordingToggle}
        >
          <Circle className={`h-3 w-3 ${isRecording ? 'fill-current' : ''}`} />
          {isRecording ? 'REC' : 'Record'}
        </Button>

        <Button variant="deck" size="sm" className="h-6 text-[9px]" onClick={onEndSession}>
          End
        </Button>
      </div>
    </header>
  );
};
