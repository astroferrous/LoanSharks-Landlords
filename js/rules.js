'use strict';
// House Rules: how the game works, the Shark Cards and the event details from js/config.js.

VIEWS.rules = (() => {

function render(game, state) {
  status.update(state || {}, game);
  const teams = game?.teams || [];
  const board = game?.board || [];
  const d = EVENT.details;
  const dice = TABS.some(tab => tab[0] === 'dice');
  const tax = board.filter(s => s.type === 'tax');
  const section = (icon, title, ...body) => h('section', { class: 'panel' }, h('h2', {}, img(wikiImage(icon)), title), body);
  fill(main,
    status,
    h('div', { class: 'articles' },
      section('Grand Exchange icon', 'The game',
        h('p', {}, (teams.length || 'Four'), ' teams race around a board of ', board.length || 40, ' spaces, each an OSRS boss, raid or minigame.'),
        h('p', {}, 'Earn dice rolls with drops, move around the board, claim spaces and charge the other teams rent. ',
          h('b', {}, 'The team with the highest net worth when the event ends wins.'))),
      section('Deed', 'Teams and Captains',
        h('ul', {},
          h('li', {}, 'Each team has a ', h('b', {}, 'Captain'), ' who rolls the dice for the whole team.'),
          dice ? h('li', {}, 'Captains roll on the ', h('a', { href: '#dice' }, 'Dice Table'), ' with their team\'s passphrase. Keep it within your team.') : '',
          h('li', {}, 'See who is on each team on the ', h('a', { href: '#teams' }, 'Teams'), ' page.'))),
      section('Dice (6)', 'Earning rolls',
        h('ul', {},
          h('li', {}, 'Every bounty on the ', h('a', { href: '#bounties' }, 'Bounty Board'), ' pays dice rolls.'),
          h('li', {}, 'Most bounties can be claimed several times, up to their limit.'),
          game ? h('li', {}, h('b', {}, game.rollsOnOffer), ' rolls are on offer to each team.') : '',
          h('li', {}, 'Passing or landing on Go pays 1 bonus roll.'),
          h('li', {}, 'Rolls never run out. Save them or use them straight away.'))),
      section('Coins 10000', 'Rolling and moving',
        h('ul', {},
          h('li', {}, 'Each roll uses 2 six-sided dice. Your token moves that many spaces clockwise.'),
          h('li', {}, 'The dice are rolled by the sheet, so nobody can reroll.'),
          h('li', {}, 'One roll per click. A roll can\'t be taken back.'))),
      section('Scurrius\' spine', 'Claiming spaces',
        h('ul', {},
          h('li', {}, 'When you land on an unclaimed space, its ', h('b', {}, 'claim task'), ' opens to your team.'),
          h('li', {}, 'Complete it while your token is still on that space, and the space is yours.'),
          h('li', {}, 'Roll away first and you lose the chance, until you land there again.'),
          h('li', {}, 'If two teams stand on the same unclaimed space, the first to finish claims it.'),
          h('li', {}, 'One drop can count for a bounty and a space at the same time.'))),
      section('Hydra\'s claw', 'Upgrades and rent',
        h('ul', {},
          h('li', {}, 'Complete a space\'s ', h('b', {}, 'upgrade task'), ' to upgrade it, up to ', MAX_UPGRADES, ' times. You can upgrade any space you own at any time.'),
          h('li', {}, 'A space\'s worth is its value. Each upgrade adds half its value. Owning the whole group adds half its value again.'),
          h('li', {}, 'Land on another team\'s space and you pay its worth as rent. The points go straight to the owner.'),
          h('li', {}, 'Rent is worked out automatically when you land.'))),
      section('Shark', 'Special spaces',
        h('ul', {},
          h('li', {}, h('b', {}, 'Go: '), 'collect 1 bonus roll every time you pass or land on it.'),
          h('li', {}, h('b', {}, 'Shark Card: '), 'draw a card. See the list below.'),
          tax.map(s => h('li', {}, h('b', {}, s.name + ': '), 'pay ' + s.value + ' points into the Grand Exchange pile.')),
          h('li', {}, h('b', {}, 'Grand Exchange: '), 'collect every point in the pile.'),
          h('li', {}, h('b', {}, 'Go to Jail: '), 'go straight to Port Sarim Jail. You don\'t pass Go.'),
          h('li', {}, h('b', {}, 'Port Sarim Jail: '), 'just visiting, unless you were sent there. A jailed team leaves when it rolls doubles, on its third roll, or with a Get out of jail free card. Each try uses a roll.'))),
      section('Shark', 'Shark Cards',
        h('p', {}, 'Each card is drawn at random. Cards that move you can\'t draw a second card.'),
        h('ul', {}, SHARK_CARDS.map(card => h('li', {}, card.text)))),
      section('Gold bar', 'Winning',
        h('ul', {},
          h('li', {}, h('b', {}, 'Net worth'), ' = the worth of every space you own + rent collected − rent paid + Shark Card, tax and Grand Exchange points.'),
          h('li', {}, 'The team with the highest net worth when the event ends wins.'),
          h('li', {}, 'A tie goes to the team with more spaces, then more upgrades.'))),
      section('Clue scroll (master)', 'Submitting drops',
        h('ul', {},
          h('li', {}, d.submissions),
          h('li', {}, 'Say whether a drop is for a bounty, a claim or an upgrade. The host checks it and updates the sheet.'))),
      section('Coins 1000', 'Event details',
        h('dl', { class: 'facts' },
          h('dt', {}, 'Dates'), h('dd', {}, d.dates),
          h('dt', {}, 'Buy-in'), h('dd', {}, d.buyIn),
          h('dt', {}, 'Prizes'), h('dd', {}, d.prizes))),
    ),
  );
}

return { title: 'House Rules', render };
})();
