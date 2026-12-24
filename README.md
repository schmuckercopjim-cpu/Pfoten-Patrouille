# 🐾 DIE PFOTEN-PATROUILLE 3D

Ein werbefreies, kinderfreundliches 3D-Jump'n'Run (2.5D) für das iPad, das in **Klosterneuburg bei Wien** spielt – als Web-App, die man wie eine echte App
auf den Home-Bildschirm legen kann. Ohne Tracking, ohne In-App-Käufe, ohne Registrierung, offline spielbar.

▶ **Spielen:** https://schmuckercopjim-cpu.github.io/Pfoten-Patrouille/

Bello (Hund), Mieze (Katze) und Piep (Ratte) sind die Pfoten-Patrouille. Sie retten Klosterneuburg vor den
außer Kontrolle geratenen Aufräumrobotern von Professor Zahnrad – vom Stadtplatz über die Dächer am
Rathausplatz, eine Fabrikhalle in der Au und den Kierlingbach bis hinauf auf den Leopoldsberg.
Im Hintergrund: das Stift mit Kaiserkrone- und Erzherzogshut-Kuppel, die Stiftskirche, Donau, Weingärten
und der Kahlenberg. Die Figuren und vieles mehr sind frei lizenzierte (CC0) 3D-Modelle – siehe **CREDITS.md**.
Die 2D-Comic-Version liegt im Ordner `2d/` (https://schmuckercopjim-cpu.github.io/Pfoten-Patrouille/2d/).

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
* **Buch 1 – Chaos in Klosterneuburg:** Stadtplatz, Dächer am Rathausplatz, Spielzeugfabrik in der Au – Boss **Robo-Rumpel**
* **Buch 2 – Gewitter über dem Leopoldsberg:** Kierlingbach, Leopoldsberg – Boss **Brummbaron**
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

Musik, Soundeffekte, Steuerungsempfindlichkeit, Knopfgröße, Grafik (SCHARF mit Schatten / SCHNELL ohne Schatten – bei Ruckeln auf dem iPad 6 wählen),
FPS-Anzeige, Einführung ansehen, Spielstand sichern / laden / zurücksetzen.

---

## Technik

HTML5 + JavaScript (ES-Module), **three.js** (WebGL 2) für die 3D-Welt, Canvas 2D für Anzeige und Knöpfe, Web Audio, Service Worker. Alles liegt lokal im Ordner – kein Build-Schritt, keine Internetverbindung nötig. Braucht iPadOS 15 oder neuer.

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
  js/game/          world.js (Level & Kollision), entities.js (Figuren, Gegner, Bosse), game.js (Spiellogik)
  js/game3d/        game3d.js (3D-Spiel), world3d.js (3D-Welt), landmarks.js (Klosterneuburg), textures.js
  js/assets3d.js    Laden der 3D-Modelle, Animationen, 3D-Porträts für Menüs
  js/three/         three.js (MIT)
  assets/models/    3D-Modelle (CC0)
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

## Neu in 2.1
- **Mehrere Spieler:** Beim Start „Wer spielt?“ – jeder Spieler hat eigenen Fortschritt.
- **Weiterspielen:** Das Spiel speichert alle 4 Sekunden und beim Schließen der App die genaue Position; im Menü „▶ Weiterspielen“.
- **Schauplätze in Klosterneuburg:** Stadtplatz & Niedermarkt, Rathausplatz, Happyland in der Au, Kierling & Kierlingbach, Leopoldsberg – der Ort wird beim Levelstart angezeigt.
- **Freischaltung:** Mieze ab 5 Sternen, Piep ab 9 Sternen plus 1 geheimer Pfotenmarke.
- **Schnellerer Start:** Nur die drei Helden werden vorab geladen, der Rest im Hintergrund.

## Neu in 2.2 – Stadt erkunden
- **Freies 3D-Klosterneuburg** (Menü → „Stadt erkunden“): Stadtplatz mit Pestsäule, Niedermarkt, Rathausplatz mit Rathaus, Stift Klosterneuburg, Bahnhof Klosterneuburg-Kierling, Happyland, Kierling mit Sebastianisäule, Kierlingbach, Donauufer, Weinberge; Straßenschilder (Wiener Straße, Kierlinger Straße, Hundskehle …). Der Stadtplan ist nach Augenmaß nachgebaut, nicht vermessen.
- **Leben in der Stadt:** Fußgänger, Radfahrer, Motorräder, Autos, ein Bus, ein Regionalzug mit Halt am Bahnhof und ein Schiff auf der Donau. Autos bremsen für die Figur.
- **Echte Tageszeit:** Sonnenstand nach der Uhr des iPads; abends und nachts brennen Straßenlaternen, Fenster und Autoscheinwerfer.
- **Jahreszeiten:** Im Winter liegt Schnee, es schneit, und die Leute tragen dunkle Mäntel, Mützen und Schals; im Herbst färben sich die Blätter. Uhrzeit und Jahreszeit lassen sich rechts oben antippen und umschalten.
- **Aufgabe:** 12 goldene Pfotenmarken finden; der Fortschritt wird pro Spieler gespeichert.
- **Helden neu:** Bello, Mieze und Piep gehen jetzt aufrecht – als Tiere mit Fell, Pfoten und Schwanz, in Patrouillen-Westen.
- Steuerung: links ziehen = laufen (weit ziehen = rennen), rechts wischen = umschauen, grün = springen, orange = bellen/miauen/piepsen.

## Neu in 2.3 – echter Stadtplan
- „Stadt erkunden“ verwendet jetzt **OpenStreetMap-Daten** des Ausschnitts rund um Stift und Rathausplatz (ca. 1,25 × 0,7 km): alle Straßen, Gassen, Stiegen, Plätze, 647 Gebäude-Grundrisse mit Stockwerken und Dachformen, Parks, Mauern, Zäune, Bahnstrecke, Kierlingbach, Säulen und Brunnen an ihren echten Orten.
- Fassaden: maßstäbliche Fensterachsen (Altstadt mit Faschen und Gesimsen, moderne Häuser, Kirchenfenster), nachts beleuchtete Fenster.
- Stiftskirche mit ihren Türmen laut OSM-Höhenangaben; Kuppel mit Kaiserkrone am Kaisertrakt.
- Das Gelände (Stiftsterrasse, Abhang zur Unterstadt) ist nachmodelliert, da OSM keine Höhen enthält.
- Daten neu erzeugen: `python3 tools/osm_to_city.py tools/klosterneuburg.osm assets/city/klosterneuburg.json`

## Neu in 2.4
- Bäume, Büsche und Blumen als echte 3D-Modelle (CC0) mit Jahreszeiten-Varianten; Alleebäume, mehr Grün in Parks; nahe Bäume detailliert, ferne einfach (Detailstufen).
- Plätze mit Bänken, Mistkübeln, Büschen; im Advent Christkindlmarkt und beleuchteter Christbaum am Rathausplatz; Pavillon im Aupark.
- Bis zu 260 parkende Autos am Straßenrand und auf Parkplätzen, mehr Verkehr (Autos, Bus, Räder, Motorräder) und mehr Fußgänger.
- Man läuft nicht mehr durch Personen, Autos, Mauern, Zäune und Hecken.
- Stift Klosterneuburg mit barocker Fassade (Lisenen, Fenster mit Giebel-Verdachung, gequaderter Sockel, hohe Geschoße) und Walmdächern; verwinkelte Altstadthäuser bekommen ebenfalls Steildächer.

## Neu in 2.5
- Kein Hängenbleiben mehr an Autos: aus einem Auto/einer Person heraus darf man sich immer bewegen.
- Brücken über den Kierlingbach überall dort, wo Straßen und Wege ihn queren (Tragwerk + Brüstung); Straßen tauchen nicht mehr in den Bachgraben.
- Neue Hundskehlbrücke von der Albrechtsbergergasse (Stiftsseite) zur Ortnergasse; die Hundskehle verläuft darunter als Hohlweg mit Stützmauern.
- Im Winter sind Straßen, Gehsteige und Plätze geräumt (kein Schnee).
- Mehr Passanten (60 unterwegs + Gruppen auf den Plätzen), Parkbänke entlang der Parkwege, dichter belegte Parkplätze (bis 340 parkende Autos).
- Fahrräder an Radständern und Skateboards auf den Plätzen: hingehen, blauen Knopf (🚲/🛹) tippen → aufsteigen, nochmal tippen → absteigen. Tastatur: F.

## 2.5.1 – Hundskehle nach Foto
- Die Hundskehle beginnt am Rathausplatz als Rampe in einen Hohlweg mit Natursteinmauern und schwarzem Eisengeländer und führt unter einer steinernen Bogenbrücke (Johannesbrücke) durch; über die Brücke geht es von der Ortnergasse zur Albrechtsbergergasse. Grüne Laternen an der Brücke.
- Rathausplatz, Stadtplatz, Stiftsplatz und Niedermarkt mit Kopfsteinpflaster.
- Feines 1-m-Gelände rund um den Hohlweg.

## 2.5.2 – Hundskehle (Fotos aus dem Hohlweg)
- Bogenpflaster (Fächer aus Granitwürfeln), schmaler Gehsteig mit Randstein.
- Mauern unten aus Bruchstein, auf der Seite der Ortnergasse darüber hoher grauer Putz mit Geländer; Brücke grau verputzt mit Ziegel-Widerlagern und Medaillon.
- Stiege entlang der hohen Mauer hinauf (begehbar), grüne Wandlaternen, Steinfigur an der Albrechtsbergergasse; keine parkenden Autos im Hohlweg.

## Neu in 2.6
- In der ganzen Stadt stehen vereinzelt Fahrräder, Dreiräder, Scooter und Skateboards (plus Radständer an den Plätzen) – alle fahrbar (blauer Knopf / Taste F).
- Beim Fahren tragen die Helden automatisch Helm sowie Knie- und Ellbogenschoner; auch die Radfahrer in der Stadt fahren mit Helm.

## Neu in 2.7
- **Figuren anpassen** (Hauptmenü): Uniform oder Weste, Jacken- und Leuchtstreifen-Farbe, Fellfarbe, Dienstmütze, Sonnenbrille, Schal – je Spieler gespeichert, gilt im Jump'n'Run, in der Stadt und in den Menüs.
- Volle Pfoten-Patrouille-Uniform: Jacke mit Leuchtstreifen, Hose, Gürtel, Schulterklappen, goldenes Pfoten-Abzeichen, Dienstmütze (beim Fahren durch den Helm ersetzt).
- Stadt: deutlich mehr Straßenbeleuchtung (auch an Fußwegen), 10 echte Lichter um die Figur; ~440 blaue Hausnummern-Tafeln aus den OSM-Adressen; 80 Fußgänger auf den Gehsteigen; streunende Hunde und Katzen (Katzen laufen weg, Hunde kommen schnuppern); Stift mit weniger, größeren Fenstern.

## Neu in 2.8 – mehr echte Details aus OpenStreetMap
- Fahrbahnbelag laut OSM (Asphalt, Kopfstein/Pflaster, Pflastersteine, Schotter); Gehsteigkanten nur, wo es laut OSM Gehsteige gibt.
- 33 Schutzwege (Zebrastreifen) an ihren echten Stellen; Ampeln mit echtem Phasenwechsel (grün/gelb/rot) – Autos halten bei Rot.
- An echten Positionen: Straßenlaternen, Radabstellanlagen (mit fahrbaren Rädern), Bänke, Mistkübel, Bushaltestellen (gelbes „H“-Schild mit Haltestellenname), Hydranten, Poller, Trinkbrunnen, Litfaßsäulen, Postkästen, Telefonzellen, Picknicktische, Altstoffsammelstellen, Stopp- und Vorrangschilder.
- Parklücken-Markierungen bei parkenden Autos (Kurzparkzone in der Innenstadt blau).
## Neu in 2.9 – Öffis, Taxis, Supermarkt
- Busse nach den echten VOR-Linien aus OpenStreetMap: Stadtbus Klosterneuburg 1, 2, 3 und Regionalbusse 400, 402, 403 – jeweils auf ihrem echten Linienweg mit ihren echten Haltestellen und Zielanzeige. Fahrzeuge sind eigene, neutrale Niederflurbusse (ohne Firmenlogos).
- Fahrpläne im regelmäßigen Takt (im Spiel verkürzt: Stadtbus ~2,5 min, Regionalbus 3–5 min). Abfahrtstafeln an den Haltestellen zeigen die nächsten Busse live an.
- Busbahnhof Kierling Bahnhof / Niedermarkt mit Bussteigen und Taxistandplatz (laut OSM); Taxis warten am Stand und fahren im Verkehr mit.
- S40 als Doppelstock-Wendezug (weiß/rot, ohne Logos): hält am Bahnhof Klosterneuburg-Kierling und fährt abwechselnd Richtung Klosterneuburg-Weidling/Wien und Richtung Kritzendorf/Tulln. Bahnsteig mit Dach und Abfahrtstafel.
- Mitfahren: an der Haltestelle 🚌/🚆 „Einsteigen“, bei jedem Halt „Aussteigen“ (Taste B). Weidling liegt außerhalb des Stadtplans – der Zug kehrt dort um und bringt dich zurück nach Kierling.
- Taxi: am Taxistand 🚕 antippen (Taste T) und Ziel wählen.
- Begehbarer Lebensmittelmarkt am Standort aus OSM (Niedermarkt-Nähe): Schaufensterfront, Regalgänge, Kühlregale, Feinkost-Theke, Kassen, Einkaufswagen, Kundschaft. Neutrales Schild ohne Markenlogo.
- Realistischere Autos: Kleinwagen, Limousine, Kombi, SUV, Kastenwagen nach echten Seitenprofilen (mit Radausschnitten, Scheiben, Spiegeln, Kennzeichen).


## 2.9.1 – Wiener Straße
- Wiener Straße vom Kreisverkehr bis zum Niedermarkt ist jetzt eben (das grobe Höhenraster hatte dort einen Hügel erzeugt).
- Mauer zum Stift entlang der Wiener Straße auf 1,4 m Höhe begrenzt.
- Straßenlaternen nur noch am Fahrbahnrand: keine Laternen mehr auf Fahrbahnen oder auf der Mittelinsel von Kreisverkehren.
## 2.9.3 – Klänge & Musik, Hundskehle-Durchfahrt
- Klangkulisse live erzeugt (Web Audio, keine Dateien): Motoren der nahen Autos, Busse und Mopeds mit Richtung, ferner Stadtverkehr, Bus-Türen und Haltewunsch-Gong, S-Bahn (Rollgeräusch, Schienenstöße, Bremsen, Bahnsteig-Gong), Vögel (nicht im Winter, im Frühling mehr), Wind, Kierlingbach, Ampel-Tackern für Fußgänger, Stimmengewirr bei Leuten, Supermarkt (Kühlregale, Kassenpiepser), Glocken des Stifts zur vollen Stunde.
- Durchsagen im Bus („Nächste Haltestelle …“) und am Bahnhof mit der deutschen Systemstimme des Geräts.
- Eigene Stadtmusik, die sich anpasst: tagsüber locker (F-Dur, 96 bpm), abends/nachts ruhig, im Winter mit Glitzer-Glöckchen; im Bus/Zug und im Supermarkt gedämpft.
- Hundskehle: Unter der Bogenbrücke kann man jetzt durchgehen und durchfahren (das Brückengeländer blockierte fälschlich auch unten).

## 2.9.4 – Hundskehle neu, Radfahren, Passanten, Kierlingbach
- Hundskehle neu aufgebaut: andere Straßenflächen (z. B. Rathausplatz) ragen nicht mehr als „Deckel“ oder Wand in den Hohlweg – die Durchfahrt unter der Bogenbrücke ist von beiden Seiten offen. Der Stadtbus fährt unten im Hohlweg durch den Bogen.
- Fahrrad und Dreirad passend zur Figurengröße gebaut; die Figur sitzt aufrecht im Sattel, Füße auf den Pedalen, Hände am Lenker (Beine und Arme per Gelenk-Berechnung), Kurbel dreht mit, Trittfrequenz passt zum Tempo, in Kurven legt man sich mit hinein.
- Passanten gehen natürlicher: Becken und Oberkörper drehen mit, Knie federn, Füße rollen ab, Arme schwingen locker – jede Person mit eigenem Gang.
- Kierlingbach: Wege am Ufer liegen jetzt auf der Böschung statt in der Luft; Brücken nur bei echten Querungen; Brückengeländer stehen nicht mehr quer im Weg; über Wasserflächen auf Wegen/Brücken kommt man durch.

## 2.9.5 – Johannesbrücke & Fassaden
- Brücke über die Hundskehle an die echte Stelle der Johannesbrücke (OSM) verlegt: von der Albrechtsbergergasse / Hohenstauffenplatz direkt in die Ortnergasse, nicht mehr an einem Haus. Bogen breiter (schräge Querung), Durchfahrt unten bleibt frei.
- Fassaden: überall ein 0,9-m-Sockel, Fenster erst darüber; Eingangstüren beginnen am Boden. Geschoße zählen ab dem Gelände an jeder Hauswand – keine Fenster mehr im oder aus dem Boden, auch an Hanglagen.

## 2.9.7 – Goldene Motorräder
- 7 goldene Motorräder stehen an markanten Plätzen (Rathausplatz, Niedermarkt, Stadtplatz, Aupark, Bahnhof, Happyland, Stiftsplatz) und können benutzt werden: bis 20 m/s (rund 70 km/h) mit der Rennen-Taste, Helm automatisch, Figur in sportlicher Sitzhaltung mit Füßen auf den Rasten, legt sich in die Kurven, eigener Motorsound.
- Im Verkehr fahren zusätzlich goldene Motorräder mit.
- Schnelle Fahrten werden in kleinen Schritten berechnet, damit man nicht durch Mauern rutscht. Restliche Stadträder ebenfalls im neuen Modell.

## 2.9.8 – Polizeiflugzeug
- Kleines Patrouillen-Flugzeug (eigenes Design: weiß-blau, gelbe Streifen, Pfoten-Abzeichen, blinkendes Blaulicht, drehender Propeller) steht am Niedermarkt.
- Einsteigen mit dem Fahr-Knopf; beim Losfahren hebt es ab und fliegt frei durch die Stadt in 1,5 m bis 3 m Höhe (Sprung-Taste wechselt die Flughöhe: 2,2 m → 3 m → 1,5 m). Über Autos, Leute, Bänke und niedrige Mauern fliegt man drüber, Häuser und Laternen bleiben Hindernisse.
- Zum Landen langsamer werden – erst am Boden kann man aussteigen. Eigenes Motorgeräusch, Flugzeug legt sich in die Kurven.

## 2.9.9 – Düsenantrieb
- Im Flugzeug gibt es einen 🔥-Knopf (Taste J): Düsenantrieb an/aus. Mit Düse fliegt das Flugzeug gut doppelt so schnell (bis ca. 30 m/s), aus den zwei Düsen kommen blaue Flammen, das Motorgeräusch wird höher.
- Das Blaulicht am Leitwerk blinkt nur, solange der Düsenantrieb an ist.

## 2.10.0 – Freies Fliegen in 3D
- Flugzeug-Steuerung: grüner Knopf = GAS (gedrückt halten, Leertaste), Joystick hoch/runter = Nase hoch/runter (ganze Loopings möglich), links/rechts = rollen (Pirouetten) mit Kurvenflug; ohne Eingabe richtet sich das Flugzeug langsam gerade auf. Am Boden rollen und lenken, ab etwa 32 km/h mit Joystick hoch abheben. Bis 220 m hoch.
- 🔥-Knopf: einmal = Düsenjet (grau, größer, gepfeilte Flügel, Glaskuppel, Doppelleitwerk, Blaulicht, doppelt so schnell); zweimal schnell = Nachbrenner (nochmal doppelt so schnell, riesiger feuriger Strahl mit Glühen); beim Nachbrenner zweimal schnell = zurück zur weißen Propellermaschine.
- Propellermaschine neu modelliert: runder Rumpf, abgerundete Flügel und Leitwerk, Radverkleidungen, gewölbte Windschutzscheibe.
- Hindernisse (Häuser, Bäume, Laternen) bremsen und drehen das Flugzeug ab; harte Landungen bremsen. Aussteigen erst nach Landung und Stillstand. Verfolgerkamera dreht bei Loopings mit.

## 2.10.1 – Einfacher fliegen, Höhenmesser, Dachlandung
- Joystick loslassen: das Flugzeug kehrt automatisch in die Waagrechte zurück (auch aus Looping oder Rückenlage); sanftere Ruder.
- Höhenmesser links im Bild (Meter über Grund, Skala 0–200 m, Anzeige „am Boden“ / „auf Dach“).
- Landen auf Gebäuden: auf Dächern aufsetzen, aussteigen und auf dem Dach herumlaufen.
- Fehler behoben: die Steinfigur an der Johannesbrücke stand versehentlich 255 m hoch in der Kartenmitte (der „riesige Turm mit der Kugel“).

## 2.11.0 – Cabrio & Buggy, Busse, Passanten, Hundskehle
- Neu: Cabrios und Geländebuggys (eigene Entwürfe) auf den Parkplätzen, Buggys auch auf großen Wiesen. Die Figur steigt ein, sitzt am Lenkrad, Räder drehen und lenken mit. Cabrio auf Straßen schnell, im Gelände langsam; Buggy fährt quer über Wiesen und Parks (holpert dabei).
- Busse: jede Linie fährt nur noch alle 4 Minuten. Busse überholen Busse, die an einer anderen Haltestelle stehen; Knoten lösen sich schneller; Autos warten nicht mehr auf entgegenkommende Busse. Getestet: 20 Minuten Simulation, kein Bus bleibt in der Hundskehle hängen (Durchfahrt 11–15 s).
- Passanten: Knie beugen jetzt anatomisch richtig nach vorne; sitzende Radfahrer/Fahrer mit Oberschenkeln nach vorne.
- Hundskehle: Mauern und Bogen mit Quadersteinen in echtem Maßstab (keine verzerrten Schlieren mehr), Efeu an den Mauern, zusätzliche Wandlaternen.

## 2.11.1 – Rundere Straßen, Straßen vor Wegen
- Straßenverläufe gerundet (Kurven geglättet statt eckiger Knicke), Kreuzungen schließen weiter an.
- Fuß- und Radwege enden sauber am Fahrbahnrand: die Straße hat beim Zeichnen Vorrang, keine Wegflächen mehr über der Fahrbahn.
- Mehr Details auf den Fahrbahnen: Kanaldeckel und Regenabläufe.

## 2.12.0 – Klettern
- Vor einer Mauer oder Hauswand bis 2,5 m: grüner Knopf = drüberkraxeln (bzw. aufs niedrige Dach). Über dem Knopf erscheint „Kraxeln!“.
- Höher: der blaue Knopf wird zur 🪜 Leiter (bis 9 m) bzw. zum 🪝 Wurfhaken mit Seil (höher) und zeigt die Höhe an. Die Figur klettert hinauf und steht danach auf dem Dach bzw. hinter der Mauer.

## 2.12.1 – Räder auf dem Boden, natürliche Sitzhaltung
- Fahrrad, Dreirad, Motorrad, Cabrio und Buggy der Spielfigur: Boden unter Vorder- und Hinterrad wird gemessen, das Fahrzeug liegt darauf auf und neigt sich mit der Steigung – kein Einsinken mehr in Straße oder Gelände.
- Rad- und Motorradfahrer im Verkehr: Becken sitzt auf dem Sattel, Oberkörper leicht vorgebeugt, Hände Richtung Lenker, Füße treten im Kreis bzw. stehen am Motorrad auf den Rasten.

## 2.12.2 – Dezentere Hinweise
- Hinweise erscheinen klein links unter der Ortsanzeige statt groß in der Bildmitte, höchstens zwei gleichzeitig, maximal 4 Sekunden.
- Gleiche Hinweise kommen nur noch begrenzt oft (meist 3×, der Cabrio-Wiesen-Hinweis 2×), nicht doppelt gleichzeitig.


## Version 2.18.4 – Wand in der Hundskehle entfernt
- Einfahrt vom Rathausplatz: Eine Mauer aus den Kartendaten (Rand des Rathausplatzes) stand quer über der abgesenkten Fahrbahn. Kartenmauern im Hohlweg, in der Unterführung oder quer über Fahrbahnen werden jetzt weggelassen.
- Die Steintreppe an der hohen Mauer (ragte samt Brüstung in die Fahrbahn) ist entfernt.
- Mauerstücke in der Kurve werden so weit nach außen gerückt, dass keine Ecke mehr in die Fahrbahn ragt.
- Plätze und Parkplätze werden über Einschnitten nicht mehr als Platte gezeichnet.

## Version 2.18.3 – Start am iPad repariert
- Das „Aufwärmen“ aus 2.18.1 zeichnete beim Start die ganze Stadt auf einmal (alle Bäume, alle Figuren, ohne Ausblenden) – das hat das iPad komplett hängen lassen. Jetzt werden nur noch die fehlenden Shader kurz vorbereitet (~0,1 s), nichts wird extra gezeichnet.
- iPad/Tablet startet direkt auf der flüssigen Stufe 3 (etwas geringere Auflösung und Sichtweite für Details).
- 2D-Spiel: Die Prüfung gegen unsichtbare Gegner liest jedes Figurenbild nur noch einmal aus statt bei jedem Bild.

## Version 2.18.2 – unsichtbare Robo-Wespe behoben
- Fehler im 2D-Spiel: Die Robo-Wespen (u. a. Level 2 über den Dächern nach dem ersten Checkpoint) wurden als leeres, durchsichtiges 3D-Bild gezeichnet – sie waren unsichtbar, konnten aber ein Leben kosten.
- 3D-Figurenbilder werden jetzt mit der animierten Pose genau eingerahmt; ist ein Bild trotzdem leer, zeichnet das Spiel automatisch die gemalte 2D-Figur. So kann kein Gegner mehr unsichtbar sein.

## Version 2.18.1 – kein Ruckeln mehr beim Start
- Beim Laden werden alle Shader und Modelle einmal vorab auf die Grafikkarte geladen (Aufwärmen), damit es später beim Herumlaufen nicht hakt.
- Die automatische Anpassung wartet, bis alles geladen ist, und senkt nur noch bei anhaltendem Ruckeln ab. Auf dem iPad schaltet sie nicht mehr zurück nach oben (das Hin und Her verursachte Hänger).
- Schatten werden nie mehr ganz abgeschaltet (das zwang alle Shader zum Neu-Übersetzen) und wieder jedes Bild gleichmäßig berechnet – gleichmäßige Bildfolge statt Ruckeln.

## Version 2.18.0 – flüssiger am iPad
- Automatische Leistungsanpassung: Das Spiel misst die Bildrate und senkt bei Ruckeln stufenweise Auflösung, Schattenqualität und Sichtweite für Details (5 Stufen). Läuft es wieder flüssig, geht es langsam zurück nach oben. iPad/Tablet startet direkt auf einer schonenden Stufe.
- Punktlichter von 14 auf 6 reduziert (jedes Licht kostet auf dem iPad bei jedem Bildpunkt).
- Kleine Teile (Schilder, Hausnummern, Poller, Masten) und abgestellte Fahrzeuge werden nur in der Nähe gezeichnet und werfen keine Schatten mehr.
- Schatten werden auf dem Tablet nur jedes 2.–3. Bild neu berechnet, Bäume werfen dort keine Schatten.
- Fußgänger: auf dem Tablet weniger, nur in der Nähe sichtbar und animiert.
- Ergebnis im Test: Zeichenaufrufe pro Bild von ~1600 auf ~450–620, Renderzeit etwa ein Viertel.

## Version 2.17.0 – Supermarkt erkennbar und leichter zu betreten
- Eingang auf 4,6 m verbreitert, automatische Glas-Schiebetüren, Fußmatte „EINGANG“, Einkaufswagen aus dem Eingangsbereich verschoben.
- Front klar als Supermarkt erkennbar: großes rotes SUPERMARKT-Schild mit Einkaufswagen-Symbol (ohne Markenlogo), rotes Band, Angebotsplakate, Obst- und Gemüsekisten vor den Schaufenstern, hellere Scheiben.
- Hinweis in der Nähe, wo der Eingang ist.

## Version 2.16.0 – Fahrzeugsteuerung mit Gas
- Fahrrad, Dreirad, goldenes Motorrad, Cabrio und Buggy: grüner Knopf (GAS) gedrückt halten = Gas geben, Joystick links/rechts = lenken, Joystick zurück = bremsen und danach langsam rückwärts. Loslassen = ausrollen.
- Tempo in km/h unter dem GAS-Knopf. Tastatur: Leertaste = Gas, A/D = lenken, S = bremsen.

## Version 2.15.0 – Bahnunterführung Rollfährestraße
- Vom Niedermarkt Richtung Donau führt die Rollfährestraße jetzt wie in echt unter den Gleisen durch: rund 5 m tiefer Einschnitt mit Betonmauern und Brüstung, Gleisbrücke mit blauen Stahlträgern und Geländer, Leuchten unter der Brücke.
- Autos, Busse, Figuren und Fahrzeuge fahren unten durch, der Zug bleibt oben auf der Brücke. Gehsteige und Stiegen bleiben angebunden.

## Version 2.14.0 – 3D-Missionen
- 🎯-Knopf oben (neben den Zählern): fünf Missionen, die auf „Stadt erkunden“ aufbauen. Freigeschaltet mit 3, 5, 7, 9 und 11 Pfotenmarken, immer nach der vorigen Mission:
  1. Spinnenbot-Alarm (Stadtplatz): 8 flüchtende Spinnenbots fangen, Hüpffröschen ausweichen
  2. Über den Dächern (Rathausplatz): 6 goldene Zahnräder von den Dächern holen (Leiter/Enterhaken), Robo-Wespen
  3. Robo-Rumpel im Happyland: Bosskampf in drei Phasen – Sturmangriff ausweichen, Kern am Rücken treffen, über Stampfwellen springen
  4. Kuddelmuddel am Kierlingbach: 6 Störsender am Bach ausschalten
  5. Sturm über Klosterneuburg: mit dem Polizeiflugzeug den Brummbaron 3-mal rammen
- Zeitlimit, Treffer kosten 5 Sekunden, 1–3 Sterne nach Zeit, Bestzeiten werden gespeichert.
- Alle 5 Missionen: Titel Patrouillen-Chef, Feuerwerk und goldene Leuchtstreifen in „Figuren anpassen“.
- Stadtplan: Fehler behoben, nach dem Schließen hing die Steuerung. Jetzt mit ✖-Knopf, Zoom (+ / − oder zwei Finger), Verschieben durch Ziehen, schärfere Karte, ohne Ortsbeschriftungen.

## Version 2.13.0
- Autos haben jetzt sichtbare Windschutz-, Heck- und Seitenscheiben.
- Minikarte antippen öffnet den großen Stadtplan: Orte, fehlende Pfotenmarken, freie Cabrios, Buggys, goldene Motorräder, das Flugzeug, der Supermarkt, Taxistand und Bahnhof.
- Belohnung: Wer alle Pfotenmarken und Orte gefunden hat, bekommt ein Feuerwerk über dem Rathausplatz und die goldene Meister-Jacke unter „Figuren anpassen“.
- Laternen und Ampelmasten stehen an Kreuzungen nicht mehr auf der Fahrbahn.
