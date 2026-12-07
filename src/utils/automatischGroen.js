const db = require('../db');
const { berekenPrijstabel } = require('./prijstabel');

// Statussen van waaruit automatisch doorschakelen naar "groen" zinvol is — een
// nog niet geaccepteerde aanvraag of een geweigerde boeking mag hier nooit
// zomaar groen van worden, ook niet als afhaling_voltooid toevallig true staat
// (bv. hersteld na een foutieve afhaling-markering). Een reeds groene status
// wordt hier bewust NOOIT overschreven/teruggezet.
const STATUSSEN_WAARVAN_AUTO_GROEN_MAG = ['geaccepteerd', 'ingepland', 'bevestigd', 'betaalverzoek_verstuurd', 'betaald_deels'];

// Jonas: wanneer de afhaling (vanuit de leveringen-app/crew-app, of het
// Dashboard-vinkje) als voltooid gemarkeerd wordt EN het saldo staat op dat
// moment al op 0 (bv. omdat de betaling er al vóór de afhaling inzat), mag de
// boeking automatisch naar "Betaald (volledig)" springen (= groen in het
// reservatie-overzicht) — zonder dat Jonas dit nog apart manueel moet
// aanvinken. Bewust GEEN wijziging als er nog een openstaand saldo is (dan
// blijft de normale "betaalverzoek sturen"-flow gewoon van toepassing), en
// bewust geen automatische betaling_transacties-regel hier (er is al betaald,
// er valt niets nieuws te registreren) — enkel de zichtbare status/kleur volgt
// alsnog, net als bij een manuele statuswijziging.
async function probeerAutomatischGroenTeMarkeren(boekingId, reden) {
  const { rows } = await db.query('SELECT status FROM boekingen WHERE id = $1', [boekingId]);
  const boeking = rows[0];
  if (!boeking || !STATUSSEN_WAARVAN_AUTO_GROEN_MAG.includes(boeking.status)) return false;

  const prijstabel = await berekenPrijstabel(boekingId);
  if (prijstabel.saldo_openstaand > 0.01) return false;

  await db.query(`UPDATE boekingen SET status = 'betaald_volledig', bijgewerkt_op = now() WHERE id = $1`, [boekingId]);
  await db.query(
    `INSERT INTO boeking_status_historiek (boeking_id, van_status, naar_status, opmerking)
     VALUES ($1, $2, 'betaald_volledig', $3)`,
    [boekingId, boeking.status, reden || 'Automatisch op groen gezet: afhaling voltooid en saldo stond al op 0']
  );
  return true;
}

module.exports = { probeerAutomatischGroenTeMarkeren };
