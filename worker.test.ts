import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.ts';
import type { WorkerEnv } from './worker.ts';

function createMockEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    ASSETS: {
      async fetch(req: Request) {
        return new Response(`STATIC:${new URL(req.url).pathname}`, { status: 200 });
      },
    },
    ...overrides,
  };
}

test('Cloudflare worker reports native AI binding capability on GET /api/image-provider', async () => {
  const env = createMockEnv({
    AI: {
      async run() {
        return { image: 'abc' };
      },
    },
  });

  const res = await worker.fetch(new Request('https://example.workers.dev/api/image-provider'), env);
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    cloudflareConfigured: boolean;
    cloudflareModel: string;
    defaultProvider: string;
  };
  assert.equal(data.cloudflareConfigured, true);
  assert.equal(data.cloudflareModel, '@cf/black-forest-labs/flux-2-klein-4b');
  assert.equal(data.defaultProvider, 'cloudflare');
});

test('Cloudflare worker validates invalid payloads on /api/analyze and /api/render-image', async () => {
  const env = createMockEnv();

  const resAnalyze = await worker.fetch(
    new Request('https://example.workers.dev/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaseImages: [], flowerImages: [] }),
    }),
    env
  );
  assert.equal(resAnalyze.status, 400);

  const resRender = await worker.fetch(
    new Request('https://example.workers.dev/api/render-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaseImages: [], flowerImages: [] }),
    }),
    env
  );
  assert.equal(resRender.status, 400);
});

test('Cloudflare worker routes unknown /api/* to 404 and serves SPA via ASSETS binding', async () => {
  const env = createMockEnv();

  const res404 = await worker.fetch(new Request('https://example.workers.dev/api/unknown'), env);
  assert.equal(res404.status, 404);

  const resSpa = await worker.fetch(new Request('https://example.workers.dev/'), env);
  assert.equal(resSpa.status, 200);
  assert.equal(await resSpa.text(), 'STATIC:/');
});
