// Wekelijkse veiligheidsmail naar alle admins met een CSV-export van de
// eerstkomende reservaties — op uitdrukkelijke vraag van Jonas (zie migratie
// 064), als vangnet moest het platform zelf (tijdelijk) onbereikbaar zijn:
// dan heeft hij toch nog, in zijn eigen mailbox, een recent overzicht van
// wat er allemaal gepland staat (klant, adres, producten, saldo), zonder
// daarvoor te moeten inloggen.
//
// Herbruikt bewust de ECHTE export-logica uit routes/boekingen.js
// (genereerBoekingenCsv, dezelfde kolommen als Jonas' eigen manuele
// "Exporteer naar CSV"-knop in het beheerscherm) i.p.v. hier een tweede,
// losse CSV-opbouw te onderhouden.
//
// Zelfde "elk uur checken, vangnet"-opzet als dropboxSync.js/
// volledigeBackupSync.js hiernaast: de laatste-keer-datum staat in de
// databank (platform_instellingen), niet enkel in het geheugen van dit
// proces, zodat een herstart van de server geen extra mail triggert.
const db = require('../db');
const { verstuurMail, isGeconfigureerd: mailIsGeconfigureerd } = require('./mailer');
const { tekenMailOmslag } = require('./mailTemplates');

const INTERVAL_DAGEN = 7;

function vandaagIso() {
  return new Date().toISOString().slice(0, 10);
}

function fmtDatumNl(iso) {
  if (!iso) return '';
  const [j, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${j}`;
}

async function bouwMailInhoud(aantalRijen) {
  return tekenMailOmslag(`
    <h2 style="margin:0 0 16px;font-size:18px;color:#1a1a1a">Wekelijkse reservaties-export</h2>
    <p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#333">
      Bijgevoegd vind je een CSV-overzicht van alle reservaties vanaf vandaag
      (${fmtDatumNl(vandaagIso())}), rechtstreeks in Excel te openen.
      ${aantalRijen} reservatie(s) in deze export.
    </p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#777">
      Dit is een automatische, wekelijkse veiligheidsmail — bedoeld als
      vangnet moest het boekingsplatform zelf even niet bereikbaar zijn. Geen
      actie nodig als alles normaal werkt.
    </p>
  `);
}

async function verstuurReservatiesExportMail() {
  if (!mailIsGeconfigureerd()) return;

  // Lazy require om een circulaire require tussen routes/boekingen.js en
  // deze module te vermijden (boekingen.js vereist op zijn beurt niets van
  // hier) — pas ingeladen op het moment dat de mail effectief verstuurd wordt.
  const { genereerBoekingenCsv } = require('../routes/boekingen');
  const { csv, aantalRijen } = await genereerBoekingenCsv({ vanaf: vandaagIso() });

  const { rows: admins } = await db.query('SELECT email FROM admins WHERE email IS NOT NULL');
  if (!admins.length) return;

  const html = await bouwMailInhoud(aantalRijen);
  const bijlage = {
    naam: `belair-reservaties-${vandaagIso()}.csv`,
    mimetype: 'text/csv',
    dataBase64: Buffer.from(csv, 'utf8').toString('base64'),
  };

  for (const admin of admins) {
    try {
      await verstuurMail({
        naar: admin.email,
        onderwerp: `Belair-Fun — wekelijkse reservaties-export (${aantalRijen} boekingen)`,
        html,
        bijlagen: [bijlage],
      });
    } catch (err) {
      // Eén falende admin-mail (bv. een oud/fout e-mailadres) mag de rest
      // niet blokkeren — gewoon loggen en doorgaan met de volgende admin.
      console.warn(`[reservatiesExportMail] versturen naar ${admin.email} mislukt:`, err.message);
    }
  }

  await db.query(
    `UPDATE platform_instellingen SET laatste_reservaties_export_op = now() WHERE id = true`
  );
}

// Zelfde opzet als startPeriodiekeVolledigeBackup() in volledigeBackupSync.js,
// maar tegen de wekelijkse drempel i.p.v. 3-dagelijks.
function startPeriodiekeReservatiesExportMail() {
  if (!mailIsGeconfigureerd()) return;
  const taak = async () => {
    try {
      const { rows } = await db.query(
        'SELECT laatste_reservaties_export_op FROM platform_instellingen WHERE id = true'
      );
      const laatsteOp = rows[0] && rows[0].laatste_reservaties_export_op;
      const drempelMs = INTERVAL_DAGEN * 24 * 60 * 60 * 1000;
      if (laatsteOp && Date.now() - new Date(laatsteOp).getTime() < drempelMs) return;
      await verstuurReservatiesExportMail();
    } catch (err) {
      console.warn('[reservatiesExportMail] wekelijkse export-mail mislukt:', err.message);
    }
  };
  taak(); // meteen bij opstart ook al eens checken, niet pas na een uur
  setInterval(taak, 60 * 60 * 1000);
}

module.exports = { verstuurReservatiesExportMail, startPeriodiekeReservatiesExportMail };
