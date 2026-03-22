import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OnboardingData } from '@/lib/lessonSystem';
import { useDjSessionStore } from '@/store/useDjSessionStore';

const EXPERIENCE_OPTIONS = [
  { value: 'beginner', emoji: '🎵', title: 'Complete Beginner', description: 'Never touched a DJ setup' },
  { value: 'some', emoji: '🎧', title: 'Some Experience', description: 'Played around but never properly learned' },
  { value: 'intermediate', emoji: '🎛️', title: 'Intermediate', description: 'Know the basics, want to get better' },
  { value: 'advanced', emoji: '🔥', title: 'Advanced', description: 'Looking to refine specific skills' },
] as const;

const MUSIC_OPTIONS = [
  { value: 'none', emoji: '🤷', title: 'Not at all', description: 'I just know what sounds good' },
  { value: 'little', emoji: '📖', title: 'A little', description: 'I know some basics like BPM and key' },
  { value: 'comfortable', emoji: '🎼', title: 'Comfortable', description: 'I understand keys, scales, harmony' },
  { value: 'strong', emoji: '🎓', title: 'Strong', description: 'Music theory is second nature' },
] as const;

const GOAL_OPTIONS = [
  'Beatmatching and tempo control',
  'Smooth transitions and mixing',
  'EQ and sound shaping',
  'Reading the crowd',
  'Building energy in a set',
  'Music theory for DJs',
  'Performance and creativity',
] as const;

const TOTAL_STEPS = 4;

const Onboarding = () => {
  const navigate = useNavigate();
  const onboarding = useDjSessionStore((state) => state.onboarding);
  const setOnboarding = useDjSessionStore((state) => state.setOnboarding);
  const [step, setStep] = useState(0);
  const [experienceLevel, setExperienceLevel] = useState<OnboardingData['experienceLevel'] | null>(onboarding?.experienceLevel ?? null);
  const [musicKnowledge, setMusicKnowledge] = useState<OnboardingData['musicKnowledge'] | null>(onboarding?.musicKnowledge ?? null);
  const [goals, setGoals] = useState<string[]>(onboarding?.goals ?? []);

  useEffect(() => {
    if (onboarding) {
      navigate('/learn', { replace: true });
    }
  }, [navigate, onboarding]);

  const progressLabel = useMemo(() => `Step ${step + 1} of ${TOTAL_STEPS}`, [step]);

  const toggleGoal = (goal: string) => {
    setGoals((current) => {
      if (current.includes(goal)) {
        return current.filter((entry) => entry !== goal);
      }
      if (current.length >= 3) {
        return current;
      }
      return [...current, goal];
    });
  };

  const handleNext = () => {
    if (step === 0) {
      setStep(1);
      return;
    }
    if (step === 1 && experienceLevel) {
      setStep(2);
      return;
    }
    if (step === 2 && musicKnowledge) {
      setStep(3);
      return;
    }
    if (step === 3 && goals.length > 0) {
      setOnboarding({
        experienceLevel,
        musicKnowledge,
        goals,
        completedAt: Date.now(),
      } as OnboardingData);
      navigate('/learn');
    }
  };

  const canContinue =
    step === 0 ||
    (step === 1 && Boolean(experienceLevel)) ||
    (step === 2 && Boolean(musicKnowledge)) ||
    (step === 3 && goals.length > 0);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#1b1d24_0%,#111318_45%,#0b0d11_100%)] text-foreground">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-8">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" className="gap-2 text-white/70" onClick={() => navigate('/learn')}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <div className="text-[11px] font-mono uppercase tracking-[0.24em] text-white/45">{progressLabel}</div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <section className="w-full rounded-[2rem] border border-white/10 bg-[linear-gradient(145deg,rgba(18,21,27,0.96),rgba(12,14,18,0.96))] p-8 shadow-[0_24px_60px_rgba(0,0,0,0.34)] md:p-12">
            {step === 0 && (
              <div className="mx-auto max-w-2xl text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10">
                  <Sparkles className="h-6 w-6 text-emerald-300" />
                </div>
                <h1 className="mt-6 text-4xl font-semibold tracking-[-0.04em] text-white">Welcome to DJ Mentor</h1>
                <p className="mt-4 text-lg text-white/68">Let&apos;s figure out where you&apos;re starting from</p>
              </div>
            )}

            {step === 1 && (
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.24em] text-emerald-300/80">Experience</div>
                <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white">How much DJ experience do you have?</h1>
                <div className="mt-8 grid gap-4 md:grid-cols-2">
                  {EXPERIENCE_OPTIONS.map((option) => {
                    const selected = experienceLevel === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setExperienceLevel(option.value)}
                        className={`rounded-2xl border p-5 text-left transition-all ${
                          selected
                            ? 'border-emerald-400/40 bg-emerald-400/10 shadow-[0_12px_30px_rgba(16,185,129,0.12)]'
                            : 'border-white/8 bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="text-2xl">{option.emoji}</div>
                        <div className="mt-4 text-lg font-semibold text-white">{option.title}</div>
                        <div className="mt-2 text-sm text-white/62">{option.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.24em] text-emerald-300/80">Music Theory</div>
                <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white">How familiar are you with music theory?</h1>
                <div className="mt-8 grid gap-4 md:grid-cols-2">
                  {MUSIC_OPTIONS.map((option) => {
                    const selected = musicKnowledge === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setMusicKnowledge(option.value)}
                        className={`rounded-2xl border p-5 text-left transition-all ${
                          selected
                            ? 'border-cyan-400/40 bg-cyan-400/10 shadow-[0_12px_30px_rgba(34,211,238,0.1)]'
                            : 'border-white/8 bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="text-2xl">{option.emoji}</div>
                        <div className="mt-4 text-lg font-semibold text-white">{option.title}</div>
                        <div className="mt-2 text-sm text-white/62">{option.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.24em] text-amber-300/80">Goals</div>
                <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white">What do you most want to learn?</h1>
                <p className="mt-3 text-sm text-white/60">Choose up to 3 so the lesson path starts in the right place.</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  {GOAL_OPTIONS.map((goal) => {
                    const selected = goals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => toggleGoal(goal)}
                        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm transition-all ${
                          selected
                            ? 'border-amber-400/40 bg-amber-400/10 text-amber-100'
                            : 'border-white/10 bg-white/[0.03] text-white/70 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-10 flex items-center justify-between">
              <div className="text-xs text-white/40">
                {step === 3 ? `${goals.length}/3 selected` : 'Personalized lessons unlock after this quick assessment.'}
              </div>
              <Button variant="hero" size="lg" onClick={handleNext} disabled={!canContinue}>
                {step === 0 ? "Let's Go" : step === TOTAL_STEPS - 1 ? 'Finish Assessment' : 'Next'}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
