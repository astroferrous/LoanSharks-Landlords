'use strict';
// The Board: the standings, the 40-space board with owners and team tokens, and every space's tasks.

VIEWS.board = (() => {
let latest = null;
let selected = null;   // index of the space shown in the middle of the board

// Grid row and column (1 to 11) for each space: Go in the bottom-right corner, then clockwise.
function cellArea(i) {
  if (i <= 10) return [11, 11 - i];
  if (i <= 20) return [11 - (i - 10), 1];
  if (i <= 30) return [1, 1 + (i - 20)];
  return [1 + (i - 30), 11];
}

function render(game, state) {
  if (game) latest = game;
  status.update(state || {}, game);
  game = latest;
  if (!game) { fill(main, status, h('p', { class: 'empty' }, 'Loading the board…')); return; }
  fill(main,
    status,
    standings(game),
    game.board.length === 40 ? h('section', { class: 'panel board-panel' }, boardGrid(game))
      : h('p', { class: 'panel empty' }, 'The Board tab needs exactly 40 spaces to draw the board. It has ' + game.board.length + '.'),
    deeds(game));
}

function standings(game) {
  const leader = game.standings[0];
  return h('section', { class: 'panel standings' },
    h('h2', {}, 'Net worth'),
    h('ol', {}, game.standings.map(team => h('li', { style: teamStyle(team), class: team === leader && team.worth > 0 ? 'leader' : '' },
      h('span', { class: 'place' }, ordinal(team.place)),
      h('span', {}, teamName(team), h('small', { class: 'where' }, ' on ', game.board[team.pos]?.name || 'Go', team.jail !== null ? ' (in jail)' : '')),
      h('span', { class: 'worth' }, team.worth, h('small', {}, ' points')),
      h('span', { class: 'detail' }, plural(team.spaces, 'space') + ' · ' + plural(team.upgrades, 'upgrade') + ' · ' + plural(team.rollsLeft, 'roll') + ' left')))),
    h('p', { class: 'note' }, 'Net worth is the value of your spaces plus rent and Shark Card points. The richest team when the event ends wins.'));
}
const ordinal = n => n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n] || 'th');

function boardGrid(game) {
  const tokens = new Map();
  for (const team of game.teams) {
    if (!tokens.has(team.pos)) tokens.set(team.pos, []);
    tokens.get(team.pos).push(team);
  }
  const grid = h('div', { class: 'monopoly' });
  for (const space of game.board) {
    const [row, col] = cellArea(space.index);
    const here = tokens.get(space.index) || [];
    const owner = space.ownerTeam;
    const corner = space.index % 10 === 0;
    grid.append(h('button', {
      type: 'button',
      class: 'space ' + space.type + (corner ? ' corner' : '') + (owner ? ' owned' : '') + (space.index === selected ? ' selected' : '') +
        (here.length ? ' here' : ''),
      style: { 'grid-area': row + ' / ' + col, '--group': groupColour(space.group), ...(owner ? { '--team': owner.colour } : {}),
        ...(here.length ? { '--here': here.length === 1 ? here[0].colour : '#fff6c9' } : {}) },
      title: space.name, 'aria-pressed': String(space.index === selected),
      onclick: () => { selected = selected === space.index ? null : space.index; render(); },
    },
      space.type === 'property' ? h('span', { class: 'strip' }) : '',
      img(wikiImage(space.icon), '', 'art'),
      h('span', { class: 'name' }, space.name),
      h('span', { class: 'price' }, priceText(space)),
      space.upgrades ? h('span', { class: 'stars', title: plural(space.upgrades, 'upgrade') }, '★'.repeat(space.upgrades)) : '',
      here.length ? h('span', { class: 'tokens' }, here.map(t => h('i', { style: teamStyle(t), title: t.name + (t.jail !== null ? ' (in jail)' : ''), class: t.jail !== null ? 'jailed' : '' }))) : ''));
  }
  grid.append(h('div', { class: 'centre' }, centre(game)));
  return grid;
}

