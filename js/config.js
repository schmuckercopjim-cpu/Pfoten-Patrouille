// Zentrale Konfiguration. Bei jeder Änderung am Spiel VERSION erhöhen (gleich wie in sw.js).
export const VERSION = '2.18.2';

export const PHYS = {
  tile: 48,
  gravity: 2600,
  maxFall: 1100,
  step: 1 / 120,
  trampoline: 1550,
  waterGravity: 0.3,
  waterMaxFall: 160,
  swimStroke: 560,
};

// Die spielbaren Figuren (eigene Figuren der "Pfoten-Patrouille").
export const HEROES = {
  bello: {
    id: 'bello', name: 'Bello', species: 'Hund', tagline: 'Mutig, hilfsbereit – und immer der Nase nach!',
    traits: ['Mutig', 'Hilfsbereit', 'Verspielt', 'Super-Spürnase'],
    abilities: ['Doppelsprung', 'Schnapp-Sprint (Aktion)', 'Schnüffeln: zeigt Gegner und Geheimwände (Spezial)'],
    unlockHint: 'Von Anfang an dabei',
    w: 40, h: 80, run: 330, accel: 2400, air: 0.85, jump: 960, jumps: 2, wall: false, glide: false,
    attack: 'bite', range: 52, attackCd: 0.45, special: 'sniff', specialCd: 8, specialName: 'Schnüffeln', voice: 'bark',
  },
  mieze: {
    id: 'mieze', name: 'Mieze', species: 'Katze', tagline: 'Blitzschnell, elegant und klettert überall hoch.',
    traits: ['Flink', 'Neugierig', 'Etwas eitel', 'Kletterprofi'],
    abilities: ['Hoher Sprung', 'Wandklettern & Wandsprung', 'Pfotenhieb (Aktion)', 'Rutscher durch enge Öffnungen (Spezial)'],
    unlockHint: 'Sammle 5 Sterne',
    w: 38, h: 76, run: 400, accel: 3000, air: 1.0, jump: 1120, jumps: 1, wall: true, glide: false,
    attack: 'claw', range: 58, attackCd: 0.28, special: 'slide', specialCd: 1.2, specialName: 'Rutscher', voice: 'meow',
  },
  piep: {
    id: 'piep', name: 'Piep', species: 'Ratte', tagline: 'Klein, wendig und schlauer als jeder Roboter.',
    traits: ['Winzig', 'Wendig', 'Schlau', 'Käse-Fan'],
    abilities: ['Passt durch enge Tunnel', 'Gleiten (Sprung halten)', 'Quiek-Welle (Aktion)', 'Käseköder lenkt Gegner ab (Spezial)'],
    unlockHint: 'Sammle 9 Sterne und finde 1 geheime Pfotenmarke',
    w: 28, h: 40, run: 340, accel: 3200, air: 1.1, jump: 900, jumps: 1, wall: false, glide: true,
    attack: 'squeak', range: 70, attackCd: 0.6, special: 'decoy', specialCd: 7, specialName: 'Käseköder', voice: 'squeak',
  },
};
export const HERO_IDS = ['bello', 'mieze', 'piep'];

export const BOSS_NAMES = { roborumpel: 'Robo-Rumpel', brummbaron: 'Brummbaron' };

// Freischaltung der Figuren: Sterne (insgesamt, bestes Ergebnis je Kapitel) und Geheimnisse
export const UNLOCK = {
  mieze: { stars: 5 },
  piep: { stars: 9, secrets: 1 },
};
