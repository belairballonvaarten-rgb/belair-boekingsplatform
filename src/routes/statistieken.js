const express = require('express');
const db = require('../db');
const { vereistIngelogd } = require('../middleware/auth');
const { asyncHandler } = require('../utils/asyncHandler');

const router = express.Router();
router.use(vereistIngelogd);

// Zelfde canonische lijst als dashboard.js/planning.js/dagoverzicht.js/
// wordpressSync.js: dit waren voorheen de enige plekken in het platform die
// "geaccepteerd" telden via b.status != 'geweigerd' i.p.v. deze lijst — dat
// liet 'nieuw' en 'in_behandeling' (nog te beoordelen aanvragen) wél meetellen
// in de omzet-/boekingencijfers hier, terwijl die overal elders worden
// uitgesloten. Op vraag van Jonas gelijkgetrokken.
const GEPLANDE_STATUSSEN = [
  'geaccepteerd', 'ingepland', 'bevestigd', 'betaalverzoek_verstuurd',
  'betaald_deels', 'betaald_volledig', 'gefactureerd', 'voldaan_manueel',
];

const MAAND_NAMEN = [
  'jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec',
];

// Alle jaren waarvoor er zinvolle data bestaat (bevestigde boekingen,
// aanmaakdatums van boekingen, of een maand uit het vorige systeem — zie
// historische_maandstatistieken/migratie 050), zodat de jaar-selector geen
// lege jaren aanbiedt — ook niet voor 2024/2025, toen dit platform nog niet
// in gebruik was. Op AANMAAKDATUM i.p.v. leverdatum (zie berekenLivePerMaand
// hieronder) — anders zou bv. 2027 al in de lijst staan zodra er een
// boeking met een leverdatum in 2027 werd aangemaakt, terwijl er voor 2027
// zelf nog niets "gebeurd" is.
async function bepaalBeschikbareJaren() {
  const { rows } = await db.query(`
    SELECT DISTINCT EXTRACT(YEAR FROM jaar)::int AS jaar FROM (
      SELECT gewijzigd_op AS jaar FROM boeking_status_historiek WHERE naar_status = 'bevestigd'
      UNION ALL
      SELECT aangemaakt_op AS jaar FROM boekingen
      UNION ALL
      SELECT maand::timestamptz AS jaar FROM historische_maandstatistieken
    ) x
    ORDER BY jaar DESC
  `);
  const jaren = rows.map((r) => r.jaar);
  const huidigJaar = new Date().getFullYear();
  if (!jaren.includes(huidigJaar)) jaren.unshift(huidigJaar);
  return jaren;
}

// Maandtotalen uit het vorige systeem (Booking Online) — enkel omzet/aantal
// boekingen/eenheden per maand, geen klant-, product- of gemeentedetail (zie
// migratie 050/051). Deze export loopt intussen door tot in de periode dat
// dit platform zelf al in gebruik is (sinds september 2026), dus kan NIET
// zomaar overal bovenop de echte boekingen geteld worden — zie
// bepaalMaandBron hieronder voor hoe dat opgelost wordt.
async function berekenHistorischPerMaand(jaar) {
  const { rows } = await db.query(
    `SELECT EXTRACT(MONTH FROM maand)::int AS maand, aantal_boekingen, omzet, eenheden
     FROM historische_maandstatistieken WHERE EXTRACT(YEAR FROM maand) = $1`,
    [jaar]
  );
  return new Map(rows.map((r) => [r.maand, r]));
}

// Live boekingen per maand o.b.v. de AANMAAKDATUM (wanneer de reservatie
// zelf gebeurde), niet de leverdatum — op uitdrukkelijke vraag van Jonas:
// anders stond bv. 2027 al met tientallen boekingen terwijl dat jaar nog
// niet eens gestart was, puur omdat er al (in 2026) boekingen met een
// leverdatum in 2027 waren aangemaakt. Dit bepaalt de jaartotalen/-tegels
// (zie bepaalMaandBron/router.get('/') hieronder) — "Populairste gemeentes"
// en "Producten per categorie" blijven bewust wél op de leverdatum draaien
// (zie hun eigen commentaar): dat gaat over wat er in die periode effectief
// geleverd/verhuurd wordt, een andere vraag dan "wanneer kwam de boeking
// binnen". Geweigerde aanvragen tellen niet mee.
async function berekenLivePerMaand(jaar) {
  const { rows } = await db.query(
    `
    SELECT
      EXTRACT(MONTH FROM b.aangemaakt_op)::int AS maand,
      COUNT(*)::int AS aantal,
      COALESCE(SUM(bp_totaal.waarde), 0) AS waarde,
      COALESCE(SUM(bp_totaal.eenheden), 0) AS eenheden
    FROM boekingen b
    LEFT JOIN (
      SELECT boeking_id, SUM(aantal * prijs) AS waarde, SUM(aantal) AS eenheden
      FROM boeking_producten
      GROUP BY boeking_id
    ) bp_totaal ON bp_totaal.boeking_id = b.id
    WHERE EXTRACT(YEAR FROM b.aangemaakt_op) = $1 AND b.status = ANY($2)
    GROUP BY maand
    `,
    [jaar, GEPLANDE_STATUSSEN]
  );
  return new Map(rows.map((r) => [r.maand, r]));
}

