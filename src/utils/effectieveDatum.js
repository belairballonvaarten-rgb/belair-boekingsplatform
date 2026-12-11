// Effectieve dag voor levering/afhaling-logistiek: standaard dezelfde dag als
// de huurperiode (boekingen.gewenste_datum_start/gewenste_datum_einde — die
// blijft bepalen wat er gefactureerd wordt), maar een bewust afwijkende
// leverdatum/afhaaldatum (leveringen.leverdatum_afwijkend/afhaaldatum_afwijkend,
// zie migratie 056 en de upsert-logica in routes/boekingen.js) weegt zwaarder:
// dat is de dag waarop de ploeg ECHT moet rijden, los van de met de klant
// afgesproken huurperiode (bv. plaatsing al een dag vroeger om logistieke
// redenen). leveringen.leveringstijd/afhaaltijd draagt die datum zelf al —
// hier dus gewoon de datumcomponent daarvan gebruiken wanneer gezet, anders
// terugvallen op de huurperiode.
//
// Verwacht dat de query de boekingen-tabel als "b" en de leveringen-tabel
// (LEFT JOIN, kan ontbreken) als "l" aliast. Gedeeld door dashboard.js,
// planning.js en sync.js (de koppeling met de leveringen-app), zodat die 3
// plekken altijd exact dezelfde dag tonen/doorsturen.
const EFFECTIEVE_DATUM_SQL = {
  levering: 'COALESCE(l.leveringstijd::date, b.gewenste_datum_start)',
  afhaling: 'COALESCE(l.afhaaltijd::date, b.gewenste_datum_einde)',
};

// Effectieve BEREIK van een boeking (start t.e.m. einde), voor plekken die niet
// per richting (levering/afhaling) filteren maar simpelweg willen weten "valt
// deze boeking (ergens) binnen periode X-Y" — bv. het Boekingenoverzicht
// (vanaf/tot-filter + CSV-export, zie bouwBoekingenFilter in routes/boekingen.js)
// en de kalendermarkering (/dagen-met-reservaties). Een afwijkende leverdatum
// kan de boeking VROEGER laten beginnen dan de huurperiode, een afwijkende
// afhaaldatum LATER laten eindigen — vandaar LEAST/GREATEST in beide richtingen
// i.p.v. gewoon de kolommen uit EFFECTIEVE_DATUM_SQL hierboven over te nemen.
// Zelfde patroon als voorheen enkel inline stond in /dagen-met-reservaties —
// nu hier gedeeld zodat beide plekken nooit meer uit elkaar kunnen lopen.
const EFFECTIEVE_BEREIK_SQL = {
  start: `LEAST(b.gewenste_datum_start, ${EFFECTIEVE_DATUM_SQL.levering})`,
  einde: `GREATEST(b.gewenste_datum_einde, ${EFFECTIEVE_DATUM_SQL.afhaling})`,
};

module.exports = { EFFECTIEVE_DATUM_SQL, EFFECTIEVE_BEREIK_SQL };
