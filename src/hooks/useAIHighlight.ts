import { useCallback, useEffect, useRef, useState } from 'react';

import { useDjSessionStore } from '@/store/useDjSessionStore';

export interface AIHighlight {
  target: string;
  message: string;
  urgency: 'immediate' | 'advisory';
  expiresAt: number;
}

const HIGHLIGHT_DURATION_MS = 4000;

export function useAIHighlight() {
  const mode = useDjSessionStore((state) => state.mode);
  const decision = useDjSessionStore((state) => state.ai.decision);
  const learningGuide = useDjSessionStore((state) => state.ai.learningGuide);
  const automationCue = useDjSessionStore((state) => state.ai.automationCue);
  const [activeHighlight, setActiveHighlight] = useState<AIHighlight | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const activeSignatureRef = useRef<string | null>(null);

  const clearHighlight = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    cleanupRef.current?.();
    cleanupRef.current = null;
    activeSignatureRef.current = null;
    setActiveHighlight(null);
  }, []);

  useEffect(() => clearHighlight, [clearHighlight]);

  useEffect(() => {
    const source = mode === 'assist' && automationCue ? automationCue : mode === 'learning' ? learningGuide : decision;
    const highlightElement = source?.highlightElement ?? null;
    const message =
      mode === 'assist' && automationCue
        ? automationCue.highlightInstruction || automationCue.focus || automationCue.detail
        : mode === 'learning'
        ? learningGuide?.highlightInstruction ?? learningGuide?.coachTip ?? learningGuide?.detail ?? null
        : decision?.highlightInstruction ?? decision?.coachTip ?? decision?.reason ?? null;

    if (!source || !highlightElement || !message) {
      if (activeSignatureRef.current !== null || timeoutRef.current !== null) {
        clearHighlight();
      }
      return;
    }

    const signature = [
      highlightElement,
      message,
      mode,
      mode === 'learning'
        ? `${learningGuide?.confidence.toFixed(2) ?? '0.00'}:${learningGuide?.targetDeckId ?? 'none'}`
        : mode === 'assist' && automationCue
          ? `${automationCue.confidence.toFixed(2)}:${automationCue.actionLabel}:${automationCue.targetDeckId ?? 'none'}`
        : decision?.confidence.toFixed(2) ?? '0.00',
    ].join('::');

    if (activeSignatureRef.current === signature) {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => {
        clearHighlight();
      }, HIGHLIGHT_DURATION_MS);
      return;
    }

    clearHighlight();
    activeSignatureRef.current = signature;

    const urgency =
      mode === 'assist' && automationCue
        ? 'immediate'
        : mode === 'learning'
          ? 'advisory'
          : decision?.urgency === 'immediate'
            ? 'immediate'
            : 'advisory';
    const expiresAt = Date.now() + HIGHLIGHT_DURATION_MS;
    const targetElement = document.querySelector<HTMLElement>(`[data-ai-target="${CSS.escape(highlightElement)}"]`);

    if (targetElement) {
      targetElement.classList.add('ai-highlight-pulse');
      cleanupRef.current = () => {
        targetElement.classList.remove('ai-highlight-pulse');
      };
    }

    setActiveHighlight({
      target: highlightElement,
      message,
      urgency,
      expiresAt,
    });

    timeoutRef.current = window.setTimeout(() => {
      clearHighlight();
    }, HIGHLIGHT_DURATION_MS);
  }, [
    clearHighlight,
    decision?.coachTip,
    decision?.confidence,
    decision?.highlightElement,
    decision?.highlightInstruction,
    decision?.reason,
    decision?.urgency,
    learningGuide?.coachTip,
    learningGuide?.confidence,
    learningGuide?.detail,
    learningGuide?.highlightElement,
    learningGuide?.highlightInstruction,
    learningGuide?.focus,
    learningGuide?.targetDeckId,
    automationCue?.actionLabel,
    automationCue?.confidence,
    automationCue?.detail,
    automationCue?.focus,
    automationCue?.highlightElement,
    automationCue?.highlightInstruction,
    automationCue?.targetDeckId,
    mode,
  ]);

  return { activeHighlight, clearHighlight };
}
