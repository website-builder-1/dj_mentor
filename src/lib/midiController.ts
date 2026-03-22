import { DeckId, DeckState, MixerState } from './audioEngine';
import {
  ddjFlx2Profile,
  getDdJFlx2DeckButtonLedMessage,
  getDdJFlx2MixerLedMessage,
  getDdJFlx2PadLedMessages,
} from './ddjFlx2Mapping';
import { MidiBinding, MidiDeviceProfile, MidiMappedControl, MidiParsedMessage } from './midiTypes';
import { PAD_LED_VELOCITY, getPadSelectionMode } from './padSystem';
type MappedControlCallback = (event: MidiMappedControl) => void;
type RawMidiCallback = (event: MidiParsedMessage) => void;
type ConnectionCallback = (connected: boolean, deviceName: string) => void;

interface InputState {
  input: MIDIInput;
  profile: MidiDeviceProfile | null;
}

interface OutputState {
  output: MIDIOutput;
  profile: MidiDeviceProfile | null;
}

class MIDIController {
  private access: MIDIAccess | null = null;
  private profiles: MidiDeviceProfile[] = [ddjFlx2Profile];
  private mappedCallbacks: MappedControlCallback[] = [];
  private rawCallbacks: RawMidiCallback[] = [];
  private connectionCallbacks: ConnectionCallback[] = [];
  private inputStates = new Map<string, InputState>();
  private outputStates = new Map<string, OutputState>();
  private customBindings = new Map<string, MidiBinding[]>();
  private globalBindings: MidiBinding[] = [];
  private cc14State = new Map<string, number>();
  private feedbackCache = new Map<string, number>();
  private learnResolve: ((binding: MidiBinding) => void) | null = null;
  private learnControl: string | null = null;
  private debug = false;
  private readonly deckFeedbackSnapshot = new Map<DeckId, string>();
  private readonly deckButtonFeedbackSnapshot = new Map<DeckId, string>();
  private mixerFeedbackSnapshot = '';

  connected = false;
  deviceName = '';

  async init(): Promise<boolean> {
    if (!navigator.requestMIDIAccess) {
      return false;
    }

    if (this.access) {
      this.syncConnectionState();
      return this.connected;
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.inputs.forEach((input) => {
        this.connectInput(input);
      });
      this.access.outputs.forEach((output) => {
        this.connectOutput(output);
      });
      this.access.onstatechange = (event: MIDIConnectionEvent) => {
        const port = event.port;
        if (port.type === 'output') {
          if (port.state === 'connected') {
            this.connectOutput(port as MIDIOutput);
            return;
          }
          this.outputStates.delete(port.id);
          this.clearFeedbackCacheForPort(port.id);
          this.syncConnectionState();
          return;
        }
        if (port.type !== 'input') {
          return;
        }
        if (port.state === 'connected') {
          this.connectInput(port as MIDIInput);
          return;
        }
        this.inputStates.delete(port.id);
        this.customBindings.delete(port.id);
        this.syncConnectionState();
      };
      this.syncConnectionState();
      return this.connected;
    } catch (error) {
      console.error('Failed to initialize MIDI access', error);
      return false;
    }
  }

  async refresh() {
    if (this.access) {
      this.syncConnectionState();
      return this.connected;
    }
    return this.init();
  }

  registerProfile(profile: MidiDeviceProfile) {
    this.profiles = [...this.profiles.filter((entry) => entry.id !== profile.id), profile];
  }

  setDebug(enabled: boolean) {
    this.debug = enabled;
  }

  isDebugEnabled() {
    return this.debug;
  }

  private connectInput(input: MIDIInput) {
    if (this.inputStates.has(input.id)) {
      return;
    }

    const profile = this.profiles.find((entry) => entry.matchInput(input)) ?? null;
    this.inputStates.set(input.id, { input, profile });
    input.onmidimessage = this.handleMessage.bind(this);
    this.syncConnectionState();
  }

