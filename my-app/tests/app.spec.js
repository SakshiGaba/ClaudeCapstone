const { test, expect } = require('@playwright/test');

test('homepage loads with heading', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Items');
});

test('can add a new item', async ({ page }) => {
  await page.goto('/');
  const uniqueName = `Test Item ${Date.now()}`;

  await page.fill('input[placeholder="New item name"]', uniqueName);
  await page.click('button:has-text("Add")');

  await expect(page.locator('.item-list')).toContainText(uniqueName);
});

test('can delete an item', async ({ page }) => {
  await page.goto('/');
  const uniqueName = `Delete Me ${Date.now()}`;

  await page.fill('input[placeholder="New item name"]', uniqueName);
  await page.click('button:has-text("Add")');
  await expect(page.locator('.item-list')).toContainText(uniqueName);

  const row = page.locator('li', { hasText: uniqueName });
  await row.locator('button:has-text("Delete")').click();

  await expect(page.locator('.item-list')).not.toContainText(uniqueName);
});

const unique = (label) => `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// T8: add item with an explicit category, and add item with category omitted/blank/whitespace-only
test('adding an item with an explicit category stores it as-is', async ({ page, request }) => {
  await page.goto('/');
  const name = unique('T8-Explicit-Name');
  const category = unique('T8-Explicit-Cat');

  await page.fill('input[placeholder="New item name"]', name);
  await page.fill('input[placeholder="Category (optional)"]', category);
  await page.click('button:has-text("Add")');

  await expect(page.locator('li', { hasText: name })).toBeVisible();

  const res = await request.get(`/api/items?category=${encodeURIComponent(category)}`);
  const data = await res.json();
  expect(data.find((item) => item.name === name)?.category).toBe(category);
});

test('adding an item with category omitted, blank, or whitespace-only defaults to Uncategorized', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const omittedName = unique('T8-Omitted-Name');
  const blankName = unique('T8-Blank-Name');
  const whitespaceName = unique('T8-Whitespace-Name');

  // omitted category (field left untouched)
  await page.fill('input[placeholder="New item name"]', omittedName);
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: omittedName })).toBeVisible();

  // blank category
  await page.fill('input[placeholder="New item name"]', blankName);
  await page.fill('input[placeholder="Category (optional)"]', '');
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: blankName })).toBeVisible();

  // whitespace-only category
  await page.fill('input[placeholder="New item name"]', whitespaceName);
  await page.fill('input[placeholder="Category (optional)"]', '   ');
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: whitespaceName })).toBeVisible();

  const res = await request.get('/api/items?category=Uncategorized');
  const data = await res.json();
  const names = data.map((item) => item.name);
  expect(names).toContain(omittedName);
  expect(names).toContain(blankName);
  expect(names).toContain(whitespaceName);
});

// T9: filter list by category, and filter to a category with zero items
test('filtering by category shows only matching items', async ({ page }) => {
  await page.goto('/');
  const nameA = unique('T9-ItemA');
  const nameB = unique('T9-ItemB');
  const catA = unique('T9-CatA');
  const catB = unique('T9-CatB');

  await page.fill('input[placeholder="New item name"]', nameA);
  await page.fill('input[placeholder="Category (optional)"]', catA);
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: nameA })).toBeVisible();

  await page.fill('input[placeholder="New item name"]', nameB);
  await page.fill('input[placeholder="Category (optional)"]', catB);
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: nameB })).toBeVisible();

  await page.selectOption('#category-filter', catA);
  await expect(page.locator('li', { hasText: nameA })).toBeVisible();
  await expect(page.locator('li', { hasText: nameB })).not.toBeVisible();
});

test('filtering to a category with zero matching items shows the empty-state message', async ({ page }) => {
  await page.goto('/');
  const name = unique('T9-EmptyItem');
  const category = unique('T9-EmptyCat');

  await page.fill('input[placeholder="New item name"]', name);
  await page.fill('input[placeholder="Category (optional)"]', category);
  await page.click('button:has-text("Add")');

  await page.selectOption('#category-filter', category);
  await expect(page.locator('li', { hasText: name })).toBeVisible();

  await page.locator('li', { hasText: name }).locator('button:has-text("Delete")').click();

  await expect(page.getByText('No items in this category.')).toBeVisible();
  await expect(page.locator('.item-list')).toHaveCount(0);
});

// T10: deleting the last item in an active filtered view
test('deleting the last item in an active filtered view keeps the filter and shows the empty state', async ({
  page,
}) => {
  await page.goto('/');
  const name = unique('T10-Item');
  const category = unique('T10-Cat');

  await page.fill('input[placeholder="New item name"]', name);
  await page.fill('input[placeholder="Category (optional)"]', category);
  await page.click('button:has-text("Add")');

  await page.selectOption('#category-filter', category);
  await expect(page.locator('li', { hasText: name })).toBeVisible();

  await page.locator('li', { hasText: name }).locator('button:has-text("Delete")').click();

  await expect(page.getByText('No items in this category.')).toBeVisible();
  // The option value is the ASCII-lowercased key (R7); the label is the display spelling.
  await expect(page.locator('#category-filter')).toHaveValue(category.toLowerCase());
});

// T11: invalid-input specs
test('a category over 50 characters is rejected with 400', async ({ request }) => {
  const longCategory = 'x'.repeat(51);
  const res = await request.post('/api/items', {
    data: { name: unique('T11-Long'), category: longCategory },
  });
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(body.error).toMatch(/50 characters/i);
});

test('a whitespace-only category succeeds and defaults to Uncategorized (not a 400)', async ({ request }) => {
  const res = await request.post('/api/items', {
    data: { name: unique('T11-Whitespace'), category: '   ' },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  expect(body.category).toBe('Uncategorized');
});

test('a non-string category in the POST body is rejected with 400, not a 500', async ({ request }) => {
  const res = await request.post('/api/items', {
    data: { name: unique('T11-NonStringCat'), category: 123 },
  });
  expect(res.status()).toBe(400);
});

test('a non-string name in the POST body is rejected with 400, not a 500', async ({ request }) => {
  const res = await request.post('/api/items', {
    data: { name: 123, category: unique('T11-NonStringName') },
  });
  expect(res.status()).toBe(400);
});

test('a repeated category query param (array) on GET is rejected with 400, not a 500', async ({ request }) => {
  const res = await request.get('/api/items?category=A&category=B');
  expect(res.status()).toBe(400);
});

// Stage 7 (Verification) traceability gaps: FR-2, FR-4, FR-8/NFR-3 had no
// direct test coverage despite being implemented. Added here as Test
// Evidence ahead of the PR.

// FR-2: category matching is case-insensitive for filtering.
test('filtering by category matches case-insensitively', async ({ page }) => {
  await page.goto('/');
  const name = unique('FR2-Item');
  const category = `FR2-Cat-${Date.now()}-Mixed`;

  await page.fill('input[placeholder="New item name"]', name);
  await page.fill('input[placeholder="Category (optional)"]', category);
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: name })).toBeVisible();

  const res = await page.request.get(`/api/items?category=${encodeURIComponent(category.toUpperCase())}`);
  const data = await res.json();
  expect(data.find((item) => item.name === name)?.category).toBe(category);
});

// FR-4: a new item matching the currently active filter appears live,
// without a manual reload, once added.
test('adding an item that matches the active filter appears without a manual reload', async ({ page }) => {
  await page.goto('/');
  const firstName = unique('FR4-First');
  const secondName = unique('FR4-Second');
  const category = unique('FR4-Cat');

  await page.fill('input[placeholder="New item name"]', firstName);
  await page.fill('input[placeholder="Category (optional)"]', category);
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: firstName })).toBeVisible();

  await page.selectOption('#category-filter', category);
  await expect(page.locator('li', { hasText: firstName })).toBeVisible();

  // Filter stays active while a second matching item is added.
  await page.fill('input[placeholder="New item name"]', secondName);
  await page.fill('input[placeholder="Category (optional)"]', category);
  await page.click('button:has-text("Add")');

  await expect(page.locator('li', { hasText: secondName })).toBeVisible();
  // The option value is the ASCII-lowercased key (R7); the label is the display spelling.
  await expect(page.locator('#category-filter')).toHaveValue(category.toLowerCase());
});

// FR-8/NFR-3: a row lacking an explicit category (as any row created before
// this feature shipped would be) is backfilled to "Uncategorized" by the
// column's DEFAULT constraint, not application code — inserted directly
// against SQLite to bypass the API's own explicit category assignment.
test('a pre-existing row without an explicit category is backfilled to Uncategorized', async ({ request }) => {
  const sqlite3 = require(require('path').join(__dirname, '..', 'server', 'node_modules', 'sqlite3')).verbose();
  const dbPath = require('path').join(__dirname, '..', 'server', 'db', 'app.db');
  const name = unique('FR8-PreExisting');

  await new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath);
    db.run('INSERT INTO items (name) VALUES (?)', [name], (err) => {
      db.close();
      err ? reject(err) : resolve();
    });
  });

  const res = await request.get('/api/items?category=Uncategorized');
  const data = await res.json();
  expect(data.find((item) => item.name === name)?.category).toBe('Uncategorized');
});

// R10: case-variant dropdown. One option per case-insensitive group, labeled with
// the newest spelling, and selecting it filters every variant (NFR-4 case-variant, FR-2).
test('R10: case-variant categories show one dropdown option labeled with the newest spelling', async ({
  page,
  request,
}) => {
  const base = unique('R10Work');
  const lower = base.toLowerCase();
  const upper = base.toUpperCase();
  const nameA = unique('R10-A');
  const nameB = unique('R10-B');
  const nameC = unique('R10-C');

  // Seed: Mixed-case first, then lowercase (newest).
  await request.post('/api/items', { data: { name: nameA, category: base } });
  await request.post('/api/items', { data: { name: nameB, category: lower } });

  await page.goto('/');
  const option = page.locator(`#category-filter option[value="${lower}"]`);
  await expect(option).toHaveCount(1);
  await expect(option).toHaveText(lower);

  await page.selectOption('#category-filter', lower);
  await expect(page.locator('li', { hasText: nameA })).toBeVisible();
  await expect(page.locator('li', { hasText: nameB })).toBeVisible();

  // Adding an uppercase variant while the filter is active relabels the option
  // to the newest spelling; the selection still filters all three rows.
  await page.fill('input[placeholder="New item name"]', nameC);
  await page.fill('input[placeholder="Category (optional)"]', upper);
  await page.click('button:has-text("Add")');
  await expect(page.locator('li', { hasText: nameC })).toBeVisible();

  await expect(option).toHaveCount(1);
  await expect(option).toHaveText(upper);
  await expect(page.locator('#category-filter')).toHaveValue(lower);
  await expect(page.locator('li', { hasText: nameA })).toBeVisible();
  await expect(page.locator('li', { hasText: nameB })).toBeVisible();
  await expect(page.locator('li', { hasText: nameC })).toBeVisible();
});

