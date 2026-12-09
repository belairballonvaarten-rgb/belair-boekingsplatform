// Publiek (GEEN login) overzichtsscherm voor een TV in het bureel/magazijn —
// op vraag van Jonas, naar het voorbeeld van een gelijkaardig scherm van een
// collega (zwarte achtergrond, Belair-groen als accent, grote klok/datum).
// Bewust zonder vereistIngelogd: een TV-scherm kan niet "even inloggen", en
// de getoonde info (klantnaam, adres, wat er vandaag/morgen gebeurt) is niet
// gevoeliger dan wat al op de laadlijst-PDF's aan het magazijn hangt.
const express = require('express');
const db = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { geocodeAdres, ONS_MAGAZIJN_ADRES } = require('../utils/afstand');
const { EFFECTIEVE_DATUM_SQL } = require('../utils/effectieveDatum');

const router = express.Router();

// Zelfde statuslijst als het Dashboard — enkel "definitief genoeg" boekingen
// zijn interessant voor de magazijnvloer (niet de nog te beoordelen
// aanvragen in de inbox).
const GEPLANDE_STATUSSEN = [
  'geaccepteerd', 'ingepland', 'bevestigd', 'betaalverzoek_verstuurd',
  'betaald_deels', 'betaald_volledig', 'gefactureerd', 'voldaan_manueel',
];

const SELECT = `
  SELECT b.id, b.leveringswijze, b.leveringsadres,
         k.naam AS klant_naam, k.adres AS klant_adres, k.postcode AS klant_postcode, k.gemeente AS klant_gemeente,
         l.leveringstijd, l.afhaaltijd, l.lat, l.lng, l.geocode_adres,
         l.voertuig_levering, l.voertuig_afhaling,
         COALESCE(l.levering_voltooid, false) AS levering_voltooid,
         COALESCE(l.afhaling_voltooid, false) AS afhaling_voltooid,
         bp_namen.producten_namen
  FROM boekingen b
  JOIN klanten k ON k.id = b.klant_id
  LEFT JOIN leveringen l ON l.boeking_id = b.id
  LEFT JOIN (
    SELECT bp.boeking_id,
           string_agg(p.naam || CASE WHEN bp.aantal > 1 THEN ' (x' || bp.aantal || ')' ELSE '' END, ', ' ORDER BY p.naam) AS producten_namen
    FROM boeking_producten bp
    JOIN producten p ON p.id = bp.product_id
    GROUP BY bp.boeking_id
  ) bp_namen ON bp_namen.boeking_id = b.id
  WHERE b.status = ANY($1)
`;

// Adres zoals elders in de app: 'afhaling' heeft geen leveringsadres nodig
// (klant haalt zelf op), anders valt het terug op het adres van de klant.
function bepaalAdres(b) {
  if (b.leveringswijze === 'afhaling') return null;
  return b.leveringsadres
    || [b.klant_adres, [b.klant_postcode, b.klant_gemeente].filter(Boolean).join(' ')]
      .filter(Boolean).join(', ');
}

// Zelfde geocodeer-en-cache-patroon als het Dashboard (zie routes/dashboard.js)
// — bewust spaarzaam met de Google-quota: enkel geocoderen als het adres nog
// niet eerder gecached is. Faalt het (geen sleutel, adres niet gevonden), dan
// krijgt die rij gewoon geen marker — de rest van het scherm blijft werken.
async function zorgVoorGeocodering(rijen) {
  if (!process.env.GOOGLE_MAPS_API_KEY) return rijen;
  for (const rij of rijen) {
    const adres = bepaalAdres(rij);
    if (!adres) continue;
    if (rij.lat != null && rij.geocode_adres === adres) continue;
    try {
      const locatie = await geocodeAdres(adres);
      await db.query(
        'UPDATE leveringen SET lat = $1, lng = $2, geocode_adres = $3 WHERE boeking_id = $4',
        [locatie.lat, locatie.lng, adres, rij.id]
      );
      rij.lat = locatie.lat;
      rij.lng = locatie.lng;
      rij.geocode_adres = adres;
    } catch (err) {
      console.warn(`[scherm] kon adres niet geocoderen voor boeking ${rij.id}:`, err.message);
    }
  }
  return rijen;
}

