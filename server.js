const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

function handleRemoveBg(req, res) {
  const apiKey = process.env.CLEARBACKDROP_API_KEY || 'cbk_tVfOUrjKXycnWamXyva-zwBGHMKuigefspLb8uLR';
  const chunks = [];
  let totalBytes = 0;
  const MAX_BYTES = 14 * 1024 * 1024;

  req.on('data', (chunk) => {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BYTES) {
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'File too large. Maximum size is 14MB.' }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const options = {
      hostname: 'clearbackdrop.com',
      path: '/api/v1/remove-background',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'X-Api-Key': apiKey,
        'Content-Type': req.headers['content-type'] || 'application/octet-stream',
        'Content-Length': body.length
      }
    };

    const proxyReq = https.request(options, (proxyRes) => {
      const resChunks = [];
      proxyRes.on('data', (c) => resChunks.push(c));
      proxyRes.on('end', () => {
        const resBody = Buffer.concat(resChunks);
        const ct = proxyRes.headers['content-type'] || 'application/json';
        res.writeHead(proxyRes.statusCode || 500, { 'Content-Type': ct });
        res.end(resBody);
      });
    });

    proxyReq.on('error', (err) => {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Upstream background removal service error: ' + err.message }));
    });

    proxyReq.write(body);
    proxyReq.end();
  });
}

function handleAiChat(req, res) {
  const apiKey = process.env.GEMINI_API_KEY || 'AQ.Ab8RN6KPpeFpQBbcNBRlUVdUf8WN8J4KcCmGn4eI_phqqoV8_Q';
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    let prompt = '';
    try { prompt = JSON.parse(Buffer.concat(chunks).toString()).message || ''; } catch {}
    if (!prompt) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Message required' }));
    }
    const payload = JSON.stringify({
      system_instruction: {
        parts: [{ text: 'You are Navnit AI, the concise assistant for Navnit Tools Suite (https://navnit-tools-suite.onrender.com/), created by Navnit Maurya (BCA Scholar & Full-Stack Developer). Keep replies short (1-3 sentences) and plain text (no markdown). Tools: Background Remover (ClearBackdrop AI), Image Compressor, JPG/PNG to PDF, PDF Merger, PDF Splitter, QR Code Generator, Password Generator, JSON Formatter. Other websites: Portfolio (https://navnit-tech.onrender.com/) and BCA Hub (https://navnit-bca-hub.onrender.com/). Contact: Email navnitmaurya60@gmail.com, Instagram @mr.navnit.01 (https://www.instagram.com/mr.navnit.01/), Telegram @trader000162 (https://t.me/trader000162).' }]
      },
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    });
    const options = {
      hostname: 'generativelanguage.googleapis.com',
      path: '/v1beta/models/gemini-2.5-flash:generateContent',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'Content-Length': Buffer.byteLength(payload)
      }
    };
    const apiReq = https.request(options, (apiRes) => {
      const rChunks = [];
      apiRes.on('data', (c) => rChunks.push(c));
      apiRes.on('end', () => {
        try {
          const data = JSON.parse(Buffer.concat(rChunks).toString());
          const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Ask me about Navnit Tools Suite!';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ reply }));
        } catch {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'AI response parse error' }));
        }
      });
    });
    apiReq.on('error', (e) => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    });
    apiReq.write(payload);
    apiReq.end();
  });
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURI(req.url.split('?')[0]);

  if (req.method === 'POST' && urlPath === '/api/remove-bg') {
    return handleRemoveBg(req, res);
  }
  if (req.method === 'POST' && urlPath === '/api/ai-chat') {
    return handleAiChat(req, res);
  }

  let reqPath = urlPath;
  if (reqPath === '/' || reqPath === '') {
    reqPath = '/index.html';
  }

  const filePath = path.join(PUBLIC_DIR, reqPath);

  // Security: prevent directory traversal
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('403 Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const fallbackIndex = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(fallbackIndex, (err2, content) => {
        if (err2) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('404 Not Found');
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'X-Content-Type-Options': 'nosniff'
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Navnit Tools Suite server running at http://localhost:${PORT}`);
});
