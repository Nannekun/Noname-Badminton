// Server không cần cài thư viện: node server.js
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const PIN = process.env.ADMIN_PIN || '1234';
const FILE = path.join(process.env.DATA_DIR || __dirname, 'data.json');
let db = { members: [], sessions: {} }; // sessions[date] = {cost, att:{id:'yes'|'no'}, paid:{id:true}}
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const save = () => fs.writeFileSync(FILE, JSON.stringify(db, null, 1));
const clients = new Set();
const broadcast = () => clients.forEach(r => r.write('data: x\n\n'));

function dates() { // T2,4,6: 28 ngày trước -> 14 ngày tới
  const out = [], d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 28);
  for (let i = 0; i < 42; i++, d.setDate(d.getDate() + 1)) {
    if ([1, 3, 5].includes(d.getDay())) {
      const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      out.push(k);
    }
  }
  return out;
}
const sess = k => (db.sessions[k] ||= { cost: 0, att: {}, paid: {} });

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 2000\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  if (url === '/api/state') {
    const s = {}; dates().forEach(k => s[k] = sess(k));
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ members: db.members, sessions: s, dates: dates() }));
  }
  if (req.method === 'POST' && url.startsWith('/api/')) {
    let body = ''; req.on('data', c => body += c);
    req.on('end', () => {
      let b = {}; try { b = JSON.parse(body); } catch {}
      let ok = true;
      const admin = b.pin === PIN;
      if (url === '/api/members' && b.name?.trim()) db.members.push({ id: Date.now().toString(36), name: b.name.trim() });
      else if (url === '/api/attend') { const s = sess(b.date); if (b.status) s.att[b.id] = b.status; else delete s.att[b.id]; }
      else if (url === '/api/paid') { const s = sess(b.date); if (b.paid) s.paid[b.id] = true; else delete s.paid[b.id]; }
      else if (url === '/api/cost' && admin) sess(b.date).cost = Math.max(0, +b.cost || 0);
      else if (url === '/api/remove' && admin) db.members = db.members.filter(m => m.id !== b.id);
      else ok = false;
      if (ok) { save(); broadcast(); }
      res.writeHead(ok ? 200 : 403); res.end(ok ? 'ok' : 'forbidden');
    });
    return;
  }
  fs.readFile(path.join(__dirname, 'index.html'), (e, d) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(d); });
}).listen(PORT, '0.0.0.0', () => console.log('Chạy tại http://localhost:' + PORT + '  (PIN admin: ' + PIN + ')'));
