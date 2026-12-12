"""Build the LoanSharks Landlords Google Sheet template (an .xlsx you import into Google Sheets).

usage: python sheet-template/build_template.py [output.xlsx] [--teams N] [--board board.csv] [--bounties bounties.csv]

  --teams N             teams named when the sheet is made (default 4, up to 8).
  --board board.csv     the 40 spaces: Space, Name, Group, Type, Value, Claim, Upgrade, Icon (default: board.csv here).
  --bounties file.csv   the Bounty Board: Task, Category, Details, Rolls, Limit, Icon (default: bounties.csv here).

Tabs
  Read me     how to run the event (not published)
  Teams       team names, captains, crews, rolls, position, net worth   PUBLISH
  Bounties    the tasks that pay rolls, and each team's claims          PUBLISH
  Board       the 40 spaces, with owners and upgrades                   PUBLISH
  Roll Log    every roll, written by the Dice Table                     PUBLISH
  Captains    each team's passphrase for the Dice Table                 PRIVATE
"""
import argparse
import csv
from pathlib import Path
from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

HERE = Path(__file__).resolve().parent
args = argparse.ArgumentParser(description="Build the LoanSharks Landlords Google Sheet template.")
args.add_argument("out", nargs="?", default=str(HERE / "landlords-sheet-template.xlsx"))
args.add_argument("--teams", type=int, default=4, help="teams named when the sheet is made")
args.add_argument("--board", default=str(HERE / "board.csv"))
args.add_argument("--bounties", default=str(HERE / "bounties.csv"))
args.add_argument("--log-rows", type=int, default=2000, help="rows the Teams formulas read from the Roll Log")
args = args.parse_args()

TEAM_SLOTS = 8
NAMED = max(2, min(args.teams, TEAM_SLOTS))
TASK_ROWS = 300
LOG_ROWS = args.log_rows

with open(args.board, newline="", encoding="utf-8-sig") as f:
    BOARD = [r for r in csv.DictReader(f) if r.get("Name", "").strip()]
with open(args.bounties, newline="", encoding="utf-8-sig") as f:
    TASKS = [r for r in csv.DictReader(f) if r.get("Task", "").strip()]
if len(BOARD) != 40:
    raise SystemExit(f"The board needs exactly 40 spaces; {args.board} has {len(BOARD)}.")
BOARD_END = 1 + len(BOARD)
ROLLS = sum(int(t["Rolls"]) * int(t["Limit"]) for t in TASKS)

GREEN, SAND = "1E4D35", "F4E7C5"
head_font = Font(bold=True, color="FFFFFF")
head_fill = PatternFill("solid", fgColor=GREEN)
warn_fill = PatternFill("solid", fgColor="7A1F1F")
gold_fill = PatternFill("solid", fgColor="FFF1C2")
thin = Side(style="thin", color="8899AA")
box = Border(left=thin, right=thin, top=thin, bottom=thin)
wrap = Alignment(wrap_text=True, vertical="top")


def header(ws, labels):
    for c, label in enumerate(labels, 1):
        cell = ws.cell(1, c, label)
        cell.font, cell.fill, cell.border = head_font, head_fill, box
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def widths(ws, values):
    for col, w in values.items():
        ws.column_dimensions[col].width = w


def log(col):
    return f"'Roll Log'!${col}$2:${col}${LOG_ROWS + 1}"


wb = Workbook()

