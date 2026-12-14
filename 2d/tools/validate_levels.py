#!/usr/bin/env python3
"""Prueft alle Level-JSON-Dateien und erzeugt Vorschaubilder.

- Gleiche Zeilenbreite, genau 16 Zeilen, genau ein Start 'S' und ein Ziel 'E'
- Nur bekannte Zeichen
- Bosslevel: Arena '[' ']' und Bossposition 'R' vorhanden
- Erreichbarkeit (vereinfachte Sprungsimulation auf Kachelebene) fuer die
  "schwaechste" Konfiguration: 2 Kacheln hoch (Bello/Mieze), Sprunghoehe 3 Kacheln,
  kein Doppelsprung. Ziel, alle Sterne und alle Schluessel muessen erreichbar sein.
- Geheimobjekte '$' werden mit 1 Kachel Hoehe (Piep) bzw. ueber Geheimwaende geprueft.

Aufruf: python3 tools/validate_levels.py [--preview ordner]  (liest die Level aus build_levels.py)
"""
import json
import os
import sys
from collections import deque

sys.path.insert(0, os.path.dirname(__file__))
import build_levels  # noqa: E402
KNOWN = set(".#%=HT~^xDSEPo*K$gjfkR[]M-V|")
SOLID = set("#%D")
ONEWAY = set("=T")


def load(level_id):
    return next(lv for lv in build_levels.LEVELS if lv["id"] == level_id)


def analyse(rows, height, jump, doors_open, secret_open=True):
    R, W = len(rows), len(rows[0])
    support = set()
    # Bewegliche Plattformen: ganze Bahn als moegliche Standflaeche
    for r in range(R):
        for c in range(W):
            ch = rows[r][c]
            if ch == "M":
                lo = c
                while lo - 1 >= 0 and rows[r][lo - 1] == "-":
                    lo -= 1
                hi = c
                while hi + 1 < W and rows[r][hi + 1] == "-":
                    hi += 1
                for x in range(lo, hi + 1):
                    support.add((x, r))
            if ch == "V":
                lo = r
                while lo - 1 >= 0 and rows[lo - 1][c] == "|":
                    lo -= 1
                hi = r
                while hi + 1 < R and rows[hi + 1][c] == "|":
                    hi += 1
                for y in range(lo, hi + 1):
                    support.add((c, y))
                    support.add((c + 1, y))

    def cell(c, r):
        if c < 0 or c >= W:
            return "#"
        if r < 0:
            return "."
        if r >= R:
            return None  # Abgrund
        return rows[r][c]

    def solid(c, r):
        ch = cell(c, r)
        if ch is None:
            return False
        if ch == "D":
            return not doors_open
        if ch == "x":
            return not secret_open
        return ch in SOLID

    def water(c, r):
        ch = cell(c, r)
        if ch == "~":
            return True
        return ch is not None and ch not in "~" and cell(c - 1, r) == "~" and cell(c + 1, r) == "~"

    def clear(c, r):
        for y in range(r - height + 1, r + 1):
            if solid(c, y):
                return False
        return True

    def supported(c, r):
        below = cell(c, r + 1)
        if below is None:
            return False
        if solid(c, r + 1) or below in ONEWAY or (c, r + 1) in support:
            return True
        if below == "H" and cell(c, r) != "H":
            return True
        return False

    def ladder(c, r):
        return cell(c, r) == "H" or cell(c, r + 1) == "H"

    def fall(c, r):
        y = r
        while True:
            if y >= R:
                return None
            if water(c, y):
                return (c, y)
            if supported(c, y):
                return (c, y)
            if solid(c, y + 1):
                return (c, y)
            y += 1
            if not clear(c, y):
                return None

    start = None
    for r in range(R):
        for c in range(W):
            if rows[r][c] == "S":
                start = (c, r)
    seen = {start}
    q = deque([start])
    while q:
        c, r = q.popleft()
        nxt = []
        in_water = water(c, r)
        on_tramp = cell(c, r + 1) == "T"
        # gehen / fallen
        for d in (-1, 1):
            if clear(c + d, r):
                if supported(c + d, r) or water(c + d, r):
                    nxt.append((c + d, r))
                else:
                    f = fall(c + d, r)
                    if f:
                        nxt.append(f)
        # Leiter
        if ladder(c, r):
            for dy in (-1, 1):
                if clear(c, r + dy) and (cell(c, r + dy) == "H" or cell(c, r + dy + 1) == "H" or supported(c, r + dy)):
                    nxt.append((c, r + dy))
        # Schwimmen
        if in_water:
            for dc, dr in ((0, -1), (0, 1), (-1, 0), (1, 0)):
                if clear(c + dc, r + dr) and r + dr < R:
                    nxt.append((c + dc, r + dr))
        # Springen
        can_jump = supported(c, r) or in_water
        if can_jump:
            jh = 8 if on_tramp else (jump if not in_water else 2)
            for d in (-1, 1):
                for dy in range(-6, jh + 1):
                    if dy <= 1:
                        maxdx = 4
                    elif dy == 2:
                        maxdx = 3
                    else:
                        maxdx = 2 if not on_tramp else 4
                    for dx in range(0, maxdx + 1):
                        tc, tr = c + d * dx, r - dy
                        if tr < 0 or tr >= R:
                            continue
                        # Kopffreiheit beim Aufsteigen
                        top = min(r, tr)
                        ok = all(clear(c, y) for y in range(top, r + 1))
                        if not ok:
                            continue
                        x0, x1 = sorted((c, tc))
                        if not all(clear(x, top) for x in range(x0, x1 + 1)):
                            continue
                        if not clear(tc, tr):
                            continue
                        if supported(tc, tr) or water(tc, tr):
                            nxt.append((tc, tr))
                        else:
                            f = fall(tc, tr)
                            if f:
                                nxt.append(f)
        for n in nxt:
            if n not in seen:
                seen.add(n)
                q.append(n)
    return seen


