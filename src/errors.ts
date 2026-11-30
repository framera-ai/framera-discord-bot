import {
  AuthenticationError,
  ContentRefusedError,
  FrameraError,
  InsufficientBalanceError,
  InvalidRequestError,
  ModelPausedError,
  PermissionDeniedError,
  RateLimitError,
  WaitTimeoutError,
} from '@framera/sdk';

/** A short message for the Discord channel. Details go to the bot's log. */
export function friendlyError(err: unknown): string {
  if (err instanceof InsufficientBalanceError) {
    return 'The Framera balance behind this bot is too low for that film. Ask the bot owner to top up in the Framera developer console.';
  }
  if (err instanceof ContentRefusedError) return 'That prompt breaks the Framera use rules, so it was not made. Try another one.';
  if (err instanceof InvalidRequestError) return `Framera could not take that request: ${err.message}`;
  if (err instanceof RateLimitError) {
    const wait = err.retryAfter ? ` Try again in ${Math.ceil(err.retryAfter)} seconds.` : ' Try again in a minute.';
    return `Too many films at once.${wait}`;
  }
  if (err instanceof PermissionDeniedError) {
    return err.reason === 'key_permission'
      ? 'The bot’s Framera key is not allowed to make films. Ask the bot owner to check its permissions.'
      : 'The bot’s Framera key has reached its monthly limit.';
  }
  if (err instanceof AuthenticationError) return 'The bot’s Framera API key is missing or wrong. Ask the bot owner to check FRAMERA_API_KEY.';
  if (err instanceof ModelPausedError) return 'The film model is paused for a moment. Try again shortly.';
  if (err instanceof WaitTimeoutError) return 'The film is taking longer than expected. It is still being made; ask the bot owner for the job.';
  if (err instanceof FrameraError) return 'Framera had a problem making that film. Try again in a moment.';
  return 'Something went wrong making that film.';
}
