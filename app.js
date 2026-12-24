'use strict';
/*
 * Schülerdoku – Dokumentation für Lehrkräfte.
 * Alle Daten bleiben im Browser-Speicher (IndexedDB) dieses Geräts.
 * Es werden keine Daten an Server gesendet (Ausnahme: optionale Direktaufnahme,
 * bei der Safari die Sprache von Apple erkennen lässt – standardmäßig AUS).
 */

/* ---------- Speicher (IndexedDB) ---------- */
const DB_NAME = 'schuelerdoku';
const STORE = 'kv';
let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}
async function dbGet(key) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = d.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function dbSet(key, val) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------- Standard-Einstellungen (ANNAHMEN, in den Einstellungen änderbar) ---------- */
const SPORT_CATEGORIES = [
  { name: 'Sport: passiv (entschuldigt)', color: '#0891b2', keywords: ['passiv entschuldigt', 'entschuldigt passiv', 'passiv mit entschuldigung', 'passiv mit attest', 'passiv und entschuldigt', 'passiv teilgenommen', 'zugeschaut', 'passiv'] },
  { name: 'Sport: passiv (unentschuldigt)', color: '#dc2626', keywords: ['passiv unentschuldigt', 'unentschuldigt passiv', 'passiv ohne entschuldigung', 'passiv ohne attest', 'passiv und unentschuldigt', 'passiv nicht entschuldigt', 'passiv ohne', 'ohne entschuldigung passiv', 'ohne attest passiv', 'unentschuldigt passiv'] },
  { name: 'Sportzeug vergessen', color: '#9333ea', keywords: ['sportzeug', 'sportsachen', 'sportkleidung', 'sportschuhe', 'turnschuhe', 'sporttasche', 'sportbeutel', 'sporthose', 'sportshirt'] },
];
const DEFAULT_CATEGORIES = [
  { name: 'Hausaufgaben', color: '#7c3aed', keywords: ['hausaufgabe', 'hausaufgaben', 'ha nicht', 'ha vergessen', 'hausi'] },
  { name: 'Arbeitsmaterial', color: '#0e7490', keywords: ['material', 'heft', 'buch', 'mappe', 'federmappe', 'maeppchen', 'taschenrechner', 'atlas', 'arbeitsblatt'] },
  ...SPORT_CATEGORIES,
  { name: 'Mitarbeit', color: '#2563eb', keywords: ['mitarbeit', 'mitgearbeitet', 'meldet', 'gemeldet', 'beteiligt', 'beteiligung', 'beitrag', 'beitraege', 'muendlich', 'aktiv'] },
  { name: 'Arbeitsverhalten', color: '#0f766e', keywords: ['konzentr', 'unkonzentr', 'abgelenkt', 'arbeitet', 'gearbeitet', 'selbststaendig', 'ordentlich', 'sorgfaelt', 'arbeitstempo', 'unaufmerksam', 'aufmerksam', 'traeumt', 'handy'] },
  { name: 'Sozialverhalten', color: '#c2410c', keywords: ['stoert', 'gestoert', 'stoerung', 'streit', 'beleidig', 'respekt', 'schlaegt', 'geschlagen', 'frech', 'hilfsbereit', 'geholfen', 'mobb', 'provoz', 'laut', 'reingerufen', 'schubs', 'geschubst', 'gerangel', 'gemobbt', 'gestritten', 'beleidigt', 'getreten', 'geprügelt'] },
  { name: 'Fehlzeiten / Verspätung', color: '#6b7280', keywords: ['verspaet', 'zu spaet', 'gefehlt', 'fehlte', 'fehlt heute', 'war nicht da', 'nicht anwesend', 'krank', 'entschuldigt', 'unentschuldigt', 'attest', 'abwesend', 'abgeholt'] },
  { name: 'Leistung', color: '#1d4ed8', keywords: ['test', 'klassenarbeit', 'klausur', 'note', 'vokabel', 'leistung', 'referat', 'praesentation', 'lernstand', 'ueberpruefung'] },
  { name: 'Elternkontakt', color: '#be185d', keywords: ['eltern', 'mutter', 'vater', 'angerufen', 'telefonat', 'telefoniert', 'elterngespraech', 'elternbrief', 'mail an', 'erziehungsberechtigt'] },
  { name: 'Förderung / Unterstützung', color: '#a16207', keywords: ['foerder', 'nachteilsausgleich', 'zielvereinbarung', 'schulsozialarbeit', 'beratung', 'lerncoaching', 'unterstuetz'] },
  { name: 'Lob / Positives', color: '#15803d', keywords: ['lob', 'gelobt', 'toll', 'super', 'sehr gut', 'prima', 'positiv', 'verbessert', 'vorbildlich', 'stark'] },
  { name: 'Sonstiges', color: '#475569', keywords: [] },
];

function defaultState() {
  return {
    version: 3,
    settings: {
      grades: [5, 6, 7, 8, 9, 10],
      letters: ['a', 'b', 'c', 'd'],
      directSpeech: false,
      teacher: '',
      school: '',
      categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    },
    classes: {},
    entries: [],
  };
}

let state = null;
async function loadState() {
  state = (await dbGet('state')) || defaultState();
  migrate();
  syncClasses();
}
// Ältere gespeicherte Daten auf den aktuellen Stand bringen
function migrate() {
  if ((state.version || 1) < 2) {
    const cats = state.settings.categories;
    const mat = cats.find(c => c.name === 'Arbeitsmaterial');
    if (mat) mat.keywords = mat.keywords.filter(k => !['sportzeug', 'sportsachen'].includes(k));
    const mit = cats.find(c => c.name === 'Mitarbeit');
    if (mit && !mit.keywords.includes('mitgearbeitet')) mit.keywords.push('mitgearbeitet');
    const missing = SPORT_CATEGORIES.filter(sc => !cats.some(c => c.name === sc.name)).map(c => JSON.parse(JSON.stringify(c)));
    const at = mat ? cats.indexOf(mat) + 1 : Math.max(0, cats.length - 1);
    cats.splice(at, 0, ...missing);
    state.version = 2;
    save();
  }
  if (state.version < 3) {
    // neue Standard-Stichwörter ergänzen, „nicht da“ war zu ungenau („nicht dabei“)
    for (const c of state.settings.categories) {
      const def = DEFAULT_CATEGORIES.find(d => d.name === c.name);
      c.keywords = c.keywords.filter(k => k !== 'nicht da');
      if (def) for (const k of def.keywords) if (!c.keywords.includes(k)) c.keywords.push(k);
    }
    state.version = 3;
    save();
  }
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => dbSet('state', state).catch(e => toast('Speichern fehlgeschlagen: ' + e.message)), 150);
}
function syncClasses() {
  const s = state.settings;
  for (const g of s.grades) for (const l of s.letters) {
    const id = `${g}${l}`;
    if (!state.classes[id]) state.classes[id] = { starred: false, students: [] };
  }
}
function classIdsInSettings() {
  const ids = [];
  for (const g of state.settings.grades) for (const l of state.settings.letters) ids.push(`${g}${l}`);
  // Klassen mit Daten bleiben sichtbar, auch wenn sie aus den Einstellungen entfernt wurden
  for (const id of Object.keys(state.classes)) {
    if (!ids.includes(id) && (isCourse(id) || state.classes[id].students.length || state.entries.some(e => e.classId === id))) ids.push(id);
  }
  return ids;
}
function isCourse(id) { return !!(state.classes[id] && state.classes[id].type === 'course'); }
function groupName(id) { return isCourse(id) ? state.classes[id].name : id; }
function groupLabel(id) { return isCourse(id) ? `Kurs ${state.classes[id].name}` : `Klasse ${id}`; }
function sortClassIds(ids) {
  return ids.sort((a, b) => {
    const ca = isCourse(a), cb = isCourse(b);
    if (ca !== cb) return ca ? 1 : -1; // Kurse nach den Klassen
    if (ca) return groupName(a).localeCompare(groupName(b), 'de', { numeric: true });
    const ga = parseInt(a, 10), gb = parseInt(b, 10);
    if (ga !== gb) return ga - gb;
    return a.localeCompare(b, 'de');
  });
}
// Klasse einer Person (für das PDF): die reguläre Klasse, sonst der Kurs
function homeGroupOf(studentId, fallback) {
  const id = Object.keys(state.classes).find(k => !isCourse(k) && state.classes[k].students.some(s => s.id === studentId));
  return id || fallback;
}

/* ---------- Hilfsfunktionen ---------- */
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}
function todayISO(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function fmtDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
function schoolYear(d = new Date()) {
  const y = d.getFullYear();
  return d.getMonth() >= 7 ? `${y}/${String(y + 1).slice(2)}` : `${y - 1}/${String(y).slice(2)}`;
}
function fullName(st) { return `${st.first} ${st.last}`.trim(); }
function sortName(st) { return `${st.last}, ${st.first}`.replace(/^, /, ''); }
function catByName(name) {
  return state.settings.categories.find(c => c.name === name) || { name, color: '#475569', keywords: [] };
}
function toast(msg, ms = 2800) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}
function modal(html, onMount) {
  $('#modalBox').innerHTML = html;
  $('#modal').classList.remove('hidden');
  if (onMount) onMount($('#modalBox'));
}
function closeModal() { $('#modal').classList.add('hidden'); $('#modalBox').innerHTML = ''; }
function confirmBox(text, okLabel = 'OK', danger = false) {
  return new Promise(resolve => {
    modal(`<h3>${esc(text)}</h3><div class="row"><span class="spacer"></span>
      <button class="btn secondary" data-a="no">Abbrechen</button>
      <button class="btn ${danger ? 'danger' : ''}" data-a="yes">${esc(okLabel)}</button></div>`, box => {
      box.querySelector('[data-a=no]').onclick = () => { closeModal(); resolve(false); };
      box.querySelector('[data-a=yes]').onclick = () => { closeModal(); resolve(true); };
    });
  });
}

/* ---------- Navigation ---------- */
let route = { name: 'home' };
const history_ = [];
function go(r, push = true) {
  stopSpeech();
  if (push) history_.push(route);
  route = r;
  render();
  window.scrollTo(0, 0);
}
function back() {
  stopSpeech();
  route = history_.pop() || { name: 'home' };
  render();
}
function render() {
  $('#btnBack').classList.toggle('hidden', route.name === 'home');
  const views = { home: viewHome, record: viewRecord, review: viewReview, students: viewStudents, student: viewStudent, settings: viewSettings };
  (views[route.name] || viewHome)();
}

