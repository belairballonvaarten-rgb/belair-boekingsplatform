const express = require('express');
const db = require('../db');
const { vereistIngelogd } = require('../middleware/auth');
const { checkBeschikbaarheid, berekenResterendeAantallen } = require('../utils/beschikbaarheid');
const { berekenAfstandKm, berekenTransportkost } = require('../utils/afstand');
const { berekenAantalDagen, berekenMeerdaagsePrijs } = require('../utils/prijzen');
const { berekenTijdstipUitVoorkeur } = require('../utils/tijdstip');
const { asyncHandler } = require('../utils/asyncHandler');
const { verstuurMail, isGeconfigureerd: mailIsGeconfigureerd } = require('../utils/mailer');
const { vulTemplateIn, bouwTemplateContext, tekenMailOmslag, fmtDatumNl } = require('../utils/mailTemplates');
const {
  isGeconfigureerd: efIsGeconfigureerd,
  zorgVoorKlant: efZorgVoorKlant,
  maakFactuur: efMaakFactuur,
  maakBetaalverzoek: efMaakBetaalverzoek,
  maakOfferte: efMaakOfferte,
  genereerGestructureerdeMededeling: efGenereerGestructureerdeMededeling,
} = require('../utils/eenvoudigFactureren');
// Verhuisd naar utils/prijstabel.js zodat ook Dashboard/klantdetail het echte
// openstaande saldo kunnen tonen i.p.v. enkel de status (een status als
// "Betaald (volledig)" garandeert niet dat het saldo ook echt op 0 staat).
const { berekenPrijstabel } = require('../utils/prijstabel');
const { EFFECTIEVE_BEREIK_SQL } = require('../utils/effectieveDatum');
// Automatische koppeling met de website-beschikbaarheid (WordPress) — zie
// utils/wordpressSync.js voor de uitleg. "Vuur-en-vergeet": nooit met await
// aanroepen, mag de eigenlijke actie hieronder nooit blokkeren/laten falen.
const { plandWebsiteSync } = require('../utils/wordpressSync');
const { plantAutoSync } = require('../utils/leveringenAppSync');
const { genereerOndertekendDocumentPdf, verstuurOndertekendDocumentPerMail } = require('../utils/ondertekendDocument');

const router = express.Router();
router.use(vereistIngelogd);

// Toegelaten statusovergangen (state machine uit het bouwplan)
const TOEGELATEN_OVERGANGEN = {
  nieuw: ['in_behandeling', 'geaccepteerd', 'geweigerd'],
  in_behandeling: ['geaccepteerd', 'geweigerd'],
  geaccepteerd: ['ingepland', 'geweigerd'],
  ingepland: ['bevestigd'],
  bevestigd: ['betaalverzoek_verstuurd'],
  betaalverzoek_verstuurd: ['betaald_deels', 'betaald_volledig'],
  betaald_deels: ['betaald_volledig', 'gefactureerd', 'voldaan_manueel'],
  betaald_volledig: ['gefactureerd', 'voldaan_manueel'],
  geweigerd: [],
  gefactureerd: [],
  voldaan_manueel: [],
};

// Statussen die voor Jonas betekenen "dit is afgehandeld, het saldo staat op
// nul" — bij een overgang hiernaartoe wordt een eventueel nog openstaand
// saldo automatisch als betaald geregistreerd, zodat hij niet ook nog apart
// een betaling van het resterende bedrag moet ingeven.
//
// "betaald_volledig" hoort hier ook bij: Jonas kan via de statusbalk bewust
// rechtstreeks naar deze status springen (bv. cash/overschrijving die hij zelf
// al ontving maar niet via het betaalverzoek-traject liep) zonder eerst apart
// een betaling in te geven — voordien bleef de financiële tabel (Openstaand
// saldo) in dat geval gewoon staan, wat voor Jonas verwarrend/fout aanvoelde
// ("ik klik op Betaald (volledig) maar het saldo blijft open staan").
const STATUSSEN_MET_AUTOMATISCHE_VOLLEDIGE_BETALING = ['betaald_volledig', 'gefactureerd', 'voldaan_manueel'];

// Zoekt een gekozen optie-keuze op (zie migratie 055 / routes/producten.js)
// en controleert dat ze wel degelijk bij het opgegeven product hoort — anders
// zou je per ongeluk de keuze van een ANDER product (met een toevallig
// gelijkaardige meerkost) kunnen koppelen. Geeft null terug als er geen
// optieKeuzeId werd meegegeven (het product heeft geen opties, of er werd
// bewust geen keuze gemaakt). dbClient laat toe dit ook binnen een lopende
// transactie (client.query) aan te roepen i.p.v. enkel via db.query.
async function haalOptieKeuzeOp(dbClient, productId, optieKeuzeId) {
  if (!optieKeuzeId) return null;
  const { rows } = await dbClient.query(
    'SELECT id, naam, meerkost FROM product_opties WHERE id = $1 AND product_id = $2',
    [optieKeuzeId, productId]
  );
  if (!rows[0]) {
    const err = new Error('Gekozen optie hoort niet bij dit product');
    err.status = 400;
    throw err;
  }
  return rows[0];
}

// berekenTijdstipUitVoorkeur() (src/utils/tijdstip.js) herkent zowel een
// letterlijk kwartiertijdstip (bv. "10:00") als een tijdsvak (bv. "Tussen
// 09:00 en 11:00 uur") — in dat laatste geval wordt het MIDDEN van het vak
// gebruikt als leveringstijd/afhaaltijd (wat Dashboard/Planning effectief
// tonen). Enkel bij "Geen voorkeur"/lege/onherkende tekst blijft dat veld
// leeg, net als voorheen.

// Let op: deze route moet vóór '/:id' staan
router.post('/beschikbaarheid-check', asyncHandler(async (req, res) => {
  const { product_id, gewenste_datum_start, gewenste_datum_einde, aantal, excl_boeking_id } = req.body;
  if (!product_id || !gewenste_datum_start) {
    return res.status(400).json({ fout: 'product_id en gewenste_datum_start zijn verplicht' });
  }
  const resultaat = await checkBeschikbaarheid(
    product_id,
    gewenste_datum_start,
    gewenste_datum_einde || gewenste_datum_start,
    aantal || 1,
    excl_boeking_id || null
  );
  res.json(resultaat);
}));

// Zelfde check als hierboven, maar dan voor ALLE producten tegelijk, met het
// werkelijk resterend aantal per product — gebruikt door de productenkiezer
// (zie public/js/app.js) zodat die niet per product een aparte aanroep moet
// doen om te tonen hoeveel er nog vrij zijn op de gekozen periode.
router.post('/beschikbaarheid-overzicht', asyncHandler(async (req, res) => {
  const { gewenste_datum_start, gewenste_datum_einde, excl_boeking_id } = req.body;
  if (!gewenste_datum_start) {
    return res.status(400).json({ fout: 'gewenste_datum_start is verplicht' });
  }
  const resultaten = await berekenResterendeAantallen(
    gewenste_datum_start,
    gewenste_datum_einde || gewenste_datum_start,
    excl_boeking_id || null
  );
  res.json({ resultaten });
}));

// Staat de Microsoft 365-mailkoppeling al ingesteld (AZURE_*-omgevingsvariabelen)?
// Zo kan de "Bulk e-mail"-knop in het overzicht netjes uitleggen wat nog moet
// gebeuren i.p.v. gewoon te falen bij het versturen.
router.get('/mail-status', (req, res) => {
  res.json({ geconfigureerd: mailIsGeconfigureerd() });
});

// Bulk e-mail naar de klanten van een selectie boekingen — Jonas vinkt boekingen
// aan in het overzicht en typt hier één bericht, dat (via zijn eigen Microsoft
// 365, zie utils/mailer.js) naar elk van hun e-mailadressen gaat. {{naam}} in
// onderwerp/inhoud wordt per mail vervangen door de klantnaam. Elke geslaagde
// mail wordt ook als "communicatie"-regel bij de boeking gelogd, zodat het
// dossier zelf ook toont dat en wat er verstuurd is.
router.post('/bulk-email', asyncHandler(async (req, res) => {
  const { boeking_ids, onderwerp, inhoud } = req.body;
  if (!Array.isArray(boeking_ids) || !boeking_ids.length) {
    return res.status(400).json({ fout: 'boeking_ids is verplicht en mag niet leeg zijn' });
  }
  if (!onderwerp || !inhoud) {
    return res.status(400).json({ fout: 'onderwerp en inhoud zijn verplicht' });
  }
  const { rows } = await db.query(
    `SELECT b.id AS boeking_id, k.naam AS klant_naam, k.email AS klant_email
     FROM boekingen b JOIN klanten k ON k.id = b.klant_id
     WHERE b.id = ANY($1)`,
    [boeking_ids]
  );
  const resultaten = [];
  for (const rij of rows) {
    if (!rij.klant_email) {
      resultaten.push({ boeking_id: rij.boeking_id, klant_naam: rij.klant_naam, status: 'overgeslagen', reden: 'Geen e-mailadres bekend bij deze klant' });
      continue;
    }
    const persoonlijkOnderwerp = onderwerp.replace(/\{\{naam\}\}/g, rij.klant_naam);
    const persoonlijkeInhoud = inhoud.replace(/\{\{naam\}\}/g, rij.klant_naam);
    try {
      await verstuurMail({
        naar: rij.klant_email,
        onderwerp: persoonlijkOnderwerp,
        html: persoonlijkeInhoud.replace(/\n/g, '<br>'),
      });
      await db.query(
        `INSERT INTO communicatie (boeking_id, type, richting, onderwerp, inhoud) VALUES ($1, 'email', 'uitgaand', $2, $3)`,
        [rij.boeking_id, persoonlijkOnderwerp, persoonlijkeInhoud]
      );
      resultaten.push({ boeking_id: rij.boeking_id, klant_naam: rij.klant_naam, status: 'verstuurd' });
    } catch (err) {
      resultaten.push({ boeking_id: rij.boeking_id, klant_naam: rij.klant_naam, status: 'mislukt', reden: err.message });
    }
  }
  res.json({ resultaten });
}));

