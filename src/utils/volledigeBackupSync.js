// Volledige databank-back-up naar Dropbox — op uitdrukkelijke vraag van
// Jonas, BOVENOP de bestaande dagelijkse planning-back-up (zie
// dropboxSync.js/migratie 059): die laatste bevat enkel boekingen/producten/
// leveringen, niet de rest (producten-catalogus, gebruikers, betalingen,
// communicatie, ...). Deze hier dumpt ECHT ALLE tabellen, zodat de volledige
// databank er — in het uiterste geval — manueel mee teruggezet kan worden.
//
// "Per 3 dagen" (niet dagelijks: een volledige dump is groter/zwaarder dan
// enkel de planning) en "eventueel overschrijft" (Jonas' eigen woorden): elk
// bestand hieronder krijgt een VAST pad (geen oplopende reeks per dag) — dus
// altijd enkel de meest recente volledige stand, geen historiek.
//
// BELANGRIJK (9/12/2026): de EERSTE versie van dit bestand deed één
// "SELECT * FROM elke tabel" ineens in het geheugen, gevolgd door ÉÉN grote
// JSON.stringify() van alles samen — inclusief de BYTEA-certificaat-/
// infofiche-/logboekbestanden bij producten (tot 8MB elk) EN alle base64-
// fotodata in leveringen_fotos. Dat deed de Render-instance (512MB) meteen
// uit zijn geheugen lopen (crash-loop, zie server.js-commentaar). Deze
// versie verwerkt daarom bewust NOOIT alles tegelijk:
//   1) Foto's (leveringen_fotos.data_url) worden HELEMAAL NIET meegenomen —
//      de leveringen-app stuurt de originele (niet-verkleinde) foto toch al
//      apart, rechtstreeks naar Dropbox op het moment van fotograferen (zie
//      dropboxSync.js) — deze kolom is enkel een verkleinde kopie voor
//      weergave in de app zelf, back-uppen zou pure verspilling zijn.
//   2) De 3 BYTEA-bestandskolommen bij producten (certificaat/infofiche/
//      logboek-origineel) worden NIET in de generieke tabellen-dump
//      meegenomen (expliciete kolomlijst per tabel, nooit "SELECT *"), maar
//      ÉÉN voor ÉÉN als eigen binair bestand naar Dropbox geüpload — nooit
//      meer dan één bestand (max. 8MB, zie routes/producten.js) tegelijk in
//      het geheugen.
//   3) Elke overige tabel wordt APART bevraagd en weggeschreven (eigen
//      JSON-bestand per tabel) i.p.v. alles in één grote `tabellen`-object
//      op te bouwen vóór een enkele JSON.stringify() — zo blijft het
//      geheugen begrensd tot de grootte van telkens één tabel.
//
// Tabellen worden nog steeds dynamisch opgevraagd (information_schema) i.p.v.
// hier een vaste lijst te onderhouden — een nieuwe tabel/kolom (toekomstige
// migratie) wordt vanzelf mee opgenomen, tenzij hieronder expliciet
// uitgesloten.
const db = require('../db');
const { isGeconfigureerd, uploadBestand, BACKUP_MAP } = require('./dropboxSync');

const BACKUP_SUBMAP = `${BACKUP_MAP}/volledige-backup`;
const INTERVAL_DAGEN = 3;

// Kolommen die NOOIT in de generieke tabellen-dump terechtkomen, per tabel —
// omdat de inhoud elders al apart gebackupt wordt (zie uitleg hierboven) en
// té zwaar is om zomaar mee te nemen.
const UITGESLOTEN_KOLOMMEN = {
  leveringen_fotos: ['data_url'],
};

// Bestandskolommen die ÉÉN voor ÉÉN als apart binair bestand weggeschreven
// worden i.p.v. in de generieke dump (zie uitleg hierboven).
const BINAIRE_BESTANDEN = [
  { tabel: 'producten', kolom: 'certificaat_bestand', naamKolom: 'certificaat_bestandsnaam', submap: 'certificaten' },
  { tabel: 'producten', kolom: 'infofiche_bestand', naamKolom: 'infofiche_bestandsnaam', submap: 'infofiches' },
  { tabel: 'producten', kolom: 'logboek_origineel_bestand', naamKolom: 'logboek_origineel_bestandsnaam', submap: 'logboeken-origineel' },
];

