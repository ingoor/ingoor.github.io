/**
 * Hebrew Typing Trainer: keeps the results and recent texts of all devices in this Google Sheet.
 * The app sends its changes to doPost and gets back what changed elsewhere.
 * How to set it up: see README.md in this folder. Run setup() once, then deploy as a web app.
 *
 * @OnlyCurrentDoc
 */
const APP = 'https://ingoor.github.io/hebrew-typing-trainer.html';
const APP_ID = 'hebrew-typing-trainer', CONNECT = 'Connect', DESCRIPTION = 'Filled in by the Hebrew Typing Trainer';
/* The last four columns of every tab are hidden and belong to the script. "Data" is what counts:
   the columns before it only show it in a readable form. */
const OWN = ['Data', 'Id', 'Changed', 'Revision'];
const MAX_TEXTS = 20, MAX_ENTRIES = 100;
const DATE = 'yyyy-mm-dd hh:mm', TEXT = '@', INT = '#,##0';

/* p = progress (one row per text), l = letter statistics (one row per text), b = badges, t = recent texts (the last 20) */
const TABS = {
  p: { name: 'Sessions', clean: cleanSession,
    cols: [['Started', DATE, 130], ['Device', TEXT, 130], ['Mode', TEXT, 90], ['Letters typed', INT, 100], ['Wrong', INT, 70], ['Accuracy', '0%', 80],
      ['Letters/min', '0', 90], ['Minutes', '0.0', 80], ['Text completed', TEXT, 110], ['Longest run without a mistake', INT, 200]],
    show: d => [day(d.t), lit(d.dev), d.mode === 'auto' ? 'Auto' : 'Manual', d.k, d.e, d.k ? (d.k - d.e) / d.k : '',
      d.ms >= 5000 ? (d.k - d.e) / (d.ms / 60000) : '', d.ms ? d.ms / 60000 : '', d.done ? 'yes' : 'no', d.run == null ? '' : d.run] },
  l: { name: 'Letters', clean: cleanLetters,
    cols: [['Started', DATE, 130], ['Device', TEXT, 130], ['Mode', TEXT, 90], ['Tries', INT, 80], ['Wrong', INT, 70], ['Most often wrong', TEXT, 320]],
    show: d => [d.count ? 'Earlier' : day(d.t), lit(d.dev), d.count ? d.count + ' sessions' : d.mode === 'auto' ? 'Auto' : 'Manual',
      sum(Object.values(d.att)), sum(Object.values(d.miss).map(m => m.n)), lit(worst(d.miss))] },
  b: { name: 'Badges', clean: cleanBadge,
    cols: [['Badge', TEXT, 160], ['Earned', DATE, 130], ['Device', TEXT, 130]],
    show: d => [lit(d.name), day(d.t), lit(d.dev)] },
  t: { name: 'Texts', clean: cleanText, later: true,
    cols: [['Last used', DATE, 130], ['Device', TEXT, 130], ['Kind', TEXT, 100], ['Text', TEXT, 600]],
    show: d => [day(d.t), lit(d.dev), d.gone ? 'Removed' : d.mode === 'auto' ? 'Auto Suggest' : 'Own text', d.gone ? '' : lit((d.text || '').slice(0, 300).replace(/\s+/g, ' '))] }
};

/* ── Requests from the app ── */
function doGet() {
  return ContentService.createTextOutput('This address is used by the Hebrew Typing Trainer app. There is nothing to see here.');
}