// Gedeelde opbouw voor zowel de preview (ff-controle-stap vóór versturen) als
// het effectief versturen: haalt de template + boekingsgegevens op en vult de
// {{plaatshouders}} in. Onderwerp = platte tekst, inhoud = HTML (zie
// utils/mailTemplates.js voor waarom die twee apart ingevuld worden).
async function haalIngevuldeTemplateOp(boekingId, templateId, adminId) {
  const { rows: templateRows } = await db.query('SELECT * FROM mail_templates WHERE id = $1', [templateId]);
  const template = templateRows[0];
  if (!template) return { fout: 'Template niet gevonden', status: 404 };

  const { rows: boekingRows } = await db.query(
    `SELECT b.*, k.naam AS klant_naam, k.email AS klant_email, k.telefoon AS klant_telefoon,
            k.adres AS klant_adres, k.postcode AS klant_postcode, k.gemeente AS klant_gemeente
     FROM boekingen b JOIN klanten k ON k.id = b.klant_id WHERE b.id = $1`,
    [boekingId]
  );
  const boeking = boekingRows[0];
  if (!boeking) return { fout: 'Boeking niet gevonden', status: 404 };

  const { rows: producten } = await db.query(
    `SELECT p.id, p.naam, p.afbeeldingen, bp.aantal, bp.prijs,
            (p.infofiche_bestandsnaam IS NOT NULL) AS heeft_infofiche,
            (p.certificaat_bestandsnaam IS NOT NULL) AS heeft_certificaat
     FROM boeking_producten bp JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1 ORDER BY p.naam`,
    [boekingId]
  );
  const prijstabel = await berekenPrijstabel(boekingId);
  const { onderwerpContext, inhoudContext } = bouwTemplateContext(boeking, producten, prijstabel);

  const onderwerp = vulTemplateIn(template.onderwerp, onderwerpContext);
  let inhoud = vulTemplateIn(template.inhoud, inhoudContext);

  // De e-mailhandtekening automatisch onderaan plakken (zie Instellingen →
  // E-mailhandtekening) — zo hoeft niemand ze in elke template apart te
  // zetten. Eerst de EIGEN handtekening van de gebruiker die verstuurt (bv.
  // Ria, zie migratie 033); heeft die zelf niets ingesteld, dan de gedeelde
  // standaard (van Jonas, migratie 030).
  let handtekening = null;
  if (adminId) {
    const { rows: adminRows } = await db.query('SELECT email_handtekening FROM admins WHERE id = $1', [adminId]);
    handtekening = adminRows[0] && adminRows[0].email_handtekening;
  }
  if (!handtekening || !handtekening.trim()) {
    const { rows: instellingenRows } = await db.query('SELECT email_handtekening FROM platform_instellingen WHERE id = true');
    handtekening = instellingenRows[0] && instellingenRows[0].email_handtekening;
  }
  if (handtekening && handtekening.trim()) {
    inhoud += `<br><br>${handtekening}`;
  }

  // Vaste-breedte, gecentreerde "kaart" rond de volledige inhoud (zie
  // tekenMailOmslag) — anders rekken de tabellen hierboven zich uit tot de
  // volle breedte van het mailvenster, wat op een breed scherm uit elkaar
  // loopt/amateuristisch oogt. Hier toegepast (niet in bouwTemplateContext)
  // zodat ook de handtekening hierboven mee binnen de kaart komt te staan.
  inhoud = tekenMailOmslag(inhoud);

  return { template, boeking, onderwerp, inhoud };
}

// Preview van een template voor deze ene boeking — vult de plaatshouders in,
// maar verstuurt niets. Gebruikt door de "ff controle"-stap vóór het
// effectief versturen (de 4 sneltoetsen bovenaan het dossier, en de vrije
// templatelijst bij Communicatie).
router.get('/:id/template-preview/:templateId', asyncHandler(async (req, res) => {
  const resultaat = await haalIngevuldeTemplateOp(req.params.id, req.params.templateId, req.session.adminId);
  if (resultaat.fout) return res.status(resultaat.status).json({ fout: resultaat.fout });
  res.json({
    onderwerp: resultaat.onderwerp,
    inhoud: resultaat.inhoud,
    klantEmail: resultaat.boeking.klant_email,
  });
}));

// Verstuurt één van de (in Instellingen beheerde) e-mailtemplates naar de
// klant van dit ene dossier, met de {{plaatshouders}} al ingevuld met de
// gegevens van deze boeking — en logt dat net als bulk-email in Communicatie.
// Optioneel: onderwerp/inhoud (zoals Jonas ze in de "ff controle"-voorvertoning
// eventueel nog snel bijstuurde, bv. enkelvoud/meervoud) overschrijven de
// automatisch ingevulde template-tekst — dat is dan ook wat er verstuurd én
// gelogd wordt, niet de ongewijzigde template.
router.post('/:id/verstuur-template', asyncHandler(async (req, res) => {
  const { templateId, onderwerp: onderwerpOverride, inhoud: inhoudOverride } = req.body || {};
  if (!templateId) return res.status(400).json({ fout: 'templateId is verplicht' });

  const resultaat = await haalIngevuldeTemplateOp(req.params.id, templateId, req.session.adminId);
  if (resultaat.fout) return res.status(resultaat.status).json({ fout: resultaat.fout });
  const { boeking } = resultaat;
  const onderwerp = (typeof onderwerpOverride === 'string' && onderwerpOverride.trim())
    ? onderwerpOverride.trim() : resultaat.onderwerp;
  const inhoud = (typeof inhoudOverride === 'string' && inhoudOverride.trim())
    ? inhoudOverride : resultaat.inhoud;
  if (!boeking.klant_email) return res.status(400).json({ fout: 'Deze klant heeft geen e-mailadres bekend' });

  try {
    await verstuurMail({ naar: boeking.klant_email, onderwerp, html: inhoud });
    await db.query(
      `INSERT INTO communicatie (boeking_id, type, richting, onderwerp, inhoud) VALUES ($1, 'email', 'uitgaand', $2, $3)`,
      [req.params.id, onderwerp, inhoud]
    );
    res.json({ verstuurd: true, onderwerp });
  } catch (err) {
    res.status(502).json({ fout: `Versturen mislukt: ${err.message}` });
  }
}));

// Maakt een factuur of betaalverzoek aan in EenvoudigFactureren voor deze
// boeking (klant wordt hergebruikt/aangemaakt daar, lijnen = producten +
// transportkost + eventuele toeslag/korting). Zie utils/eenvoudigFactureren.js
// voor de belangrijke kanttekeningen — dit is niet live getest tegen een
// echte account, dus foutmeldingen van EenvoudigFactureren zelf komen zo veel
// mogelijk letterlijk terug naar Jonas toe.
const EF_SOORTEN = ['factuur', 'betaalverzoek', 'offerte'];

router.post('/:id/eenvoudigfactureren', asyncHandler(async (req, res) => {
  const soort = EF_SOORTEN.includes(req.body && req.body.soort) ? req.body.soort : 'factuur';
  if (!efIsGeconfigureerd()) {
    return res.status(501).json({ fout: 'EenvoudigFactureren is nog niet gekoppeld — EENVOUDIGFACTUREREN_API_KEY ontbreekt bij Render.' });
  }

  const { rows: boekingRows } = await db.query(
    `SELECT b.id, b.gewenste_datum_start, b.gewenste_datum_einde,
            k.id AS klant_id, k.naam AS klant_naam, k.email AS klant_email, k.adres AS klant_adres,
            k.postcode AS klant_postcode, k.gemeente AS klant_gemeente, k.eenvoudigfactureren_klant_id,
            k.btw_nummer, k.facturatie_adres, k.facturatie_postcode, k.facturatie_gemeente
     FROM boekingen b JOIN klanten k ON k.id = b.klant_id WHERE b.id = $1`,
    [req.params.id]
  );
  const boeking = boekingRows[0];
  if (!boeking) return res.status(404).json({ fout: 'Boeking niet gevonden' });

  const { rows: producten } = await db.query(
    `SELECT p.naam, bp.aantal, bp.prijs FROM boeking_producten bp JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1 ORDER BY p.naam`,
    [req.params.id]
  );
  if (!producten.length) return res.status(400).json({ fout: 'Deze boeking heeft geen producten om te factureren' });

  // Op vraag van Jonas: de omschrijving van elke productregel op het
  // betaalverzoek/de factuur bij EenvoudigFactureren moet meteen duidelijk
  // maken over welke verhuur (en welke datum) het gaat, i.p.v. enkel de
  // kale productnaam — bv. "Huur : Disco Party op 17 april 2027". Zelfde
  // datumnotatie als in de e-mailtemplates (fmtDatumNl), voor eenzelfde
  // "klantvriendelijke" stijl als de rest van de communicatie.
  const isoDatum = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
  const periodeTekst = isoDatum(boeking.gewenste_datum_start) === isoDatum(boeking.gewenste_datum_einde)
    ? fmtDatumNl(boeking.gewenste_datum_start)
    : `${fmtDatumNl(boeking.gewenste_datum_start)} t.e.m. ${fmtDatumNl(boeking.gewenste_datum_einde)}`;

  const prijstabel = await berekenPrijstabel(req.params.id);
  const regels = producten.map((p) => ({
    omschrijving: `Huur : ${p.naam} op ${periodeTekst}`,
    aantal: Number(p.aantal) || 1,
    bedrag_incl_btw: Number(p.prijs),
  }));
  if (prijstabel.transportkost) {
    regels.push({ omschrijving: 'Transportkost', aantal: 1, bedrag_incl_btw: prijstabel.transportkost });
  }
  if (prijstabel.toeslag_korting) {
    const isKorting = prijstabel.toeslag_korting < 0;
    // Bij een percentage-toeslag/korting (bv. "10% korting") is het voor de
    // klant op de factuur/offerte duidelijker om dat percentage zelf te tonen
    // i.p.v. enkel het kale label "Korting" — het bedrag zelf blijft uiteraard
    // gewoon het effectief verrekende bedrag (zie berekenPrijstabel).
    const omschrijving = prijstabel.toeslag_korting_type === 'percentage'
      ? `${Math.abs(prijstabel.toeslag_korting_waarde)}% ${isKorting ? 'korting' : 'toeslag'}`
      : (isKorting ? 'Korting' : 'Toeslag');
    regels.push({ omschrijving, aantal: 1, bedrag_incl_btw: prijstabel.toeslag_korting });
  }

  try {
    const klantId = await efZorgVoorKlant(db, {
      id: boeking.klant_id,
      naam: boeking.klant_naam,
      email: boeking.klant_email,
      adres: boeking.klant_adres,
      postcode: boeking.klant_postcode,
      gemeente: boeking.klant_gemeente,
      btw_nummer: boeking.btw_nummer,
      facturatie_adres: boeking.facturatie_adres,
      facturatie_postcode: boeking.facturatie_postcode,
      facturatie_gemeente: boeking.facturatie_gemeente,
      eenvoudigfactureren_klant_id: boeking.eenvoudigfactureren_klant_id,
    });

    // Geen interne boekingsreferentie meer als 'notitie' meegeven — die kwam
    // zichtbaar op het document zelf te staan (bv. "Belair-Fun boeking
    // 8a5e5d7f"), wat niet de bedoeling is voor iets dat de klant te zien
    // krijgt. De koppeling blijft intern bewaard via de communicatie-notitie
    // en eenvoudigfactureren_laatste_url hieronder.
    const EF_LABEL = { factuur: 'Factuur', betaalverzoek: 'Betaalverzoek', offerte: 'Offerte' };
    // Enkel bij een betaalverzoek zelf een gestructureerde mededeling
    // genereren en meesturen (op vraag van Jonas) — niet bij een factuur of
    // offerte: een factuur krijgt via de boekhouding typisch al een eigen,
    // officiële nummering/mededeling, en bij een offerte is er nog niets om
    // te betalen.
    const mededeling = soort === 'betaalverzoek' ? await efGenereerGestructureerdeMededeling(db) : null;
    const resultaat = soort === 'betaalverzoek'
      ? await efMaakBetaalverzoek(klantId, regels, undefined, mededeling.ruw)
      : soort === 'offerte'
        ? await efMaakOfferte(klantId, regels)
        : await efMaakFactuur(klantId, regels);

    if (resultaat.url) {
      await db.query('UPDATE boekingen SET eenvoudigfactureren_laatste_url = $1 WHERE id = $2', [resultaat.url, req.params.id]);
    }
    if (mededeling) {
      await db.query('UPDATE boekingen SET laatste_gestructureerde_mededeling = $1 WHERE id = $2', [mededeling.weergave, req.params.id]);
    }
    await db.query(
      `INSERT INTO communicatie (boeking_id, type, richting, onderwerp, inhoud) VALUES ($1, 'notitie', 'intern', $2, $3)`,
      [
        req.params.id,
        `${EF_LABEL[soort]} aangemaakt in EenvoudigFactureren`,
        [resultaat.url || `id: ${resultaat.id || '?'}`, mededeling ? `mededeling: ${mededeling.weergave}` : null].filter(Boolean).join(' — '),
      ]
    );

    res.json({ url: resultaat.url, id: resultaat.id, viaFallback: !!resultaat.viaFallback, gestructureerde_mededeling: mededeling ? mededeling.weergave : null });
  } catch (err) {
    res.status(502).json({ fout: err.message });
  }
}));

