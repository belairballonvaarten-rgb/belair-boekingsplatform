// Regex + helpers om een vrije-tekst "voorkeur tijdstip" (gekozen in het
// boekingsformulier, of binnengekomen via het webformulier/Gravity Forms) om
// te zetten naar een concreet kwartiertijdstip (HH:MM), om als
// leveringstijd/afhaaltijd in de leveringen-tabel te zetten (wat Dashboard,
// Planning, Scherm en de leveringen-app effectief tonen/gebruiken).
//
// Twee herkenbare vormen:
// - Een letterlijk kwartiertijdstip, bv. "14:30" — rechtstreeks bruikbaar.
// - Een tijdsvak, bv. "Tussen 09:00 en 11:00 uur" (ook de vaste gratis
//   "Tussen 07:00 en 12:00 uur (gratis)"-optie, zie TIJDSTIP_FLEXIBEL_WAARDE
//   in public/js/app.js) — op vraag van Jonas: in dat geval nemen we het
//   MIDDEN van het vak (bv. 09:00-11:00 -> 10:00), i.p.v. het tijdstip leeg
//   te laten. Dat laatste gebeurde voorheen, en zorgde ervoor dat de
//   admin-UI terugviel op een vaste standaardwaarde (08:00 bij levering,
//   20:00 bij afhaling — zie genereerStandaardTijd() in public/js/app.js)
//   die niets met de effectief gekozen voorkeur te maken had (bv. een klant
//   die "Tussen 21:00 en 23:00 uur" koos, kreeg dan 20:00 te zien).
const TIJDSTIP_HHMM_PATROON = /^([01]\d|2[0-3]):(00|15|30|45)$/;
const TIJDSTIP_VENSTER_PATROON = /tussen\s+(\d{1,2}):(\d{2})\s+en\s+(\d{1,2}):(\d{2})\s+uur/i;

// Geeft het MIDDEN van een tijdsvak-tekst terug als "HH:MM" (afgerond op het
// kwartiergrid, zelfde grid als TIJDSTIP_HHMM_PATROON), of null als de tekst
// geen tijdsvak-patroon bevat.
function berekenMiddenVanVenster(tekst) {
  const match = TIJDSTIP_VENSTER_PATROON.exec(tekst || '');
  if (!match) return null;
  const [, startUur, startMin, eindUur, eindMin] = match;
  const startMinuten = Number(startUur) * 60 + Number(startMin);
  let eindMinuten = Number(eindUur) * 60 + Number(eindMin);
  if (eindMinuten <= startMinuten) eindMinuten += 24 * 60; // veiligheid, zou normaal niet voorkomen
  const middenGerond = Math.round((startMinuten + eindMinuten) / 2 / 15) * 15;
  const minutenVanDag = ((middenGerond % (24 * 60)) + 24 * 60) % (24 * 60);
  const uur = Math.floor(minutenVanDag / 60);
  const minuut = minutenVanDag % 60;
  return `${String(uur).padStart(2, '0')}:${String(minuut).padStart(2, '0')}`;
}

// Geeft een bruikbaar "HH:MM" tijdstip terug voor een voorkeur_tijdstip_*
// vrije-tekstwaarde: de letterlijke waarde bij een exact kwartiertijdstip,
// het midden bij een tijdsvak, of null als er niets concreets uit af te
// leiden valt (bv. "Geen voorkeur", leeg, of onherkende tekst).
function berekenTijdstipUitVoorkeur(voorkeurTekst) {
  if (TIJDSTIP_HHMM_PATROON.test(voorkeurTekst || '')) return voorkeurTekst;
  return berekenMiddenVanVenster(voorkeurTekst);
}

module.exports = {
  TIJDSTIP_HHMM_PATROON,
  TIJDSTIP_VENSTER_PATROON,
  berekenMiddenVanVenster,
  berekenTijdstipUitVoorkeur,
};
