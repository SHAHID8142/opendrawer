// SPDX-License-Identifier: AGPL-3.0-or-later
// Promise wrapper around the raster worker; one job in flight, terminated on timeout or
// failure and recreated on the next call — the same budget pattern as the qpdf wrapper.

import type { RasterWorkerMessage } from './worker.ts';

export type RasterLadderErrorCode = 'PIXELS' | 'FAILED' | 'WORKER_FAILED';

export interface RasterLadderOutcome {
  bytes: Uint8Array;
  reached: boolean;
  label: string;
  stagesTried: number;
}

export interface RasterLadderRequest {
  bytes: Uint8Array;
  targetBytes: number;
  onStage: (stage: number, label: string) => void;
}

type Pending = {
  resolve: (outcome: RasterLadderOutcome | { error: RasterLadderErrorCode; message: string }) => void;
  timer: ReturnType<typeof setTimeout>;
  onStage: (stage: number, label: string) => void;
};

// The ladder runs up to four full re-renders; five minutes covers dense documents.
const TIMEOUT_MS = 5 * 60 * 1000;

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function terminate(): void {
  worker?.terminate();
  worker = null;
}

function settle(id: number, resolve: Pending['resolve'], outcome: RasterLadderOutcome | { error: RasterLadderErrorCode; message: string }): void {
  const entry = pending.get(id);
  if (!entry) return;
  clearTimeout(entry.timer);
  pending.delete(id);
  resolve(outcome);
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<RasterWorkerMessage>) => {
    const message = event.data;
    const entry = pending.get(message.id);
    if (!entry) return;
    if (message.type === 'stage') {
      entry.onStage(message.stage, message.label);
      return;
    }
    if (message.type === 'error') {
      terminate();
      settle(message.id, entry.resolve, { error: message.code, message: message.message });
      return;
    }
    settle(message.id, entry.resolve, {
      bytes: new Uint8Array(message.bytes),
      reached: message.reached,
      label: message.label,
      stagesTried: message.stagesTried,
    });
  };
  worker.onerror = () => {
    for (const [id, entry] of pending) {
      terminate();
      settle(id, entry.resolve, { error: 'WORKER_FAILED', message: 'The raster engine stopped unexpectedly. Reload and try again.' });
    }
  };
  return worker;
}

export async function runRasterLadder(
  request: RasterLadderRequest,
): Promise<RasterLadderOutcome | { error: RasterLadderErrorCode; message: string }> {
  const id = nextId++;
  const copy = new Uint8Array(request.bytes);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      terminate();
      resolve({ error: 'WORKER_FAILED', message: 'The raster ladder took too long. Try fewer pages or a lower width.' });
    }, TIMEOUT_MS);
    pending.set(id, { resolve, timer, onStage: request.onStage });
    const job = getWorker();
    job.postMessage(
      { id, bytes: copy.buffer, targetBytes: request.targetBytes },
      [copy.buffer],
    );
  });
}