// Gedeelde filter (status/periode/klant) en basisquery voor het boekingenoverzicht —
// gebruikt door zowel de lijst (JSON) als de export (CSV), zodat die twee altijd
// exact dezelfde selectie tonen.
function bouwBoekingenFilter(query) {
  const { status, vanaf, tot, klant_id, open_saldo, zoek, product_id, klant_bevestigd } = query;
  const condities = [];
  const params = [];
  if (status) {
    params.push(status);
    condities.push(`b.status = $${params.length}`);
  } else {
    // Geen expliciete status gekozen ("Alle") -> geweigerde aanvragen horen daar
    // niet meer tussen te staan (op vraag van Jonas), die krijgen een eigen menu
    // ("Geweigerd" in de zijbalk, dat wél expliciet ?status=geweigerd opvraagt).
    // Zelfde principe voor 'nieuw'/'in_behandeling': een nog niet beoordeelde
    // aanvraag hoort pas in dit overzicht te staan zodra Jonas ze goedkeurt/
    // accepteert — tot dan enkel zichtbaar in de Aanvragen-inbox, die wél
    // expliciet ?status=nieuw / ?status=in_behandeling opvraagt.
    condities.push(`b.status NOT IN ('geweigerd', 'nieuw', 'in_behandeling')`);
  }
  if (product_id) {
    params.push(product_id);
    condities.push(`EXISTS (SELECT 1 FROM boeking_producten bp_filter WHERE bp_filter.boeking_id = b.id AND bp_filter.product_id = $${params.length})`);
  }
  // Een zoekterm overstijgt de gekozen periode — Jonas typt een naam/adres om
  // ÉÉN specifieke boeking terug te vinden, ongeacht of die in het verleden ligt
  // of buiten de actieve snelfilter valt (bv. "Alles" toont vanaf vandaag, maar
  // een klant opzoeken moet ook een oudere boeking nog kunnen tonen).
  // Vanaf/tot filtert op de EFFECTIEVE periode (incl. een bewust afwijkende
  // leverdatum/afhaaldatum, migratie 056), niet enkel de huurperiode — anders
  // viel een boeking met zo'n afwijking uit een "Komende 7 dagen"-filter terwijl
  // de kalendermarkering (zie /dagen-met-reservaties hieronder, zelfde
  // EFFECTIEVE_BEREIK_SQL) de dag wél als bezet toonde. b.gewenste_datum_start/
  // einde blijven wel gewoon bestaan (en blijven bepalend voor facturatie) —
  // enkel dit filter kijkt naar het ruimere effectieve bereik.
  const heeftZoekterm = zoek && zoek.trim();
  if (vanaf && !heeftZoekterm) {
    params.push(vanaf);
    condities.push(`${EFFECTIEVE_BEREIK_SQL.einde} >= $${params.length}`);
  }
  if (tot && !heeftZoekterm) {
    params.push(tot);
    condities.push(`${EFFECTIEVE_BEREIK_SQL.start} <= $${params.length}`);
  }
  if (klant_id) {
    params.push(klant_id);
    condities.push(`b.klant_id = $${params.length}`);
  }
  // Zoeken op klantnaam of adres (leveringsadres, of bij ontstentenis het adres
  // van de klant zelf) — één tekstveld, ongeacht hoofd-/kleine letters.
  if (heeftZoekterm) {
    params.push(`%${zoek.trim()}%`);
    const i = params.length;
    condities.push(`(k.naam ILIKE $${i} OR b.leveringsadres ILIKE $${i} OR k.adres ILIKE $${i} OR k.gemeente ILIKE $${i} OR k.postcode ILIKE $${i})`);
  }
  // "Nog te betalen": onafhankelijk van de status of gekozen periode — zowel
  // toekomstige als reeds verlopen boekingen met een openstaand saldo. Gebruikt
  // het echte totaal (zie BEREKEND_TOTAAL_SQL hieronder, incl. transportkost/
  // toeslag-korting/vaste totaalprijs) i.p.v. enkel het productensubtotaal, zodat
  // dit snelfilter hetzelfde saldo hanteert als de "Openstaand saldo"-kolom.
  if (open_saldo) {
    condities.push(`(${BEREKEND_TOTAAL_SQL}) - COALESCE(bt_totaal.betaald_bedrag, 0) > 0.01`);
  }
  // Voor de "Online bevestigd"-inbox: enkel aanvragen die de klant ZELF via de
  // knop in de e-mail bevestigd heeft (zie routes/klant-bevestiging.js) i.p.v.
  // aanvragen die Jonas manueel accepteerde — een klant-zelfbevestiging
  // springt meteen naar status 'bevestigd' (i.p.v. 'geaccepteerd'/'ingepland'),
  // klant_bevestigd_op is het kenmerk waarmee deze inbox ze apart herkent.
  if (klant_bevestigd) {
    condities.push(`b.klant_bevestigd_op IS NOT NULL`);
  }
  const where = condities.length ? `WHERE ${condities.join(' AND ')}` : '';
  return { where, params };
}

// Het werkelijke totaal van een boeking — zelfde formule als berekenPrijstabel()
// in utils/prijstabel.js: productensubtotaal + transportkost + toeslag/korting,
// tenzij een vaste (afgesproken) totaalprijs dat volledig overrult. Hier als
// SQL-fragment (i.p.v. via berekenPrijstabel() per boeking) zodat het hele
// overzicht in één bevraging blijft i.p.v. één extra round-trip per rij.
// Herbruikt in zowel de 'totaal'/'saldo_openstaand'-kolommen als het
// "Nog te betalen"-snelfilter (open_saldo, zie bouwBoekingenFilter hieronder).
const BEREKEND_TOTAAL_SQL = `
  COALESCE(b.vaste_totaalprijs,
    COALESCE(bp_totaal.waarde, 0) + COALESCE(b.transportkost, 0) +
    CASE WHEN b.toeslag_korting_type = 'percentage'
      THEN ROUND(COALESCE(bp_totaal.waarde, 0) * (COALESCE(b.toeslag_korting, 0) / 100), 2)
      ELSE COALESCE(b.toeslag_korting, 0)
    END
  )
`;

const BOEKINGEN_OVERZICHT_SELECT = `
  SELECT b.*, k.naam AS klant_naam, k.telefoon AS klant_telefoon,
         k.adres AS klant_adres, k.postcode AS klant_postcode, k.gemeente AS klant_gemeente,
         COALESCE(bp_totaal.waarde, 0) AS waarde,
         COALESCE(bet.betaald_bedrag, 0) AS betaling_ontvangen,
         -- Het echte openstaand saldo (i.p.v. enkel het productensubtotaal
         -- min betaling_ontvangen hierboven) — op vraag van Jonas, zodat dit
         -- overzicht hetzelfde saldo toont als het dossier zelf.
         (${BEREKEND_TOTAAL_SQL}) AS totaal,
         ROUND((${BEREKEND_TOTAAL_SQL}) - COALESCE(bt_totaal.betaald_bedrag, 0), 2) AS saldo_openstaand,
         bp_namen.producten_namen,
         com_laatste.laatste_mail_verstuurd_op,
         l.leveringstijd, l.afhaaltijd
  FROM boekingen b
  JOIN klanten k ON k.id = b.klant_id
  LEFT JOIN (
    SELECT boeking_id, SUM(prijs * aantal) AS waarde
    FROM boeking_producten GROUP BY boeking_id
  ) bp_totaal ON bp_totaal.boeking_id = b.id
  LEFT JOIN betalingen bet ON bet.boeking_id = b.id
  -- Werkelijk betaald bedrag (zelfde bron als berekenPrijstabel(): de
  -- transactielijst, niet het cache-veld betalingen.betaald_bedrag hierboven)
  -- — nodig voor een kloppend saldo_openstaand/totaal hierboven.
  LEFT JOIN (
    SELECT boeking_id, SUM(bedrag) AS betaald_bedrag
    FROM betaling_transacties GROUP BY boeking_id
  ) bt_totaal ON bt_totaal.boeking_id = b.id
  LEFT JOIN (
    SELECT bp.boeking_id,
           string_agg(p.naam || CASE WHEN bp.aantal > 1 THEN ' (x' || bp.aantal || ')' ELSE '' END, ', ' ORDER BY p.naam) AS producten_namen
    FROM boeking_producten bp
    JOIN producten p ON p.id = bp.product_id
    GROUP BY bp.boeking_id
  ) bp_namen ON bp_namen.boeking_id = b.id
  -- Laatst verstuurde uitgaande mail (bv. de aanvraagbevestiging) — gebruikt
  -- door de Aanvragen-inbox om een aanvraag te markeren waar de klant na
  -- enkele dagen nog niet op gereageerd heeft (zie laadAanvragen() in app.js).
  LEFT JOIN (
    SELECT boeking_id, MAX(aangemaakt_op) AS laatste_mail_verstuurd_op
    FROM communicatie WHERE type = 'email' AND richting = 'uitgaand'
    GROUP BY boeking_id
  ) com_laatste ON com_laatste.boeking_id = b.id
  -- Leverings-/afhaaltijd (zelfde tabel als het Dashboard/leveringen-app) —
  -- nu ook rechtstreeks aanpasbaar vanuit het Reservatieoverzicht, op vraag
  -- van Jonas, zonder eerst het dossier te moeten openen.
  LEFT JOIN leveringen l ON l.boeking_id = b.id
`;

// Lijst met filters: status, datum-range, klant, zoekterm
// sortering=laatst_toegevoegd toont de meest recent aangemaakte boekingen eerst
// (i.p.v. de eerstkomende leverdatum) — handig om snel na te kijken wat er
// juist is binnengekomen/ingevoerd (bv. na een import), los van de leverdatum.
router.get('/', asyncHandler(async (req, res) => {
  const { where, params } = bouwBoekingenFilter(req.query);
  const orderBy = req.query.sortering === 'laatst_toegevoegd'
    ? 'b.aangemaakt_op DESC'
    : req.query.sortering === 'laatst_geweigerd'
    ? 'b.bijgewerkt_op DESC'
    : 'b.gewenste_datum_start ASC';
  const { rows } = await db.query(
    `${BOEKINGEN_OVERZICHT_SELECT} ${where} ORDER BY ${orderBy} LIMIT 200`,
    params
  );
  res.json(rows);
}));

