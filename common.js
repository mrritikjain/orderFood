firebase.initializeApp(FIREBASE_CONFIG);
const db = firebase.firestore();
const auth = firebase.auth();

const SUPER_EMAIL = 'thomesjaijai012@gmail.com'; // main admin: signs in with Google (verified email)
const TRIAL_DAYS = 5;
const DAY = 864e5;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const baseUrl = () => location.href.replace(/[^/]*([?#].*)?$/, '');
const toDate = t => t && t.toDate ? t.toDate() : (t ? new Date(t) : null);
const ts = d => firebase.firestore.Timestamp.fromDate(d);
const now = () => firebase.firestore.FieldValue.serverTimestamp();

function toast(msg){
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

/* ---------- Auth (username + password) ---------- */
const userToEmail = u => { u = u.trim().toLowerCase(); return u === 'admin' ? SUPER_EMAIL : (u.includes('@') ? u : u + '@orderfood.app'); };
const validUser = u => /^[a-z0-9._-]{3,20}$/.test(u.trim().toLowerCase());
const isSuperUser = u => !!u && u.email === SUPER_EMAIL && u.emailVerified === true;
function authError(e){
  const m = {
    'auth/email-already-in-use': 'This username is already taken. Please choose another.',
    'auth/user-not-found': 'Wrong username or password.',
    'auth/wrong-password': 'Wrong username or password.',
    'auth/invalid-credential': 'Wrong username or password.',
    'auth/invalid-login-credentials': 'Wrong username or password.',
    'auth/too-many-requests': 'Too many attempts. Please try again in a few minutes.',
    'auth/weak-password': 'Password must be at least 8 characters.',
    'auth/network-request-failed': 'No internet connection.',
    'auth/operation-not-allowed': 'Email/Password sign-in is not enabled yet. Firebase console → Authentication → Sign-in method.',
    'auth/popup-closed-by-user': 'The Google window was closed. Please try again.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow popups for this site and retry.',
    'auth/unauthorized-domain': 'This website address is not allowed in Firebase yet. Firebase console → Authentication → Settings → Authorized domains → add your Netlify domain.',
    'auth/requires-recent-login': 'For safety, please log out, log in again and then retry.'
  };
  return m[e.code] || e.message || 'Something went wrong.';
}

/* ---------- Trial / approval state ---------- */
function cafeState(c){
  if(!c) return {s: 'none'};
  if(c.blocked) return {s: 'blocked'};
  if(c.approved){
    const se = toDate(c.subscriptionEnds);
    if(!se) return {s: 'active', days: null, ends: null};
    const ms = se - Date.now();
    return ms > 0 ? {s: 'active', days: Math.ceil(ms / DAY), ends: se} : {s: 'expired', ended: true, end: se};
  }
  const end = toDate(c.trialEnds), ms = end ? end - Date.now() : 0;
  return ms > 0 ? {s: 'trial', days: Math.ceil(ms / DAY), end} : {s: 'expired', end};
}
const canOrder = c => ['trial', 'active'].includes(cafeState(c).s) && c.accepting !== false;
function contactHtml(){
  const p = (ADMIN_CONTACT.phone || '').replace(/[^\d+]/g, '');
  return esc(ADMIN_CONTACT.text || '') + (p ? ` <a href="https://wa.me/${p.replace('+', '')}" target="_blank" rel="noopener">WhatsApp ${esc(ADMIN_CONTACT.phone)}</a>` : '')
    + (ADMIN_CONTACT.email ? ` · <a href="mailto:${esc(ADMIN_CONTACT.email)}">${esc(ADMIN_CONTACT.email)}</a>` : '');
}

/* ---------- Subscription helpers ---------- */
const PRICE_TXT = '₹' + Number(PAYMENT.price).toLocaleString('en-IN');
const fmtDate = d => d ? d.toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}) : '-';
const pendingPayment = c => !!(c && c.payment && c.payment.utr && (!c.receipt || (toDate(c.payment.submittedAt) || 0) > (toDate(c.receipt.from) || 0)));
function upiLink(cafe){
  const q = new URLSearchParams({pa: PAYMENT.upiId, pn: PAYMENT.payeeName, am: String(PAYMENT.price), cu: 'INR', tn: 'OrderFood 1 year ' + (cafe && cafe.username || '')});
  return 'upi://pay?' + q.toString().replace(/\+/g, '%20');
}
document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-price]').forEach(e => { e.textContent = PRICE_TXT; }));

/* ---------- Tables, rooms, WhatsApp ---------- */
const spotLabel = o => o.kind === 'room' ? 'Room ' + o.spot : 'Table ' + (o.spot ?? o.table);
function waNumber(p){
  let d = String(p || '').replace(/\D/g, '');
  if(d.length === 10) d = '91' + d;
  else if(d.length === 11 && d[0] === '0') d = '91' + d.slice(1);
  return d;
}
function parseRooms(s){
  const out = [], seen = new Set();
  const add = v => { v = String(v).trim().slice(0, 20); if(v && !seen.has(v) && out.length < 500){ seen.add(v); out.push(v); } };
  String(s || '').split(/[,\n;]+/).forEach(tok => {
    tok = tok.trim(); if(!tok) return;
    const m = tok.match(/^(\d{1,5})\s*-\s*(\d{1,5})$/);
    if(m){ let a = +m[1], b = +m[2]; if(b < a) [a, b] = [b, a]; for(let n = a; n <= b && n - a < 500; n++) add(n); }
    else add(tok.replace(/[^\w\- ]/g, ''));
  });
  return out;
}

/* ---------- Google Sheet import ---------- */
function toCsvUrl(u){
  u = (u || '').trim();
  if(!u) return '';
  if(/output=csv|tqx=out:csv/.test(u)) return u;
  let m = u.match(/\/spreadsheets\/d\/e\/([^/?#]+)/);
  if(m){ const g = u.match(/gid=(\d+)/); return `https://docs.google.com/spreadsheets/d/e/${m[1]}/pub?output=csv` + (g ? `&gid=${g[1]}` : ''); }
  m = u.match(/\/spreadsheets\/d\/([^/?#]+)/);
  if(m){ const g = u.match(/gid=(\d+)/); return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv` + (g ? `&gid=${g[1]}` : ''); }
  return u;
}
function fixPhoto(u){
  u = (u || '').trim();
  if(!/^https?:/i.test(u)) return '';
  const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);
  return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w400` : u;
}
async function loadSheet(url){
  const res = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now());
  if(!res.ok) throw new Error('Sheet could not be opened (' + res.status + ')');
  const rows = Papa.parse(await res.text(), {skipEmptyLines: true}).data;
  const h = rows.findIndex(r => r.some(c => c.trim().toLowerCase() === 'name'));
  if(h < 0) throw new Error('No "name" column found in the sheet');
  const head = rows[h].map(c => c.trim().toLowerCase());
  const col = (...n) => head.findIndex(x => n.includes(x));
  const iN = col('name'), iP = col('price'), iF = col('photo', 'image'),
        iA = col('available', 'available status', 'status'), iC = col('category'), iV = col('veg', 'type');
  return rows.slice(h + 1).filter(r => (r[iN] || '').trim()).map(r => {
    const st = (iA >= 0 ? r[iA] || '' : 'yes').trim().toLowerCase(), v = (iV >= 0 ? r[iV] || '' : '').trim().toLowerCase();
    return {
      name: r[iN].trim(),
      price: parseFloat(String(r[iP] || '').replace(/[^\d.]/g, '')) || 0,
      photo: fixPhoto(r[iF]),
      cat: iC >= 0 ? (r[iC] || '').trim() : '',
      veg: v === 'veg' ? 'veg' : (v === 'nonveg' || v === 'non-veg' ? 'nonveg' : ''),
      ok: st === 'yes' || st === 'available'
    };
  });
}

/* ---------- Images + theme ---------- */
function readImage(file){
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('This image could not be read.')); i.src = fr.result; };
    fr.onerror = () => rej(new Error('This file could not be read.'));
    fr.readAsDataURL(file);
  });
}
function drawScaled(img, max, bg){
  const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
  const x = c.getContext('2d');
  if(bg){ x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function dominantColor(canvas){
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const x = c.getContext('2d'); x.drawImage(canvas, 0, 0, 48, 48);
  const d = x.getImageData(0, 0, 48, 48).data, bins = {};
  for(let i = 0; i < d.length; i += 4){
    const r = d[i], g = d[i+1], b = d[i+2], a = d[i+3];
    if(a < 128) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if(mx > 235 && mn > 215) continue;
    if(mx < 40) continue;
    const sat = mx ? (mx - mn) / mx : 0;
    if(sat < 0.25) continue;
    const k = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4);
    const o = bins[k] || (bins[k] = {n: 0, s: 0, r: 0, g: 0, b: 0});
    o.n++; o.s += sat; o.r += r; o.g += g; o.b += b;
  }
  let best = null, bs = 0;
  for(const o of Object.values(bins)){ const sc = o.n + o.s; if(sc > bs){ bs = sc; best = o; } }
  if(!best) return null;
  const h = v => Math.round(v / best.n).toString(16).padStart(2, '0');
  return '#' + h(best.r) + h(best.g) + h(best.b);
}
async function fileToLogo(file){
  const c = drawScaled(await readImage(file), 200);
  return {dataUrl: c.toDataURL('image/png'), color: dominantColor(c)};
}
async function fileToPhoto(file){
  return drawScaled(await readImage(file), 480, '#ffffff').toDataURL('image/jpeg', 0.72);
}
function applyTheme(hex){
  const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255, s = document.documentElement.style;
  s.setProperty('--brand', hex);
  s.setProperty('--ink', lum > 0.62 ? '#1c1624' : '#ffffff');
  s.setProperty('--soft', `rgba(${r},${g},${b},.12)`);
}

/* ---------- QR ---------- */
function renderQRs(box, cafe, id, base, spots, kind){
  box.innerHTML = '';
  const room = kind === 'room';
  spots.forEach(sp => {
    const url = `${base}menu.html?c=${id}&${room ? 'r' : 't'}=${encodeURIComponent(sp)}`;
    const card = document.createElement('div');
    card.className = 'qrcard';
    card.innerHTML = `<div class="qn">${esc(cafe.name)}</div><div class="qimg"></div><div class="qt">${room ? 'Room' : 'Table'} ${esc(sp)}</div><small>${room ? 'Scan for room service' : 'Scan to order'}</small><button class="noprint">Download</button>`;
    new QRCode(card.querySelector('.qimg'), {text: url, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M});
    card.querySelector('button').onclick = () => {
      const cv = card.querySelector('canvas'), a = document.createElement('a');
      a.href = cv.toDataURL('image/png'); a.download = `${room ? 'room' : 'table'}-${String(sp).replace(/[^\w-]/g, '_')}-qr.png`; a.click();
    };
    box.appendChild(card);
  });
}
