import type { DragEvent } from 'react';

export interface DeckDragTrackData {
  source: 'local';
  trackId: string;
  trackName: string;
  artist: string;
  metadata: Record<string, unknown>;
}

const DJ_TRACK_MIME_TYPE = 'application/x-dj-track';

export function writeDeckDragData(event: DragEvent, payload: DeckDragTrackData) {
  const serialized = JSON.stringify(payload);
  event.dataTransfer.setData(DJ_TRACK_MIME_TYPE, serialized);
  event.dataTransfer.setData('text/plain', serialized);
  event.dataTransfer.effectAllowed = 'copy';
}

export function readDeckDragData(event: DragEvent): DeckDragTrackData | null {
  const raw =
    event.dataTransfer.getData(DJ_TRACK_MIME_TYPE) ||
    event.dataTransfer.getData('text/plain');

  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as DeckDragTrackData;
    if (!parsed.trackId || !parsed.trackName || !parsed.artist || !parsed.source) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
