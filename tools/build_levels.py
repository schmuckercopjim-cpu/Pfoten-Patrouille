#!/usr/bin/env python3
"""Erzeugt js/data.js (Kampagne + Level) aus ASCII-Segmenten.

Jedes Segment hat genau 16 Zeilen. Segmente werden horizontal aneinandergehaengt.
Legende siehe README.md (Abschnitt "Neue Level hinzufuegen").

Aufruf:  python3 tools/build_levels.py   (danach: python3 tools/validate_levels.py)
"""
import json
import os

ROWS = 16
OUT = os.path.join(os.path.dirname(__file__), "..", "js", "data.js")


def seg(spec: dict, width: int, fill: str = "."):
    """spec: {zeilenindex: zeichenkette}; fehlende Zeilen werden mit 'fill' aufgefuellt."""
    rows = []
    for r in range(ROWS):
        s = spec.get(r, fill * width)
        if len(s) != width:
            raise ValueError(f"Zeile {r} hat Breite {len(s)} statt {width}: {s!r}")
        rows.append(s)
    return rows


def join(*segments):
    return ["".join(seg[r] for seg in segments) for r in range(ROWS)]


G = "#"
C = "%"

# ---------------------------------------------------------------- Buch 1, Kapitel 1
b1k1 = join(
    seg({9: "............o*o.....",
         11: "...........=====....",
         13: ".S....o.o.o.........",
         14: G * 20, 15: G * 20}, 20),
    seg({7: ".............*......",
         9: "............===.....",
         11: "......o.o.o.........",
         12: ".....%%%%%%%........",
         13: "..g..%%%%%%%....g...",
         14: G * 20, 15: G * 20}, 20),
    seg({4: "..........o.*.o.......",
         6: ".........======.......",
         13: ".....T........P.......",
         14: "######...#############",
         15: "######...#############"}, 22),
    seg({**{r: "....................%..." for r in range(0, 11)},
         6: "...........K........%...",
         8: ".........H===.......%...",
         9: ".........H..........%...",
         10: ".........H..........%...",
         11: ".........H..........D...",
         12: ".........H..........D...",
         13: "...j.....H.......g..D..o",
         14: G * 24, 15: G * 24}, 24),
    seg({11: "..............%%%%%%%%%%",
         10: "...............o.o.o....",
         12: "..............x........%",
         13: "....^^^.....%.x..o.$.o.%",
         14: G * 24, 15: G * 24}, 24),
    seg({12: "...........o.o......",
         13: "..g...........E.....",
         14: G * 20, 15: G * 20}, 20),
)

# ---------------------------------------------------------------- Buch 1, Kapitel 2
roof = C
b1k2 = join(
    seg({11: "..........o.o.o.....",
         13: ".S..................",
         14: roof * 20, 15: roof * 20}, 20),
    seg({9: "............f...........",
         10: ".........o..*..o........",
         12: ".M------------------....",
         14: "......................%%",
         15: "......................%%"}, 24),
    seg({4: "............*.........",
         6: "..........o.o.o.......",
         **{r: ".......H%%%%%%%%%%...." for r in range(8, 13)},
         13: "...g...H%%%%%%%%%%....",
         14: roof * 22, 15: roof * 22}, 22),
    seg({3: "...........o.o.o....",
         5: ".....V..............",
         **{r: ".....|..%%%%%%%%%%%%" for r in range(6, 13)},
         13: ".P...|..%%%%%%%%%%%%",
         14: roof * 20, 15: roof * 20}, 20),
    seg({3: "......f.........f.......",
         4: "...o.o.......o.o.....*..",
         **{r: "%%%%%%%...%%%%%%%...%%%%" for r in range(5, 16)}}, 24),
    seg({**{r: "%%%%%%" + "." * 20 for r in range(5, 8)},
         **{r: "%%%%%%%%%" + "." * 17 for r in range(8, 10)},
         10: "%" * 12 + "." * 14,
         11: "%%%..$......" + "." * 14,
         12: "%" * 14 + "." * 12,
         13: "%" * 14 + ".......g..E.",
         14: roof * 26, 15: roof * 26}, 26),
)

# ---------------------------------------------------------------- Buch 1, Kapitel 3 (Boss)
b1k3 = join(
    seg({0: C * 20,
         11: ".........===..%%%%%.",
         9: ".........ooo........",
         12: "..............x..$%.",
         13: ".S....o.o.....x...%.",
         14: G * 20, 15: G * 20}, 20),
    seg({0: C * 24,
         9: "......o.o.o.o...........",
         11: "..%~~~~~~~~~~~~~~~%.....",
         12: "..%~~o~~o~~o~~*~~~%.....",
         13: "%.%~~~~~~~~~~~~~~~%..g..",
         14: "###~~~~~~~~~~~~~~~######",
         15: G * 24}, 24),
    seg({0: C * 24,
         **{r: ".....................%.." for r in range(1, 11)},
         3: "......K.*............%..",
         5: "....H====............%..",
         **{r: "....H................%.." for r in range(6, 11)},
         10: "....H.....o.o........%..",
         11: "....H................D..",
         12: "....H................D..",
         13: ".P..H.....k......j...D..",
         14: G * 24, 15: G * 24}, 24),
    seg({0: C * 24,
         10: "........o.*.o...........",
         12: "...M" + "-" * 15 + ".....",
         14: "##" + "^" * 19 + "###",
         15: G * 24}, 24),
    seg({0: C * 34,
         11: "......=====..............=====....",
         13: "..[.....................R.....]..E",
         14: G * 34, 15: G * 34}, 34),
)

