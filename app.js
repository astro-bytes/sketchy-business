// Sketchy Business's own screens. The connections and common screens are in core.js, and the rules are in game.js.
"use strict";
const COLORS = [['Black', '#1b2027'], ['Red', '#e5342f'], ['Orange', '#ff8a1f'], ['Yellow', '#ffcf24'], ['Green', '#2c9c4b'], ['Blue', '#2273e6'], ['Purple', '#8a3fd1'], ['Brown', '#8b5a32'], ['Eraser', '#ffffff']];
const ERASER = 8, BUCKET = 4, SIZES = [8, 18, 40, 70];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const time = n => n ? `${n} seconds` : 'no limit';
const APP = {
  key: 'sketchy', name: 'Sketchy Business', least: 3, ordered: true,
  note: "An unofficial game, not affiliated with Telestrations.",
  phonesOnly: true, seatNote: 'Sketchbooks pass in this order. Changes count from the next round.',
  invite: 'Join our game of Sketchy Business!',
  lastStep: 'Write a word when the game starts, and get ready to draw.',
  describe: o => `Draw: ${time(o.drawing)}. Guess: ${time(o.guessing)}. ${o.least ? `At least ${o.least} drawings per word. ` : ''}${o.pages ? `At most ${o.pages / 2}. ` : ''}${o.rounds > 1 ? `${o.rounds} rounds. ` : ''}${o.erase === false ? 'No erasing. ' : ''}${o.colors === false ? 'Black pen only. ' : ''}${o.vote ? 'Vote for the best drawings.' : 'Just for fun.'}`,
  // Each phone only needs to be sent a drawing once.
  pack: (view, guest) => {
    const had = guest.inks ||= new Set(), inks = {};
    for (const id in view.inks) if (!had.has(id)) { had.add(id); inks[id] = view.inks[id]; }
    return { ...view, inks };
  },
};

