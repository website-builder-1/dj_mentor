import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

if (typeof window.localStorage?.getItem !== "function") {
  const storage = new Map<string, string>();

  Object.defineProperty(window, "localStorage", {
    writable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
      clear: () => {
        storage.clear();
      },
      key: (index: number) => Array.from(storage.keys())[index] ?? null,
      get length() {
        return storage.size;
      },
    },
  });
}

if (!("AudioWorkletNode" in window)) {
  class AudioWorkletNodeMock {
    connect() {
      return this;
    }

    disconnect() {
      return undefined;
    }
  }

  Object.defineProperty(window, "AudioWorkletNode", {
    writable: true,
    value: AudioWorkletNodeMock,
  });
  Object.defineProperty(globalThis, "AudioWorkletNode", {
    writable: true,
    value: AudioWorkletNodeMock,
  });
}