function doPost(e) {
  let answer;
  try {
    const q = JSON.parse(e.postData.contents), props = PropertiesService.getScriptProperties(), key = props.getProperty('KEY');
    if (!key || q.key !== key) answer = { error: 'key' };
    else if (q.app !== APP_ID) answer = { error: 'script', message: 'This sheet belongs to the Hebrew Typing Trainer, not to this app.' };
    else {
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(25000)) answer = { error: 'busy' };
      else try { answer = sync(q, props, Date.now()); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
    }
  } catch (err) {
    console.error(err && err.stack || err);
    answer = { error: 'script', message: String(err && err.message || err) };
  }
  if (answer.ok) answer.app = APP_ID;
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

function sync(q, props, now) {
  const book = SpreadsheetApp.getActiveSpreadsheet(), device = text(q.dev, 40) || 'unknown', limit = now + 6e4;
  const tables = {};
  for (const kind in TABS) tables[kind] = readTab(book, kind);
  const old = Math.max(num(props.getProperty('REV')), ...Object.values(tables).map(t => t.rev)), rev = old + 1;
  const wipes = Object.assign({ p: { t: 0, rev: 0 }, l: { t: 0, rev: 0 } }, json(props.getProperty('WIPES')));
  let changed = false;

  /* "Reset all" was pressed on a device: everything up to that moment goes, for all devices */
  for (const kind of ['p', 'l']) {
    const t = Math.min(num(q.wipe && q.wipe[kind]), limit);
    if (t <= wipes[kind].t) continue;
    wipes[kind] = { t, rev }; changed = true;
    wipe(tables[kind], t);
    if (kind === 'p') wipe(tables.b, t);
  }

  const sent = {};
  for (const kind in TABS) {
    sent[kind] = new Set();
    const table = tables[kind], items = q.items && Array.isArray(q.items[kind]) ? q.items[kind] : [];
    for (const it of items) {
      if (!it || typeof it.id !== 'string' || !/^[\w-]{1,60}$/.test(it.id)) continue;
      const d = TABS[kind].clean(it.d), u = Math.min(num(it.u), limit) || 1, row = table.byId.get(it.id);
      if (!d) continue;
      if (kind === 't') d.t = u;
      sent[kind].add(it.id);
      if (!row) { d.dev = device; table.add({ id: it.id, u, d, dirty: true }); continue; }
      const had = table.data(row);
      /* A badge keeps the earliest date. For everything else the later state counts:
         results come from one device only, and a text moves up when it is used again. */
      if (kind === 'b' ? d.t >= had.t : u <= row.u) continue;
      d.dev = kind === 'b' || kind === 't' ? device : had.dev;
      row.u = u;
      if (JSON.stringify(d) !== JSON.stringify(had)) { row.d = d; row.dirty = true; }
    }
    if (kind === 't') trimTexts(table);
    if (writeTab(table, rev)) changed = true;
  }
  if (changed) {
    props.setProperty('WIPES', JSON.stringify(wipes));
    props.setProperty('REV', String(rev));
  }

  const top = changed ? rev : old, uid = props.getProperty('UID'), w = q.w || {};
  /* A device that knows another sheet, a later state than this one, or not yet the last reset, gets everything */
  const since = q.uid === uid && num(q.since) <= top && num(w.p) === wipes.p.rev && num(w.l) === wipes.l.rev ? num(q.since) : 0;
  const items = {};
  for (const kind in TABS) {
    const table = tables[kind], out = table.rows.filter(r => r.rev > since || sent[kind].has(r.id));
    table.load(out);
    items[kind] = out.map(r => ({ id: r.id, u: r.u, d: table.data(r) }));
  }
  return { ok: true, now, uid, rev: top, full: since === 0, url: book.getUrl(), wipe: wipes, items };
}

/* ── Checking what arrives ── */
function cleanSession(d) {
  if (!d || !num(d.k)) return null;
  const o = { t: num(d.t), last: num(d.last) || num(d.t), k: num(d.k), e: Math.min(num(d.e), num(d.k)), mode: d.mode === 'auto' ? 'auto' : 'manual' };
  /* Sessions from before speed was measured have no time, run and length. They stay without them. */
  if (typeof d.ms === 'number') o.ms = num(d.ms);
  if (typeof d.run === 'number') o.run = num(d.run);
  if (typeof d.len === 'number') o.len = num(d.len);
  if (d.done) o.done = true;
  return o;
}
function cleanLetters(d) {
  if (!d || typeof d.att !== 'object' || typeof d.miss !== 'object' || !d.att || !d.miss) return null;
  const o = { t: num(d.t), mode: d.mode === 'auto' ? 'auto' : 'manual', att: {}, miss: {} };
  if (num(d.count)) o.count = num(d.count);
  for (const c in d.att) if (c.length <= 8 && num(d.att[c])) o.att[c] = num(d.att[c]);
  for (const c in d.miss) {
    const m = d.miss[c];
    if (c.length > 8 || !m || !num(m.n)) continue;
    o.miss[c] = { n: num(m.n), inst: {} };
    for (const x in m.inst || {}) if (x.length <= 8 && num(m.inst[x])) o.miss[c].inst[x] = num(m.inst[x]);
  }
  /* A cell holds 50,000 characters. Only a very long history could reach that: then the rarest mix-ups are left out. */
  for (let least = 1; JSON.stringify(o).length > 45000; least *= 2)
    for (const m of Object.values(o.miss)) for (const x in m.inst) if (m.inst[x] <= least) delete m.inst[x];
  return o;
}
function cleanBadge(d) {
  return d && num(d.t) ? { t: num(d.t), name: text(d.name, 60) } : null;
}

function cleanText(d) {
  if (!d || !num(d.t)) return null;
  if (d.gone) return { t: num(d.t), gone: true };
  const o = { t: num(d.t), mode: d.mode === 'auto' ? 'auto' : 'manual', text: typeof d.text === 'string' ? d.text : '' };
  return o.text && JSON.stringify(o).length < 49000 ? o : null;
}

/* ── Reading and writing the tabs ── */
function readTab(book, kind) {
  const spec = TABS[kind], sheet = book.getSheetByName(spec.name) || (spec.later ? prepareTab(book, spec, Object.keys(TABS).indexOf(kind)) : null);
  if (!sheet) throw new Error('The tab "' + spec.name + '" is missing. Run setup again.');
  const at = spec.cols.length + 1, last = sheet.getLastRow(), table = { spec, sheet, at, rows: [], byId: new Map(), rev: 0, clear: false };
  table.add = r => { table.rows.push(r); table.byId.set(r.id, r); };
  /* The data itself is only read for the rows that are needed, neighbouring rows in one go */
  table.load = rows => {
    const need = rows.filter(r => !r.d).sort((a, b) => a.at - b.at);
    for (const g of groups(need)) sheet.getRange(g[0].at, at, g.length, 1).getValues().forEach((c, i) => {
      g[i].d = spec.clean(json(c[0])) || { t: 0, k: 0, e: 0, att: {}, miss: {} };
      g[i].d.dev = text((json(c[0]) || {}).dev, 40);
    });
  };
  table.data = r => { if (!r.d) table.load([r]); return r.d; };
  if (last > 1) sheet.getRange(2, at + 1, last - 1, 3).getValues().forEach((c, i) => {
    const r = { at: i + 2, id: text(c[0], 60), u: num(c[1]), rev: num(c[2]) };
    if (!r.id || table.byId.has(r.id)) return;
    table.rev = Math.max(table.rev, r.rev);
    table.add(r);
  });
  return table;
}

function wipe(table, t) {
  table.load(table.rows);
  const stay = table.rows.filter(r => r.d.t > t);
  if (stay.length === table.rows.length) return;
  table.rows = []; table.byId.clear(); table.clear = true;
  for (const r of stay) table.add(r);
}

/* Everything older than the 20th text goes. A removed text stays until then, so that every device hears of it. The app has the same rule. */
function trimTexts(table) {
  if (table.rows.length <= MAX_TEXTS) return;
  table.load(table.rows);
  const stay = [];
  let n = 0;
  for (const r of table.rows.slice().sort((a, b) => b.d.t - a.d.t)) {
    if (n === MAX_TEXTS || stay.length === MAX_ENTRIES) break;
    stay.push(r);
    if (!r.d.gone) n++;
  }
  if (stay.length === table.rows.length) return;
  table.rows = []; table.byId.clear(); table.clear = true;
  for (const r of stay) table.add(r);
}

function writeTab(table, rev) {
  const { spec, sheet, at } = table, width = at + OWN.length - 1;
  if (table.clear) {
    if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, width).clearContent();
    for (const r of table.rows) delete r.at;
  }
  for (const r of table.rows) if (r.dirty) r.rev = rev;
  const cells = r => [...spec.show(r.d), lit(JSON.stringify(r.d)), lit(r.id), r.u, r.rev];
  const old = table.rows.filter(r => r.dirty && r.at).sort((a, b) => a.at - b.at);
  for (const g of groups(old)) sheet.getRange(g[0].at, 1, g.length, width).setValues(g.map(cells));
  const add = table.rows.filter(r => !r.at);
  if (add.length) {
    add.sort((a, b) => a.d.t - b.d.t);
    const from = sheet.getLastRow() + 1, short = from + add.length - 1 - sheet.getMaxRows();
    if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short + 200);
    sheet.getRange(from, 1, add.length, width).setValues(add.map(cells));
    add.forEach((r, i) => { r.at = from + i; });
  }
  return table.clear || old.length > 0 || add.length > 0;
}

