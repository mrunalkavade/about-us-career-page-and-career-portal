import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_INITIAL_HOSTS = new Set(['script.google.com']);
const ALLOWED_REDIRECT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);
const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 20000;

interface ProxyRequestBody {
  url?: unknown;
  method?: unknown;
  contentType?: unknown;
  body?: unknown;
}

function validateAppsScriptUrl(
  rawUrl: string,
  allowedHosts: Set<string>,
  requireMacrosPath: boolean,
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS Google Apps Script URLs are allowed.');
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('URLs must not include embedded credentials.');
  }

  if (parsed.port !== '' && parsed.port !== '443') {
    throw new Error('Non-standard ports are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!allowedHosts.has(host)) {
    throw new Error(
      'URL host must be script.google.com (Google Apps Script Web App URL).',
    );
  }

  if (requireMacrosPath && !parsed.pathname.startsWith('/macros/s/')) {
    throw new Error(
      'Expected a deployed Web App URL starting with https://script.google.com/macros/s/',
    );
  }

  return parsed;
}

function buildHintFromResponse(
  statusCode: number,
  rawBody: string,
  contentType: string,
): string | undefined {
  const lower = rawBody.toLowerCase();
  if (contentType.includes('text/html')) {
    if (
      lower.includes('servicelogin') ||
      lower.includes('accounts.google.com') ||
      lower.includes('sign in')
    ) {
      return 'Google returned a sign-in page. Redeploy the Apps Script Web App with "Who has access" set to "Anyone".';
    }
    if (lower.includes('script function not found')) {
      return 'Ensure both doGet() and doPost(e) are saved and deployed in a new Web App version.';
    }
    if (lower.includes('page not found') || statusCode === 404) {
      return 'Check that you copied the full deployed /exec Web App URL (not the /dev or editor URL).';
    }
    return 'Received an HTML page instead of JSON. Confirm your Web App URL ends with /exec and access is set to "Anyone".';
  }
  return undefined;
}

function encodeFormBody(input: unknown): string {
  const params = new URLSearchParams();
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    for (const [key, value] of Object.entries(
      input as Record<string, unknown>,
    )) {
      if (value === null || value === undefined) {
        params.append(key, '');
      } else if (typeof value === 'object') {
        params.append(key, JSON.stringify(value));
      } else {
        params.append(key, String(value));
      }
    }
  } else if (input !== undefined && input !== null) {
    params.append('value', String(input));
  }
  return params.toString();
}

async function fetchWithSafeRedirects(
  initialUrl: URL,
  method: 'GET' | 'POST',
  contentType: 'json' | 'form',
  body: unknown,
  signal: AbortSignal,
): Promise<{response: Response; finalUrl: string; hops: number}> {
  let currentUrl = initialUrl;
  let currentMethod: 'GET' | 'POST' = method;
  let currentHeaders: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
  };
  let currentBody: string | undefined;

  if (method === 'POST') {
    if (contentType === 'form') {
      currentHeaders['Content-Type'] =
        'application/x-www-form-urlencoded;charset=UTF-8';
      currentBody = encodeFormBody(body);
    } else {
      currentHeaders['Content-Type'] = 'text/plain;charset=UTF-8';
      currentBody = typeof body === 'string' ? body : JSON.stringify(body);
    }
  }

  for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
    const response = await fetch(currentUrl.toString(), {
      method: currentMethod,
      headers: currentHeaders,
      body: currentMethod === 'POST' ? currentBody : undefined,
      redirect: 'manual',
      signal,
    });

    const isRedirect =
      response.status === 301 ||
      response.status === 302 ||
      response.status === 303 ||
      response.status === 307 ||
      response.status === 308;

    if (!isRedirect) {
      return {response, finalUrl: currentUrl.toString(), hops};
    }

    const location = response.headers.get('location');
    if (!location) {
      return {response, finalUrl: currentUrl.toString(), hops};
    }

    const nextUrl = new URL(location, currentUrl);
    currentUrl = validateAppsScriptUrl(
      nextUrl.toString(),
      ALLOWED_REDIRECT_HOSTS,
      false,
    );

    if (
      response.status === 301 ||
      response.status === 302 ||
      response.status === 303
    ) {
      currentMethod = 'GET';
      currentBody = undefined;
      currentHeaders = {
        Accept: 'application/json, text/plain, */*',
      };
    }
  }

  throw new Error('Too many redirects while contacting Google Apps Script.');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '2mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.post('/api/webhook-proxy', async (req, res) => {
    const payload = (req.body ?? {}) as ProxyRequestBody;
    const rawUrl = typeof payload.url === 'string' ? payload.url : '';
    const method = payload.method === 'GET' ? 'GET' : 'POST';
    const contentType = payload.contentType === 'form' ? 'form' : 'json';

    let validatedUrl: URL;
    try {
      validatedUrl = validateAppsScriptUrl(
        rawUrl,
        ALLOWED_INITIAL_HOSTS,
        true,
      );
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid webhook URL.',
      });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const startedAt = Date.now();

    try {
      const {response, finalUrl, hops} = await fetchWithSafeRedirects(
        validatedUrl,
        method,
        contentType,
        payload.body,
        controller.signal,
      );

      const latencyMs = Date.now() - startedAt;
      const responseContentType = response.headers.get('content-type') || '';
      const rawBody = await response.text();
      const truncatedBody =
        rawBody.length > 20000
          ? `${rawBody.slice(0, 20000)}\n... [truncated]`
          : rawBody;

      let parsedJson: unknown = null;
      try {
        parsedJson = JSON.parse(rawBody);
      } catch {
        parsedJson = null;
      }

      const hint = buildHintFromResponse(
        response.status,
        rawBody,
        responseContentType,
      );

      const scriptOk =
        parsedJson !== null &&
        typeof parsedJson === 'object' &&
        'ok' in (parsedJson as Record<string, unknown>)
          ? Boolean((parsedJson as Record<string, unknown>).ok)
          : response.ok && parsedJson !== null;

      res.json({
        ok: response.ok && scriptOk,
        statusCode: response.status,
        statusText: response.statusText || (response.ok ? 'OK' : 'Error'),
        latencyMs,
        contentType: responseContentType,
        redirectHops: hops,
        finalHost: new URL(finalUrl).hostname,
        parsedJson,
        rawBody: truncatedBody,
        hint,
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      res.status(isTimeout ? 504 : 502).json({
        ok: false,
        latencyMs,
        error: isTimeout
          ? 'The Apps Script webhook timed out after 20 seconds.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach the webhook URL.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SheetBridge server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
