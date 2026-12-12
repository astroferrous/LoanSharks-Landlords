# LoanSharks Landlords

A board-game bingo event for the LoanSharks OSRS clan. Teams earn dice rolls with drops, move round a 40-space board of OSRS bosses, raids and minigames, claim spaces and charge each other rent. **The team with the highest net worth when the event ends wins.**

| Page | What it shows |
|---|---|
| **The Board** | Net worth standings, the board with owners, upgrades and team tokens, and every space's tasks |
| **Teams** | Who is on each team: its Captain and crew |
| **Bounty Board** | The bounties, the rolls each one pays, and every team's claims |
| **Dice Table** | Where each Captain signs in with their team's passphrase and rolls |
| **Ledger** | Every roll and host adjustment, filterable by team |
| **House Rules** | How the game works, the Shark Cards and the event details |

## For the event host

1. Build the sheet: `python sheet-template/build_template.py` (needs `pip install openpyxl`), or use `sheet-template/landlords-sheet-template.xlsx`. Import it into Google Sheets. The **Read me** tab walks through the rest.
2. The board lives in `sheet-template/board.csv` and the sample bounties in `sheet-template/bounties.csv`. Edit them and rebuild, or edit the sheet directly.
3. The Dice Table talks to `sheet-template/roll-endpoint.gs`, a Google Apps Script inside the event sheet. It rolls the dice and writes each roll to the Roll Log.
4. Paste the four published tab links and the script's Web app URL into `js/config.js`. Until then, the site runs a sample game.

The game rules are in `js/engine.js`. The website and the Apps Script both run it. After changing it, run `python sheet-template/build_endpoint.py` to rebuild `roll-endpoint.gs`, then paste the new script into the sheet and deploy a new version.

Game art by Jagex, images from the [Old School RuneScape Wiki](https://oldschool.runescape.wiki/). Fonts are the RuneLite client fonts.
