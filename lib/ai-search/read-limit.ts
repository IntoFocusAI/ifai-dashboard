export type ReadLimit = <T>(task: () => PromiseLike<T>) => Promise<T>;

/**
 * A limit with three lines sharing the same slots. `ahead` goes before every waiting read (the
 * engine-error list, which every run waits for). `later` waits behind every read asked directly
 * (the previous 30 days, behind the open window).
 */
export type TieredReadLimit = ReadLimit & { ahead: ReadLimit; later: ReadLimit };

/**
 * Runs at most `max` tasks at once. The rest wait their turn in the order they were asked, within
 * their line. Any task takes a free slot at once; the lines only order the tasks that are waiting.
 */
export function createReadLimit(max: number): TieredReadLimit {
  let active = 0;
  const ahead: Array<() => void> = [];
  const direct: Array<() => void> = [];
  const later: Array<() => void> = [];
  const next = () => {
    active -= 1;
    (ahead.shift() ?? direct.shift() ?? later.shift())?.();
  };
  const line =
    (waiting: Array<() => void>): ReadLimit =>
    <T>(task: () => PromiseLike<T>) =>
      new Promise<T>((resolve, reject) => {
        const start = () => {
          active += 1;
          Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(next);
        };
        if (active < max) start();
        else waiting.push(start);
      });
  return Object.assign(line(direct), { ahead: line(ahead), later: line(later) });
}

/** The limit's front line when it has one; a plain limit is used as it is. */
export function aheadOf(limit: ReadLimit): ReadLimit {
  return (limit as Partial<TieredReadLimit>).ahead ?? limit;
}

/** The anon role has a 3-second statement timeout, so the history reads queue instead of all firing at once. */
export const HISTORY_READ_CONCURRENCY = 4;

/** Shared by every AI Search history read in the browser. */
export const historyReadLimit = createReadLimit(HISTORY_READ_CONCURRENCY);

/** The API-engine reads are a page or two per run. Their own queue keeps them from holding up the battery runs; four at a time lets a 30-day window of API runs finish while the battery runs load. */
export const apiReadLimit = createReadLimit(4);
