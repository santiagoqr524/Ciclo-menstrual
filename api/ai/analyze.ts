import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBody, runAnalyzeCycle, sendJson } from '../_aiHelper.js';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método no permitido' });
    return;
  }
  const body = await readJsonBody(req);
  const result = await runAnalyzeCycle(body);
  sendJson(res, result.status, result.payload);
}
