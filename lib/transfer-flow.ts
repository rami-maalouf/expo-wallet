export type TransferOutcome =
  | { status: 'completed' }
  | { status: 'unconfirmed' }
  | { status: 'failed'; cause: unknown };

type Steps = {
  authorize: () => Promise<void>;
  post: () => void;
  limitMs?: number;
};

const LIMIT_MS = 8000;

function isTimeout(cause: unknown) {
  return cause instanceof Error && cause.name === 'TransferTimeoutError';
}

// A timeout means the bank may or may not have approved the transfer, so it is
// not a plain failure. Nothing is posted, and the caller retries with the same
// reference so the ledger can never record the transfer twice.
export async function runTransfer({ authorize, post, limitMs = LIMIT_MS }: Steps): Promise<TransferOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      authorize(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error('Transfer authorization timed out'), { name: 'TransferTimeoutError' })), limitMs);
      }),
    ]);
  } catch (cause) {
    return isTimeout(cause) ? { status: 'unconfirmed' } : { status: 'failed', cause };
  } finally {
    clearTimeout(timer);
  }
  try {
    post();
    return { status: 'completed' };
  } catch (cause) {
    return { status: 'failed', cause };
  }
}
