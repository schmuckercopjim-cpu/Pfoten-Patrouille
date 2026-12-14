# 🐾 DIE PFOTEN-PATROUILLE

Ein werbefreies, kinderfreundliches Comic-Jump'n'Run für das iPad – als Web-App, die man wie eine echte App
auf den Home-Bildschirm legen kann. Ohne Tracking, ohne In-App-Käufe, ohne Registrierung, offline spielbar.

▶ **Spielen:** https://schmuckercopjim-cpu.github.io/Pfoten-Patrouille/2d/

Bello (Hund), Mieze (Katze) und Piep (Maus) sind die Pfoten-Patrouille. Sie retten Pfotenhausen vor den
außer Kontrolle geratenen Aufräumrobotern von Professor Zahnrad. Alle Figuren, Grafiken, Texte, Musik und
Geräusche sind eigens für dieses Spiel erstellt.

---

## Als App installieren (iPad)

1. Den Link oben in **Safari** öffnen.
2. Auf **Teilen** ⬆︎ tippen → **„Zum Home-Bildschirm“** → **Hinzufügen**.
3. Ab jetzt startet das Spiel über das Pfoten-Symbol im Vollbild – auch **im Flugmodus**.

Updates werden im Hintergrund geladen. Ist eine neue Version bereit, erscheint im Hauptmenü
„✨ Neue Version installieren“ – sie wird nie mitten in einem Level aktiv.

## Steuerung

| | iPad | Tastatur | Controller |
|---|---|---|---|
| Laufen | ◀ ▶ links unten (Daumen darf gleiten) | ← → / A D | Steuerkreuz / Stick |
| Springen (halten = höher) | grüner Knopf | ↑ / W / Leertaste | A |
| Aktion / Angriff | oranger Knopf | X / J / ↓ | X / R2 |
| Spezialfähigkeit | lila Knopf | C / K / Shift | Y / B / L2 |
| Pause | ❚❚ oben rechts | P / Esc | Menü |

Leitern: Springen halten = hoch, Aktion halten = runter. Im Wasser: Springen = Schwimmzug.

## Figuren

* **Bello** – Doppelsprung, Schnapp-Sprint, *Schnüffeln* zeigt Gegner und Geheimwände
* **Mieze** – hoher Sprung, Wandklettern & Wandsprung, Pfotenhieb, *Rutscher* durch enge Öffnungen
  (frei nach Buch 1, Kapitel 1)
* **Piep** – so klein, dass sie durch Tunnel passt, gleitet, Quiek-Welle, *Käseköder* lenkt Gegner ab
  (frei nach Buch 1, Kapitel 2)

## Inhalt

* Animierte Comic-Einführung (9 Bilder, ca. 1½ Minuten) – beim ersten Start, danach über „GESCHICHTE“
* **Buch 1 – Chaos in der Spielzeugfabrik:** 3 Kapitel, Boss **Robo-Rumpel**
* **Buch 2 – Gewitter über Pfotenhausen:** 2 Kapitel, Boss **Brummbaron**
* Plattformen, Abgründe, bewegliche Plattformen & Aufzüge, Leitern, Trampoline, Wasser, Stacheln,
  Schlüssel & Türen, Geheimwände, versteckte Räume, Checkpoints
* 4 Gegnertypen, 2 Bosse mit je 3 Phasen
* Je Kapitel 3 Sterne, Münzen, eine geheime Pfotenmarke und eine Bestzeit
* Kinderfreundlich: Nach einem Fehler geht es am letzten Checkpoint weiter, Herzen werden aufgefüllt

## Spielstand

Wird automatisch im Browser gespeichert (mit Sicherungskopie). „SPIEL STARTEN“ macht am letzten Checkpoint weiter.
Unter **Einstellungen → 💾 Spielstand sichern** lässt er sich als Datei exportieren und mit
**📂 Spielstand laden** wiederherstellen – empfehlenswert, weil iPadOS Website-Daten selten löschen kann.

## Einstellungen

Musik, Soundeffekte, Steuerungsempfindlichkeit, Knopfgröße, Grafik (SCHARF / SCHNELL für ältere iPads),
FPS-Anzeige, Einführung ansehen, Spielstand sichern / laden / zurücksetzen.

---

## Technik

Reines HTML5 + JavaScript (ES-Module), Canvas 2D, Web Audio, Service Worker. Keine Bibliotheken, kein Build-Schritt.

```
pfoten-patrouille/
  index.html, manifest.webmanifest, sw.js (Offline-Cache)
  css/style.css
  js/main.js        Menüs, Bildschirme, Updates
  js/config.js      Version, Physik, Figurenwerte
  js/data.js        Kampagne + Level (erzeugt von tools/build_levels.py)
  js/art.js         prozedurale Comic-Grafik (Figuren, Gegner, Kacheln, Hintergründe)
  js/intro.js       Comic-Einführung
  js/audio.js       Musik & Effekte (Web Audio)
  js/storage.js     Spielstand
  js/game/          world.js (Level & Kollision), entities.js (Figuren, Gegner, Bosse), game.js (Spiel)
  assets/audio/     selbst synthetisierte Musik & Effekte (AAC)
  assets/icons/     App-Symbol, Startbilder
  assets/art/       optionale Ersatzgrafiken (siehe unten)
  tools/            build_levels.py, validate_levels.py
```

**Neue Level:** In `tools/build_levels.py` ein Level aus 16-zeiligen ASCII-Segmenten bauen, in `LEVELS` und
`CAMPAIGN` eintragen, dann `python3 tools/build_levels.py && python3 tools/validate_levels.py`.
Der Validator prüft, ob Ziel, Sterne, Schlüssel und Geheimnisse erreichbar sind.
Legende: `#` Boden · `%` Block · `=` Plattform · `H` Leiter · `T` Trampolin · `~` Wasser · `^` Stacheln ·
`x` Geheimwand · `D` Tür · `S` Start · `E` Ziel · `P` Checkpoint · `o` Münze · `*` Stern (3 je Level) ·
`K` Schlüssel · `$` Geheimobjekt · `g j f k` Gegner · `M----` / `V` + `|` bewegliche Plattformen ·
`[` `]` `R` Bossarena und Boss.

**Grafiken austauschen:** PNG mit dem Texturschlüssel (z. B. `hero_bello_run_0.png`, `enemy_walker_0_false.png`,
`tile_stadt_block.png`) in `assets/art/` legen und den Schlüssel in `assets/art/overrides.json` eintragen.

**Bei jeder Änderung:** `VERSION` in `js/config.js` **und** `sw.js` erhöhen, neue Dateien in `sw.js` → `FILES` eintragen.

Lokal testen: `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.
