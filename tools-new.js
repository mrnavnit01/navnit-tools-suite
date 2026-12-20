'use strict';

window.TOOL_RENDERERS = window.TOOL_RENDERERS || {};

/* ─── PDF MERGER ─── */
window.TOOL_RENDERERS['pdf-merge'] = {
  html: () => `
    <div id="pm-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="files" width="32" height="32"></i></span>
      <p>Drop multiple PDF files or <strong>browse</strong></p>
    </div>
    <input type="file" id="pm-file" accept="application/pdf" multiple hidden>
    <div id="pm-list" class="file-list"></div>
    <div id="pm-actions" class="btn-row" style="display:none">
      <button type="button" class="btn btn-primary" id="pm-run"><i data-lucide="download" width="16" height="16"></i>Merge & Download PDF</button>
      <button type="button" class="btn btn-secondary" id="pm-clear">Clear</button>
    </div>
    <div id="pm-st" class="status-box"></div>
  `,
  init: () => {
    let filesArr = [];
    const listEl = document.getElementById('pm-list');
    const actEl = document.getElementById('pm-actions');

    function render() {
      actEl.style.display = filesArr.length >= 2 ? 'flex' : 'none';
      listEl.innerHTML = filesArr.map((f, i) => `
        <div class="file-item">
          <span class="file-item-name">${i + 1}. ${f.name} (${formatBytes(f.size)})</span>
          <button type="button" class="icon-btn" onclick="window._pmRem(${i})"><i data-lucide="x" width="14" height="14"></i></button>
        </div>
      `).join('');
      if (window.lucide) lucide.createIcons();
    }
    window._pmRem = (i) => { filesArr.splice(i, 1); render(); };

    setupDropzone('pm-dz', 'pm-file', (files) => {
      for (const f of files) if (f.type === 'application/pdf') filesArr.push(f);
      render();
      if (filesArr.length < 2) showStatus('pm-st', 'Add at least 2 PDF files to merge.', 'info');
      else hideStatus('pm-st');
    });

    document.getElementById('pm-run').addEventListener('click', async () => {
      try {
        showStatus('pm-st', 'Merging PDFs...', 'info');
        const merged = await PDFLib.PDFDocument.create();
        for (const f of filesArr) {
          const buf = await readFileAsArrayBuffer(f);
          const doc = await PDFLib.PDFDocument.load(buf);
          const pages = await merged.copyPages(doc, doc.getPageIndices());
          pages.forEach(p => merged.addPage(p));
        }
        const bytes = await merged.save();
        downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'navnit-merged.pdf');
        showStatus('pm-st', `Merged ${filesArr.length} PDFs successfully.`, 'ok');
      } catch (e) { showStatus('pm-st', 'Merge failed: ' + e.message, 'err'); }
    });

    document.getElementById('pm-clear').addEventListener('click', () => {
      filesArr = []; document.getElementById('pm-file').value = ''; render(); hideStatus('pm-st');
    });
  }
};