// ---- Drawings ----
const inks = new Map();
const letters = v => { const n = Math.max(0, Math.min(4095, Math.round(v * 4.095))); return ALPHABET[n >> 6] + ALPHABET[n & 63]; };
const number = (text, i) => (ALPHABET.indexOf(text[i]) * 64 + ALPHABET.indexOf(text[i + 1])) / 4.095;
const pack = strokes => strokes.map(s => `${s.color}${s.size}${s.points.map(([x, y]) => letters(x) + letters(y)).join('')}`).join(' ');
const unpack = ink => ink ? ink.split(' ').map(s => ({ color: +s[0], size: +s[1], points: Array.from({ length: (s.length - 2) / 4 }, (_, i) => [number(s, 2 + i * 4), number(s, 4 + i * 4)]) })) : [];
// A smooth line through the points, used for both the pad and finished drawings.
function pathOf(points) {
  const f = n => n.toFixed(1), [first] = points;
  let d = `M${f(first[0])} ${f(first[1])}`;
  if (points.length < 3) return d + points.map(p => `L${f(p[0])} ${f(p[1])}`).join('') + (points.length === 1 ? 'h.1' : '');
  for (let i = 1; i < points.length - 1; i++) { const [x, y] = points[i], [nx, ny] = points[i + 1]; d += `Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`; }
  return d + `L${f(points.at(-1)[0])} ${f(points.at(-1)[1])}`;
}
// The paint bucket: floods everything close to the color that was tapped, then spreads one more
// pixel so no pale edge is left beside the lines.
function flood(ctx, s) {
  const W = 1000, image = ctx.getImageData(0, 0, W, W), px = image.data, [x0, y0] = s.points[0].map(v => Math.max(0, Math.min(W - 1, Math.round(v))));
  const start = (y0 * W + x0) * 4, r = px[start], g = px[start + 1], b = px[start + 2], paint = [1, 3, 5].map(i => parseInt(COLORS[s.color][1].slice(i, i + 2), 16));
  const mask = new Uint8Array(W * W), near = i => { const k = i * 4; return !mask[i] && Math.abs(px[k] - r) < 60 && Math.abs(px[k + 1] - g) < 60 && Math.abs(px[k + 2] - b) < 60; };
  const stack = [y0 * W + x0];
  while (stack.length) {
    let i = stack.pop();
    if (!near(i)) continue;
    const row = i - i % W, end = row + W;
    while (i > row && near(i - 1)) i--;
    for (let up = false, down = false; i < end && near(i); i++) {
      mask[i] = 1;
      const a = i >= W && near(i - W), c = i < W * (W - 1) && near(i + W);
      if (a && !up) stack.push(i - W);
      if (c && !down) stack.push(i + W);
      up = a; down = c;
    }
  }
  for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
    if (mask[i] || (x && mask[i - 1]) || (x < W - 1 && mask[i + 1]) || (y && mask[i - W]) || (y < W - 1 && mask[i + W])) { const k = i * 4; px[k] = paint[0]; px[k + 1] = paint[1]; px[k + 2] = paint[2]; px[k + 3] = 255; }
  }
  ctx.putImageData(image, 0, 0);
}
const stamp = (ctx, s) => {
  if (s.size === BUCKET) return flood(ctx, s);
  ctx.strokeStyle = COLORS[s.color][1]; ctx.lineWidth = SIZES[s.size]; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(new Path2D(pathOf(s.points)));
};
function drawInto(box, id, label) {
  if (box.dataset.art === id && box.firstChild) { box.setAttribute('aria-label', label); return box; }
  const all = unpack(inks.get(id));
  if (all.some(s => s.size === BUCKET)) {
    const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    c.width = c.height = 1000; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1000, 1000);
    for (const s of all) stamp(ctx, s);
    box.replaceChildren(c); box.dataset.art = id; box.setAttribute('role', 'img'); box.setAttribute('aria-label', label);
    return box;
  }
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 1000'); svg.setAttribute('aria-hidden', 'true');
  for (const s of all) {
    const path = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ d: pathOf(s.points), fill: 'none', stroke: COLORS[s.color][1], 'stroke-width': SIZES[s.size], 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) path.setAttribute(k, v);
    svg.append(path);
  }
  box.replaceChildren(svg);
  if (inks.has(id)) box.dataset.art = id; else delete box.dataset.art;
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', label);
  return box;
}

// ---- The drawing pad ----
const board = $('pad'), pen = board.getContext('2d'), finished = document.createElement('canvas'), under = finished.getContext('2d', { willReadFrequently: true });
finished.width = finished.height = 1000;
let turn = '', strokes = [], undone = [], stroke = null, finger = null, color = 0, size = 1, erasing = false, filling = false, painting = false;
function paint() { painting = false; pen.drawImage(finished, 0, 0); if (stroke) stamp(pen, stroke); }
const repaint = () => { if (!painting) { painting = true; requestAnimationFrame(paint); } };
function redraw() { under.fillStyle = '#fff'; under.fillRect(0, 0, 1000, 1000); for (const s of strokes) stamp(under, s); paint(); }
const inkUsed = () => strokes.reduce((n, s) => n + s.points.length * 4 + 3, 0);
// A clear can be undone too, so the old strokes are set aside instead of thrown out.
function changed() { store.set('sketchy-draft', { turn, ink: pack(strokes) }); $('undo').hidden = !canUndo(state); }
function spot(e) { const r = board.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 1000]; }
function extend(e) {
  for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const p = spot(x), last = stroke.points.at(-1);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 5) stroke.points.push(p);
  }
}
board.onpointerdown = e => {
  if (finger !== null || (e.pointerType === 'mouse' && e.button)) return;
  e.preventDefault();
  if (inkUsed() > Game.MOST_INK * 0.9) return showError('This page is full of ink. Undo or clear to keep drawing.');
  if (filling) { strokes.push({ color, size: BUCKET, points: [spot(e)] }); stamp(under, strokes.at(-1)); undone = []; paint(); return changed(); }
  finger = e.pointerId; try { board.setPointerCapture(finger); } catch {}
  stroke = { color: erasing ? ERASER : color, size: erasing ? 3 : size, points: [spot(e)] };
  repaint();
};
board.onpointermove = e => {
  if (e.pointerId !== finger) return;
  extend(e); repaint();
  if (stroke.points.length > 1500) { const last = stroke.points.at(-1), { color: c, size: z } = stroke; endStroke(); finger = e.pointerId; stroke = { color: c, size: z, points: [last] }; }
};
function endStroke() {
  if (!stroke) return;
  strokes.push(stroke); stamp(under, stroke);
  stroke = null; finger = null; undone = [];
  paint(); changed();
}
board.onpointerup = board.onpointercancel = board.onlostpointercapture = e => { if (e.pointerId === finger) endStroke(); };
board.ontouchstart = e => e.preventDefault();   // stops the magnifier and page swipes on iPhones

