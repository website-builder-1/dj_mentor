export interface DesktopAudioFileDescriptor {
  name: string;
  path: string;
  type: string;
  size: number;
  lastModified: number;
  arrayBuffer: ArrayBuffer;
}

interface DesktopBridge {
  platform: string;
  versions: Record<string, string>;
  openAudioFiles: () => Promise<DesktopAudioFileDescriptor[]>;
  openExternal?: (url: string) => Promise<boolean>;
  getApiBaseUrl?: () => Promise<string | null>;
}

export function isDesktopBridgeAvailable() {
  return typeof window !== 'undefined' && Boolean(window.desktop?.openAudioFiles);
}

function isSafeExternalUrl(candidate: string) {
  if (typeof candidate !== 'string' || candidate.trim().length === 0) {
    return false;
  }

  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function createDesktopFile(descriptor: DesktopAudioFileDescriptor): File {
  const file = new File([descriptor.arrayBuffer], descriptor.name, {
    type: descriptor.type,
    lastModified: descriptor.lastModified,
  });

  try {
    Object.defineProperty(file, 'path', {
      value: descriptor.path,
      configurable: true,
    });
  } catch {
    // File path metadata is best-effort in the renderer.
  }

  return file;
}

export async function openDesktopAudioFiles(): Promise<File[]> {
  if (!isDesktopBridgeAvailable()) {
    return [];
  }

  try {
    const descriptors = await window.desktop!.openAudioFiles();
    return descriptors.map(createDesktopFile);
  } catch {
    return [];
  }
}

export async function openDesktopExternal(url: string) {
  if (!isDesktopBridgeAvailable() || !window.desktop?.openExternal) {
    return false;
  }
  if (!isSafeExternalUrl(url)) {
    return false;
  }
  return window.desktop.openExternal(url);
}

export async function getDesktopApiBaseUrl() {
  if (!isDesktopBridgeAvailable() || !window.desktop?.getApiBaseUrl) {
    return null;
  }
  return window.desktop.getApiBaseUrl();
}
