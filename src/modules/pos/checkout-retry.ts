export class PosResponseError extends Error {
  constructor(message: string, public status: number, public checkoutRejected = false) { super(message); }
}

// A rejected first attempt is editable. Once an outcome is unknown, only a
// confirmed receipt may clear the original request (including after sign-in).
export function keepPendingCheckout(error: unknown, previouslyUncertain: boolean) {
  if (error instanceof PosResponseError && error.checkoutRejected) return false;
  return previouslyUncertain || !(error instanceof PosResponseError && error.status >= 400 && error.status < 500);
}
