import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Sparkles, Trash2, Vault, Waves } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { MarketingNavbar } from '@/components/marketing/MarketingNavbar';
import {
  buildPracticeVaultEntry,
  downloadPracticeVaultEntry,
  loadPracticeVaultEntries,
  PracticeVaultEntry,
  removePracticeVaultEntry,
  savePracticeVaultEntry,
} from '@/lib/practiceVault';
import { useDjSessionStore } from '@/store/useDjSessionStore';

function copyToClipboard(text: string) {
  if (!navigator.clipboard?.writeText) {
    return Promise.reject(new Error('Clipboard unavailable'));
  }
  return navigator.clipboard.writeText(text);
}

const VaultPage = () => {
  const navigate = useNavigate();
  const reviewSummary = useDjSessionStore((state) => state.ai.reviewSummary);
  const gamification = useDjSessionStore((state) => state.gamification);
  const mode = reviewSummary.modeUsed;

  const [entries, setEntries] = useState<PracticeVaultEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const hasSessionData =
    reviewSummary.successfulTransitions > 0 ||
    reviewSummary.scoreTimeline.length > 2 ||
    reviewSummary.trackHistory.length > 0;

  const currentShowreel = useMemo(
    () =>
      hasSessionData
        ? buildPracticeVaultEntry({
            reviewSummary,
            gamification,
            mode,
            recordingFileName: reviewSummary.recordingMeta.fileName,
          })
        : null,
    [gamification, hasSessionData, mode, reviewSummary],
  );

  useEffect(() => {
    const loaded = loadPracticeVaultEntries();
    setEntries(loaded);
    setSelectedId(loaded[0]?.id ?? null);
  }, []);

  useEffect(() => {
    if (!selectedId && entries.length > 0) {
      setSelectedId(entries[0]!.id);
    }
  }, [entries, selectedId]);

  const visibleEntries = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return entries;
    }

    return entries.filter((entry) => {
      const haystack = [
        entry.title,
        entry.summary,
        entry.tags.join(' '),
        entry.trackHistory.join(' '),
        entry.narrative.nextChallenge,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });
  }, [entries, query]);

  const selectedEntry = visibleEntries.find((entry) => entry.id === selectedId) ?? visibleEntries[0] ?? currentShowreel;

  const currentStats = useMemo(() => {
    const totalSaved = entries.length;
    const highestScore = entries.reduce((max, entry) => Math.max(max, entry.score), currentShowreel?.score ?? 0);
    const assistRuns = entries.filter((entry) => entry.mode === 'assist').length;
    const strongestTransitions = entries.reduce((max, entry) => Math.max(max, entry.successfulTransitions), 0);
    return { totalSaved, highestScore, assistRuns, strongestTransitions };
  }, [currentShowreel?.score, entries]);

  const handleSaveCurrentShowreel = () => {
    if (!currentShowreel) {
      toast.error('Complete a session before saving a showreel.');
      return;
    }

    const saved = savePracticeVaultEntry(currentShowreel);
    const nextEntries = loadPracticeVaultEntries();
    setEntries(nextEntries);
    setSelectedId(saved.id);
    toast.success('Showreel saved to your Practice Vault.');
  };

  const handleRemove = (entryId: string) => {
    const nextEntries = removePracticeVaultEntry(entryId);
    setEntries(nextEntries);
    setSelectedId(nextEntries[0]?.id ?? null);
    toast.success('Showreel removed.');
  };

  const handleCopySummary = async (entry: PracticeVaultEntry) => {
    try {
      await copyToClipboard(entry.shareText);
      toast.success('Showreel summary copied.');
    } catch {
      toast.error('Unable to copy the summary right now.');
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#1d232f_0%,#0f1117_46%,#090b0f_100%)] text-white">
      <MarketingNavbar
        items={[
          { label: 'Vault', active: true },
          { label: 'Session', to: '/session' },
          { label: 'Review', to: '/review' },
          { label: 'Home', to: '/' },
        ]}
      />

      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
        <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[2rem] border border-white/10 bg-[linear-gradient(135deg,rgba(14,18,28,0.96),rgba(10,12,18,0.92))] p-7 shadow-[0_30px_60px_rgba(0,0,0,0.35)] sm:p-9">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.3em] text-cyan-300/80">
              <Vault className="h-4 w-4" />
              Practice Vault
            </div>
            <h1 className="mt-4 max-w-3xl text-4xl font-black tracking-[-0.04em] text-white sm:text-5xl xl:text-6xl">
              Keep your best sessions as polished showreels.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/70 sm:text-lg">
              Each saved session becomes a private recap with the strongest moments, the clearest transition, and the next training target.
              It is built for solo practice, progress tracking, and eventually premium exports.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button variant="hero" onClick={() => navigate('/session')}>
                Back to Session
              </Button>
              <Button variant="deck" onClick={() => navigate('/review')}>
                Open Review
              </Button>
              <Button
                variant="outline"
                className="border-white/12 bg-white/5 text-white hover:bg-white/10"
                onClick={handleSaveCurrentShowreel}
                disabled={!currentShowreel}
              >
                Save Current Showreel
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { label: 'Saved showreels', value: currentStats.totalSaved },
              { label: 'Top score', value: currentStats.highestScore },
              { label: 'Assist sessions', value: currentStats.assistRuns },
              { label: 'Best transition run', value: currentStats.strongestTransitions },
            ].map((item) => (
              <div key={item.label} className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-white/45">{item.label}</div>
                <div className="mt-3 text-4xl font-black tracking-[-0.04em] text-white">{item.value}</div>
              </div>
            ))}
          </div>
        </section>

        {currentShowreel && (
          <section className="rounded-[2rem] border border-cyan-400/20 bg-[linear-gradient(180deg,rgba(12,20,28,0.96),rgba(9,12,18,0.96))] p-7 shadow-[0_24px_54px_rgba(0,0,0,0.3)] sm:p-8">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-cyan-200/70">Current session showreel</div>
                <h2 className="mt-3 text-3xl font-bold tracking-[-0.04em] text-white">{currentShowreel.title}</h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-white/68">{currentShowreel.summary}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="hero" onClick={handleSaveCurrentShowreel}>
                  Save to Vault
                </Button>
                <Button
                  variant="outline"
                  className="border-white/12 bg-white/5 text-white hover:bg-white/10"
                  onClick={() => void handleCopySummary(currentShowreel)}
                >
                  <Copy className="mr-2 h-4 w-4" />
                  Copy Summary
                </Button>
              </div>
            </div>

            <div className="mt-6 grid gap-4 xl:grid-cols-3">
              {currentShowreel.showreelMoments.map((moment) => (
                <div key={`${moment.label}-${moment.timestamp}`} className="rounded-[1.35rem] border border-white/10 bg-black/20 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-white/45">{moment.label}</div>
                    <div className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-mono text-white/55">
                      {moment.timestamp}
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/76">{moment.detail}</p>
                  <div className="mt-4 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
                    <span>{moment.emphasis}</span>
                    <span>{moment.score}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
          <div className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-white/45">Vault Library</div>
                <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-white">Your saved showreels</h2>
              </div>
              <div className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-white/55">
                Private by default
              </div>
            </div>

            <div className="mt-4">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter by tag, track, or challenge..."
                className="w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-white placeholder:text-white/35 outline-none ring-0"
              />
            </div>

            <div className="mt-5 space-y-3">
              {visibleEntries.length === 0 ? (
                <div className="rounded-[1.35rem] border border-white/10 bg-black/20 p-5 text-sm leading-7 text-white/68">
                  {entries.length === 0
                    ? 'Nothing saved yet. Finish a session, then press Save to Vault to keep the showreel.'
                    : 'No showreels match that filter.'}
                </div>
              ) : (
                visibleEntries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedId(entry.id)}
                    className={`w-full rounded-[1.35rem] border p-4 text-left transition-colors ${
                      selectedEntry?.id === entry.id
                        ? 'border-cyan-400/30 bg-cyan-400/10'
                        : 'border-white/10 bg-black/20 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-semibold text-white">{entry.title}</div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">
                        {new Date(entry.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="mt-2 text-xs leading-6 text-white/64">{entry.summary}</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {entry.tags.slice(0, 4).map((tag) => (
                        <span key={tag} className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.16em] text-white/55">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,rgba(15,18,24,0.98),rgba(9,11,16,0.98))] p-6 shadow-[0_24px_54px_rgba(0,0,0,0.3)] sm:p-8">
            {selectedEntry ? (
              <>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-white/45">Selected showreel</div>
                    <h3 className="mt-2 text-3xl font-bold tracking-[-0.04em] text-white">{selectedEntry.title}</h3>
                    <p className="mt-3 max-w-3xl text-sm leading-7 text-white/70">{selectedEntry.summary}</p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="outline"
                      className="border-white/12 bg-white/5 text-white hover:bg-white/10"
                      onClick={() => void handleCopySummary(selectedEntry)}
                    >
                      <Copy className="mr-2 h-4 w-4" />
                      Copy Summary
                    </Button>
                    <Button
                      variant="outline"
                      className="border-white/12 bg-white/5 text-white hover:bg-white/10"
                      onClick={() => downloadPracticeVaultEntry(selectedEntry)}
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Export JSON
                    </Button>
                    <Button
                      variant="outline"
                      className="border-white/12 bg-white/5 text-white hover:bg-white/10"
                      onClick={() => handleRemove(selectedEntry.id)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Remove
                    </Button>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  {[
                    { label: 'Score', value: selectedEntry.score },
                    { label: 'Transitions', value: selectedEntry.successfulTransitions },
                    { label: 'Best streak', value: selectedEntry.bestStreak },
                  ].map((item) => (
                    <div key={item.label} className="rounded-[1.35rem] border border-white/10 bg-white/[0.04] p-4">
                      <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-white/45">{item.label}</div>
                      <div className="mt-3 text-3xl font-black tracking-[-0.04em] text-white">{item.value}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 grid gap-4 xl:grid-cols-2">
                  <div className="rounded-[1.35rem] border border-white/10 bg-black/20 p-4">
                    <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.22em] text-white/45">
                      <Sparkles className="h-4 w-4 text-cyan-300" />
                      Strengths
                    </div>
                    <p className="mt-3 text-sm leading-7 text-white/76">{selectedEntry.narrative.strengths}</p>
                  </div>
                  <div className="rounded-[1.35rem] border border-white/10 bg-black/20 p-4">
                    <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.22em] text-white/45">
                      <Waves className="h-4 w-4 text-amber-300" />
                      Next challenge
                    </div>
                    <p className="mt-3 text-sm leading-7 text-white/76">{selectedEntry.narrative.nextChallenge}</p>
                  </div>
                </div>

                <div className="mt-6">
                  <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-white/45">Tags</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedEntry.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-100"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-6 rounded-[1.35rem] border border-white/10 bg-white/[0.04] p-4">
                  <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-white/45">Track history</div>
                  <div className="mt-3 space-y-2 text-sm text-white/75">
                    {selectedEntry.trackHistory.length > 0 ? (
                      selectedEntry.trackHistory.map((track) => (
                        <div key={track} className="flex items-center gap-2">
                          <span className="inline-flex h-2 w-2 rounded-full bg-cyan-300" />
                          <span>{track}</span>
                        </div>
                      ))
                    ) : (
                      <div>No tracks were captured for this session.</div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-[1.35rem] border border-white/10 bg-black/20 p-6 text-sm leading-7 text-white/68">
                Save a showreel or select one from the library to inspect the highlight moments, export the recap, and revisit the next training target.
              </div>
            )}
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
};

export default VaultPage;
