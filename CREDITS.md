# Quellen und Lizenzen

Alle Inhalte dürfen frei verwendet werden. Danke an die Urheberinnen und Urheber!

## 3D-Engine
* **three.js** r187 – MIT-Lizenz, © three.js authors – `js/three/` (Lizenztext: `js/three/LICENSE.txt`)

## 3D-Modelle (alle CC0 1.0 – gemeinfrei)
| Datei | Verwendung | Original |
|---|---|---|
| bello.glb | Bello | „Shiba Inu“, Ultimate Animated Animal Pack – Quaternius |
| mieze.glb | Mieze (eingefärbt) | „Cat“, Animated Animals – Quaternius |
| piep.glb | Piep | „Rat“, Easy Enemy Pack – Quaternius |
| walker / jumper / flyer.glb | Spinnenbot, Hüpffrosch, Robo-Wespe | „Spider“, „Frog“, „Wasp“, Easy Enemy Pack – Quaternius |
| roborumpel.glb | Robo-Rumpel | „George“, Animated Mech Pack – Quaternius |
| robot.glb | tanzende Fabrik-Roboter | „RobotExpressive“ – Tomás Laulhé (Quaternius), Änderungen Don McCurdy |
| brummbaron, shooter, coin, star, key, gem_pink, goal_flag, bouncer, cannonball, bomb, cube_crate, cloud_*.glb | Boss Brummbaron, Kanone, Sammelobjekte, Ziel, Trampolin, Geschosse, Kisten, Wolken | Ultimate Platformer Game Kit – Quaternius |
| commontree_*, bush_1, rock_1.glb | Bäume, Büsche, Steine | Ultimate Nature Pack – Quaternius |
| streetlight.glb | Laternen | Modular Streets Pack – Quaternius |
| house_1–4, inn, bench_1, well, marketstand_1.glb | Häuser, Bank, Brunnen, Marktstand | Medieval Village Pack – Quaternius |
| 2story_*, 3story_*.glb | Stadthäuser | Ultimate Buildings Pack – Quaternius |

Quellen der Modelle: https://quaternius.com (bezogen über die CC0-Spiegel auf GitHub
`trebeljahr/quaternius-showcase` und `jithujsam/pawse-app` sowie die three.js-Beispielsammlung).

## Eigene Inhalte
Klosterneuburg-Wahrzeichen (Stift mit Kaiserkrone und Erzherzogshut, Stiftskirche, Leopoldsberg,
Kahlenberg-Mast, Donau, Weingärten), Texturen, Comic-Grafik, Texte, Musik und Geräusche sind eigens für
dieses Spiel erstellt. Die Wahrzeichen sind vereinfacht nachgebaut, nicht maßstabsgetreu.

## Stadtbevölkerung
- Quaternius – Modular Characters (Männer/Frauen, CC0), über https://github.com/trebeljahr/quaternius-showcase → `assets/models/people/`
- Häuser, Bäume, Fahrzeuge (Autos, Busse, Taxis, Doppelstockzug), Supermarkt-Einrichtung, Helden und Gelände der Stadt sind im Code aus einfachen Formen gebaut – ohne Firmen- oder Verkehrsverbund-Logos.

## Stadtplan
- Buslinien, Haltestellen, Taxistand und Bahnlinie ebenfalls aus OpenStreetMap (route=bus/train-Relationen des VOR-Netzes).
- Kartendaten © OpenStreetMap-Mitwirkende, verfügbar unter der Open Database License (ODbL) 1.0 – https://www.openstreetmap.org/copyright
  (`tools/klosterneuburg.osm`, umgewandelt in `assets/city/klosterneuburg.json`)

## Gelände
- Höhendaten: EU-DEM v1.1 – „Produced using Copernicus data and information funded by the European Union – EU-DEM layers“ (Copernicus Land Monitoring Service, 25 m), abgefragt über die öffentliche API von Open Topo Data (opentopodata.org). Eingebettet als 60-m-Raster in `js/city/map.js`.

## Bepflanzung & Stadtmöbel
- Quaternius (CC0): Nature Pack (Bäume, Birken, Kiefern, Büsche, Blumen, Pflanzen – mit Herbst- und Schnee-Varianten), Medieval Village Pack (Bank, Marktstände, Pavillon, Fass), Survival Pack (Mistkübel) – über https://github.com/trebeljahr/quaternius-showcase → `assets/models/city/`

## Tiere
- Quaternius (CC0): Shiba Inu (Ultimate Animated Animal Pack) und Katze (Animated Animals) → `assets/models/animals/`
