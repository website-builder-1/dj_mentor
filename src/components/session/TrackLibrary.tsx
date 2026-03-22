import { DragEvent, useCallback, useMemo, useState } from 'react';
import { ChevronUp, Music, Upload } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { DeckDragTrackData, writeDeckDragData } from '@/lib/deckDragData';
import { isDesktopBridgeAvailable, openDesktopAudioFiles } from '@/lib/desktopBridge';

interface LocalLibraryTrack {
  id: string;
  name: string;
  title: string;
  artist: string;
  size: number;
  duration: number | null;
  bpm: number | null;
  key: string | null;
  analysisSource: 'essentia' | 'fallback' | null;
  beats: number[];
  loudness: number | null;
  audioLabels: Array<{ label: string; score: number }>;
  audioLabelsStatus: 'idle' | 'generating' | 'ready' | 'error';
  analyzed: boolean;
  loadedTo: Array<'A' | 'B'>;
  styleProfile: {
    label: string;
    confidence: number;
  } | null;
  mixRecommendation: {
    status: 'green' | 'amber' | 'red';
    score: number;
    reason: string;
    stylePairing: string;
    transitionSummary: string;
  } | null;
}

interface TrackLibraryProps {
  tracks: LocalLibraryTrack[];
  query: string;
  onQueryChange: (query: string) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onLoadTrack: (trackId: string, deck: 'A' | 'B') => void;
  docked?: boolean;
  focusSummary?: string | null;
  focusStyleLabel?: string | null;
  referenceTrackTitle?: string | null;
  currentGuide?: {
    title: string;
    summary: string;
    steps: string[];
    stylePairing: string;
  } | null;
  onToggleDock?: () => void;
}

