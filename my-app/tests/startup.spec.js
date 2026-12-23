// Startup gating and fail-fast (NFR-4 g, h; Q7). Each test spawns its own server
// on a free port against a temp DB. The shared webServer on port 5000 is not used.
const { test, expect } = require('@playwright/test');
const net = require('net');
const path = require('path');
const { makeTempDir, removeTempDir, spawnServer, firstSuccessfulGet } = require('./support/temp-server');

const sqlite3 = require(path.join(__dirname, '..', 'server', 'node_modules', 'sqlite3')).verbose();

const openDb = (file) =>
  new Promise((resolve, reject) => {
    const db = new sqlite3.Database(file, (err) => (err ? reject(err) : resolve(db)));
  });
const runSql = (db, sql) =>
  new Promise((resolve, reject) => db.run(sql, (err) => (err ? reject(err) : resolve())));
const closeDb = (db) => new Promise((resolve) => db.close(() => resolve()));

// Resolves true if a TCP connection to the port is ever accepted before the process exits.
// A listener that is bound early (an ungated app.listen) is seen as soon as it accepts.
async function everAccepted(port, exited) {
  let done = false;
  exited.then(() => {
    done = true;
  });
  let accepted = false;
  while (!done) {
    const ok = await new Promise((resolve) => {
      const socket = net.connect(port, '127.0.0.1');
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('error', () => resolve(false));
    });
    if (ok) accepted = true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return accepted;
}

// (g) Listen gating (NFR-4 g; Q7). An exclusive lock on the pre-migration DB makes the
// server's first DB statement fail with SQLITE_BUSY, so migration fails. node-sqlite3
// open succeeds; CREATE TABLE IF NOT EXISTS then waits out the busy timeout (about 2 s
// measured) and fails. The gated server must then exit 1 with Fatal: and must never
// accept a connection. An ungated app.listen would accept connections in that window and
// answer requests (the request itself blocks behind the lock), so this check is
// deterministic, not timing-dependent. Verified against an ungated mutant: 10 of 10 fail.
test('R15(g): a pre-migration DB locked during migration gives exit 1 with Fatal and no listener', async () => {
  const dir = makeTempDir();
  const dbPath = path.join(dir, 'pre-migration.db');
  let server;
  let locker;
  try {
    // Old schema: no category column, one existing row.
    const seed = await openDb(dbPath);
    await runSql(seed, 'CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
    await runSql(seed, "INSERT INTO items (name) VALUES ('pre-migration row')");
    await closeDb(seed);

    // Hold the exclusive lock for the whole life of the spawned server.
    locker = await openDb(dbPath);
    await runSql(locker, 'BEGIN EXCLUSIVE');

    server = await spawnServer({ dbPath });
    const accepted = await everAccepted(server.port, server.exited);
    const code = await server.exited;

    expect(code).toBe(1);
    expect(server.stderr()).toContain('Fatal:');
    expect(accepted).toBe(false);
  } finally {
    if (locker) {
      await runSql(locker, 'ROLLBACK').catch(() => {});
      await closeDb(locker);
    }
    if (server) await server.stop();
    removeTempDir(dir);
  }
});

// gap-3 (FR-8, NFR-3): the server migrates a pre-migration DB (old schema, one row).
// The first successful response returns the row with category "Uncategorized". This
// checks the backfill through the server. It is separate from R15(g), which checks the gate.
test('gap-3 (FR-8, NFR-3): a pre-migration row is returned with category Uncategorized on the first successful response', async () => {
  const dir = makeTempDir();
  const dbPath = path.join(dir, 'pre-migration.db');
  let server;
  try {
    const seed = await openDb(dbPath);
    await runSql(seed, 'CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
    await runSql(seed, "INSERT INTO items (name) VALUES ('pre-migration row')");
    await closeDb(seed);

    server = await spawnServer({ dbPath });
    const res = await firstSuccessfulGet(server, '/api/items');
    const rows = await res.json();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'pre-migration row', category: 'Uncategorized' });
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