const tool = (label, pick, on) => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = () => { pick(); drawTools(); }; b.isOn = on; return b; };
COLORS.slice(0, ERASER).forEach(([name, value], i) => { const b = tool(name, () => { color = i; erasing = false; }, () => !erasing && color === i); b.style.background = value; $('colors').append(b); });
[['Thin pen', 7], ['Medium pen', 14], ['Thick pen', 24]].forEach(([name, dot], i) => { const b = tool(name, () => { size = i; erasing = filling = false; }, () => !erasing && !filling && size === i), mark = el('i'); mark.style.width = mark.style.height = dot + 'px'; b.append(mark); $('sizes').append(b); });
const bucket = tool('Paint bucket', () => { filling = !filling; erasing = false; }, () => filling);
bucket.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M10 4l8.5 8.5-7 7a2 2 0 0 1-2.8 0L3 13.800a2 2 0 0 1 0-2.800z"/><path d="M3.500 13h14.500" /><path d="M7.500 1.500L12 6"/><path d="M21 16.500c1 1.600 1.500 2.300 1.500 3.200a1.600 1.600 0 0 1-3.100 0c0-.900.600-1.600 1.600-3.200z" fill="currentColor"/></svg>';
$('sizes').append(bucket);
const eraser = tool('Eraser', () => { erasing = !erasing; filling = false; }, () => erasing); eraser.textContent = 'Erase'; $('sizes').append(eraser);
const clear = el('button', 'Clear'); clear.type = 'button'; $('sizes').append(clear);
clear.onclick = () => { if (!strokes.length) return; undone = strokes; strokes = []; redraw(); changed(); };
function drawTools() { for (const b of document.querySelectorAll('#colors button, #sizes button')) if (b.isOn) b.setAttribute('aria-pressed', b.isOn()); }

// ---- Turns ----
let shown = null, ends = null, sentAt = 0;
const working = s => s.phase === 'write' || s.phase === 'pass';
const canUndo = s => {
  if (working(s)) return !!s.task && (s.task.sent || (s.task.kind === 'draw' && s.opts.erase !== false && (strokes.length > 0 || undone.length > 0)));
  return s.phase === 'reveal' && (s.host === s.me ? s.at.book > 0 || s.at.page > 0 : s.book.owner === s.me && s.at.page > 0);
};
$('undo').onclick = () => {
  const s = state;
  if (s.phase === 'reveal') return act('back');
  if (s.task?.sent) return act('takeBack');
  if (s.opts.erase === false) return;
  if (strokes.length) strokes.pop(); else { strokes = undone; undone = []; }
  redraw(); changed();
};

function send(auto) {
  const s = state;
  if (!s?.task || s.task.sent) return;
  if (stroke) endStroke();
  const body = { round: s.round, step: s.step };
  if (s.task.kind === 'draw') { if (!strokes.length) return auto ? null : showError('Draw something first.'); body.ink = pack(strokes); }
  else { body.text = $('text').value.trim(); if (!body.text) return auto ? null : showError(s.task.kind === 'word' ? 'Write something first.' : 'Type your guess first.'); }
  act('page', body);
}
$('drawDone').onclick = () => send(false);
$('words').onsubmit = e => { e.preventDefault(); send(false); };
$('text').oninput = () => store.set('sketchy-draft', { turn, text: $('text').value });
$('idea').onclick = () => { $('text').value = Game.idea(); $('text').oninput(); };
let closeTap = 0;
$('close').onclick = () => {
  if (Date.now() - closeTap > 3500) { closeTap = Date.now(); return showError('Tap again to move on. Unfinished pages go in as they are.'); }
  closeTap = 0; $('err').hidden = true; act('close');
};