  private connectOutput(output: MIDIOutput) {
    const existing = this.outputStates.get(output.id);
    if (existing) {
      existing.output = output;
      this.clearFeedbackCacheForPort(output.id);
      this.syncConnectionState();
      return;
    }

    const profile = this.profiles.find((entry) => entry.matchOutput?.(output) ?? entry.matchInput(output as unknown as MIDIInput)) ?? null;
    this.outputStates.set(output.id, { output, profile });
    this.clearFeedbackCacheForPort(output.id);
    this.syncConnectionState();
  }

  private syncConnectionState() {
    this.clearFeedbackSnapshots();
    const inputs = [...this.inputStates.values()];
    this.connected = inputs.length > 0;
    this.deviceName = inputs.map(({ input }) => input.name ?? '').find(Boolean) ?? '';
    this.connectionCallbacks.forEach((callback) => callback(this.connected, this.deviceName));
  }

  private clearFeedbackSnapshots() {
    this.deckFeedbackSnapshot.clear();
    this.deckButtonFeedbackSnapshot.clear();
    this.mixerFeedbackSnapshot = '';
  }

  private handleMessage(event: MIDIMessageEvent) {
    const input = event.currentTarget as MIDIInput | null;
    if (!input || !event.data || event.data.length < 2) {
      return;
    }

    const rawStatus = event.data[0];
    const data1 = event.data[1];
    const data2 = event.data[2] ?? 0;
    const status = rawStatus & 0xf0;
    const channel = rawStatus & 0x0f;
    const type = status === 0xb0 ? 'cc' : 'note';
    if (status !== 0xb0 && status !== 0x90 && status !== 0x80) {
      return;
    }

    const parsedMessage: MidiParsedMessage = {
      inputId: input.id,
      inputName: input.name ?? 'MIDI Input',
      raw: [rawStatus, data1, data2],
      status: rawStatus,
      data1,
      data2,
      channel,
      type,
      timestamp: performance.now(),
    };

    if (this.debug) {
      console.debug('[MIDI]', parsedMessage);
    }
    this.rawCallbacks.forEach((callback) => callback(parsedMessage));

    if (this.learnResolve && this.learnControl) {
      const binding: MidiBinding = {
        control: this.learnControl,
        status: rawStatus,
        data1,
        valueMode: status === 0xb0 ? 'absolute' : 'button',
      };
      this.learnResolve(binding);
      this.learnResolve = null;
      this.learnControl = null;
      return;
    }

    const bindings = this.getBindingsForInput(input.id);
    for (const binding of bindings) {
      const mapped = this.mapBinding(binding, parsedMessage);
      if (!mapped) {
        continue;
      }
      this.mappedCallbacks.forEach((callback) => callback(mapped));
    }
  }

  private getBindingsForInput(inputId: string) {
    const inputState = this.inputStates.get(inputId);
    const deviceBindings = this.customBindings.get(inputId) ?? [];
    return [
      ...(inputState?.profile?.bindings ?? []),
      ...this.globalBindings,
      ...deviceBindings,
    ];
  }

  private clearFeedbackCacheForPort(portId: string) {
    [...this.feedbackCache.keys()].forEach((key) => {
      if (key.startsWith(`${portId}:`)) {
        this.feedbackCache.delete(key);
      }
    });
  }

  private getOutputsForProfile(profileId: string) {
    return [...this.outputStates.values()].filter((state) => state.profile?.id === profileId);
  }

  private sendFeedback(outputs: OutputState[], data: [number, number, number]) {
    outputs.forEach(({ output }) => {
      const cacheKey = `${output.id}:${data[0]}:${data[1]}`;
      if (this.feedbackCache.get(cacheKey) === data[2]) {
        return;
      }
      this.feedbackCache.set(cacheKey, data[2]);
      output.send(data);
    });
  }

