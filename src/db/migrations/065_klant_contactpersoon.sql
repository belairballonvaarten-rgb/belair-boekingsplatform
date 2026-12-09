-- Contactpersoon bij bedrijfsklanten: op vraag van Jonas, zodat bij een
-- bedrijf (klant_type = 'bedrijf') ook meteen de naam van de contactpersoon
-- vastgelegd kan worden, naast de bedrijfsnaam zelf.
ALTER TABLE klanten
  ADD COLUMN contactpersoon TEXT;