function groups(rows) {
  const out = [];
  for (const r of rows) {
    const g = out[out.length - 1];
    if (g && g[g.length - 1].at === r.at - 1) g.push(r); else out.push([r]);
  }
  return out;
}

/* ── Small helpers ── */
function num(x) { const n = Number(x); return isFinite(n) && n > 0 ? n : 0; }
function sum(a) { return a.reduce((x, y) => x + y, 0); }
function text(x, n) { return x == null ? '' : String(x).trim().slice(0, n); }
function json(x) { try { return JSON.parse(x); } catch (e) { return null; } }
function day(t) { return t ? new Date(t) : ''; }
/* The leading apostrophe makes Sheets keep the text as it is, so that it never turns into a formula, number or date */
function lit(s) { return s ? "'" + s : ''; }
function worst(miss) {
  const name = c => c === ' ' ? 'Space' : c === '\n' ? 'Enter' : c;
  return Object.entries(miss).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([c, m]) => name(c) + ' ' + m.n + '×').join(', ');
}

/* ── Run once: prepares the tabs and makes the secret key. Running it again changes nothing that is already there. ── */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet(), props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', secret());
  if (!props.getProperty('UID')) props.setProperty('UID', Utilities.getUuid());

  Object.values(TABS).forEach((spec, i) => prepareTab(book, spec, i));
  showConnect(book, props);
}