function drawClock() {
  if (ends === null || !state || !working(state)) { $('clock').hidden = true; return; }
  const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
  $('clock').hidden = false; $('clock').textContent = left > 99 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left;
  $('clock').classList.toggle('low', left <= 10);
  // Time's up: send whatever is on this phone. Keep trying in case the connection is coming back.
  if (!left && state.task && !state.task.sent && (room || link?.open) && Date.now() - sentAt > 1000) { sentAt = Date.now(); send(true); }
}
setInterval(() => { drawClock(); if (room && Game.tick(room)) update(); }, 200);

function drawWork(s) {
  const t = s.task, key = `${s.gameId}/${s.round}/${s.step}`, waiting = s.players.filter(p => p.playing && !p.done);
  // A new turn: start with a clean page, or pick up where this phone left off if it was reloaded.
  if (turn !== key) {
    turn = key; stroke = null; finger = null; undone = []; erasing = filling = false; color = 0; size = 1;
    const draft = store.get('sketchy-draft'), mine = draft?.turn === key;
    strokes = mine && draft.ink ? unpack(draft.ink) : [];
    $('text').value = mine && draft.text || '';
    redraw(); drawTools(); document.activeElement?.blur?.(); scrollTo(0, 0);
  }
  const busy = !!t && !t.sent, ask = $('ask');
  $('padBox').hidden = !busy || t.kind !== 'draw'; $('textBox').hidden = !busy || t.kind === 'draw';
  $('wait').hidden = busy; $('close').hidden = s.host !== s.me;
  if (!busy) {
    ask.textContent = '';
    $('waitTitle').textContent = t ? 'Page done!' : "You're in!";
    $('waitText').textContent = t ? `Waiting for ${waiting.length > 3 ? plural(waiting.length, 'person').replace('persons', 'people') : list(waiting.map(p => p.name))}.` : `You'll play from the next ${s.round < s.opts.rounds ? 'round' : 'game'}. You can watch the sketchbooks${s.opts.vote ? ' and vote' : ''} soon.`;
    return;
  }
  if (t.kind === 'word') ask.textContent = 'Write a word or phrase for people to draw.';
  else if (t.kind === 'draw') ask.replaceChildren(s.opts.erase === false ? 'No erasing, letters or numbers!' : 'Draw this. No letters or numbers!', el('b', t.from.text));
  else ask.textContent = t.from ? 'What is this? Write your best guess.' : 'Uh-oh, a blank page! Make up a guess.';
  $('colors').hidden = s.opts.colors === false;
  eraser.hidden = clear.hidden = s.opts.erase === false; $('sizes').classList.toggle('pens', s.opts.erase === false);
  $('look').hidden = t.kind !== 'guess'; $('idea').hidden = t.kind !== 'word';
  if (t.kind === 'guess') drawInto($('look'), t.from?.id, t.from ? 'The drawing to guess' : 'A blank page');
  $('text').placeholder = t.kind === 'word' ? 'Word or phrase' : 'Your guess'; $('text').setAttribute('aria-label', $('text').placeholder);
}

// ---- The reveal ----
const by = (s, page) => !page.by ? 'The app' : page.by === s.me ? 'You' : page.name;
const owns = (s, book) => book.owner === s.me ? 'Your sketchbook' : `${book.name}'s sketchbook`;