/* ─── PDF SPLITTER ─── */
window.TOOL_RENDERERS['pdf-split'] = {
  html: () => `
    <div id="ps-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="scissors" width="32" height="32"></i></span>
      <p>Drop a PDF file or <strong>browse</strong></p>
    </div>
    <input type="file" id="ps-file" accept="application/pdf" hidden>
    <div id="ps-ctrl" style="display:none;margin-top:16px">
      <div class="form-group">
        <label class="form-label">Page Range <span id="ps-total"></span></label>
        <input type="text" id="ps-range" class="form-control" placeholder="e.g. 1-3, 5">
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="ps-run"><i data-lucide="download" width="16" height="16"></i>Extract & Download</button>
        <button type="button" class="btn btn-secondary" id="ps-reset">Reset</button>
      </div>
    </div>
    <div id="ps-st" class="status-box"></div>
  `,
  init: () => {
    let pdfBytes = null, totalPages = 0;
    setupDropzone('ps-dz', 'ps-file', async (files) => {
      const f = files[0];
      if (!f || f.type !== 'application/pdf') return showStatus('ps-st', 'Please select a valid PDF.', 'err');
      pdfBytes = await readFileAsArrayBuffer(f);
      const doc = await PDFLib.PDFDocument.load(pdfBytes);
      totalPages = doc.getPageCount();
      document.getElementById('ps-total').textContent = `Total: ${totalPages} pages`;
      document.getElementById('ps-range').value = `1-${Math.min(1, totalPages)}`;
      document.getElementById('ps-dz').style.display = 'none';
      document.getElementById('ps-ctrl').style.display = 'block';
      hideStatus('ps-st');
    });

    document.getElementById('ps-run').addEventListener('click', async () => {
      const raw = document.getElementById('ps-range').value.trim();
      const indices = new Set();
      raw.split(',').forEach(part => {
        const p = part.trim();
        if (p.includes('-')) {
          const [a, b] = p.split('-').map(n => parseInt(n, 10));
          if (!isNaN(a) && !isNaN(b)) for (let i = Math.max(1, a); i <= Math.min(totalPages, b); i++) indices.add(i - 1);
        } else {
          const n = parseInt(p, 10);
          if (!isNaN(n) && n >= 1 && n <= totalPages) indices.add(n - 1);
        }
      });
      if (!indices.size) return showStatus('ps-st', 'Enter a valid page range.', 'err');
      const src = await PDFLib.PDFDocument.load(pdfBytes);
      const out = await PDFLib.PDFDocument.create();
      const pages = await out.copyPages(src, Array.from(indices).sort((a, b) => a - b));
      pages.forEach(p => out.addPage(p));
      const bytes = await out.save();
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'navnit-split.pdf');
      showStatus('ps-st', `Extracted ${indices.size} page(s).`, 'ok');
    });

    document.getElementById('ps-reset').addEventListener('click', () => {
      pdfBytes = null; document.getElementById('ps-ctrl').style.display = 'none';
      document.getElementById('ps-dz').style.display = 'block'; document.getElementById('ps-file').value = '';
      hideStatus('ps-st');
    });
  }
};

/* ─── PDF TO IMAGE ─── */
window.TOOL_RENDERERS['pdf-to-img'] = {
  html: () => `
    <div id="pti-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="file-image" width="32" height="32"></i></span>
      <p>Drop a PDF file or <strong>browse</strong></p>
    </div>
    <input type="file" id="pti-file" accept="application/pdf" hidden>
    <div id="pti-st" class="status-box"></div>
    <div id="pti-out" class="file-list"></div>
  `,
  init: () => {
    setupDropzone('pti-dz', 'pti-file', async (files) => {
      const f = files[0];
      if (!f || f.type !== 'application/pdf') return showStatus('pti-st', 'Please select a valid PDF.', 'err');
      showStatus('pti-st', 'Rendering PDF pages...', 'info');
      try {
        const buf = await readFileAsArrayBuffer(f);
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        const out = document.getElementById('pti-out');
        out.innerHTML = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: 1.5 });
          const cv = document.createElement('canvas');
          cv.width = vp.width; cv.height = vp.height;
          await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          const row = document.createElement('div');
          row.className = 'file-item';
          row.innerHTML = `<span class="file-item-name">Page ${i} (${vp.width.toFixed(0)}×${vp.height.toFixed(0)}px)</span>`;
          const btn = document.createElement('button');
          btn.className = 'btn btn-secondary';
          btn.textContent = 'Download PNG';
          btn.onclick = () => cv.toBlob(b => downloadBlob(b, `page-${i}.png`), 'image/png');
          row.appendChild(btn);
          out.appendChild(row);
        }
        showStatus('pti-st', `Rendered ${pdf.numPages} page(s).`, 'ok');
      } catch (e) { showStatus('pti-st', 'Error: ' + e.message, 'err'); }
    });
  }
};