# ---------------------------------------------------------------- Read me
ws = wb.active
ws.title = "Read me"
readme = [
    ("LoanSharks Landlords: event host guide", "title"),
    ("This guide stays in your private sheet. Nothing on this tab is ever published.", ""),
    ("", ""),
    ("HOW THE GAME WORKS", "head"),
    ("Teams earn dice rolls from bounties. The Captain rolls on the website's Dice Table, and the team's token moves round a board of 40 spaces.", ""),
    ("Landing on an unclaimed space lets the team claim it by completing its claim task while standing there. Owned spaces can be upgraded at any time.", ""),
    ("Landing on another team's space pays them rent. The richest team (net worth) when the event ends wins.", ""),
    ("Green tabs are published. The red Captains tab stays private: it holds the passphrases.", ""),
    ("", ""),
    ("1. TEAMS", "head"),
    ("Teams tab: type each team's name, its Captain and its crew (comma-separated). Everything else on the row fills in by itself.", ""),
    (f"The game uses every team named on the Teams tab, up to {TEAM_SLOTS}. To drop a team, clear its row before the event starts.", ""),
    ("", ""),
    ("2. BOUNTIES (HOW TEAMS EARN ROLLS)", "head"),
    ("Bounties tab: one row per task. Rolls: dice rolls paid each time it's claimed. Limit: how many times each team can claim it.", ""),
    ("Icon: the OSRS Wiki image name without .png (for example Twisted bow).", ""),
    (f"This list offers {ROLLS} rolls per team if a team claims every bounty to its limit.", ""),
    ("", ""),
    ("3. THE BOARD", "head"),
    ("Board tab: the 40 spaces, starting at Go and going clockwise. Keep exactly 40 rows and don't change the Type column.", ""),
    ("You can rename spaces and change Claim, Upgrade, Icon and Value. Value is what a space is worth to its owner, and its rent.", ""),
    ("Types: go, property (can be owned), card (Shark Card), tax (pays Value into the Grand Exchange pile), jail, ge (Grand Exchange), gotojail.", ""),
    ("", ""),
    ("4. CAPTAINS' PASSPHRASES", "head"),
    ("Captains tab: give every team its own passphrase of 6 characters or more. Send each Captain theirs privately.", ""),
    ("", ""),
    ("5. PUBLISH THE FOUR GREEN TABS", "head"),
    ("File > Share > Publish to web > Published content and settings: untick Entire document, tick only Teams, Bounties, Board and Roll Log.", ""),
    ("Tick 'Automatically republish when changes are made'. Under Link, pick each of the four tabs in turn and copy each link.", ""),
    ("", ""),
    ("6. THE DICE TABLE SCRIPT", "head"),
    ("Extensions > Apps Script: replace everything in Code.gs with sheet-template/roll-endpoint.gs from the website repo, then save.", ""),
    ("Deploy > New deployment > Select type: Web app. Execute as: Me. Who has access: Anyone. Deploy, and allow access when Google asks.", ""),
    ("The script rolls the dice, moves the token, works out rent, Shark Cards, tax, jail and the Grand Exchange pile, and writes the result to the Roll Log.", ""),
    ("If you edit the script, use Deploy > Manage deployments > Edit > New version to keep the same URL.", ""),
    ("", ""),
    ("7. CONNECT THE WEBSITE", "head"),
    ("In js/config.js, paste the four links into sheets (teams, bounties, board, log) and the Web app URL into rollUrl. Fill in dates, buy-in and prizes.", ""),
    ("Until the links are filled in, the site shows a sample game.", ""),
    ("", ""),
    ("DURING THE EVENT", "head"),
    ("Bounties: add 1 in a team's column each time it completes the task. A count over the Limit turns red. New rolls show on the site by themselves.", ""),
    ("Claims: when a team completes the claim task of the space it's standing on (Teams tab, Position), pick the team in that space's Owner cell.", ""),
    ("   Only the team standing there can claim it, and only before it rolls again. If two teams stand there, the first to finish gets it.", ""),
    (f"Upgrades: when an owner completes a space's upgrade task, add 1 to its Upgrades cell (up to 2). Worth updates by itself.", ""),
    ("Rolls: the Dice Table writes every roll to the Roll Log. Never edit or delete those rows: positions, jail and cards are read from them.", ""),
    ("Adjustments: to give or take points by hand, add a row at the bottom of the Roll Log with only Team, Points and What happened. Leave Dice empty.", ""),
    ("", ""),
    ("RULES THE SCRIPT APPLIES", "head"),
    ("Each roll is 2 dice. Passing or landing on Go pays 1 bonus roll. Rent is the space's worth: value, +half per upgrade, +half for owning the whole group.", ""),
    ("Go to Jail and some Shark Cards send a team to jail. It leaves on doubles, on its third roll or with a Get out of jail free card. Each try uses a roll.", ""),
    ("Tax spaces and some cards pay into the Grand Exchange pile. Landing on the Grand Exchange collects it all.", ""),
    ("Net worth = worth of spaces owned + all points in the Roll Log. Ties go to more spaces, then more upgrades.", ""),
]
styles = {"title": Font(bold=True, size=14), "head": Font(bold=True, color=GREEN), "": Font()}
for r, (text, style) in enumerate(readme, 1):
    ws.cell(r, 1, text).font = styles[style]
