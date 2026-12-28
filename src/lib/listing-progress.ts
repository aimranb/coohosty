// JSON remains available to existing callers. Only the audit form opts into progress events.
export const progressFormat = 'application/x-ndjson';
export type AuditStage = 'reading' | 'photos' | 'analysis' | 'report';
export type Progress = (stage: AuditStage) => void;
export type ProgressOrder = { id: string; key: string; number: string; amount: number };

export function withProgress(request: Request, run: (notify: Progress) => Promise<Response>, order?: ProgressOrder): Promise<Response> {
  if (request.headers.get('accept') !== progressFormat) return run(() => {});
  const encoder = new TextEncoder();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => {
        if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      };
      try {
        // La commande part tout de suite : si le téléphone se met en veille, le propriétaire retrouve son résultat.
        if (order) send({ order });
        const response = await run(stage => send({ stage }));
        send({ status: response.status, result: await response.json() });
      } catch {
        send({ status: 503, result: { error: 'unavailable' } });
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() { cancelled = true; },
  });
  return Promise.resolve(new Response(body, {
    headers: { 'Content-Type': progressFormat, 'Cache-Control': 'private, no-store, no-transform', 'X-Accel-Buffering': 'no' },
  }));
}

export async function auditResponse(response: Response, onProgress: Progress, onOrder?: (order: ProgressOrder) => void): Promise<Response> {
  if (!response.headers.get('content-type')?.startsWith(progressFormat)) return response;
  if (!response.body) throw new Error('Missing audit stream');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (buffer + value).split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line);
        if (event.result && Number.isInteger(event.status)) return Response.json(event.result, { status: event.status });
        if (event.order) onOrder?.(event.order);
        if (event.stage) onProgress(event.stage);
      }
    }
  } finally {
    reader.releaseLock();
  }
  throw new Error('Incomplete audit stream');
}
