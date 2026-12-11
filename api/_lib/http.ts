import crypto from "crypto";
import type express from "express";

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

/**
 * Wraps async Express 4 route handlers so any thrown/rejected error is cleanly
 * forwarded to Express error middleware instead of hanging the request.
 */
export function asyncHandler(
  fn: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<any> | any
): express.RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Races an async operation against a bounded timeout so slow upstream APIs
 * (Supabase, Gemini, Nominatim) degrade gracefully instead of triggering 504s.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = "operation"
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Attaches a unique correlation ID to every request & response for tracing.
 */
export function requestIdMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const incoming = typeof req.headers["x-request-id"] === "string"
    ? req.headers["x-request-id"].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64)
    : "";
  const id = incoming || `req_${crypto.randomBytes(6).toString("hex")}`;
  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}

/**
 * JSON 404 handler for unknown /api/* endpoints.
 */
export function apiNotFoundHandler(req: express.Request, res: express.Response): void {
  res.status(404).json({
    error: "API route not found.",
    path: req.path,
    requestId: req.requestId,
  });
}

/**
 * Final Express error handler — handles malformed JSON, oversized bodies,
 * and unexpected runtime exceptions without leaking stack traces.
 */
export function globalErrorHandler(
  err: any,
  req: express.Request,
  res: express.Response,
  _next: express.NextFunction
): void {
  if (res.headersSent) return;

  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    res.status(400).json({
      error: "Malformed JSON payload.",
      requestId: req.requestId,
    });
    return;
  }

  if (err?.type === "entity.too.large") {
    res.status(413).json({
      error: "Request payload exceeds maximum allowed size.",
      requestId: req.requestId,
    });
    return;
  }

  console.error(
    `[API Error] ${req.method} ${req.path} (${req.requestId || "no-id"}):`,
    err?.message || err
  );
  res.status(500).json({
    error: "Internal server error. Please try again shortly.",
    requestId: req.requestId,
  });
}
