// 综合 HTTPS 服务器：静态文件 + 日志中继（零依赖、Windows 一键）
// 用法: node server.js
// 手机访问 https://<电脑IP>:8080

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');

const PORT = parseInt(process.env.PORT, 10) || 8080;
const DIR = path.resolve(__dirname, '..');
const PFX_PATH = path.join(os.tmpdir(), 'quiz-server.pfx');
const PFX_META = path.join(os.tmpdir(), 'quiz-server.meta.json');

// ========== 证书口令：环境变量 > 本地随机口令文件（不再硬编码） ==========
function getCertPass() {
  if (process.env.QUIZ_CERT_PASS) return process.env.QUIZ_CERT_PASS;
  var meta = readJsonFile(PFX_META);
  if (meta && meta.pass) return meta.pass;
  var pass = crypto.randomBytes(18).toString('hex');
  writeJsonFile(PFX_META, { pass: pass });
  return pass;
}

function readJsonFile(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}
function writeJsonFile(p, v) {
  try { fs.writeFileSync(p, JSON.stringify(v), { mode: 0o600 }); } catch (e) {}
}

// ========== 用 PowerShell 生成自签名证书（PFX 格式） ==========
function ensureCertificate(ip) {
  var meta = readJsonFile(PFX_META) || {};
  var pass = getCertPass();

  // 证书已存在但 IP 变了（换网络 / 换机器），重新生成，否则手机端必然证书不匹配
  if (fs.existsSync(PFX_PATH) && meta.ip === ip) return { ok: true, pass: pass };
  if (fs.existsSync(PFX_PATH)) {
    try { fs.unlinkSync(PFX_PATH); } catch (e) {}
  }

  console.log('  正在生成自签名证书...');
  var psScript = path.join(os.tmpdir(), 'gen-cert.ps1');
  var psContent = `
$ErrorActionPreference = 'Stop'
$cert = New-SelfSignedCertificate -Subject "CN=${ip}" -CertStoreLocation Cert:\\CurrentUser\\My -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears(10)
$bytes = $cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pkcs12, "${pass}")
[System.IO.File]::WriteAllBytes("${PFX_PATH.replace(/\\/g, '\\\\')}", $bytes)
`;
  try {
    fs.writeFileSync(psScript, psContent, 'utf8');
    cp.execSync('powershell -NoProfile -ExecutionPolicy Bypass -File "' + psScript + '"', { timeout: 20000 });
    if (!fs.existsSync(PFX_PATH)) throw new Error('PFX 未生成');
    meta.ip = ip;
    meta.pass = pass;
    writeJsonFile(PFX_META, meta);
    console.log('  证书已生成');
  } catch (e) {
    console.error('  证书生成失败:', String(e.message || e).substring(0, 120));
    return { ok: false, pass: pass };
  } finally {
    try { fs.unlinkSync(psScript); } catch (e) {}
  }
  return { ok: true, pass: pass };
}

// ========== MIME ==========
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico':  'image/x-icon', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm', '.data': 'application/octet-stream', '.tflite': 'application/octet-stream',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.task': 'application/octet-stream',
};

// 可 gzip 的类型（字体/wasm 也压，体积收益明显）
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.wasm', '.data', '.task']);
const gzipCache = new Map(); // key: filePath + mtime + size -> Buffer
const GZIP_CACHE_MAX = 24;

// ========== 状态行 + 日志缓存 + 摄像头代理 ==========
var panelState = { type: '-', cursor: '-', confirmed: '-', beta: 0 };
var logBuffer = [];
var camFrameBuffer = null; // 最新摄像头帧 (Buffer)
var gestureBuffer = null;  // 最新手势指令
var camFrameCount = 0;

function renderPanel() {
  var s = panelState;
  var line = 'motion β: ' + s.beta.toFixed(1) + '°  type: ' + s.type + '  cursor: ' + s.cursor + '  confirmed: ' + s.confirmed;
  process.stdout.write('\r\x1b[K' + line);
}