/* ─── IMAGE RESIZER ─── */
window.TOOL_RENDERERS['img-resize'] = {
  html: () => `
    <div id="ir-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="scaling" width="32" height="32"></i></span>
      <p>Drop an image or <strong>browse</strong></p>
    </div>
    <input type="file" id="ir-file" accept="image/*" hidden>
    <div id="ir-ctrl" style="display:none;margin-top:16px">
      <div class="grid-2">
        <div class="form-group"><label class="form-label">Width (px)</label><input type="number" id="ir-w" class="form-control"></div>
        <div class="form-group"><label class="form-label">Height (px)</label><input type="number" id="ir-h" class="form-control"></div>
      </div>
      <label class="file-item" style="cursor:pointer;margin-bottom:14px"><span>Lock Aspect Ratio</span><input type="checkbox" id="ir-lock" checked></label>
      <button type="button" class="btn btn-primary" id="ir-run"><i data-lucide="download" width="16" height="16"></i>Resize & Download</button>
    </div>
    <div id="ir-st" class="status-box"></div>
  `,
  init: () => {
    let img = new Image(), ratio = 1;
    const wEl = document.getElementById('ir-w'), hEl = document.getElementById('ir-h');
    setupDropzone('ir-dz', 'ir-file', async (files) => {
      const f = files[0];
      if (!f.type.startsWith('image/')) return showStatus('ir-st', 'Invalid image.', 'err');
      img.src = await readFileAsDataURL(f);
      await new Promise(r => { img.onload = r; });
      ratio = img.width / img.height;
      wEl.value = img.width; hEl.value = img.height;
      document.getElementById('ir-dz').style.display = 'none';
      document.getElementById('ir-ctrl').style.display = 'block';
      hideStatus('ir-st');
    });
    wEl.addEventListener('input', () => { if (document.getElementById('ir-lock').checked && wEl.value) hEl.value = Math.round(wEl.value / ratio); });
    hEl.addEventListener('input', () => { if (document.getElementById('ir-lock').checked && hEl.value) wEl.value = Math.round(hEl.value * ratio); });
    document.getElementById('ir-run').addEventListener('click', () => {
      const w = parseInt(wEl.value, 10), h = parseInt(hEl.value, 10);
      if (!w || !h || w < 1 || h < 1) return showStatus('ir-st', 'Enter valid dimensions.', 'err');
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      cv.toBlob(b => downloadBlob(b, `resized-${w}x${h}.png`), 'image/png');
      showStatus('ir-st', `Resized to ${w}×${h}px.`, 'ok');
    });
  }
};

/* ─── IMAGE FORMAT CONVERTER ─── */
window.TOOL_RENDERERS['img-convert'] = {
  html: () => `
    <div id="ic-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="repeat" width="32" height="32"></i></span>
      <p>Drop an image or <strong>browse</strong></p>
    </div>
    <input type="file" id="ic-file" accept="image/*" hidden>
    <div id="ic-ctrl" style="display:none;margin-top:16px">
      <div class="form-group">
        <label class="form-label">Target Format</label>
        <select id="ic-fmt" class="form-control">
          <option value="image/png">PNG (.png)</option>
          <option value="image/jpeg">JPEG (.jpg)</option>
          <option value="image/webp">WebP (.webp)</option>
        </select>
      </div>
      <button type="button" class="btn btn-primary" id="ic-run"><i data-lucide="download" width="16" height="16"></i>Convert & Download</button>
    </div>
    <div id="ic-st" class="status-box"></div>
  `,
  init: () => {
    let img = new Image();
    setupDropzone('ic-dz', 'ic-file', async (files) => {
      const f = files[0];
      if (!f.type.startsWith('image/')) return showStatus('ic-st', 'Invalid image.', 'err');
      img.src = await readFileAsDataURL(f);
      await new Promise(r => { img.onload = r; });
      document.getElementById('ic-dz').style.display = 'none';
      document.getElementById('ic-ctrl').style.display = 'block';
    });
    document.getElementById('ic-run').addEventListener('click', () => {
      const mime = document.getElementById('ic-fmt').value;
      const ext = mime.split('/')[1].replace('jpeg', 'jpg');
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      cv.toBlob(b => downloadBlob(b, `converted.${ext}`), mime, 0.92);
      showStatus('ic-st', `Converted to ${ext.toUpperCase()}.`, 'ok');
    });
  }
};

