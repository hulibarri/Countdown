// Rat Lab Days — iPhone widget for the Scriptable app
// Reads your countdowns / day counters from Rat-lab-saves (same cloud save as the website).
// Widget parameter (optional): type a name to show just that one item, e.g. "Christmas".

const REPO = 'hulibarri/Rat-lab-saves';
const FILE = 'rat-lab-days.json';
const SITE = 'https://hulibarri.github.io/Countdown/';
const KEY  = 'ratlabdays_token';

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), 'ratlabdays-cache.json');

// ---------- key setup (run once inside the Scriptable app) ----------
if (!Keychain.contains(KEY)) {
  if (config.runsInWidget) {
    const w = new ListWidget();
    w.backgroundColor = new Color('#0f1115');
    const t = w.addText('Open Scriptable and run this script once to add your key.');
    t.textColor = Color.white(); t.font = Font.systemFont(12);
    Script.setWidget(w); Script.complete(); return;
  }
  const a = new Alert();
  a.title = 'Rat Lab Days';
  a.message = 'Paste your Rat-lab-saves GitHub key (same one the website uses).';
  a.addSecureTextField('GitHub key');
  a.addAction('Save');
  await a.present();
  Keychain.set(KEY, a.textFieldValue(0).trim());
}

// ---------- load data ----------
async function loadData() {
  try {
    const r = new Request(`https://saves.ratlabgolf.com/repos/${REPO}/contents/${FILE}`);
    r.headers = { Authorization: 'Bearer ' + Keychain.get(KEY), Accept: 'application/vnd.github.raw+json' };
    const d = await r.loadJSON();
    if (d && Array.isArray(d.items)) { fm.writeString(cachePath, JSON.stringify(d)); return d; }
  } catch (e) {}
  if (fm.fileExists(cachePath)) return JSON.parse(fm.readString(cachePath));
  return { items: [] };
}

// ---------- date math (same as the website) ----------
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
const short = s => parseDay(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function view(it) {
  const t = todayStr();
  if (it.type === 'countdown') {
    const d = dayDiff(t, it.date);
    if (d > 0) return { n: String(d), u: d === 1 ? 'day to go' : 'days to go', sub: short(it.date) };
    if (d === 0) return { n: 'Today', u: '', sub: '🎉' };
    return { n: String(-d), u: 'days ago', sub: short(it.date) };
  }
  const n = dayDiff(it.start, it.stoppedAt || t);
  return { n: String(n), u: n === 1 ? 'day' : 'days', sub: it.stoppedAt ? 'Stopped' : 'Since ' + short(it.start) };
}

// ---------- pick items ----------
const data = await loadData();
const t = todayStr();
const param = (args.widgetParameter || '').trim().toLowerCase();
let items = data.items.filter(i =>
  (i.type === 'countdown' && i.date >= t) || (i.type === 'counter' && !i.stoppedAt));
items.sort((a, b) => {
  if (a.type !== b.type) return a.type === 'countdown' ? -1 : 1;
  return a.type === 'countdown' ? a.date.localeCompare(b.date) : a.start.localeCompare(b.start);
});
if (param) {
  const match = data.items.filter(i => i.name.toLowerCase().includes(param));
  if (match.length) items = match;
}

const family = config.widgetFamily || 'medium';
const max = family === 'small' ? 1 : family === 'large' ? 6 : 3;
items = items.slice(0, max);

// ---------- build widget ----------
const w = new ListWidget();
w.backgroundColor = new Color('#0f1115');
w.url = SITE;
w.setPadding(14, 16, 14, 16);

if (!items.length) {
  const e = w.addText('No countdowns yet.\nAdd one on the site.');
  e.textColor = new Color('#8a93a6'); e.font = Font.systemFont(13);
} else if (family === 'small') {
  const it = items[0], v = view(it);
  const name = w.addText(it.name);
  name.textColor = Color.white(); name.font = Font.semiboldSystemFont(14); name.lineLimit = 2;
  w.addSpacer();
  const n = w.addText(v.n);
  n.textColor = new Color(it.color || '#4ade80'); n.font = Font.boldRoundedSystemFont(v.n.length > 4 ? 34 : 46);
  n.minimumScaleFactor = 0.5;
  const u = w.addText(v.u || v.sub);
  u.textColor = new Color('#8a93a6'); u.font = Font.mediumSystemFont(12);
} else {
  items.forEach((it, idx) => {
    const v = view(it);
    const row = w.addStack(); row.centerAlignContent();
    const bar = row.addStack(); bar.size = new Size(4, 30); bar.cornerRadius = 2;
    bar.backgroundColor = new Color(it.color || '#4ade80');
    row.addSpacer(10);
    const left = row.addStack(); left.layoutVertically();
    const name = left.addText(it.name);
    name.textColor = Color.white(); name.font = Font.semiboldSystemFont(14); name.lineLimit = 1;
    const sub = left.addText(v.sub);
    sub.textColor = new Color('#8a93a6'); sub.font = Font.systemFont(11);
    row.addSpacer();
    const n = row.addText(v.n);
    n.textColor = new Color(it.color || '#4ade80'); n.font = Font.boldRoundedSystemFont(24);
    if (v.u) {
      row.addSpacer(4);
      const u = row.addText(v.u.replace(' to go', ''));
      u.textColor = new Color('#8a93a6'); u.font = Font.mediumSystemFont(11);
    }
    if (idx < items.length - 1) w.addSpacer(family === 'large' ? 12 : 8);
  });
}

// refresh just after midnight so the day count rolls over
const next = new Date(); next.setHours(24, 1, 0, 0);
w.refreshAfterDate = new Date(Math.min(next.getTime(), Date.now() + 30 * 60 * 1000));

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
