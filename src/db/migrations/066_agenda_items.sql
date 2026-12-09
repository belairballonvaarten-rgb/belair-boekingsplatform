-- Losse, persoonlijke agendapunten op de Planning-pagina (op vraag van
-- Jonas: bv. "we nemen deel aan een beurs") — puur een titel + optionele
-- omschrijving over een periode (1 dag of meerdere), los van
-- boekingen/klanten/leveringen/voertuigen. Zelfde filosofie als todo_items
-- (zie migratie 057): bewust eenvoudig gehouden.
CREATE TABLE agenda_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titel TEXT NOT NULL,
  omschrijving TEXT,
  datum_start DATE NOT NULL,
  datum_einde DATE NOT NULL,
  aangemaakt_op TIMESTAMPTZ NOT NULL DEFAULT now(),
  bijgewerkt_op TIMESTAMPTZ NOT NULL DEFAULT now()
);