# ---------------------------------------------------------------- Buch 2, Kapitel 1
b2k1 = join(
    seg({0: C * 22, 1: C * 22,
         11: "...........o.o........",
         13: ".S.......%%%%...g.....",
         14: G * 22, 15: G * 22}, 22),
    seg({0: C * 26, 1: C * 26,
         11: "..........o..o..o.........",
         12: "..j.......................",
         13: "####~~~~~~~~~~~~~~~~~~####",
         14: "####~~~o~~~~~o~~~~~~*~####",
         15: G * 26}, 26),
    seg({0: C * 28, 1: C * 28,
         **{r: "....................%......." for r in range(2, 10)},
         3: "......K.............%.......",
         5: "............*.......%.......",
         4: "....=====...........%.......",
         7: "..........====......%.......",
         9: "...............f....%.......",
         10: ".....====...........D.......",
         11: "....................D.......",
         12: ".P..................D....k..",
         13: G * 28, 14: G * 28, 15: G * 28}, 28),
    seg({0: C * 24, 1: C * 24,
         9: "..........o.*.o.........",
         11: "........=======.........",
         12: ".P....g............g....",
         13: "###.####################",
         14: "###.......$.....########",
         15: G * 24}, 24),
    seg({0: C * 26, 1: C * 26,
         5: "..................o.o.E...",
         6: "................%%%%%%%%%%",
         12: "....k........T...g........",
         13: G * 26, 14: G * 26, 15: G * 26}, 26),
)

# ---------------------------------------------------------------- Buch 2, Kapitel 2 (Boss)
b2k2 = join(
    seg({9: "...........ooo......",
         11: "...........===.%%%%.",
         12: "...............x.$%.",
         13: ".S....g........x..%.",
         14: G * 20, 15: G * 20}, 20),
    seg({3: "...............o.*.o....",
         4: ".........V..............",
         **{r: ".........|..%%%%%%%%%%%%" for r in range(5, 13)},
         13: "...P.....|..%%%%%%%%%%%%",
         14: G * 24, 15: G * 24}, 24),
    seg({2: "......f..........f........",
         3: "..o.o......*........o.o...",
         4: "....................P.....",
         **{r: "%%%%%...%%%%%%...%%%%%%%%%" for r in range(5, 16)}}, 26),
    seg({3: "..*.....................",
         **{r: "%%%%" + "." * 20 for r in range(5, 7)},
         **{r: "%" * 7 + "." * 17 for r in range(7, 9)},
         **{r: "%" * 10 + "." * 14 for r in range(9, 11)},
         **{r: "%" * 13 + "." * 11 for r in range(11, 13)},
         13: "%" * 13 + "......g....",
         14: G * 24, 15: G * 24}, 24),
    seg({11: "......=====..............=====......",
         13: "..[.....................R......]..E.",
         14: G * 36, 15: G * 36}, 36),
)