  private mapBinding(binding: MidiBinding, message: MidiParsedMessage): MidiMappedControl | null {
    const bindingStatus = binding.status & 0xf0;
    const messageStatus = message.status & 0xf0;

    if (bindingStatus === 0x90) {
      const sameChannel = (binding.status & 0x0f) === message.channel;
      if (!sameChannel || binding.data1 !== message.data1 || (messageStatus !== 0x90 && messageStatus !== 0x80)) {
        return null;
      }

      const value = messageStatus === 0x80 || message.data2 === 0 ? 0 : message.data2 / 127;
      return {
        control: binding.control,
        value: binding.invert ? 1 - value : value,
        binding,
        message,
      };
    }

    if (bindingStatus !== 0xb0 || messageStatus !== 0xb0) {
      return null;
    }

    const sameChannel = (binding.status & 0x0f) === message.channel;
    if (!sameChannel) {
      return null;
    }

    const mode = binding.valueMode ?? 'absolute';
    if (mode === 'cc14') {
      if (binding.lsbData1 === message.data1) {
        const key = `${message.inputId}:${binding.status}:${binding.data1}`;
        const msb = this.cc14State.get(key) ?? 0;
        const value = ((msb << 7) | message.data2) / 16383;
        return {
          control: binding.control,
          value: binding.invert ? 1 - value : value,
          binding,
          message,
        };
      }

      if (binding.data1 === message.data1) {
        const key = `${message.inputId}:${binding.status}:${binding.data1}`;
        this.cc14State.set(key, message.data2);
        const value = message.data2 / 127;
        return {
          control: binding.control,
          value: binding.invert ? 1 - value : value,
          binding,
          message,
        };
      }

      return null;
    }

    if (binding.data1 !== message.data1) {
      return null;
    }

    if (mode === 'relativeBinaryOffset') {
      let delta = 0;
      if (message.data2 === 0x40) {
        delta = 0;
      } else if (message.data2 < 0x40) {
        delta = message.data2;
      } else {
        delta = message.data2 - 128;
      }
      return {
        control: binding.control,
        value: binding.invert ? -delta : delta,
        binding,
        message,
      };
    }

    const value = mode === 'button' ? (message.data2 > 0 ? 1 : 0) : message.data2 / 127;
    return {
      control: binding.control,
      value: binding.invert ? 1 - value : value,
      binding,
      message,
    };
  }

  startLearn(control: string): Promise<MidiBinding> {
    return new Promise((resolve) => {
      this.learnControl = control;
      this.learnResolve = resolve;
    });
  }

  cancelLearn() {
    this.learnControl = null;
    this.learnResolve = null;
  }

  rebindControl(control: string, binding: MidiBinding, inputId?: string) {
    if (inputId) {
      const current = this.customBindings.get(inputId) ?? [];
      this.customBindings.set(inputId, [...current.filter((entry) => entry.control !== control), binding]);
      return;
    }

    this.globalBindings = [...this.globalBindings.filter((entry) => entry.control !== control), binding];
  }

  clearBinding(control: string, inputId?: string) {
    if (inputId) {
      const current = this.customBindings.get(inputId) ?? [];
      this.customBindings.set(inputId, current.filter((entry) => entry.control !== control));
      return;
    }
    this.globalBindings = this.globalBindings.filter((entry) => entry.control !== control);
  }

  getBindings() {
    return {
      global: [...this.globalBindings],
      perInput: new Map(this.customBindings),
    };
  }

  getConnectedInputs() {
    return [...this.inputStates.values()].map(({ input, profile }) => ({
      id: input.id,
      name: input.name ?? 'MIDI Input',
      manufacturer: input.manufacturer ?? '',
      profileId: profile?.id ?? 'generic',
    }));
  }

