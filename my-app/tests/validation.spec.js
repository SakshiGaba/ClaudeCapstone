// Stage 7 gap tests for validation (FR-1, FR-7). Each test spawns its own server on
// a free port against a temp DB, so nothing writes to the shared webServer or app.db.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { makeTempDir, removeTempDir, spawnServer, firstSuccessfulGet } = require('./support/temp-server');

async function withTempServer(fn) {
  const dir = makeTempDir();
  const server = await spawnServer({ dbPath: path.join(dir, 'validation.db') });
  try {
    await firstSuccessfulGet(server, '/api/health');
    await fn(server.baseURL);
  } finally {
    await server.stop();
    removeTempDir(dir);
  }
}

const post = (base, body) =>
  fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

// gap-1 (FR-1): a padded, non-blank category is stored and returned trimmed, and a
// filter by the trimmed value finds the row.
test('gap-1 (FR-1): a padded non-blank category is stored trimmed and filters by the trimmed value', async () => {
  await withTempServer(async (base) => {
    const res = await post(base, { name: 'gap1-item', category: '   Work   ' });
    expect(res.status).toBe(201);
    expect((await res.json()).category).toBe('Work');

    const rows = await (await fetch(`${base}/api/items?category=${encodeURIComponent('Work')}`)).json();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'gap1-item', category: 'Work' });
  });
});

// gap-2 (FR-7): the length limit counts code points after trimming. 50 emoji with
// padding is accepted and stored trimmed; 51 emoji with padding is rejected.
test('gap-2 (FR-7): 50 code points with padding is accepted and stored trimmed; 51 is rejected', async () => {
  await withTempServer(async (base) => {
    const fifty = '\u{1F600}'.repeat(50);
    const fiftyOne = '\u{1F600}'.repeat(51);

    const ok = await post(base, { name: 'gap2-fifty', category: `   ${fifty}   ` });
    expect(ok.status).toBe(201);
    expect((await ok.json()).category).toBe(fifty);

    const tooLong = await post(base, { name: 'gap2-fifty-one', category: `   ${fiftyOne}   ` });
    expect(tooLong.status).toBe(400);
    expect((await tooLong.json()).error).toMatch(/50 characters/i);
  });
});