// Per maand kiezen we ÉÉN bron, nooit beide samen opgeteld — dat zou
// dubbeltellen zodra een maand (zoals vanaf september 2026) in zowel onze
// eigen tabellen als in de export uit het vorige systeem voorkomt. Is er al
// een echte boeking met leverdatum in die maand, dan telt ENKEL de live data
// (ook als die toevallig op 0 zou uitkomen); anders de historische maand,
// indien bekend.
async function bepaalMaandBron(jaar) {
  const [livePerMaand, historischPerMaand] = await Promise.all([
    berekenLivePerMaand(jaar),
    berekenHistorischPerMaand(jaar),
  ]);
  const perMaand = new Map();
  for (let maand = 1; maand <= 12; maand++) {
    const live = livePerMaand.get(maand);
    if (live && live.aantal > 0) {
      // Number()-cast ook op eenheden: live.eenheden komt uit een SUM() over
      // een INTEGER-kolom, en Postgres geeft zo'n SUM (bigint) via de
      // node-pg-driver als TEKST terug, niet als getal (zelfde reden waarom
      // waarde hieronder al wél Number() had — eenheden werd hier over het
      // hoofd gezien). Zonder deze cast telt totaalEenheden hieronder (zie
      // router.get('/') verderop) de maandcijfers niet op maar plakt ze als
      // tekst aan elkaar (bv. "12" + "9" => "129" i.p.v. 21) — dat gaf de
      // absurd grote "Eenheden verhuurd"-waarde die Jonas meldde.
      perMaand.set(maand, { bron: 'live', aantal: live.aantal, waarde: Number(live.waarde), eenheden: Number(live.eenheden) });
      continue;
    }
    const historisch = historischPerMaand.get(maand);
    if (historisch) {
      perMaand.set(maand, {
        bron: 'historisch', aantal: historisch.aantal_boekingen, waarde: Number(historisch.omzet), eenheden: Number(historisch.eenheden),
      });
      continue;
    }
    perMaand.set(maand, { bron: 'geen', aantal: 0, waarde: 0, eenheden: 0 });
  }
  return perMaand;
}

// "Reservaties per maand" = op basis van de datum van BEVESTIGING (eerste keer
// dat de status naar "bevestigd" ging), niet de leverdatum of aanmaakdatum —
// zo op vraag van Jonas. Voor een maand met historische bron (zie
// bepaalMaandBron) gebruiken we het historische aantal i.p.v. de (voor die
// maand onbestaande) bevestigingsdatum.
async function berekenPerMaand(jaar) {
  const [bevestigdPerMaand, maandBron] = await Promise.all([
    db.query(
      `
      SELECT EXTRACT(MONTH FROM eerste_bevestiging)::int AS maand, COUNT(*)::int AS aantal
      FROM (
        SELECT boeking_id, MIN(gewijzigd_op) AS eerste_bevestiging
        FROM boeking_status_historiek
        WHERE naar_status = 'bevestigd'
        GROUP BY boeking_id
      ) x
      WHERE EXTRACT(YEAR FROM eerste_bevestiging) = $1
      GROUP BY maand
      `,
      [jaar]
    ),
    bepaalMaandBron(jaar),
  ]);
  const perMaandMap = new Map(bevestigdPerMaand.rows.map((r) => [r.maand, r.aantal]));
  return MAAND_NAMEN.map((naam, i) => {
    const maandNr = i + 1;
    const bron = maandBron.get(maandNr);
    const aantal = bron.bron === 'historisch' ? bron.aantal : (perMaandMap.get(maandNr) || 0);
    return { maand: maandNr, label: naam, aantal };
  });
}