async function haalAlleTabelNamenOp() {
  const { rows } = await db.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`
  );
  return rows.map((r) => r.table_name);
}

async function haalKolomNamenOp(tabel) {
  const { rows } = await db.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
    [tabel]
  );
  return rows.map((r) => r.column_name);
}

// Stap 1: de zware bestanden, één voor één (nooit meer dan één tegelijk in
// het geheugen — eerst enkel de lichte id/bestandsnaam-lijst opvragen, dan
// per rij een aparte, gerichte bevraging voor de bytes zelf).
async function backupBinaireBestanden(tabelNamen) {
  for (const { tabel, kolom, naamKolom, submap } of BINAIRE_BESTANDEN) {
    if (!tabelNamen.includes(tabel)) continue;
    const { rows: lijst } = await db.query(
      `SELECT id, "${naamKolom}" AS bestandsnaam FROM "${tabel}" WHERE "${kolom}" IS NOT NULL`
    );
    for (const { id, bestandsnaam } of lijst) {
      const { rows } = await db.query(`SELECT "${kolom}" AS bestand FROM "${tabel}" WHERE id = $1`, [id]);
      const bestand = rows[0] && rows[0].bestand;
      if (!bestand) continue; // kan intussen gewist zijn tussen de 2 bevragingen
      const naam = (bestandsnaam || String(id)).replace(/[\\/]/g, '-');
      await uploadBestand(`${BACKUP_SUBMAP}/bestanden/${submap}/${id}-${naam}`, bestand);
    }
  }
}

// Stap 2: de generieke tabellen, elk apart bevraagd en weggeschreven (eigen
// JSON-bestand per tabel) — met expliciete kolomlijst (nooit "SELECT *")
// zodat uitgesloten/bestandskolommen al bij de bevraging zelf overgeslagen
// worden, niet pas achteraf.
async function backupTabellen(tabelNamen) {
  const overzicht = [];
  for (const naam of tabelNamen) {
    const uitgesloten = new Set([
      ...(UITGESLOTEN_KOLOMMEN[naam] || []),
      ...BINAIRE_BESTANDEN.filter((b) => b.tabel === naam).map((b) => b.kolom),
    ]);
    const alleKolommen = await haalKolomNamenOp(naam);
    const kolommen = alleKolommen.filter((k) => !uitgesloten.has(k));
    const kolomLijst = kolommen.map((k) => `"${k}"`).join(', ');

    const { rows } = await db.query(`SELECT ${kolomLijst} FROM "${naam}"`);
    const inhoud = JSON.stringify({ gemaakt_op: new Date().toISOString(), tabel: naam, rijen: rows }, null, 2);
    await uploadBestand(`${BACKUP_SUBMAP}/tabellen/${naam}.json`, Buffer.from(inhoud, 'utf8'));
    overzicht.push({ tabel: naam, aantal_rijen: rows.length });
  }
  // Klein overzichtsbestand bovenop de losse tabel-bestanden, zodat Jonas in
  // Dropbox in één oogopslag ziet wanneer en met hoeveel rijen per tabel de
  // laatste volledige back-up liep, zonder elk bestand apart te moeten openen.
  const overzichtJson = JSON.stringify({ gemaakt_op: new Date().toISOString(), tabellen: overzicht }, null, 2);
  await uploadBestand(`${BACKUP_SUBMAP}/overzicht.json`, Buffer.from(overzichtJson, 'utf8'));
}

async function backupVolledigeDatabankNaarDropbox() {
  if (!isGeconfigureerd()) return;

  const tabelNamen = await haalAlleTabelNamenOp();
  await backupBinaireBestanden(tabelNamen);
  await backupTabellen(tabelNamen);

  await db.query(
    `UPDATE platform_instellingen SET laatste_volledige_backup_op = now() WHERE id = true`
  );
}

// Zelfde "elk uur checken, vangnet"-opzet als startPeriodiekeDropboxSync in
// dropboxSync.js, maar dan tegen de 3-dagelijkse drempel i.p.v. per
// kalenderdag — de laatste-keer-datum staat in de databank zelf
// (platform_instellingen), niet enkel in het geheugen van dit proces, zodat
// een herstart van de server geen onnodige extra back-up triggert.
function startPeriodiekeVolledigeBackup() {
  if (!isGeconfigureerd()) return;
  const taak = async () => {
    try {
      const { rows } = await db.query(
        'SELECT laatste_volledige_backup_op FROM platform_instellingen WHERE id = true'
      );
      const laatsteOp = rows[0] && rows[0].laatste_volledige_backup_op;
      const drempelMs = INTERVAL_DAGEN * 24 * 60 * 60 * 1000;
      if (laatsteOp && Date.now() - new Date(laatsteOp).getTime() < drempelMs) return;
      await backupVolledigeDatabankNaarDropbox();
    } catch (err) {
      console.warn('[volledigeBackupSync] volledige databank-back-up mislukt:', err.message);
    }
  };
  taak(); // meteen bij opstart ook al eens checken, niet pas na een uur
  setInterval(taak, 60 * 60 * 1000);
}

module.exports = { backupVolledigeDatabankNaarDropbox, startPeriodiekeVolledigeBackup };