// CSV-export van het (gefilterde) boekingenoverzicht — opent rechtstreeks in Excel.
// Let op: deze route moet vóór '/:id' staan, anders wordt "export.csv" als :id gezien.
function csvVeld(waarde) {
  const tekst = waarde === null || waarde === undefined ? '' : String(waarde);
  return /[";\n]/.test(tekst) ? `"${tekst.replace(/"/g, '""')}"` : tekst;
}

// Ontleedt het (vrije-tekst) leveringsadres of het klantadres in 3 kolommen:
// straat + nr, postcode, gemeente — zodat Jonas het overzicht kan sorteren/lezen
// per gemeente/straat i.p.v. één lange adrestekst. Belgische postcodes zijn
// steevast 4 cijfers, dus dat is het betrouwbaarste ankerpunt om vrije tekst
// ("Léon Bekaertlaan 32, 9880 Aalter") te splitsen.
function ontleedAdres(b) {
  if (b.leveringswijze === 'afhaling') {
    return { straat: 'Afhaling', postcode: '', gemeente: '' };
  }
  if (b.leveringsadres) {
    const match = b.leveringsadres.match(/^(.*?),?\s*(\d{4})\s+(.+)$/);
    if (match) {
      return { straat: match[1].trim(), postcode: match[2], gemeente: match[3].trim() };
    }
    return { straat: b.leveringsadres, postcode: '', gemeente: '' };
  }
  return {
    straat: b.klant_adres || '—',
    postcode: b.klant_postcode || '',
    gemeente: b.klant_gemeente || '',
  };
}

// Bouwt de CSV-tekst zelf op (zonder HTTP-respons) — herbruikt door zowel
// de '/export.csv'-route hieronder (Jonas die zelf manueel exporteert vanuit
// het beheerscherm) als utils/reservatiesExportMail.js (de wekelijkse
// automatische veiligheidsmail met de eerstkomende reservaties, zie migratie
// 064), zodat beide altijd exact dezelfde kolommen/opbouw gebruiken.
async function genereerBoekingenCsv(query) {
  const { where, params } = bouwBoekingenFilter(query);
  const { rows } = await db.query(
    `${BOEKINGEN_OVERZICHT_SELECT} ${where} ORDER BY b.gewenste_datum_start ASC`,
    params
  );

  const kolommen = ['Datum start', 'Datum einde', 'Product(en)', 'Straat + nr', 'Postcode', 'Gemeente', 'Klant', 'Telefoon', 'Status', 'Totaal', 'Betaald', 'Openstaand'];
  const regels = [kolommen.join(';')];
  for (const b of rows) {
    const adres = ontleedAdres(b);
    // Totaal/openstaand komen rechtstreeks uit BOEKINGEN_OVERZICHT_SELECT (zie
    // BEREKEND_TOTAAL_SQL hierboven) — het echte totaal (incl. transportkost/
    // toeslag-korting/vaste totaalprijs), niet enkel het productensubtotaal.
    const totaal = Number(b.totaal) || 0;
    const openstaand = Number(b.saldo_openstaand) || 0;
    const betaald = totaal - openstaand;
    const naarBedrag = (n) => String(Math.round(n));
    regels.push([
      b.gewenste_datum_start, b.gewenste_datum_einde, b.producten_namen || '',
      adres.straat, adres.postcode, adres.gemeente,
      b.klant_naam, b.klant_telefoon || '', b.status,
      naarBedrag(totaal), naarBedrag(betaald), naarBedrag(openstaand),
    ].map(csvVeld).join(';'));
  }
  // BOM vooraan zodat Excel het bestand herkent als UTF-8 (anders lopen accenten fout).
  return { csv: '﻿' + regels.join('\r\n'), aantalRijen: rows.length };
}

router.get('/export.csv', asyncHandler(async (req, res) => {
  const { csv } = await genereerBoekingenCsv(req.query);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="belair-boekingen.csv"`);
  res.send(csv);
}));

// Welke dagen van een maand hebben minstens één reservatie — voor de lichte
// kleurmarkering in de kalender bovenaan het Reservatieoverzicht. Let op: deze
// route moet vóór '/:id' staan, anders wordt "dagen-met-reservaties" als :id gezien.
// Zelfde standaard-statusfilter als het overzicht zelf (zie bouwBoekingenFilter):
// geweigerd/nieuw/in_behandeling tellen hier niet mee, dat zijn geen "echte"
// geplande reservaties. Een boeking telt mee op elke dag van haar volledige
// huurperiode (niet enkel de leverdatum) — dat komt overeen met wat een klik op
// die dag effectief toont (de Vanaf/Tot-filter gebruikt ook de volledige periode).
router.get('/dagen-met-reservaties', asyncHandler(async (req, res) => {
  const isoRegex = /^\d{4}-\d{2}$/;
  const maand = isoRegex.test(req.query.maand || '')
    ? req.query.maand
    : new Date().toISOString().slice(0, 7);
  const vanaf = `${maand}-01`;

  // start/einde zijn hier de EFFECTIEVE dagen (incl. een bewust afwijkende
  // leverdatum/afhaaldatum, migratie 056) i.p.v. enkel de huurperiode — anders
  // zou een dag vroeger geplaatst product niet gekleurd staan in deze
  // kalender terwijl het wel degelijk bezet is. Zie ook de uitleg bij
  // checkBeschikbaarheid()/berekenResterendeAantallen() in utils/beschikbaarheid.js.
  const { rows } = await db.query(
    `SELECT to_char(${EFFECTIEVE_BEREIK_SQL.start}, 'YYYY-MM-DD') AS start,
            to_char(${EFFECTIEVE_BEREIK_SQL.einde}, 'YYYY-MM-DD') AS einde
     FROM boekingen b
     LEFT JOIN leveringen l ON l.boeking_id = b.id
     WHERE b.status NOT IN ('geweigerd', 'nieuw', 'in_behandeling')
       AND ${EFFECTIEVE_BEREIK_SQL.start} <= (date_trunc('month', $1::date) + interval '1 month - 1 day')::date
       AND ${EFFECTIEVE_BEREIK_SQL.einde} >= date_trunc('month', $1::date)::date`,
    [vanaf]
  );

  // Elke boeking-periode uitschrijven naar losse dagen, maar enkel de dagen die
  // ook effectief binnen de opgevraagde maand vallen (een meerdaagse boeking kan
  // over de maandgrens heen lopen).
  const maandStart = new Date(`${maand}-01T00:00:00Z`);
  const maandEinde = new Date(Date.UTC(maandStart.getUTCFullYear(), maandStart.getUTCMonth() + 1, 0));
  const dagen = new Set();
  for (const rij of rows) {
    let d = new Date(`${rij.start}T00:00:00Z`);
    const einde = new Date(`${rij.einde}T00:00:00Z`);
    if (d < maandStart) d = maandStart;
    const stop = einde < maandEinde ? einde : maandEinde;
    while (d <= stop) {
      dagen.add(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
  }
  res.json({ maand, dagen: [...dagen].sort() });
}));

// Volledig adres van een boeking samenstellen (plaatsingsadres, of anders dat van de klant).
function bepaalVolledigAdres(boeking) {
  return boeking.leveringsadres
    || [boeking.klant_adres, [boeking.klant_postcode, boeking.klant_gemeente].filter(Boolean).join(' ')]
      .filter(Boolean).join(', ');
}

// Automatisch de afstand berekenen zodra dat nog niet gebeurd is voor deze boeking.
// Resultaat wordt opgeslagen zodat dit maar één keer per boeking gebeurt (spaarzaam
// met de gratis Google-quota). Faalt dit (geen sleutel, adres niet gevonden, ...),
// dan blijft het dossier gewoon werken en kan de afstand nog manueel ingevuld worden.
//
// Let op: dit vult NIET automatisch de (officiële) transportkost in — dat gebeurt
// pas nadat Jonas de voorgestelde transportkost expliciet bevestigt, zodat de
// prijstabel/het totaal nooit een bedrag toont dat hij niet zelf heeft goedgekeurd.
async function zorgVoorAutomatischeAfstand(boeking) {
  if (boeking.afstand_km != null) return boeking;
  if (!process.env.GOOGLE_MAPS_API_KEY) return boeking;

  const adres = bepaalVolledigAdres(boeking);
  if (!adres) return boeking;

  try {
    const afstandKm = await berekenAfstandKm(adres);
    const { rows } = await db.query(
      'UPDATE boekingen SET afstand_km = $1, bijgewerkt_op = now() WHERE id = $2 RETURNING *',
      [afstandKm, boeking.id]
    );
    return { ...boeking, ...rows[0] };
  } catch (err) {
    console.warn(`[afstand] kon afstand niet automatisch berekenen voor boeking ${boeking.id}:`, err.message);
    return boeking;
  }
}

// Voorgestelde transportkost o.b.v. de gekende afstand — louter informatief zolang
// dit niet bevestigd is (via PUT /:id met transportkost). Pas na bevestiging telt
// dit bedrag mee in de prijstabel/het totaal.
function berekenVoorgesteldeTransportkost(boeking) {
  if (boeking.afstand_km == null) return null;
  return berekenTransportkost(boeking.afstand_km, boeking.leveringswijze);
}

router.get('/:id', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT b.*, k.naam AS klant_naam, k.email AS klant_email, k.telefoon AS klant_telefoon,
            k.adres AS klant_adres, k.postcode AS klant_postcode, k.gemeente AS klant_gemeente
     FROM boekingen b JOIN klanten k ON k.id = b.klant_id WHERE b.id = $1`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ fout: 'Boeking niet gevonden' });

  const boeking = await zorgVoorAutomatischeAfstand(rows[0]);

  // LEFT JOIN (i.p.v. JOIN): een vanuit het webformulier automatisch aangemaakte
  // "niet herkend"-productregel heeft geen product_id (zie ruwe_naam, migratie
  // 049) en moet hier dus ook mee terugkomen — anders verdwijnt ze stilletjes
  // uit de lijst in het dossier. product_naam valt in dat geval terug op de
  // letterlijke, onherkende tekst.
  const { rows: producten } = await db.query(
    `SELECT bp.*, COALESCE(p.naam, bp.ruwe_naam, 'Onbekend product') AS product_naam,
            p.afbeeldingen AS product_afbeeldingen, p.categorieen AS product_categorieen,
            (p.certificaat_bestandsnaam IS NOT NULL) AS product_heeft_certificaat
     FROM boeking_producten bp
     LEFT JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1`,
    [req.params.id]
  );
  const { rows: historiek } = await db.query(
    'SELECT * FROM boeking_status_historiek WHERE boeking_id = $1 ORDER BY gewijzigd_op',
    [req.params.id]
  );
  const { rows: levering } = await db.query('SELECT * FROM leveringen WHERE boeking_id = $1', [req.params.id]);
  const { rows: betalingTransacties } = await db.query(
    'SELECT * FROM betaling_transacties WHERE boeking_id = $1 ORDER BY aangemaakt_op',
    [req.params.id]
  );
  const { rows: communicatie } = await db.query(
    'SELECT * FROM communicatie WHERE boeking_id = $1 ORDER BY aangemaakt_op DESC',
    [req.params.id]
  );
  const prijstabel = await berekenPrijstabel(req.params.id);

  // Foto's die de chauffeur bij plaatsing/afhaling in de crew-app nam — die
  // schrijft rechtstreeks in dezelfde databank (leveringen_fotos), dus hier
  // gewoon meelezen. Wordt best-effort ook al naar Dropbox gekopieerd door de
  // crew-app zelf op het moment van uploaden.
  const { rows: fotos } = await db.query(
    `SELECT lf.id, lf.fase, lf.naam, lf.data_url, lf.aangemaakt_op
     FROM leveringen_fotos lf
     JOIN leveringen l ON l.id = lf.leveringen_id
     WHERE l.boeking_id = $1
     ORDER BY lf.aangemaakt_op`,
    [req.params.id]
  );

  res.json({
    ...boeking,
    producten,
    historiek,
    levering: levering[0] || null,
    betaling_transacties: betalingTransacties,
    communicatie,
    fotos,
    prijstabel,
    voorgestelde_transportkost: berekenVoorgesteldeTransportkost(boeking),
  });
}));

// Controleert of alle producten van deze (al bestaande) aanvraag/boeking nog
// steeds beschikbaar zijn op de aangevraagde datum — vooral bedoeld voor de
// aanvragen-inbox: een aanvraag kan (bv. automatisch vanuit het website-formulier,
// of gewoon omdat Jonas ze nog niet meteen behandelt) een tijdje blijven liggen,
// en ondertussen kan een andere boeking hetzelfde product op diezelfde datum
// hebben geclaimd. Sluit de boeking zelf uit bij de check (anders zou ze zichzelf
// als bezetting meetellen).
router.get('/:id/beschikbaarheid', asyncHandler(async (req, res) => {
  const { rows: boekingRows } = await db.query('SELECT * FROM boekingen WHERE id = $1', [req.params.id]);
  const boeking = boekingRows[0];
  if (!boeking) return res.status(404).json({ fout: 'Boeking niet gevonden' });

  const { rows: producten } = await db.query(
    `SELECT bp.product_id, bp.aantal, p.naam AS product_naam FROM boeking_producten bp
     JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1`,
    [req.params.id]
  );

  // Zelfde reden als bij POST / en PUT /:id hierboven: eerst per product_id
  // SOMMEREN. Dit endpoint voedt o.a. de beschikbaarheid-badge in de
  // Aanvragen-inbox en bij het dossier — net de plek waar Jonas een conflict
  // moet zien. Bij 2 regels van hetzelfde product (bv. 2 opties) zou elke
  // regel apart checken een reëel conflict kunnen verbergen.
  const gevraagdPerProduct = new Map();
  for (const p of producten) {
    const bestaand = gevraagdPerProduct.get(p.product_id);
    gevraagdPerProduct.set(p.product_id, {
      naam: p.product_naam,
      totaalAantal: (bestaand ? bestaand.totaalAantal : 0) + p.aantal,
    });
  }

  // Jonas: "handig zou zijn, dat ik bij het aanvraag overzicht kan zien waar
  // en bij wie deze bevestigd staat" -- naast de bestaande (leesbare) tekst-
  // reden per product, nu ook de concrete botsende boeking(en) MET klantnaam
  // en locatie, zodat de Aanvragen-inbox en het dossier dat meteen kunnen
  // tonen i.p.v. enkel "niet beschikbaar".
  const problemen = [];
  const conflicten = [];
  for (const [productId, { naam, totaalAantal }] of gevraagdPerProduct) {
    const check = await checkBeschikbaarheid(
      productId, boeking.gewenste_datum_start, boeking.gewenste_datum_einde, totaalAantal, req.params.id
    );
    if (!check.beschikbaar) {
      problemen.push(`${naam}: ${check.reden}`);
      conflicten.push({ product_naam: naam, boekingen: check.overlappendeBoekingen || [] });
    }
  }
  res.json({ beschikbaar: problemen.length === 0, problemen, conflicten });
}));

// Afstand (en transportkost-suggestie) manueel laten herberekenen — bv. na een
// adreswijziging, of als de automatische berekening niet klopte. De officiële
// transportkost (die meetelt in het totaal) wordt hier NIET aangepast — enkel
// de afstand en de bijhorende suggestie, die Jonas nog moet bevestigen.
router.post('/:id/herbereken-afstand', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT b.*, k.adres AS klant_adres, k.postcode AS klant_postcode, k.gemeente AS klant_gemeente
     FROM boekingen b JOIN klanten k ON k.id = b.klant_id WHERE b.id = $1`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ fout: 'Boeking niet gevonden' });
  if (!process.env.GOOGLE_MAPS_API_KEY) {
    return res.status(400).json({ fout: 'Google Maps-sleutel is nog niet geconfigureerd' });
  }

  const adres = bepaalVolledigAdres(rows[0]);
  if (!adres) return res.status(400).json({ fout: 'Geen adres gekend voor deze boeking' });

  const afstandKm = await berekenAfstandKm(adres);
  const { rows: updated } = await db.query(
    'UPDATE boekingen SET afstand_km = $1, bijgewerkt_op = now() WHERE id = $2 RETURNING *',
    [afstandKm, req.params.id]
  );
  const prijstabel = await berekenPrijstabel(req.params.id);
  res.json({ ...updated[0], prijstabel, voorgestelde_transportkost: berekenVoorgesteldeTransportkost(updated[0]) });
}));

