import { MidiBinding, MidiDeviceProfile, MidiParsedMessage } from './midiTypes';

const DECK_A_CC = 0xb0;
const DECK_B_CC = 0xb1;
const DECK_A_NOTE = 0x90;
const DECK_B_NOTE = 0x91;
const MIXER_CC = 0xb6;
const MIXER_NOTE = 0x96;
const PAD_A_NOTE = 0x97;
const PAD_A_SHIFT_NOTE = 0x98;
const PAD_B_NOTE = 0x99;
const PAD_B_SHIFT_NOTE = 0x9a;
const PAD_NOTE_PAGE_OFFSETS = [0x00, 0x10, 0x20, 0x30, 0x60] as const;
const PAD_LED_NOTE_PAGE_OFFSETS = [0x00, 0x10, 0x20, 0x30, 0x60] as const;

function flx2PortMatches(port: { manufacturer?: string | null; name?: string | null }) {
  const name = `${port.manufacturer ?? ''} ${port.name ?? ''}`.toUpperCase();
  return name.includes('DDJ-FLX2') || name.includes('DDJ FLX2') || name.includes('ALPHATHETA');
}

function deckBindings(deck: 'A' | 'B'): MidiBinding[] {
  const noteStatus = deck === 'A' ? DECK_A_NOTE : DECK_B_NOTE;
  const ccStatus = deck === 'A' ? DECK_A_CC : DECK_B_CC;
  const controlPrefix = `deck${deck}`;

  return [
    { control: `${controlPrefix}.play`, status: noteStatus, data1: 0x0b, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.playShift`, status: noteStatus, data1: 0x47, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.cue`, status: noteStatus, data1: 0x0c, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.cueShift`, status: noteStatus, data1: 0x48, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.sync`, status: noteStatus, data1: 0x58, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.padModeSelect`, status: noteStatus, data1: 0x5c, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.masterDeck`, status: noteStatus, data1: 0x2a, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.shift`, status: noteStatus, data1: 0x3f, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.jogTouch`, status: noteStatus, data1: 0x36, valueMode: 'button', device: 'ddj-flx2' },
    { control: `${controlPrefix}.headphoneCue`, status: noteStatus, data1: 0x54, valueMode: 'button', device: 'ddj-flx2' },

    { control: `${controlPrefix}.tempo`, status: ccStatus, data1: 0x00, lsbData1: 0x20, valueMode: 'cc14', invert: true, device: 'ddj-flx2' },
    { control: `${controlPrefix}.jogRing`, status: ccStatus, data1: 0x21, valueMode: 'relativeBinaryOffset', invert: true, device: 'ddj-flx2' },
    { control: `${controlPrefix}.jogPlatter`, status: ccStatus, data1: 0x22, valueMode: 'relativeBinaryOffset', invert: true, device: 'ddj-flx2' },
    { control: `${controlPrefix}.eq.high`, status: ccStatus, data1: 0x07, valueMode: 'absolute', device: 'ddj-flx2' },
    { control: `${controlPrefix}.eq.mid`, status: ccStatus, data1: 0x0b, valueMode: 'absolute', device: 'ddj-flx2' },
    { control: `${controlPrefix}.eq.low`, status: ccStatus, data1: 0x0f, valueMode: 'absolute', device: 'ddj-flx2' },
    { control: `${controlPrefix}.volume`, status: ccStatus, data1: 0x13, lsbData1: 0x33, valueMode: 'cc14', device: 'ddj-flx2' },
  ];
}

function padBindings(deck: 'A' | 'B'): MidiBinding[] {
  const noteStatus = deck === 'A' ? PAD_A_NOTE : PAD_B_NOTE;
  const shiftStatus = deck === 'A' ? PAD_A_SHIFT_NOTE : PAD_B_SHIFT_NOTE;
  const controlPrefix = `deck${deck}.pad`;

  return Array.from({ length: 8 }, (_, index) => {
    const pad = index + 1;
    return PAD_NOTE_PAGE_OFFSETS.flatMap((offset): MidiBinding[] => [
      { control: `${controlPrefix}${pad}`, status: noteStatus, data1: offset + index, valueMode: 'button', device: 'ddj-flx2' },
      { control: `${controlPrefix}${pad}.shift`, status: shiftStatus, data1: offset + index, valueMode: 'button', device: 'ddj-flx2' },
    ]);
  }).flat();
}

