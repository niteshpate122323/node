// Editable "Describe..." fields:
//  - auto-grow to fit typed content
//  - persist text in localStorage so notes survive a refresh

// Storage namespace: every key is scoped to the active workspace so two
// workspaces can never read or overwrite each other's board. Falls back to
// the original global prefix when node/ is opened without the workspace layer.
const NS = window.OpStore
  ? (suffix) => window.OpStore.ns(suffix)
  : (suffix) => 'sales-conversion:' + suffix;

(function () {
  const STORAGE_PREFIX = NS('');

  const fields = document.querySelectorAll('textarea.describe');

  function autoGrow(field) {
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
  }

  fields.forEach((field) => {
    // Restore saved text ('' is a real saved value — it means "blanked out")
    const key = STORAGE_PREFIX + field.dataset.key;
    const saved = localStorage.getItem(key);
    if (saved !== null) field.value = saved;
    autoGrow(field);

    // Grow while typing + save
    field.addEventListener('input', () => {
      autoGrow(field);
      if (field.value) {
        localStorage.setItem(key, field.value);
      } else {
        localStorage.removeItem(key);
      }
    });
  });
})();

// Inline editing for all static text (title, card headings, sub-labels,
// column labels): click to edit, Enter or click-away commits, persisted
// in localStorage.

(function () {
  const STORAGE_PREFIX = NS('text:');

  const editableSelector = 'h1.page-title, .card-titles h2, .card-sub, .label, .node-cat';

  // Stable storage ids: elements with data-edit-key use it; the rest keep
  // their legacy positional index so already-saved text stays mapped.
  let autoIdx = 0;

  function makeEditable(el, id) {
    const key = STORAGE_PREFIX + id;

    // Restore saved text
    const saved = localStorage.getItem(key);
    if (saved !== null) el.textContent = saved;

    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'false');

    const commit = () => localStorage.setItem(key, el.innerText);

    el.addEventListener('input', commit);
    el.addEventListener('blur', commit);

    // single-line fields: Enter finishes the edit instead of adding a break
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.blur();
      }
    });

    // paste as plain text only (keep the dark monospace styling intact)
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, text.replace(/\s+/g, ' ').trim());
    });
  }

  document.querySelectorAll(editableSelector).forEach((el) => {
    makeEditable(el, el.dataset.editKey != null ? el.dataset.editKey : autoIdx++);
  });

  // expose for nodes created at runtime
  window.initEditable = makeEditable;
})();

// Apps zone under TOOLS:
//  - dotted border, small boxes, centered + button
//  - user can add unlimited apps, each with their own image (auto-resized)
//  - hover a box to remove it, everything persisted in localStorage