// R11: All sentinel and union behavior (NFR-4 c, d, e; FR-5; Q4).
test('R11(c): a zero-item selected category stays in the dropdown after delete under the filter', async ({ page }) => {
  await page.goto('/');
  const name = unique('R11c-Item');
  const category = unique('R11c-Cat');

  await page.fill('input[placeholder="New item name"]', name);
  await page.fill('input[placeholder="Category (optional)"]', category);
  await page.click('button:has-text("Add")');

  await page.selectOption('#category-filter', category);
  await expect(page.locator('li', { hasText: name })).toBeVisible();

  await page.locator('li', { hasText: name }).locator('button:has-text("Delete")').click();

  await expect(page.getByText('No items in this category.')).toBeVisible();
  // The category has no items left, but the union entry keeps it selectable.
  const option = page.locator(`#category-filter option[value="${category.toLowerCase()}"]`);
  await expect(option).toHaveCount(1);
  await expect(option).toHaveText(category);
  await expect(page.locator('#category-filter')).toHaveValue(category.toLowerCase());
});

test('R11(d): a category literally named All is selectable and filters correctly', async ({ page, request }) => {
  const allName = unique('R11d-AllItem');
  const otherName = unique('R11d-OtherItem');
  await request.post('/api/items', { data: { name: allName, category: 'All' } });
  await request.post('/api/items', { data: { name: otherName, category: unique('R11d-Cat') } });

  await page.goto('/');
  // The category option has key "all"; the sentinel has value "" and is a different option.
  await expect(page.locator('#category-filter option[value="all"]')).toHaveText('All');
  await page.selectOption('#category-filter', { value: 'all' });
  await expect(page.locator('li', { hasText: allName })).toBeVisible();
  await expect(page.locator('li', { hasText: otherName })).toHaveCount(0);

  // Selecting the sentinel shows everything again.
  await page.selectOption('#category-filter', { value: '' });
  await expect(page.locator('li', { hasText: allName })).toBeVisible();
  await expect(page.locator('li', { hasText: otherName })).toBeVisible();
});