// Algemene velden van het dossier bewerken: opmerkingen, transportkost/toeslag/afstand,
// en (voor telefonische correcties zoals een fout adres of typfout) ook het
// plaatsingsadres, leveringswijze, ondergrond/toegankelijkheid en tijdstipvoorkeuren.
// Dit is ook de manier om een bevestigde transportkost (of toeslag/korting) weer te
// wissen: geef gewoon `null` mee voor dat veld.
router.put('/:id', asyncHandler(async (req, res) => {
  const velden = [
    'notities', 'transportkost', 'toeslag_korting', 'toeslag_korting_type', 'vaste_totaalprijs', 'afstand_km',
    'leveringsadres', 'type_ondergrond', 'toegankelijkheid', 'leveringswijze',
    'voorkeur_tijdstip_levering', 'voorkeur_tijdstip_afhaling',
    'speciaal_verzoek', 'speciaal_verzoek_notitie',
    'gewenste_datum_start', 'gewenste_datum_einde',
    'facturatie_na_levering',
  ];
  const updates = [];
  const params = [];
  for (const veld of velden) {
    if (req.body[veld] !== undefined) {
      params.push(req.body[veld]);
      updates.push(`${veld} = $${params.length}`);
    }
  }
  if (!updates.length) return res.status(400).json({ fout: 'Geen velden om te updaten' });

  // Als het plaatsingsadres wijzigt, is een eerder berekende afstand niet meer
  // betrouwbaar -> automatisch laten herberekenen (tenzij afstand_km zelf ook
  // expliciet in dezelfde aanvraag werd meegegeven).
  if (req.body.leveringsadres !== undefined && req.body.afstand_km === undefined) {
    updates.push('afstand_km = NULL');
  }

  // Als de periode wijzigt (bv. telefonische correctie), moet elk reeds
  // toegevoegd product nog wel beschikbaar zijn op de nieuwe datum(s) —
  // anders zou je per ongeluk kunnen dubbelboeken.
  if (req.body.gewenste_datum_start !== undefined || req.body.gewenste_datum_einde !== undefined) {
    const { rows: huidige } = await db.query('SELECT * FROM boekingen WHERE id = $1', [req.params.id]);
    if (!huidige[0]) return res.status(404).json({ fout: 'Boeking niet gevonden' });
    const nieuweStart = req.body.gewenste_datum_start !== undefined ? req.body.gewenste_datum_start : huidige[0].gewenste_datum_start;
    const nieuweEinde = req.body.gewenste_datum_einde !== undefined ? req.body.gewenste_datum_einde : huidige[0].gewenste_datum_einde;
    const { rows: producten } = await db.query(
      `SELECT bp.product_id, bp.aantal, p.naam
       FROM boeking_producten bp JOIN producten p ON p.id = bp.product_id
       WHERE bp.boeking_id = $1`,
      [req.params.id]
    );
    // BELANGRIJK: eerst per product_id SOMMEREN i.p.v. elke productregel apart
    // te checken — zelfde reden als bij POST / (nieuwe boeking) hierboven. Deze
    // boeking kan 2 regels van HETZELFDE product hebben (bv. 2 verschillende
    // opties van dezelfde springkasteel, toegevoegd via het dossier op
    // verschillende momenten). exclBoekingId sluit bij het checken terecht
    // de VOLLEDIGE eigen boeking uit — maar als we dan toch nog per regel
    // apart (met enkel het aantal van die regel zelf) tegen de andere
    // boekingen checken, wordt de andere regel van diezelfde boeking nergens
    // meegeteld:
    // elke regel afzonderlijk kan "passen" terwijl het totaal van deze boeking
    // samen met de andere boekingen wél over de voorraad gaat.
    const gevraagdPerProduct = new Map();
    for (const p of producten) {
      const bestaand = gevraagdPerProduct.get(p.product_id);
      gevraagdPerProduct.set(p.product_id, {
        naam: p.naam,
        totaalAantal: (bestaand ? bestaand.totaalAantal : 0) + p.aantal,
      });
    }
    for (const [productId, { naam, totaalAantal }] of gevraagdPerProduct) {
      const check = await checkBeschikbaarheid(productId, nieuweStart, nieuweEinde, totaalAantal, req.params.id);
      // force_overboeken: Jonas bevestigde al dat dit bewust een overboeking is
      // (bv. 's morgens nog afhalen, diezelfde namiddag al terug plaatsen) — zie
      // magOverboekenNaBevestiging() in public/js/app.js. De boeking wordt dan
      // wél bijgewerkt; het conflict blijft daarna gewoon zichtbaar bij het
      // dossier (GET /:id/beschikbaarheid, dynamisch herberekend).
      if (!check.beschikbaar && !req.body.force_overboeken) {
        // Productnaam mee in de foutmelding — anders weet je bij meerdere
        // producten op één boeking niet welk van de twee de botsing veroorzaakt.
        return res.status(409).json({ fout: `Niet beschikbaar op de nieuwe periode voor "${naam}": ${check.reden}`, product_id: productId });
      }
    }
  }

  params.push(req.params.id);
  const { rows } = await db.query(
    `UPDATE boekingen SET ${updates.join(', ')}, bijgewerkt_op = now() WHERE id = $${params.length} RETURNING *`,
    params
  );
  if (!rows[0]) return res.status(404).json({ fout: 'Boeking niet gevonden' });

  // Als het tijdstip (of de datum, want die bepaalt mee de volledige
  // leveringstijd) net gewijzigd is, moet leveringen.leveringstijd/afhaaltijd
  // — waar Dashboard en Planning effectief op werken, niet op
  // voorkeur_tijdstip_* — mee opschuiven. Dit was voorheen enkel voorzien bij
  // het aanmaken van een manuele boeking, niet bij een latere correctie via
  // dit dossier-formulier (vandaar dat een aanpassing hier niet doorkwam op
  // de Planning-pagina). We herberekenen op basis van de nu geldende waarden
  // (rows[0]) — of enkel het tijdstip, of enkel de datum, of allebei net
  // gewijzigd is, het resultaat klopt in alle gevallen.
  const TIJDSTIP_RELEVANTE_VELDEN = ['voorkeur_tijdstip_levering', 'voorkeur_tijdstip_afhaling', 'gewenste_datum_start', 'gewenste_datum_einde'];
  if (TIJDSTIP_RELEVANTE_VELDEN.some((veld) => req.body[veld] !== undefined)) {
    // Datums via to_char() ophalen i.p.v. rows[0].gewenste_datum_start te
    // gebruiken: dat laatste komt terug als JS Date-object (tijdzone-risico
    // bij samenplakken tot tekst) — zelfde valkuil als bij het aanmaken.
    const { rows: datumRows } = await db.query(
      `SELECT to_char(gewenste_datum_start, 'YYYY-MM-DD') AS datum_start,
              to_char(gewenste_datum_einde, 'YYYY-MM-DD') AS datum_einde
       FROM boekingen WHERE id = $1`,
      [req.params.id]
    );
    const { datum_start, datum_einde } = datumRows[0];
    const nieuweLeveringstijdHHMM = berekenTijdstipUitVoorkeur(rows[0].voorkeur_tijdstip_levering);
    const nieuweAfhaaltijdHHMM = berekenTijdstipUitVoorkeur(rows[0].voorkeur_tijdstip_afhaling);
    const nieuweLeveringstijd = nieuweLeveringstijdHHMM ? `${datum_start} ${nieuweLeveringstijdHHMM}` : null;
    const nieuweAfhaaltijd = nieuweAfhaaltijdHHMM ? `${datum_einde} ${nieuweAfhaaltijdHHMM}` : null;
    // leverdatum_afwijkend/afhaaldatum_afwijkend (migratie 056): als Jonas voor
    // deze boeking bewust een afwijkende leverdatum/afhaaldatum instelde (bv.
    // plaatsing al een dag vroeger om logistieke redenen, zie
    // PUT /api/dashboard/:boekingId/afwijkende-datum), mag deze automatische
    // herberekening dat niet zomaar overschrijven met de huurperiode — enkel
    // de niet-afwijkende kant (meestal gewoon beide) volgt hier nog mee.
    await db.query(
      `INSERT INTO leveringen (boeking_id, leveringstijd, afhaaltijd) VALUES ($1, $2, $3)
       ON CONFLICT (boeking_id) DO UPDATE SET
         leveringstijd = CASE WHEN leveringen.leverdatum_afwijkend THEN leveringen.leveringstijd ELSE EXCLUDED.leveringstijd END,
         afhaaltijd = CASE WHEN leveringen.afhaaldatum_afwijkend THEN leveringen.afhaaltijd ELSE EXCLUDED.afhaaltijd END`,
      [req.params.id, nieuweLeveringstijd, nieuweAfhaaltijd]
    );
  }

  // Wanneer de periode wijzigde: de prijzen van de reeds toegevoegde producten
  // automatisch herberekenen o.b.v. het nieuwe aantal dagen (dagprijs/weekendprijs-
  // formule) — Jonas controleert dit nadien en stuurt het manueel bij waar nodig.
  if (req.body.gewenste_datum_start !== undefined || req.body.gewenste_datum_einde !== undefined) {
    const nieuweAantalDagen = berekenAantalDagen(rows[0].gewenste_datum_start, rows[0].gewenste_datum_einde);
    const { rows: productenVolledig } = await db.query(
      `SELECT bp.id AS regel_id, bp.prijs_handmatig, p.prijs, p.weekendprijs
       FROM boeking_producten bp JOIN producten p ON p.id = bp.product_id
       WHERE bp.boeking_id = $1`,
      [req.params.id]
    );
    for (const regel of productenVolledig) {
      // prijs_handmatig (migratie 061): een regel waarvan Jonas zelf de prijs
      // manueel bijstuurde (bv. een korting, via PUT .../producten/:regelId)
      // mag hier NIET zomaar overschreven worden door de automatische
      // dagprijs/weekendprijs-herberekening — anders verdwijnt zo'n korting
      // stilletjes zodra de periode van de boeking nadien nog wijzigt.
      if (regel.prijs_handmatig) continue;
      const nieuwePrijs = berekenMeerdaagsePrijs(regel, nieuweAantalDagen);
      await db.query('UPDATE boeking_producten SET prijs = $1 WHERE id = $2', [nieuwePrijs, regel.regel_id]);
    }
  }

  const prijstabel = await berekenPrijstabel(req.params.id);
  plandWebsiteSync();
  plantAutoSync('boeking-bewerkt'); // adres/leveringswijze/periode etc. kunnen hier gewijzigd zijn
  res.json({ ...rows[0], prijstabel, voorgestelde_transportkost: berekenVoorgesteldeTransportkost(rows[0]) });
}));

