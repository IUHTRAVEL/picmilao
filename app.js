'use strict';
/* PicMilao demo app — My Photos local matching. No uploads, no identification. */

const $ = (id) => document.getElementById(id);
const refInput = $('refInput'), galInput = $('galInput'), folderInput = $('folderInput');
const refThumbs = $('refThumbs'), galThumbs = $('galThumbs'), galCount = $('galCount'), statusEl = $('status');
const resultsEl = $('results'), resultsHead = $('resultsHead'), resultsTitle = $('resultsTitle');
const progressWrap = $('progressWrap'), progressBar = $('progressBar'), progressText = $('progressText');

let referenceFiles = [];   // max 2
let galleryFiles = [];
let refUrls = [];
let galUrls = [];
let matches = [];          // {file, score, url}
const THRESHOLDS = { strict: 90, balanced: 75, broad: 60 };

function setStatus(msg) { statusEl.textContent = msg || ''; }
function isImage(f) { return f && f.type && f.type.indexOf('image/') === 0; }

/* ---------- menu / install / service worker ---------- */
$('burger').addEventListener('click', () => {
  const menu = $('menu');
  const open = menu.classList.toggle('open');
  $('burger').setAttribute('aria-expanded', open ? 'true' : 'false');
});
document.querySelectorAll('.menu a').forEach(a =>
  a.addEventListener('click', () => $('menu').classList.remove('open')));

let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
$('installBtn').addEventListener('click', async () => {
  if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; }
  else setStatus('To install: open the browser menu and tap “Install app” or “Add to Home screen”.');
  document.getElementById('my-photos').scrollIntoView({ behavior: 'smooth' });
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
if (!('webkitdirectory' in document.createElement('input'))) $('folderLabel').style.display = 'none';

/* ---------- file picking ---------- */
function makeRemoveBtn(label, onRemove) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'thumb-remove';
  btn.textContent = '×';
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onRemove(); });
  return btn;
}
function renderReferences() {
  refThumbs.innerHTML = '';
  referenceFiles.forEach((f, idx) => {
    const fig = document.createElement('figure');
    const img = document.createElement('img');
    img.src = refUrls[idx]; img.alt = 'Reference photo';
    const cap = document.createElement('figcaption'); cap.textContent = f.name;
    const removeBtn = makeRemoveBtn('Remove reference photo ' + f.name, () => {
      URL.revokeObjectURL(refUrls[idx]);
      referenceFiles.splice(idx, 1);
      refUrls.splice(idx, 1);
      refInput.value = '';
      renderReferences();
      setStatus(referenceFiles.length
        ? referenceFiles.length + ' reference photo(s) ready.'
        : 'Reference photo removed. Choose 1 or 2 reference photos.');
    });
    fig.append(img, removeBtn, cap); refThumbs.appendChild(fig);
  });
}
function renderGallery() {
  galThumbs.innerHTML = '';
  galleryFiles.forEach((f, idx) => {
    const fig = document.createElement('figure');
    const img = document.createElement('img');
    img.src = galUrls[idx]; img.alt = f.name; img.loading = 'lazy';
    const cap = document.createElement('figcaption'); cap.textContent = f.name;
    const removeBtn = makeRemoveBtn('Remove gallery photo ' + f.name, () => {
      URL.revokeObjectURL(galUrls[idx]);
      galleryFiles.splice(idx, 1);
      galUrls.splice(idx, 1);
      galInput.value = ''; folderInput.value = '';
      renderGallery();
      setStatus(galleryFiles.length
        ? 'Photo removed. ' + galleryFiles.length + ' gallery photo(s) selected.'
        : 'Photo removed. No gallery photos selected.');
    });
    fig.append(img, removeBtn, cap); galThumbs.appendChild(fig);
  });
  galCount.textContent = galleryFiles.length
    ? galleryFiles.length + ' gallery photo(s) selected. They stay on your device.'
    : 'No gallery photos selected yet.';
}
function addReferences(files) {
  const imgs = Array.from(files).filter(isImage);
  if (!imgs.length) { setStatus('Please choose an image file for the reference.'); return; }
  refUrls.forEach(u => URL.revokeObjectURL(u));
  referenceFiles = imgs.slice(0, 2);
  refUrls = referenceFiles.map(f => URL.createObjectURL(f));
  renderReferences();
  setStatus(referenceFiles.length + ' reference photo(s) ready.');
}
function addGallery(files) {
  const imgs = Array.from(files).filter(isImage);
  if (!imgs.length) { setStatus('No image files found in that selection.'); return; }
  galUrls.forEach(u => URL.revokeObjectURL(u));
  galleryFiles = imgs;
  galUrls = galleryFiles.map(f => URL.createObjectURL(f));
  renderGallery();
  setStatus('');
}
refInput.addEventListener('change', () => addReferences(refInput.files));
galInput.addEventListener('change', () => addGallery(galInput.files));
folderInput.addEventListener('change', () => addGallery(folderInput.files));

