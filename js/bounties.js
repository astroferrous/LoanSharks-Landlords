'use strict';
// Bounty Board: the task list, how many rolls each task pays, and each team's claims.

VIEWS.bounties = (() => {

function render(game, state) {
  status.update(state || {}, game);
  if (!game) { fill(main, status, h('p', { class: 'empty' }, 'Loading the bounties…')); return; }
  const { teams, tasks, rollsOnOffer } = game;
  const categories = new Map();
  for (const task of tasks) {
    if (!categories.has(task.category)) categories.set(task.category, []);
    categories.get(task.category).push(task);
  }
  const teamCols = Math.max(240, teams.length * 120) + 'px';
  fill(main,
    status,
    h('p', { class: 'scoreline' },
      h('span', {}, 'Every bounty pays dice rolls. ', h('b', {}, rollsOnOffer), ' rolls are on offer to each team across ',
        h('b', {}, tasks.length), ' bounties.')),
    h('div', { class: 'armoury' }, teams.map(team => h('section', { class: 'panel', style: teamStyle(team) },
      h('h2', {}, team.name),
      h('dl', {},
        h('dt', {}, 'Rolls earned'), h('dd', {}, team.earned + ' / ' + rollsOnOffer),
        h('dt', {}, 'Bonus rolls'), h('dd', {}, team.bonus),
        h('dt', {}, 'Rolls used'), h('dd', {}, team.used),
        h('dt', {}, 'Rolls left'), h('dd', {}, img(wikiImage('Dice (6)'), '', 'icon'), ' ', team.rollsLeft))))),
    tasks.length ? '' : h('p', { class: 'panel empty' }, 'No bounties have been posted yet.'),
    [...categories].map(([name, list]) => h('section', { class: 'panel category', style: { '--team-cols': teamCols, '--count': teams.length } },
      h('h2', {}, name),
      h('div', { class: 'claims-head' }, h('span'), h('span', {}, 'Bounty'), h('span', { style: { 'text-align': 'center' } }, 'Rolls'),
        h('div', { class: 'claims' }, teams.map(t => h('span', { style: teamStyle(t) }, t.name)))),
      list.map(task => taskRow(task, teams)))),
  );
}

function taskRow(task, teams) {
  return h('div', { class: 'task' },
    img(wikiImage(task.icon), '', 'art'),
    h('div', {}, h('h3', {}, task.name), task.details ? h('p', {}, task.details) : ''),
    h('div', { class: 'reward', title: plural(task.rolls, 'roll') + ' each time, up to ' + task.limit + ' times per team' },
      h('b', {}, '+' + task.rolls, img(wikiImage('Dice (6)'), 'rolls')),
      h('small', {}, task.limit > 1 ? 'up to ' + task.limit + '× per team' : 'once per team')),
    h('div', { class: 'claims' }, teams.map(team => {
      const n = task.claims[team.index];
      return h('div', { class: 'claim', style: teamStyle(team), title: team.name + ': ' + n + ' of ' + task.limit },
        h('div', { class: 'pips' }, Array.from({ length: task.limit }, (_, i) => h('i', { class: 'pip' + (i < n ? ' on' : '') }))),
        n > task.limit ? h('span', { class: 'over' }, n + ' claimed (limit ' + task.limit + ')')
          : h('span', {}, n ? '+' + n * task.rolls + ' rolls' : '—'));
    })));
}

return { title: 'Bounty Board', render };
})();
