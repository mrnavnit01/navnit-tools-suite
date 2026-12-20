'use strict';

/* ═══════════════════════════════════════════════════════════════
   NAVNIT TOOLS SUITE — CORE APPLICATION & WORKSPACE ROUTER
   ═══════════════════════════════════════════════════════════════ */

const TOOLS = [
  { id: 'bg-remover', title: 'Background Remover', cat: 'image', icon: 'eraser', color: '#38bdf8', desc: 'Remove image backgrounds via secure API with transparent or solid color export.' },
  { id: 'img-compress', title: 'Image Compressor', cat: 'image', icon: 'minimize-2', color: '#fb923c', desc: 'Compress images by quality with real before and after file-size metrics.' },
  { id: 'img-to-pdf', title: 'JPG / PNG to PDF', cat: 'pdf', icon: 'file-plus', color: '#a78bfa', desc: 'Convert multiple JPG, PNG, or WebP images into a custom A4 or Letter PDF.' },
  { id: 'pdf-merge', title: 'PDF Merger', cat: 'pdf', icon: 'files', color: '#34d399', desc: 'Merge multiple PDF documents into a single downloadable file.' },
  { id: 'pdf-split', title: 'PDF Splitter', cat: 'pdf', icon: 'scissors', color: '#f472b6', desc: 'Extract selected PDF pages (e.g. 1-3, 5) into a new PDF.' },
  { id: 'qr-gen', title: 'QR Code Generator', cat: 'utility', icon: 'qr-code', color: '#22d3ee', desc: 'Generate scannable QR codes for URLs or text and download as PNG.' },
  { id: 'pw-gen', title: 'Password Generator', cat: 'utility', icon: 'shield-check', color: '#fbbf24', desc: 'Cryptographically secure passwords with strength meter and one-click copy.' },
  { id: 'json-fmt', title: 'JSON Formatter', cat: 'dev', icon: 'braces', color: '#818cf8', desc: 'Format, minify, and validate JSON syntax with clear error reporting.' }
];

const CATEGORIES = [
  { id: 'all', label: 'All Tools', icon: 'layout-grid' },
  { id: 'image', label: 'Image', icon: 'image' },
  { id: 'pdf', label: 'PDF', icon: 'file-text' },
  { id: 'dev', label: 'Developer', icon: 'terminal' },
  { id: 'utility', label: 'Utilities', icon: 'wrench' }
];

let activeCategory = 'all';
let searchQuery = '';

/* ─── UTILITIES ─── */
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function showStatus(id, msg, type = 'info') {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = `status-box show ${type}`;
}

function hideStatus(id) {
  const el = document.getElementById(id);
  if (el) el.className = 'status-box';
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Failed to read file.'));
    r.readAsDataURL(file);
  });
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Failed to read file.'));
    r.readAsArrayBuffer(file);
  });
}

function setupDropzone(dzId, inputId, onFiles) {
  const dz = document.getElementById(dzId);
  const inp = document.getElementById(inputId);
  if (!dz || !inp) return;
  dz.addEventListener('click', () => inp.click());
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag-over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('drag-over');
    if (e.dataTransfer.files && e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
  });
  inp.addEventListener('change', () => {
    if (inp.files && inp.files.length) onFiles(inp.files);
  });
}

/* ─── RECENTLY USED ─── */
function getRecentTools() {
  try {
    return JSON.parse(localStorage.getItem('navnit_recent_tools') || '[]');
  } catch { return []; }
}

function addRecentTool(id) {
  let recent = getRecentTools().filter(x => x !== id);
  recent.unshift(id);
  recent = recent.slice(0, 4);
  try { localStorage.setItem('navnit_recent_tools', JSON.stringify(recent)); } catch {}
  renderRecent();
}

function renderRecent() {
  const wrap = document.getElementById('recent-section');
  const grid = document.getElementById('recent-grid');
  if (!wrap || !grid) return;
  const ids = getRecentTools();
  const items = ids.map(id => TOOLS.find(t => t.id === id)).filter(Boolean);
  if (!items.length) {
    wrap.style.display = 'none';
    return;
  }
  wrap.style.display = 'block';
  grid.innerHTML = items.map(t => renderToolCardHTML(t)).join('');
  if (window.lucide) lucide.createIcons();
}