function formatDuration(duration: number | null) {
  if (!duration) {
    return '-';
  }
  const minutes = Math.floor(duration / 60);
  const seconds = Math.floor(duration % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function buildLocalDragPayload(track: LocalLibraryTrack): DeckDragTrackData {
  return {
    source: 'local',
    trackId: track.id,
    trackName: track.title,
    artist: track.artist,
    metadata: {
      source: 'local',
      analyzed: track.analyzed,
      bpm: track.bpm,
      key: track.key,
    },
  };
}

export const TrackLibrary = ({
  tracks,
  query,
  onQueryChange,
  onAddFiles,
  onLoadTrack,
  docked = false,
  focusSummary,
  focusStyleLabel,
  referenceTrackTitle,
  currentGuide,
  onToggleDock,
}: TrackLibraryProps) => {
  const [expanded, setExpanded] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [desktopImporting, setDesktopImporting] = useState(false);
  const isExpanded = docked || expanded;

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDragOver(false);
      if (event.dataTransfer.files.length > 0) {
        onAddFiles(event.dataTransfer.files);
      }
    },
    [onAddFiles],
  );

  const handleDesktopImport = async () => {
    setDesktopImporting(true);
    try {
      const files = await openDesktopAudioFiles();
      if (files.length > 0) {
        await onAddFiles(files);
      }
    } finally {
      setDesktopImporting(false);
    }
  };

  const filteredLocalTracks = useMemo(
    () =>
      tracks
        .filter((track) => `${track.title} ${track.artist} ${track.name}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((left, right) => (right.mixRecommendation?.score ?? -1) - (left.mixRecommendation?.score ?? -1)),
    [query, tracks],
  );

  return (
    <div
      data-ai-target="track-library"
      className={`track-library-panel min-h-0 overflow-hidden bg-card transition-all duration-300 ${
        docked
          ? 'flex h-full flex-col rounded-md border border-white/6'
          : `shrink-0 border-t border-border/50 ${isExpanded ? 'h-52' : 'h-10'}`
      }`}
    >
      <div className={`flex h-10 items-center justify-between px-4 ${docked ? 'border-b border-white/6 bg-[#1c1f26]' : 'transition-colors hover:bg-secondary/30'}`}>
        <button
          type="button"
          onClick={docked ? onToggleDock : () => setExpanded((current) => !current)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <Music className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Track Library</span>
          <span className="text-[10px] font-mono text-muted-foreground">({filteredLocalTracks.length})</span>
        </button>
        <div className="ml-3 flex items-center gap-2">
          {isDesktopBridgeAvailable() && (
            <Button
              variant="deck"
              size="sm"
              className="h-6 gap-1 text-[10px] font-mono"
              onClick={() => void handleDesktopImport()}
              disabled={desktopImporting}
            >
              {desktopImporting ? 'Opening...' : 'Desktop Open'}
            </Button>
          )}
          {isDesktopBridgeAvailable() ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 gap-1 text-[10px] font-mono"
              onClick={() => void handleDesktopImport()}
              disabled={desktopImporting}
            >
              <Upload className="h-3 w-3" />
              Upload
            </Button>
          ) : (
            <label className="cursor-pointer">
              <input
                type="file"
                accept="audio/*"
                multiple
                className="hidden"
                onChange={(event) => event.target.files && onAddFiles(event.target.files)}
              />
              <span>
                <Button variant="ghost" size="sm" className="h-6 gap-1 text-[10px] font-mono" asChild={false}>
                  <span>
                    <Upload className="h-3 w-3" />
                    Upload
                  </span>
                </Button>
              </span>
            </label>
          )}
          {!docked && (
            <button
              type="button"
              onClick={() => setExpanded((current) => !current)}
              className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary/40 hover:text-foreground"
              aria-label={isExpanded ? 'Collapse track library' : 'Expand track library'}
            >
              <ChevronUp className={`h-3 w-3 transition-transform duration-200 ${isExpanded ? '' : 'rotate-180'}`} />
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div
          className={`min-h-0 flex-1 overflow-auto px-4 pb-3 ${dragOver ? 'border-2 border-dashed border-primary/30 bg-primary/5' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (event.dataTransfer.types.includes('Files')) {
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <div className="py-2">
            {(focusSummary || focusStyleLabel || currentGuide) && (
              <div className="mb-3 space-y-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-widest">
                  {focusStyleLabel && (
                    <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">
                      {focusStyleLabel}
                    </span>
                  )}
                  {referenceTrackTitle && <span className="text-foreground/85">Live reference: {referenceTrackTitle}</span>}
                </div>
                {focusSummary && <p className="mt-1 text-[11px] text-muted-foreground">{focusSummary}</p>}
                {currentGuide && (
                  <div className="rounded-md border border-primary/20 bg-[#10171a] px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-primary">Transition Guide</span>
                      <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                        {currentGuide.stylePairing}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-foreground">{currentGuide.summary}</p>
                  </div>
                )}
              </div>
            )}

            <div className="mb-3 flex min-w-[220px] flex-1 items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                placeholder="Search local tracks"
                className="h-8 w-full rounded-md border border-border/40 bg-dj-surface px-3 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/40"
              />
            </div>
          </div>

          {tracks.length === 0 ? (
            <div className="flex h-full min-h-[220px] items-center justify-center">
              <div className="flex max-w-sm flex-col items-center gap-4 rounded-xl border border-white/8 bg-[#0f1319]/90 px-8 py-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
                  <Upload className="h-6 w-6 text-white/45" />
                </div>
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-white/40">Track Library</div>
                  <p className="mt-2 text-sm text-white/68">Drop audio files or click Upload to begin</p>
                </div>
              </div>
            </div>
          ) : filteredLocalTracks.length === 0 ? (
            <div className="flex h-full min-h-[220px] items-center justify-center">
              <p className="text-xs font-mono text-muted-foreground">No tracks match "{query}"</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-white/8 bg-[#10141a]">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/30 text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                    <th className="py-2 pl-4 text-left font-medium">Track</th>
                    <th className="py-2 text-center font-medium">Meta</th>
                    <th className="py-2 pr-4 text-right font-medium">Load</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLocalTracks.map((track) => {
                    const payload = buildLocalDragPayload(track);
                    return (
                      <tr
                        key={track.id}
                        draggable
                        onDragStart={(event) => writeDeckDragData(event, payload)}
                        className={`cursor-grab border-b border-border/10 transition-colors hover:bg-secondary/30 active:cursor-grabbing ${
                          track.mixRecommendation?.status === 'green'
                            ? 'bg-primary/6'
                            : track.mixRecommendation?.status === 'red'
                              ? 'bg-destructive/6'
                              : ''
                        }`}
                      >
                        <td className="max-w-[280px] py-2 pl-4 text-xs text-foreground">
                          <div className="truncate">{track.title}</div>
                          <div className="truncate font-mono text-[9px] text-muted-foreground">
                            {track.artist} - {(track.size / 1024 / 1024).toFixed(1)}MB
                            {track.loadedTo.length > 0 ? ` - Deck ${track.loadedTo.join('/')}` : ''}
                          </div>
                        </td>
                        <td className="py-2 text-center text-[10px] font-mono text-muted-foreground">
                          {track.analyzed ? (
                            <div className="space-y-1">
                              <div>
                                {track.bpm ?? '-'} BPM - {track.key ?? '-'} - {formatDuration(track.duration)}
                              </div>
                              <div className="text-[9px] text-muted-foreground/80">
                                {track.analysisSource === 'essentia' ? 'Essentia' : 'Fallback'}
                                {track.beats.length > 0 ? ` - ${track.beats.length} beats` : ''}
                                {track.loudness !== null ? ` - ${track.loudness.toFixed(1)} LU` : ''}
                              </div>
                            </div>
                          ) : (
                            <span>Analyzing...</span>
                          )}
                        </td>
                        <td className="py-2 pr-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="deck" size="sm" className="h-6 px-2.5 text-[9px]" onClick={() => onLoadTrack(track.id, 'A')}>
                              A
                            </Button>
                            <Button variant="deck" size="sm" className="h-6 px-2.5 text-[9px]" onClick={() => onLoadTrack(track.id, 'B')}>
                              B
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