// Prijs en/of aantal van één productregel manueel bijsturen (bv. na de
// automatische dagprijs/weekendprijs-suggestie, of voor een uitzondering) —
// ook de gekozen optie zelf kan hier achteraf gewisseld worden (optie_keuze_id,
// null om de optie weer weg te halen).
router.put('/:id/producten/:regelId', asyncHandler(async (req, res) => {
  const { prijs, aantal, optie_keuze_id, reset_automatisch } = req.body;
  const updates = [];
  const params = [];

  // Regel + boekingsperiode altijd opzoeken (vroeger enkel bij een
  // optiewijziging) — nodig voor de beschikbaarheidscheck hieronder zodra het
  // aantal wijzigt. BELANGRIJKE FIX: deze check ontbrak hier VOLLEDIG — het
  // bewerken van het aantal op een al bestaande productregel (bv. via de
  // productenkiezer in het dossier, die bij eenzelfde product gewoon het
  // aantal van de bestaande regel ophoogt i.p.v. een nieuwe regel te maken)
  // ging rechtstreeks naar de UPDATE hieronder, zonder ooit checkBeschikbaarheid
  // aan te roepen zoals POST .../producten (een NIEUWE regel) dat wél al deed.
  // Daardoor kon het aantal van een bestaand product stilletjes opgehoogd
  // worden tot ver voorbij wat nog vrij was — een echte overboeking, zonder
  // de gebruikelijke "Niet beschikbaar, toch doorzetten?"-waarschuwing (zie
  // magOverboekenNaBevestiging/apiMetOverboekenRetry in app.js, die deze route
  // al via dossierProductToevoegen aanroepen en dus meteen van deze fix
  // profiteren, zonder dat de frontend zelf iets hoeft te wijzigen).
  // p.prijs/p.weekendprijs (het HUIDIGE producttarief) hier ook mee opzoeken —
  // nodig voor reset_automatisch hieronder (de automatische dagprijs/
  // weekendprijs-formule gaat altijd uit van het actuele producttarief, niet
  // van wat ooit manueel op deze regel werd ingevuld).
  const { rows: regelRows } = await db.query(
    `SELECT bp.product_id, bp.prijs, bp.optie_meerkost,
            b.gewenste_datum_start, b.gewenste_datum_einde,
            p.prijs AS product_dagprijs, p.weekendprijs AS product_weekendprijs
     FROM boeking_producten bp
     JOIN boekingen b ON b.id = bp.boeking_id
     JOIN producten p ON p.id = bp.product_id
     WHERE bp.id = $1 AND bp.boeking_id = $2`,
    [req.params.regelId, req.params.id]
  );
  if (!regelRows[0]) return res.status(404).json({ fout: 'Productregel niet gevonden' });
  const regel = regelRows[0];

  // "Terug naar automatisch" (zie het 🔒-icoon + knop bij een manueel
  // ingestelde regel in de Prijstabel, app.js): de prijs_handmatig-markering
  // opheffen EN de prijs meteen herberekenen volgens de gewone dagprijs/
  // weekendprijs-formule voor de HUIDIGE periode van de boeking — zodat een
  // latere periodewijziging deze regel weer gewoon meeneemt (zie de
  // "prijs_handmatig"-check bij PUT /:id hierboven). Een eigen, op zich
  // staande actie, niet te combineren met een aantal/prijs/optie-wijziging in
  // dezelfde aanroep.
  if (reset_automatisch) {
    const aantalDagenNu = berekenAantalDagen(regel.gewenste_datum_start, regel.gewenste_datum_einde);
    const automatischePrijs = berekenMeerdaagsePrijs(
      { prijs: regel.product_dagprijs, weekendprijs: regel.product_weekendprijs },
      aantalDagenNu
    ) + (Number(regel.optie_meerkost) || 0);
    const { rows: resetRows } = await db.query(
      `UPDATE boeking_producten SET prijs = $1, prijs_handmatig = false WHERE id = $2 AND boeking_id = $3 RETURNING *`,
      [automatischePrijs, req.params.regelId, req.params.id]
    );
    if (!resetRows[0]) return res.status(404).json({ fout: 'Productregel niet gevonden' });
    const { rows: producten } = await db.query(
      `SELECT bp.*, p.naam AS product_naam, p.afbeeldingen AS product_afbeeldingen, p.categorieen AS product_categorieen FROM boeking_producten bp
       JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1`,
      [req.params.id]
    );
    const prijstabel = await berekenPrijstabel(req.params.id);
    plandWebsiteSync();
    plantAutoSync('producten-gewijzigd');
    return res.json({ producten, prijstabel });
  }

  if (aantal !== undefined) {
    // exclBoekingId = deze boeking zelf: haar eigen huidige gebruik (incl. het
    // OUDE aantal van deze regel) mag niet tegen zichzelf meetellen — enkel
    // checken of het NIEUWE aantal nog past tegenover andere boekingen.
    const check = await checkBeschikbaarheid(
      regel.product_id, regel.gewenste_datum_start, regel.gewenste_datum_einde, aantal, req.params.id
    );
    if (!check.beschikbaar && !req.body.force_overboeken) {
      return res.status(409).json({ fout: `Niet beschikbaar: ${check.reden}` });
    }
    params.push(aantal); updates.push(`aantal = $${params.length}`);
  }

  let nieuwePrijs = prijs;
  if (optie_keuze_id !== undefined) {
    let optie;
    try {
      optie = await haalOptieKeuzeOp(db, regel.product_id, optie_keuze_id);
    } catch (err) {
      return res.status(err.status || 400).json({ fout: err.message });
    }
    params.push(optie ? optie.id : null); updates.push(`optie_keuze_id = $${params.length}`);
    params.push(optie ? optie.naam : null); updates.push(`optie_naam = $${params.length}`);
    params.push(optie ? optie.meerkost : null); updates.push(`optie_meerkost = $${params.length}`);
    // Geen expliciete nieuwe prijs meegegeven? Dan de prijs automatisch
    // bijsturen met het verschil tussen de oude en de nieuwe meerkost, zodat
    // het wisselen van optie meteen doorwerkt in de totaalprijs van deze regel.
    if (nieuwePrijs === undefined) {
      const huidigeMeerkost = Number(regel.optie_meerkost) || 0;
      const nieuweMeerkost = optie ? Number(optie.meerkost) : 0;
      nieuwePrijs = Number(regel.prijs) - huidigeMeerkost + nieuweMeerkost;
    }
  }
  if (nieuwePrijs !== undefined) { params.push(nieuwePrijs); updates.push(`prijs = $${params.length}`); }
  // prijs_handmatig (migratie 061): enkel zetten als Jonas zelf expliciet een
  // prijs meegaf (dus niet bij de automatische prijsaanpassing hierboven na
  // enkel een optiewissel) — dat markeert deze regel als "niet aanraken" bij
  // een latere automatische periode-herberekening (zie PUT /:id hierboven).
  if (req.body.prijs !== undefined) { params.push(true); updates.push(`prijs_handmatig = $${params.length}`); }
  if (!updates.length) return res.status(400).json({ fout: 'Geen velden om te updaten' });
  params.push(req.params.regelId, req.params.id);
  const { rows } = await db.query(
    `UPDATE boeking_producten SET ${updates.join(', ')}
     WHERE id = $${params.length - 1} AND boeking_id = $${params.length} RETURNING *`,
    params
  );
  if (!rows[0]) return res.status(404).json({ fout: 'Productregel niet gevonden' });
  const { rows: producten } = await db.query(
    `SELECT bp.*, p.naam AS product_naam, p.afbeeldingen AS product_afbeeldingen, p.categorieen AS product_categorieen FROM boeking_producten bp
     JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1`,
    [req.params.id]
  );
  const prijstabel = await berekenPrijstabel(req.params.id);
  plandWebsiteSync();
  plantAutoSync('producten-gewijzigd'); // zowel bij een regel bewerken als een regel verwijderen
  res.json({ producten, prijstabel });
}));

