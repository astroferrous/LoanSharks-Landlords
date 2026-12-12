'use strict';
// LoanSharks Landlords: the game rules. The website and the sheet's Apps Script both run this file,
// so a roll works out the same way everywhere. It has no page or sheet code in it.
//
// The board is a list of spaces: { index, name, group, type, value, owner, upgrades }.
// type is one of: go, property, card, tax, jail, ge, gotojail.
// The Roll Log is a list of rows: { team, dice, from, to, points, other, otherPoints, bonus, jail, cards, pile }.
// A row with no dice is a host adjustment: only its team and points count.

const JAIL_TRIES = 3;     // a jailed team leaves on doubles, or on its third roll in jail
const MAX_UPGRADES = 2;

const SHARK_CARDS = [
  { id: 'go', text: 'Advance to Go.' },
  { id: 'jail', text: 'Caught by the guards. Go straight to Port Sarim Jail.' },
  { id: 'back3', text: 'Chased by a guard. Move back 3 spaces.' },
  { id: 'minigame', text: 'Advance to the nearest Minigame.' },
  { id: 'ge', text: 'Advance to the Grand Exchange.' },
  { id: 'roll', text: 'Lucky break: collect 1 bonus roll.' },
  { id: 'collect', text: 'Loan repaid: collect 2 points from every other team.' },
  { id: 'interest', text: 'Interest due: pay 3 points into the Grand Exchange pile.' },
  { id: 'pass', text: 'Get out of jail free. Kept until you need it.' },
  { id: 'shield', text: 'Rent shield: your next rent is waived. Kept until you need it.' },
  { id: 'drop', text: 'Big drop: collect 5 points.' },
  { id: 'repairs', text: 'Repairs: pay 1 point into the Grand Exchange pile for every upgrade you own.' },
];
const HELD_CARDS = { pass: 'Get out of jail free', shield: 'Rent shield' };

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const toNumber = value => { const n = parseFloat(String(value == null ? '' : value).replace(/,/g, '')); return isFinite(n) ? n : 0; };

// True when one team owns every space in a group.
function groupComplete(board, group, owner) {
  if (!group || !owner) return false;
  const spaces = board.filter(s => s.group === group);
  return spaces.length > 0 && spaces.every(s => sameName(s.owner, owner));
}

// What an owned space is worth, which is also its rent. Each upgrade adds half its value,
// and owning the whole group adds half its value again.
function spaceWorth(board, space) {
  if (space.type !== 'property' || !space.owner) return 0;
  const upgrades = Math.max(0, Math.min(MAX_UPGRADES, Math.floor(toNumber(space.upgrades))));
  const set = groupComplete(board, space.group, space.owner) ? 1 : 0;
  return space.value * (2 + upgrades + set) / 2;
}

// Where a team stands, from its latest roll: position, jail tries (null when free) and held cards.
function teamState(log, team) {
  for (let i = log.length - 1; i >= 0; i--) {
    const row = log[i];
    if (!sameName(row.team, team) || row.dice === '' || row.dice == null) continue;
    const tries = String(row.jail).trim();
    return {
      pos: toNumber(row.to),
      jail: tries === '' ? null : toNumber(tries),
      cards: String(row.cards || '').split(/[;,]/).map(s => s.trim()).filter(c => HELD_CARDS[c]),
    };
  }
  return { pos: 0, jail: null, cards: [] };
}

// Points in the Grand Exchange pile: the latest pile written to the log.
function currentPile(log) {
  for (let i = log.length - 1; i >= 0; i--) {
    if (String(log[i].pile).trim() !== '') return toNumber(log[i].pile);
  }
  return 0;
}