/* ---------- Startseite: Klassen-Buttons ---------- */
function viewHome() {
  $('#title').textContent = 'Schülerdoku';
  const ids = sortClassIds(classIdsInSettings());
  const active = ids.filter(id => state.classes[id].starred);
  const inactive = ids.filter(id => !state.classes[id].starred);
  const btn = id => {
    const c = state.classes[id];
    const n = c.students.length;
    const nm = groupName(id);
    return `<div class="class-btn ${c.starred ? 'active' : 'inactive'} ${isCourse(id) ? 'course' : ''}" data-class="${esc(id)}" role="button" tabindex="0">
      <button class="class-menu" data-menu="${esc(id)}" aria-label="Optionen für ${esc(nm)}">⋯</button>
      <button class="star ${c.starred ? 'on' : ''}" data-star="${esc(id)}" aria-label="${esc(groupLabel(id))} ${c.starred ? 'deaktivieren' : 'aktivieren'}">${c.starred ? '★' : '☆'}</button>
      <span class="name ${nm.length > 4 ? 'long' : ''}">${esc(nm)}</span>
      <span class="count">${n ? n + ' Schüler/innen' : 'keine Namen'}</span>
    </div>`;
  };
  const inactiveClasses = inactive.filter(id => !isCourse(id));
  const inactiveCourses = inactive.filter(id => isCourse(id));
  $('#view').innerHTML = `
    ${active.length ? `<h2>Meine Klassen und Kurse</h2><div class="grid">${active.map(btn).join('')}</div>` :
      `<div class="hint">Tippen Sie auf den Stern ☆ einer Klasse oder eines Kurses, um sie zu aktivieren. Aktive stehen oben.</div>`}
    <div class="row"><h2 style="flex:1">Kurse</h2><button class="btn secondary small" id="newCourse">＋ Kurs anlegen</button></div>
    ${inactiveCourses.length ? `<div class="grid">${inactiveCourses.map(btn).join('')}</div>` :
      `<p class="muted">${Object.keys(state.classes).some(isCourse) ? 'Alle Kurse sind oben aktiv.' : 'Noch keine Kurse. Legen Sie z. B. „Sport 8 Jungen“ oder „Q1 Deutsch GK“ an.'}</p>`}
    <h2>${active.length ? 'Weitere Klassen' : 'Alle Klassen'}</h2>
    <div class="grid">${inactiveClasses.map(btn).join('')}</div>
    <p class="muted">Namen importieren: CSV- oder Excel-Datei (z. B. aus SchILD) auf eine Klasse ziehen, oder auf ⋯ tippen. Eine PDF-Datei auf eine Klasse ziehen liest sie zur Zuordnung ein.<br>
    Alle Daten bleiben ausschließlich auf diesem Gerät gespeichert.</p>`;

  $('#view').querySelectorAll('[data-class]').forEach(el => {
    const id = el.dataset.class;
    el.addEventListener('click', e => {
      if (e.target.closest('[data-star],[data-menu]')) return;
      openClass(id);
    });
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('dragover'); });
    el.addEventListener('dragleave', () => el.classList.remove('dragover'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      el.classList.remove('dragover');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && isPdfFile(f)) { go({ name: 'record', classId: id, text: '' }); importPdfIntoRecord(f); }
      else if (f) importCsvFile(f, id);
    });
  });
  $('#newCourse').onclick = () => courseDialog();
  $('#view').querySelectorAll('[data-star]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const c = state.classes[b.dataset.star];
    c.starred = !c.starred;
    save();
    render();
  }));
  $('#view').querySelectorAll('[data-menu]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    classMenu(b.dataset.menu);
  }));
}

function classMenu(id) {
  const course = isCourse(id);
  modal(`<h3>${esc(groupLabel(id))}</h3>
    <div class="list">
      <div class="list-item click" data-a="record">🎤 Dokumentation aufnehmen</div>
      <div class="list-item click" data-a="pdf">📑 PDF-Dokument einlesen und zuordnen</div>
      <div class="list-item click" data-a="students">👥 Schüler/innen und Einträge</div>
      <div class="list-item click" data-a="print">🖨 Schülerliste drucken</div>
      <div class="list-item click" data-a="import">📄 Namen aus CSV- oder Excel-Datei importieren</div>
      ${course ? `<div class="list-item click" data-a="fromClass">➕ Schüler/innen aus einer Klasse übernehmen</div>
      <div class="list-item click" data-a="rename">✏️ Kurs umbenennen</div>
      <div class="list-item click" data-a="delete" style="color:var(--red)">🗑 Kurs löschen</div>` : ''}
    </div>
    <div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn secondary" data-a="close">Schließen</button></div>`, box => {
    const on = (a, fn) => { const el = box.querySelector(`[data-a=${a}]`); if (el) el.onclick = fn; };
    on('record', () => { closeModal(); openClass(id); });
    on('pdf', () => { closeModal(); go({ name: 'record', classId: id, text: '' }); pickPdf(); });
    on('students', () => { closeModal(); go({ name: 'students', classId: id }); });
    on('print', () => printListDialog(id));
    on('import', () => { closeModal(); pickCsv(id); });
    on('fromClass', () => { closeModal(); addFromClassDialog(id); });
    on('rename', () => { closeModal(); courseDialog(id); });
    on('delete', async () => {
      closeModal();
      const n = state.entries.filter(e => e.classId === id).length;
      if (!(await confirmBox(`Kurs „${groupName(id)}“ löschen? ${n} Einträge aus diesem Kurs werden ebenfalls gelöscht.`, 'Kurs löschen', true))) return;
      const ids = new Set(state.classes[id].students.map(s => s.id));
      delete state.classes[id];
      state.entries = state.entries.filter(e => e.classId !== id);
      // Personen, die nur in diesem Kurs standen, haben keine Liste mehr: deren übrige Einträge ebenfalls entfernen
      const still = new Set(Object.values(state.classes).flatMap(c => c.students.map(s => s.id)));
      state.entries = state.entries.filter(e => !ids.has(e.studentId) || still.has(e.studentId));
      save(); render();
    });
    on('close', closeModal);
  });
}

/* ---------- Kurse ---------- */
function courseDialog(id) {
  const c = id ? state.classes[id] : null;
  modal(`<h3>${c ? 'Kurs umbenennen' : 'Neuen Kurs anlegen'}</h3>
    <div class="field"><label>Name des Kurses</label><input type="text" id="cname" value="${esc(c ? c.name : '')}" placeholder="z. B. Sport 8 Jungen, Q1 Deutsch GK, AG Schulgarten"></div>
    ${c ? '' : '<p class="muted">Danach können Sie Namen per CSV/Excel importieren oder Schüler/innen aus Ihren Klassen übernehmen.</p>'}
    <div class="row"><span class="spacer"></span><button class="btn secondary" data-a="x">Abbrechen</button><button class="btn" data-a="ok">${c ? 'Speichern' : 'Anlegen'}</button></div>`, box => {
    const inp = box.querySelector('#cname');
    inp.focus();
    box.querySelector('[data-a=x]').onclick = closeModal;
    box.querySelector('[data-a=ok]').onclick = () => {
      const name = inp.value.trim();
      if (!name) { toast('Bitte einen Namen eingeben.'); return; }
      if (Object.entries(state.classes).some(([k, v]) => k !== id && v.type === 'course' && norm(v.name) === norm(name))) { toast('Diesen Kurs gibt es schon.'); return; }
      if (c) c.name = name;
      else state.classes['k' + uid()] = { type: 'course', name, starred: true, students: [] };
      save(); closeModal(); render();
      if (!c) toast(`Kurs „${name}“ angelegt. Über ⋯ fügen Sie Namen hinzu.`, 4000);
    };
  });
}
function addFromClassDialog(courseId) {
  const course = state.classes[courseId];
  const classIds = sortClassIds(Object.keys(state.classes).filter(k => !isCourse(k) && state.classes[k].students.length));
  if (!classIds.length) { toast('In Ihren Klassen sind noch keine Namen hinterlegt.'); return; }
  const inCourse = new Set(course.students.map(s => s.id));
  const renderList = cid => state.classes[cid].students.map(s => `<label class="list-item"><input type="checkbox" value="${esc(s.id)}" ${inCourse.has(s.id) ? 'checked disabled' : ''} style="width:24px;height:24px"> ${esc(sortName(s))}</label>`).join('');
  modal(`<h3>Schüler/innen in „${esc(course.name)}“ übernehmen</h3>
    <div class="field"><label>Aus Klasse</label><select id="srcClass" style="font-size:18px;padding:8px;border-radius:8px">${classIds.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('')}</select></div>
    <div class="row"><button class="btn secondary small" data-a="all">Alle auswählen</button></div>
    <div class="list" id="srcList" style="margin-top:10px">${renderList(classIds[0])}</div>
    <p class="muted">Übernommene Personen sind dieselben wie in der Klasse: Ihre Einträge aus Kurs und Klasse erscheinen gemeinsam im PDF.</p>
    <div class="row"><span class="spacer"></span><button class="btn secondary" data-a="x">Schließen</button><button class="btn" data-a="ok">Übernehmen</button></div>`, box => {
    const sel = box.querySelector('#srcClass');
    sel.onchange = () => { box.querySelector('#srcList').innerHTML = renderList(sel.value); };
    box.querySelector('[data-a=all]').onclick = () => box.querySelectorAll('#srcList input:not(:disabled)').forEach(i => { i.checked = true; });
    box.querySelector('[data-a=x]').onclick = closeModal;
    box.querySelector('[data-a=ok]').onclick = () => {
      const src = state.classes[sel.value].students;
      let n = 0;
      box.querySelectorAll('#srcList input:checked:not(:disabled)').forEach(i => {
        const st = src.find(s => s.id === i.value);
        if (st && !inCourse.has(st.id)) { course.students.push(st); inCourse.add(st.id); n++; }
      });
      course.students.sort((a, b) => sortName(a).localeCompare(sortName(b), 'de'));
      save();
      box.querySelector('#srcList').innerHTML = renderList(sel.value);
      toast(`${n} Person(en) übernommen. Sie können eine weitere Klasse wählen.`);
      render();
    };
  });
}

