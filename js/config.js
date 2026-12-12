// Event settings. Everything a new event needs to change lives here or in the Google Sheet.
const EVENT = {
  name: "LoanSharks Landlords",
  tagline: "Roll the dice, claim Gielinor, collect the rent. Richest team wins.",
  // Shown on the House Rules page. Leave a value as "TBD" until it's decided.
  details: {
    dates: "TBD",
    buyIn: "TBD",
    prizes: "TBD",
    submissions: "Post every drop in the event Discord channel, with the Wise Old Man passphrase visible in the screenshot.",
  },

  // Published Google Sheet links: File > Share > Publish to web, then copy the link for each tab.
  // Leave them blank to show the sample game.
  sheets: {
    teams: "",
    bounties: "",
    board: "",
    log: "",
  },
  refreshSeconds: 60,

  // Dice Table: lets each team's Captain roll from the site with their team's passphrase.
  // Paste the Web app URL of sheet-template/roll-endpoint.gs here (it ends in /exec).
  // Blank: the Dice Table shows only while the site runs the sample game, so you can try it.
  rollUrl: "",

  // Team colours, in the order the teams appear on the sheet's Teams tab (up to 8 teams).
  colours: ["#e0533d", "#3fb4c9", "#e9c046", "#9b6fd6", "#5fbf6a", "#e48bc0", "#f08a3c", "#c9c2b0"],

  // Colour strip for each group of spaces on the board.
  groups: {
    "Bronze": "#a8683a", "Iron": "#7d7f86", "Steel": "#a9bccb", "Mithril": "#4e68b8", "Adamant": "#3f8f57",
    "Rune": "#3aa6c2", "Dragon": "#c23b2e", "Third-age": "#e6cf7c", "Minigames": "#d89b3a", "Slayer": "#7a52a0",
  },
};
