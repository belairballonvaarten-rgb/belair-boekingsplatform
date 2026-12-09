// Volledige databank-back-up naar Dropbox — op uitdrukkelijke vraag van
// Jonas, BOVENOP de bestaande dagelijkse planning-back-up (zie
// dropboxSync.js/migratie 059): die laatste bevat enkel boekingen/producten/
// leveringen, niet de rest (producten-catalogus, gebruikers, betalingen,
// communicatie, ...). Deze hier dumpt ECHT ALLE tabellen, zodat de volledige
// databank er — in het uiterste geval — manueel mee teruggezet kan worden.
//
// "Per 3 dagen" (niet dagelijks: een volledige dump is groter/zwaarder dan
// enkel de planning) en "eventueel overschrijft" (Jonas' eigen woorden): dit
// schrijft steeds naar HETZELFDE vaste bestand (geen oplopende reeks per
// dag zoals bij de planning-back-up) — dus altijd enkel de meest recente
// volledige stand, geen historiek van eerdere volledige back-ups.
//
// Tabellen worden dynamisch opgevraagd (information_schema) i.p.v. hier een
// vaste lijst te onderhouden — zo moet een nieuwe tabel (toekomstige
// migratie) hier nooit apart toegevoegd worden, die wordt vanzelf mee
// opgenomen.
const db = require('../db');
const { isGeconfigureerd, uploadBestand, BACKUP_MAP } = require('./dropboxSync');

const BACKUP_PAD = `${BACKUP_MAP}/volledige-backup.json`;
const INTERVAL_DAGEN = 3;

async function haalAlleTabelNamenOp() {
  const { rows } = await db.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`
  );
  return rows.map((r) => r.table_name);
}

async function backupVolledigeDatabankNaarDropbox() {
  if (!isGeconfigureerd()) return;

  const tabelNamen = await haalAlleTabelNamenOp();
  const tabellen = {};
  for (const naam of tabelNamen) {
    // Tabelnaam komt uit information_schema (nooit van buitenaf/gebruikersinvoer),
    // dus veilig om hier rechtstreeks in de query-string te zetten — een
    // parameter kan hier niet (Postgres laat geen bind-parameter toe op een
    // identifier/tabelnaam).
    const { rows } = await db.query(`SELECT * FROM "${naam}"`);
    tabellen[naam] = rows;
  }

  const inhoud = JSON.stringify({ gemaakt_op: new Date().toISOString(), tabellen }, null, 2);
  await uploadBestand(BACKUP_PAD, Buffer.from(inhoud, 'utf8'));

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