// ========== 请求处理 ==========
function handleRequest(req, res) {
  var urlPath = (req.url || '/').split('?')[0];

  // 状态面板 (POST: 手机上报 | GET: 面板拉取)
  if (urlPath === '/state' || urlPath === '/state/') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'POST') {
      let body = '';
      req.on('data', c => body += c);
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          if (data.type) panelState.type = data.type;
          if (data.cursor) panelState.cursor = data.cursor;
          if (data.confirmed) panelState.confirmed = data.confirmed;
          if (data.beta) panelState.beta = data.beta;
          renderPanel();
        } catch(e) {}
        res.writeHead(200);
        res.end('ok');
      });
      return;
    }
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(panelState));
      return;
    }
  }

  // 日志中继
  if (req.method === 'POST' && (urlPath === '/log' || urlPath === '/log/')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        console.log('[%s] %s', new Date().toLocaleTimeString(), data.msg || body);
        logBuffer.push({t:Date.now(),m:data.msg||body});
        if(logBuffer.length>50)logBuffer=logBuffer.slice(-50);
      } catch(e) { console.log('[手机]', body); }
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }

  // 日志拉取 (GET /logs)
  if (req.method === 'GET' && (urlPath === '/logs' || urlPath === '/logs/')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(logBuffer));
    return;
  }

  // 摄像头帧: POST from phone, GET for panel
  if (urlPath === '/camframe' || urlPath === '/camframe/') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'POST') {
       let body = [];
       req.on('data', c => body.push(c));
       req.on('end', () => {
         camFrameBuffer = Buffer.concat(body);
         camFrameCount++;
         if (camFrameCount % 10 === 1) console.log('[camframe] 收到第 '+camFrameCount+' 帧, 大小='+camFrameBuffer.length);
         res.writeHead(200);
        res.end('ok');
      });
      return;
    }
    if (req.method === 'GET') {
      if (camFrameBuffer) {
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-cache' });
        res.end(camFrameBuffer);
      } else {
        res.writeHead(404);
        res.end('no frame');
      }
      return;
    }
  }

  // 手势指令: POST from panel (计算机), GET for phone
  if (urlPath === '/gesture' || urlPath === '/gesture/') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'POST') {
      let body = '';
      req.on('data', c => body += c);
      req.on('end', () => {
        try { gestureBuffer = JSON.parse(body); } catch(e) { gestureBuffer = { gesture: body }; }
        res.writeHead(200);
        res.end('ok');
      });
      return;
    }
    if (req.method === 'GET') {
      const g = gestureBuffer || { gesture: 'none' };
      gestureBuffer = null; // 一次性读取
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      res.end(JSON.stringify(g));
      return;
    }
  }

  // 静态文件
  serveStatic(req, res, urlPath);
}

function serveStatic(req, res, urlPath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end('Method Not Allowed');
    return;
  }

  var decoded;
  try { decoded = decodeURIComponent(urlPath); } catch (e) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  if (decoded === '/' || decoded === '') decoded = '/index.html';

  var rel = decoded.replace(/^\/+/, '').replace(/\\/g, '/');
  var segments = rel.split('/');
  // 拒绝 dotfile / .git / .. 等：默认不该通过本地静态服务暴露
  for (var i = 0; i < segments.length; i++) {
    if (!segments[i] || segments[i].startsWith('.') || segments[i].indexOf('\0') >= 0) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
  }

  var filePath = path.join(DIR, rel);
  var relCheck = path.relative(DIR, filePath);
  if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, function(err, st) {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    // 缓存校验：ETag = mtime + size
    var etag = 'W/"' + st.mtimeMs.toString(36) + '-' + st.size.toString(36) + '"';
    var ext = path.extname(filePath).toLowerCase();
    // 代码与数据每次走 304 校验，避免更新后仍加载旧脚本/旧数据；二进制资源缓存一天
    var revalidate = ['.html', '.json', '.js', '.mjs', '.css', '.csv'].indexOf(ext) >= 0;
    var cacheControl = revalidate ? 'no-cache' : 'public, max-age=86400';
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { 'ETag': etag, 'Cache-Control': cacheControl });
      res.end();
      return;
    }

    var headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cacheControl,
      'ETag': etag,
      'X-Content-Type-Options': 'nosniff'
    };

    function send(buffer) {
      if (req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return; }
      res.writeHead(200, headers);
      res.end(buffer);
    }

    var acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (acceptsGzip && COMPRESSIBLE.has(ext) && st.size > 1024) {
      var cacheKey = filePath + '|' + st.mtimeMs + '|' + st.size;
      var cached = gzipCache.get(cacheKey);
      if (cached) {
        headers['Content-Encoding'] = 'gzip';
        headers['Vary'] = 'Accept-Encoding';
        send(cached);
        return;
      }
      fs.readFile(filePath, function(readErr, data) {
        if (readErr) { res.writeHead(404); res.end('Not Found'); return; }
        zlib.gzip(data, function(gzErr, gz) {
          if (gzErr) { send(data); return; }
          if (gzipCache.size >= GZIP_CACHE_MAX) gzipCache.clear();
          gzipCache.set(cacheKey, gz);
          headers['Content-Encoding'] = 'gzip';
          headers['Vary'] = 'Accept-Encoding';
          send(gz);
        });
      });
      return;
    }

    fs.readFile(filePath, function(readErr, data) {
      if (readErr) { res.writeHead(404); res.end('Not Found'); return; }
      send(data);
    });
  });
}