widths(ws, {"A": 150})

# ---------------------------------------------------------------- Teams (published)
ws = wb.create_sheet("Teams")
header(ws, ["Team", "Captain", "Crew", "Rolls earned", "Bonus rolls", "Rolls used", "Rolls left", "Position", "Net worth"])
team_cols = [chr(ord("G") + i) for i in range(TEAM_SLOTS)]   # team claim columns on Bounties
board = lambda col: f"Board!${col}$2:${col}${BOARD_END}"
for i in range(TEAM_SLOTS):
    r = 2 + i
    ws.cell(r, 1, f"Team {i + 1}" if i < NAMED else None)
    col = team_cols[i]
    ws.cell(r, 4, f'=IF(A{r}="","",SUMPRODUCT(Bounties!$D$2:$D${TASK_ROWS},Bounties!{col}$2:{col}${TASK_ROWS}))')
    ws.cell(r, 5, f'=IF(A{r}="","",SUMIFS({log("L")},{log("C")},A{r}))')
    ws.cell(r, 6, f'=IF(A{r}="","",SUMPRODUCT(({log("C")}=A{r})*(LEN({log("D")})>0)))')
    ws.cell(r, 7, f'=IF(A{r}="","",D{r}+E{r}-F{r})')
    ws.cell(r, 8, f'=IF(A{r}="","",IFERROR(INDEX({board("B")},LOOKUP(2,1/(({log("C")}=A{r})*({log("D")}<>"")),{log("F")})+1),"Go"))')
    ws.cell(r, 9, f'=IF(A{r}="","",SUMIFS({board("K")},{board("I")},A{r})+SUMIFS({log("I")},{log("C")},A{r})'
                  f'+SUMIFS({log("K")},{log("J")},A{r})+SUMIFS({log("K")},{log("J")},"All")-SUMIFS({log("K")},{log("J")},"All",{log("C")},A{r}))')
    for c in range(1, 10):
        ws.cell(r, c).border = box
        ws.cell(r, c).alignment = wrap
widths(ws, {"A": 26, "B": 18, "C": 56, "D": 12, "E": 11, "F": 11, "G": 10, "H": 22, "I": 11})
ws.freeze_panes = "A2"

# ---------------------------------------------------------------- Bounties (published)
ws = wb.create_sheet("Bounties")
header(ws, ["Task", "Category", "Details", "Rolls", "Limit", "Icon"] + [f'=IF(Teams!A{2 + i}="","",Teams!A{2 + i})' for i in range(TEAM_SLOTS)])
for r, t in enumerate(TASKS, 2):
    for c, key in enumerate(["Task", "Category", "Details", "Rolls", "Limit", "Icon"], 1):
        value = t[key].strip()
        ws.cell(r, c, int(value) if key in ("Rolls", "Limit") else value)
for r in range(2, TASK_ROWS + 1):
    for c in range(1, 7 + TEAM_SLOTS):
        ws.cell(r, c).border = box
ws.conditional_formatting.add(f"G2:{team_cols[-1]}{TASK_ROWS}",
                              FormulaRule(formula=["AND(ISNUMBER(G2),G2>$E2)"], fill=warn_fill, font=Font(color="FFFFFF", bold=True)))
