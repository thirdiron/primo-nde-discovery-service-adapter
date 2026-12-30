import { Observable, shareReplay } from 'rxjs';

interface CacheEntry {
  sharedResponse$: Observable<unknown>;
  createdAt: number;
}

/**
 * An in-memory cache of request observables, keyed by string, with a TTL and least-recently-used
 * eviction.
 *
 * Concurrent and later callers for a key share one request. Errors are not cached: `shareReplay`
 * resets on error, so the next subscriber retries. To cache an error response, map it to a value
 * inside `request` (HttpService does this for 404s). Entries older than `ttlMs` are treated as
 * misses and re-fetched; reads do not extend the TTL.
 */
export class ResponseCache {
  private readonly entries = new Map<string, CacheEntry>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries: number
  ) {}

  get<T>(key: string, request: () => Observable<T>): Observable<T> {
    const now = Date.now();
    let entry = this.entries.get(key);
    // Delete either way: a hit is re-inserted to mark it most recently used, a miss is replaced.
    this.entries.delete(key);
    if (!entry || now - entry.createdAt >= this.ttlMs) {
      entry = {
        sharedResponse$: request().pipe(shareReplay({ bufferSize: 1, refCount: false })),
        createdAt: now,
      };
    }
    this.entries.set(key, entry);
    while (this.entries.size > this.maxEntries) {
      this.entries.delete(this.entries.keys().next().value as string);
    }

    return entry.sharedResponse$ as Observable<T>;
  }
}
