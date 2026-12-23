// Startup gating and fail-fast (NFR-4 g, h; Q7). Each test spawns its own server
// on a free port against a temp DB. The shared webServer on port 5000 is not used.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { makeTempDir, removeTempDir, spawnServer, firstSuccessfulGet } = require('./support/temp-server');

const sqlite3 = require(path.join(__dirname, '..', 'server', 'node_modules', 'sqlite3')).verbose();

// (g) Listen gating, weaker deterministic form (Q5 accepted): the first successful
// response from a server started on a pre-migration DB includes category on every row.
test('R15(g): the first successful response on a pre-migration DB includes category on every row', async () => {
  const dir = makeTempDir();
  const dbPath = path.join(dir, 'pre-migration.db');
  let server;
  try {
    // Old schema: no category column, one existing row.
    await new Promise((resolve, reject) => {
      const db = new sqlite3.Database(dbPath, (openErr) => {
        if (openErr) return reject(openErr);
        db.serialize(() => {
          db.run('CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
          db.run("INSERT INTO items (name) VALUES ('pre-migration row')", (err) => {
            db.close();
            if (err) return reject(err);
            resolve();
          });
        });
      });
    });

    server = await spawnServer({ dbPath });
    const res = await firstSuccessfulGet(server, '/api/items');
    const rows = await res.json();
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('pre-migration row');
    expect(rows[0].category).toBe('Uncategorized');
  } finally {
    if (server) await server.stop();
    removeTempDir(dir);
  }
});

// (h) Fail-fast: a DB_PATH whose parent directory does not exist makes the open fail.
// The process must exit 1 and print Fatal: on stderr.
test('R15(h): a DB_PATH with a missing parent directory exits 1 and prints Fatal on stderr', async () => {
  const dir = makeTempDir();
  let server;
  try {
    server = await spawnServer({ dbPath: path.join(dir, 'no-such-dir', 'app.db') });
    const code = await server.exited;
    expect(code).toBe(1);
    expect(server.stderr()).toContain('Fatal:');
  } finally {
    if (server) await server.stop();
    removeTempDir(dir);
  }
});
