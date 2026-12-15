/** Jest manual mock: a fake Socket.IO client. Tests push server events with `serverEmit`. */
type Listener = (...args: unknown[]) => void;
const listeners = new Map<string, Set<Listener>>();

type FakeSocket = { connected: boolean; on: jest.Mock; off: jest.Mock };

export const fakeSocket: FakeSocket = {
  connected: true,
  on: jest.fn((event: string, fn: Listener): FakeSocket => {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(fn);
    return fakeSocket;
  }),
  off: jest.fn((event: string, fn: Listener): FakeSocket => {
    listeners.get(event)?.delete(fn);
    return fakeSocket;
  }),
};

/** Pretend the server sent `event`. */
export function serverEmit(event: string, ...args: unknown[]) {
  listeners.get(event)?.forEach((fn) => fn(...args));
}

export function resetFakeSocket() {
  listeners.clear();
  fakeSocket.connected = true;
}

export const getSocket = jest.fn(() => fakeSocket);
export const disconnectSocket = jest.fn();
export const send = jest.fn(async () => ({ ok: true }));
