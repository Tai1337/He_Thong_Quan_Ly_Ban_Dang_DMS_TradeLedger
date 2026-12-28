import { Request, Response, NextFunction } from 'express';
import zlib from 'zlib';

const MIN_COMPRESS_BYTES = 1024;
const COMPRESSIBLE_CONTENT_TYPE_RE =
  /^(application\/json|application\/javascript|text\/|image\/svg\+xml)/i;

/**
 * Lightweight Gzip HTTP compression middleware using Node.js built-in zlib.
 * Avoids extra external dependencies while shrinking JSON/text responses significantly.
 * Binary downloads (Excel, images, octet-stream) and SSE streams are bypassed untouched.
 */
export function gzipCompressionMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (req.method === 'HEAD' || !/\bgzip\b/i.test(acceptEncoding)) {
    next();
    return;
  }

  const originalSend = res.send.bind(res);

  res.send = function compressedSend(body?: any): Response {
    res.send = originalSend;

    if (
      res.headersSent ||
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      res.getHeader('Content-Encoding') !== undefined
    ) {
      return originalSend(body);
    }

    const contentType = String(res.getHeader('Content-Type') || '');
    if (
      !contentType ||
      /text\/event-stream/i.test(contentType) ||
      !COMPRESSIBLE_CONTENT_TYPE_RE.test(contentType)
    ) {
      return originalSend(body);
    }

    let rawBuffer: Buffer | null = null;
    if (Buffer.isBuffer(body)) {
      rawBuffer = body;
    } else if (typeof body === 'string') {
      rawBuffer = Buffer.from(body, 'utf8');
    } else if (body instanceof Uint8Array) {
      rawBuffer = Buffer.from(body);
    }

    if (!rawBuffer || rawBuffer.length < MIN_COMPRESS_BYTES) {
      return originalSend(body);
    }

    const compressed = zlib.gzipSync(rawBuffer, { level: 6 });
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', compressed.length);
    return originalSend(compressed);
  };

  next();
}

