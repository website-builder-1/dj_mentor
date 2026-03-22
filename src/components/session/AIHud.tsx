import { useState } from 'react';
import { Brain, ChevronDown } from 'lucide-react';

import { Feedback } from '@/lib/aiCoach';
import { AIAction, AIDecision } from '@/lib/aiProviderService';
import { ExecutionResult } from '@/lib/aiActionExecutor';

interface AIHudProps {
  active: boolean;
  mode: 'learning' | 'assist';
  feedbacks: Feedback[];
  overlays?: string[];
  transitionPlan?: {
    status: string;
    confidence: number;
    reason: string;
    waitBars: number;
    recommendedActions: string[];
    noiseRecipe: { family: string } | null;
  } | null;
  currentGuide?: {
    title: string;
    summary: string;
    steps: string[];
    stylePairing: string;
    source: Feedback['source'];
  } | null;
  learningGuide?: {
    focus: string;
    coachTip: string;
    detail: string;
    highlightElement: string | null;
    highlightInstruction: string;
    confidence: number;
    targetDeckId: 'A' | 'B' | null;
  } | null;
  automationCue?: {
    focus: string;
    detail: string;
    highlightElement: string | null;
    highlightInstruction: string;
    confidence: number;
    targetDeckId: 'A' | 'B' | null;
    actionLabel: string;
  } | null;
  decision?: AIDecision | null;
  pendingActions?: AIAction[];
  lastExecutedActions?: ExecutionResult[];
  onExecutePendingActions?: () => void;
  onClearPendingActions?: () => void;
}

function getSourceLabel(source?: Feedback['source']) {
  if (source === 'llm-local') return 'LLM local';
  if (source === 'llm-openai') return 'OpenAI';
  if (source === 'llm-hf') return 'LLM hf';
  if (source === 'rule') return 'Rules';
  if (source === 'overlay') return 'Overlay';
  return null;
}

function formatActionLabel(action: AIAction) {
  const deck = action.deck === 'A' || action.deck === 'B' ? ` (${action.deck})` : '';
  if (action.type === 'set_crossfader') return 'Crossfader';
  if (action.type === 'set_volume') return `Volume${deck}`;
  if (action.type === 'set_eq') {
    const band = String(action.params.band ?? '').toLowerCase();
    if (band === 'low') return `Bass EQ${deck}`;
    if (band === 'mid') return `Mid EQ${deck}`;
    if (band === 'high') return `High EQ${deck}`;
    return `EQ${deck}`;
  }
  if (action.type === 'set_tempo') return `Tempo${deck}`;
  if (action.type === 'nudge_tempo') return `Tempo nudge${deck}`;
  if (action.type === 'sync_bpm') return `BPM Sync${deck}`;
  if (action.type === 'set_filter') return `Filter${deck}`;
  if (action.type === 'set_loop') return `Loop${deck}`;
  if (action.type === 'play') return `Play${deck}`;
  if (action.type === 'pause') return `Pause${deck}`;
  if (action.type === 'cue') return `Cue${deck}`;
  if (action.type === 'set_fx') return `FX${deck}`;
  if (action.type === 'set_reverb') return `Reverb${deck}`;
  if (action.type === 'set_echo') return `Echo${deck}`;
  if (action.type === 'load_next_track') return `Load next track${deck}`;
  return String(action.type).replace(/_/g, ' ');
}