// A whole sketchbook at a glance. Each card has the prompt, the drawing and the guess it got. With `pick`, drawings can be voted for.
function drawStrip(box, s, book, pick) {
  const key = `${book.owner}/${s.round}/${book.pages.map(p => p.id).join()}/${pick ? 1 : 0}`;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    const words = (label, text) => { const e = el('span', null, 'words'); e.append(el('small', label), el('b', text)); return e; };
    box.replaceChildren(...book.pages.flatMap((p, i) => {
      if (p.kind !== 'draw') return [];
      const guess = book.pages[i + 1], votable = pick && p.by !== s.me && !p.missed, leaf = el(votable ? 'button' : 'div', null, 'leaf');
      leaf.append(words('Prompt', book.pages[i - 1].text), el('small', p.missed ? `${by(s, p)} ran out of time` : `${by(s, p)} drew`), drawInto(el('span', null, 'paper'), p.id, `Drawing by ${by(s, p)}`), guess ? words(guess.missed ? `${by(s, guess)} ran out of time` : `${by(s, guess)} guessed`, guess.missed ? 'No guess' : guess.text) : words('No guess', ''));
      if (votable) { leaf.type = 'button'; leaf.dataset.vote = p.id; }
      if (pick) leaf.append(el('span', votable ? '' : p.missed ? 'Blank page' : 'Your drawing', votable ? 'mark' : 'mark own'));
      return [leaf];
    }));
  }
  for (const b of box.querySelectorAll('[data-vote]')) { const on = s.myVote === b.dataset.vote; b.setAttribute('aria-pressed', on); b.lastChild.textContent = on ? 'Your vote ✓' : 'Vote'; }
}
$('skipVote').onclick = () => act('vote', { skip: true });
$('strip').onclick = e => { const b = e.target.closest('[data-vote]'); if (b) act('vote', { id: b.dataset.vote }); };

let turned = '';
function drawReveal(s) {
  const { at, book } = s, key = `${s.round}/${at.book}/${at.page}`, mine = s.host === s.me || book.owner === s.me;
  if (turned !== key) { turned = key; scrollTo(0, 0); }
  $('strip').hidden = $('skipVote').hidden = !at.voting;
  $('skipVote').textContent = s.myVote === 'skip' ? 'Vote skipped ✓' : 'Skip my vote'; $('skipVote').setAttribute('aria-pressed', s.myVote === 'skip'); $('said').hidden = $('picture').hidden = true;
  if (at.voting) {
    $('caption').textContent = 'Tap the best drawing.';
    drawStrip($('strip'), s, book, true);
  } else {
    const page = book.pages.at(-1), before = book.pages.at(-2), picture = page.kind === 'draw' ? page : before?.kind === 'draw' ? before : null;
    $('caption').textContent = page.kind === 'draw' ? page.missed ? `${by(s, page)} ran out of time on “${before.text}”` : `${by(s, page)} drew “${before.text}”` : page.kind === 'word' ? owns(s, book) : picture.missed ? `${by(s, picture)} left a blank page` : `${by(s, picture)} drew this`;
    $('picture').hidden = !picture; if (picture) drawInto($('picture'), picture.id, `Drawing by ${by(s, picture)}`);
    $('said').hidden = page.kind === 'draw'; $('said').className = picture ? 'card' : 'card alone';
    if (page.kind !== 'draw') $('said').replaceChildren(el('small', page.missed ? `${by(s, page)} ran out of time, so this moved on` : `${by(s, page)} ${page.kind === 'word' ? 'wrote' : 'guessed'}`), page.text);
  }
  const canTurn = mine && !(at.last && s.host !== s.me);
  $('next').hidden = !canTurn; $('nextWait').hidden = canTurn;
  $('next').textContent = at.last ? at.more ? `Start round ${s.round + 1}` : s.opts.vote ? 'See the scores' : 'Finish' : at.closes ? 'Next sketchbook' : 'Next page';
  $('nextWait').textContent = at.last ? 'Waiting for the host.' : `${list([...new Set([s.players.find(p => p.id === s.host).name, s.players.find(p => p.id === book.owner)?.name].filter(Boolean))]).replace(' and ', ' or ')} turns the pages.`;
}
$('next').onclick = () => act('next', { book: state.at.book, page: state.at.page });

