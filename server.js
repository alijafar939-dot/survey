// Local survey server: serves the form on the Wi-Fi, keeps the answers on this computer only.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const QR = require('qrcode');
const SURVEY = require('./survey.js');

function create(dataDir, publicDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const fAtt = path.join(dataDir, 'attendance.json'), fData = path.join(dataDir, 'responses.json'), fConf = path.join(dataDir, 'config.json');
  const load = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  let responses = load(fData, []), conf = load(fConf, {}), attend = load(fAtt, []);
  const save = (f, o) => { const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(o)); fs.renameSync(t, f); };
  const flat = []; SURVEY.sections.forEach(s => s.items.forEach(x => flat.push(x)));
  const title = () => (conf.title && conf.title.trim()) || SURVEY.title;
  let port = 0, server = null;

  function lanUrls() {
    const out = [];
    const ifs = os.networkInterfaces();
    for (const name of Object.keys(ifs)) for (const a of ifs[name] || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      out.push({ name, url: `http://${a.address}:${port}/` });
    }
    out.sort((a, b) => (/wi-?fi|wlan|wireless/i.test(b.name) ? 1 : 0) - (/wi-?fi|wlan|wireless/i.test(a.name) ? 1 : 0));
    return out;
  }
  function stats() {
    const N = responses.length;
    const avgs = flat.map((_, i) => N ? responses.reduce((a, r) => a + r.r[i], 0) / N : 0);
    const dist = flat.map((_, i) => [1, 2, 3, 4, 5].map(v => responses.filter(r => r.r[i] === v).length));
    const all = N ? avgs.reduce((a, b) => a + b, 0) / flat.length : 0;
    const sat = N ? responses.reduce((a, r) => a + r.r.filter(v => v >= 4).length, 0) / (N * flat.length) * 100 : 0;
    const open = SURVEY.open.map((q, qi) => ({ q, items: responses.map(r => (r.open || [])[qi]).filter(Boolean) }));
    return { count: N, avgs, dist, all, sat, open, statements: flat };
  }
  async function xlsx() {
    const ExcelJS = require('exceljs'); const wb = new ExcelJS.Workbook();
    wb.creator = 'جامع الاستبانات - م.ج. علي جعفر علي';
    const st = stats(), navy = 'FF0F2A43', head = { font: { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Tahoma' }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } }, alignment: { horizontal: 'center', vertical: 'middle', wrapText: true } };
    const s1 = wb.addWorksheet('الملخص', { views: [{ rightToLeft: true }] });
    s1.addRow([title()]).font = { bold: true, size: 14, name: 'Tahoma' }; s1.mergeCells('A1:G1'); s1.getRow(1).alignment = { wrapText: true, vertical: 'middle' }; s1.getRow(1).height = 40;
    s1.addRow(['عدد المشاركين', st.count]); s1.addRow(['المتوسط العام (من 5)', +st.all.toFixed(2)]); s1.addRow(['نسبة الرضا (درجة 4 و5)', Math.round(st.sat) + '%']); s1.addRow([]);
    const h = s1.addRow(['ت', 'العبارة', 'المتوسط', '1', '2', '3', '4', '5']); h.eachCell(c => Object.assign(c, head));
    flat.forEach((t, i) => s1.addRow([i + 1, t, +st.avgs[i].toFixed(2), ...st.dist[i]]));
    s1.columns = [{ width: 6 }, { width: 52 }, { width: 10 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 }];
    s1.eachRow((r, n) => { if (n > 1) r.eachCell(c => { c.font = Object.assign({ name: 'Tahoma' }, c.font || {}); if (n >= 7) c.alignment = { horizontal: c.col === 2 ? 'right' : 'center', vertical: 'middle', wrapText: true }; }); });
    const s2 = wb.addWorksheet('الإجابات', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
    const hr = s2.addRow(['ت', 'الوقت', 'سنوات التدريس', ...flat.map((_, i) => 'ع' + (i + 1)), ...SURVEY.open.map((_, i) => 'مفتوح ' + (i + 1))]); hr.eachCell(c => Object.assign(c, head));
    responses.forEach((r, i) => { const d = new Date(r.ts); s2.addRow([i + 1, d.toLocaleString('en-GB'), r.years || '', ...r.r, ...(r.open || [])]); });
    s2.columns.forEach((c, i) => { c.width = i === 1 ? 20 : i < 3 ? 16 : i < 3 + flat.length ? 6 : 34; });
    s2.eachRow(r => r.eachCell(c => { c.font = Object.assign({ name: 'Tahoma' }, c.font || {}); if (!c.alignment) c.alignment = { vertical: 'top', wrapText: true }; }));
    const s4 = wb.addWorksheet('الحضور', { views: [{ rightToLeft: true }] });
    s4.addRow(['ت', 'الاسم (للحضور فقط - غير مرتبط بالتقييم)']).eachCell(c => Object.assign(c, head));
    attend.map(a => a.name).sort((x, y) => x.localeCompare(y, 'ar')).forEach((n, i) => s4.addRow([i + 1, n])); s4.columns = [{ width: 6 }, { width: 44 }];
    const s3 = wb.addWorksheet('نص العبارات', { views: [{ rightToLeft: true }] });
    s3.addRow(['الرمز', 'العبارة']).eachCell(c => Object.assign(c, head)); flat.forEach((t, i) => s3.addRow(['ع' + (i + 1), t])); s3.columns = [{ width: 10 }, { width: 60 }];
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  const PASS = process.env.ADMIN_PASSWORD || '';
  const isLocal = req => { if (!PASS) return false; const m = /^Basic (.+)$/.exec(req.headers.authorization || ''); if (!m) return false; const p = Buffer.from(m[1], 'base64').toString('utf8'); const pw = p.slice(p.indexOf(':') + 1); const a = Buffer.from(pw), b = Buffer.from(PASS); return a.length === b.length && require('crypto').timingSafeEqual(a, b); };
  function body(req, max = 120000) {
    return new Promise((res, rej) => { let b = '', n = 0; req.on('data', d => { n += d.length; if (n > max) { rej(new Error('big')); req.destroy(); } else b += d; }); req.on('end', () => res(b)); req.on('error', rej); });
  }
  const send = (res, code, type, data, extra) => { res.writeHead(code, Object.assign({ 'Content-Type': type, 'Cache-Control': 'no-store' }, extra || {})); res.end(data); };
  const json = (res, o, code = 200) => send(res, code, 'application/json; charset=utf-8', JSON.stringify(o));
  const page = f => fs.readFileSync(path.join(publicDir, f), 'utf8');
  const safeJson = o => JSON.stringify(o).replace(/</g, '\\u003c');

  async function handle(req, res) {
    const u = new URL(req.url, 'http://x'), p = u.pathname;
    try {
      if (req.method === 'GET' && p === '/') return send(res, 200, 'text/html; charset=utf-8', page('form.html').replace('/*__SURVEY__*/', safeJson({ title: title(), org: SURVEY.org, sections: SURVEY.sections, open: SURVEY.open, years: SURVEY.years })));
      if (req.method === 'POST' && p === '/api/submit') {
        const d = JSON.parse(await body(req));
        const ok = d && /^[A-Za-z0-9-]{8,64}$/.test(d.token || '') && Array.isArray(d.r) && d.r.length === flat.length && d.r.every(v => Number.isInteger(v) && v >= 1 && v <= 5);
        if (!ok) return json(res, { ok: false }, 400);
        const cl = (s, n) => String(s || '').slice(0, n).trim();
        const rec = { token: d.token, ts: Date.now(), r: d.r, years: SURVEY.years.includes(d.years) ? d.years : '', open: SURVEY.open.map((_, i) => cl((d.open || [])[i], 600)) };
        const i = responses.findIndex(x => x.token === rec.token);
        if (i >= 0) responses[i] = rec; else if (responses.length < 5000) responses.push(rec); else return json(res, { ok: false }, 429);
        save(fData, responses); return json(res, { ok: true });
      }
      if (req.method === 'POST' && p === '/api/attend') {
        const d = JSON.parse(await body(req, 2000)); const nm = String(d.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        if (nm.length < 3) return json(res, { ok: false }, 400);
        const key = nm.replace(/[\u064B-\u0652\u0640]/g, '').toLowerCase();
        if (!attend.some(a => a.k === key)) { if (attend.length >= 5000) return json(res, { ok: false }, 429); attend.push({ k: key, name: nm }); save(fAtt, attend); }
        return json(res, { ok: true });
      }
      if (p.startsWith('/admin')) {
        if (!isLocal(req)) return send(res, 401, 'text/plain; charset=utf-8', 'يلزم كلمة السر', { 'WWW-Authenticate': 'Basic realm="admin", charset="UTF-8"' });
        if (p === '/admin' || p === '/admin/') return send(res, 200, 'text/html; charset=utf-8', page('admin.html'));
        if (p === '/admin/api/info') return json(res, { attend: attend.length, port, urls: [{ name: 'الإنترنت', url: (req.headers['x-forwarded-proto'] || 'https').split(',')[0] + '://' + req.headers.host + '/' }], count: responses.length, title: title(), defaultTitle: SURVEY.title });
        if (p === '/admin/api/results') return json(res, stats());
        if (p === '/admin/qr.svg') { const t = u.searchParams.get('u') || ''; if (!/^https?:\/\/[A-Za-z0-9.:-]+\/$/.test(t)) return send(res, 400, 'text/plain', 'bad'); return send(res, 200, 'image/svg+xml', await QR.toString(t, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0F2A43', light: '#FFFFFF' } })); }
        if (req.method === 'POST' && p === '/admin/api/config') { const d = JSON.parse(await body(req)); conf.title = String(d.title || '').slice(0, 300); save(fConf, conf); return json(res, { ok: true, title: title() }); }
        if (req.method === 'POST' && p === '/admin/api/clear') { const d = JSON.parse(await body(req)); if (d.confirm !== 'DELETE') return json(res, { ok: false }, 400); attend = []; save(fAtt, attend); responses = []; save(fData, responses); return json(res, { ok: true }); }
        if (p === '/admin/export.xlsx') { const b = await xlsx(); return send(res, 200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', b, { 'Content-Disposition': 'attachment; filename="survey-results.xlsx"' }); }
      }
      send(res, 404, 'text/plain; charset=utf-8', 'غير موجود');
    } catch (e) { try { json(res, { ok: false }, 400); } catch (x) {} }
  }
  function start(first = 8080) {
    return new Promise((resolve, reject) => {
      let p = first;
      const tryListen = () => {
        server = http.createServer(handle);
        server.once('error', e => { if (e.code === 'EADDRINUSE' && p < first + 30) { p++; tryListen(); } else reject(e); });
        server.listen(p, '0.0.0.0', () => { port = p; resolve(p); });
      };
      tryListen();
    });
  }
  return { start, stop: () => server && server.close(), port: () => port, stats, xlsx, _data: () => responses };
}
if (require.main === module) {
  if (!process.env.ADMIN_PASSWORD) { console.error('ضع ADMIN_PASSWORD'); process.exit(1); }
  const srv = create(process.env.DATA_DIR || path.join(__dirname, 'data'), path.join(__dirname, 'public'));
  srv.start(+process.env.PORT || 8080).then(p => console.log('listening', p));
}
module.exports = { create };