(function () {
  const STORAGE_KEY = NS('apps');

  // Demo toolchain shown on a fresh profile — replaced as soon as the user
  // adds their own apps. Stored as letter tiles (no image) to keep storage light.
  const DEMO_APPS = [
    'VS Code', 'Git', 'Docker', 'GitHub',
    'Jira', 'Postman', 'Figma', 'Node.js'
  ];

  const list = document.getElementById('appsList');
  const imgInput = document.getElementById('appImgInput');
  if (!list || !imgInput) return;

  // The demo toolchain only appears on a board that has never been opened.
  // A workspace explicitly seeded with "[]" (a blank one) starts empty.
  let apps = [];
  const storedApps = localStorage.getItem(STORAGE_KEY);
  if (storedApps === null) {
    apps = DEMO_APPS.map((name) => ({ name, img: '' }));
  } else {
    try { apps = JSON.parse(storedApps) || []; } catch { apps = []; }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(apps));
    } catch {
      // storage full — drop the newest image and keep the name
      apps.pop();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(apps));
    }
  }

  // Resize the picked image to a small square thumbnail so localStorage
  // stays light no matter how big the original file was
  function downscale(file, cb) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const SIZE = 96;
        const canvas = document.createElement('canvas');
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        // cover-fit: crop the center square, then scale down
        const s = Math.min(img.width, img.height);
        const sx = (img.width - s) / 2;
        const sy = (img.height - s) / 2;
        ctx.drawImage(img, sx, sy, s, s, 0, 0, SIZE, SIZE);
        cb(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // picking an image adds the app right away (file name becomes the label)
  imgInput.addEventListener('change', () => {
    const file = imgInput.files[0];
    if (!file) return;
    downscale(file, (dataUrl) => {
      apps.push({
        name: file.name.replace(/\.[^.]+$/, ''),
        img: dataUrl
      });
      save();
      render();
      imgInput.value = ''; // allow re-picking the same file later
    });
  });

  function makeIconEl(app, index) {
    const el = document.createElement('span');
    el.className = 'app-icon';
    el.title = app.name;

    if (app.img) {
      const img = document.createElement('img');
      img.src = app.img;
      img.alt = app.name;
      el.appendChild(img);
    } else {
      el.textContent = (app.name.trim()[0] || '?').toUpperCase();
    }

    const removeBtn = document.createElement('button');
    removeBtn.className = 'app-remove';
    removeBtn.textContent = '\u00d7';
    removeBtn.title = 'Remove ' + app.name;
    removeBtn.addEventListener('click', () => {
      apps.splice(index, 1);
      save();
      render();
    });
    el.appendChild(removeBtn);
    return el;
  }

  function render() {
    list.innerHTML = '';

    // apps start from the left of the dock, add button at the end
    apps.forEach((app, i) => list.appendChild(makeIconEl(app, i)));

    const addBtn = document.createElement('button');
    addBtn.className = 'add-app-btn';
    addBtn.textContent = '+';
    addBtn.title = 'Add app';
    addBtn.addEventListener('click', () => imgInput.click());
    list.appendChild(addBtn);
  }

  render();
})();


// Mouse-wheel zoom + drag-to-pan on the whole board
//  - scroll wheel: zoom in / out towards the cursor
//  - drag on empty space: pan around while zoomed
//  - double-click empty space: reset to 100%
// No scrollbars are ever shown.

(function () {
  // Keep translation and scale on the same element. CSS `zoom` changes the
  // layout width while scaling, which makes flex-centred nodes drift.
  const layer = document.querySelector('.pan-layer');

  // Zoom out to 10% ... zoom in as far as you want (no practical cap).
  const MIN_SCALE = 0.1;
  const MAX_SCALE = 100;

  let scale = 1;
  let tx = 0; // translate x in screen px
  let ty = 0; // translate y in screen px

  function applyTransform(animate) {
    const t = animate ? '0.25s ease' : '0s';
    layer.style.transition = `transform ${t}`;
    layer.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }

  function isInteractive(el) {
    return !!el.closest('textarea, input, select, button, a, label, [contenteditable="true"]');
  }

  // --- Wheel zoom (works with plain wheel or Ctrl+wheel) ---
  window.addEventListener('wheel', (e) => {
    e.preventDefault();

    // Exponential, smooth steps: same feel at every zoom level
    const factor = Math.exp(-e.deltaY * 0.0015);
    const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));
    if (newScale === scale) return;

    // Keep the point under the cursor stationary while zooming
    const mx = e.clientX;
    const my = e.clientY;
    const cx = (mx - tx) / scale; // content-space point
    const cy = (my - ty) / scale;
    tx = mx - cx * newScale;
    ty = my - cy * newScale;
    scale = newScale;

    applyTransform(false);
  }, { passive: false });

  // After a zoom transition finishes, drop it so wheel steps stay instant.
  layer.addEventListener('transitionend', () => {
    layer.style.transition = 'none';
  });

  // --- Drag to pan (only when not dragging inside a text field) ---
  let panning = false;
  let startX = 0;
  let startY = 0;
  let startTx = 0;
  let startTy = 0;

  window.addEventListener('pointerdown', (e) => {
    if (isInteractive(e.target)) return;
    // Stop the browser from starting a text selection while panning
    e.preventDefault();
    document.body.classList.add('panning');
    panning = true;
    startX = e.clientX;
    startY = e.clientY;
    startTx = tx;
    startTy = ty;
  });

  window.addEventListener('pointermove', (e) => {
    if (!panning) return;
    tx = startTx + (e.clientX - startX);
    ty = startTy + (e.clientY - startY);
    applyTransform(false);
  });

  window.addEventListener('pointerup', () => {
    panning = false;
    document.body.classList.remove('panning');
  });

  // --- Double-click empty space: reset zoom ---
  window.addEventListener('dblclick', (e) => {
    if (isInteractive(e.target)) return;
    scale = 1;
    tx = 0;
    ty = 0;
    applyTransform(true);
    setTimeout(() => {
      layer.style.transition = 'none';
    }, 300);
  });
})();

