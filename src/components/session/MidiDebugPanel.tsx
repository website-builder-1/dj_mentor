import { MidiParsedMessage } from '@/lib/midiTypes';

interface MidiDebugPanelProps {
  enabled: boolean;
  log: MidiParsedMessage[];
}

export const MidiDebugPanel = ({ enabled, log }: MidiDebugPanelProps) => {
  if (!enabled) {
    return null;
  }

  return (
    <div className="fixed right-4 top-16 z-40 w-72 rounded-lg border border-border/50 bg-card/95 p-3 backdrop-blur-sm">
      <div className="mb-2 text-[10px] font-mono uppercase tracking-widest text-primary">MIDI Debug</div>
      <div className="max-h-48 space-y-1 overflow-auto">
        {log.length === 0 ? (
          <div className="text-[10px] font-mono text-muted-foreground">Waiting for MIDI inputâ€¦</div>
        ) : (
          log.slice(0, 12).map((entry, index) => (
            <div key={`${entry.timestamp}-${index}`} className="rounded bg-dj-surface px-2 py-1 text-[10px] font-mono text-muted-foreground">
              <div>{entry.inputName}</div>
              <div>
                {entry.raw[0].toString(16)} {entry.raw[1].toString(16)} {entry.raw[2].toString(16)}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
