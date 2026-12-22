// A small shared loader for on-chain token balances. The pot list shows one
// balance per pot; reading them naively fires one RPC call per card on every
// visit. This loader:
//   - shares one read between concurrent requests for the same balance,
//   - keeps a short-lived cache so coming back to the list is instant,
//   - never runs more than `concurrency` reads at once (the rest queue),
//   - never caches a failure, and
//   - ignores a read that started before an invalidation, so a stale value
//     cannot overwrite the fresh one (e.g. after a payment).

export type BalanceReader = (address: string, sacId: string) => Promise<bigint>;

export type BalanceLoaderOptions = {
  read: BalanceReader;
  /** Maximum simultaneous reads. Default 4. */
  concurrency?: number;
  /** How long a successful read is served from the cache. Default 30s. */
  ttlMs?: number;
  /** Clock, injectable for tests. */
  now?: () => number;
};

export type BalanceLoader = {
  /** The cached value if it is still fresh, else undefined. Never reads. */
  peek(address: string, sacId: string): bigint | undefined;
  load(address: string, sacId: string): Promise<bigint>;
  /** Forget one balance, including any read already in flight for it. */
  invalidate(address: string, sacId: string): void;
  /** Forget every balance, including reads already in flight. */
  invalidateAll(): void;
};

export const balanceKey = (address: string, sacId: string) => `${address}:${sacId}`;

export function createBalanceLoader({
  read,
  concurrency = 4,
  ttlMs = 30_000,
  now = Date.now,
}: BalanceLoaderOptions): BalanceLoader {
  const cache = new Map<string, { value: bigint; at: number }>();
  const inflight = new Map<string, Promise<bigint>>();
  // A read is only allowed to write the cache if no invalidation happened since it started.
  const keyVersions = new Map<string, number>();
  let globalVersion = 0;
  const versionOf = (key: string) => globalVersion + (keyVersions.get(key) ?? 0);

  const queue: (() => void)[] = [];
  let active = 0;
  const pump = () => {
    while (active < concurrency && queue.length > 0) {
      active++;
      queue.shift()!();
    }
  };
  const enqueue = <T>(task: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      queue.push(() => {
        task()
          .then(resolve, reject)
          .finally(() => {
            active--;
            pump();
          });
      });
      pump();
    });

  const fresh = (key: string) => {
    const hit = cache.get(key);
    return hit && now() - hit.at < ttlMs ? hit : undefined;
  };

  return {
    peek: (address, sacId) => fresh(balanceKey(address, sacId))?.value,

    load(address, sacId) {
      const key = balanceKey(address, sacId);
      const hit = fresh(key);
      if (hit) return Promise.resolve(hit.value);
      const pending = inflight.get(key);
      if (pending) return pending;

      const startedAt = versionOf(key);
      const promise: Promise<bigint> = enqueue(() => read(address, sacId))
        .then((value) => {
          if (versionOf(key) === startedAt) cache.set(key, { value, at: now() });
          return value;
        })
        .finally(() => {
          // Only clear our own entry: an invalidation may have started a newer read.
          if (inflight.get(key) === promise) inflight.delete(key);
        });
      inflight.set(key, promise);
      return promise;
    },

    invalidate(address, sacId) {
      const key = balanceKey(address, sacId);
      cache.delete(key);
      inflight.delete(key);
      keyVersions.set(key, (keyVersions.get(key) ?? 0) + 1);
    },

    invalidateAll() {
      cache.clear();
      inflight.clear();
      globalVersion++;
    },
  };
}