function drawFinal(s) {
  $('best').hidden = !s.best;
  if (s.best) { drawInto($('bestPicture'), s.best.id, `Drawing by ${s.best.name}`); $('bestText').textContent = `“${s.best.text}” by ${s.best.by === s.me ? 'you' : s.best.name}, ${plural(s.best.votes, 'vote')}`; }
  $('bookList').replaceChildren(el('h2', s.opts.rounds > 1 ? 'Last round’s sketchbooks' : 'Look back at a sketchbook'), ...s.books.map((book, i) => {
    const b = el('button', book.owner === s.me ? 'Yours' : book.name);
    b.onclick = () => { $('albumTitle').textContent = owns(state, state.books[i]); drawStrip($('albumStrip'), state, state.books[i], false); openPanel('album'); };
    return b;
  }));
}

function drawPlayers(s) {
  const scored = s.opts.vote && s.round > 0 && !editing, order = s.phase === 'over' && s.opts.vote ? [...s.players].sort((a, b) => b.score - a.score) : s.players, voting = s.phase === 'reveal' && s.at.voting;
  $('listTitle').textContent = s.phase === 'over' && s.opts.vote ? 'Final scores' : `Players (${s.players.length})`;
  const playing = s.players.filter(p => p.playing);
  $('tally').textContent = editing ? '' : working(s) ? `${playing.filter(p => p.done).length} of ${playing.length} done` : voting ? `${s.players.filter(p => p.done).length} voted` : '';
  $('players').className = editing ? 'edit' : s.players.length > 10 ? 'many' : '';
  $('players').replaceChildren(...order.map((p, i) => {
    const li = el('li', null, `p${p.id === s.me ? ' me' : ''}${!editing && (p.done || p.won) ? ' done' : ''}`), who = el('div', null, 'who');
    const note = !p.online ? 'Offline' : p.won ? 'Winner!' : editing || s.phase === 'lobby' ? (p.id === s.host ? 'Host' : '') : working(s) ? !p.playing ? 'Next round' : p.done ? 'Done' : 'Working…' : voting && p.done ? 'Voted' : '';
    who.append(el('span', nameOf(s, p), 'n')); if (note) who.append(el('small', note));
    li.append(who); li.dataset.face = p.id;
    if (scored) li.append(el('b', p.score));
    if (editing) editButtons(li, s, p, i, s.players.length);
    return li;
  }));
}

function render() {
  const s = state;
  if (!s) return;
  if (s !== shown) { shown = s; ends = s.left === null ? null : Date.now() + s.left; for (const id in s.inks) inks.set(id, s.inks[id]); }
  if (s.host !== s.me || s.phase === 'over') editing = false;
  drawPlayers(s);
  if ($('rules').open) drawRules();
  if ($('album').open && s.phase !== 'over') $('album').close();
  $('work').hidden = !working(s); $('reveal').hidden = s.phase !== 'reveal'; $('final').hidden = s.phase !== 'over';
  if (working(s)) drawWork(s);
  const title = s.phase === 'write' ? 'Your word' : s.phase === 'pass' ? `Turn ${s.step} of ${s.steps}` : s.phase === 'reveal' ? `Sketchbook ${s.at.book + 1} of ${s.at.books}` : 'All done!';
  if (!drawShell(s, { title, undo: canUndo(s) })) return;
  drawClock();
  $('save').hidden = !s.opts.vote;     // there's nothing to save when it's just for fun
  if (s.phase === 'reveal') drawReveal(s);
  if (s.phase === 'over') drawFinal(s);
}