// Exact de gevraagde dag (GEEN "eerstvolgende dag"-terugval zoals het
// Dashboard doet) — op het scherm moet een lege dag gewoon duidelijk
// "Niets gepland" tonen, zie het voorbeeldscherm van Jonas' collega.
async function haalDag(datum) {
  const [{ rows: leveringen }, { rows: ophalingen }] = await Promise.all([
    db.query(`${SELECT} AND ${EFFECTIEVE_DATUM_SQL.levering} = $2 ORDER BY l.leveringstijd NULLS LAST, k.naam`, [GEPLANDE_STATUSSEN, datum]),
    db.query(`${SELECT} AND ${EFFECTIEVE_DATUM_SQL.afhaling} = $2 ORDER BY l.afhaaltijd NULLS LAST, k.naam`, [GEPLANDE_STATUSSEN, datum]),
  ]);
  return { datum, leveringen, ophalingen };
}

// "Eerstkomende leveringen" (en afhalingen) verder dan morgen — Jonas: "mss
// de eerst komende leveringen ook opzetten", bovenop de expliciete Vandaag/
// Morgen-dagen hierboven. Bewust GEEN lege tussenliggende dagen tonen (dus
// geen "overmorgen: niets gepland" als dat zo is) — gewoon de eerstvolgende
// paar items, chronologisch, gegroepeerd per datum op het scherm zelf.
const EERSTKOMENDE_SELECT = `
  WITH bp_namen AS (
    SELECT bp.boeking_id,
           string_agg(p.naam || CASE WHEN bp.aantal > 1 THEN ' (x' || bp.aantal || ')' ELSE '' END, ', ' ORDER BY p.naam) AS producten_namen
    FROM boeking_producten bp
    JOIN producten p ON p.id = bp.product_id
    GROUP BY bp.boeking_id
  )
  SELECT * FROM (
    SELECT b.id, 'levering' AS soort, k.naam AS klant_naam, b.leveringswijze, b.leveringsadres,
           k.adres AS klant_adres, k.postcode AS klant_postcode, k.gemeente AS klant_gemeente,
           l.leveringstijd AS tijd, l.voertuig_levering AS voertuig,
           COALESCE(l.levering_voltooid, false) AS voltooid,
           (${EFFECTIEVE_DATUM_SQL.levering})::text AS datum,
           l.lat, l.lng, l.geocode_adres,
           bp_namen.producten_namen
    FROM boekingen b
    JOIN klanten k ON k.id = b.klant_id
    LEFT JOIN leveringen l ON l.boeking_id = b.id
    LEFT JOIN bp_namen ON bp_namen.boeking_id = b.id
    WHERE b.status = ANY($1) AND ${EFFECTIEVE_DATUM_SQL.levering} > $2

    UNION ALL

    SELECT b.id, 'afhaling' AS soort, k.naam AS klant_naam, b.leveringswijze, b.leveringsadres,
           k.adres AS klant_adres, k.postcode AS klant_postcode, k.gemeente AS klant_gemeente,
           l.afhaaltijd AS tijd, l.voertuig_afhaling AS voertuig,
           COALESCE(l.afhaling_voltooid, false) AS voltooid,
           (${EFFECTIEVE_DATUM_SQL.afhaling})::text AS datum,
           l.lat, l.lng, l.geocode_adres,
           bp_namen.producten_namen
    FROM boekingen b
    JOIN klanten k ON k.id = b.klant_id
    LEFT JOIN leveringen l ON l.boeking_id = b.id
    LEFT JOIN bp_namen ON bp_namen.boeking_id = b.id
    WHERE b.status = ANY($1) AND ${EFFECTIEVE_DATUM_SQL.afhaling} > $2
  ) alles
  ORDER BY datum, tijd NULLS LAST, klant_naam
  LIMIT $3
`;

