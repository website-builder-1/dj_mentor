import { Music2 } from 'lucide-react';

interface EnergyMeterProps {
  energy: number;
  score: number;
  onToggleLibrary?: () => void;
}

export const EnergyMeter = ({ energy, score, onToggleLibrary }: EnergyMeterProps) => {
  const segments = 20;
  const activeSegs = Math.floor((energy / 100) * segments);

  return (
    <div className="h-6 bg-dj-surface border-y border-border/30 flex items-center px-4 gap-3 shrink-0">
      <button
        type="button"
        onClick={onToggleLibrary}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-border/30 bg-black/20 text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Toggle track library"
      >
        <Music2 className="h-3.5 w-3.5" />
      </button>
      <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest w-16">Energy</span>
      <div className="flex items-center gap-0.5 flex-1">
        {Array.from({ length: segments }).map((_, i) => (
          <div
            key={i}
            className={`h-3 flex-1 rounded-[1px] transition-all duration-150 ${
              i < activeSegs
                ? i > segments * 0.8
                  ? "bg-destructive"
                  : i > segments * 0.6
                  ? "bg-accent"
                  : "bg-primary"
                : "bg-secondary/50"
            }`}
            style={{ opacity: i < activeSegs ? 0.5 + (i / segments) * 0.5 : 0.3 }}
          />
        ))}
      </div>
      <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest w-16">Mix</span>
      <div
        className={`text-xs font-mono font-bold tabular-nums ${
          energy > 70 ? 'text-neon-green' : energy > 40 ? 'text-neon-amber' : 'text-neon-red'
        }`}
        title={`Coach score ${Math.round(score)}`}
      >
        {Math.round(energy)}% · {Math.round(score)}
      </div>
    </div>
  );
};
