const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Opens the DB, then runs migrations. The server only starts listening from
// onMigrated (below), so no request can be served before migration completes.
// DB_PATH is a test-only override (startup tests use a temp DB). The shared
// Playwright webServer does not set it, so the default path is used.
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'db', 'app.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Fatal: failed to open database:', err.message);
    process.exit(1);
  }
  runMigrations(onMigrated);
});

// Single completion point: every step reports through done(err) and done is
// called exactly once. done(err) must be the only path to app.listen.
function ensureCategoryIndex(done) {
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_items_category_lower ON items (LOWER(category))',
    (err) => {
      if (err) return done(new Error('failed to create category index: ' + err.message));
      done(null);
    }
  );
}

function runMigrations(done) {
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL
    )`, (err) => {
      if (err) return done(new Error('failed to create items table: ' + err.message));

      db.all('PRAGMA table_info(items)', [], (err, columns) => {
        if (err) return done(new Error('failed to read items table schema: ' + err.message));
        const hasCategory = columns.some((col) => col.name === 'category');
        if (hasCategory) return ensureCategoryIndex(done);

        db.run(
          `ALTER TABLE items ADD COLUMN category TEXT NOT NULL DEFAULT 'Uncategorized'`,
          (err) => {
            if (err) return done(new Error('failed to add category column: ' + err.message));
            ensureCategoryIndex(done);
          }
        );
      });
    });
  });
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Get all items, optionally filtered by category
app.get('/api/items', (req, res) => {
  const { category } = req.query;
  if (category !== undefined && typeof category !== 'string') {
    return res.status(400).json({ error: 'Category must be a single string value' });
  }
  // Trim the filter (Q5). A blank filter matches the Uncategorized rows, the same
  // value POST stores for a blank category, rather than returning an empty list.
  const filterCategory = category !== undefined
    ? (category.trim() === '' ? 'Uncategorized' : category.trim())
    : undefined;
  const sql = filterCategory !== undefined
    ? 'SELECT * FROM items WHERE LOWER(category) = LOWER(?) ORDER BY id DESC'
    : 'SELECT * FROM items ORDER BY id DESC';
  const params = filterCategory !== undefined ? [filterCategory] : [];
  db.all(sql, params, (err, rows) => {
    if (err) {
      console.error('GET /api/items failed:', err.message);
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(rows);
  });
});

// Distinct categories for the filter dropdown. Unfiltered and read-only: any
// query params are ignored. One entry per ASCII-case-insensitive group, labeled
// with the spelling of the newest (highest-id) item in that group (Q1, Q2).
app.get('/api/categories', (req, res) => {
  const sql = `SELECT i.category
    FROM items i
    JOIN (SELECT MAX(id) AS max_id FROM items GROUP BY LOWER(category)) m
      ON i.id = m.max_id
    ORDER BY LOWER(i.category)`;
  db.all(sql, [], (err, rows) => {
    if (err) {
      console.error('GET /api/categories failed:', err.message);
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(rows.map((row) => row.category));
  });
});

// Add a new item
app.post('/api/items', (req, res) => {
  const { name, category } = req.body;
  if (typeof name !== 'string') {
    return res.status(400).json({ error: 'Name is required' });
  }
  if (category !== undefined && typeof category !== 'string') {
    return res.status(400).json({ error: 'Category must be a string' });
  }
  if (!name.trim()) {
    return res.status(400).json({ error: 'Name is required' });
  }
  const trimmedCategory = category !== undefined ? category.trim() : '';
  // Count code points, not UTF-16 units, so emoji count as one character (FR-7, Q6).
  if ([...trimmedCategory].length > 50) {
    return res.status(400).json({ error: 'Category must be 50 characters or fewer' });
  }
  const finalCategory = trimmedCategory === '' ? 'Uncategorized' : trimmedCategory;
  db.run(
    'INSERT INTO items (name, category) VALUES (?, ?)',
    [name.trim(), finalCategory],
    function (err) {
      if (err) {
        console.error('POST /api/items failed:', err.message);
        return res.status(500).json({ error: 'Internal server error' });
      }
      res.status(201).json({ id: this.lastID, name: name.trim(), category: finalCategory });
    }
  );
});

// Delete an item
app.delete('/api/items/:id', (req, res) => {
  db.run('DELETE FROM items WHERE id = ?', [req.params.id], function (err) {
    if (err) {
      console.error('DELETE /api/items/:id failed:', err.message);
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json({ deleted: this.changes });
  });
});

// Malformed JSON bodies are thrown by express.json() as a SyntaxError before
// reaching any route handler; without this, Express's default error handler
// returns an HTML page including the stack trace when NODE_ENV isn't 'production'.
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ error: 'Invalid JSON in request body' });
  }
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5000;

function onMigrated(err) {
  if (err) {
    console.error('Fatal:', err.message);
    process.exit(1);
  }
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}
