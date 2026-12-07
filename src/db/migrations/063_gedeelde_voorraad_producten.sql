-- Jonas: "Popart 2 delen" en "Popart 3 delen" zijn twee aparte producten in
-- het systeem, elk met hun eigen max_boekingen_per_dag/voorraad, maar fysiek
-- delen ze dezelfde sets (een "3 delen"-verhuur gebruikt een volledige set,
-- een "2 delen"-verhuur gebruikt 2 van de 3 stukken van diezelfde set — het
-- 3de stuk ligt dan ongebruikt, maar die set is niet meer vrij voor een "3
-- delen"-boeking). Concreet voorbeeld van Jonas: "wanneer er een Popart
-- 3-delig gehuurd wordt, dat er een beschikbaarheid weg valt bij de 2-delige
-- versie" — en omgekeerd evengoed, want een "2 delen"-verhuur maakt diezelfde
-- set ook onbruikbaar voor een "3 delen"-boeking.
--
-- Eén nullable self-referencing kolom volstaat (bevestigd voldoende voor dit
-- geval: telkens een koppeling tussen precies 2 producten) — de koppeling
-- hoeft maar op ÉÉN van beide producten ingevuld te worden, de
-- beschikbaarheids-logica (utils/beschikbaarheid.js) past dit symmetrisch toe
-- in beide richtingen, ongeacht op welke van de twee de kolom staat.
ALTER TABLE producten
  ADD COLUMN deelt_voorraad_met_product_id UUID REFERENCES producten(id) ON DELETE SET NULL;
