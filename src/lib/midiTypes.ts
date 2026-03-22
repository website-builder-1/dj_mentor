export type MidiControlType = 'cc' | 'note';
export type MidiValueMode = 'absolute' | 'button' | 'relativeBinaryOffset' | 'cc14';

export interface MidiBinding {
  control: string;
  status: number;
  data1: number;
  valueMode?: MidiValueMode;
  lsbData1?: number;
  invert?: boolean;
  device?: string;
}

export interface MidiParsedMessage {
  inputId: string;
  inputName: string;
  raw: [number, number, number];
  status: number;
  data1: number;
  data2: number;
  channel: number;
  type: MidiControlType;
  timestamp: number;
}

export interface MidiMappedControl {
  control: string;
  value: number;
  binding: MidiBinding;
  message: MidiParsedMessage;
}

export interface MidiDeviceProfile {
  id: string;
  bindings: MidiBinding[];
  matchInput: (input: MIDIInput) => boolean;
  matchOutput?: (output: MIDIOutput) => boolean;
}