// Aantal verhuringen per product, gegroepeerd per categorie, binnen een vrij
// te kiezen periode (o.b.v. de leverdatum) — op vraag van Jonas i.p.v. één
// algemene top-8 over het hele jaar. Een product met meerdere categorieën
// (bv. zowel "Springkastelen" als "Attracties") telt mee in elke categorie.
async function berekenProductenPerCategorie(vanaf, tot) {
  const { rows } = await db.query(
    `
    SELECT COALESCE(cat, '(geen categorie)') AS categorie, p.naam AS product_naam, SUM(bp.aantal)::int AS aantal
    FROM boeking_producten bp
    JOIN boekingen b ON b.id = bp.boeking_id
    JOIN producten p ON p.id = bp.product_id
    LEFT JOIN LATERAL UNNEST(p.categorieen) AS cat ON true
    WHERE b.gewenste_datum_start >= $1 AND b.gewenste_datum_start <= $2 AND b.status = ANY($3)
    GROUP BY categorie, p.naam
    ORDER BY categorie ASC, aantal DESC, product_naam ASC
    `,
    [vanaf, tot, GEPLANDE_STATUSSEN]
  );
  const perCategorie = [];
  const index = new Map();
  for (const rij of rows) {
    if (!index.has(rij.categorie)) {
      index.set(rij.categorie, { categorie: rij.categorie, producten: [] });
      perCategorie.push(index.get(rij.categorie));
    }
    index.get(rij.categorie).producten.push({ product_naam: rij.product_naam, aantal: rij.aantal });
  }
  return perCategorie;
}