test('R11(e): the All option has value "" and shows all items', async ({ page, request }) => {
  const nameA = unique('R11e-A');
  const nameB = unique('R11e-B');
  await request.post('/api/items', { data: { name: nameA, category: unique('R11e-CatA') } });
  await request.post('/api/items', { data: { name: nameB, category: unique('R11e-CatB') } });

  await page.goto('/');
  const all = page.locator('#category-filter option[value=""]');
  await expect(all).toHaveCount(1);
  await expect(all).toHaveText('All');

  await page.selectOption('#category-filter', { value: '' });
  await expect(page.locator('li', { hasText: nameA })).toBeVisible();
  await expect(page.locator('li', { hasText: nameB })).toBeVisible();
});

// R12: GET /api/categories contract (NFR-4 b; FR-2; Q1, Q2).
test('R12: GET /api/categories returns one newest-spelling entry per group, sorted by LOWER, ignoring ?category', async ({
  request,
}) => {
  const base = unique('R12Fruit');
  const lower = base.toLowerCase();
  const otherCat = unique('R12Tools');
  // Mixed-case first, then lowercase: the lowercase spelling is the newest (highest id).
  await request.post('/api/items', { data: { name: unique('R12-1'), category: base } });
  await request.post('/api/items', { data: { name: unique('R12-2'), category: lower } });
  await request.post('/api/items', { data: { name: unique('R12-3'), category: otherCat } });

  const res = await request.get('/api/categories');
  expect(res.status()).toBe(200);
  const list = await res.json();
  expect(Array.isArray(list)).toBe(true);
  expect(list.every((s) => typeof s === 'string')).toBe(true);

  const key = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());
  // One entry per case-insensitive group, labeled with the newest spelling.
  expect(list.filter((s) => key(s) === lower)).toEqual([lower]);
  expect(list.filter((s) => key(s) === key(otherCat))).toEqual([otherCat]);

  // Sorted by LOWER (the server's ORDER BY LOWER(category)).
  const keys = list.map(key);
  expect(keys).toEqual([...keys].sort());

  // Unaffected by a category query param. Other specs write to the shared DB
  // concurrently, so compare only this test's groups; the full list can change
  // between requests.
  const ours = (arr) => arr.filter((s) => key(s) === lower || key(s) === key(otherCat));
  const withParam = await request.get(`/api/categories?category=${encodeURIComponent(lower)}`);
  expect(ours(await withParam.json())).toEqual(ours(list));
  const noMatch = await request.get('/api/categories?category=no-such-category-r12');
  expect(ours(await noMatch.json())).toEqual(ours(list));
});