/* ─── IMAGE ROTATOR & FLIP ─── */
window.TOOL_RENDERERS['img-rotate'] = {
  html: () => `
    <div id="iro-dz" class="dropzone">
      <span class="dropzone-icon"><i data-lucide="rotate-cw" width="32" height="32"></i></span>
      <p>Drop an image or <strong>browse</strong></p>
    </div>
    <input type="file" id="iro-file" accept="image/*" hidden>
    <div id="iro-ctrl" style="display:none;margin-top:16px">
      <div class="preview-box"><canvas id="iro-cv"></canvas></div>
      <div class="btn-row">
        <button type="button" class="btn btn-secondary" id="iro-r90">Rotate 90°</button>
        <button type="button" class="btn btn-secondary" id="iro-fh">Flip H</button>
        <button type="button" class="btn btn-secondary" id="iro-fv">Flip V</button>
        <button type="button" class="btn btn-primary" id="iro-dl"><i data-lucide="download" width="16" height="16"></i>Download PNG</button>
      </div>
    </div>
  `,
  init: () => {
    let img = new Image(), deg = 0, fh = 1, fv = 1;
    const cv = document.getElementById('iro-cv'), ctx = cv.getContext('2d');
    function draw() {
      const swap = deg % 180 !== 0;
      cv.width = swap ? img.height : img.width;
      cv.height = swap ? img.width : img.height;
      ctx.save();
      ctx.translate(cv.width / 2, cv.height / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.scale(fh, fv);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
    }
    setupDropzone('iro-dz', 'iro-file', async (files) => {
      img.src = await readFileAsDataURL(files[0]);
      await new Promise(r => { img.onload = r; });
      document.getElementById('iro-dz').style.display = 'none';
      document.getElementById('iro-ctrl').style.display = 'block';
      draw();
    });
    document.getElementById('iro-r90').onclick = () => { deg = (deg + 90) % 360; draw(); };
    document.getElementById('iro-fh').onclick = () => { fh *= -1; draw(); };
    document.getElementById('iro-fv').onclick = () => { fv *= -1; draw(); };
    document.getElementById('iro-dl').onclick = () => cv.toBlob(b => downloadBlob(b, 'transformed.png'), 'image/png');
  }
};

/* ─── JSON FORMATTER & VALIDATOR ─── */
window.TOOL_RENDERERS['json-fmt'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Input JSON</label><textarea id="jf-in" class="form-control" placeholder='{"name":"Navnit","pro":true}'></textarea></div>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="jf-pretty">Format (2 spaces)</button>
      <button type="button" class="btn btn-secondary" id="jf-min">Minify</button>
      <button type="button" class="btn btn-secondary" id="jf-copy">Copy</button>
    </div>
    <div id="jf-st" class="status-box"></div>
  `,
  init: () => {
    const inp = document.getElementById('jf-in');
    document.getElementById('jf-pretty').onclick = () => {
      try { inp.value = JSON.stringify(JSON.parse(inp.value), null, 2); showStatus('jf-st', 'Valid JSON formatted.', 'ok'); }
      catch (e) { showStatus('jf-st', 'Invalid JSON: ' + e.message, 'err'); }
    };
    document.getElementById('jf-min').onclick = () => {
      try { inp.value = JSON.stringify(JSON.parse(inp.value)); showStatus('jf-st', 'Valid JSON minified.', 'ok'); }
      catch (e) { showStatus('jf-st', 'Invalid JSON: ' + e.message, 'err'); }
    };
    document.getElementById('jf-copy').onclick = () => { navigator.clipboard.writeText(inp.value); showStatus('jf-st', 'Copied.', 'ok'); };
  }
};

/* ─── HTML / CSS / JS MINIFIER ─── */
window.TOOL_RENDERERS['code-fmt'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Source Code (HTML / CSS / JS)</label><textarea id="cf-in" class="form-control" placeholder="Paste code here..."></textarea></div>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="cf-min">Minify Code</button>
      <button type="button" class="btn btn-secondary" id="cf-copy">Copy</button>
    </div>
    <div id="cf-st" class="status-box"></div>
  `,
  init: () => {
    const inp = document.getElementById('cf-in');
    document.getElementById('cf-min').onclick = () => {
      const orig = inp.value;
      if (!orig.trim()) return;
      const min = orig.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/\s*([{};:,])\s*/g, '$1').trim();
      inp.value = min;
      showStatus('cf-st', `Minified: ${orig.length} → ${min.length} chars.`, 'ok');
    };
    document.getElementById('cf-copy').onclick = () => { navigator.clipboard.writeText(inp.value); showStatus('cf-st', 'Copied.', 'ok'); };
  }
};