/* ---------- CSV-Import ---------- */
function pickCsv(classId) {
  const p = $('#filePicker');
  p.value = '';
  p.onchange = () => { if (p.files[0]) importCsvFile(p.files[0], classId); };
  p.click();
}
async function readTextFile(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf); // Excel/SchILD-Export
  return text.replace(/^﻿/, '');
}
function parseCsv(text) {
  const firstLine = text.split(/\r?\n/).find(l => l.trim()) || '';
  const counts = { ';': 0, ',': 0, '\t': 0 };
  for (const ch of firstLine) if (ch in counts) counts[ch]++;
  let delim = ';';
  if (counts['\t'] > counts[';'] && counts['\t'] >= counts[',']) delim = '\t';
  else if (counts[','] > counts[';']) delim = ',';
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some(c => c)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some(c => c)) rows.push(row);
  return { rows, delim };
}
function splitFullName(s) {
  s = s.trim();
  if (s.includes(',')) {
    const [last, first] = s.split(',').map(x => x.trim());
    return { first: first || '', last: last || '' };
  }
  const parts = s.split(/\s+/);
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}
function rowsToStudents(rows, classId) {
  if (!rows.length) return [];
  // Kopfzeile in den ersten 10 Zeilen suchen (Excel-Listen haben oft eine Überschrift darüber)
  const isHead = r => r.some(h => /^(name|vorname|nachname|familienname|rufname|schueler.*|klasse)$/.test(norm(h).trim()));
  const hIdx = rows.slice(0, 10).findIndex(isHead);
  if (hIdx > 0) rows = rows.slice(hIdx);
  const head = rows[0].map(h => norm(h).trim());
  const has = names => head.findIndex(h => names.includes(h));
  const isHeader = hIdx >= 0;
  let iFirst = -1, iLast = -1, iFull = -1, iClass = -1, data = rows;
  if (isHeader) {
    data = rows.slice(1);
    iFirst = has(['vorname', 'rufname', 'vornamen', 'first name', 'firstname']);
    iLast = has(['nachname', 'familienname', 'last name', 'lastname', 'zuname']);
    iClass = has(['klasse', 'klassen', 'lerngruppe', 'class']);
    if (iLast < 0) {
      const iName = has(['name', 'schueler', 'schuelerin', 'schueler/in', 'schueler*in', 'schuelername']);
      if (iFirst >= 0 && iName >= 0) iLast = iName; else iFull = iName >= 0 ? iName : 0;
    }
  } else if (rows[0].length >= 2) { iLast = 0; iFirst = 1; }
  else iFull = 0;

  if (iClass >= 0) {
    const want = norm(classId).replace(/\s|^0+/g, '');
    const match = data.filter(r => norm(r[iClass] || '').replace(/\s|^0+/g, '') === want);
    if (match.length) data = match;
  }
  const out = [];
  for (const r of data) {
    let st;
    if (iFull >= 0) st = splitFullName(r[iFull] || '');
    else st = { first: (r[iFirst] || '').trim(), last: (r[iLast] || '').trim() };
    if (st.first || st.last) out.push(st);
  }
  return out;
}
/* ---------- Excel-Import (.xlsx), komplett lokal ohne Zusatzbibliothek ---------- */
async function inflateRaw(data) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Dieses Gerät kann Excel-Dateien nicht entpacken. Bitte iPadOS aktualisieren oder als CSV speichern.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Keine gültige Excel-Datei.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    files[name] = { method, csize, local };
    p += 46 + nlen + xlen + clen;
  }
  return async name => {
    const f = files[name];
    if (!f) return null;
    const start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
    const raw = u8.subarray(start, start + f.csize);
    const out = f.method === 0 ? raw : f.method === 8 ? await inflateRaw(raw) : null;
    if (!out) throw new Error('Nicht unterstütztes Excel-Format.');
    return dec.decode(out);
  };
}
async function xlsxToRows(buf, classId) {
  const get = await unzip(buf);
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const byTag = (doc, tag) => Array.from(doc.getElementsByTagNameNS('*', tag));
  const shared = [];
  const ss = await get('xl/sharedStrings.xml');
  if (ss) for (const si of byTag(xml(ss), 'si')) shared.push(byTag(si, 't').map(t => t.textContent).join(''));
  // Blätter suchen; ein Blatt mit dem Namen der Klasse (z. B. „5a“) wird bevorzugt
  const wb = xml(await get('xl/workbook.xml') || '<x/>');
  const rels = xml(await get('xl/_rels/workbook.xml.rels') || '<x/>');
  const relMap = {};
  for (const r of byTag(rels, 'Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target');
  const sheets = byTag(wb, 'sheet').map(sh => {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let target = relMap[rid] || '';
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
    return { name: sh.getAttribute('name') || '', path: target };
  });
  const want = norm(classId).replace(/[^a-z0-9]/g, '').replace(/^0+/, '');
  const pick = sheets.find(s => norm(s.name).replace(/[^a-z0-9]/g, '').replace(/^0+/, '') === want)
    || sheets.find(s => norm(s.name).replace(/[^a-z0-9]/g, '').includes(want)) || sheets[0] || { path: 'xl/worksheets/sheet1.xml' };
  const sheetXml = await get(pick.path) || await get('xl/worksheets/sheet1.xml');
  if (!sheetXml) throw new Error('Keine Tabelle in der Excel-Datei gefunden.');
  const colIndex = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const rows = [];
  for (const row of byTag(xml(sheetXml), 'row')) {
    const arr = [];
    let next = 0;
    for (const c of byTag(row, 'c')) {
      let i = colIndex(c.getAttribute('r'));
      if (i < 0) i = next;
      next = i + 1;
      const t = c.getAttribute('t');
      const v = byTag(c, 'v')[0];
      let val = '';
      if (t === 's') val = shared[+(v ? v.textContent : -1)] || '';
      else if (t === 'inlineStr') val = byTag(c, 't').map(x => x.textContent).join('');
      else val = v ? v.textContent : '';
      arr[i] = String(val).trim();
    }
    for (let i = 0; i < arr.length; i++) if (arr[i] === undefined) arr[i] = '';
    if (arr.some(x => x)) rows.push(arr);
  }
  return rows;
}
async function readListFile(file, classId) {
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.xls')) throw new Error('Alte Excel-Dateien (.xls) bitte in Excel als .xlsx oder .csv speichern.');
  const buf = await file.arrayBuffer();
  const isZip = buf.byteLength > 4 && new DataView(buf).getUint32(0, true) === 0x04034b50;
  if (name.endsWith('.xlsx') || isZip) return xlsxToRows(buf, classId);
  return parseCsv(await readTextFile(file)).rows;
}
async function importCsvFile(file, classId) {
  try {
    const rows = await readListFile(file, classId);
    const list = rowsToStudents(rows, classId);
    if (!list.length) { toast('In der Datei wurden keine Namen gefunden.'); return; }
    const cls = state.classes[classId];
    const existing = new Set(cls.students.map(s => norm(fullName(s))));
    const fresh = list.filter(s => !existing.has(norm(fullName(s))));
    modal(`<h3>${list.length} Namen für ${esc(groupLabel(classId))} gefunden</h3>
      <p class="muted">${fresh.length} davon sind neu${list.length - fresh.length ? `, ${list.length - fresh.length} sind schon vorhanden` : ''}. Bitte kurz prüfen, ob Vor- und Nachname richtig erkannt wurden:</p>
      <table class="preview"><tr><th>Nachname</th><th>Vorname</th></tr>
      ${list.slice(0, 6).map(s => `<tr><td>${esc(s.last)}</td><td>${esc(s.first)}</td></tr>`).join('')}
      ${list.length > 6 ? `<tr><td colspan="2" class="muted">… und ${list.length - 6} weitere</td></tr>` : ''}</table>
      <div class="row" style="margin-top:16px">
        <button class="btn secondary small" data-a="swap">Vor-/Nachname tauschen</button>
        <span class="spacer"></span>
        <button class="btn secondary" data-a="no">Abbrechen</button>
        <button class="btn" data-a="yes">Importieren</button>
      </div>`, box => {
      let swapped = false;
      box.querySelector('[data-a=no]').onclick = closeModal;
      box.querySelector('[data-a=swap]').onclick = () => {
        swapped = !swapped;
        list.forEach(s => { const t = s.first; s.first = s.last; s.last = t; });
        box.querySelectorAll('table.preview tr').forEach((tr, i) => {
          if (i === 0 || !list[i - 1] || i > 6) return;
          tr.innerHTML = `<td>${esc(list[i - 1].last)}</td><td>${esc(list[i - 1].first)}</td>`;
        });
      };
      box.querySelector('[data-a=yes]').onclick = () => {
        const ex = new Set(cls.students.map(s => norm(fullName(s))));
        let added = 0;
        for (const s of list) {
          if (ex.has(norm(fullName(s)))) continue;
          cls.students.push({ id: uid(), first: s.first, last: s.last });
          ex.add(norm(fullName(s)));
          added++;
        }
        cls.students.sort((a, b) => sortName(a).localeCompare(sortName(b), 'de'));
        save();
        closeModal();
        toast(`${added} Namen in ${groupLabel(classId)} importiert.`);
        render();
      };
    });
  } catch (e) {
    toast('Datei konnte nicht gelesen werden: ' + e.message);
  }
}

/* ---------- Aufnahme ---------- */
let recognition = null;
function speechSupported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
function stopSpeech() {
  if (recognition) { try { recognition.stop(); } catch (_) { /* egal */ } }
}
function startSpeech(textarea, micBtn) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Direktaufnahme wird hier nicht unterstützt. Bitte Diktat der Tastatur nutzen.'); return; }
  const base = textarea.value.trim() ? textarea.value.trim() + ' ' : '';
  const r = new SR();
  r.lang = 'de-DE';
  r.continuous = true;
  r.interimResults = true;
  r.onresult = e => {
    let fin = '', interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) fin += res[0].transcript.trim() + ' ';
      else interim += res[0].transcript;
    }
    textarea.value = base + fin + interim;
  };
  r.onerror = e => { if (e.error !== 'aborted' && e.error !== 'no-speech') toast('Spracherkennung: ' + e.error); };
  r.onend = () => { micBtn.classList.remove('live'); micBtn.textContent = '🎤'; if (recognition === r) recognition = null; };
  recognition = r;
  r.start();
  micBtn.classList.add('live');
  micBtn.textContent = '■';
}
function openClass(id) {
  go({ name: 'record', classId: id, text: '' });
  // Direkt im selben Tipp starten (iOS erlaubt Mikrofon/Tastatur nur nach einer Berührung)
  const ta = $('#dictation');
  if (state.settings.directSpeech && speechSupported()) startSpeech(ta, $('#mic'));
  else ta.focus();
}
function viewRecord() {
  const id = route.classId;
  const cls = state.classes[id];
  $('#title').textContent = groupLabel(id);
  const direct = state.settings.directSpeech && speechSupported();
  $('#view').innerHTML = `
    ${cls.students.length ? '' : `<div class="warn">Für ${esc(groupLabel(id))} sind noch keine Namen hinterlegt. Ohne Namensliste kann nichts automatisch zugeordnet werden.
      <div style="margin-top:8px"><button class="btn small" id="imp">Namen aus CSV/Excel importieren</button></div></div>`}
    <div class="rec-wrap">
      <button class="mic" id="mic" aria-label="Aufnahme">🎤</button>
      <div class="muted" id="micHint">${direct ? 'Aufnahme läuft, wenn der Knopf pulsiert. Zum Beenden tippen.' :
        'Tippen Sie auf das Mikrofon 🎤 unten auf der iPad-Tastatur und sprechen Sie.'}</div>
      <textarea id="dictation" class="dictation" placeholder="Zum Beispiel: „Max Müller hat heute die Hausaufgaben vergessen. Lena hat im Unterricht sehr gut mitgearbeitet.“">${esc(route.text || '')}</textarea>
      <div class="row" style="width:100%">
        <label class="muted">Datum, falls nichts gesagt wird: <input type="date" id="baseDate" value="${todayISO()}"></label>
        <span class="spacer"></span>
        <button class="btn secondary" id="pdfIn">📑 PDF einlesen</button>
        <button class="btn secondary" id="students">Schülerliste</button>
        <button class="btn" id="assign">Zuordnen ›</button>
      </div>
    </div>`;
  const ta = $('#dictation');
  ta.addEventListener('input', () => { route.text = ta.value; });
  $('#mic').onclick = () => {
    if (recognition) { stopSpeech(); return; }
    if (direct) startSpeech(ta, $('#mic'));
    else { ta.focus(); toast('Jetzt auf 🎤 der Tastatur tippen.'); }
  };
  $('#students').onclick = () => go({ name: 'students', classId: id });
  $('#pdfIn').onclick = () => pickPdf();
  ta.addEventListener('dragover', e => e.preventDefault());
  ta.addEventListener('drop', e => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && isPdfFile(f)) { e.preventDefault(); importPdfIntoRecord(f); }
  });
  if ($('#imp')) $('#imp').onclick = () => pickCsv(id);
  $('#assign').onclick = () => {
    stopSpeech();
    const text = ta.value.trim();
    if (!text) { toast('Bitte zuerst etwas einsprechen oder eintippen.'); return; }
    route.text = text;
    const drafts = analyse(text, id, $('#baseDate').value || todayISO());
    go({ name: 'review', classId: id, drafts });
  };
}