// R13: query trim and blank mapping (NFR-4 a, i; FR-3; Q5).
test('R13: GET /api/items trims the category query and maps blank to Uncategorized', async ({ request }) => {
  const category = unique('R13Work');
  const name = unique('R13-Item');
  const blankName = unique('R13-Blank');
  await request.post('/api/items', { data: { name, category } });
  await request.post('/api/items', { data: { name: blankName } }); // no category: Uncategorized

  // A padded query matches the trimmed category's rows.
  const padded = await request.get(`/api/items?category=${encodeURIComponent(`  ${category}  `)}`);
  expect(padded.status()).toBe(200);
  const paddedRows = await padded.json();
  expect(paddedRows.map((r) => r.name)).toContain(name);
  expect(paddedRows.every((r) => r.category.toLowerCase() === category.toLowerCase())).toBe(true);

  // A blank or whitespace-only query maps to the Uncategorized rows, not an empty list.
  for (const q of ['', '%20%20']) {
    const res = await request.get(`/api/items?category=${q}`);
    expect(res.status()).toBe(200);
    const rows = await res.json();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.category.toLowerCase() === 'uncategorized')).toBe(true);
    expect(rows.map((r) => r.name)).toContain(blankName);
  }
});

// R14: code-point length limit (NFR-4 f; FR-7; Q6). 50 emoji are 100 UTF-16 units but 50 code points.
// Runs against its own server on a temp DB (DB_PATH), not the shared webServer or app.db.
test('R14: a 50-emoji category is accepted (201) and a 51-emoji category is rejected (400)', async () => {
  const { makeTempDir, removeTempDir, spawnServer, firstSuccessfulGet } = require('./support/temp-server');
  const path = require('path');
  const dir = makeTempDir();
  const server = await spawnServer({ dbPath: path.join(dir, 'r14.db') });
  try {
    await firstSuccessfulGet(server, '/api/health');
    const post = (body) =>
      fetch(`${server.baseURL}/api/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

    const fifty = '\u{1F600}'.repeat(50);
    const fiftyOne = '\u{1F600}'.repeat(51);

    const ok = await post({ name: unique('R14-50'), category: fifty });
    expect(ok.status).toBe(201);
    expect((await ok.json()).category).toBe(fifty);

    const tooLong = await post({ name: unique('R14-51'), category: fiftyOne });
    expect(tooLong.status).toBe(400);
    expect((await tooLong.json()).error).toMatch(/50 characters/i);
  } finally {
    await server.stop();
    removeTempDir(dir);
  }
});

// MF-1: a failed GET /api/items shows an explicit error. It must not blank the
// page, show the empty-state text, or keep rows from another filter. The API is
// stubbed with page.route, so these tests write nothing to the DB.
const jsonRoute = (status, body) => (route) =>
  route.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

test('MF-1(a): a 500 from GET /api/items on initial load shows an error, not the empty state', async ({ page }) => {
  await page.route((url) => url.pathname === '/api/items', jsonRoute(500, { error: 'Internal server error' }));
  await page.route((url) => url.pathname === '/api/categories', jsonRoute(200, ['Work']));

  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText('Could not load items. Please try again.');
  await expect(page.locator('h1')).toHaveText('Items');
  await expect(page.locator('#category-filter')).toBeVisible();
  await expect(page.getByText('No items in this category.')).toHaveCount(0);
  await expect(page.getByText('No items yet. Add one above.')).toHaveCount(0);
});

test('MF-1(b): a 500 after a filter change clears the earlier filter rows and shows an error', async ({ page }) => {
  const homeRow = [{ id: 1, name: 'MF1-stub-home', category: 'Home' }];
  await page.route((url) => url.pathname === '/api/categories', jsonRoute(200, ['Home', 'Work']));
  await page.route((url) => url.pathname === '/api/items' && !url.searchParams.has('category'), jsonRoute(200, homeRow));
  await page.route((url) => url.pathname === '/api/items' && url.searchParams.get('category') === 'home', jsonRoute(200, homeRow));
  await page.route((url) => url.pathname === '/api/items' && url.searchParams.get('category') === 'work', jsonRoute(500, { error: 'Internal server error' }));

  await page.goto('/');
  await page.selectOption('#category-filter', { value: 'home' });
  await expect(page.locator('li', { hasText: 'MF1-stub-home' })).toBeVisible();

  await page.selectOption('#category-filter', { value: 'work' });
  await expect(page.getByRole('alert')).toHaveText('Could not load items. Please try again.');
  await expect(page.locator('li', { hasText: 'MF1-stub-home' })).toHaveCount(0);
  await expect(page.locator('#category-filter')).toHaveValue('work');
});
