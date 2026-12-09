-- Twee nieuwe, aparte back-up-mechanismen (op vraag van Jonas, bovenop de
-- bestaande dagelijkse planning-back-up uit migratie 059):
-- 1) Een volledige databank-back-up (ALLE tabellen, niet enkel de planning)
--    om de 3 dagen naar Dropbox, zie utils/volledigeBackupSync.js.
-- 2) Een wekelijkse e-mail naar de administrator met een Excel/CSV-export
--    van de eerstkomende reservaties, als vangnet moest het platform zelf
--    onbereikbaar zijn, zie utils/reservatiesExportMail.js.
-- Beide onthouden hier wanneer ze voor het laatst liepen, zodat de
-- periodieke check (elk uur, zelfde "vangnet"-patroon als de bestaande
-- Dropbox-/leveringen-app-sync) weet of het alweer tijd is.
ALTER TABLE platform_instellingen
  ADD COLUMN laatste_volledige_backup_op TIMESTAMPTZ,
  ADD COLUMN laatste_reservaties_export_op TIMESTAMPTZ;