LEVELS = [
    dict(id="b1k1", book="buch1", chapter=1,
         title="Spinnenbot-Alarm am Stadtplatz",
         intro="Die Spinnenbots aus Professor Zahnrads Fabrik sammeln am Stadtplatz von Klosterneuburg alles ein, was nicht festgeschraubt ist – sogar die Eiswaffeln!",
         summary="Bello folgt der Ölspur durch die Gassen unterhalb des Stifts. Er lernt springen, Trampoline und Schlüssel kennen und findet heraus, wohin die Roboter ihre Beute bringen.",
         characters=["bello", "mieze", "piep"], villains=["Spinnenbot", "Hüpffrosch"],
         theme="stadt", music="musik_level_a",
         mechanic="Trampoline, Leitern, Schlüssel und verschlossene Türen",
         secretHint="Manche Hauswände sind gar keine Wände …",
         outro="Die Spur führt hinauf auf die Dächer beim Rathausplatz! Mieze, die schnellste Katze Klosterneuburgs, schließt sich der Patrouille an.",
         parTime=90, unlocksHero="mieze", boss=None, rows=b1k1),
    dict(id="b1k2", book="buch1", chapter=2,
         title="Über den Dächern am Rathausplatz",
         intro="Robo-Wespen schwirren im Abendlicht über die Dächer – direkt unter den Kuppeln des Stifts.",
         summary="Mit beweglichen Plattformen, Leitern und einem Aufzug geht es über die Dächer bis zum Lagerhaus an der Donau.",
         characters=["bello", "mieze", "piep"], villains=["Robo-Wespe", "Spinnenbot"],
         theme="dach", music="musik_level_b",
         mechanic="Bewegliche Plattformen und ein Dach-Aufzug",
         secretHint="Ein Geheimtunnel – nur für ganz kleine Helden wie Piep.",
         outro="Im Lagerhaus an der Donau wartet Piep, die mutigste Ratte der Stadt. Zusammen schleichen sich die drei in die Spielzeugfabrik in der Au.",
         parTime=110, unlocksHero="piep", boss=None, rows=b1k2),
    dict(id="b1k3", book="buch1", chapter=3,
         title="Die Spielzeugfabrik in der Au",
         intro="In einer alten Halle in den Donau-Auen steht Robo-Rumpel, der größte Aufräumroboter, den Professor Zahnrad je gebaut hat.",
         summary="Durch Kühlwasserbecken, an Kanonenbots vorbei und über ein Stachelband geht es zur Fertigungshalle – und zum großen Kampf gegen Robo-Rumpel.",
         characters=["bello", "mieze", "piep"], villains=["Robo-Rumpel", "Kanonenbot", "Professor Zahnrad"],
         theme="fabrik", music="musik_level_b",
         mechanic="Schwimmen, Kanonenbots und ein Bosskampf in drei Phasen",
         secretHint="Lass Robo-Rumpel gegen die Wand rennen – dann ist sein Kopf ungeschützt!",
         outro="Robo-Rumpel ist besiegt! Doch Professor Zahnrad flieht in seiner brummenden Bienenmaschine Richtung Kierlingbach: „Das war noch nicht alles!“",
         parTime=150, unlocksHero=None, boss="roborumpel", rows=b1k3),
    dict(id="b2k1", book="buch2", chapter=1,
         title="Kuddelmuddel am Kierlingbach",
         intro="Ein Gewitter zieht auf. Professor Zahnrad versteckt sich unter den Brücken am Kierlingbach.",
         summary="Die Patrouille schwimmt durch den Bach, sucht einen Schlüssel im Schacht und folgt dem Brummen bis zum Weg auf den Leopoldsberg.",
         characters=["bello", "mieze", "piep"], villains=["Hüpffrosch", "Robo-Wespe", "Kanonenbot"],
         theme="kanal", music="musik_level_a",
         mechanic="Kanäle durchschwimmen und enge Tunnel",
         secretHint="Unter dem Boden ist ein Tunnel, der genau so hoch ist wie eine Ratte.",
         outro="Über dem Bach ragt der Leopoldsberg in den Gewitterhimmel. Oben summt etwas sehr Großes …",
         parTime=130, unlocksHero=None, boss=None, rows=b2k1),
    dict(id="b2k2", book="buch2", chapter=2,
         title="Sturm auf dem Leopoldsberg",
         intro="Auf dem Leopoldsberg hat sich Professor Zahnrad in den Brummbaron verwandelt – eine riesige Bienenmaschine mit Zylinder.",
         summary="Über Aufzüge und Burgmauern geht es durch das Gewitter nach oben – mit Blick auf Donau und Stadt – und dann in die Arena des Brummbarons.",
         characters=["bello", "mieze", "piep"], villains=["Brummbaron", "Robo-Wespe"],
         theme="gewitter", music="musik_level_b",
         mechanic="Aufzüge, Sturm-Propellerbots und ein fliegender Boss",
         secretHint="Wenn der Brummbaron im Sturzflug landet, steckt er kurz fest.",
         outro="Der Brummbaron ist gelandet – für immer! Professor Zahnrad verspricht, nur noch nette Spielzeuge zu bauen. Ganz Klosterneuburg feiert seine Pfoten-Patrouille vor dem Stift!",
         parTime=170, unlocksHero=None, boss="brummbaron", rows=b2k2),
]

CAMPAIGN = {
    "title": "Die Pfoten-Patrouille",
    "books": [
        {"id": "buch1", "title": "Buch 1", "subtitle": "Chaos in Klosterneuburg",
         "color": "#E8503A", "chapters": ["b1k1", "b1k2", "b1k3"]},
        {"id": "buch2", "title": "Buch 2", "subtitle": "Gewitter über dem Leopoldsberg",
         "color": "#3A7BE8", "chapters": ["b2k1", "b2k2"]},
    ],
}


def main():
    levels = {}
    for lv in LEVELS:
        widths = {len(r) for r in lv["rows"]}
        assert len(widths) == 1 and len(lv["rows"]) == ROWS, lv["id"]
        levels[lv["id"]] = lv
        print(f"{lv['id']}: {widths.pop()} x {len(lv['rows'])}")
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("// Automatisch erzeugt von tools/build_levels.py – nicht von Hand bearbeiten.\n")
        f.write("export const CAMPAIGN = " + json.dumps(CAMPAIGN, ensure_ascii=False, indent=1) + ";\n\n")
        f.write("export const LEVELS = " + json.dumps(levels, ensure_ascii=False, indent=1) + ";\n")


if __name__ == "__main__":
    main()