// Extra product toevoegen aan een bestaande boeking (bv. telefonisch bijbesteld).
router.post('/:id/producten', asyncHandler(async (req, res) => {
  const { product_id, aantal, optie_keuze_id } = req.body;
  if (!product_id) return res.status(400).json({ fout: 'product_id is verplicht' });
  const aantalNum = aantal ? Number(aantal) : 1;

  const { rows: boekingRows } = await db.query('SELECT * FROM boekingen WHERE id = $1', [req.params.id]);
  if (!boekingRows[0]) return res.status(404).json({ fout: 'Boeking niet gevonden' });
  const boeking = boekingRows[0];

  const check = await checkBeschikbaarheid(
    product_id, boeking.gewenste_datum_start, boeking.gewenste_datum_einde, aantalNum, req.params.id
  );
  // force_overboeken: zie opmerking bij PUT /:id hierboven — bewust toegelaten
  // na bevestiging door Jonas, blijft zichtbaar als conflict bij het dossier.
  if (!check.beschikbaar && !req.body.force_overboeken) {
    return res.status(409).json({ fout: `Niet beschikbaar: ${check.reden}` });
  }

  const { rows: productRows } = await db.query('SELECT prijs, weekendprijs FROM producten WHERE id = $1', [product_id]);
  if (!productRows[0]) return res.status(404).json({ fout: 'Product niet gevonden' });

  // Automatisch voorstel o.b.v. dagprijs/weekendprijs en het aantal dagen van de
  // huidige periode — Jonas kan dit nadien nog manueel bijsturen per productregel.
  const aantalDagen = berekenAantalDagen(boeking.gewenste_datum_start, boeking.gewenste_datum_einde);
  const basisprijs = req.body.prijs !== undefined ? req.body.prijs : berekenMeerdaagsePrijs(productRows[0], aantalDagen);

  let optie;
  try {
    optie = await haalOptieKeuzeOp(db, product_id, optie_keuze_id);
  } catch (err) {
    return res.status(err.status || 400).json({ fout: err.message });
  }
  const prijs = basisprijs + (optie ? Number(optie.meerkost) : 0);
  // prijs_handmatig (migratie 061): ook hier enkel zetten als Jonas bij het
  // toevoegen zelf al een prijs opgaf i.p.v. de automatische suggestie —
  // zelfde "niet aanraken bij periodewijziging"-reden als hierboven.
  const prijsHandmatig = req.body.prijs !== undefined;

  await db.query(
    `INSERT INTO boeking_producten (boeking_id, product_id, aantal, prijs, prijs_handmatig, optie_keuze_id, optie_naam, optie_meerkost)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [req.params.id, product_id, aantalNum, prijs, prijsHandmatig, optie ? optie.id : null, optie ? optie.naam : null, optie ? optie.meerkost : null]
  );

  const { rows: producten } = await db.query(
    `SELECT bp.*, p.naam AS product_naam, p.afbeeldingen AS product_afbeeldingen, p.categorieen AS product_categorieen FROM boeking_producten bp
     JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1`,
    [req.params.id]
  );
  const prijstabel = await berekenPrijstabel(req.params.id);
  plandWebsiteSync();
  plantAutoSync('product-toegevoegd');
  res.status(201).json({ producten, prijstabel });
}));

// Eén productregel uit een boeking verwijderen (bv. verkeerd toegevoegd).
router.delete('/:id/producten/:regelId', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    'DELETE FROM boeking_producten WHERE id = $1 AND boeking_id = $2 RETURNING id',
    [req.params.regelId, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ fout: 'Productregel niet gevonden' });

  const { rows: producten } = await db.query(
    `SELECT bp.*, p.naam AS product_naam, p.afbeeldingen AS product_afbeeldingen, p.categorieen AS product_categorieen FROM boeking_producten bp
     JOIN producten p ON p.id = bp.product_id WHERE bp.boeking_id = $1`,
    [req.params.id]
  );
  const prijstabel = await berekenPrijstabel(req.params.id);
  plandWebsiteSync();
  plantAutoSync('producten-gewijzigd'); // zowel bij een regel bewerken als een regel verwijderen
  res.json({ producten, prijstabel });
}));

// Boeking volledig verwijderen (bv. een dubbele of foutieve aanvraag). Alle
// gekoppelde gegevens (producten, historiek, betalingen, communicatie, levering)
// worden mee verwijderd via ON DELETE CASCADE — dit kan niet ongedaan gemaakt worden.
router.delete('/:id', asyncHandler(async (req, res) => {
  const { rows } = await db.query('DELETE FROM boekingen WHERE id = $1 RETURNING id', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ fout: 'Boeking niet gevonden' });
  plandWebsiteSync();
  // Ook bij verwijderen syncen: anders blijft een geannuleerde/foutieve boeking
  // zichtbaar in de leveringen-app tot de volgende periodieke sync (max. 5 min).
  plantAutoSync('boeking-verwijderd');
  res.status(204).end();
}));

// Betaling registreren (telt op bij eerder ontvangen bedragen -> saldo wordt herberekend)
router.post('/:id/betaling', asyncHandler(async (req, res) => {
  const { bedrag, opmerking } = req.body;
  const bedragNum = Number(bedrag);
  if (!bedragNum || bedragNum <= 0) {
    return res.status(400).json({ fout: 'Geef een geldig positief bedrag op' });
  }
  const { rows: boekingRows } = await db.query('SELECT id FROM boekingen WHERE id = $1', [req.params.id]);
  if (!boekingRows[0]) return res.status(404).json({ fout: 'Boeking niet gevonden' });

  await db.query(
    'INSERT INTO betaling_transacties (boeking_id, bedrag, opmerking) VALUES ($1, $2, $3)',
    [req.params.id, bedragNum, opmerking || null]
  );

  const prijstabel = await berekenPrijstabel(req.params.id);

  // De 'betalingen'-rij (bestaand overzichtsrecord) mee synchroniseren, zodat
  // bestaande rapportages die tabel raadplegen up-to-date blijven.
  const betaalstatus = prijstabel.saldo_openstaand <= 0
    ? 'volledig'
    : (prijstabel.betaald_bedrag > 0 ? 'deels' : 'open');
  await db.query(
    `INSERT INTO betalingen (boeking_id, bedrag, betaald_bedrag, betaalstatus)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (boeking_id) DO UPDATE
       SET bedrag = EXCLUDED.bedrag, betaald_bedrag = EXCLUDED.betaald_bedrag,
           betaalstatus = EXCLUDED.betaalstatus, bijgewerkt_op = now()`,
    [req.params.id, prijstabel.totaal, prijstabel.betaald_bedrag, betaalstatus]
  );

  res.status(201).json({ prijstabel });
}));

// Een eerder geregistreerde betaling weer verwijderen (bv. foutief ingegeven bedrag).
// Het saldo/de prijstabel wordt meteen herberekend.
router.delete('/:id/betaling/:betalingId', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    'DELETE FROM betaling_transacties WHERE id = $1 AND boeking_id = $2 RETURNING *',
    [req.params.betalingId, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ fout: 'Betaling niet gevonden' });

  const prijstabel = await berekenPrijstabel(req.params.id);

  const betaalstatus = prijstabel.saldo_openstaand <= 0
    ? 'volledig'
    : (prijstabel.betaald_bedrag > 0 ? 'deels' : 'open');
  await db.query(
    `INSERT INTO betalingen (boeking_id, bedrag, betaald_bedrag, betaalstatus)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (boeking_id) DO UPDATE
       SET bedrag = EXCLUDED.bedrag, betaald_bedrag = EXCLUDED.betaald_bedrag,
           betaalstatus = EXCLUDED.betaalstatus, bijgewerkt_op = now()`,
    [req.params.id, prijstabel.totaal, prijstabel.betaald_bedrag, betaalstatus]
  );

  res.json({ prijstabel });
}));

// Communicatie loggen (mail/telefoon/sms/notitie) bij een boeking
router.get('/:id/communicatie', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    'SELECT * FROM communicatie WHERE boeking_id = $1 ORDER BY aangemaakt_op DESC',
    [req.params.id]
  );
  res.json(rows);
}));

// Het ondertekende leverings-/plaatsingsdocument (PDF) — enkel beschikbaar
// zodra de klant effectief getekend heeft in de leveringen-app. Wordt inline
// getoond (browser opent 'm meteen i.p.v. enkel te downloaden) zodat dit
// gewoon als link/knop in het dossier kan staan.
router.get('/:id/ondertekend-document.pdf', asyncHandler(async (req, res) => {
  let resultaat;
  try {
    resultaat = await genereerOndertekendDocumentPdf(req.params.id);
  } catch (err) {
    return res.status(err.status || 500).json({ fout: err.message });
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${resultaat.bestandsnaam}"`);
  res.send(resultaat.buffer);
}));

// Stuurt datzelfde document als bijlage naar het e-mailadres van de klant
// (op aanvraag, via een knop in het dossier — niet automatisch) en logt dat
// mee in Communicatie, net als de andere mail-acties op een dossier.
router.post('/:id/verstuur-ondertekend-document', asyncHandler(async (req, res) => {
  try {
    await verstuurOndertekendDocumentPerMail(req.params.id);
    res.json({ verstuurd: true });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ fout: err.message });
    res.status(502).json({ fout: `Versturen mislukt: ${err.message}` });
  }
}));

router.post('/:id/communicatie', asyncHandler(async (req, res) => {
  const { type, richting, onderwerp, inhoud } = req.body;
  const { rows } = await db.query(
    `INSERT INTO communicatie (boeking_id, type, richting, onderwerp, inhoud)
     VALUES ($1, COALESCE($2, 'notitie'), COALESCE($3, 'intern'), $4, $5) RETURNING *`,
    [req.params.id, type, richting, onderwerp || null, inhoud || null]
  );
  res.status(201).json(rows[0]);
}));