/* ---------- PDF-Dokumente einlesen (Text wird lokal mit pdf.js ausgelesen) ---------- */
function isPdfFile(f) { return /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf'; }
let pdfjsPromise = null;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('./lib/pdf.min.js').then(mod => {
      mod.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', location.href).href;
      return mod;
    });
  }
  return pdfjsPromise;
}
async function pdfToText(file) {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, enableXfa: false, disableFontFace: true, useSystemFonts: false }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    let line = '';
    for (const it of content.items) {
      if (typeof it.str !== 'string') continue;
      line += it.str;
      if (it.hasEOL) { lines.push(line); line = ''; }
      else if (it.str && !/\s$/.test(it.str)) line += ' ';
    }
    if (line.trim()) lines.push(line);
    lines.push('');
  }
  await doc.destroy();
  // Zeilen, die mitten im Satz umbrechen, wieder zusammenfügen
  const out = [];
  for (const raw of lines) {
    const l = raw.replace(/\s+/g, ' ').trim();
    if (!l) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    const prev = out[out.length - 1];
    out.push(l);
  }
  return out.join('\n').replace(/\n{2,}/g, '\n').trim();
}
function pickPdf() {
  const p = $('#pdfPicker');
  p.value = '';
  p.onchange = () => { if (p.files[0]) importPdfIntoRecord(p.files[0]); };
  p.click();
}
async function importPdfIntoRecord(file) {
  if (route.name !== 'record') return;
  toast('PDF wird gelesen …', 10000);
  try {
    const text = await pdfToText(file);
    if (!text) { toast('In dieser PDF wurde kein Text gefunden. Eingescannte Seiten (Bilder) können nicht gelesen werden.', 6000); return; }
    const ta = $('#dictation');
    ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + text;
    route.text = ta.value;
    toast('PDF eingelesen. Bitte Text kurz prüfen und dann auf „Zuordnen“ tippen.', 4000);
  } catch (e) {
    toast('PDF konnte nicht gelesen werden: ' + (e && e.message ? e.message : e), 6000);
  }
}

