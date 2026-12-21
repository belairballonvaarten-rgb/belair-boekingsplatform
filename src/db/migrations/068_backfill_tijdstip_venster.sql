-- Backfill: bestaande boekingen waarbij de klant een TIJDSVAK koos (bv.
-- "Tussen 09:00 en 11:00 uur") i.p.v. een exact kwartiertijdstip, kregen tot
-- nu toe geen leveringstijd/afhaaltijd (want TIJDSTIP_HHMM_PATROON herkent
-- enkel een letterlijk "HH:MM"). Daardoor viel de admin-UI terug op een
-- vaste, misleidende standaardwaarde (08:00 bij levering, 20:00 bij
-- afhaling — zie genereerStandaardTijd() in public/js/app.js) die niets met
-- de effectief gekozen voorkeur te maken had.
--
-- Op vraag van Jonas: bij een tijdsvak nemen we voortaan het MIDDEN ervan
-- (bv. "Tussen 09:00 en 11:00 uur" -> 10:00) als leveringstijd/afhaaltijd —
-- zie ook berekenTijdstipUitVoorkeur() in src/utils/tijdstip.js, die dezelfde
-- regex/berekening gebruikt voor NIEUWE boekingen. Deze migratie herstelt
-- enkel bestaande, al aangemaakte boekingen met dat patroon.
--
-- Veiligheidsregels: een leveringstijd/afhaaltijd die al een waarde heeft
-- (dus al eens concreet ingesteld werd, hoe dan ook) wordt NOOIT overschreven,
-- en een leverdatum_afwijkend/afhaaldatum_afwijkend (zie migratie 056) laten
-- we links liggen — die kant koos Jonas zelf bewust af, dat herberekenen we
-- hier niet automatisch mee.
--
-- Terzelfdertijd ook het andere, kleinere gat gedicht: een boeking die
-- rechtstreeks via het webformulier binnenkwam met een EXACT kwartiertijdstip
-- (bv. "14:30") kreeg tot nu toe OOK geen leveringen-rij (zie
-- src/routes/webinzendingen.js, dat voordien enkel boekingen/producten
-- aanmaakte, geen leveringen-rij) — die exacte waarde wordt hier dus even
-- goed alsnog overgenomen, niet enkel de tijdsvakken.
DO $$
DECLARE
  rec RECORD;
  m text[];
  start_min int;
  eind_min int;
  midden_min int;
  lev_tijd timestamp;
  afh_tijd timestamp;
BEGIN
  FOR rec IN
    SELECT b.id,
           b.voorkeur_tijdstip_levering, b.voorkeur_tijdstip_afhaling,
           to_char(b.gewenste_datum_start, 'YYYY-MM-DD') AS datum_start,
           to_char(b.gewenste_datum_einde, 'YYYY-MM-DD') AS datum_einde,
           l.leveringstijd, l.afhaaltijd,
           COALESCE(l.leverdatum_afwijkend, false) AS leverdatum_afwijkend,
           COALESCE(l.afhaaldatum_afwijkend, false) AS afhaaldatum_afwijkend
    FROM boekingen b
    LEFT JOIN leveringen l ON l.boeking_id = b.id
  LOOP
    lev_tijd := NULL;
    afh_tijd := NULL;

    IF rec.leveringstijd IS NULL AND NOT rec.leverdatum_afwijkend THEN
      IF rec.voorkeur_tijdstip_levering ~ '^([01]\d|2[0-3]):(00|15|30|45)$' THEN
        lev_tijd := (rec.datum_start || ' ' || rec.voorkeur_tijdstip_levering)::timestamp;
      ELSE
        m := regexp_match(lower(COALESCE(rec.voorkeur_tijdstip_levering, '')), 'tussen\s+(\d{1,2}):(\d{2})\s+en\s+(\d{1,2}):(\d{2})\s+uur');
        IF m IS NOT NULL THEN
          start_min := m[1]::int * 60 + m[2]::int;
          eind_min := m[3]::int * 60 + m[4]::int;
          IF eind_min <= start_min THEN eind_min := eind_min + 24 * 60; END IF;
          midden_min := (round(((start_min + eind_min) / 2.0) / 15) * 15)::int % (24 * 60);
          lev_tijd := (rec.datum_start || ' ' || lpad((midden_min / 60)::text, 2, '0') || ':' || lpad((midden_min % 60)::text, 2, '0'))::timestamp;
        END IF;
      END IF;
    END IF;

    IF rec.afhaaltijd IS NULL AND NOT rec.afhaaldatum_afwijkend THEN
      IF rec.voorkeur_tijdstip_afhaling ~ '^([01]\d|2[0-3]):(00|15|30|45)$' THEN
        afh_tijd := (rec.datum_einde || ' ' || rec.voorkeur_tijdstip_afhaling)::timestamp;
      ELSE
        m := regexp_match(lower(COALESCE(rec.voorkeur_tijdstip_afhaling, '')), 'tussen\s+(\d{1,2}):(\d{2})\s+en\s+(\d{1,2}):(\d{2})\s+uur');
        IF m IS NOT NULL THEN
          start_min := m[1]::int * 60 + m[2]::int;
          eind_min := m[3]::int * 60 + m[4]::int;
          IF eind_min <= start_min THEN eind_min := eind_min + 24 * 60; END IF;
          midden_min := (round(((start_min + eind_min) / 2.0) / 15) * 15)::int % (24 * 60);
          afh_tijd := (rec.datum_einde || ' ' || lpad((midden_min / 60)::text, 2, '0') || ':' || lpad((midden_min % 60)::text, 2, '0'))::timestamp;
        END IF;
      END IF;
    END IF;

    IF lev_tijd IS NOT NULL OR afh_tijd IS NOT NULL THEN
      INSERT INTO leveringen (boeking_id, leveringstijd, afhaaltijd)
      VALUES (rec.id, lev_tijd, afh_tijd)
      ON CONFLICT (boeking_id) DO UPDATE SET
        leveringstijd = COALESCE(leveringen.leveringstijd, EXCLUDED.leveringstijd),
        afhaaltijd = COALESCE(leveringen.afhaaltijd, EXCLUDED.afhaaltijd);
    END IF;
  END LOOP;
END $$;