export const DDJ_FLX2_BINDINGS: MidiBinding[] = [
  ...deckBindings('A'),
  ...deckBindings('B'),
  { control: 'mixer.crossfader', status: MIXER_CC, data1: 0x1f, lsbData1: 0x3f, valueMode: 'cc14', device: 'ddj-flx2' },
  { control: 'mixer.masterGain', status: MIXER_CC, data1: 0x28, lsbData1: 0x60, valueMode: 'cc14', device: 'ddj-flx2' },
  { control: 'mixer.headphoneLevel', status: MIXER_CC, data1: 0x2d, lsbData1: 0x65, valueMode: 'cc14', device: 'ddj-flx2' },
  { control: 'mixer.cueMix', status: MIXER_CC, data1: 0x2e, lsbData1: 0x66, valueMode: 'cc14', device: 'ddj-flx2' },
  { control: 'mixer.cfx.A', status: MIXER_CC, data1: 0x17, lsbData1: 0x37, valueMode: 'cc14', device: 'ddj-flx2' },
  { control: 'mixer.cfx.B', status: MIXER_CC, data1: 0x18, lsbData1: 0x38, valueMode: 'cc14', device: 'ddj-flx2' },
  { control: 'mixer.smartFader', status: MIXER_NOTE, data1: 0x01, valueMode: 'button', device: 'ddj-flx2' },
  { control: 'mixer.smartFaderShift', status: MIXER_NOTE, data1: 0x09, valueMode: 'button', device: 'ddj-flx2' },
  { control: 'mixer.headphoneCueMaster', status: MIXER_NOTE, data1: 0x63, valueMode: 'button', device: 'ddj-flx2' },
  { control: 'mixer.smartCfxToggle', status: MIXER_NOTE, data1: 0x00, valueMode: 'button', device: 'ddj-flx2' },
  ...padBindings('A'),
  ...padBindings('B'),
];

export const ddjFlx2Profile: MidiDeviceProfile = {
  id: 'ddj-flx2',
  bindings: DDJ_FLX2_BINDINGS,
  matchInput(input) {
    return flx2PortMatches(input);
  },
  matchOutput(output) {
    return flx2PortMatches(output);
  },
};

export function isDDJFLX2(deviceName: string): boolean {
  const normalized = deviceName.toUpperCase();
  return normalized.includes('DDJ-FLX2') || normalized.includes('DDJ FLX2');
}

export function resolveDdJFlx2PadIndex(note: number) {
  for (const offset of PAD_NOTE_PAGE_OFFSETS) {
    if (note >= offset && note < offset + 8) {
      return note - offset;
    }
  }

  const fallback = note % 8;
  if (fallback >= 0 && fallback < 8) {
    return fallback;
  }

  return null;
}

export function resolveDdJFlx2PadInput(message: Pick<MidiParsedMessage, 'status' | 'data1'>) {
  const padIndex = resolveDdJFlx2PadIndex(message.data1);
  if (padIndex === null) {
    return null;
  }

  if (message.status === PAD_A_NOTE || message.status === PAD_A_SHIFT_NOTE) {
    return { deck: 'A' as const, padIndex, shifted: message.status === PAD_A_SHIFT_NOTE };
  }
  if (message.status === PAD_B_NOTE || message.status === PAD_B_SHIFT_NOTE) {
    return { deck: 'B' as const, padIndex, shifted: message.status === PAD_B_SHIFT_NOTE };
  }

  return null;
}

export function getDdJFlx2PadLedMessages(deck: 'A' | 'B', padIndex: number, velocity: number): Array<[number, number, number]> {
  const status = deck === 'A' ? PAD_A_NOTE : PAD_B_NOTE;
  const normalizedVelocity = Math.max(0, Math.min(127, Math.round(velocity)));
  return PAD_LED_NOTE_PAGE_OFFSETS.map((offset) => [status, offset + padIndex, normalizedVelocity]);
}

const BUTTON_LED_NOTES = {
  play: 0x0b,
  cue: 0x0c,
  sync: 0x58,
  masterDeck: 0x78,
  headphoneCue: 0x54,
} as const;

const MIXER_LED_NOTES = {
  smartFader: 0x01,
  smartFaderShift: 0x09,
  headphoneCueMaster: 0x63,
  smartCfxToggle: 0x00,
} as const;

export function getDdJFlx2DeckButtonLedMessage(
  deck: 'A' | 'B',
  button: keyof typeof BUTTON_LED_NOTES,
  on: boolean,
): [number, number, number] {
  const status = deck === 'A' ? DECK_A_NOTE : DECK_B_NOTE;
  return [status, BUTTON_LED_NOTES[button], on ? 0x7f : 0x00];
}

export function getDdJFlx2MixerLedMessage(
  button: keyof typeof MIXER_LED_NOTES,
  on: boolean,
): [number, number, number] {
  return [MIXER_NOTE, MIXER_LED_NOTES[button], on ? 0x7f : 0x00];
}
