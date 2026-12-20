'use strict';

window.TOOL_RENDERERS = window.TOOL_RENDERERS || {};

/* ─── 1. BACKGROUND REMOVER ─── */
window.TOOL_RENDERERS['bg-remover'] = {
  html: () => `
    <div id="bgr-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="upload-cloud" width="32" height="32"></i></span>
      <p>Drop an image here or <strong>browse</strong></p>
      <p style="font-size:12px;margin-top:4px;color:var(--text-dim)">JPG, PNG, WebP — max 10 MB</p>
    </div>
    <input type="file" id="bgr-file" accept="image/*" hidden>
    <div id="bgr-loading" class="scan-stage">
      <img id="bgr-scan-img" alt="Processing">
      <div class="scan-line"></div>
      <div class="scan-badge"><span class="spinner"></span><span>REMOVING BACKGROUND...</span></div>
    </div>
    <div id="bgr-res" style="display:none">
      <div class="preview-box" style="background:repeating-conic-gradient(#1a1f29 0% 25%,#11141a 0% 50%) 0 0/16px 16px">
        <canvas id="bgr-canvas"></canvas>
      </div>
      <div class="form-group" style="margin-top:14px">
        <label class="form-label">Background Fill</label>
        <div class="btn-row" style="margin-top:0">
          <button type="button" class="btn btn-secondary" onclick="window._bgrFill('transparent')">Transparent</button>
          <button type="button" class="btn btn-secondary" onclick="window._bgrFill('#ffffff')">White</button>
          <button type="button" class="btn btn-secondary" onclick="window._bgrFill('#090b0e')">Dark</button>
          <input type="color" id="bgr-color" value="#06b6d4" title="Custom color" style="width:38px;height:36px;border:1px solid var(--border);border-radius:6px;background:none;cursor:pointer">
        </div>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="bgr-dl"><i data-lucide="download" width="16" height="16"></i>Download PNG</button>
        <button type="button" class="btn btn-secondary" id="bgr-reset">Reset</button>
      </div>
    </div>
    <div id="bgr-st" class="status-box"></div>
  `,
  init: () => {
    let fgImageData = null;
    const cv = document.getElementById('bgr-canvas');
    const ctx = cv.getContext('2d');

    window._bgrFill = (color) => {
      if (!fgImageData) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (color !== 'transparent') {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, cv.width, cv.height);
      }
      const tmp = document.createElement('canvas');
      tmp.width = cv.width; tmp.height = cv.height;
      tmp.getContext('2d').putImageData(fgImageData, 0, 0);
      ctx.drawImage(tmp, 0, 0);
    };

    document.getElementById('bgr-color').addEventListener('input', (e) => window._bgrFill(e.target.value));

    setupDropzone('bgr-dz', 'bgr-file', async (files) => {
      const file = files[0];
      if (!file.type.startsWith('image/')) return showStatus('bgr-st', 'Please select a valid image file.', 'err');
      if (file.size > 10 * 1024 * 1024) return showStatus('bgr-st', 'File exceeds 10 MB limit.', 'err');

      hideStatus('bgr-st');
      document.getElementById('bgr-dz').style.display = 'none';
      const scanStage = document.getElementById('bgr-loading');
      const scanImg = document.getElementById('bgr-scan-img');
      const dataUrl = await readFileAsDataURL(file);
      scanImg.src = dataUrl;
      scanStage.classList.add('active');

      try {
        const fd = new FormData();
        fd.append('image', file);
        const res = await fetch('/api/remove-bg', { method: 'POST', body: fd });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Server returned ${res.status}`);
        }
        const ct = res.headers.get('content-type') || '';
        let imgSrc = '';
        if (ct.includes('application/json')) {
          const data = await res.json();
          imgSrc = data.result_url || data.image_url || data.url || '';
          if (!imgSrc) throw new Error(data.error || 'No result URL returned.');
        } else {
          const blob = await res.blob();
          if (blob && blob.size >= 100) {
            imgSrc = URL.createObjectURL(blob);
          } else {
            // Client-side smart corner-color background removal fallback (for static hosts without server.js)
            const localUrl = await readFileAsDataURL(file);
            const tmpImg = new Image();
            tmpImg.src = localUrl;
            await new Promise((r, j) => { tmpImg.onload = r; tmpImg.onerror = j; });
            const tcv = document.createElement('canvas');
            tcv.width = tmpImg.width; tcv.height = tmpImg.height;
            const tctx = tcv.getContext('2d');
            tctx.drawImage(tmpImg, 0, 0);
            const id = tctx.getImageData(0, 0, tcv.width, tcv.height);
            const d = id.data;
            const r0 = d[0], g0 = d[1], b0 = d[2];
            const tol = 48;
            for (let i = 0; i < d.length; i += 4) {
              const dist = Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0);
              if (dist < tol * 3) d[i + 3] = 0;
            }
            tctx.putImageData(id, 0, 0);
            imgSrc = tcv.toDataURL('image/png');
          }
        }
        const img = new Image();
        img.onload = () => {
          cv.width = img.width;
          cv.height = img.height;
          ctx.clearRect(0, 0, img.width, img.height);
          ctx.drawImage(img, 0, 0);
          fgImageData = ctx.getImageData(0, 0, img.width, img.height);
          if (imgSrc.startsWith('blob:')) URL.revokeObjectURL(imgSrc);
          scanStage.classList.remove('active');
          document.getElementById('bgr-res').style.display = 'block';
          showStatus('bgr-st', 'Background removed successfully.', 'ok');
        };
        img.onerror = () => {
          scanStage.classList.remove('active');
          document.getElementById('bgr-dz').style.display = 'block';
          showStatus('bgr-st', 'Failed to load processed image.', 'err');
        };
        img.src = imgSrc;
      } catch (err) {
        scanStage.classList.remove('active');
        document.getElementById('bgr-dz').style.display = 'block';
        showStatus('bgr-st', err.message, 'err');
      }
    });

    document.getElementById('bgr-dl').addEventListener('click', () => {
      cv.toBlob((blob) => downloadBlob(blob, 'navnit-bg-removed.png'), 'image/png');
    });

    document.getElementById('bgr-reset').addEventListener('click', () => {
      fgImageData = null;
      document.getElementById('bgr-res').style.display = 'none';
      document.getElementById('bgr-dz').style.display = 'block';
      document.getElementById('bgr-file').value = '';
      hideStatus('bgr-st');
    });
  }
};

/* ─── 2. JPG / IMAGES TO PDF ─── */
window.TOOL_RENDERERS['img-to-pdf'] = {
  html: () => `
    <div id="pdf-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="file-plus" width="32" height="32"></i></span>
      <p>Drop one or more images or <strong>browse</strong></p>
      <p style="font-size:12px;margin-top:4px;color:var(--text-dim)">Supports JPG, PNG, WebP (multiple files)</p>
    </div>
    <input type="file" id="pdf-file" accept="image/*" multiple hidden>
    <div id="pdf-list" class="file-list"></div>
    <div id="pdf-opts" style="display:none;margin-top:16px">
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Page Size</label>
          <select id="pdf-size" class="form-control">
            <option value="a4">A4 (210 × 297 mm)</option>
            <option value="letter">Letter (216 × 279 mm)</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Orientation</label>
          <select id="pdf-orient" class="form-control">
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </div>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="pdf-gen"><i data-lucide="download" width="16" height="16"></i>Generate PDF</button>
        <button type="button" class="btn btn-secondary" id="pdf-clear">Clear All</button>
      </div>
    </div>
    <div id="pdf-st" class="status-box"></div>
  `,
  init: () => {
    let items = [];
    const listEl = document.getElementById('pdf-list');
    const optsEl = document.getElementById('pdf-opts');

    function renderList() {
      optsEl.style.display = items.length ? 'block' : 'none';
      listEl.innerHTML = items.map((it, idx) => `
        <div class="file-item">
          <span class="file-item-name">${idx + 1}. ${it.name} (${formatBytes(it.size)})</span>
          <div class="file-item-actions">
            <button type="button" class="icon-btn" onclick="window._pdfMove(${idx},-1)" title="Move up"><i data-lucide="chevron-up" width="14" height="14"></i></button>
            <button type="button" class="icon-btn" onclick="window._pdfMove(${idx},1)" title="Move down"><i data-lucide="chevron-down" width="14" height="14"></i></button>
            <button type="button" class="icon-btn" onclick="window._pdfRem(${idx})" title="Remove"><i data-lucide="x" width="14" height="14"></i></button>
          </div>
        </div>
      `).join('');
      if (window.lucide) lucide.createIcons();
    }

    window._pdfMove = (idx, dir) => {
      const target = idx + dir;
      if (target < 0 || target >= items.length) return;
      [items[idx], items[target]] = [items[target], items[idx]];
      renderList();
    };

    window._pdfRem = (idx) => {
      items.splice(idx, 1);
      renderList();
    };

    setupDropzone('pdf-dz', 'pdf-file', async (files) => {
      hideStatus('pdf-st');
      for (const f of files) {
        if (!f.type.startsWith('image/')) continue;
        const dataUrl = await readFileAsDataURL(f);
        items.push({ name: f.name, size: f.size, dataUrl, type: f.type === 'image/png' ? 'PNG' : 'JPEG' });
      }
      if (!items.length) return showStatus('pdf-st', 'No valid image files selected.', 'err');
      renderList();
    });

    document.getElementById('pdf-gen').addEventListener('click', async () => {
      if (!items.length) return;
      try {
        const { jsPDF } = window.jspdf;
        const format = document.getElementById('pdf-size').value;
        const orientation = document.getElementById('pdf-orient').value;
        const pdf = new jsPDF({ orientation, unit: 'mm', format });
        const pw = pdf.internal.pageSize.getWidth();
        const ph = pdf.internal.pageSize.getHeight();
        const mg = 10, uw = pw - mg * 2, uh = ph - mg * 2;

        for (let i = 0; i < items.length; i++) {
          if (i > 0) pdf.addPage();
          const img = new Image();
          img.src = items[i].dataUrl;
          await new Promise((r, j) => { img.onload = r; img.onerror = j; });
          const ratio = Math.min(uw / img.width, uh / img.height);
          const dw = img.width * ratio;
          const dh = img.height * ratio;
          pdf.addImage(items[i].dataUrl, items[i].type, mg + (uw - dw) / 2, mg + (uh - dh) / 2, dw, dh);
        }
        pdf.save('navnit-images.pdf');
        showStatus('pdf-st', `PDF generated with ${items.length} page(s).`, 'ok');
      } catch (err) {
        showStatus('pdf-st', 'Failed to generate PDF: ' + err.message, 'err');
      }
    });

    document.getElementById('pdf-clear').addEventListener('click', () => {
      items = [];
      document.getElementById('pdf-file').value = '';
      renderList();
      hideStatus('pdf-st');
    });
  }
};

/* ─── 3. IMAGE COMPRESSOR ─── */
window.TOOL_RENDERERS['img-compress'] = {
  html: () => `
    <div id="cmp-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="minimize-2" width="32" height="32"></i></span>
      <p>Drop an image to compress or <strong>browse</strong></p>
      <p style="font-size:12px;margin-top:4px;color:var(--text-dim)">JPG, PNG, WebP</p>
    </div>
    <input type="file" id="cmp-file" accept="image/*" hidden>
    <div id="cmp-ctrl" style="display:none;margin-top:16px">
      <div class="preview-box"><img id="cmp-prev" alt="Preview"></div>
      <div class="grid-2" style="margin-top:14px">
        <div class="form-group">
          <label class="form-label">Quality <span id="cmp-qv">80%</span></label>
          <input type="range" id="cmp-q" min="10" max="100" value="80" class="form-control" style="padding:0">
        </div>
        <div class="form-group">
          <label class="form-label">Output Format</label>
          <select id="cmp-fmt" class="form-control">
            <option value="image/jpeg">JPEG (.jpg)</option>
            <option value="image/webp">WebP (.webp)</option>
          </select>
        </div>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="cmp-run"><i data-lucide="zap" width="16" height="16"></i>Compress & Download</button>
        <button type="button" class="btn btn-secondary" id="cmp-reset">Reset</button>
      </div>
    </div>
    <div id="cmp-proc" class="processing-panel">
      <div class="pulse-ring"></div>
      <div style="font-family:var(--font-mono);font-size:12px;color:#38bdf8">COMPRESSING IMAGE...</div>
      <div class="progress-shimmer"></div>
    </div>
    <div id="cmp-st" class="status-box"></div>
  `,
  init: () => {
    let origFile = null, dataUrl = null;
    const qInp = document.getElementById('cmp-q');
    qInp.addEventListener('input', () => { document.getElementById('cmp-qv').textContent = qInp.value + '%'; });

    setupDropzone('cmp-dz', 'cmp-file', async (files) => {
      const f = files[0];
      if (!f.type.startsWith('image/')) return showStatus('cmp-st', 'Please select a valid image.', 'err');
      origFile = f;
      dataUrl = await readFileAsDataURL(f);
      document.getElementById('cmp-prev').src = dataUrl;
      document.getElementById('cmp-dz').style.display = 'none';
      document.getElementById('cmp-ctrl').style.display = 'block';
      showStatus('cmp-st', `Original size: ${formatBytes(f.size)}`, 'info');
    });

    document.getElementById('cmp-run').addEventListener('click', async () => {
      if (!dataUrl || !origFile) return;
      const ctrl = document.getElementById('cmp-ctrl');
      const proc = document.getElementById('cmp-proc');
      ctrl.style.display = 'none';
      proc.classList.add('active');
      hideStatus('cmp-st');

      const quality = parseInt(qInp.value, 10) / 100;
      const mime = document.getElementById('cmp-fmt').value;
      const ext = mime === 'image/webp' ? 'webp' : 'jpg';
      const img = new Image();
      img.src = dataUrl;
      await new Promise((r) => { img.onload = r; });

      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      cv.toBlob((blob) => {
        proc.classList.remove('active');
        ctrl.style.display = 'block';
        const saved = origFile.size > 0 ? (((origFile.size - blob.size) / origFile.size) * 100).toFixed(1) : 0;
        const msg = `Original: ${formatBytes(origFile.size)} → Compressed: ${formatBytes(blob.size)} (${saved}% ${saved >= 0 ? 'smaller' : 'larger'})`;
        showStatus('cmp-st', msg, 'ok');
        downloadBlob(blob, `compressed.${ext}`);
      }, mime, quality);
    });

    document.getElementById('cmp-reset').addEventListener('click', () => {
      origFile = null; dataUrl = null;
      document.getElementById('cmp-ctrl').style.display = 'none';
      document.getElementById('cmp-dz').style.display = 'block';
      document.getElementById('cmp-file').value = '';
      hideStatus('cmp-st');
    });
  }
};

/* ─── 4. PASSWORD GENERATOR ─── */
window.TOOL_RENDERERS['pw-gen'] = {
  html: () => `
    <div id="pw-out" class="mono-output" style="min-height:52px;display:flex;align-items:center;justify-content:space-between;gap:10px">
      <span id="pw-text" style="color:var(--text-muted)">Click Generate to create a password</span>
      <span id="pw-strength" class="tool-badge"></span>
    </div>
    <div class="form-group" style="margin-top:16px">
      <label class="form-label">Length <span id="pw-lv">16</span></label>
      <input type="range" id="pw-len" min="6" max="64" value="16" class="form-control" style="padding:0">
    </div>
    <div class="grid-2">
      <label class="file-item" style="cursor:pointer"><span>Uppercase (A–Z)</span><input type="checkbox" id="pw-up" checked></label>
      <label class="file-item" style="cursor:pointer"><span>Lowercase (a–z)</span><input type="checkbox" id="pw-lo" checked></label>
      <label class="file-item" style="cursor:pointer"><span>Numbers (0–9)</span><input type="checkbox" id="pw-nu" checked></label>
      <label class="file-item" style="cursor:pointer"><span>Symbols (!@#$…)</span><input type="checkbox" id="pw-sy" checked></label>
    </div>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="pw-gen-btn"><i data-lucide="refresh-cw" width="16" height="16"></i>Generate</button>
      <button type="button" class="btn btn-secondary" id="pw-copy-btn"><i data-lucide="copy" width="16" height="16"></i>Copy</button>
    </div>
    <div id="pw-st" class="status-box"></div>
  `,
  init: () => {
    let current = '';
    const lenInp = document.getElementById('pw-len');
    lenInp.addEventListener('input', () => { document.getElementById('pw-lv').textContent = lenInp.value; });

    function generate() {
      const len = parseInt(lenInp.value, 10);
      let pool = '';
      if (document.getElementById('pw-up').checked) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      if (document.getElementById('pw-lo').checked) pool += 'abcdefghijklmnopqrstuvwxyz';
      if (document.getElementById('pw-nu').checked) pool += '0123456789';
      if (document.getElementById('pw-sy').checked) pool += '!@#$%^&*()_+-=[]{}|;:,.<>?';
      if (!pool) return showStatus('pw-st', 'Enable at least one character set.', 'err');

      const arr = new Uint32Array(len);
      crypto.getRandomValues(arr);
      current = Array.from(arr, n => pool[n % pool.length]).join('');
      const txt = document.getElementById('pw-text');
      txt.textContent = current;
      txt.style.color = 'var(--accent)';

      const strength = len >= 16 && pool.length > 60 ? 'Very Strong' : len >= 12 ? 'Strong' : len >= 8 ? 'Fair' : 'Weak';
      document.getElementById('pw-strength').textContent = strength;
      hideStatus('pw-st');
    }

    document.getElementById('pw-gen-btn').addEventListener('click', generate);
    document.getElementById('pw-copy-btn').addEventListener('click', async () => {
      if (!current) return showStatus('pw-st', 'Generate a password first.', 'err');
      await navigator.clipboard.writeText(current);
      showStatus('pw-st', 'Copied to clipboard.', 'ok');
    });
    generate();
  }
};

/* ─── 5. QR CODE GENERATOR ─── */
window.TOOL_RENDERERS['qr-gen'] = {
  html: () => `
    <div class="form-group">
      <label class="form-label">URL or Text</label>
      <textarea id="qr-input" class="form-control" style="min-height:80px" placeholder="https://navnit-tools-suite.onrender.com/"></textarea>
    </div>
    <div class="grid-2">
      <div class="form-group">
        <label class="form-label">Size (px)</label>
        <select id="qr-size" class="form-control">
          <option value="200">200 × 200</option>
          <option value="256" selected>256 × 256</option>
          <option value="384">384 × 384</option>
          <option value="512">512 × 512</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Error Correction</label>
        <select id="qr-ec" class="form-control">
          <option value="M">Medium (15%)</option>
          <option value="H" selected>High (30%)</option>
        </select>
      </div>
    </div>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="qr-gen-btn"><i data-lucide="qr-code" width="16" height="16"></i>Generate QR</button>
      <button type="button" class="btn btn-secondary" id="qr-dl-png" style="display:none"><i data-lucide="download" width="16" height="16"></i>Download PNG</button>
    </div>
    <div id="qr-wrap" class="preview-box" style="display:none;background:#fff;padding:18px;width:fit-content;margin:16px auto 0"></div>
    <div id="qr-st" class="status-box"></div>
  `,
  init: () => {
    document.getElementById('qr-gen-btn').addEventListener('click', () => {
      const text = document.getElementById('qr-input').value.trim();
      if (!text) return showStatus('qr-st', 'Enter a URL or text to encode.', 'err');
      const size = parseInt(document.getElementById('qr-size').value, 10);
      const ec = document.getElementById('qr-ec').value;
      const wrap = document.getElementById('qr-wrap');
      wrap.innerHTML = '';
      wrap.style.display = 'block';
      new QRCode(wrap, {
        text,
        width: size,
        height: size,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel[ec]
      });
      document.getElementById('qr-dl-png').style.display = 'inline-flex';
      hideStatus('qr-st');
    });

    document.getElementById('qr-dl-png').addEventListener('click', () => {
      const cv = document.querySelector('#qr-wrap canvas');
      if (cv) {
        cv.toBlob((blob) => downloadBlob(blob, 'navnit-qr.png'), 'image/png');
      }
    });
  }
};

/* ─── 6. UNIT CONVERTER ─── */
window.TOOL_RENDERERS['unit-conv'] = {
  html: () => `
    <div class="form-group">
      <label class="form-label">Category</label>
      <select id="uc-cat" class="form-control">
        <option value="length">Length</option>
        <option value="weight">Weight / Mass</option>
        <option value="temp">Temperature</option>
        <option value="area">Area</option>
        <option value="volume">Volume</option>
        <option value="data">Data Storage</option>
      </select>
    </div>
    <div class="grid-2">
      <div class="form-group">
        <label class="form-label">From</label>
        <select id="uc-from" class="form-control"></select>
      </div>
      <div class="form-group">
        <label class="form-label">To</label>
        <select id="uc-to" class="form-control"></select>
      </div>
    </div>
    <div class="grid-2">
      <div class="form-group">
        <label class="form-label">Value</label>
        <input type="number" id="uc-val" class="form-control" value="1" step="any">
      </div>
      <div class="form-group">
        <label class="form-label">Result</label>
        <input type="text" id="uc-res" class="form-control" readonly style="color:var(--accent);font-family:var(--font-mono)">
      </div>
    </div>
  `,
  init: () => {
    const UNITS = {
      length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
      weight: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125, t: 1000 },
      area: { sqm: 1, sqkm: 1e6, sqft: 0.09290304, sqyd: 0.83612736, acre: 4046.8564224, ha: 10000 },
      volume: { L: 1, mL: 0.001, m3: 1000, gal_us: 3.785411784, cup: 0.2365882365 },
      data: { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 },
      temp: { C: 'Celsius', F: 'Fahrenheit', K: 'Kelvin' }
    };

    const catEl = document.getElementById('uc-cat');
    const fromEl = document.getElementById('uc-from');
    const toEl = document.getElementById('uc-to');
    const valEl = document.getElementById('uc-val');
    const resEl = document.getElementById('uc-res');

    function populate() {
      const keys = Object.keys(UNITS[catEl.value]);
      fromEl.innerHTML = keys.map(k => `<option value="${k}">${k}</option>`).join('');
      toEl.innerHTML = keys.map(k => `<option value="${k}">${k}</option>`).join('');
      if (keys.length > 1) toEl.selectedIndex = 1;
      convert();
    }

    function convert() {
      const val = parseFloat(valEl.value);
      if (isNaN(val)) { resEl.value = '—'; return; }
      const cat = catEl.value, f = fromEl.value, t = toEl.value;
      let out;
      if (cat === 'temp') {
        let c = f === 'C' ? val : f === 'F' ? (val - 32) * 5 / 9 : val - 273.15;
        out = t === 'C' ? c : t === 'F' ? c * 9 / 5 + 32 : c + 273.15;
      } else {
        out = (val * UNITS[cat][f]) / UNITS[cat][t];
      }
      resEl.value = Number(out.toPrecision(8)).toString();
    }

    catEl.addEventListener('change', populate);
    fromEl.addEventListener('change', convert);
    toEl.addEventListener('change', convert);
    valEl.addEventListener('input', convert);
    populate();
  }
};