async function haalEerstkomende(vanafDatum, limiet = 10) {
  const { rows } = await db.query(EERSTKOMENDE_SELECT, [GEPLANDE_STATUSSEN, vanafDatum, limiet]);
  return rows;
}

let magazijnLocatieCache = null;
async function haalMagazijnLocatieOp() {
  if (magazijnLocatieCache) return magazijnLocatieCache;
  if (!process.env.GOOGLE_MAPS_API_KEY) return null;
  try {
    magazijnLocatieCache = await geocodeAdres(ONS_MAGAZIJN_ADRES);
    return magazijnLocatieCache;
  } catch (err) {
    console.warn('[scherm] kon magazijnadres niet geocoderen:', err.message);
    return null;
  }
}

router.get('/', asyncHandler(async (req, res) => {
  const vandaag = new Date().toISOString().slice(0, 10);
  const morgenDatum = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [dagVandaag, dagMorgen, eerstkomende, magazijn, aanvragenTelling] = await Promise.all([
    haalDag(vandaag),
    haalDag(morgenDatum),
    haalEerstkomende(morgenDatum),
    haalMagazijnLocatieOp(),
    // Jonas: "een kleine blok voor Aanvragen inbox: met daarin het aantal
    // niet verwerkte aanvragen" — zodat hij ook zonder op de planning/
    // Aanvragen-inbox te zitten ziet of er iets binnenkwam. 'nieuw' en
    // 'in_behandeling' zijn exact de twee statussen die de Aanvragen-inbox
    // zelf als "nog te verwerken" telt (zie verversAanvragenBadge in app.js).
    db.query(`SELECT COUNT(*) FROM boekingen WHERE status IN ('nieuw', 'in_behandeling')`),
  ]);
  const aanvragenAantal = parseInt(aanvragenTelling.rows[0].count, 10);
  await Promise.all([
    zorgVoorGeocodering(dagVandaag.leveringen), zorgVoorGeocodering(dagVandaag.ophalingen),
    // Ook de eerstkomende leveringen/afhalingen geocoderen: als "vandaag"
    // leeg is, toont het scherm deze op de kaart i.p.v. vandaag (zie
    // scherm.js renderKaart) — dan moeten ze wel een lat/lng hebben.
    zorgVoorGeocodering(eerstkomende),
  ]);

  // Na te kijken kastelen na gebruik: producten.staat = 'vuil' is precies dit
  // begrip (zie Dagoverzicht, waar Jonas ze al kan "terugmelden als proper")
  // — hier gewoon dezelfde lijst, los van een bepaalde dag.
  const { rows: nakijken } = await db.query(
    `SELECT id, naam, categorieen, staat_bijgewerkt_op
     FROM producten WHERE staat = 'vuil' ORDER BY staat_bijgewerkt_op NULLS LAST, naam`
  );

  // To-do-lijstje (zelfde tabel/opruimlogica als /api/todo, zie routes/todo.js)
  // — hier enkel de nog openstaande items, puur om te tonen op het scherm.
  await db.query(`DELETE FROM todo_items WHERE afgewerkt AND afgewerkt_op < now() - interval '1 day'`);
  const { rows: todos } = await db.query(
    `SELECT id, tekst FROM todo_items WHERE NOT afgewerkt ORDER BY aangemaakt_op DESC`
  );

  res.json({
    nu: new Date().toISOString(),
    vandaag: dagVandaag,
    morgen: dagMorgen,
    eerstkomende,
    nakijken,
    todos,
    aanvragenAantal,
    magazijn: magazijn ? { adres: ONS_MAGAZIJN_ADRES, ...magazijn } : null,
    googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || null,
  });
}));

module.exports = router;