/* ─── RENDERING ─── */
function renderToolCardHTML(t) {
  const c = t.color || '#38bdf8';
  return `
    <button type="button" class="tool-card" onclick="openTool('${t.id}')" aria-label="Open ${t.title}">
      <div class="tool-card-top">
        <span class="tool-icon" style="color:${c};background:${c}1f;border-color:${c}4d"><i data-lucide="${t.icon}" width="19" height="19"></i></span>
        <span class="tool-arrow"><i data-lucide="arrow-up-right" width="16" height="16"></i></span>
      </div>
      <div class="tool-title">${t.title}</div>
      <div class="tool-desc">${t.desc}</div>
      <div class="tool-badge">${t.cat}</div>
    </button>
  `;
}

function renderCategories() {
  const bar = document.getElementById('category-bar');
  if (!bar) return;
  bar.innerHTML = CATEGORIES.map(c => `
    <button type="button" class="cat-btn ${activeCategory === c.id ? 'active' : ''}" onclick="setCategory('${c.id}')">
      <i data-lucide="${c.icon}" width="15" height="15"></i>
      <span>${c.label}</span>
    </button>
  `).join('');
}

function renderTools() {
  const grid = document.getElementById('tools-grid');
  const countEl = document.getElementById('tools-count');
  if (!grid) return;

  const q = searchQuery.trim().toLowerCase();
  const filtered = TOOLS.filter(t => {
    const matchCat = activeCategory === 'all' || t.cat === activeCategory;
    const matchQ = !q || t.title.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.cat.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  if (countEl) countEl.textContent = `${filtered.length} tool${filtered.length === 1 ? '' : 's'}`;

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No tools match "<strong>${q.replace(/</g, '&lt;')}</strong>". Try another keyword or clear filters.</div>`;
  } else {
    grid.innerHTML = filtered.map(renderToolCardHTML).join('');
  }
  if (window.lucide) lucide.createIcons();
}

function setCategory(cat) {
  activeCategory = cat;
  renderCategories();
  renderTools();
}

/* ─── MODAL WORKSPACE ─── */
function openTool(id) {
  const tool = TOOLS.find(t => t.id === id);
  if (!tool) return;
  addRecentTool(id);

  const modal = document.getElementById('tool-modal');
  const titleEl = document.getElementById('modal-title');
  const iconEl = document.getElementById('modal-icon');
  const bodyEl = document.getElementById('modal-body');

  titleEl.textContent = tool.title;
  iconEl.innerHTML = `<i data-lucide="${tool.icon}" width="18" height="18"></i>`;

  const renderer = window.TOOL_RENDERERS && window.TOOL_RENDERERS[id];
  if (renderer) {
    bodyEl.innerHTML = renderer.html();
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (window.lucide) lucide.createIcons();
    if (renderer.init) renderer.init();
  }
}

function openLegal(type) {
  const modal = document.getElementById('tool-modal');
  const titleEl = document.getElementById('modal-title');
  const iconEl = document.getElementById('modal-icon');
  const bodyEl = document.getElementById('modal-body');

  iconEl.innerHTML = `<i data-lucide="shield" width="18" height="18"></i>`;
  if (type === 'privacy') {
    titleEl.textContent = 'Privacy Policy';
    bodyEl.innerHTML = `
      <div style="color:var(--text-muted);font-size:14px;display:flex;flex-direction:column;gap:12px">
        <p><strong style="color:var(--text)">Client-Side Processing:</strong> All PDF, image, developer, and text tools run locally in your browser. Your files and text never leave your device.</p>
        <p><strong style="color:var(--text)">Background Remover:</strong> When using the neural Background Remover, your image is sent securely to our server endpoint (/api/remove-bg) and forwarded to remove.bg solely for processing, then immediately discarded.</p>
        <p><strong style="color:var(--text)">Local Storage:</strong> We only store your recently used tool IDs in your browser's localStorage for convenience. No tracking cookies or personal data are collected.</p>
      </div>`;
  } else {
    titleEl.textContent = 'Terms of Service';
    bodyEl.innerHTML = `
      <div style="color:var(--text-muted);font-size:14px;display:flex;flex-direction:column;gap:12px">
        <p><strong style="color:var(--text)">Free Usage:</strong> Navnit Tools Suite is provided free of charge for personal and commercial productivity.</p>
        <p><strong style="color:var(--text)">No Warranty:</strong> Tools are provided "as is" without warranties of any kind. Always keep backups of important documents before processing.</p>
        <p><strong style="color:var(--text)">Acceptable Use:</strong> You agree not to abuse, overload, or attempt to exploit the server endpoints.</p>
      </div>`;
  }
  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
  if (window.lucide) lucide.createIcons();
}

function closeModal() {
  const modal = document.getElementById('tool-modal');
  modal.classList.remove('active');
  document.body.style.overflow = '';
}

/* ─── INIT ─── */
document.addEventListener('DOMContentLoaded', () => {
  renderCategories();
  renderRecent();
  renderTools();

  const searchInp = document.getElementById('tool-search');
  const clearBtn = document.getElementById('search-clear');
  if (searchInp) {
    searchInp.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      clearBtn.classList.toggle('visible', searchQuery.length > 0);
      renderTools();
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      searchQuery = '';
      searchInp.value = '';
      clearBtn.classList.remove('visible');
      renderTools();
      searchInp.focus();
    });
  }

  // Modal close handlers
  const modal = document.getElementById('tool-modal');
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) closeModal();
  });

  // Mobile menu
  const menuBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', () => mobileNav.classList.toggle('open'));
    mobileNav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => mobileNav.classList.remove('open')));
  }

  // FAQ accordion
  document.querySelectorAll('.faq-q').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      item.classList.toggle('open');
    });
  });

  if (window.lucide) lucide.createIcons();

  // Three.js 3D Animated Particle Wave Mesh (. . . . dots with mouse parallax)
  const container = document.getElementById('hero-3d');
  if (container && window.THREE && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, container.offsetWidth / container.offsetHeight, 1, 1000);
    camera.position.set(0, 65, 220);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.offsetWidth, container.offsetHeight);
    container.appendChild(renderer.domElement);

    const SEPARATION = 18, AMOUNTX = 36, AMOUNTY = 28;
    const count = AMOUNTX * AMOUNTY;
    const positions = new Float32Array(count * 3);
    let i = 0;
    for (let ix = 0; ix < AMOUNTX; ix++) {
      for (let iy = 0; iy < AMOUNTY; iy++) {
        positions[i] = ix * SEPARATION - (AMOUNTX * SEPARATION) / 2;
        positions[i + 1] = 0;
        positions[i + 2] = iy * SEPARATION - (AMOUNTY * SEPARATION) / 2;
        i += 3;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: 0xfde68a, size: 1.9, transparent: true, opacity: 0.42 });
    const particles = new THREE.Points(geometry, material);
    scene.add(particles);

    let mouseX = 0, mouseY = 0, countTime = 0;
    document.addEventListener('mousemove', (e) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 40;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 20;
    });

    window.addEventListener('resize', () => {
      if (!container.offsetWidth) return;
      camera.aspect = container.offsetWidth / container.offsetHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.offsetWidth, container.offsetHeight);
    });

    const animate = () => {
      requestAnimationFrame(animate);
      camera.position.x += (mouseX - camera.position.x) * 0.03;
      camera.position.y += (65 - mouseY - camera.position.y) * 0.03;
      camera.lookAt(scene.position);

      const pos = geometry.attributes.position.array;
      let idx = 0;
      for (let ix = 0; ix < AMOUNTX; ix++) {
        for (let iy = 0; iy < AMOUNTY; iy++) {
          pos[idx + 1] = Math.sin((ix + countTime) * 0.3) * 14 + Math.sin((iy + countTime) * 0.4) * 14;
          idx += 3;
        }
      }
      geometry.attributes.position.needsUpdate = true;
      countTime += 0.04;
      renderer.render(scene, camera);
    };
    animate();
  }

  // Golden + Purple Mouse Spotlight on Hero Heading
  const heroH1 = document.querySelector('.hero h1');
  if (heroH1) {
    heroH1.addEventListener('mousemove', (e) => {
      const r = heroH1.getBoundingClientRect();
      heroH1.style.setProperty('--mx', `${e.clientX - r.left}px`);
      heroH1.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }

  // Navnit AI Chatbot
  const aiFab = document.getElementById('ai-fab');
  const aiPanel = document.getElementById('ai-panel');
  const aiClose = document.getElementById('ai-close');
  const aiForm = document.getElementById('ai-form');
  const aiInput = document.getElementById('ai-input');
  const aiMsgs = document.getElementById('ai-msgs');

  if (aiFab && aiPanel) {
    aiFab.addEventListener('click', () => aiPanel.classList.toggle('open'));
    if (aiClose) aiClose.addEventListener('click', () => aiPanel.classList.remove('open'));
    if (aiForm) {
      aiForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const q = aiInput.value.trim();
        if (!q) return;
        aiMsgs.innerHTML += `<div class="ai-msg user">${q.replace(/</g, '&lt;')}</div>`;
        aiInput.value = '';
        const typing = document.createElement('div');
        typing.className = 'ai-msg bot';
        typing.textContent = 'Thinking...';
        aiMsgs.appendChild(typing);
        aiMsgs.scrollTop = aiMsgs.scrollHeight;
        try {
          const res = await fetch('/api/ai-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: q })
          });
          let replyText = '';
          if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
            const data = await res.json();
            replyText = data.reply || '';
          } else {
            const gRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent('AQ.Ab8RN6KPpeFpQBbcNBRlUVdUf8WN8J4KcCmGn4eI_phqqoV8_Q'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                system_instruction: { parts: [{ text: 'You are Navnit AI, the smart assistant for Navnit Tools Suite (https://navnit-tools-suite.onrender.com/), created by Navnit Maurya (BCA Scholar & Full-Stack Developer). Answer any question naturally, helpfully, and concisely (1-3 sentences, plain text). Tools: Background Remover, Image Compressor, JPG/PNG to PDF, PDF Merger, PDF Splitter, QR Code Generator, Password Generator, JSON Formatter. Other sites: Portfolio https://navnit-tech.onrender.com/ and BCA Hub https://navnit-bca-hub.onrender.com/. Contact: navnitmaurya60@gmail.com, Instagram https://www.instagram.com/mr.navnit.01/, LinkedIn https://www.linkedin.com/in/mrnavnit01/.' }] },
                contents: [{ role: 'user', parts: [{ text: q }] }]
              })
            });
            const gData = await gRes.json();
            replyText = gData?.candidates?.[0]?.content?.parts?.[0]?.text || gData?.error?.message || 'Unable to get AI response.';
          }
          typing.innerHTML = replyText
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/https?:\/\/[^\s)]+/g, (u) => {
              const label = u.includes('instagram') ? 'Instagram' : u.includes('linkedin') ? 'LinkedIn' : u.includes('bca') ? 'BCA Hub' : u.includes('navnit-tech') ? 'Portfolio' : 'Open Link';
              return `<a href="${u}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:rgba(251,191,36,0.14);border:1px solid rgba(251,191,36,0.35);color:#fbbf24;text-decoration:none;font-size:12px">${label} ↗</a>`;
            })
            .replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '<a href="mailto:$1" style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:rgba(251,191,36,0.14);border:1px solid rgba(251,191,36,0.35);color:#fbbf24;text-decoration:none;font-size:12px">Email ↗</a>');
        } catch {
          typing.textContent = 'Ask me about any of our 8 tools, Portfolio, or BCA Hub!';
        }
        aiMsgs.scrollTop = aiMsgs.scrollHeight;
      });
    }
  }
});
