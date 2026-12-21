-- Automatisch een geldige Belgische gestructureerde mededeling (OGM/VCS,
-- mod97) genereren bij elk betaalverzoek via EenvoudigFactureren (op vraag
-- van Jonas) — i.p.v. te vertrouwen op de automatische-generatie-optie in
-- zijn EenvoudigFactureren-account zelf (Modules > Opties, enkel bevestigd
-- voor facturen, niet expliciet voor betaalverzoeken), genereren we 'm hier
-- zelf en geven 'm expliciet mee in het 'structured_message'-veld (zie
-- genereerGestructureerdeMededeling() in utils/eenvoudigFactureren.js).
--
-- volgend_mededeling_nummer: de 10-cijferige basis (vóór de 2
-- controlecijfers) voor de VOLGENDE mededeling — telkens atomisch opgehoogd
-- bij het aanmaken ervan, zodat 2 gelijktijdige betaalverzoeken nooit
-- dezelfde mededeling krijgen. Start op 1 (willekeurig gekozen, geen
-- verplicht formaat vanuit de bank zelf).
ALTER TABLE platform_instellingen
  ADD COLUMN IF NOT EXISTS volgend_mededeling_nummer BIGINT NOT NULL DEFAULT 1;

-- Laatst gegenereerde mededeling bewaren op de boeking zelf (leesbaar
-- +++xxx/xxxx/xxxxx+++-formaat) — zodat Jonas (en eventueel de klant, via een
-- toekomstige mailtemplate) deze ook in het dossier zelf ziet staan, niet
-- enkel op het EenvoudigFactureren-document zelf.
ALTER TABLE boekingen ADD COLUMN IF NOT EXISTS laatste_gestructureerde_mededeling TEXT;