  syncDeckPadFeedback(deckId: DeckId, deckState: DeckState, modeSelecting = false) {
    const outputs = this.getOutputsForProfile('ddj-flx2');
    if (outputs.length === 0) {
      return;
    }

    const snapshot = [
      deckState.padMode,
      modeSelecting ? 'select' : 'state',
      deckState.pads.map((pad) => pad.ledState).join(''),
      deckState.activePads.join(','),
    ].join('|');
    if (this.deckFeedbackSnapshot.get(deckId) === snapshot) {
      return;
    }
    this.deckFeedbackSnapshot.set(deckId, snapshot);

    for (let padIndex = 0; padIndex < 8; padIndex += 1) {
      let velocity: number = PAD_LED_VELOCITY.off;
      if (modeSelecting) {
        const mode = getPadSelectionMode(padIndex + 1);
        if (mode) {
          velocity = mode === deckState.padMode ? PAD_LED_VELOCITY.flash : PAD_LED_VELOCITY.dim;
        }
      } else {
        const pad = deckState.pads[padIndex];
        if (pad) {
          velocity = PAD_LED_VELOCITY[pad.ledState];
        }
      }
      getDdJFlx2PadLedMessages(deckId, padIndex, velocity).forEach((message) => {
        this.sendFeedback(outputs, message);
      });
    }
  }

  syncDeckButtonFeedback(deckId: DeckId, deckState: DeckState) {
    const outputs = this.getOutputsForProfile('ddj-flx2');
    if (outputs.length === 0) {
      return;
    }

    const snapshot = [
      deckState.playing ? '1' : '0',
      deckState.loaded ? '1' : '0',
      deckState.syncEnabled ? '1' : '0',
      deckState.masterDeck ? '1' : '0',
      deckState.cueEnabled ? '1' : '0',
    ].join('|');
    if (this.deckButtonFeedbackSnapshot.get(deckId) === snapshot) {
      return;
    }
    this.deckButtonFeedbackSnapshot.set(deckId, snapshot);

    this.sendFeedback(outputs, getDdJFlx2DeckButtonLedMessage(deckId, 'play', deckState.playing));
    this.sendFeedback(outputs, getDdJFlx2DeckButtonLedMessage(deckId, 'cue', deckState.loaded));
    this.sendFeedback(outputs, getDdJFlx2DeckButtonLedMessage(deckId, 'sync', deckState.syncEnabled));
    this.sendFeedback(outputs, getDdJFlx2DeckButtonLedMessage(deckId, 'masterDeck', deckState.masterDeck));
    this.sendFeedback(outputs, getDdJFlx2DeckButtonLedMessage(deckId, 'headphoneCue', deckState.cueEnabled));
  }

  syncMixerFeedback(mixerState: MixerState) {
    const outputs = this.getOutputsForProfile('ddj-flx2');
    if (outputs.length === 0) {
      return;
    }

    const snapshot = [
      mixerState.smartFader ? '1' : '0',
      mixerState.cueMaster ? '1' : '0',
    ].join('|');
    if (this.mixerFeedbackSnapshot === snapshot) {
      return;
    }
    this.mixerFeedbackSnapshot = snapshot;

    this.sendFeedback(outputs, getDdJFlx2MixerLedMessage('smartFader', mixerState.smartFader));
    this.sendFeedback(outputs, getDdJFlx2MixerLedMessage('headphoneCueMaster', mixerState.cueMaster));
    this.sendFeedback(outputs, getDdJFlx2MixerLedMessage('smartFaderShift', false));
    this.sendFeedback(outputs, getDdJFlx2MixerLedMessage('smartCfxToggle', false));
  }

  onMappedControl(callback: MappedControlCallback) {
    this.mappedCallbacks.push(callback);
  }

  offMappedControl(callback: MappedControlCallback) {
    this.mappedCallbacks = this.mappedCallbacks.filter((entry) => entry !== callback);
  }

  onRawMessage(callback: RawMidiCallback) {
    this.rawCallbacks.push(callback);
  }

  offRawMessage(callback: RawMidiCallback) {
    this.rawCallbacks = this.rawCallbacks.filter((entry) => entry !== callback);
  }

  onConnection(callback: ConnectionCallback) {
    this.connectionCallbacks.push(callback);
  }

  offConnection(callback: ConnectionCallback) {
    this.connectionCallbacks = this.connectionCallbacks.filter((entry) => entry !== callback);
  }
}

export const midiController = new MIDIController();
