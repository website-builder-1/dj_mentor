import { beforeEach, describe, expect, it, vi } from 'vitest';

import { midiController } from '@/lib/midiController';

function createInput(id: string) {
  return {
    id,
    name: 'DDJ-FLX2',
    manufacturer: 'AlphaTheta',
    type: 'input',
    state: 'connected',
    onmidimessage: null,
  } as unknown as MIDIInput;
}

function createOutput(id: string) {
  return {
    id,
    name: 'DDJ-FLX2',
    manufacturer: 'AlphaTheta',
    type: 'output',
    state: 'connected',
    send: vi.fn(),
  } as unknown as MIDIOutput;
}

function resetMidiController() {
  const controller = midiController as unknown as {
    access: MIDIAccess | null;
    connected: boolean;
    deviceName: string;
    inputStates: Map<string, unknown>;
    outputStates: Map<string, unknown>;
    customBindings: Map<string, unknown>;
    globalBindings: unknown[];
    cc14State: Map<string, number>;
    feedbackCache: Map<string, number>;
    rawCallbacks: Array<(event: unknown) => void>;
    mappedCallbacks: Array<(event: unknown) => void>;
    connectionCallbacks: Array<(event: unknown) => void>;
  };

  controller.access = null;
  controller.connected = false;
  controller.deviceName = '';
  controller.inputStates = new Map();
  controller.outputStates = new Map();
  controller.customBindings = new Map();
  controller.globalBindings = [];
  controller.cc14State = new Map();
  controller.feedbackCache = new Map();
  controller.rawCallbacks = [];
  controller.mappedCallbacks = [];
  controller.connectionCallbacks = [];
}

describe('midiController', () => {
  beforeEach(() => {
    resetMidiController();
  });

  it('translates DDJ-FLX2 note and CC14 messages into mapped controls', async () => {
    const input = createInput('ddj-input');
    const output = createOutput('ddj-output');

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([[input.id, input]]),
        outputs: new Map([[output.id, output]]),
        onstatechange: null,
      }),
    });

    const mappedEvents: Array<{ control: string; value: number }> = [];
    midiController.onMappedControl((event) => {
      mappedEvents.push({ control: event.control, value: event.value });
    });

    await midiController.init();

    input.onmidimessage?.({
      currentTarget: input,
      data: new Uint8Array([0x97, 0x00, 0x7f]),
    } as unknown as MIDIMessageEvent);

    input.onmidimessage?.({
      currentTarget: input,
      data: new Uint8Array([0xb0, 0x00, 0x40]),
    } as unknown as MIDIMessageEvent);
    input.onmidimessage?.({
      currentTarget: input,
      data: new Uint8Array([0xb0, 0x20, 0x00]),
    } as unknown as MIDIMessageEvent);

    expect(mappedEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          control: 'deckA.pad1',
          value: 1,
        }),
        expect.objectContaining({
          control: 'deckA.tempo',
          value: expect.closeTo(0.5, 2),
        }),
      ]),
    );
  });
});
