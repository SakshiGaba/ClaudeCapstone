import { useEffect, useMemo, useRef, useState } from 'react';

function App() {
  const [items, setItems] = useState([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [filter, setFilter] = useState('');
  const [filterLabel, setFilterLabel] = useState('');
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addError, setAddError] = useState('');
  const [itemsError, setItemsError] = useState('');
  // Latest active filter, read by refreshes that run after an await (add, delete).
  const filterRef = useRef('');
  // Sequence numbers: only the newest request of each kind may update state (Flow B step 6).
  const itemsSeq = useRef(0);
  const categoriesSeq = useRef(0);

  const loadItems = (activeFilter = filterRef.current) => {
    const seq = ++itemsSeq.current;
    const url =
      activeFilter
        ? `/api/items?category=${encodeURIComponent(activeFilter)}`
        : '/api/items';
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('items request failed');
        return r.json();
      })
      .then((data) => {
        if (seq !== itemsSeq.current) return; // a newer filter or refresh has started
        setItems(data);
        setItemsError('');
        setLoading(false);
      })
      .catch(() => {
        if (seq !== itemsSeq.current) return;
        // A failed load never shows another request's rows: clear them and show an error.
        setItems([]);
        setItemsError('Could not load items. Please try again.');
        setLoading(false);
      });
  };

  // Dropdown source is the unfiltered server list. On failure the previous list is kept (Q8).
  const loadCategories = () => {
    const seq = ++categoriesSeq.current;
    fetch('/api/categories')
      .then((r) => {
        if (!r.ok) throw new Error('categories request failed');
        return r.json();
      })
      .then((data) => {
        if (seq === categoriesSeq.current) setCategories(data);
      })
      .catch(() => {});
  };

  // ASCII-only fold, matching SQLite LOWER() (Q3). Never String.prototype.toLowerCase.
  const asciiKey = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

  const filterOptions = useMemo(() => {
    const options = categories.map((label) => ({ value: asciiKey(label), label }));
    // Union: keep the active filter selectable when no category matches it (FR-5).
    if (filter !== '' && !options.some((o) => o.value === filter)) {
      options.push({ value: filter, label: filterLabel || filter });
    }
    return options.sort((a, b) => (a.value < b.value ? -1 : a.value > b.value ? 1 : 0));
  }, [categories, filter, filterLabel]);

  useEffect(() => {
    loadItems();
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterChange = (e) => {
    const value = e.target.value;
    const option = filterOptions.find((o) => o.value === value);
    filterRef.current = value;
    setFilter(value);
    setFilterLabel(option ? option.label : '');
    loadItems(value);
  };

  const addItem = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, category }),
    });
    if (res.ok) {
      setName('');
      setCategory('');
      setAddError('');
      loadItems();
      loadCategories();
    } else {
      const data = await res.json().catch(() => ({}));
      setAddError(data.error || 'Failed to add item');
    }
  };

  const deleteItem = async (id) => {
    await fetch(`/api/items/${id}`, { method: 'DELETE' });
    loadItems();
    loadCategories();
  };

  return (
    <div className="container">
      <h1>Items</h1>
      <form onSubmit={addItem} className="add-form">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New item name"
        />
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Category (optional)"
        />
        <button type="submit">Add</button>
      </form>
      {addError && <p className="add-error">{addError}</p>}

      <div className="filter-control">
        <label htmlFor="category-filter">Filter by category:</label>
        <select id="category-filter" value={filter} onChange={handleFilterChange}>
          <option value="">All</option>
          {filterOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : itemsError ? (
        <p role="alert" className="items-error">{itemsError}</p>
      ) : items.length === 0 ? (
        filter !== '' ? (
          <p>No items in this category.</p>
        ) : (
          <p>No items yet. Add one above.</p>
        )
      ) : (
        <ul className="item-list">
          {items.map((item) => (
            <li key={item.id}>
              <span>{item.name}</span>
              <button onClick={() => deleteItem(item.id)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default App;