// ---- Rules and setup ----
function drawRules() {
  const s = state, o = s.opts, r = ruleWriter(), count = s.count || s.players.length, turns = Game.stepsFor(count, o.pages, o.least);
  r.title('How it works');
  r.points([
    ['Write', 'a word or phrase in your own sketchbook.'],
    ['Pass', count % 2 ? 'sketchbooks move on before the first drawing.' : 'draw your own word first. Then the sketchbooks start moving.'],
    ['Draw', 'what you read. No letters or numbers!'],
    ['Guess', 'what you see. You only see the page before yours.'],
    ['Out of time', 'your page moves on as it is, even if it\'s blank.'],
    ['Reveal', 'watch every sketchbook play back, page by page.'],
  ]);
  r.title('This game');
  if (count >= 3) { r.worth('Drawings per word', `${turns / 2}`); r.worth('Turns per round', `${turns}`); }
  if (o.erase === false) r.worth('Erasing', 'not allowed');
  if (o.colors === false) r.worth('Colors', 'black pen only');
  if (o.rounds > 1) r.worth('Rounds', `${o.rounds}`);
  r.worth('Time to write', time(o.writing)); r.worth('Time to draw', time(o.drawing)); r.worth('Time to guess', time(o.guessing));
  if (o.vote) { r.title('Scoring'); r.points([['Vote', 'pick the best drawing in each sketchbook. You can\'t pick your own.'], ['Skip', 'no favorite? Tap Skip my vote. To everyone else, it looks like you voted.'], ['Points', 'each vote is worth 1. Most points wins.']]); }
  $('rulesBody').replaceChildren(...r.out);
}
$('openRules').onclick = () => { drawRules(); openPanel('rules'); };
// What the host's picks mean for the people here now.
function aboutTurns() {
  const n = state.players.length, pages = Number($('pages').value), least = Number($('least').value), turns = Game.stepsFor(n, pages, least);
  $('turnsAbout').textContent = pages && least * 2 > pages ? "The minimum can't be more than the maximum." : n < 3 ? 'You need at least 3 players.'
    : `With ${n} players: ${turns / 2} drawings per word, ${turns} turns.${turns > n ? ' Sketchbooks go around more than once.' : ''}`.replace('1 drawings', '1 drawing');
}
$('pages').onchange = $('least').onchange = aboutTurns;
$('openSetup').onclick = () => {
  const o = state.opts;
  for (const k of ['drawing', 'guessing', 'writing']) $(k).value = o[k] || '';
  drawTimes(); $('pages').value = o.pages; $('least').value = o.least || 0; aboutTurns(); $('rounds').value = o.rounds; $('vote').checked = o.vote; $('erase').checked = o.erase !== false; $('manyColors').checked = o.colors !== false;
  openPanel('setup');
};
// Each time has a few quick picks, and a box that opens for a custom number of seconds.
function drawTimes(custom) {
  for (const box of document.querySelectorAll('.quick')) {
    const input = $(box.dataset.for), picks = [...box.children].filter(b => !b.dataset.custom), match = picks.find(b => (b.dataset.value ?? b.textContent) === input.value);
    if (custom === undefined) box.dataset.open = match ? '' : 1; else if (custom.box === box) box.dataset.open = custom.on ? 1 : '';
    for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.custom ? !!box.dataset.open : !box.dataset.open && b === match);
    input.hidden = !box.dataset.open;
  }
}
for (const box of document.querySelectorAll('.quick')) box.onclick = e => {
  const b = e.target.closest('button'), input = $(box.dataset.for);
  if (!b) return;
  if (!b.dataset.custom) input.value = b.dataset.value ?? b.textContent;
  drawTimes({ box, on: !!b.dataset.custom });
  if (b.dataset.custom) { input.focus(); input.select(); }
};
$('setupForm').onsubmit = e => {
  e.preventDefault();
  for (const box of document.querySelectorAll('.quick')) if (box.dataset.open && !$(box.dataset.for).value.trim()) { $(box.dataset.for).focus(); return showError('Type your custom time, or tap No limit.'); }
  const n = id => $(id).value.trim() === '' ? 0 : /^\d+$/.test($(id).value.trim()) ? Number($(id).value) || -1 : NaN;
  if (act('setup', { drawing: n('drawing'), guessing: n('guessing'), writing: n('writing'), pages: Number($('pages').value), least: Number($('least').value), rounds: Number($('rounds').value), vote: $('vote').checked, erase: $('erase').checked, colors: $('manyColors').checked })) $('setup').close();
};

boot();