/* ─── BASE64 ENCODER / DECODER ─── */
window.TOOL_RENDERERS['base64'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Input / Output</label><textarea id="b64-in" class="form-control" placeholder="Enter text or Base64 string..."></textarea></div>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="b64-enc">Encode</button>
      <button type="button" class="btn btn-secondary" id="b64-dec">Decode</button>
      <button type="button" class="btn btn-secondary" id="b64-copy">Copy</button>
    </div>
    <div id="b64-st" class="status-box"></div>
  `,
  init: () => {
    const inp = document.getElementById('b64-in');
    document.getElementById('b64-enc').onclick = () => {
      try { inp.value = btoa(unescape(encodeURIComponent(inp.value))); showStatus('b64-st', 'Encoded to Base64.', 'ok'); }
      catch (e) { showStatus('b64-st', e.message, 'err'); }
    };
    document.getElementById('b64-dec').onclick = () => {
      try { inp.value = decodeURIComponent(escape(atob(inp.value.trim()))); showStatus('b64-st', 'Decoded from Base64.', 'ok'); }
      catch { showStatus('b64-st', 'Invalid Base64 string.', 'err'); }
    };
    document.getElementById('b64-copy').onclick = () => { navigator.clipboard.writeText(inp.value); showStatus('b64-st', 'Copied.', 'ok'); };
  }
};

/* ─── URL ENCODER / DECODER ─── */
window.TOOL_RENDERERS['url-enc'] = {
  html: () => `
    <div class="form-group"><label class="form-label">URL / String</label><textarea id="ue-in" class="form-control" placeholder="https://example.com/?q=hello world"></textarea></div>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="ue-enc">Encode</button>
      <button type="button" class="btn btn-secondary" id="ue-dec">Decode</button>
      <button type="button" class="btn btn-secondary" id="ue-copy">Copy</button>
    </div>
    <div id="ue-st" class="status-box"></div>
  `,
  init: () => {
    const inp = document.getElementById('ue-in');
    document.getElementById('ue-enc').onclick = () => { inp.value = encodeURIComponent(inp.value); showStatus('ue-st', 'URL encoded.', 'ok'); };
    document.getElementById('ue-dec').onclick = () => {
      try { inp.value = decodeURIComponent(inp.value); showStatus('ue-st', 'URL decoded.', 'ok'); }
      catch { showStatus('ue-st', 'Malformed URI sequence.', 'err'); }
    };
    document.getElementById('ue-copy').onclick = () => { navigator.clipboard.writeText(inp.value); showStatus('ue-st', 'Copied.', 'ok'); };
  }
};

/* ─── UUID V4 GENERATOR ─── */
window.TOOL_RENDERERS['uuid-gen'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Count</label><input type="number" id="uu-cnt" class="form-control" value="5" min="1" max="100"></div>
    <div class="btn-row" style="margin-bottom:14px">
      <button type="button" class="btn btn-primary" id="uu-gen">Generate UUIDs</button>
      <button type="button" class="btn btn-secondary" id="uu-copy">Copy All</button>
    </div>
    <textarea id="uu-out" class="form-control" readonly></textarea>
  `,
  init: () => {
    const gen = () => {
      const n = Math.min(100, Math.max(1, parseInt(document.getElementById('uu-cnt').value, 10) || 1));
      document.getElementById('uu-out').value = Array.from({ length: n }, () => crypto.randomUUID()).join('\n');
    };
    document.getElementById('uu-gen').onclick = gen;
    document.getElementById('uu-copy').onclick = () => navigator.clipboard.writeText(document.getElementById('uu-out').value);
    gen();
  }
};

