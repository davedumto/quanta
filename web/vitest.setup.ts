import { webcrypto } from "node:crypto";

// jsdom's crypto.getRandomValues can hand back typed arrays from another
// realm, which @noble/ed25519 rejects. Fill the caller's array in place
// instead so Keypair.random() works in tests.
const getRandomValues = <T extends ArrayBufferView>(array: T): T => {
  const view = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  webcrypto.getRandomValues(view);
  return array;
};

Object.defineProperty(globalThis, "crypto", {
  value: {
    getRandomValues,
    randomUUID: () => webcrypto.randomUUID(),
    subtle: webcrypto.subtle,
  },
  configurable: true,
});

// jsdom has no IntersectionObserver. The landing canvases (vault-door, hexwall,
// chrome-arcs) construct one unguarded, so give them an inert stand-in.
class InertIntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds: readonly number[] = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
if (typeof globalThis.IntersectionObserver === "undefined") {
  Object.defineProperty(globalThis, "IntersectionObserver", { value: InertIntersectionObserver, configurable: true });
}