// ========== 启动 ==========
const ip = getLocalIP();
const cert = ensureCertificate(ip);

function onListenError(port, err) {
  if (err && err.code === 'EADDRINUSE') {
    console.error('端口 ' + port + ' 已被占用，请先关闭占用程序或设置 PORT 环境变量后重试');
  } else {
    console.error('监听端口 ' + port + ' 失败:', err && err.message);
  }
  process.exit(1);
}

if (cert.ok) {
  // HTTPS 模式
  try {
    const opts = {
      pfx: fs.readFileSync(PFX_PATH),
      passphrase: cert.pass
    };
    https.createServer(opts, handleRequest)
      .on('error', function(e) { onListenError(PORT, e); })
      .listen(PORT, () => {
        startLog(ip, true);
      });
  } catch (e) {
    console.error('  HTTPS 启动失败（证书不可用），请删除临时证书后重试:', String(e.message || e).substring(0, 100));
    http.createServer(handleRequest)
      .on('error', function(err) { onListenError(PORT, err); })
      .listen(PORT, () => {
        startLog(ip, false);
      });
    return;
  }
  // HTTP 重定向到 HTTPS
  http.createServer((req, res) => {
    var host = (req.headers.host || 'localhost').split(':')[0];
    res.writeHead(301, { Location: 'https://' + host + ':' + PORT + req.url });
    res.end();
  }).on('error', function(e) { onListenError(PORT + 1, e); })
    .listen(PORT + 1);
  // HTTP 面板端口（纯本地，无证书限制）
  http.createServer(handleRequest)
    .on('error', function(e) { onListenError(PORT + 2, e); })
    .listen(PORT + 2, '127.0.0.1', () => {
      console.log('  本机面板: http://127.0.0.1:' + (PORT + 2) + '/motion-panel.html');
    });
} else {
  // HTTP 降级
  http.createServer(handleRequest)
    .on('error', function(e) { onListenError(PORT, e); })
    .listen(PORT, () => {
      startLog(ip, false);
    });
}

function startLog(ip, isHttps) {
  renderPanel();
  console.log('');
  console.log('='.repeat(55));
  console.log('  服务器已启动' + (isHttps ? ' (HTTPS)' : ' (HTTP，陀螺仪可能不可用)'));
  console.log('  端口: ' + PORT);
  console.log('  手机访问:');
  console.log('    ' + (isHttps ? 'https' : 'http') + '://' + ip + ':' + PORT);
  if (isHttps) {
    console.log('');
    console.log('  ⚠ 首次访问浏览器会提示"不安全"');
    console.log('     点"高级"→"继续前往"即可');
  }
  console.log('  ===============================');
  console.log('  日志中继已内置，motion.js 自动发送');
  console.log('='.repeat(55));
  console.log('');
}

function getLocalIP() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces))
    for (const iface of ifaces[name])
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
  return '127.0.0.1';
}
