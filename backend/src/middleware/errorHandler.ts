import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
    return;
  }

  const status = (err as { status?: number })?.status ?? 500;
  const message =
    err instanceof Error && status < 500
      ? err.message
      : 'Internal server error';

  if (status >= 500) {
    console.error('[Server Error]', err);
  }

  res.status(status).json({
    success: false,
    error: message,
  });
}
