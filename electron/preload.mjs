import { contextBridge, ipcRenderer } from 'electron';

const desktopBridge = {
  platform: process.platform,
  versions: process.versions,
  openAudioFiles: () => ipcRenderer.invoke('desktop:open-audio-files'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
  getApiBaseUrl: () => ipcRenderer.invoke('desktop:get-api-base-url'),
  ollamaRequest: (url, body) => ipcRenderer.invoke('ollama-request', url, body),
  ollamaPing: () => ipcRenderer.invoke('ollama-ping'),
};

const frozenBridge = Object.freeze(desktopBridge);

contextBridge.exposeInMainWorld('desktop', frozenBridge);
contextBridge.exposeInMainWorld('electronAPI', frozenBridge);