def reach_set(seen, height):
    cells = set()
    for c, r in seen:
        for y in range(r - height + 1, r + 1):
            cells.add((c, y))
            # Einsammeln mit Sprung ueber dem Kopf
            cells.add((c, y - 1))
            cells.add((c, y - 2))
    return cells


def check(level):
    rows = level["rows"]
    errs, info = [], []
    if len(rows) != 16:
        errs.append("nicht 16 Zeilen")
    if len({len(r) for r in rows}) != 1:
        errs.append("unterschiedliche Zeilenbreiten")
    flat = "".join(rows)
    unknown = set(flat) - KNOWN
    if unknown:
        errs.append(f"unbekannte Zeichen: {unknown}")
    if flat.count("S") != 1 or flat.count("E") != 1:
        errs.append("genau ein S und ein E erforderlich")
    if flat.count("*") != 3:
        errs.append(f"3 Sterne erwartet, gefunden {flat.count('*')}")
    if level.get("boss"):
        for ch in "[]R":
            if flat.count(ch) != 1:
                errs.append(f"Bosslevel braucht genau ein '{ch}'")
    pos = {}
    for r, row in enumerate(rows):
        for c, ch in enumerate(row):
            pos.setdefault(ch, []).append((c, r))

    closed = analyse(rows, 2, 3, doors_open=False)
    rc_closed = reach_set(closed, 2)
    has_doors = "D" in pos
    if has_doors:
        for k in pos.get("K", []):
            if k not in rc_closed:
                errs.append(f"Schluessel {k} ohne Tuer-Oeffnung nicht erreichbar")
    opened = analyse(rows, 2, 3, doors_open=True)
    rc = reach_set(opened, 2)
    for key in ("E", "*", "K", "P"):
        for p in pos.get(key, []):
            if p not in rc:
                errs.append(f"'{key}' bei {p} nicht erreichbar (2 Kacheln hoch, Sprung 3)")
    small = reach_set(analyse(rows, 1, 3, doors_open=True), 1)
    for p in pos.get("$", []):
        if p in rc:
            info.append(f"Geheimobjekt {p}: fuer alle erreichbar")
        elif p in small:
            info.append(f"Geheimobjekt {p}: nur fuer Piep (klein)")
        else:
            errs.append(f"Geheimobjekt {p} nicht erreichbar")
    coins = pos.get("o", [])
    missing = [p for p in coins if p not in rc and p not in small]
    if missing:
        info.append(f"{len(missing)} Muenzen evtl. nur mit Spezialfaehigkeit: {missing[:6]}")
    info.append(f"Muenzen: {len(coins)}, Gegner: {sum(len(pos.get(k, [])) for k in 'gjfk')}")
    return errs, info


COLORS = {
    ".": (205, 230, 250), "#": (110, 80, 50), "%": (170, 70, 50), "=": (240, 200, 80),
    "H": (150, 100, 40), "T": (255, 80, 160), "~": (60, 130, 220), "^": (90, 90, 90),
    "x": (190, 100, 80), "D": (60, 60, 160), "S": (0, 200, 0), "E": (0, 120, 0),
    "P": (0, 220, 220), "o": (255, 215, 0), "*": (255, 140, 0), "K": (230, 230, 0),
    "$": (200, 0, 200), "g": (220, 0, 0), "j": (220, 0, 0), "f": (220, 0, 0), "k": (220, 0, 0),
    "R": (120, 0, 0), "[": (0, 0, 0), "]": (0, 0, 0), "M": (255, 160, 60), "-": (255, 210, 160),
    "V": (255, 160, 60), "|": (255, 210, 160),
}


def preview(level, path):
    from PIL import Image, ImageDraw
    rows = level["rows"]
    s = 8
    img = Image.new("RGB", (len(rows[0]) * s, len(rows) * s))
    d = ImageDraw.Draw(img)
    for r, row in enumerate(rows):
        for c, ch in enumerate(row):
            d.rectangle([c * s, r * s, c * s + s - 1, r * s + s - 1], fill=COLORS.get(ch, (255, 0, 255)))
    img.save(path)


def main():
    out = None
    if "--preview" in sys.argv:
        out = sys.argv[sys.argv.index("--preview") + 1]
        os.makedirs(out, exist_ok=True)
    camp = build_levels.CAMPAIGN
    failed = False
    for book in camp["books"]:
        for lid in book["chapters"]:
            lv = load(lid)
            errs, info = check(lv)
            print(f"[{'FEHLER' if errs else 'OK'}] {lid} – {lv['title']}")
            for e in errs:
                print("   ✗", e)
            for i in info:
                print("   ·", i)
            failed |= bool(errs)
            if out:
                preview(lv, os.path.join(out, lid + ".png"))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