// Zelfde normalisatie/match-aanpak als vindProduct() in reservatie-import.js
// (lowercase, diakritische tekens weg, niet-alfanumeriek naar spatie, dan
// eerst exacte match, anders substring) — hier lokaal herhaald omdat dit
// bestand niets importeert van reservatie-import.js en dit een kleine,
// zelfstandige helper is.
function normaliseerProductnaam(s) {
  return (s || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function vindCategorieVoorNaam(alleProducten, naamRuw) {
  const zoek = normaliseerProductnaam(naamRuw);
  if (!zoek) return null;
  let match = alleProducten.find((p) => normaliseerProductnaam(p.naam) === zoek);
  if (!match) {
    match = alleProducten.find((p) => {
      const n = normaliseerProductnaam(p.naam);
      return n && (n.includes(zoek) || zoek.includes(n));
    });
  }
  return match && match.categorieen && match.categorieen.length ? match.categorieen[0] : null;
}

// "Populairste producten" komt uit het vorige systeem (Booking Online) met
// enkel vrije productnamen, zonder koppeling aan een categorie — dat gaf een
// lange, platte lijst die moeilijk te doorzoeken was. We koppelen elke naam
// hier best-effort aan een categorie van de huidige productencatalogus (zie
// vindCategorieVoorNaam hierboven); een naam zonder duidelijke match (vaak
// catering/materiaal zoals tafels, stoelen, bestek — dat nooit als "product"
// met categorie werd aangemaakt) komt in "(overig)" terecht, net als een
// gematcht product zonder categorie.
async function groepeerHistorischePopulariteitPerCategorie(jaar) {
  const [{ rows: historisch }, { rows: alleProducten }] = await Promise.all([
    db.query(
      `SELECT product_naam, aantal_boekingen, pct_boekingen, omzet, pct_omzet
       FROM historische_productpopulariteit WHERE jaar = $1 ORDER BY aantal_boekingen DESC`,
      [jaar]
    ),
    db.query('SELECT naam, categorieen FROM producten'),
  ]);
  const index = new Map();
  for (const rij of historisch) {
    const categorie = vindCategorieVoorNaam(alleProducten, rij.product_naam) || '(overig)';
    if (!index.has(categorie)) index.set(categorie, { categorie, producten: [] });
    index.get(categorie).producten.push(rij);
  }
  // Categorieën alfabetisch, "(overig)" altijd laatst — dat is de grote
  // restgroep en hoort niet vooraan te staan.
  return [...index.values()].sort((a, b) => {
    if (a.categorie === '(overig)') return 1;
    if (b.categorie === '(overig)') return -1;
    return a.categorie.localeCompare(b.categorie);
  });
}

// ---------- Kort overzicht (Dashboard) ----------
// Compact "Boekingen"/"Waarde"-blokje bovenaan het Dashboard — Vandaag/Deze
// week/Deze maand/Dit jaar, telkens met de wijziging t.o.v. hetzelfde moment
// vorig jaar (net als de rest van dit bestand: o.b.v. AANMAAKDATUM, niet de
// leverdatum — dit meet "hoeveel boekingen kwamen er binnen", vergelijkbaar
// met wat het vorige platform (Booking Online) toonde, niet "wat staat er
// gepland" — dat laatste zie je al in de kolommen eronder op het Dashboard.
// Geweigerde aanvragen tellen niet mee, zelfde conventie als de rest van
// deze pagina.
function naarDatumString(d) {
  return d.toISOString().slice(0, 10);
}
// Precies 364 dagen (52 volle weken) terug i.p.v. "1 jaar terug" — zo blijft
// de dag-van-de-week gelijk (bv. een vrijdag vergelijkt met de vrijdag van
// vorig jaar), wat voor "Deze week" het enige zinvolle referentiepunt is.
function weekTerug(d) {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() - 364);
  return r;
}
function jaarTerug(d) {
  const r = new Date(d);
  r.setUTCFullYear(r.getUTCFullYear() - 1);
  return r;
}
function maandagVanDeWeek(d) {
  const r = new Date(d);
  const dagNr = r.getUTCDay() || 7; // zondag=0 -> 7, zodat maandag altijd dag 1 is
  r.setUTCDate(r.getUTCDate() - (dagNr - 1));
  return r;
}

async function berekenBoekingenInPeriode(van, tot) {
  const { rows } = await db.query(
    `
    SELECT
      COUNT(*)::int AS aantal,
      COALESCE(SUM(bp_totaal.waarde), 0) AS waarde
    FROM boekingen b
    LEFT JOIN (
      SELECT boeking_id, SUM(aantal * prijs) AS waarde
      FROM boeking_producten
      GROUP BY boeking_id
    ) bp_totaal ON bp_totaal.boeking_id = b.id
    WHERE b.aangemaakt_op::date BETWEEN $1 AND $2 AND b.status = ANY($3)
    `,
    [van, tot, GEPLANDE_STATUSSEN]
  );
  return { aantal: rows[0].aantal, waarde: Number(rows[0].waarde) };
}

// Rond af op 1 decimaal; geeft null (i.p.v. bv. Infinity of een misleidende
// "+100%") als er vorig jaar niets was om mee te vergelijken.
function wijzigingPct(huidig, vorig) {
  if (!vorig) return null;
  return Math.round(((huidig - vorig) / vorig) * 1000) / 10;
}

async function berekenPeriodeMetVergelijking(van, tot, vanVorig, totVorig) {
  const [huidig, vorig] = await Promise.all([
    berekenBoekingenInPeriode(van, tot),
    berekenBoekingenInPeriode(vanVorig, totVorig),
  ]);
  return {
    aantal: huidig.aantal,
    waarde: huidig.waarde,
    aantal_wijziging_pct: wijzigingPct(huidig.aantal, vorig.aantal),
    waarde_wijziging_pct: wijzigingPct(huidig.waarde, vorig.waarde),
  };
}

router.get('/kort-overzicht', asyncHandler(async (req, res) => {
  const vandaag = new Date();
  const vandaagStr = naarDatumString(vandaag);
  const maandagStr = naarDatumString(maandagVanDeWeek(vandaag));
  const eersteVanMaandStr = `${vandaag.getUTCFullYear()}-${String(vandaag.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const eersteVanJaarStr = `${vandaag.getUTCFullYear()}-01-01`;

  const [vandaagData, weekData, maandData, jaarData] = await Promise.all([
    berekenPeriodeMetVergelijking(vandaagStr, vandaagStr, naarDatumString(weekTerug(vandaag)), naarDatumString(weekTerug(vandaag))),
    berekenPeriodeMetVergelijking(maandagStr, vandaagStr, naarDatumString(weekTerug(maandagVanDeWeek(vandaag))), naarDatumString(weekTerug(vandaag))),
    berekenPeriodeMetVergelijking(eersteVanMaandStr, vandaagStr, naarDatumString(jaarTerug(new Date(eersteVanMaandStr))), naarDatumString(jaarTerug(vandaag))),
    berekenPeriodeMetVergelijking(eersteVanJaarStr, vandaagStr, naarDatumString(jaarTerug(new Date(eersteVanJaarStr))), naarDatumString(jaarTerug(vandaag))),
  ]);

  res.json({ vandaag: vandaagData, week: weekData, maand: maandData, jaar: jaarData });
}));

// Losse route zodat de periode voor de producten-uitsplitsing onafhankelijk
// van de jaar-selector (die de rest van de pagina stuurt) ververst kan worden.
router.get('/producten', asyncHandler(async (req, res) => {
  const jaar = new Date().getFullYear();
  const vanaf = req.query.vanaf || `${jaar}-01-01`;
  const tot = req.query.tot || `${jaar}-12-31`;
  const productenPerCategorie = await berekenProductenPerCategorie(vanaf, tot);
  res.json({ vanaf, tot, productenPerCategorie });
}));

router.get('/', asyncHandler(async (req, res) => {
  const jaar = parseInt(req.query.jaar, 10) || new Date().getFullYear();

  const perMaand = await berekenPerMaand(jaar);
  // Vorig jaar erbij, zodat Jonas de twee jaren kan overlappen op de grafiek
  // om het verschil in één oogopslag te zien.
  const perMaandVorigJaar = await berekenPerMaand(jaar - 1);
  const totaalBevestigd = perMaand.reduce((s, m) => s + m.aantal, 0);

  // "Populairste gemeentes" en "aantallen per product" gaan over de effectief
  // geleverde/geplande boekingen van dat jaar (o.b.v. de leverdatum), maar niet
  // over de geweigerde aanvragen — die zijn nooit doorgegaan. Geen LIMIT meer:
  // Jonas wil de volledige lijst kunnen inkijken (zie "alleGemeentes" hieronder
  // en de uitklap-knop op het scherm zelf) — de balkgrafiek zelf toont er
  // standaard nog altijd maar 8, zie statRenderBalkgrafiek in app.js.
  const alleGemeentes = await db.query(
    `
    SELECT COALESCE(NULLIF(TRIM(k.gemeente), ''), '(onbekend)') AS gemeente, COUNT(*)::int AS aantal
    FROM boekingen b
    JOIN klanten k ON k.id = b.klant_id
    WHERE EXTRACT(YEAR FROM b.gewenste_datum_start) = $1 AND b.status = ANY($2)
    GROUP BY gemeente
    ORDER BY aantal DESC, gemeente ASC
    `,
    [jaar, GEPLANDE_STATUSSEN]
  );

  // Standaardperiode voor de producten-uitsplitsing = het volledige geselecteerde
  // jaar; Jonas kan dit nadien vrij bijsturen via de periodevelden op de pagina.
  const productVanaf = `${jaar}-01-01`;
  const productTot = `${jaar}-12-31`;
  const productenPerCategorie = await berekenProductenPerCategorie(productVanaf, productTot);

  // Jaartotalen: per maand ÉÉN bron (live of historisch, zie bepaalMaandBron)
  // optellen — nooit beide samen, zodat een maand die in zowel onze eigen
  // tabellen als in de export uit het vorige systeem voorkomt (bv. vanaf de
  // overstap in september 2026) niet dubbel meetelt.
  const maandBron = await bepaalMaandBron(jaar);
  let totaalBoekingen = 0;
  let totaleWaarde = 0;
  let totaalEenheden = 0;
  let heeftHistorischeData = false;
  for (const m of maandBron.values()) {
    totaalBoekingen += m.aantal;
    totaleWaarde += m.waarde;
    totaalEenheden += m.eenheden;
    if (m.bron === 'historisch') heeftHistorischeData = true;
  }

  const beschikbareJaren = await bepaalBeschikbareJaren();

  // "Populairste producten" uit het vorige systeem — per jaar aangeleverd
  // door Jonas (zie migraties 053/054), dus hier ook gewoon gefilterd op het
  // geselecteerde jaar i.p.v. één ongescheiden lijst over alle jaren samen.
  // Op vraag van Jonas ingedeeld per categorie i.p.v. één lange platte lijst
  // (zie groepeerHistorischePopulariteitPerCategorie hierboven).
  const productenPopulariteitHistorischPerCategorie = await groepeerHistorischePopulariteitPerCategorie(jaar);

  res.json({
    jaar,
    beschikbareJaren,
    perMaand,
    perMaandVorigJaar,
    totaalBevestigd,
    topGemeentes: alleGemeentes.rows.slice(0, 8),
    alleGemeentes: alleGemeentes.rows,
    productVanaf,
    productTot,
    productenPerCategorie,
    totaalBoekingen,
    totaleWaarde,
    totaalEenheden,
    heeftHistorischeData,
    productenPopulariteitHistorischPerCategorie,
  });
}));

module.exports = router;