// Works out one roll. dice is [d1, d2]; drawCard() returns an index into SHARK_CARDS.
// Returns the Roll Log row to write.
function resolveRoll(board, teams, log, team, dice, drawCard) {
  const size = board.length;
  const start = teamState(log, team);
  let pos = start.pos, jail = start.jail, pile = currentPile(log);
  const cards = start.cards.slice();
  const row = { team, dice: dice[0] + '+' + dice[1], from: pos, points: 0, other: '', otherPoints: 0, bonus: 0 };
  const notes = [];
  const total = dice[0] + dice[1];
  const take = id => { const i = cards.indexOf(id); if (i < 0) return false; cards.splice(i, 1); return true; };
  const find = type => board.findIndex(s => s.type === type);

  function moveBy(steps) {
    if (steps > 0 && pos + steps >= size) { row.bonus++; notes.push('Passed Go: +1 bonus roll.'); }
    pos = ((pos + steps) % size + size) % size;
  }
  function moveTo(target) {   // always forward, collecting Go on the way
    if (target < 0) return;
    moveBy((target - pos + size) % size);
  }
  function goToJail() {
    pos = find('jail');
    jail = 0;
    notes.push('Sent to Port Sarim Jail.');
  }
  function land(viaCard) {
    const space = board[pos];
    if (space.type === 'property') {
      if (!space.owner) notes.push('Unclaimed: complete its claim task while you stand here to claim it.');
      else if (sameName(space.owner, team)) notes.push('Your own space.');
      else {
        const rent = spaceWorth(board, space);
        if (take('shield')) notes.push('Rent shield used: no rent paid to ' + space.owner + '.');
        else {
          row.points -= rent;
          row.other = space.owner;
          row.otherPoints += rent;
          notes.push('Paid ' + rent + ' rent to ' + space.owner + '.');
        }
      }
    } else if (space.type === 'card') {
      if (viaCard) { notes.push('No second Shark Card.'); return; }
      const card = SHARK_CARDS[drawCard() % SHARK_CARDS.length];
      notes.push('Shark Card: ' + card.text);
      playCard(card.id);
    } else if (space.type === 'tax') {
      row.points -= space.value;
      pile += space.value;
      notes.push('Paid ' + space.value + ' into the Grand Exchange pile.');
    } else if (space.type === 'ge') {
      if (pile > 0) { row.points += pile; notes.push('Collected ' + pile + (pile === 1 ? ' point' : ' points') + ' from the Grand Exchange pile.'); pile = 0; }
      else notes.push('The Grand Exchange pile is empty.');
    } else if (space.type === 'gotojail') goToJail();
    else if (space.type === 'jail') notes.push('Just visiting: only teams sent here are locked up.');
  }
  function playCard(id) {
    if (id === 'go') moveTo(find('go'));   // passing Go pays the bonus roll
    else if (id === 'jail') goToJail();
    else if (id === 'back3') { moveBy(-3); land(true); }
    else if (id === 'minigame') {
      for (let step = 1; step <= size; step++) {
        const i = (pos + step) % size;
        if (board[i].group === 'Minigames') { moveTo(i); land(true); break; }
      }
    } else if (id === 'ge') { moveTo(find('ge')); land(true); }
    else if (id === 'roll') row.bonus++;
    else if (id === 'collect') {
      const others = teams.filter(t => !sameName(t, team)).length;
      row.points += 2 * others;
      row.other = 'All';
      row.otherPoints = -2;
    } else if (id === 'interest') { row.points -= 3; pile += 3; }
    else if (id === 'pass' || id === 'shield') { if (cards.indexOf(id) < 0) cards.push(id); }
    else if (id === 'drop') row.points += 5;
    else if (id === 'repairs') {
      const upgrades = board.filter(s => sameName(s.owner, team)).reduce((n, s) => n + Math.min(MAX_UPGRADES, toNumber(s.upgrades)), 0);
      row.points -= upgrades;
      pile += upgrades;
    }
  }

  if (jail !== null) {
    if (take('pass')) { notes.push('Used Get out of jail free.'); jail = null; }
    else if (dice[0] === dice[1]) { notes.push('Rolled doubles and broke out of jail.'); jail = null; }
    else if (jail + 1 >= JAIL_TRIES) { notes.push('Served the time and left jail.'); jail = null; }
    else {
      jail++;
      notes.push('No doubles: still in jail (' + jail + ' of ' + (JAIL_TRIES - 1) + ' tries used).');
    }
  }
  if (jail === null) { moveBy(total); land(false); }

  row.to = pos;
  row.space = board[pos].name;
  row.what = notes.join(' ');
  row.jail = jail === null ? '' : jail;
  row.cards = cards.join(';');
  row.pile = pile;
  return row;
}

// Every team's totals: spaces, upgrades, holdings, points from the log, net worth and rolls used.
function teamTotals(board, teams, log) {
  return teams.map(team => {
    const owned = board.filter(s => s.type === 'property' && sameName(s.owner, team));
    const holdings = owned.reduce((sum, s) => sum + spaceWorth(board, s), 0);
    let points = 0, bonus = 0, used = 0, rentIn = 0, rentOut = 0;
    for (const row of log) {
      const mine = sameName(row.team, team);
      if (mine) {
        points += toNumber(row.points);
        bonus += toNumber(row.bonus);
        if (row.dice !== '' && row.dice != null) used++;
        if (row.other && row.other !== 'All' && toNumber(row.otherPoints) > 0) rentOut += toNumber(row.otherPoints);
      }
      if (row.other === 'All' && !mine) points += toNumber(row.otherPoints);
      else if (sameName(row.other, team)) { points += toNumber(row.otherPoints); rentIn += Math.max(0, toNumber(row.otherPoints)); }
    }
    const state = teamState(log, team);
    return {
      team, spaces: owned.length, upgrades: owned.reduce((n, s) => n + Math.min(MAX_UPGRADES, toNumber(s.upgrades)), 0),
      holdings, points, worth: holdings + points, bonus, used, rentIn, rentOut,
      pos: state.pos, jail: state.jail, cards: state.cards,
    };
  });
}

// Final order: net worth, then spaces owned, then upgrades.
function rankTotals(totals) {
  return totals.slice().sort((a, b) => b.worth - a.worth || b.spaces - a.spaces || b.upgrades - a.upgrades);
}