// Nieuwe aanvraag/boeking aanmaken (manueel door Jonas, of later via website)
router.post('/', asyncHandler(async (req, res) => {
  const {
    klant_id, producten, gewenste_datum_start, gewenste_datum_einde,
    leveringswijze, leveringsadres, adres_idem_klant, type_ondergrond, toegankelijkheid,
    voorkeur_tijdstip_levering, voorkeur_tijdstip_afhaling,
    huurvoorwaarden_geaccepteerd, notities, bron,
  } = req.body;

  if (!klant_id || !producten || !producten.length || !gewenste_datum_start) {
    return res.status(400).json({ fout: 'klant_id, producten en gewenste_datum_start zijn verplicht' });
  }
  const datumEinde = gewenste_datum_einde || gewenste_datum_start;

  // "Plaatsingsadres is hetzelfde als het adres van de klant" -> adres van de klant opzoeken
  let uiteindelijkAdres = leveringsadres || null;
  if (adres_idem_klant) {
    const { rows: klantRows } = await db.query(
      'SELECT adres, adres_lijn2, postcode, gemeente FROM klanten WHERE id = $1',
      [klant_id]
    );
    const k = klantRows[0];
    if (k) {
      uiteindelijkAdres = [k.adres, k.adres_lijn2, [k.postcode, k.gemeente].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(', ') || null;
    }
  }

  // Beschikbaarheid controleren voor elk gevraagd product. force_overboeken
  // (na expliciete bevestiging door Jonas in het "Nieuwe boeking"-scherm) laat
  // een bewuste overboeking toch door — bv. 's morgens nog afhalen bij een
  // andere klant en diezelfde namiddag al terug plaatsen. Zo'n overboeking
  // blijft daarna gewoon zichtbaar als conflict bij het dossier (zie
  // GET /:id/beschikbaarheid), i.p.v. onopgemerkt te blijven.
  //
  // BELANGRIJK: eerst per product_id SOMMEREN i.p.v. elke productregel apart
  // te checken. Eén nieuwe boeking kan meerdere regels van HETZELFDE product
  // bevatten (bv. 2 verschillende opties/varianten van dezelfde springkasteel,
  // zie voegProductRijToe() in app.js die dat toelaat zolang de optie
  // verschilt) — die delen allemaal dezelfde voorraad (max_boekingen_per_dag).
  // Elke regel afzonderlijk tegen de (nog ongewijzigde) databank checken zou
  // dat niet zien: 2 regels van elk 8 stuks op een voorraad van 10 zouden dan
  // elk apart "ok" krijgen, terwijl het gevraagde totaal (16) niet past.
  const gevraagdPerProduct = new Map();
  for (const p of producten) {
    gevraagdPerProduct.set(p.product_id, (gevraagdPerProduct.get(p.product_id) || 0) + (Number(p.aantal) || 1));
  }
  for (const [productId, totaalAantal] of gevraagdPerProduct) {
    const check = await checkBeschikbaarheid(productId, gewenste_datum_start, datumEinde, totaalAantal);
    if (!check.beschikbaar && !req.body.force_overboeken) {
      return res.status(409).json({ fout: `Niet beschikbaar: ${check.reden}`, product_id: productId });
    }
  }

  // Op vraag van Jonas: een boeking die HIJ hier zelf ingeeft (bron 'manueel',
  // via het "Nieuwe boeking"-scherm) is al door hem beoordeeld/gewild — die
  // hoeft niet nog eens via de Aanvragen-inbox "geaccepteerd" te worden zoals
  // een binnenkomende website-aanvraag (bron 'website', zie webinzendingen.js,
  // die WEL op de tafel-status 'nieuw' blijft staan). Enkel 'manueel' hier:
  // zo meteen al in het Boekingenoverzicht/"reservatie overzicht" i.p.v. nog
  // een nodeloze extra klik in de inbox.
  const beginStatus = (bron || 'manueel') === 'manueel' ? 'geaccepteerd' : 'nieuw';

  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const { rows: boekingRows } = await client.query(
      `INSERT INTO boekingen (
         klant_id, gewenste_datum_start, gewenste_datum_einde,
         leveringswijze, leveringsadres, type_ondergrond, toegankelijkheid,
         voorkeur_tijdstip_levering, voorkeur_tijdstip_afhaling,
         huurvoorwaarden_geaccepteerd, huurvoorwaarden_geaccepteerd_op,
         notities, bron, status
       )
       VALUES ($1, $2, $3, COALESCE($4, 'levering'), $5, $6, $7, $8, $9, $10, CASE WHEN $10 THEN now() ELSE NULL END, $11, COALESCE($12, 'manueel'), $13)
       RETURNING *`,
      [
        klant_id, gewenste_datum_start, datumEinde,
        leveringswijze, uiteindelijkAdres, type_ondergrond, toegankelijkheid,
        voorkeur_tijdstip_levering, voorkeur_tijdstip_afhaling,
        huurvoorwaarden_geaccepteerd || false,
        notities, bron, beginStatus,
      ]
    );
    const boeking = boekingRows[0];
    const aantalDagen = berekenAantalDagen(boeking.gewenste_datum_start, boeking.gewenste_datum_einde);

    for (const p of producten) {
      const { rows: productRows } = await client.query('SELECT prijs, weekendprijs FROM producten WHERE id = $1', [p.product_id]);
      // Automatisch voorstel o.b.v. dagprijs/weekendprijs en het aantal dagen — een
      // expliciet meegegeven prijs (bv. vanuit de automatische website-omzetting) wint.
      const basisprijs = p.prijs !== undefined ? p.prijs : berekenMeerdaagsePrijs(productRows[0] || {}, aantalDagen);
      // Gekozen optie (bv. "met zwembadje", zie migratie 055): de meerkost telt
      // automatisch mee in de prijs van deze regel, op vraag van Jonas.
      const optie = await haalOptieKeuzeOp(client, p.product_id, p.optie_keuze_id);
      const prijs = basisprijs + (optie ? Number(optie.meerkost) : 0);
      await client.query(
        `INSERT INTO boeking_producten (boeking_id, product_id, aantal, prijs, optie_keuze_id, optie_naam, optie_meerkost)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [boeking.id, p.product_id, p.aantal || 1, prijs, optie ? optie.id : null, optie ? optie.naam : null, optie ? optie.meerkost : null]
      );
    }

    await client.query(
      'INSERT INTO boeking_status_historiek (boeking_id, van_status, naar_status) VALUES ($1, NULL, $2)',
      [boeking.id, beginStatus]
    );

    // Meteen een leveringen-record aanmaken (voorheen pas bij acceptatie), met
    // het gekozen tijdstip erin indien het een concreet kwartiertijdstip is —
    // anders blijven Dashboard/Planning het tijdstip van een manuele boeking
    // nog tonen als leeg, tot iemand het daar nog eens apart instelt.
    // Let op: hiervoor de originele "YYYY-MM-DD"-strings uit het verzoek
    // gebruiken (gewenste_datum_start/datumEinde hierboven), NIET
    // boeking.gewenste_datum_start/-einde — dat laatste komt terug uit de
    // databank als een JS Date-object, dat hier fout zou samengeplakt worden.
    const leveringstijdHHMM = berekenTijdstipUitVoorkeur(voorkeur_tijdstip_levering);
    const afhaaltijdHHMM = berekenTijdstipUitVoorkeur(voorkeur_tijdstip_afhaling);
    const leveringstijd = leveringstijdHHMM ? `${gewenste_datum_start} ${leveringstijdHHMM}` : null;
    const afhaaltijd = afhaaltijdHHMM ? `${datumEinde} ${afhaaltijdHHMM}` : null;
    await client.query(
      `INSERT INTO leveringen (boeking_id, leveringstijd, afhaaltijd) VALUES ($1, $2, $3)
       ON CONFLICT (boeking_id) DO NOTHING`,
      [boeking.id, leveringstijd, afhaaltijd]
    );

    await client.query('COMMIT');
    res.status(201).json(boeking);
  } catch (err) {
    await client.query('ROLLBACK');
    // Validatiefouten (zoals een optie die niet bij het product hoort, zie
    // haalOptieKeuzeOp) netjes met hun eigen statuscode/boodschap teruggeven,
    // i.p.v. via de centrale foutafhandeling als generieke 500 te eindigen.
    if (err.status) return res.status(err.status).json({ fout: err.message });
    throw err;
  } finally {
    client.release();
  }
}));

// Status wijzigen (accepteren/weigeren/inplannen/...)
router.post('/:id/status', asyncHandler(async (req, res) => {
  const { status: nieuweStatus, opmerking } = req.body;
  const { rows } = await db.query('SELECT status, facturatie_na_levering FROM boekingen WHERE id = $1', [req.params.id]);
  const boeking = rows[0];
  if (!boeking) return res.status(404).json({ fout: 'Boeking niet gevonden' });

  // Jonas moet de status ten allen tijde vrij kunnen aanpassen, ook een stap
  // overslaan (bv. voor een vaste klant meteen van "bevestigd" naar "klaar voor
  // levering" gaan zonder het betaalverzoek te doorlopen). TOEGELATEN_OVERGANGEN
  // hierboven blijft enkel de leidraad voor de voorgestelde snelknoppen in de UI,
  // geen harde blokkade meer hier. Wél nog controleren dat het een bestaande,
  // geldige status is — anders krijgt Jonas een duidelijke foutmelding i.p.v.
  // een generieke DB-fout van de CHECK-constraint.
  if (!Object.prototype.hasOwnProperty.call(TOEGELATEN_OVERGANGEN, nieuweStatus)) {
    return res.status(400).json({ fout: `Onbekende status: '${nieuweStatus}'` });
  }

  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE boekingen SET status = $1, bijgewerkt_op = now(),
         weigeringsreden = CASE WHEN $1 = 'geweigerd' THEN $2 ELSE weigeringsreden END
       WHERE id = $3`,
      [nieuweStatus, opmerking || null, req.params.id]
    );
    await client.query(
      'INSERT INTO boeking_status_historiek (boeking_id, van_status, naar_status, opmerking) VALUES ($1, $2, $3, $4)',
      [req.params.id, boeking.status, nieuweStatus, opmerking || null]
    );

    // Bij acceptatie -> automatisch een leveringsrecord aanmaken (koppeling met leveringen-app)
    if (nieuweStatus === 'geaccepteerd') {
      await client.query(
        `INSERT INTO leveringen (boeking_id) VALUES ($1)
         ON CONFLICT (boeking_id) DO NOTHING`,
        [req.params.id]
      );
    }

    // Bij "Betaald (volledig)", "Gefactureerd" of "Voldaan manueel" het eventueel
    // nog openstaand saldo automatisch als betaald registreren (zie STATUSSEN_MET_...
    // hierboven) — Jonas hoeft dan zelf geen aparte betaling meer in te geven.
    // Uitzondering: facturatie_na_levering (migratie 062) — een klant die pas NA
    // levering gefactureerd wordt (bv. een eventkantoor) heeft nog niets betaald,
    // dus hier NIET automatisch "volledig betaald" registreren. De boeking mag wel
    // gewoon naar deze status (= "klaar voor levering" in de UI, zie STATUS_FASEN/
    // weergaveStatusLabel in app.js, die een open saldo bij deze statussen al apart
    // toont), en komt zo in de "Nog te factureren"-lijst (Dagoverzicht) terecht
    // zodra de leverdatum voorbij is.
    if (STATUSSEN_MET_AUTOMATISCHE_VOLLEDIGE_BETALING.includes(nieuweStatus) && !boeking.facturatie_na_levering) {
      const prijstabel = await berekenPrijstabel(req.params.id);
      if (prijstabel.saldo_openstaand > 0.01) {
        const STATUS_LABEL_PER_STATUS = {
          betaald_volledig: 'Betaald (volledig)',
          gefactureerd: 'Gefactureerd',
          voldaan_manueel: 'Voldaan manueel',
        };
        const statusLabel = STATUS_LABEL_PER_STATUS[nieuweStatus] || nieuweStatus;
        await client.query(
          'INSERT INTO betaling_transacties (boeking_id, bedrag, opmerking) VALUES ($1, $2, $3)',
          [req.params.id, prijstabel.saldo_openstaand, `Automatisch volledig betaald gezet bij status "${statusLabel}"`]
        );
        await client.query(
          `INSERT INTO betalingen (boeking_id, bedrag, betaald_bedrag, betaalstatus)
           VALUES ($1, $2, $3, 'volledig')
           ON CONFLICT (boeking_id) DO UPDATE
             SET bedrag = EXCLUDED.bedrag, betaald_bedrag = EXCLUDED.betaald_bedrag,
                 betaalstatus = EXCLUDED.betaalstatus, bijgewerkt_op = now()`,
          [req.params.id, prijstabel.totaal, prijstabel.totaal]
        );
      }
    }

    await client.query('COMMIT');
    plandWebsiteSync();
    // Belangrijkste trigger: een statuswijziging is vaak het moment waarop een
    // boeking voor het eerst (of niet meer) relevant wordt voor de leveringen-app.
    plantAutoSync('boeking-status-wijziging');
    const { rows: updated } = await db.query('SELECT * FROM boekingen WHERE id = $1', [req.params.id]);
    res.json(updated[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

// Ook herbruikt door routes/klant-bevestiging.js (de automatische
// bevestigingsmail bij zelf-bevestiging door de klant) — vandaar apart
// meegegeven op de router zelf i.p.v. enkel intern hier gebruikt.
module.exports = router;
module.exports.haalIngevuldeTemplateOp = haalIngevuldeTemplateOp;
// Herbruikt door utils/reservatiesExportMail.js (wekelijkse veiligheidsmail).
module.exports.genereerBoekingenCsv = genereerBoekingenCsv;