function wireDrop(id, handler) {
  const el = $(id);
  ['dragenter', 'dragover'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.remove('drag'); }));
  el.addEventListener('drop', e => handler(e.dataTransfer.files));
}
wireDrop('refDrop', addReferences);
wireDrop('galDrop', addGallery);
document.addEventListener('paste', (e) => {
  const files = Array.from(e.clipboardData.files || []).filter(isImage);
  if (files.length) addReferences(files);
});

/* ---------- image features ---------- */
async function featuresOf(file) {
  const bmp = await createImageBitmap(file);
  const maxSide = 256;
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  const data = ctx.getImageData(0, 0, w, h).data;
  return window.PicMilaoMatch.featuresFromPixels(data, w, h);
}

/* ---------- search ---------- */
$('findBtn').addEventListener('click', runSearch);
async function runSearch() {
  if (!referenceFiles.length) { setStatus('First choose 1 or 2 reference photos.'); return; }
  if (!galleryFiles.length) { setStatus('Now choose your gallery photos.'); return; }
  const sens = document.querySelector('input[name="sens"]:checked').value;
  const threshold = THRESHOLDS[sens];
  $('findBtn').disabled = true;
  progressWrap.hidden = false;
  resultsEl.innerHTML = ''; resultsHead.hidden = true; matches = [];
  try {
    const refs = [];
    for (const f of referenceFiles) refs.push(await featuresOf(f));
    const scored = [];
    for (let i = 0; i < galleryFiles.length; i++) {
      const file = galleryFiles[i];
      try {
        const feat = await featuresOf(file);
        const score = window.PicMilaoMatch.bestSimilarity(refs, feat);
        if (score >= threshold) scored.push({ file, score });
      } catch (err) { /* unreadable file: skip */ }
      const pct = Math.round((i + 1) / galleryFiles.length * 100);
      progressBar.style.width = pct + '%';
      progressText.textContent = 'Checking photo ' + (i + 1) + ' of ' + galleryFiles.length + '…';
      if (i % 8 === 7) await new Promise(r => setTimeout(r, 0)); // keep UI responsive
    }
    scored.sort((a, b) => b.score - a.score);
    matches = scored;
    renderResults(threshold);
    setStatus(matches.length
      ? 'Done. ' + matches.length + ' matching photo(s) found in your gallery.'
      : 'No matches at this sensitivity. Try Broad, or a clearer reference photo.');
  } catch (err) {
    setStatus('Something went wrong reading those photos. Please try different files.');
  } finally {
    $('findBtn').disabled = false;
    progressWrap.hidden = true; progressBar.style.width = '0';
  }
}

function renderResults(threshold, checkedSet) {
  resultsEl.innerHTML = '';
  resultsHead.hidden = matches.length === 0;
  resultsTitle.textContent = 'Matching folder — ' + matches.length + ' photo(s), ' + threshold + '%+';
  matches.forEach((m, idx) => {
    m.url = URL.createObjectURL(m.file);
    const card = document.createElement('div'); card.className = 'result-card';
    const img = document.createElement('img'); img.src = m.url; img.alt = m.file.name; img.loading = 'lazy';
    const badge = document.createElement('span'); badge.className = 'match-badge';
    badge.textContent = m.score + '% match';
    const meta = document.createElement('div'); meta.className = 'meta';
    const name = document.createElement('p'); name.className = 'name'; name.textContent = m.file.name;
    const row = document.createElement('div'); row.className = 'row';
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = checkedSet ? checkedSet.has(m) : true;
    cb.dataset.idx = idx; cb.className = 'pick';
    label.append(cb, document.createTextNode(' Select'));
    const dl = document.createElement('button');
    dl.type = 'button'; dl.className = 'dl-btn'; dl.textContent = 'Download';
    dl.addEventListener('click', () => downloadOne(m));
    row.append(label, dl); meta.append(name, row);
    const removeBtn = makeRemoveBtn('Remove matching photo ' + m.file.name, () => {
      const checked = new Set(selectedMatches());
      checked.delete(m);
      if (m.url) URL.revokeObjectURL(m.url);
      matches.splice(idx, 1);
      renderResults(threshold, checked);
      setStatus(matches.length
        ? 'Photo removed. ' + matches.length + ' matching photo(s) left.'
        : 'Photo removed. No matching photos left.');
    });
    card.append(img, badge, removeBtn, meta);
    resultsEl.appendChild(card);
  });
}