/* ─── SHA-256 HASH GENERATOR ─── */
window.TOOL_RENDERERS['sha256'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Input Text</label><textarea id="sh-in" class="form-control" placeholder="Type or paste text to hash..."></textarea></div>
    <div class="form-group"><label class="form-label">SHA-256 Digest (Hex)</label><div id="sh-out" class="mono-output">—</div></div>
    <button type="button" class="btn btn-secondary" id="sh-copy">Copy Hash</button>
  `,
  init: () => {
    const inp = document.getElementById('sh-in'), out = document.getElementById('sh-out');
    inp.addEventListener('input', async () => {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(inp.value));
      out.textContent = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    });
    document.getElementById('sh-copy').onclick = () => navigator.clipboard.writeText(out.textContent);
  }
};

/* ─── TEXT DIFF CHECKER ─── */
window.TOOL_RENDERERS['diff-check'] = {
  html: () => `
    <div class="grid-2">
      <div class="form-group"><label class="form-label">Original Text</label><textarea id="df-a" class="form-control" placeholder="Original..."></textarea></div>
      <div class="form-group"><label class="form-label">Modified Text</label><textarea id="df-b" class="form-control" placeholder="Modified..."></textarea></div>
    </div>
    <button type="button" class="btn btn-primary" id="df-run">Compare Lines</button>
    <div id="df-out" class="preview-box" style="text-align:left;max-height:260px;overflow-y:auto;display:none"></div>
  `,
  init: () => {
    document.getElementById('df-run').onclick = () => {
      const a = document.getElementById('df-a').value.split('\n');
      const b = document.getElementById('df-b').value.split('\n');
      const max = Math.max(a.length, b.length);
      let html = '';
      for (let i = 0; i < max; i++) {
        const la = a[i], lb = b[i];
        if (la === lb) html += `<div class="diff-line diff-same">  ${(la || '').replace(/</g, '&lt;')}</div>`;
        else {
          if (la !== undefined) html += `<div class="diff-line diff-rem">- ${la.replace(/</g, '&lt;')}</div>`;
          if (lb !== undefined) html += `<div class="diff-line diff-add">+ ${lb.replace(/</g, '&lt;')}</div>`;
        }
      }
      const out = document.getElementById('df-out');
      out.innerHTML = html;
      out.style.display = 'block';
    };
  }
};

/* ─── WORD & CHARACTER COUNTER ─── */
window.TOOL_RENDERERS['word-count'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Text</label><textarea id="wc-in" class="form-control" placeholder="Start typing or paste text..."></textarea></div>
    <div class="stats-row" id="wc-stats">
      <div class="stat-item"><strong id="wc-w">0</strong><span>Words</span></div>
      <div class="stat-item"><strong id="wc-c">0</strong><span>Characters</span></div>
      <div class="stat-item"><strong id="wc-s">0</strong><span>Sentences</span></div>
      <div class="stat-item"><strong id="wc-p">0</strong><span>Paragraphs</span></div>
      <div class="stat-item"><strong id="wc-r">0 min</strong><span>Read Time</span></div>
    </div>
  `,
  init: () => {
    document.getElementById('wc-in').addEventListener('input', (e) => {
      const t = e.target.value;
      const words = t.trim() ? t.trim().split(/\s+/).length : 0;
      document.getElementById('wc-w').textContent = words;
      document.getElementById('wc-c').textContent = t.length;
      document.getElementById('wc-s').textContent = t.trim() ? t.split(/[.!?]+/).filter(Boolean).length : 0;
      document.getElementById('wc-p').textContent = t.trim() ? t.split(/\n+/).filter(Boolean).length : 0;
      document.getElementById('wc-r').textContent = Math.max(1, Math.ceil(words / 200)) + ' min';
    });
  }
};

