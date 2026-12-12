'use strict';
// Dice Table: a Captain signs in with their team's passphrase and rolls for the team.
// Rolls go to the event sheet's Apps Script (EVENT.rollUrl), which rolls the dice, moves the token
// and writes the result to the Roll Log.

VIEWS.dice = (() => {

const KEY = 'landlords-dice';
const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const root = h('div', { class: 'deck' });
let pass = '';
try { pass = localStorage.getItem(KEY) || ''; } catch {}
let data = null;        // this team's state: { team, captain, rollsLeft, earned, bonus, used, pos, jail, cards, rolls }
let busy = false;
let message = null;     // { kind: 'error' | 'roll', text }
let lastRoll = null;
let game = null;
let started = false;

async function call(request) {
  if (!EVENT.rollUrl) return demoTable(request);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    // A plain-text body keeps this a "simple" request, which Apps Script answers without a CORS preflight.
    const response = await fetch(EVENT.rollUrl, { method: 'POST', body: JSON.stringify(request), signal: controller.signal });
    if (!response.ok) throw Error('The sheet returned HTTP ' + response.status + '.');
    return await response.json();
  } catch (error) {
    throw Error(error.name === 'AbortError' ? 'The sheet took too long to answer.' : (error.message || String(error)));
  } finally {
    clearTimeout(timer);
  }
}

async function send(request) {
  busy = true;
  draw();
  try {
    const answer = await call({ ...request, pass });
    if (answer.signedOut) signOut(answer.error);
    else {
      if (answer.team) data = answer;
      if (!answer.ok) message = { kind: 'error', text: answer.error || 'Something went wrong.' };
      return answer;
    }
  } catch (error) {
    message = { kind: 'error', text: 'Couldn\'t reach the dice: ' + error.message };
  } finally {
    busy = false;
    draw();
  }
  return null;
}

async function signIn(entered) {
  pass = entered.trim();
  message = null;
  const answer = await send({ action: 'login' });
  if (answer?.ok) {
    try { localStorage.setItem(KEY, pass); } catch {}
    draw();
  }
}

function signOut(error) {
  pass = '';
  data = null;
  lastRoll = null;
  message = error ? { kind: 'error', text: error } : null;
  try { localStorage.removeItem(KEY); } catch {}
  draw();
}

async function roll() {
  if (busy) return;
  message = null;
  const answer = await send({ action: 'roll' });
  if (!answer?.ok) return;
  lastRoll = answer.roll;
  message = { kind: 'roll', text: answer.roll.what };
  draw();
  refresh();   // the board picks the roll up once the published sheet updates
}

// ---------------------------------------------------------------- drawing
function draw(focus = true) {
  fill(root, data ? table() : login());
  const next = focus && root.querySelector('[data-focus]');
  if (next && !busy) next.focus({ preventScroll: true });
}

function login() {
  const input = h('input', { type: 'password', name: 'passphrase', autocomplete: 'off', spellcheck: 'false',
    placeholder: 'Your team\'s passphrase', 'aria-label': 'Passphrase', value: pass, 'data-focus': true });
  const form = h('form', { class: 'deck-login', onsubmit: e => { e.preventDefault(); if (input.value.trim()) signIn(input.value); } },
    input, h('button', { type: 'submit', class: 'big', disabled: busy }, busy ? 'Sitting down…' : 'Take a seat'));
  return h('section', { class: 'panel deck-gate' },
    img(wikiImage('Dice (6)'), '', 'gate-art'),
    h('h2', {}, 'Dice Table'),
    h('p', {}, 'Captains roll for their team here. Enter the passphrase the host sent you.'),
    form,
    note(),
    EVENT.rollUrl ? '' : h('p', { class: 'demo-note' }, 'Sample game passphrases: ',
      DEMO_PASSPHRASES.map((p, i) => [i ? ', ' : '', h('b', {}, p), ' (' + DEMO_TEAMS[i][0] + ')']),
      '. Rolls made here last until you reload the page.'));
}

function note() {
  if (!message) return '';
  return h('p', { class: 'deck-message ' + message.kind, role: message.kind === 'error' ? 'alert' : 'status' }, message.text);
}

function table() {
  const team = game?.teams.find(t => norm(t.name) === norm(data.team));
  const colour = team?.colour || 'var(--gold)';
  const board = game?.board || [];
  const space = board[data.pos];
  const canRoll = !busy && data.rollsLeft > 0;
  const cards = heldCards(data.cards || []);
  const dice = lastRoll ? lastRoll.dice.split('+').map(Number) : null;

  return h('div', { class: 'deck-layout', style: { '--team': colour } },
    h('article', { class: 'panel team-table' },
      h('header', {},
        h('div', {},
          h('h2', {}, data.team),
          h('div', { class: 'captain' }, 'Captain ', h('b', {}, data.captain || 'TBD'),
            ' · ', h('button', { type: 'button', class: 'link', onclick: () => signOut() }, 'Sign out'))),
        h('div', { class: 'rolls-left', title: 'Rolls left' },
          h('div', { class: 'count' }, img(wikiImage('Dice (6)'), 'Rolls'), data.rollsLeft),
          h('small', {}, data.earned + ' earned · ' + data.bonus + ' bonus · ' + data.used + ' used'))),
      h('div', { class: 'dice-tray', 'aria-live': 'polite' },
        dice ? dice.map(d => h('span', { class: 'die', 'aria-label': String(d) }, FACES[d] || d)) : h('span', { class: 'die idle' }, '⚄'),
        dice ? h('span', { class: 'dice-total' }, '= ' + (dice[0] + dice[1]) + (dice[0] === dice[1] ? ' (doubles)' : '')) : ''),
      h('div', { class: 'fire-row' },
        h('button', { type: 'button', class: 'big fire', disabled: !canRoll, onclick: roll, 'data-focus': true },
          img(wikiImage('Dice (6)'), ''), busy ? 'Rolling…' : data.rollsLeft > 0 ? 'Roll the dice' : 'No rolls left')),
      note(),
      data.rollsLeft > 0 ? h('p', { class: 'hint' }, 'One roll per click. A roll can\'t be taken back.')
        : h('p', { class: 'hint' }, 'Earn more on the ', h('a', { href: '#bounties' }, 'Bounty Board'), '. Once the host approves a bounty, your new rolls show here (',
            h('button', { type: 'button', class: 'link', onclick: () => send({ action: 'login' }) }, 'check again'), ').')),
    h('section', { class: 'panel deck-controls' },
      h('h2', {}, 'Where you are'),
      space ? h('div', { class: 'space-card', style: { '--group': groupColour(space.group) } },
        h('header', {}, img(wikiImage(space.icon), '', 'art'), h('div', {}, h('h2', {}, space.name), space.group ? h('small', {}, space.group) : '')),
        data.jail !== null && data.jail !== undefined ? h('p', { class: 'warn' }, jailText(data)) : '',
        space.type === 'property'
          ? (space.owner
              ? h('p', {}, norm(space.owner) === norm(data.team) ? 'You own this space.' : 'Owned by ' + space.owner + '.')
              : [h('p', { class: 'open-deed' }, 'Unclaimed! Complete this before you roll again to claim it:'), h('p', {}, h('b', {}, space.claim))])
          : h('p', {}, space.type === 'jail' && data.jail !== null && data.jail !== undefined
              ? 'You\'re locked up. You leave when you roll doubles, on your third roll here, or with a Get out of jail free card.'
              : space.claim)) : h('p', {}, 'Square ' + data.pos),
      cards.length ? h('p', {}, h('b', {}, 'Cards held: '), cards.join(', ')) : '',
      h('h2', {}, 'Your latest rolls'),
      data.rolls?.length
        ? h('ul', { class: 'roll-list' }, data.rolls.slice().reverse().map(r => h('li', {},
            h('b', {}, r.dice), ' → ', h('b', {}, r.space), h('small', {}, ' ' + r.what))))
        : h('p', { class: 'empty' }, 'No rolls yet.')));
}

// Picks up rolls made on another device and rolls the host has just added.
let syncing = false;
async function sync() {
  if (syncing || busy || !pass) return;
  syncing = true;
  try {
    const answer = await call({ action: 'login', pass });
    if (answer.signedOut) signOut('Your passphrase has changed. Ask the host for the new one.');
    else if (answer.ok && !busy) { data = answer; draw(false); }
  } catch {}   // a missed sync is fine: the next refresh tries again
  finally { syncing = false; }
}

// ---------------------------------------------------------------- the tab
function render(next) {
  if (next) game = next;
  if (!started) {
    started = true;
    if (pass) signIn(pass);
    else draw(false);
  } else if (data) sync();   // leave a half-typed passphrase alone
  if (main.firstChild !== root) fill(main, root);
}

return { title: 'Dice Table', render };
})();
