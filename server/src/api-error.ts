import type { ErrorRequestHandler } from 'express';

/** An error whose message is safe to show to the user. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Turns every error into `{ error }`, including those Express would answer with HTML. */
export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const { status, message } = toApiError(error);
  if (status === 500) console.error(error);
  res.status(status).json({ error: message });
};

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  // Express and its body parser set `status`, and the parser also sets `type`.
  const { status, type } = (error ?? {}) as { status?: unknown; type?: unknown };
  if (type === 'entity.parse.failed') {
    return new ApiError(400, 'The request is not valid JSON');
  }
  if (status === 413) return new ApiError(413, 'The request is too large');
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new ApiError(400, 'The request is not valid');
  }
  return new ApiError(500, 'Something went wrong on the server');
}
