"""Build roll-endpoint.gs: the Apps Script you paste into the event sheet.

usage: python sheet-template/build_endpoint.py

It joins roll-endpoint.src.gs (the sheet code) and js/engine.js (the game rules the website also runs),
so a roll is worked out the same way on the site and in the sheet. Run it after changing either file.
"""
from pathlib import Path

here = Path(__file__).resolve().parent
source = (here / "roll-endpoint.src.gs").read_text(encoding="utf-8")
engine = (here.parent / "js" / "engine.js").read_text(encoding="utf-8").replace("'use strict';\n", "", 1)
(here / "roll-endpoint.gs").write_text(source.rstrip() + "\n" + engine, encoding="utf-8", newline="\n")
print("Wrote", here / "roll-endpoint.gs")
