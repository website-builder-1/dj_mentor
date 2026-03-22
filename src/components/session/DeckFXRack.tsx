import { DeckFXType } from '@/lib/audioEngine';

const FX_TYPES: DeckFXType[] = ['none', 'echo', 'reverb', 'flanger', 'sweep', 'roll', 'brake', 'filter'];
const FX_BEATS = [0.25, 0.5, 1, 2, 4];

interface DeckFXRackProps {
  deck: 'A' | 'B';
  fx: {
    active: boolean;
    type: DeckFXType;
    wet: number;
    beatFraction: number;
  };
  onTypeChange: (type: DeckFXType) => void;
  onWetChange: (wet: number) => void;
  onBeatChange: (beats: number) => void;
  onActivate: () => void;
  onDeactivate: () => void;
}

export const DeckFXRack = ({
  deck,
  fx,
  onTypeChange,
  onWetChange,
  onBeatChange,
  onActivate,
  onDeactivate,
}: DeckFXRackProps) => {
  return (
    <div className="rounded-md border border-border/30 bg-dj-surface/70 p-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Deck {deck} FX</span>
        <button
          onClick={fx.active ? onDeactivate : onActivate}
          data-ai-target={deck === 'A' ? 'deck-a-fx-activate' : 'deck-b-fx-activate'}
          className={`rounded px-2 py-1 text-[9px] font-mono transition-colors ${
            fx.active ? 'bg-primary/20 text-primary' : 'bg-card text-muted-foreground'
          }`}
        >
          {fx.active ? 'ON' : 'GO'}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[8px] font-mono text-muted-foreground">Type</span>
          <select
            value={fx.type}
            onChange={(event) => onTypeChange(event.target.value as DeckFXType)}
            data-ai-target={deck === 'A' ? 'deck-a-fx-type' : 'deck-b-fx-type'}
            className="h-7 rounded border border-border/30 bg-card px-2 text-[10px] font-mono text-foreground"
          >
            {FX_TYPES.map((type) => (
              <option key={type} value={type}>
                {type.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[8px] font-mono text-muted-foreground">Beat</span>
          <select
            value={fx.beatFraction}
            onChange={(event) => onBeatChange(Number(event.target.value))}
            className="h-7 rounded border border-border/30 bg-card px-2 text-[10px] font-mono text-foreground"
          >
            {FX_BEATS.map((beat) => (
              <option key={beat} value={beat}>
                {beat}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[8px] font-mono text-muted-foreground">Wet</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={fx.wet * 100}
            onChange={(event) => onWetChange(Number(event.target.value) / 100)}
            data-ai-target={deck === 'A' ? 'deck-a-fx-wet' : 'deck-b-fx-wet'}
            className="accent-primary"
          />
        </label>
      </div>
    </div>
  );
};