function downloadOne(m) {
  const a = document.createElement('a');
  a.href = m.url || URL.createObjectURL(m.file);
  a.download = m.file.name;
  document.body.appendChild(a); a.click(); a.remove();
}
function selectedMatches() {
  return Array.from(document.querySelectorAll('.pick:checked'))
    .map(cb => matches[Number(cb.dataset.idx)]).filter(Boolean);
}
$('selectAllBtn').addEventListener('click', () =>
  document.querySelectorAll('.pick').forEach(cb => { cb.checked = true; }));
$('selectNoneBtn').addEventListener('click', () =>
  document.querySelectorAll('.pick').forEach(cb => { cb.checked = false; }));

$('zipBtn').addEventListener('click', async () => {
  const picked = selectedMatches();
  if (!picked.length) { setStatus('Tick at least one photo to download.'); return; }
  if (typeof JSZip === 'undefined') {
    setStatus('ZIP library could not load — downloading photos one by one instead.');
    picked.forEach((m, i) => setTimeout(() => downloadOne(m), i * 400));
    return;
  }
  setStatus('Making your ZIP folder…');
  const zip = new JSZip();
  const folder = zip.folder('PicMilao-matches');
  const used = {};
  picked.forEach(m => {
    let name = m.file.name || 'photo.jpg';
    if (used[name]) { const dot = name.lastIndexOf('.');
      name = dot > 0 ? name.slice(0, dot) + '-' + (++used[name]) + name.slice(dot)
                     : name + '-' + (++used[name]); }
    else used[name] = 1;
    folder.file(name, m.file);
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'PicMilao-matches.zip';
  document.body.appendChild(a); a.click(); a.remove();
  setStatus('ZIP downloaded: ' + picked.length + ' photo(s) in PicMilao-matches.zip');
});

$('clearBtn').addEventListener('click', () => {
  refUrls.forEach(u => URL.revokeObjectURL(u));
  galUrls.forEach(u => URL.revokeObjectURL(u));
  referenceFiles = []; galleryFiles = []; matches = []; refUrls = []; galUrls = [];
  refThumbs.innerHTML = ''; galThumbs.innerHTML = '';
  resultsEl.innerHTML = ''; resultsHead.hidden = true;
  galCount.textContent = 'No gallery photos selected yet.';
  refInput.value = ''; galInput.value = ''; folderInput.value = '';
  setStatus('');
});

/* ---------- Try Sample: generated artwork, no real person ---------- */
function sampleImageFile(name, painter) {
  return new Promise((resolve) => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 500;
    painter(c.getContext('2d'), 400, 500);
    c.toBlob(b => resolve(new File([b], name, { type: 'image/png' })), 'image/png');
  });
}
function paintScene(ctx, w, h, sky, ground, sunX, sunY, hill) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, sky); grad.addColorStop(1, ground);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#F2D492';
  ctx.beginPath(); ctx.arc(sunX, sunY, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hill;
  ctx.beginPath(); ctx.moveTo(0, h);
  ctx.quadraticCurveTo(w * 0.35, h * 0.55, w * 0.65, h * 0.78);
  ctx.quadraticCurveTo(w * 0.85, h * 0.9, w, h * 0.82);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
}
$('sampleBtn').addEventListener('click', async () => {
  setStatus('Making sample photos…');
  const ref = await sampleImageFile('sample-reference.png',
    (c, w, h) => paintScene(c, w, h, '#7A4E2D', '#2E1D12', 200, 160, '#1D1208'));
  const gallery = await Promise.all([
    sampleImageFile('sample-match-1.png', (c, w, h) => paintScene(c, w, h, '#845631', '#33200F', 192, 170, '#201308')),
    sampleImageFile('sample-match-2.png', (c, w, h) => paintScene(c, w, h, '#6E4525', '#28190B', 208, 150, '#190E05')),
    sampleImageFile('sample-match-3.png', (c, w, h) => paintScene(c, w, h, '#7A4E2D', '#241708', 200, 180, '#170D04')),
    sampleImageFile('sample-other-1.png', (c, w, h) => paintScene(c, w, h, '#1D4E6E', '#0A2438', 90, 90, '#061826')),
    sampleImageFile('sample-other-2.png', (c, w, h) => paintScene(c, w, h, '#2E6E3A', '#12351B', 320, 110, '#0A2410')),
    sampleImageFile('sample-other-3.png', (c, w, h) => paintScene(c, w, h, '#5B2E6E', '#2A1238', 200, 380, '#1B0A26'))
  ]);
  addReferences([ref]);
  addGallery(gallery);
  await runSearch();
});
