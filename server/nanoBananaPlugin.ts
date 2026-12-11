import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer, PreviewServer } from 'vite';

type PortionKey = 'leftView' | 'rightView' | 'openMouth' | 'depthMap';

const ALLOWED_MODELS = new Set([
  'gemini-nano-banana-3',
  'gemini-3-pro-image-preview',
  'gemini-2.5-flash-image',
]);

const PORTION_PROMPTS: Record<PortionKey, string> = {
  leftView:
    "Generate a photorealistic portrait of the EXACT same person in the reference image, preserving identical facial features, skin tone, hair, lighting, clothing, framing, and background, with the person's head naturally turned about 22 degrees toward the viewer's left (a clean left 3/4 portrait angle) while keeping eyes toward the camera and the head centered at the exact same position and scale.",
  rightView:
    "Generate a photorealistic portrait of the EXACT same person in the reference image, preserving identical facial features, skin tone, hair, lighting, clothing, framing, and background, with the person's head naturally turned about 22 degrees toward the viewer's right (a clean right 3/4 portrait angle) while keeping eyes toward the camera and the head centered at the exact same position and scale.",
  openMouth:
    'Edit this portrait photograph so the EXACT same person has a natural relaxed open-mouth smile showing realistic upper teeth and dark natural oral interior, while keeping the head pose, eyes, nose, face contours, lighting, hair, clothing, and background completely identical to the input image.',
  depthMap:
    'Generate a pixel-aligned monocular grayscale depth map matching this exact portrait photograph at identical alignment and framing. Encode closer features (nose tip, lips, forehead, front hair) as bright white/light-gray, mid-depth features (cheeks, ears, neck, shoulders) as medium gray, and background as near-black. Output only the clean grayscale depth map image.',
};

function readDotEnvKey(rootDir: string): string {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  for (const name of ['.env.local', '.env']) {
    const p = path.join(rootDir, name);
    if (!fs.existsSync(p)) continue;
    const raw = fs.readFileSync(p, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$/);
      if (m) {
        return m[1].replace(/^['"]|['"]$/g, '').trim();
      }
    }
  }
  return '';
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 20 * 1024 * 1024) {
        reject(new Error('Request payload too large (>20 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
    });
    req.on('error', (err: Error) => reject(err));
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

async function callGeminiImageModel(params: {
  apiKey: string;
  modelId: string;
  mimeType: string;
  base64Data: string;
  prompt: string;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.modelId,
  )}:generateContent`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType,
              data: params.base64Data,
            },
          },
          {
            text: params.prompt,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    let msg = `Gemini API returned HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } };
      if (parsed?.error?.message) msg = parsed.error.message;
    } catch {
      if (errText) msg = `${msg}: ${errText.slice(0, 200)}`;
    }
    throw new Error(msg);
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
          inline_data?: { mime_type?: string; data?: string };
        }>;
      };
    }>;
  };

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    const data = inline?.data;
    const mime =
      (part.inlineData?.mimeType ?? part.inline_data?.mime_type) || 'image/png';
    if (data) {
      return `data:${mime};base64,${data}`;
    }
  }

  throw new Error('Model completed without returning an image payload.');
}

function attachMiddleware(
  middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void },
  rootDir: string,
): void {
  middlewares.use(async (req, res, next) => {
    const url = req.url ?? '';
    if (!url.startsWith('/api/nano-banana/')) {
      next();
      return;
    }

    if (url === '/api/nano-banana/status' && req.method === 'GET') {
      const key = readDotEnvKey(rootDir);
      sendJson(res, 200, {
        serverKeyConfigured: Boolean(key),
        defaultModel: 'gemini-nano-banana-3',
      });
      return;
    }

    if (url === '/api/nano-banana/generate-rig' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        if (body.consentGranted !== true) {
          sendJson(res, 400, {
            error:
              'Explicit user consent is required before uploading a portrait to the Gemini API.',
          });
          return;
        }

        const sessionKey =
          typeof body.sessionApiKey === 'string' ? body.sessionApiKey.trim() : '';
        const apiKey = sessionKey || readDotEnvKey(rootDir);
        if (!apiKey) {
          sendJson(res, 401, {
            error:
              'No Gemini API key configured. Set GEMINI_API_KEY in .env or enter a session key in the Nano Banana 3 panel.',
          });
          return;
        }

        const modelId =
          typeof body.modelId === 'string' && ALLOWED_MODELS.has(body.modelId)
            ? body.modelId
            : 'gemini-nano-banana-3';

        const imageDataUrl =
          typeof body.imageDataUrl === 'string' ? body.imageDataUrl : '';
        const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (!match) {
          sendJson(res, 400, { error: 'Invalid base64 imageDataUrl payload.' });
          return;
        }

        const mimeType = match[1];
        const base64Data = match[2];

        const requested = Array.isArray(body.portions)
          ? (body.portions.filter((p): p is PortionKey =>
              ['leftView', 'rightView', 'openMouth', 'depthMap'].includes(String(p)),
            ))
          : (['leftView', 'rightView', 'openMouth', 'depthMap'] as PortionKey[]);

        const results = await Promise.allSettled(
          requested.map(async (portion) => ({
            portion,
            dataUrl: await callGeminiImageModel({
              apiKey,
              modelId,
              mimeType,
              base64Data,
              prompt: PORTION_PROMPTS[portion],
            }),
          })),
        );

        const payload: Record<string, unknown> = {
          modelUsed: modelId,
          warnings: [] as string[],
        };
        let successCount = 0;

        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const portion = requested[i];
          if (r.status === 'fulfilled') {
            successCount++;
            payload[`${portion}DataUrl`] = r.value.dataUrl;
          } else {
            (payload.warnings as string[]).push(
              `${portion}: ${r.reason instanceof Error ? r.reason.message : 'failed'}`,
            );
          }
        }

        if (successCount === 0) {
          sendJson(res, 502, {
            error:
              (payload.warnings as string[])[0] ||
              'All Nano Banana 3 generation calls failed.',
            warnings: payload.warnings,
          });
          return;
        }

        sendJson(res, 200, payload);
      } catch (err) {
        sendJson(res, 500, {
          error: err instanceof Error ? err.message : 'Internal proxy error.',
        });
      }
      return;
    }

    sendJson(res, 404, { error: 'Unknown Nano Banana proxy endpoint.' });
  });
}

export function nanoBananaProxyPlugin(): Plugin {
  let rootDir = process.cwd();
  return {
    name: 'nano-banana-proxy',
    configResolved(config) {
      rootDir = config.root;
    },
    configureServer(server: ViteDevServer) {
      attachMiddleware(server.middlewares, rootDir);
    },
    configurePreviewServer(server: PreviewServer) {
      attachMiddleware(server.middlewares, rootDir);
    },
  };
}