/* ─── CASE CONVERTER ─── */
window.TOOL_RENDERERS['case-conv'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Text</label><textarea id="cc-in" class="form-control" placeholder="Enter text to convert..."></textarea></div>
    <div class="btn-row">
      <button type="button" class="btn btn-secondary" onclick="window._cc('upper')">UPPERCASE</button>
      <button type="button" class="btn btn-secondary" onclick="window._cc('lower')">lowercase</button>
      <button type="button" class="btn btn-secondary" onclick="window._cc('title')">Title Case</button>
      <button type="button" class="btn btn-secondary" onclick="window._cc('camel')">camelCase</button>
      <button type="button" class="btn btn-secondary" onclick="window._cc('snake')">snake_case</button>
      <button type="button" class="btn btn-secondary" onclick="window._cc('kebab')">kebab-case</button>
    </div>
  `,
  init: () => {
    window._cc = (mode) => {
      const el = document.getElementById('cc-in');
      const v = el.value;
      if (mode === 'upper') el.value = v.toUpperCase();
      else if (mode === 'lower') el.value = v.toLowerCase();
      else if (mode === 'title') el.value = v.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      else if (mode === 'camel') el.value = v.toLowerCase().replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase());
      else if (mode === 'snake') el.value = v.trim().toLowerCase().replace(/\s+/g, '_');
      else if (mode === 'kebab') el.value = v.trim().toLowerCase().replace(/\s+/g, '-');
    };
  }
};

/* ─── REMOVE EXTRA SPACES ─── */
window.TOOL_RENDERERS['clean-space'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Text</label><textarea id="cs-in" class="form-control" placeholder="Paste messy text..."></textarea></div>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="cs-run">Clean Whitespace</button>
      <button type="button" class="btn btn-secondary" id="cs-copy">Copy</button>
    </div>
  `,
  init: () => {
    const inp = document.getElementById('cs-in');
    document.getElementById('cs-run').onclick = () => {
      inp.value = inp.value.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
    };
    document.getElementById('cs-copy').onclick = () => navigator.clipboard.writeText(inp.value);
  }
};

/* ─── LOREM IPSUM GENERATOR ─── */
window.TOOL_RENDERERS['lorem-gen'] = {
  html: () => `
    <div class="form-group"><label class="form-label">Paragraphs</label><input type="number" id="lg-cnt" class="form-control" value="3" min="1" max="20"></div>
    <div class="btn-row" style="margin-bottom:14px">
      <button type="button" class="btn btn-primary" id="lg-run">Generate</button>
      <button type="button" class="btn btn-secondary" id="lg-copy">Copy</button>
    </div>
    <textarea id="lg-out" class="form-control" readonly></textarea>
  `,
  init: () => {
    const P = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.';
    const gen = () => {
      const n = Math.min(20, Math.max(1, parseInt(document.getElementById('lg-cnt').value, 10) || 3));
      document.getElementById('lg-out').value = Array.from({ length: n }, () => P).join('\n\n');
    };
    document.getElementById('lg-run').onclick = gen;
    document.getElementById('lg-copy').onclick = () => navigator.clipboard.writeText(document.getElementById('lg-out').value);
    gen();
  }
};
