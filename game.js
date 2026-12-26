const VERSION = '14, Dec 25, 2026';   // set when publishing
// Rules, passing and votes. This runs on the host's phone, which is the only copy of the game that counts.
const Game = (() => {
const LEAST = 3, LONGEST = 60, MOST_INK = 60000;
const GRACE = 2500;      // after time runs out, how long to wait for phones to send what they have
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const DEFAULTS = { writing: 60, drawing: 60, guessing: 30, pages: 0, least: 3, rounds: 1, vote: true, erase: true, colors: true };
const IDEAS = ['Traffic jam', 'Sleepwalking', 'Snowball fight', 'Haunted house', 'Bad haircut', 'Pizza delivery', 'Roller coaster', 'Lost sock', 'Movie night', 'Tug of war', 'Hiccups', 'Treasure map', 'Alien picnic', 'Cat in a box', 'Burnt toast', 'Rain dance', 'Flat tire', 'Pillow fort', 'Bee sting', 'Dentist', 'Surprise party', 'Hot air balloon', 'Dog walker', 'Brain freeze', 'Sunburn', 'Robot chef', 'Stage fright', 'Bubble bath', 'Garden gnome', 'Long line', 'Leaky roof', 'Magic trick', 'Campfire story', 'Monday morning', 'Stolen lunch', 'Tight shoes', 'Dancing bear', 'Ice fishing', 'Car wash', 'Broken elevator', 'Karaoke', 'Grumpy grandpa', 'Yard sale', 'Shark attack', 'Photobomb', 'Midnight snack', 'Wedding cake', 'Lost in space', 'Tooth fairy', 'Piggyback ride'];

class GameError extends Error {}
const need = (ok, msg) => { if (!ok) throw new GameError(msg); };
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const random = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const tidy = (text, longest) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, longest);
const idea = () => IDEAS[random(IDEAS.length)];
// A drawing is a list of strokes: color, size, then four letters for each point. Size 4 is the paint bucket.
const isInk = ink => typeof ink === 'string' && ink.length <= MOST_INK && /^[0-8][0-4](?:[\w-]{4})+(?: [0-8][0-4](?:[\w-]{4})+)*$/.test(ink);

function join(room, rawName) {
  const name = tidy(rawName, 16);
  need(name, 'Enter your name first.');
  const twin = room.players.find(p => same(p.name, name));
  // Someone whose phone lost its place can get back in by typing the same name.
  if (twin && !twin.online && twin.id !== room.host) { twin.token = newId(); return twin; }
  need(!twin, `${twin?.name} is already playing. If that's you, close your other tab and try again. If not, pick another name.`);
  need(room.phase !== 'over', 'This game is over. Join the next one.');
  const player = { id: newId(), token: newId(), name, online: true, points: 0 };
  room.players.push(player);
  return player;
}

function create(name) {
  const code = Array.from({ length: 4 }, () => LETTERS[random(LETTERS.length)]).join('');
  const room = {
    code, phase: 'lobby', opts: { ...DEFAULTS }, round: 0, step: 0, order: [], names: {}, books: [], sent: {}, deadline: null, ticked: 0,
    at: { book: 0, page: 0 }, votes: [], best: null, players: [], host: null, peerToken: newId(), gameId: newId(),
  };
  room.host = join(room, name).id;
  return room;
}

// ---- Passing ----
// With an even number, everyone draws their own word first. With an odd number, the books are passed first.
// Either way, the last page is a guess. In a small group, the books keep going around until each word has
// been drawn at least `least` times. `pages` is the most turns, or 0 for no limit.
const stepsFor = (count, pages, least) => { const turns = Math.max(count - count % 2, (least || 0) * 2); return pages ? Math.min(turns, pages) : turns; };
const steps = room => stepsFor(room.order.length, room.opts.pages, room.opts.least);
function bookFor(room, id) {
  const n = room.order.length, me = room.order.indexOf(id);
  if (me < 0) return null;
  const back = room.step ? room.step - (n % 2 ? 0 : 1) : 0;
  return room.books[(((me - back) % n) + n) % n];
}
// The turn decides the job, so everyone always draws together and then guesses together.
const taskFor = room => !room.step ? 'word' : room.step % 2 ? 'draw' : 'guess';
const wordsIn = book => book.pages.filter(p => p.text).at(-1);
const working = room => room.phase === 'write' || room.phase === 'pass';
const players = room => room.order.filter(id => room.players.some(p => p.id === id));

function startStep(room) {
  room.sent = {};
  const time = { word: room.opts.writing, draw: room.opts.drawing, guess: room.opts.guessing }[taskFor(room)];
  room.deadline = time ? Date.now() + time * 1000 : null;
}

function startRound(room) {
  room.round++; room.step = 0; room.phase = 'write';
  room.order = room.players.map(p => p.id);
  room.names = Object.fromEntries(room.players.map(p => [p.id, p.name]));
  room.books = room.order.map(id => ({ owner: id, pages: [] }));
  room.votes = room.books.map(() => ({})); room.at = { book: 0, page: 0 };
  startStep(room);
}

function closeStep(room) {
  const holding = room.order.map(id => [id, bookFor(room, id)]), kind = taskFor(room);
  for (const [id, book] of holding) {
    const page = room.sent[id];
    if (page) book.pages.push({ id: newId().slice(0, 10), by: id, ...page });
    // Nothing on the page: the app picks a word, a blank drawing gets passed on, or the last words move along.
    else if (kind === 'word') book.pages.push({ id: newId().slice(0, 10), by: null, kind, text: idea() });
    else book.pages.push({ id: newId().slice(0, 10), by: id, kind, missed: true, ...(kind === 'guess' ? { text: wordsIn(book).text } : {}) });
  }
  room.sent = {};
  if (room.step < steps(room)) { room.step++; room.phase = 'pass'; startStep(room); }
  else { room.phase = 'reveal'; room.deadline = null; }
}
function closeIfDone(room) { if (working(room) && players(room).every(id => room.sent[id])) closeStep(room); }

// Called often by the host's phone. Returns true when something changed.
function tick(room, now = Date.now()) {
  const away = room.ticked ? now - room.ticked : 0;
  room.ticked = now;
  if (!working(room) || !room.deadline) return false;
  // The clock stops while the host's phone is asleep or closed. Leave time for everyone to reconnect.
  if (away > 4000) { room.deadline = Math.max(room.deadline + away, now + 8000); return true; }
  const waiting = players(room).filter(id => !room.sent[id] && room.players.find(p => p.id === id).online);
  if (now < room.deadline || (waiting.length && now < room.deadline + GRACE)) return false;
  closeStep(room);
  return true;
}

// ---- The reveal ----
const finalPage = (room, book = room.books[room.at.book]) => book.pages.length - (room.opts.vote ? 0 : 1);   // voting comes after the last page
const voting = room => room.phase === 'reveal' && room.at.page === room.books[room.at.book].pages.length;
const lastBook = room => room.at.book === room.books.length - 1;
const moreRounds = room => room.round < room.opts.rounds && room.players.length >= LEAST;

function votesFor(room, upTo = room.books.length) {
  const count = {};
  room.votes.slice(0, upTo).forEach(book => Object.values(book).forEach(v => { if (v.draw) count[v.draw] = (count[v.draw] || 0) + 1; }));
  return count;
}
function earned(room, id) {
  const upTo = room.phase === 'over' ? room.books.length : room.phase === 'reveal' ? room.at.book : 0, votes = votesFor(room, upTo);
  return room.books.flatMap(b => b.pages).filter(p => p.by === id).reduce((sum, p) => sum + (votes[p.id] || 0), 0);
}
// The drawing with the most votes, kept from round to round.
function pickBest(room) {
  const votes = votesFor(room);
  for (const book of room.books) book.pages.forEach((p, i) => {
    const n = votes[p.id] || 0;
    if (p.kind === 'draw' && n > (room.best?.votes || 0)) room.best = { id: p.id, ink: p.ink, by: p.by, name: room.names[p.by], votes: n, text: book.pages[i - 1].text };
  });
}

const hostOnly = (room, me) => need(room.host === me.id, 'Only the host can do that.');
const seconds = (n, what) => { need(n === 0 || (Number.isInteger(n) && n >= 10 && n <= 900), `Pick 10 to 900 seconds ${what}, or leave it blank.`); return n; };

const actions = {
  setup(room, me, body) {
    hostOnly(room, me);
    need(room.phase === 'lobby', "The setup can't change once the game starts.");
    need([0, 4, 6, 8, 10, 12].includes(body.pages), 'Pick the most drawings.');
    need([0, 2, 3, 4, 5, 6, 8].includes(body.least), 'Pick the fewest drawings.');
    need(!body.pages || body.least * 2 <= body.pages, "The minimum can't be more than the maximum.");
    need(Number.isInteger(body.rounds) && body.rounds >= 1 && body.rounds <= 5, 'Pick 1 to 5 rounds.');
    room.opts = { writing: seconds(body.writing, 'to write'), drawing: seconds(body.drawing, 'to draw'), guessing: seconds(body.guessing, 'to guess'), pages: body.pages, least: body.least, rounds: body.rounds, vote: body.vote === true, erase: body.erase !== false, colors: body.colors !== false };
  },
  start(room, me) {
    hostOnly(room, me);
    need(room.phase === 'lobby', 'The game has already started.');
    need(room.players.length >= LEAST, 'You need at least three players.');
    startRound(room);
  },
  // Sends in a page. `step` guards against a slow phone answering the wrong turn.
  page(room, me, body) {
    if (!working(room) || body.round !== room.round || body.step !== room.step) return;
    const book = bookFor(room, me.id);
    need(book, "You're in from the next round.");
    const kind = taskFor(room);
    if (kind === 'draw') { need(isInk(body.ink), 'Draw something first.'); room.sent[me.id] = { kind, ink: body.ink }; }
    else { const text = tidy(body.text, LONGEST); need(text, kind === 'word' ? 'Write something first.' : 'Type your guess first.'); room.sent[me.id] = { kind, text }; }
    closeIfDone(room);
  },
  takeBack(room, me) {
    need(working(room) && room.sent[me.id], 'That page has already been passed on.');
    delete room.sent[me.id];
  },
  // Time's up right now. Every phone sends whatever it has.
  close(room, me) {
    hostOnly(room, me);
    need(working(room), 'Everyone has already moved on.');
    room.deadline = Date.now();
  },
  next(room, me, body) {
    need(room.phase === 'reveal', 'There is nothing to turn yet.');
    const { book, page } = room.at;
    if (body.book !== book || body.page !== page) return;     // two people tapped at once
    need(room.host === me.id || room.books[book].owner === me.id, 'The host or the owner turns the pages.');
    if (page < finalPage(room)) { room.at.page++; return; }
    if (!lastBook(room)) { room.at = { book: book + 1, page: 0 }; return; }
    hostOnly(room, me);
    pickBest(room);
    if (!moreRounds(room)) { room.phase = 'over'; return; }
    for (const p of room.players) p.points += votesTotal(room, p.id);
    startRound(room);
  },
  back(room, me) {
    need(room.phase === 'reveal', 'There is nothing to undo.');
    const { book, page } = room.at;
    need(room.host === me.id || (room.books[book].owner === me.id && page), 'Only the host can do that.');
    if (page) room.at.page--;
    else if (book) room.at = { book: book - 1, page: finalPage(room, room.books[book - 1]) };
  },
  vote(room, me, body) {
    need(voting(room) && room.opts.vote, "Voting isn't open.");
    const mine = room.votes[room.at.book][me.id] ||= {};
    // Skipping counts as done. Everyone else just sees that this person has voted.
    if (body.skip) { mine.skip = !mine.skip; mine.draw = null; return; }
    const page = room.books[room.at.book].pages.find(p => p.id === body.id);
    need(page?.kind === 'draw' && !page.missed, 'Pick a drawing.');
    need(page.by !== me.id, "You can't vote for your own.");
    mine.draw = mine.draw === page.id ? null : page.id; mine.skip = false;
  },
  move(room, me, body) {
    hostOnly(room, me);
    const i = room.players.findIndex(p => p.id === body.id), j = i + (body.up ? -1 : 1);
    need(i >= 0 && room.players[j], "They can't move that way.");
    [room.players[i], room.players[j]] = [room.players[j], room.players[i]];
  },
  remove(room, me, body) {
    hostOnly(room, me);
    need(body.id !== me.id && room.players.some(p => p.id === body.id), "You can't remove that player.");
    room.players = room.players.filter(p => p.id !== body.id);
    delete room.sent[body.id];
    closeIfDone(room);
  },
  again(room, me) {
    hostOnly(room, me);
    need(room.phase === 'over', 'The game is still going.');
    for (const p of room.players) p.points = 0;
    Object.assign(room, { gameId: newId(), phase: 'lobby', round: 0, step: 0, order: [], names: {}, books: [], sent: {}, votes: [], best: null, at: { book: 0, page: 0 }, deadline: null });
  },
};
function votesTotal(room, id) { const votes = votesFor(room); return room.books.flatMap(b => b.pages).filter(p => p.by === id).reduce((sum, p) => sum + (votes[p.id] || 0), 0); }

function view(room, me) {
  const over = room.phase === 'over', reveal = room.phase === 'reveal', inks = {}, scores = room.players.map(p => p.points + earned(room, p.id)), top = Math.max(...scores), won = room.opts.vote && top > 0;
  const page = p => { if (p.ink) inks[p.id] = p.ink; return { id: p.id, kind: p.kind, by: p.by, name: p.by ? room.names[p.by] : null, text: p.text, missed: !!p.missed }; };
  const show = (book, upTo) => ({ owner: book.owner, name: room.names[book.owner], pages: book.pages.slice(0, upTo).map(page) });
  let task = null;
  if (working(room)) {
    const book = bookFor(room, me.id);
    if (book) {
      const kind = taskFor(room), last = book.pages.at(-1);
      // A guess comes from the drawing just made, and a drawing from the last words. `from` is null for a blank page.
      const from = kind === 'guess' ? (last?.kind === 'draw' && !last.missed ? last : null) : kind === 'draw' ? wordsIn(book) : null;
      task = { kind, from: from ? page(from) : null, sent: !!room.sent[me.id] };
    }
  }
  if (over && room.best) inks[room.best.id] = room.best.ink;
  const myVotes = reveal ? room.votes[room.at.book][me.id] : null;
  return {
    gameId: room.gameId, code: room.code, phase: room.phase, opts: room.opts, me: me.id, host: room.host,
    round: room.round, step: room.step, steps: room.order.length ? steps(room) : 0, count: room.order.length, progress: room.round ? `round ${room.round}` : '',
    task, left: working(room) && room.deadline ? Math.max(0, room.deadline - Date.now()) : null,
    // Only the pages already turned are sent, so nobody can peek ahead.
    at: reveal ? { ...room.at, books: room.books.length, voting: voting(room), last: lastBook(room) && room.at.page === finalPage(room), closes: room.at.page === finalPage(room), more: moreRounds(room) } : null,
    book: reveal ? show(room.books[room.at.book], room.at.page + 1) : null, myVote: myVotes?.skip ? 'skip' : myVotes?.draw || null,
    books: over ? room.books.map(b => show(b)) : null, best: over && room.best ? { ...room.best, ink: undefined } : null, inks,
    players: room.players.map((p, i) => ({
      id: p.id, name: p.name, online: p.online, noPhone: false, score: scores[i], won: over && won && scores[i] === top,
      playing: room.order.includes(p.id), done: working(room) ? !!room.sent[p.id] : voting(room) && !!(room.votes[room.at.book][p.id]?.draw || room.votes[room.at.book][p.id]?.skip),
    })),
  };
}

function act(room, me, name, body) {
  need(Object.hasOwn(actions, name), 'Unknown action.');
  actions[name](room, me, body || {});
}

return { create, join, act, view, tick, idea, stepsFor, LONGEST, MOST_INK, GameError };
})();