/* ---------- Automatische Zuordnung (läuft komplett lokal) ---------- */
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return dp[a.length][b.length];
}
function tokenMatches(tok, name) {
  if (!name || name.length < 2) return false;
  if (tok === name || tok === name + 's') return true; // auch Genitiv „Max' / Lenas“
  return name.length >= 5 && tok.length >= 5 && lev(tok, name) <= 1;
}
// Text in Wörter mit Position zerlegen (Bindestrich trennt: „Anna-Lena“ = anna + lena)
function tokenize(text) {
  const out = [];
  const re = /[\p{L}\p{M}][\p{L}\p{M}'’]*/gu;
  let m;
  while ((m = re.exec(text))) out.push({ text: m[0], start: m.index, end: m.index + m[0].length, n: norm(m[0]).replace(/['’]s?$/, '') });
  return out;
}
const NAME_PARTICLES = ['von', 'van', 'der', 'den', 'de', 'zu', 'vom', 'ten', 'el', 'al'];
function namePatterns(st) {
  const f = norm(st.first).split(/[\s-]+/).filter(Boolean);
  const l = norm(st.last).split(/[\s-]+/).filter(p => p && !NAME_PARTICLES.includes(p));
  const pats = [];
  if (f.length && l.length) { pats.push({ seq: [...f, ...l], strength: 4 }); pats.push({ seq: [...l, ...f], strength: 4 }); pats.push({ seq: [f[0], ...l], strength: 4 }); pats.push({ seq: [...l, f[0]], strength: 4 }); }
  if (f.length > 1) pats.push({ seq: f, strength: 3 });
  if (l.length) pats.push({ seq: l, strength: 2, single: l.length === 1 });
  if (f.length) pats.push({ seq: [f[0]], strength: 1, single: true });
  return pats;
}
// Alle Namensnennungen in einem Satz finden
function findMentions(text, students) {
  const toks = tokenize(text);
  const caps = /[A-ZÄÖÜ]/.test(text); // gibt es Großschreibung, müssen Einzelnamen großgeschrieben sein („klein“ ≠ „Klein“)
  const pats = students.map(st => ({ st, pats: namePatterns(st) }));
  const mentions = [];
  let i = 0;
  while (i < toks.length) {
    let best = [], bestLen = 0, bestStr = 0;
    for (const { st, pats: ps } of pats) {
      for (const p of ps) {
        const len = p.seq.length;
        if (i + len > toks.length || len < bestLen) continue;
        let ok = true;
        for (let k = 0; k < len && ok; k++) ok = tokenMatches(toks[i + k].n, p.seq[k]);
        if (!ok) continue;
        if (p.single && caps && !/^[A-ZÄÖÜ]/.test(toks[i].text)) continue;
        if (len > bestLen || (len === bestLen && p.strength > bestStr)) { best = [st]; bestLen = len; bestStr = p.strength; }
        else if (len === bestLen && p.strength === bestStr && !best.includes(st)) best.push(st);
      }
    }
    if (!bestLen) { i++; continue; }
    const s0 = toks[i].start, e0 = toks[i + bestLen - 1].end;
    mentions.push({ start: s0, end: e0, text: text.slice(s0, e0), ids: best.map(b => b.id), ambiguous: best.length > 1 });
    i += bestLen;
  }
  return mentions;
}
// Mehrzahl → Einzahl, damit „Max und Lena haben …“ für jede Person „Max hat …“ ergibt
const PLURAL_VERBS = {
  haben: 'hat', sind: 'ist', waren: 'war', hatten: 'hatte', wurden: 'wurde', werden: 'wird', müssen: 'muss', mussten: 'musste',
  sollen: 'soll', sollten: 'sollte', können: 'kann', konnten: 'konnte', wollen: 'will', wollten: 'wollte', dürfen: 'darf', durften: 'durfte',
  fehlen: 'fehlt', fehlten: 'fehlte', stören: 'stört', störten: 'störte', kamen: 'kam', kommen: 'kommt', bekamen: 'bekam',
  vergaßen: 'vergaß', vergessen: 'vergisst', brachten: 'brachte', bringen: 'bringt', arbeiteten: 'arbeitete', arbeiten: 'arbeitet',
  machten: 'machte', machen: 'macht', meldeten: 'meldete', melden: 'meldet', beteiligten: 'beteiligte', zeigten: 'zeigte', zeigen: 'zeigt',
  gaben: 'gab', geben: 'gibt', erhielten: 'erhielt', erhalten: 'erhält', redeten: 'redete', reden: 'redet', sprachen: 'sprach', spielten: 'spielte',
  spielen: 'spielt', liefen: 'lief', schrieben: 'schrieb', schreiben: 'schreibt', lasen: 'las', saßen: 'saß', sitzen: 'sitzt', standen: 'stand',
  gingen: 'ging', nahmen: 'nahm', nehmen: 'nimmt', schwätzten: 'schwätzte', quatschten: 'quatschte', stritten: 'stritt',
  streiten: 'streitet', halfen: 'half', helfen: 'hilft', lösten: 'löste', präsentierten: 'präsentierte', trugen: 'trug', tragen: 'trägt',
};
const PLURAL_POSSESSIVE = { ihre: 'die', ihren: 'den', ihrem: 'dem', ihrer: 'der', ihr: 'das' };
function singularize(text, name) {
  let verbDone = false;
  return text.replace(/[\p{L}]+/gu, (w, off) => {
    const lw = w.toLowerCase();
    if (!verbDone && PLURAL_VERBS[lw]) {
      verbDone = true;
      const r = PLURAL_VERBS[lw];
      return w[0] === w[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r;
    }
    if (PLURAL_POSSESSIVE[lw] && w === lw) return PLURAL_POSSESSIVE[lw];
    if (name && (w === 'Sie' && off === 0 || w === 'sie')) return name;
    return w;
  });
}
function tidy(t) {
  t = t.replace(/\s+/g, ' ').replace(/^[\s,;:–-]+/, '').replace(/\s+([,.;:!?])/g, '$1').replace(/[,;]\s*$/, '').trim();
  if (!t) return t;
  t = t[0].toUpperCase() + t.slice(1);
  return /[.!?]$/.test(t) ? t : t + '.';
}
// Einen Satz in Abschnitte je Person zerlegen
const CLAUSE_SEP = /(,\s*|;\s*|\s+(?:und|aber|sowie|während|wohingegen|dagegen|jedoch)\s+)/i;
function analyseSentence(sentence, students) {
  const mentions = findMentions(sentence, students);
  if (!mentions.length) return null;
  // Aufzählungen erkennen: „Max, Lena und Emre“
  const lists = [];
  for (const m of mentions) {
    const last = lists[lists.length - 1];
    if (last && /^(?:[\s,&]|und\b|sowie\b)*$/i.test(sentence.slice(last.end, m.start))) { last.items.push(m); last.end = m.end; }
    else lists.push({ start: m.start, end: m.end, items: [m] });
  }
  // Teile: Text und Aufzählungen; Text an Satzgrenzen (Komma, „und“, …) auftrennen
  const parts = [];
  let pos = 0;
  const pushText = t => t.split(CLAUSE_SEP).forEach((x, i) => { if (x) parts.push(i % 2 ? { sep: x } : { text: x }); });
  for (const l of lists) { if (l.start > pos) pushText(sentence.slice(pos, l.start)); parts.push({ list: l }); pos = l.end; }
  if (pos < sentence.length) pushText(sentence.slice(pos));
  // Teilsätze bilden, neuer Abschnitt nur, wenn eine weitere Person genannt wird
  const clauses = [[]];
  for (const p of parts) { if (p.sep) clauses.push([p]); else clauses[clauses.length - 1].push(p); }
  const segs = [];
  for (const c of clauses) {
    const hasList = c.some(p => p.list);
    const cur = segs[segs.length - 1];
    if (hasList && cur && cur.some(p => p.list)) segs.push(c.filter(p => !p.sep));
    else if (cur) cur.push(...c);
    else segs.push(c.filter(p => !p.sep));
  }
  const pieces = [];
  segs.forEach((seg, si) => {
    const isLast = si === segs.length - 1;
    seg.filter(p => p.list).map(p => p.list).forEach((L, li) => {
      const plural = L.items.length > 1;
      for (const m of L.items) {
        let t = seg.map(p => p.sep || p.text || (p.list === L ? m.text : sentence.slice(p.list.start, p.list.end))).join('');
        if (plural) t = singularize(t);
        t = tidy(t);
        const targets = m.ambiguous ? [{ sid: '', candidates: m.ids }] : [{ sid: m.ids[0] }];
        for (const tg of targets) {
          const prev = tg.sid && pieces.find(x => x.sid === tg.sid);
          if (prev) { if (!prev.text.includes(t)) prev.text += ' ' + t; prev.last = prev.last || isLast; prev.subject = prev.subject || li === 0; continue; }
          pieces.push({ sid: tg.sid, candidates: tg.candidates || [], text: t, spoken: m.text, plural, last: isLast, subject: li === 0 });
        }
      }
    });
  });
  return pieces;
}
const MONTHS = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const WEEKDAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
function findDate(sentence, baseISO) {
  const n = norm(sentence);
  const base = new Date(baseISO + 'T12:00:00');
  const shift = d => { const x = new Date(base); x.setDate(x.getDate() + d); return todayISO(x); };
  const fix = (day, mon, year) => {
    let y = year ? (year < 100 ? 2000 + year : year) : base.getFullYear();
    let d = new Date(y, mon - 1, day, 12);
    if (!year && d > base) d = new Date(y - 1, mon - 1, day, 12);
    if (d.getMonth() !== mon - 1) return null;
    return todayISO(d);
  };
  if (/\bvorgestern\b/.test(n)) return shift(-2);
  if (/\bgestern\b/.test(n)) return shift(-1);
  let m = n.match(/\b(\d{1,2})\.\s?(\d{1,2})\.(\d{2,4})?/);
  if (m) { const r = fix(+m[1], +m[2], m[3] ? +m[3] : 0); if (r) return r; }
  m = n.match(new RegExp(`\\b(\\d{1,2})\\.?\\s?(${MONTHS.join('|')})\\b(?:\\s(\\d{4}))?`));
  if (m) { const r = fix(+m[1], MONTHS.indexOf(m[2]) + 1, m[3] ? +m[3] : 0); if (r) return r; }
  m = n.match(new RegExp(`\\b(?:am|letzten|vergangenen)\\s(${WEEKDAYS.join('|')})\\b`));
  if (m) {
    const want = WEEKDAYS.indexOf(m[1]);
    let diff = (base.getDay() - want + 7) % 7;
    return shift(-diff);
  }
  if (/\bheute\b/.test(n)) return baseISO;
  return null;
}
function classify(text) {
  const clean = t => ' ' + norm(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const n = clean(text);
  const cats = state.settings.categories;
  let best = null, bestLen = 0, bestCount = 0;
  for (const c of cats) {
    let len = 0, count = 0;
    for (const k of c.keywords) {
      const kn = clean(k).trim();
      if (kn && n.includes(' ' + kn)) { count++; len = Math.max(len, kn.length); }
    }
    // Das genaueste (längste) Stichwort entscheidet, bei Gleichstand die Anzahl der Treffer
    if (len > bestLen || (len === bestLen && count > bestCount)) { best = c; bestLen = len; bestCount = count; }
  }
  const fallback = cats.find(c => norm(c.name) === 'sonstiges') || cats[cats.length - 1];
  return (bestLen ? best : fallback).name;
}
// Satzende erkennen, aber nicht bei Datumsangaben („3. Dezember“, „3.12.“) oder Abkürzungen („z. B.“)
const ABBR = ['z', 'b', 'bzw', 'ca', 'usw', 'evtl', 'ggf', 'u', 'a', 'd', 'h', 'hr', 'fr', 'nr', 'std', 'min', 'vgl', 'inkl'];
function splitSentences(p) {
  const out = [];
  let cur = '';
  const parts = p.replace(/\s+/g, ' ').split(/(?<=[.!?;])\s+/);
  for (const part of parts) {
    cur = cur ? cur + ' ' + part : part;
    const lastWord = (cur.match(/(\S+)$/) || ['', ''])[1];
    const isNumberDot = /^\d{1,2}\.(\d{1,2}\.)?$/.test(lastWord);
    const isAbbr = /\.$/.test(lastWord) && ABBR.includes(norm(lastWord.replace(/\.$/, '').split('.').pop()));
    if (!isNumberDot && !isAbbr) { out.push(cur.trim()); cur = ''; }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}
// Sätze, die eine Maßnahme beschreiben, kommen in die Spalte „Maßnahme“
const MEASURE_KEYWORDS = ['massnahme', 'ermahnt', 'ermahnung', 'verwarn', 'nachsitzen', 'nacharbeit', 'nachreichen', 'nachholen',
  'klassenbuch', 'eltern informiert', 'eltern benachrichtigt', 'eltern angeschrieben', 'gespraech gefuehrt', 'gespraech vereinbart',
  'umgesetzt', 'trainingsraum', 'ordnungsmassnahme', 'erziehungsmassnahme', 'sitzplatz gewechselt', 'auseinandergesetzt',
  'handy abgenommen', 'handy eingesammelt', 'schulleitung informiert', 'klassenleitung informiert', 'vereinbart'];
function splitMeasure(text) {
  const parts = splitSentences(text);
  const desc = [], meas = [];
  for (const p of parts) {
    const m = p.match(/^(.*?)\b(?:Maßnahme|Massnahme)n?\s*[:,-]?\s*(.+)$/i);
    if (m) { if (m[1].trim()) desc.push(m[1].trim()); meas.push(m[2].trim()); continue; }
    const n = norm(p);
    if (MEASURE_KEYWORDS.some(k => n.includes(k))) meas.push(p); else desc.push(p);
  }
  if (!desc.length) return { text, measure: '' }; // nur Maßnahme gesagt: alles als Beschreibung lassen
  return { text: desc.join(' '), measure: meas.join(' ') };
}
function analyse(text, classId, baseISO) {
  const students = state.classes[classId].students;
  // Zeilen zusammenfügen, die mitten im Satz umbrechen (z. B. aus PDFs), außer die neue Zeile beginnt mit einem Namen
  const lines = [];
  for (const raw of text.split(/\n+/)) {
    const l = raw.trim();
    if (!l) continue;
    const prev = lines[lines.length - 1];
    const startsWithName = findMentions(l, students).some(m => m.start <= (l.match(/^(?:\S+\s+){0,2}/) || [''])[0].length);
    if (prev && !/[.!?:;]$/.test(prev) && !startsWithName) lines[lines.length - 1] = prev + ' ' + l;
    else lines.push(l);
  }
  const sentences = lines.flatMap(splitSentences);
  const drafts = [];
  let open = []; // Personen, auf die sich ein folgender Satz ohne Namen bezieht („Er/Sie hat außerdem …“)
  const newDraft = (sid, candidates, date, t) => { const d = { id: uid(), studentId: sid, candidates: candidates || [], date, text: t, unclear: !sid }; drafts.push(d); return d; };
  for (const s of sentences) {
    const d = findDate(s, baseISO);
    const pieces = analyseSentence(s, students);
    if (pieces) {
      const date = d || baseISO;
      const next = [];
      for (const p of pieces) {
        const o = p.sid ? open.find(x => x.draft.studentId === p.sid && x.draft.date === date) : null;
        const draft = o ? (o.draft.text += ' ' + p.text, o.draft) : newDraft(p.sid, p.candidates, date, p.text);
        if (p.last && p.subject) next.push({ draft, plural: p.plural, spoken: p.spoken });
      }
      open = next;
    } else if (open.length) {
      for (const o of open) {
        const t = tidy(o.plural ? singularize(s, o.spoken) : s);
        if (d && d !== o.draft.date) { o.draft = newDraft(o.draft.studentId, o.draft.candidates, d, t); }
        else o.draft.text += ' ' + t;
      }
    } else if (d && !drafts.length) {
      baseISO = d; // Datum in der Überschrift (z. B. eines PDF-Protokolls) gilt für das ganze Dokument
    } else {
      open = [{ draft: newDraft('', [], d || baseISO, s), plural: false }];
    }
  }
  for (const dr of drafts) {
    const { text: descText, measure } = splitMeasure(dr.text);
    dr.text = descText;
    dr.measure = measure;
    dr.category = classify(descText);
  }
  return drafts;
}

/* ---------- Drag & Drop für Kategorien (funktioniert mit Finger und Maus) ---------- */
function catBarHtml() {
  return `<div class="cat-bar" aria-label="Kategorien">
    <span class="muted" style="align-self:center">Zum Ändern ≡ auf eine Kategorie ziehen:</span>
    ${state.settings.categories.map(c => `<div class="cat-drop" data-cat="${esc(c.name)}" style="background:${esc(c.color)}">${esc(c.name)}</div>`).join('')}
  </div>`;
}
function enableCategoryDrag(root, onDrop) {
  root.querySelectorAll('.handle').forEach(h => {
    h.addEventListener('pointerdown', e => {
      e.preventDefault();
      const card = h.closest('[data-id]');
      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.textContent = (card.dataset.preview || '').slice(0, 90);
      document.body.appendChild(ghost);
      let over = null;
      const move = ev => {
        ghost.style.left = ev.clientX + 14 + 'px';
        ghost.style.top = ev.clientY + 14 + 'px';
        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        const t = el && el.closest('.cat-drop');
        if (t !== over) { if (over) over.classList.remove('over'); over = t; if (over) over.classList.add('over'); }
      };
      const end = ev => {
        h.removeEventListener('pointermove', move);
        h.removeEventListener('pointerup', end);
        h.removeEventListener('pointercancel', end);
        ghost.remove();
        if (over) { over.classList.remove('over'); if (ev.type === 'pointerup') onDrop(card.dataset.id, over.dataset.cat); }
      };
      try { h.setPointerCapture(e.pointerId); } catch (_) { /* ältere Browser */ }
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', end);
      h.addEventListener('pointercancel', end);
      move(e);
    });
  });
}
function chooseCategory(current, cb) {
  modal(`<h3>Kategorie wählen</h3><div class="row">
    ${state.settings.categories.map(c => `<button class="cat-drop" data-cat="${esc(c.name)}" style="background:${esc(c.color)};${c.name === current ? 'outline:3px solid #000' : ''}">${esc(c.name)}</button>`).join('')}
    </div><div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn secondary" data-a="x">Abbrechen</button></div>`, box => {
    box.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { closeModal(); cb(b.dataset.cat); });
    box.querySelector('[data-a=x]').onclick = closeModal;
  });
}
function entryCardHtml(e, opts) {
  const c = catByName(e.category);
  const studentSel = opts.students ? `<select data-f="student">
      <option value="">— bitte wählen —</option>
      ${opts.students.map(s => `<option value="${esc(s.id)}" ${s.id === e.studentId ? 'selected' : ''}>${esc(sortName(s))}${e.candidates && e.candidates.includes(s.id) ? ' (?)' : ''}</option>`).join('')}
    </select>` : '';
  return `<div class="entry ${e.unclear && !e.studentId ? 'unclear' : ''}" data-id="${esc(e.id)}" data-preview="${esc(e.text)}">
    <span class="handle" aria-label="Ziehen, um Kategorie zu ändern">≡</span>
    <div class="body">
      <div class="meta">
        ${studentSel}
        <input type="date" data-f="date" value="${esc(e.date)}">
        <button class="cat-chip" data-f="cat" style="background:${esc(c.color)};border:0">${esc(e.category)}</button>
        <span class="spacer"></span>
        <button class="btn secondary small" data-f="del" aria-label="Eintrag löschen">Löschen</button>
      </div>
      <textarea data-f="text" placeholder="Vorfall / Beschreibung">${esc(e.text)}</textarea>
      <textarea data-f="measure" class="measure" placeholder="Maßnahme (optional)">${esc(e.measure || '')}</textarea>
    </div>
  </div>`;
}
function bindEntryCards(root, list, onChange, opts = {}) {
  root.querySelectorAll('.entry').forEach(card => {
    const e = list.find(x => x.id === card.dataset.id);
    if (!e) return;
    const q = f => card.querySelector(`[data-f=${f}]`);
    if (q('student')) q('student').onchange = ev => { e.studentId = ev.target.value; card.classList.toggle('unclear', !e.studentId); onChange(false); };
    q('date').onchange = ev => { e.date = ev.target.value || e.date; onChange(opts.rerenderOnDate); };
    q('text').oninput = ev => { e.text = ev.target.value; card.dataset.preview = e.text; onChange(false); };
    q('measure').oninput = ev => { e.measure = ev.target.value; onChange(false); };
    q('cat').onclick = () => chooseCategory(e.category, name => { e.category = name; onChange(true); });
    q('del').onclick = async () => {
      if (opts.confirmDelete && !(await confirmBox('Diesen Eintrag wirklich löschen?', 'Löschen', true))) return;
      list.splice(list.indexOf(e), 1);
      onChange(true);
    };
  });
  enableCategoryDrag(root, (id, cat) => {
    const e = list.find(x => x.id === id);
    if (e) { e.category = cat; onChange(true); toast(`Kategorie: ${cat}`, 1500); }
  });
}

/* ---------- Prüfen und Speichern ---------- */
function viewReview() {
  const id = route.classId;
  const cls = state.classes[id];
  const drafts = route.drafts;
  $('#title').textContent = `${groupLabel(id)}: prüfen`;
  const unclear = drafts.filter(d => !d.studentId).length;
  $('#view').innerHTML = `
    <div class="hint">Bitte kurz prüfen: Schüler/in, Datum, Kategorie und Text. Gelb markierte Einträge konnten nicht sicher zugeordnet werden.</div>
    ${catBarHtml()}
    <div id="drafts">${drafts.map(d => entryCardHtml(d, { students: cls.students })).join('') || '<p class="muted">Keine Einträge.</p>'}</div>
    <div class="row" style="margin-top:14px">
      <button class="btn secondary" id="discard">Verwerfen</button>
      <span class="spacer"></span>
      <span class="muted" id="unclearInfo">${unclear ? unclear + ' ohne Zuordnung' : ''}</span>
      <button class="btn" id="saveAll">Alle speichern</button>
    </div>`;
  bindEntryCards($('#drafts'), drafts, rerender => {
    if (rerender) viewReview();
    else { const u = drafts.filter(d => !d.studentId).length; $('#unclearInfo').textContent = u ? u + ' ohne Zuordnung' : ''; }
  });
  $('#discard').onclick = async () => { if (await confirmBox('Aufnahme verwerfen?', 'Verwerfen', true)) { route = { name: 'home' }; history_.length = 0; render(); } };
  $('#saveAll').onclick = () => {
    if (drafts.some(d => !d.studentId)) { toast('Bitte allen gelben Einträgen eine Person zuordnen oder sie löschen.'); return; }
    const now = new Date().toISOString();
    for (const d of drafts) {
      if (!d.text.trim() && !(d.measure || '').trim()) continue;
      state.entries.push({ id: uid(), classId: id, studentId: d.studentId, date: d.date, category: d.category, text: d.text.trim(), measure: (d.measure || '').trim(), createdAt: now });
    }
    save();
    toast(`${drafts.length} Eintrag/Einträge gespeichert.`);
    history_.length = 0;
    route = { name: 'home' };
    render();
  };
}

/* ---------- Schülerliste und Einzelansicht ---------- */
function viewStudents() {
  const id = route.classId;
  const cls = state.classes[id];
  $('#title').textContent = `${groupLabel(id)}: Schüler/innen`;
  const count = sid => state.entries.filter(e => e.studentId === sid).length;
  $('#view').innerHTML = `
    <div class="row">
      <button class="btn" id="rec">🎤 Aufnehmen</button>
      <span class="spacer"></span>
      <button class="btn secondary" id="print">🖨 Liste drucken</button>
      <button class="btn secondary" id="imp">CSV/Excel importieren</button>
      <button class="btn secondary" id="add">Person hinzufügen</button>
    </div>
    <h2>${cls.students.length} Schüler/innen</h2>
    <div class="list">${cls.students.map(s => `<div class="list-item click" data-s="${esc(s.id)}">
      <span style="flex:1">${esc(sortName(s))}</span><span class="badge">${count(s.id)}</span><span class="muted">›</span></div>`).join('') ||
      '<div class="list-item muted">Noch keine Namen. CSV- oder Excel-Datei importieren oder Person hinzufügen.</div>'}</div>`;
  $('#rec').onclick = () => openClass(id);
  $('#print').onclick = () => printListDialog(id);
  $('#imp').onclick = () => pickCsv(id);
  $('#add').onclick = () => {
    modal(`<h3>Person hinzufügen</h3>
      <div class="field"><label>Vorname</label><input type="text" id="nf"></div>
      <div class="field"><label>Nachname</label><input type="text" id="nl"></div>
      <div class="row"><span class="spacer"></span><button class="btn secondary" data-a="x">Abbrechen</button><button class="btn" data-a="ok">Hinzufügen</button></div>`, box => {
      box.querySelector('[data-a=x]').onclick = closeModal;
      box.querySelector('[data-a=ok]').onclick = () => {
        const first = $('#nf').value.trim(), last = $('#nl').value.trim();
        if (!first && !last) return;
        cls.students.push({ id: uid(), first, last });
        cls.students.sort((a, b) => sortName(a).localeCompare(sortName(b), 'de'));
        save(); closeModal(); render();
      };
    });
  };
  $('#view').querySelectorAll('[data-s]').forEach(el => el.onclick = () => go({ name: 'student', classId: id, studentId: el.dataset.s }));
}
function viewStudent() {
  const cls = state.classes[route.classId];
  const st = cls.students.find(s => s.id === route.studentId);
  if (!st) { back(); return; }
  $('#title').textContent = fullName(st);
  const mine = state.entries.filter(e => e.studentId === st.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  $('#view').innerHTML = `
    <div class="row">
      <span class="muted">${esc(groupLabel(route.classId))} · ${mine.length} Einträge</span>
      <span class="spacer"></span>
      <button class="btn secondary" id="new">Eintrag hinzufügen</button>
      <button class="btn" id="pdf">📄 PDF erstellen</button>
    </div>
    ${mine.length ? catBarHtml() : ''}
    <div id="entries">${mine.map(e => entryCardHtml(e, {})).join('') || '<p class="muted">Noch keine Einträge.</p>'}</div>
    <h2>Person verwalten</h2>
    <div class="row">
      <button class="btn secondary small" id="rename">Namen ändern</button>
      <button class="btn danger small" id="remove">${isCourse(route.classId) ? 'Aus diesem Kurs entfernen' : 'Person und alle Einträge löschen'}</button>
    </div>`;
  // Änderungen wirken direkt auf state.entries
  bindEntryCards($('#entries'), state.entries, rerender => { save(); if (rerender) viewStudent(); }, { confirmDelete: true, rerenderOnDate: true });
  $('#pdf').onclick = () => exportPdf(route.classId, st);
  $('#new').onclick = () => {
    const cat = state.settings.categories.find(c => norm(c.name) === 'sonstiges') || state.settings.categories[0];
    state.entries.push({ id: uid(), classId: route.classId, studentId: st.id, date: todayISO(), category: cat.name, text: '', measure: '', createdAt: new Date().toISOString() });
    save(); viewStudent();
    const first = $('#entries textarea'); if (first) first.focus();
  };
  $('#rename').onclick = () => {
    modal(`<h3>Namen ändern</h3>
      <div class="field"><label>Vorname</label><input type="text" id="nf" value="${esc(st.first)}"></div>
      <div class="field"><label>Nachname</label><input type="text" id="nl" value="${esc(st.last)}"></div>
      <div class="row"><span class="spacer"></span><button class="btn secondary" data-a="x">Abbrechen</button><button class="btn" data-a="ok">Speichern</button></div>`, box => {
      box.querySelector('[data-a=x]').onclick = closeModal;
      box.querySelector('[data-a=ok]').onclick = () => { st.first = $('#nf').value.trim(); st.last = $('#nl').value.trim(); save(); closeModal(); render(); };
    });
  };
  $('#remove').onclick = async () => {
    const elsewhere = Object.keys(state.classes).filter(k => k !== route.classId && state.classes[k].students.some(s => s.id === st.id));
    if (elsewhere.length) {
      const here = state.entries.filter(e => e.studentId === st.id && e.classId === route.classId).length;
      if (!(await confirmBox(`${fullName(st)} aus ${groupLabel(route.classId)} entfernen? ${here} Einträge aus dieser Gruppe werden gelöscht, die übrigen bleiben (${elsewhere.map(groupLabel).join(', ')}).`, 'Entfernen', true))) return;
      cls.students = cls.students.filter(s => s.id !== st.id);
      state.entries = state.entries.filter(e => !(e.studentId === st.id && e.classId === route.classId));
    } else {
      if (!(await confirmBox(`${fullName(st)} und alle ${mine.length} Einträge endgültig löschen?`, 'Endgültig löschen', true))) return;
      cls.students = cls.students.filter(s => s.id !== st.id);
      state.entries = state.entries.filter(e => e.studentId !== st.id);
    }
    save(); back();
  };
}

/* ---------- PDF (lokal erzeugt, verlässt das Gerät nur, wenn Sie es teilen) ---------- */
function buildPdf(classId, st) {
  // Aufbau nach Philipps Vorlage: Schülername, darunter Tabelle Datum | Vorfall / Beschreibung | Kategorie | Maßnahme
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const entries = state.entries.filter(e => e.studentId === st.id).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const W = doc.internal.pageSize.getWidth();
  const L = 25, R = 25;
  doc.setFont('DokuSans', 'normal'); doc.setFontSize(12); doc.setTextColor(0);
  doc.text(`${st.first} ${st.last}`.trim(), L, 28);
  doc.setFontSize(9); doc.setTextColor(90);
  const home = homeGroupOf(st.id, classId);
  const info = [groupLabel(home), `Schuljahr ${schoolYear()}`, state.settings.teacher, state.settings.school].filter(Boolean).join(' · ');
  doc.text(info, W - R, 28, { align: 'right' });
  const line = { lineColor: [0, 0, 0], lineWidth: 0.2 };
  doc.autoTable({
    startY: 33,
    head: [['Datum', 'Vorfall / Beschreibung', 'Kategorie', 'Maßnahme']],
    body: entries.length ? entries.map(e => [fmtDate(e.date), e.text, e.category, e.measure || '']) : [['', '', '', ''], ['', '', '', '']],
    theme: 'plain',
    styles: { font: 'DokuSans', fontSize: 10, textColor: 0, cellPadding: { top: 1.4, bottom: 1.4, left: 1.8, right: 1.8 }, valign: 'top', minCellHeight: 6, ...line },
    headStyles: { fontStyle: 'normal', fontSize: 11, fillColor: false, textColor: 0, ...line },
    columnStyles: { 0: { cellWidth: 23 }, 1: { cellWidth: 59 }, 2: { cellWidth: 39 }, 3: { cellWidth: 39 } },
    margin: { left: L, right: R, top: 20, bottom: 18 },
  });
  pdfFooter(doc, L, R);
  return doc;
}
function pdfFooter(doc, L, R) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const pages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8); doc.setTextColor(120);
    doc.text(`Vertraulich · erstellt am ${fmtDate(todayISO())}`, L, H - 10);
    if (pages > 1) doc.text(`Seite ${i} von ${pages}`, W - R, H - 10, { align: 'right' });
  }
}
function safeFile(s) { return s.replace(/[^\p{L}\p{N}_-]+/gu, '_'); }
async function exportPdf(classId, st) {
  let blob, name;
  try {
    const doc = buildPdf(classId, st);
    blob = doc.output('blob');
    name = `Doku_${safeFile(st.last)}_${safeFile(st.first)}_${safeFile(groupName(homeGroupOf(st.id, classId)))}_${todayISO()}.pdf`;
  } catch (e) { toast('PDF konnte nicht erstellt werden: ' + e.message); return; }
  await sharePdf(blob, name);
}
// Teilen-Menü des iPads (enthält „Drucken“), sonst Download
async function sharePdf(blob, name) {
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- Schülerlisten drucken ---------- */
const LIST_SORTS = {
  count: { label: 'Nach Anzahl der Eintragungen', hint: 'Meiste Eintragungen zuerst, mit Aufteilung auf die Kategorien', title: 'sortiert nach Eintragungen', file: 'Eintragungen' },
  category: { label: 'Nach Kategorien', hint: 'Je Kategorie eine Tabelle mit den betroffenen Schüler/innen', title: 'sortiert nach Kategorien', file: 'Kategorien' },
  name: { label: 'Alphabetisch', hint: 'Nach Nachname, mit Anzahl der Eintragungen', title: 'alphabetisch', file: 'alphabetisch' },
};
function printListDialog(classId) {
  if (!state.classes[classId].students.length) { closeModal(); toast('In dieser Gruppe sind noch keine Namen.'); return; }
  modal(`<h3>Schülerliste drucken: ${esc(groupLabel(classId))}</h3>
    <div class="list">${Object.entries(LIST_SORTS).map(([k, o]) => `<div class="list-item click" data-sort="${k}">
      <span style="flex:1">${esc(o.label)}<br><span class="muted">${esc(o.hint)}</span></span><span class="muted">›</span></div>`).join('')}</div>
    <p class="muted">Es öffnet sich das Teilen-Menü. Dort „Drucken“ wählen.</p>
    <div class="row"><span class="spacer"></span><button class="btn secondary" data-a="x">Abbrechen</button></div>`, box => {
    box.querySelector('[data-a=x]').onclick = closeModal;
    box.querySelectorAll('[data-sort]').forEach(el => el.onclick = () => { closeModal(); exportList(classId, el.dataset.sort); });
  });
}
// Je Person: Anzahl, letztes Datum und Einträge je Kategorie (Reihenfolge der Kategorien wie in den Einstellungen)
function listStats(classId) {
  const people = state.classes[classId].students.map(st => ({ st, entries: state.entries.filter(e => e.studentId === st.id) }));
  const used = new Set(people.flatMap(p => p.entries.map(e => e.category)));
  const known = state.settings.categories.map(c => c.name).filter(n => used.has(n));
  const categories = [...known, ...[...used].filter(n => !known.includes(n)).sort((a, b) => a.localeCompare(b, 'de'))];
  for (const p of people) {
    p.count = p.entries.length;
    p.last = p.entries.reduce((m, e) => (e.date > m ? e.date : m), '');
    p.byCat = categories.map(name => ({ name, dates: p.entries.filter(e => e.category === name).map(e => e.date).sort() })).filter(c => c.dates.length);
  }
  return { people, categories };
}
function buildListPdf(classId, sort) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const L = 20, R = 20;
  const byName = (a, b) => sortName(a.st).localeCompare(sortName(b.st), 'de');
  const { people, categories } = listStats(classId);
  people.sort(byName);
  doc.setFont('DokuSans', 'normal'); doc.setFontSize(14); doc.setTextColor(0);
  doc.text(`Schülerliste ${groupLabel(classId)}`, L, 22);
  doc.setFontSize(9); doc.setTextColor(90);
  doc.text([LIST_SORTS[sort].title, `Schuljahr ${schoolYear()}`, state.settings.teacher, state.settings.school].filter(Boolean).join(' · '), L, 28);
  const line = { lineColor: [0, 0, 0], lineWidth: 0.2 };
  const table = {
    theme: 'plain',
    rowPageBreak: 'avoid',
    styles: { font: 'DokuSans', fontSize: 10, textColor: 0, cellPadding: { top: 1.4, bottom: 1.4, left: 1.8, right: 1.8 }, valign: 'top', ...line },
    headStyles: { fontStyle: 'bold', fillColor: [235, 235, 235], textColor: 0, ...line },
    margin: { left: L, right: R, top: 20, bottom: 18 },
  };
  if (sort !== 'category') {
    if (sort === 'count') people.sort((a, b) => b.count - a.count || byName(a, b));
    doc.autoTable({
      ...table, startY: 33,
      head: [['Nr.', 'Name', 'Eintragungen', 'Kategorien', 'Zuletzt']],
      body: people.map((p, i) => [i + 1, sortName(p.st), p.count, p.byCat.map(c => `${c.name}: ${c.dates.length}`).join('\n'), p.last ? fmtDate(p.last) : '']),
      columnStyles: { 0: { cellWidth: 11, halign: 'right' }, 1: { cellWidth: 52 }, 2: { cellWidth: 26, halign: 'center' }, 3: { cellWidth: 58 }, 4: { cellWidth: 23 } },
    });
  } else {
    let y = 36;
    const heading = text => {
      if (y > H - 45) { doc.addPage(); y = 24; } // Überschrift nicht allein am Seitenende
      doc.setFont('DokuSans', 'bold'); doc.setFontSize(11); doc.setTextColor(0);
      doc.text(text, L, y);
      doc.setFont('DokuSans', 'normal');
    };
    for (const name of categories) {
      const rows = people.map(p => ({ p, c: p.byCat.find(c => c.name === name) })).filter(r => r.c)
        .sort((a, b) => b.c.dates.length - a.c.dates.length || byName(a.p, b.p));
      const total = rows.reduce((n, r) => n + r.c.dates.length, 0);
      heading(`${name} (${total} ${total === 1 ? 'Eintragung' : 'Eintragungen'})`);
      doc.autoTable({
        ...table, startY: y + 2.5,
        head: [['Name', 'Anzahl', 'Datum']],
        body: rows.map(r => [sortName(r.p.st), r.c.dates.length, r.c.dates.map(fmtDate).join(', ')]),
        columnStyles: { 0: { cellWidth: 60 }, 1: { cellWidth: 20, halign: 'center' }, 2: { cellWidth: 90 } },
      });
      y = doc.lastAutoTable.finalY + 11;
    }
    const none = people.filter(p => !p.count);
    if (none.length) {
      heading(`Ohne Eintragungen (${none.length})`);
      doc.autoTable({ ...table, startY: y + 2.5, body: none.map(p => [sortName(p.st)]) });
    }
  }
  pdfFooter(doc, L, R);
  return doc;
}
async function exportList(classId, sort) {
  let blob;
  try { blob = buildListPdf(classId, sort).output('blob'); }
  catch (e) { toast('Liste konnte nicht erstellt werden: ' + e.message); return; }
  await sharePdf(blob, `Liste_${safeFile(groupName(classId))}_${LIST_SORTS[sort].file}_${todayISO()}.pdf`);
}

/* ---------- Einstellungen ---------- */
function viewSettings() {
  $('#title').textContent = 'Einstellungen';
  const s = state.settings;
  $('#view').innerHTML = `
    <h2>Angaben für das PDF</h2>
    <div class="field"><label>Lehrkraft</label><input type="text" id="teacher" value="${esc(s.teacher)}"></div>
    <div class="field"><label>Schule</label><input type="text" id="school" value="${esc(s.school)}"></div>

    <h2>Klassen</h2>
    <div class="field"><label>Jahrgangsstufen (mit Komma getrennt)</label><input type="text" id="grades" value="${esc(s.grades.join(', '))}"></div>
    <div class="field"><label>Klassenbuchstaben (mit Komma getrennt)</label><input type="text" id="letters" value="${esc(s.letters.join(', '))}"></div>

    <h2>Sprachaufnahme</h2>
    <label class="switch"><input type="checkbox" id="direct" ${s.directSpeech ? 'checked' : ''}> Direktaufnahme per Knopf (ohne Tastatur)</label>
    <div class="warn"><b>Datenschutz-Hinweis:</b> Bei der Direktaufnahme lässt Safari die Sprache von Apple-Servern erkennen. Gesprochene Schülernamen und Beobachtungen verlassen dann das Gerät.
      Datenschutzfreundlicher ist das Diktat über die iPad-Tastatur (Standard). ${speechSupported() ? '' : '<br><i>Auf diesem Gerät/Browser ist die Direktaufnahme nicht verfügbar.</i>'}</div>

    <h2>Kategorien</h2>
    <p class="muted">Stichwörter steuern die automatische Zuordnung. Groß-/Kleinschreibung und Umlaute spielen keine Rolle. Wortanfänge genügen (z. B. „verspät“).</p>
    <div id="cats">${s.categories.map((c, i) => `<div class="entry" data-i="${i}">
      <input type="color" data-f="color" value="${esc(c.color)}" style="width:44px;height:44px;border:0;background:none">
      <div class="body">
        <input type="text" data-f="name" value="${esc(c.name)}" style="width:100%;font-weight:600;margin-bottom:6px;border:1px solid var(--line);border-radius:8px;padding:6px">
        <textarea data-f="kw" placeholder="Stichwörter, mit Komma getrennt">${esc(c.keywords.join(', '))}</textarea>
      </div>
      <button class="btn secondary small" data-f="del">✕</button></div>`).join('')}</div>
    <div class="row"><button class="btn secondary" id="addCat">Kategorie hinzufügen</button>
      <button class="btn secondary" id="resetCat">Standard-Kategorien wiederherstellen</button></div>

    <h2>Sicherung</h2>
    <p class="muted">Die Daten liegen nur auf diesem iPad. Erstellen Sie regelmäßig eine Sicherung (z. B. in „Dateien“ auf dem iPad oder auf einem dienstlichen Speicher). Die Sicherungsdatei enthält Schülerdaten, bitte entsprechend schützen.</p>
    <div class="row">
      <button class="btn secondary" id="backup">Sicherung speichern</button>
      <button class="btn secondary" id="restore">Sicherung laden</button>
      <span class="spacer"></span>
      <button class="btn danger" id="wipe">Alle Daten löschen</button>
    </div>
    <p class="muted" id="storageInfo"></p>
    <div class="row" style="margin-top:20px"><span class="spacer"></span><button class="btn" id="saveSettings">Einstellungen speichern</button></div>`;

  const readCats = () => {
    const out = [];
    $('#cats').querySelectorAll('[data-i]').forEach(row => {
      const name = row.querySelector('[data-f=name]').value.trim();
      if (!name) return;
      out.push({ name, color: row.querySelector('[data-f=color]').value, keywords: row.querySelector('[data-f=kw]').value.split(',').map(k => k.trim()).filter(Boolean) });
    });
    return out;
  };
  $('#cats').querySelectorAll('[data-f=del]').forEach(b => b.onclick = () => { s.categories = readCats().filter((_, i) => i !== +b.closest('[data-i]').dataset.i); viewSettings(); });
  $('#addCat').onclick = () => { s.categories = readCats(); s.categories.push({ name: 'Neue Kategorie', color: '#64748b', keywords: [] }); viewSettings(); };
  $('#resetCat').onclick = async () => { if (await confirmBox('Kategorien auf Standard zurücksetzen?', 'Zurücksetzen')) { s.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)); save(); viewSettings(); } };
  $('#direct').onchange = async ev => {
    if (ev.target.checked && !(await confirmBox('Direktaufnahme einschalten? Gesprochene Inhalte werden dann von Apple-Servern erkannt.', 'Einschalten', true))) ev.target.checked = false;
  };
  $('#saveSettings').onclick = () => {
    const oldNames = s.categories.map(c => c.name);
    s.teacher = $('#teacher').value.trim();
    s.school = $('#school').value.trim();
    const grades = $('#grades').value.split(',').map(x => parseInt(x, 10)).filter(x => x > 0 && x < 14);
    const letters = $('#letters').value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
    if (grades.length) s.grades = grades;
    if (letters.length) s.letters = letters;
    s.directSpeech = $('#direct').checked;
    const cats = readCats();
    if (cats.length) {
      // Umbenannte Kategorien in bestehenden Einträgen nachziehen (gleiche Position)
      cats.forEach((c, i) => { const o = oldNames[i]; if (o && o !== c.name && !cats.some(x => x.name === o)) state.entries.forEach(e => { if (e.category === o) e.category = c.name; }); });
      s.categories = cats;
    }
    syncClasses();
    save();
    toast('Gespeichert.');
    back();
  };
  $('#backup').onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
    const name = `Schuelerdoku-Sicherung_${todayISO()}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  };
  $('#restore').onclick = () => {
    const p = $('#backupPicker'); p.value = '';
    p.onchange = async () => {
      try {
        const data = JSON.parse(await readTextFile(p.files[0]));
        if (!data || !data.settings || !data.classes || !Array.isArray(data.entries)) throw new Error('Keine gültige Sicherungsdatei.');
        if (!(await confirmBox(`Sicherung mit ${data.entries.length} Einträgen laden? Die aktuellen Daten auf diesem Gerät werden ersetzt.`, 'Laden', true))) return;
        state = data; syncClasses(); save(); toast('Sicherung geladen.'); history_.length = 0; route = { name: 'home' }; render();
      } catch (e) { toast('Fehler: ' + e.message); }
    };
    p.click();
  };
  $('#wipe').onclick = async () => {
    if (!(await confirmBox('Wirklich ALLE Klassen, Namen und Einträge auf diesem Gerät löschen?', 'Alles löschen', true))) return;
    state = defaultState(); syncClasses(); save(); toast('Alle Daten gelöscht.'); history_.length = 0; route = { name: 'home' }; render();
  };
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => {
    $('#storageInfo') && ($('#storageInfo').textContent = p ? 'Speicher ist dauerhaft geschützt.' : 'Hinweis: Speicher ist nicht als dauerhaft markiert. Bitte die App vom Home-Bildschirm aus nutzen und Sicherungen erstellen.');
  });
}

/* ---------- Start ---------- */
async function start() {
  $('#btnBack').onclick = back;
  $('#btnSettings').onclick = () => { if (route.name !== 'settings') go({ name: 'settings' }); };
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  // Dateien, die neben die Buttons fallen, nicht im Browser öffnen
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => e.preventDefault());
  try { await loadState(); } catch (e) { state = defaultState(); syncClasses(); toast('Speicher nicht verfügbar: ' + e.message, 6000); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  render();
}
start();

// Für Tests
window.__doku = { pdfToText, xlsxToRows, analyse, parseCsv, rowsToStudents, findDate, classify, getState: () => state, buildPdf };
