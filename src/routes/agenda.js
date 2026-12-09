// Losse, persoonlijke agendapunten op de Planning-pagina (zie migratie 066)
// — bv. "we nemen deel aan een beurs": een titel + optionele omschrijving
// over een periode (1 dag of meerdere), los van boekingen/klanten/
// leveringen/voertuigen. Bewust een heel eenvoudige lijst, zelfde filosofie
// als todo_items (src/routes/todo.js).
const express = require('express');
const db = require('../db');
const { vereistIngelogd } = require('../middleware/auth');
const { asyncHandler } = require('../utils/asyncHandler');

const router = express.Router();
router.use(vereistIngelogd);

const isoRegex = /^\d{4}-\d{2}-\d{2}$/;

// Zelfde twee weergavemodi als Planning (src/routes/planning.js): één
// specifieke dag (?datum=), of een periode (?vanaf=&tot=) — een item telt
// mee zodra het overlapt met de opgevraagde dag/periode, ongeacht of het
// er volledig binnen valt.
router.get('/', asyncHandler(async (req, res) => {
  const vanaf = isoRegex.test(req.query.vanaf || '') ? req.query.vanaf : null;
  const tot = isoRegex.test(req.query.tot || '') ? req.query.tot : null;
  if (vanaf && tot) {
    const { rows } = await db.query(
      `SELECT * FROM agenda_items WHERE datum_start <= $2 AND datum_einde >= $1 ORDER BY datum_start, titel`,
      [vanaf, tot]
    );
    return res.json(rows);
  }
  const datum = isoRegex.test(req.query.datum || '') ? req.query.datum : new Date().toISOString().slice(0, 10);
  const { rows } = await db.query(
    `SELECT * FROM agenda_items WHERE datum_start <= $1 AND datum_einde >= $1 ORDER BY titel`,
    [datum]
  );
  res.json(rows);
}));

router.post('/', asyncHandler(async (req, res) => {
  const titel = (req.body.titel || '').trim();
  const omschrijving = (req.body.omschrijving || '').trim() || null;
  const datumStart = isoRegex.test(req.body.datum_start || '') ? req.body.datum_start : null;
  // Geen einddatum meegegeven? Dan is het een item van 1 dag.
  const datumEinde = isoRegex.test(req.body.datum_einde || '') ? req.body.datum_einde : datumStart;
  if (!titel) return res.status(400).json({ fout: 'Titel is verplicht' });
  if (!datumStart) return res.status(400).json({ fout: 'datum_start (JJJJ-MM-DD) is verplicht' });
  if (datumEinde < datumStart) return res.status(400).json({ fout: 'Einddatum mag niet vóór de startdatum liggen' });

  const { rows } = await db.query(
    `INSERT INTO agenda_items (titel, omschrijving, datum_start, datum_einde)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [titel, omschrijving, datumStart, datumEinde]
  );
  res.status(201).json(rows[0]);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const { rows: bestaandeRows } = await db.query('SELECT * FROM agenda_items WHERE id = $1', [req.params.id]);
  if (!bestaandeRows[0]) return res.status(404).json({ fout: 'Item niet gevonden' });
  const bestaande = bestaandeRows[0];

  const titel = req.body.titel !== undefined ? (req.body.titel || '').trim() : bestaande.titel;
  if (!titel) return res.status(400).json({ fout: 'Titel mag niet leeg zijn' });
  const omschrijving = req.body.omschrijving !== undefined ? ((req.body.omschrijving || '').trim() || null) : bestaande.omschrijving;
  const datumStart = req.body.datum_start !== undefined
    ? (isoRegex.test(req.body.datum_start || '') ? req.body.datum_start : bestaande.datum_start)
    : bestaande.datum_start;
  const datumEinde = req.body.datum_einde !== undefined
    ? (isoRegex.test(req.body.datum_einde || '') ? req.body.datum_einde : bestaande.datum_einde)
    : bestaande.datum_einde;
  if (datumEinde < datumStart) return res.status(400).json({ fout: 'Einddatum mag niet vóór de startdatum liggen' });

  const { rows } = await db.query(
    `UPDATE agenda_items SET titel = $1, omschrijving = $2, datum_start = $3, datum_einde = $4, bijgewerkt_op = now()
     WHERE id = $5 RETURNING *`,
    [titel, omschrijving, datumStart, datumEinde, req.params.id]
  );
  res.json(rows[0]);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const { rows } = await db.query('DELETE FROM agenda_items WHERE id = $1 RETURNING id', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ fout: 'Item niet gevonden' });
  res.status(204).end();
}));

module.exports = router;