// Node system: one Development & Delivery board beneath the root card.
// Connectors are drawn in an SVG overlay using layout coordinates so they
// stay aligned at every zoom level.

(function () {
  const STORAGE_KEY = NS('nodes');

  const board = document.getElementById('nodesBoard');
  const row = document.getElementById('nodeRow');
  const svg = document.getElementById('connectors');
  const addBtn = document.getElementById('addNodeBtn');

  let nodes = [];
  try {
    nodes = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch { nodes = []; }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nodes));
  }

  function buildCol(node) {
    const col = document.createElement('div');
    col.className = 'node-col';

    const cat = document.createElement('p');
    cat.className = 'node-cat';
    cat.textContent = 'New node';

    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = '[NEW NODE]';

    const empty = document.createElement('div');
    empty.className = 'node-empty';
    empty.textContent = 'Empty node';

    col.append(cat, title, empty);

    if (window.initEditable) {
      window.initEditable(cat, 'dyn-' + node.id + '-cat');
      window.initEditable(title, 'dyn-' + node.id + '-title');
    }
    return col;
  }

  // Position of an element relative to the board, in layout px
  // (offsetLeft/Top are layout coordinates, so the SVG stays aligned)
  function rel(el) {
    let x = 0;
    let y = 0;
    for (let n = el; n && n !== board; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }

  function drawConnectors() {
    svg.setAttribute('width', board.scrollWidth);
    svg.setAttribute('height', board.scrollHeight);
    svg.innerHTML = '';

    const root = rel(board.querySelector('.root-card'));
    const cols = [...row.querySelectorAll('.node-col')].map(rel);
    if (!cols.length) return;

    const midY = root.y + root.h + 28;
    const rootX = root.x + root.w / 2;
    const xs = cols.map((c) => c.x + c.w / 2);
    const d = cols.length === 1
      ? `M ${rootX} ${root.y + root.h} V ${midY} H ${xs[0]} V ${cols[0].y}`
      : [
          `M ${rootX} ${root.y + root.h} V ${midY}`,
          `M ${Math.min(rootX, ...xs)} ${midY} H ${Math.max(rootX, ...xs)}`,
          ...cols.map((c) => `M ${c.x + c.w / 2} ${midY} V ${c.y}`)
        ].join(' ');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('fill', 'none');
    svg.appendChild(path);
  }

  addBtn.addEventListener('click', () => {
    const node = { id: 'n' + Date.now() };
    nodes.push(node);
    save();
    row.insertBefore(buildCol(node), addBtn);
    drawConnectors();
  });

  // Clear all legacy sibling nodes and their persisted entries. This board
  // now intentionally contains Development & Delivery only.
  nodes.forEach((n) => row.insertBefore(buildCol(n), addBtn));
  row.querySelectorAll('.node-col:not(.node-col--main)').forEach((node) => node.remove());
  addBtn.remove();
  localStorage.removeItem(STORAGE_KEY);

  // keep the lines glued to the nodes
  window.addEventListener('resize', drawConnectors);
  window.addEventListener('load', drawConnectors);
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => drawConnectors()).observe(board);
  }
  drawConnectors();
})();