/* A tab that came with a later version of this script (later: true) is also made at the first sync, without running setup again */
function prepareTab(book, spec, i) {
  const s = book.getSheetByName(spec.name) || book.insertSheet(spec.name, i), shown = spec.cols.length, width = shown + OWN.length;
  if (s.getMaxColumns() < width) s.insertColumnsAfter(s.getMaxColumns(), width - s.getMaxColumns());
  const formats = [...spec.cols.map(c => c[1]), TEXT, TEXT, '0', '0'], n = s.getMaxRows() - 1;
  s.getRange(1, 1, 1, width).setValues([[...spec.cols.map(c => c[0]), ...OWN]]).setFontWeight('bold');
  s.setFrozenRows(1);
  formats.forEach((f, c) => s.getRange(2, c + 1, n, 1).setNumberFormat(f));
  spec.cols.forEach((c, j) => s.setColumnWidth(j + 1, c[2]));
  s.hideColumns(shown + 1, OWN.length);
  if (!s.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) s.protect().setDescription(DESCRIPTION).setWarningOnly(true);
  return s;
}

/* Run this if the link got into the wrong hands: the old link stops working, and every device has to connect again. */
function newKey() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('KEY', secret());
  showConnect(SpreadsheetApp.getActiveSpreadsheet(), props);
}
function secret() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); }
function showConnect(book, props) {
  const s = book.getSheetByName(CONNECT) || book.insertSheet(CONNECT, Object.keys(TABS).length);
  s.setColumnWidth(1, 220); s.setColumnWidth(2, 720);
  s.getRange('A1:A4').setValues([['Connect a device'], ['1. Web app address'], ['2. Secret key'], ['3. Link for your devices']]);
  s.getRange('A1').setFontWeight('bold');
  s.getRange('B1').setValue('Paste the web app address in B2. Then open this sheet on each device and tap the link in B4. Keep the link private.');
  s.getRange('B3').setValue("'" + props.getProperty('KEY'));
  s.getRange('B4').setFormula('=IFERROR(HYPERLINK("' + APP + '#sync="&REGEXEXTRACT(B2,"/s/([A-Za-z0-9_-]+)")&"."&B3),"Paste the web app address in B2 first")');
  s.getRange('B1:B4').setWrap(true);
}