widths(ws, {"A": 22, "B": 16, "C": 56, "D": 7, "E": 7, "F": 28, **{c: 16 for c in team_cols}})
ws.freeze_panes = "A2"

# ---------------------------------------------------------------- Board (published)
ws = wb.create_sheet("Board")
header(ws, ["Space", "Name", "Group", "Type", "Value", "Claim", "Upgrade", "Icon", "Owner", "Upgrades", "Worth"])
for r, s in enumerate(BOARD, 2):
    for c, key in enumerate(["Space", "Name", "Group", "Type", "Value", "Claim", "Upgrade", "Icon"], 1):
        value = s[key].strip()
        ws.cell(r, c, int(value) if key in ("Space", "Value") else value)
    ws.cell(r, 11, f'=IF(OR(D{r}<>"property",I{r}=""),"",E{r}*(2+MIN(2,N(J{r}))'
                   f'+IF(COUNTIFS($C$2:$C${BOARD_END},C{r},$I$2:$I${BOARD_END},I{r})=COUNTIF($C$2:$C${BOARD_END},C{r}),1,0))/2)')
    for c in range(1, 12):
        ws.cell(r, c).border = box
        ws.cell(r, c).alignment = wrap
    if s["Type"] == "property":
        for c in (9, 10):
            ws.cell(r, c).fill = gold_fill
owners = DataValidation(type="list", formula1="=Teams!$A$2:$A$9", allow_blank=True)
ups = DataValidation(type="list", formula1='"0,1,2"', allow_blank=True)
ws.add_data_validation(owners)
ws.add_data_validation(ups)
for r, s in enumerate(BOARD, 2):
    if s["Type"] == "property":
        owners.add(f"I{r}")
        ups.add(f"J{r}")
widths(ws, {"A": 7, "B": 22, "C": 11, "D": 10, "E": 7, "F": 50, "G": 40, "H": 24, "I": 22, "J": 10, "K": 8})
ws.freeze_panes = "C2"

# ---------------------------------------------------------------- Roll Log (published)
ws = wb.create_sheet("Roll Log")
header(ws, ["#", "Time", "Team", "Dice", "From", "To", "Space", "What happened", "Points", "Other team", "Other points",
            "Bonus rolls", "Jail", "Cards", "Pile"])
for r in range(2, 202):
    ws.cell(r, 4).number_format = "@"   # dice like 3+4 stay text
widths(ws, {"A": 6, "B": 18, "C": 24, "D": 7, "E": 6, "F": 6, "G": 22, "H": 60, "I": 8, "J": 22, "K": 8, "L": 8, "M": 6, "N": 14, "O": 6})
ws.freeze_panes = "A2"

# ---------------------------------------------------------------- Captains (private)
ws = wb.create_sheet("Captains")
header(ws, ["Team", "Passphrase", "Notes"])
for i in range(TEAM_SLOTS):
    r = 2 + i
    ws.cell(r, 1, f'=IF(Teams!A{r}="","",Teams!A{r})')
    for c in range(1, 4):
        ws.cell(r, c).border = box
ws.cell(TEAM_SLOTS + 3, 1, "PRIVATE. Each Captain types their team's passphrase on the website's Dice Table to roll. "
        "Use a different passphrase per team (6+ characters) and send each one privately.").font = Font(italic=True, color="7A1F1F")
widths(ws, {"A": 26, "B": 36, "C": 40})

for name in ("Teams", "Bounties", "Board", "Roll Log"):
    wb[name].sheet_properties.tabColor = "2E7D32"
wb["Captains"].sheet_properties.tabColor = "B71C1C"

wb.save(args.out)
print("saved", args.out, "|", NAMED, "teams named,", TEAM_SLOTS, "slots |", len(BOARD), "spaces |", len(TASKS), "bounties | rolls per team:", ROLLS)
