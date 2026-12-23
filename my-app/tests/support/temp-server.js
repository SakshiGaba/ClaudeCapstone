// Test helper: spawns the real API server on its own free port against a temp
// DB_PATH. Never touches the shared Playwright webServer (port 5000) or app.db.
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const SERVER_DIR = path.join(__dirname, '..', '..', 'server');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'items-e2e-'));
}

function removeTempDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function spawnServer({ dbPath }) {
  const port = await freePort();
  const child = spawn(process.execPath, ['index.js'], {
    cwd: SERVER_DIR,
    env: { ...process.env, DB_PATH: dbPath, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (d) => {
    stderr += d;
  });
  const exited = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
  return {
    port,
    baseURL: `http://localhost:${port}`,
    exited,
    stderr: () => stderr,
    async stop() {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
    },
  };
}

// Polls GET urlPath until it returns 2xx. Connection errors before listen are expected.
// Throws if the server process exits first or the timeout passes.
async function firstSuccessfulGet(server, urlPath, { timeoutMs = 15000 } = {}) {
  let exitCode;
  server.exited.then((code) => {
    exitCode = code;
  });
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (exitCode !== undefined) throw new Error(`server exited with ${exitCode}: ${server.stderr()}`);
    try {
      const res = await fetch(server.baseURL + urlPath);
      if (res.ok) return res;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`no successful response from ${urlPath} within ${timeoutMs}ms`);
}

module.exports = { makeTempDir, removeTempDir, spawnServer, firstSuccessfulGet };