function priceText(space) {
  if (space.type === 'property') return space.owner ? 'Rent ' + space.worth : 'Value ' + space.value;
  if (space.type === 'tax') return 'Pay ' + space.value;
  return '';
}

// The middle of the board: the space the visitor picked, or the latest roll.
function centre(game) {
  const pile = h('div', { class: 'pile' }, img(wikiImage('Grand Exchange icon'), ''), 'Grand Exchange pile: ', h('b', {}, game.pile), ' points');
  if (selected !== null && game.board[selected]) return [spaceCard(game, game.board[selected]), pile];
  const rolls = game.log.filter(r => r.dice).slice(-5).reverse();
  return [
    h('h2', { class: 'centre-title' }, EVENT.name),
    h('p', { class: 'centre-hint' }, 'Pick any space to see its tasks.'),
    pile,
    rolls.length ? h('ul', { class: 'roll-list' }, rolls.map(r => h('li', { style: teamStyle(r.teamObj) },
      h('b', {}, r.team), ' rolled ', r.dice, ' → ', h('b', {}, r.space), h('small', {}, ' ' + r.what)))) : h('p', { class: 'centre-hint' }, 'No rolls yet.'),
  ];
}

function spaceCard(game, space) {
  const owner = space.ownerTeam;
  const here = game.teams.filter(t => t.pos === space.index);
  return h('div', { class: 'space-card', style: { '--group': groupColour(space.group) } },
    h('header', {}, img(wikiImage(space.icon), '', 'art'),
      h('div', {}, h('h2', {}, space.name), space.group ? h('small', {}, space.group + ' · value ' + space.value) : '')),
    space.type === 'property' ? [
      h('p', {}, h('b', {}, 'Claim: '), space.claim),
      space.upgrade ? h('p', {}, h('b', {}, 'Upgrade: '), space.upgrade, ' (up to ' + MAX_UPGRADES + ')') : '',
      h('p', {}, owner ? ['Owned by ', teamName(owner), ' · ', plural(space.upgrades, 'upgrade'), space.set ? ' · full group' : '', ' · rent ', h('b', {}, space.worth)]
        : 'Unclaimed. A team standing here can claim it.'),
    ] : h('p', {}, space.claim),
    here.length ? h('p', { class: 'here' }, 'Here now: ', here.map((t, i) => [i ? ', ' : '', teamName(t)])) : '',
    h('button', { type: 'button', class: 'link', onclick: () => { selected = null; render(); } }, 'Back to the latest rolls'));
}

// Every space you can own, grouped, with its tasks and owner.
function deeds(game) {
  const groups = new Map();
  for (const space of game.board.filter(s => s.type === 'property')) {
    if (!groups.has(space.group)) groups.set(space.group, []);
    groups.get(space.group).push(space);
  }
  return h('section', { class: 'panel deeds' },
    h('h2', {}, 'Every space'),
    h('p', { class: 'note' }, 'Value is what a space is worth to its owner. Each upgrade adds half its value, and owning the whole group adds half again. Rent is the same as its worth.'),
    [...groups].map(([group, spaces]) => h('div', { class: 'deed-group', style: { '--group': groupColour(group) } },
      h('h3', {}, group, h('small', {}, ' · ' + plural(spaces.length, 'space'))),
      spaces.map(space => h('div', { class: 'deed' },
        img(wikiImage(space.icon), '', 'art'),
        h('div', {}, h('h4', {}, space.name), h('p', {}, h('b', {}, 'Claim: '), space.claim), h('p', {}, h('b', {}, 'Upgrade: '), space.upgrade)),
        h('div', { class: 'deed-value' }, h('b', {}, space.value), h('small', {}, 'value')),
        h('div', { class: 'deed-owner' }, space.ownerTeam
          ? [teamName(space.ownerTeam), h('small', {}, '★'.repeat(space.upgrades) || 'No upgrades'), h('small', {}, 'Rent ' + space.worth)]
          : h('small', {}, 'Unclaimed')))))));
}

return { title: 'The Board', render };
})();