export const AIHud = ({
  active,
  mode,
  feedbacks,
  overlays = [],
  transitionPlan = null,
  currentGuide = null,
  learningGuide = null,
  automationCue = null,
  decision = null,
  pendingActions = [],
  lastExecutedActions = [],
  onExecutePendingActions,
  onClearPendingActions,
}: AIHudProps) => {
  const [expanded, setExpanded] = useState(true);

  if (!active) return null;

  const typeStyles = {
    success: 'border-primary/30 bg-primary/5 text-neon-green',
    warning: 'border-accent/30 bg-accent/5 text-neon-amber',
    error: 'border-destructive/30 bg-destructive/5 text-neon-red',
    info: 'border-border bg-card text-muted-foreground',
  };

  const dotStyles = {
    success: 'bg-primary',
    warning: 'bg-accent',
    error: 'bg-destructive',
    info: 'bg-muted-foreground',
  };

  const overlayMessages = overlays.map((text, index) => ({
    id: `overlay-${index}`,
    type: 'warning' as const,
    text,
    timestamp: Date.now(),
    category: 'overlay',
    source: 'overlay' as const,
  }));

  const displayFeedbacks = (overlayMessages.length > 0 ? overlayMessages : feedbacks).slice(0, 4);
  const showListeningState = !decision && !currentGuide && !transitionPlan && !learningGuide && displayFeedbacks.length === 0;
  const executedLabels = lastExecutedActions
    .filter((result) => result.success)
    .map((result) => formatActionLabel(result.action));

  return (
    <div className="ai-hud fixed bottom-[clamp(8.5rem,22vh,13rem)] left-1/2 z-30 w-[min(24rem,calc(100vw-1.25rem))] -translate-x-1/2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between rounded-t-lg border border-border/50 border-b-0 bg-card px-3 py-2"
      >
        <div className="flex items-center gap-2">
          <Brain className="h-3.5 w-3.5 text-primary" />
          <span className="text-[10px] font-mono uppercase tracking-widest text-primary">
            DJ Mentor - {mode}
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse-glow" />
        </div>
        <ChevronDown
          className={`h-3 w-3 text-muted-foreground transition-transform duration-200 ${expanded ? '' : 'rotate-180'}`}
        />
      </button>

      {expanded && (
        <div className="max-h-[min(18rem,36vh)] space-y-1.5 overflow-auto rounded-b-lg border border-border/50 border-t-0 bg-card/95 p-2 backdrop-blur-sm">
          {mode === 'assist' && (
            <div className="rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[10px] font-mono uppercase tracking-widest text-amber-200">
              🤖 AI Assist Active
            </div>
          )}
          {mode === 'assist' && automationCue && (
            <div className="rounded-md border border-amber-400/30 bg-amber-400/8 px-3 py-2 text-xs font-mono text-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-widest text-amber-300">AI is moving</span>
                <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                  {Math.round(automationCue.confidence * 100)}%
                </span>
              </div>
              <div className="mt-1 text-amber-100">{automationCue.focus}</div>
              <div className="mt-1 text-[10px] text-muted-foreground">{automationCue.highlightInstruction}</div>
              <div className="mt-1 text-[10px] text-muted-foreground">{automationCue.detail}</div>
            </div>
          )}
          {mode === 'learning' && learningGuide && (
            <div className="rounded-md border border-cyan-400/30 bg-cyan-400/8 px-3 py-2 text-xs font-mono text-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-widest text-cyan-300">Learning Focus</span>
                <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                  {Math.round(learningGuide.confidence)}%
                </span>
              </div>
              <div className="mt-1 text-cyan-100">{learningGuide.focus}</div>
              <div className="mt-1 text-[10px] text-muted-foreground">{learningGuide.coachTip}</div>
              <div className="mt-1 text-[10px] text-muted-foreground">{learningGuide.detail}</div>
            </div>
          )}
          {showListeningState && (
            <div className="rounded-md border border-border/60 bg-card/80 px-3 py-3 text-xs font-mono text-foreground">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-primary animate-pulse-glow" />
                <span className="text-[10px] uppercase tracking-widest text-primary">DJ Mentor</span>
              </div>
              <div className="mt-2 text-sm text-white/72">Listening to your mix...</div>
            </div>
          )}
          {decision && (
            <div className="rounded-md border border-emerald-400/25 bg-emerald-400/6 px-3 py-2 text-xs font-mono text-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-widest text-emerald-300">AI decision</span>
                <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                  {decision.urgency} / {Math.round(decision.confidence * 100)}%
                </span>
              </div>
              <div className="mt-1 text-emerald-100">{decision.coachTip ?? decision.reason}</div>
              <div className="mt-1 text-[10px] text-muted-foreground">
                {decision.action.replace(/_/g, ' ')} / {decision.reason}
              </div>
              {pendingActions.length > 0 && decision.requiresUserConfirmation && (
                <div className="mt-2 rounded border border-amber-500/30 bg-black/20 p-2">
                  <div className="mb-1 text-[10px] uppercase tracking-widest text-amber-400">
                    🤖 AI wants to:
                  </div>
                  {pendingActions.map((action, index) => (
                    <div key={`${action.type}-${index}`} className="text-[11px] text-gray-300">
                      • {formatActionLabel(action)}
                    </div>
                  ))}
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={onExecutePendingActions}
                      className="rounded bg-amber-500 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-black"
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      onClick={onClearPendingActions}
                      className="px-2 py-1 text-[10px] uppercase tracking-widest text-gray-400"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              )}
              {executedLabels.length > 0 && (
                <div className="mt-2 text-[10px] uppercase tracking-widest text-emerald-400">
                  ✓ AI adjusted: {executedLabels.join(', ')}
                </div>
              )}
            </div>
          )}
          {currentGuide && (
            <div className="rounded-md border border-primary/30 bg-primary/6 px-3 py-2 text-xs font-mono text-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-widest text-primary">Current transition</span>
                <span className="text-[9px] uppercase tracking-widest text-muted-foreground">{currentGuide.stylePairing}</span>
              </div>
              <div className="mt-1 text-primary/90">{currentGuide.summary}</div>
              {currentGuide.steps.slice(0, 2).map((step) => (
                <div key={step} className="mt-1 text-[10px] text-muted-foreground">
                  {step}
                </div>
              ))}
            </div>
          )}
          {transitionPlan && (
            <div className="rounded-md border border-cyan-400/25 bg-cyan-400/6 px-3 py-2 text-xs font-mono text-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-widest text-neon-cyan">Transition Planner</span>
                <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                  {transitionPlan.status} / {Math.round(transitionPlan.confidence)}%
                </span>
              </div>
              <div className="mt-1 text-primary/90">{transitionPlan.reason}</div>
              <div className="mt-1 text-[10px] text-muted-foreground">
                {transitionPlan.waitBars > 0 ? `Wait ${transitionPlan.waitBars} bars` : 'Launch now'} /
                {' '}{transitionPlan.recommendedActions.join(' / ')}
              </div>
              {transitionPlan.noiseRecipe && (
                <div className="mt-1 text-[10px] text-muted-foreground">
                  Song-specific effect: {transitionPlan.noiseRecipe.family}
                </div>
              )}
            </div>
          )}
          {displayFeedbacks.map((msg) => {
            const sourceLabel = getSourceLabel(msg.source);
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs font-mono animate-fade-up ${typeStyles[msg.type]}`}
              >
                <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${dotStyles[msg.type]}`} />
                <div className="min-w-0 flex-1">
                  <div>{msg.text}</div>
                  {sourceLabel && (
                    <div className="mt-1 text-[9px] uppercase tracking-widest text-muted-foreground/80">
                      {sourceLabel}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
