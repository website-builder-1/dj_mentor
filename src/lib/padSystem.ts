export const PAD_MODE_ORDER = ['hotcue', 'padfx', 'beatloop', 'sampler'] as const;

export const PAD_MODE_LABELS = {
  hotcue: 'HOT CUE',
  beatloop: 'BEAT LOOP',
  padfx: 'PAD FX',
  sampler: 'SAMPLER',
} as const;

export const PAD_MODE_SELECTION_PADS = {
  1: 'hotcue',
  2: 'padfx',
  3: 'beatloop',
  4: 'sampler',
} as const;

export const PAD_LOOP_BEATS = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16] as const;

export interface PadFXSlotConfig {
  id: string;
  type: 'echo' | 'reverb' | 'filter' | 'roll';
  wet: number;
  beatFraction: number;
  filterType?: 'off' | 'hpf' | 'lpf';
  label: string;
}

export const PAD_FX_SLOTS: readonly PadFXSlotConfig[] = [
  { id: 'echo-quarter', type: 'echo', wet: 0.28, beatFraction: 0.25, label: 'ECHO 1/4' },
  { id: 'echo-half', type: 'echo', wet: 0.42, beatFraction: 0.5, label: 'ECHO 1/2' },
  { id: 'reverb-short', type: 'reverb', wet: 0.24, beatFraction: 1, label: 'REVERB' },
  { id: 'reverb-long', type: 'reverb', wet: 0.45, beatFraction: 1, label: 'REVERB+' },
  { id: 'sweep-low', type: 'filter', wet: 0.35, beatFraction: 1, filterType: 'lpf', label: 'SWEEP LP' },
  { id: 'sweep-high', type: 'filter', wet: 0.72, beatFraction: 1, filterType: 'hpf', label: 'SWEEP HP' },
  { id: 'roll-quarter', type: 'roll', wet: 1, beatFraction: 0.25, label: 'ROLL 1/4' },
  { id: 'roll-half', type: 'roll', wet: 1, beatFraction: 0.5, label: 'ROLL 1/2' },
] as const;

export const PAD_LED_VELOCITY = {
  off: 0,
  dim: 32,
  on: 96,
  flash: 127,
} as const;

export function getPadSelectionMode(padNumber: number) {
  return PAD_MODE_SELECTION_PADS[padNumber as keyof typeof PAD_MODE_SELECTION_PADS] ?? null;
}

export function formatLoopLabel(beats: number) {
  if (beats >= 1) {
    return Number.isInteger(beats) ? `${beats}` : beats.toFixed(2);
  }
  const denominator = Math.round(1 / beats);
  return `1/${denominator}`;
}
