import { describe, expect, it } from 'vitest';
import { auditResponse, progressFormat, withProgress, type AuditStage } from '@/lib/listing-progress';
import { comparableRange, marketConfidence } from '@/lib/listing-market';

describe('audit progress transport', () => {
  const request = (accept = progressFormat) => new Request('https://example.org', { headers: { accept } });
  it('keeps normal JSON callers and error status codes intact', async () => {
    const response = await withProgress(request('application/json'), async notify => {
      notify('analysis');
      return Response.json({ error: 'followUp' }, { status: 409 });
    });
    expect(response.status).toBe(409);
    expect(await auditResponse(response, () => { throw new Error('unexpected progress'); })).toBe(response);
  });

  it('carries server milestones, Unicode and the real final response', async () => {
    const stages: AuditStage[] = [];
    const stream = await withProgress(request(), async notify => {
      notify('photos');
      notify('analysis');
      notify('report');
      return Response.json({ title: 'شقة à Gauthier' }, { status: 201 });
    });
    expect(stream.headers.get('cache-control')).toContain('no-store');
    const response = await auditResponse(stream, stage => stages.push(stage));
    expect(stages).toEqual(['photos', 'analysis', 'report']);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ title: 'شقة à Gauthier' });
  });

  it('handles split lines and incomplete streams without returning a false success', async () => {
    const body = new ReadableStream({
      start(controller) {
        for (const text of ['{"stage":"pho','tos"}\n{"status":409,"result":{"error":"followUp"}}\n']) controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    });
    const headers = { 'content-type': progressFormat };
    const stages: AuditStage[] = [];
    expect((await auditResponse(new Response(body, { headers }), stage => stages.push(stage))).status).toBe(409);
    expect(stages).toEqual(['photos']);
    await expect(auditResponse(new Response('{"stage":"photos"}\n', { headers }), () => {})).rejects.toThrow('Incomplete');
  });

  it('returns an unavailable result on failure', async () => {
    const response = await withProgress(request(), async () => { throw new Error('private'); });
    const result = await auditResponse(response, () => {});
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: 'unavailable' });
  });
});

describe('market comparison labels', () => {
  it('does not mistake mixed or citywide observations for comparable listings', () => {
    const local = comparableRange({ areaId: 'gauthier', bedrooms: 1 })!;
    expect(marketConfidence(local)).toBe('moderate');
    expect(marketConfidence({ ...local, bedrooms: 2 })).toBe('indicative');
    expect(marketConfidence({ ...local, local: false, count: 96 })).toBe('indicative');
    expect(marketConfidence(null)).toBe('indicative');
    expect(marketConfidence({ ...local, count: 40, sameSizeCount: 32 })).toBe('high');
  });
});
