// Belair-boekingsplatform — beheerscherm (vanilla JS, geen framework nodig)

const STATUS_LABELS = {
  nieuw: 'Nieuw',
  in_behandeling: 'In behandeling',
  geaccepteerd: 'Geaccepteerd',
  geweigerd: 'Geweigerd',
  ingepland: 'Ingepland',
  bevestigd: 'Bevestigd',
  betaalverzoek_verstuurd: 'Betaalverzoek verstuurd',
  betaald_deels: 'Betaald (deels)',
  betaald_volledig: 'Betaald (volledig)',
  gefactureerd: 'Gefactureerd',
  voldaan_manueel: 'Voldaan manueel',
};

// Kleurcode per status — op vraag van Jonas de uniforme 5-stappen/4-kleuren-
// werkflow: rood = aanvraag nog bij Jonas, in behandeling/controle (stap 1-2);
// oranje = aanvraagbevestiging verstuurd, wacht op bevestiging klant (stap 3 —
// dit is een AFGELEIDE kleur, zie effectieveStatusKleur hieronder, want de
// status zelf verandert pas bij een echte klant-reactie); geel = klant
// bevestigd t.e.m. betaalverzoek/gedeeltelijk betaald, wacht op volledige
// betaling (stap 4); groen = volledig betaald/gefactureerd, klaar voor
// levering (stap 5); grijs = geweigerd.
const STATUS_KLEUR = {
  nieuw: 'rood',
  in_behandeling: 'rood',
  geaccepteerd: 'rood',
  ingepland: 'rood',
  bevestigd: 'geel',
  betaalverzoek_verstuurd: 'geel',
  betaald_deels: 'geel',
  betaald_volledig: 'groen',
  gefactureerd: 'groen',
  voldaan_manueel: 'groen',
  geweigerd: 'grijs',
};

// Statussen waar de hierboven afgesproken "oranje" fase (stap 3: aanvraagmail
// verstuurd, wacht op reactie klant) als AFGELEIDE kleur bovenop de basiskleur
// (rood) komt — gebaseerd op laatste_mail_verstuurd_op (zie BOEKINGEN_OVERZICHT_SELECT
// in routes/boekingen.js, of client-side afgeleid uit b.communicatie in het
// dossier — zie laatsteUitgaandeMailOp hieronder). Zodra de klant zelf reageert
// springt de echte status door naar 'bevestigd' (geel) en verdwijnt dit weer.
const STATUS_MET_AFGELEIDE_ORANJE = ['nieuw', 'in_behandeling', 'geaccepteerd', 'ingepland'];
function effectieveStatusKleur(status, laatsteMailVerstuurdOp) {
  if (STATUS_MET_AFGELEIDE_ORANJE.includes(status) && laatsteMailVerstuurdOp) return 'oranje';
  return STATUS_KLEUR[status] || 'grijs';
}

// Zoekt de datum van de laatst verstuurde uitgaande mail (bv. de aanvraag-
// bevestiging) in een communicatie-array — gebruikt in het dossier (zie
// openDetail), waar laatste_mail_verstuurd_op niet rechtstreeks meekomt met de
// boeking zelf (enkel het Reservatieoverzicht/Aanvragen-inbox hebben dat al
// klaarstaan via de server-query). communicatie staat al DESC gesorteerd op
// aangemaakt_op, dus de eerste match is meteen de laatste.
function laatsteUitgaandeMailOp(communicatie) {
  const laatste = (communicatie || []).find((c) => c.type === 'email' && c.richting === 'uitgaand');
  return laatste ? laatste.aangemaakt_op : null;
}

// De letterlijke status "Betaald (volledig)" garandeert niet dat het saldo ook
// echt op 0 staat — Jonas kan via de statusbalk bewust rechtstreeks naar de
// fase "Klaar voor levering" springen zonder het betaalverzoek-tussenstapje te
// doorlopen. Overal waar de status als badge/pill getoond wordt (dossier,
// boekingenoverzicht, ...) moet dit dan ook duidelijk zijn — dezelfde regel
// die de statusbalk zelf al gebruikt (zie statusStepperHtml hieronder).
// saldoOpenstaand is optioneel: enkel meegeven waar het gekend is.
// laatsteMailVerstuurdOp is ook optioneel: enkel meegeven waar gekend (zie
// effectieveStatusKleur hierboven) — toont dan "Wacht op bevestiging klant"
// i.p.v. de gewone statusnaam, i.p.v. op elkaar afgestemd te houden met de kleur.
function weergaveStatusLabel(status, saldoOpenstaand, laatsteMailVerstuurdOp) {
  if (['betaald_volledig', 'gefactureerd', 'voldaan_manueel'].includes(status)
    && saldoOpenstaand != null && Number(saldoOpenstaand) > 0.01) {
    return 'Klaar voor levering (open saldo)';
  }
  if (STATUS_MET_AFGELEIDE_ORANJE.includes(status) && laatsteMailVerstuurdOp) {
    return 'Wacht op bevestiging klant';
  }
  return STATUS_LABELS[status];
}

function statusPillHtml(status, saldoOpenstaand, laatsteMailVerstuurdOp) {
  return `<span class="status-pill status-${effectieveStatusKleur(status, laatsteMailVerstuurdOp)}">${weergaveStatusLabel(status, saldoOpenstaand, laatsteMailVerstuurdOp)}</span>`;
}

// Eenvoudige betaald/niet-betaald-pill — gebruikt op het Dashboard zodra een
// levering/afhaling al voltooid is. Op dat moment is "Klaar voor levering
// (open saldo)" (zie weergaveStatusLabel hierboven) een onmogelijke/verwarrende
// tekst — het is al geleverd — dus tonen we in plaats daarvan gewoon of het
// openstaand saldo nog openstaat, los van de volledige boekingsstatus.
function betaalPillHtml(saldoOpenstaand) {
  const openstaand = saldoOpenstaand != null && Number(saldoOpenstaand) > 0.01;
  return openstaand
    ? '<span class="status-pill status-rood">Niet betaald</span>'
    : '<span class="status-pill status-groen">Betaald</span>';
}

// Compacte kleurstip i.p.v. de volledige statustekst — op vraag van Jonas voor
// het Reservatieoverzicht (daar staat de kleurenlegende al bovenaan de tabel,
// dus de tekst zelf hoeft niet meer in elke rij herhaald te worden). De naam
// blijft wel als tooltip beschikbaar.
function statusKleurDotHtml(status, saldoOpenstaand, laatsteMailVerstuurdOp) {
  const titel = weergaveStatusLabel(status, saldoOpenstaand, laatsteMailVerstuurdOp);
  return `<span class="status-kleur-stip status-kleur-${effectieveStatusKleur(status, laatsteMailVerstuurdOp)}" title="${titel}"></span>`;
}

// Kleine, kort-zichtbare bevestiging onderaan het scherm — vooral bedoeld voor
// acties die meteen een volledige herrender veroorzaken (zoals de periode- of
// prijs-kalender/invoer in het dossier), zodat Jonas zeker weet dat een wijziging
// ook echt is opgeslagen, zelfs al verdwijnt de rest van het scherm meteen erna.
function toonToast(bericht) {
  let el = document.getElementById('globale-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'globale-toast';
    document.body.appendChild(el);
  }
  el.textContent = `✓ ${bericht}`;
  el.classList.remove('toast-zichtbaar');
  // Force reflow zodat de transitie ook opnieuw start bij een snel opeenvolgende toast.
  void el.offsetWidth;
  el.classList.add('toast-zichtbaar');
  clearTimeout(el._verbergTimer);
  el._verbergTimer = setTimeout(() => el.classList.remove('toast-zichtbaar'), 2200);
}

// Sterretje bij een speciaal verzoek — bedoeld om achteraan de reservatiebalk
// (kaart/rij) te staan, los van de statuskleur die de rand/achtergrond gebruikt.
function speciaalSterHtml(b) {
  if (!b.speciaal_verzoek) return '';
  const titel = b.speciaal_verzoek_notitie ? `Speciaal verzoek: ${b.speciaal_verzoek_notitie}` : 'Speciaal verzoek';
  return `<span class="ster-speciaal" title="${titel.replace(/"/g, '&quot;')}">⭑</span>`;
}

// Aantal dagen zonder reactie waarna een aanvraag als "opvolgen nodig"
// getoond wordt in de Aanvragen-inbox (zie opvolgenBadgeHtml hieronder) — op
// vraag van Jonas: na een verstuurde aanvraagbevestiging is het moeilijk
// manueel bij te houden wie nog niet gereageerd heeft.
const OPVOLGEN_NA_DAGEN = 5;

// Waarschuwing op een aanvraag-kaart wanneer er al een uitgaande mail
// verstuurd is (bv. de aanvraagbevestiging) maar de klant nog niet
// gereageerd heeft (status staat nog op 'nieuw'/'in_behandeling') én dat al
// OPVOLGEN_NA_DAGEN dagen geleden is. Puur een visuele seintje — Jonas volgt
// zelf op (bellen/mailen), er gebeurt verder niets automatisch.
function opvolgenBadgeHtml(b) {
  if (!b.laatste_mail_verstuurd_op) return '';
  const dagenGeleden = Math.floor((Date.now() - new Date(b.laatste_mail_verstuurd_op).getTime()) / (1000 * 60 * 60 * 24));
  if (dagenGeleden < OPVOLGEN_NA_DAGEN) return '';
  return `<p class="opvolgen-badge">⚠ Al ${dagenGeleden} dagen geen reactie na laatste mail — opvolgen!</p>`;
}

// Productenkolom in het Reservatieoverzicht: bij veel producten in 1 boeking
// werd deze kolom veel te breed (de volledige lijst stond er zo in). Toont nu
// max. 2 namen, en bij meer een "…" die je met een klik openklapt.
function producttenKolomHtml(namenString) {
  const namen = (namenString || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!namen.length) return '—';
  if (namen.length <= 2) return namen.join(', ');
  const zichtbaar = namen.slice(0, 2).join(', ');
  return `<details class="producten-kolom-meer">
    <summary>${zichtbaar}, … <span class="producten-kolom-aantal">(+${namen.length - 2})</span></summary>
    <div class="producten-kolom-volledig">${namen.join('<br>')}</div>
  </details>`;
}

// Drie grote fases voor de statusbalk bovenaan het dossier — een vereenvoudigde,
// visuele samenvatting van de fijnmazigere TOEGELATEN_OVERGANGEN-statemachine
// hieronder, uniform met de kleuren in STATUS_KLEUR hierboven. "Geweigerd"
// valt hier los van buiten. Fase 0 ("In verwerking") toont zelf nog een
// afgeleide oranje sub-kleur zodra de aanvraagmail al verstuurd is (zie
// effectieveStatusKleur), vandaar dat ZIJN kleur hier enkel de basis (rood) is.
const STATUS_FASEN = [
  { label: 'In verwerking', kleur: 'rood', statussen: ['nieuw', 'in_behandeling', 'geaccepteerd', 'ingepland'] },
  { label: 'Bevestiging / betaling', kleur: 'geel', statussen: ['bevestigd', 'betaalverzoek_verstuurd', 'betaald_deels'] },
  { label: 'Klaar voor levering', kleur: 'groen', statussen: ['betaald_volledig', 'gefactureerd', 'voldaan_manueel'] },
];

// saldoOpenstaand is optioneel: enkel gekend/relevant in het dossier zelf (niet in
// de kleinere kaarten/rijen in de aanvragen-inbox of het overzicht). Wanneer de
// actieve fase "Klaar voor levering" is, tonen we tussen haakjes of dit ook
// effectief (al) volledig betaald is — want de status alleen garandeert dat niet,
// zeker niet als een tussenstap (zoals het betaalverzoek) bewust overgeslagen werd.
// De drie grote fase-knoppen zijn klikbaar: een klik op een andere fase springt
// er meteen naartoe (voorste status van die fase), en een klik op de reeds
// actieve fase "deselecteert" ze weer — terug naar de laatste status van de
// vorige fase. Zo kan Jonas ook makkelijk terug naar een vorige status zonder
// een aparte "wijzig status"-knop/keuzelijst. "Geweigerd" is een aparte knop
// die altijd zichtbaar blijft (ook als het niet de actieve status is), zodat
// je er zowel naartoe als vanaf kan schakelen.
function statusStepperHtml(status, saldoOpenstaand, laatsteMailVerstuurdOp) {
  const huidigeIndex = STATUS_FASEN.findIndex((f) => f.statussen.includes(status));
  const stappenHtml = STATUS_FASEN.map((f, i) => {
    let klasse = 'stepper-stap';
    let label = f.label;
    if (huidigeIndex >= 0 && i < huidigeIndex) klasse += ' stepper-voltooid';
    else if (i === huidigeIndex) {
      // Fase 0 ("In verwerking") toont oranje i.p.v. rood zodra er al een
      // aanvraagbevestigingsmail verstuurd is (zie effectieveStatusKleur) —
      // "Wacht op bevestiging klant" i.p.v. de gewone fasenaam.
      const kleur = i === 0 ? effectieveStatusKleur(status, laatsteMailVerstuurdOp) : f.kleur;
      if (i === 0 && kleur === 'oranje') label = 'Wacht op bevestiging klant';
      klasse += ` stepper-actief stepper-${kleur}`;
      if (i === STATUS_FASEN.length - 1 && saldoOpenstaand != null) {
        label += Number(saldoOpenstaand) > 0.01 ? ' (open saldo)' : ' (betaald)';
      }
    }
    return `<button type="button" class="${klasse}" data-fase="${i}">${label}</button>`;
  }).join('<span class="stepper-pijl">›</span>');
  const geweigerdKlasse = status === 'geweigerd' ? 'stepper-stap stepper-actief stepper-grijs' : 'stepper-stap stepper-geweigerd-optie';
  return `<div class="status-stepper">${stappenHtml}<span class="stepper-pijl">›</span><button type="button" class="${geweigerdKlasse}" data-fase="geweigerd">✕ Geweigerd</button></div>`;
}

// Voorgestelde/logische volgende stappen per status — dit is enkel nog de leidraad
// voor de snelknoppen in de UI (het gangbare pad), GEEN harde blokkade meer: Jonas
// kan via de "Andere status instellen"-keuzelijst hieronder ten allen tijde vrij
// naar eender welke status overschakelen, ook een stap overslaan (bv. voor een
// vaste klant meteen naar "klaar voor levering" zonder betaalverzoek). De server
// aanvaardt dit ook (enkel een check dat de status geldig/gekend is).
const TOEGELATEN_OVERGANGEN = {
  nieuw: ['in_behandeling', 'geaccepteerd', 'geweigerd'],
  in_behandeling: ['geaccepteerd', 'geweigerd'],
  geaccepteerd: ['ingepland', 'geweigerd'],
  ingepland: ['bevestigd'],
  bevestigd: ['betaalverzoek_verstuurd'],
  betaalverzoek_verstuurd: ['betaald_deels', 'betaald_volledig'],
  betaald_deels: ['betaald_volledig', 'gefactureerd', 'voldaan_manueel'],
  betaald_volledig: ['gefactureerd', 'voldaan_manueel'],
  geweigerd: [],
  gefactureerd: [],
  voldaan_manueel: [],
};

async function api(pad, opties = {}) {
  const resp = await fetch(pad, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...opties,
  });
  let data = null;
  try { data = await resp.json(); } catch (_) { /* geen JSON-body */ }
  if (resp.status === 401 && pad !== '/api/auth/me' && pad !== '/api/auth/login') {
    // Sessie is (ondertussen) verlopen of ongeldig: toon meteen het inlogscherm
    // opnieuw, in plaats van dat de rest van de pagina stil blijft hangen of leeg lijkt.
    document.getElementById('login-fout').textContent = 'Je sessie is verlopen. Log opnieuw in.';
    toonLogin();
  }
  if (!resp.ok) {
    const fout = new Error((data && data.fout) || `Fout (${resp.status})`);
    fout.data = data;
    fout.status = resp.status;
    throw fout;
  }
  return data;
}

// Overboeken: een product mag dubbel geboekt worden (bv. 's morgens nog
// afhalen bij klant A en diezelfde namiddag al terug plaatsen bij klant B) —
// dit wordt niet zomaar stilzwijgend toegelaten, maar enkel na expliciete
// bevestiging door Jonas, zodra de normale beschikbaarheidscheck een conflict
// vond (409, "Niet beschikbaar..."). Zo'n overboeking blijft daarna overal
// zichtbaar als conflict (zie laadConflictmelding() bij het dossier) i.p.v.
// gewoon onopgemerkt te blijven.
function magOverboekenNaBevestiging(err) {
  if (err.status !== 409 || !err.data || !/^Niet beschikbaar/.test(err.data.fout || '')) return false;
  return confirm(
    `${err.data.fout}\n\nToch doorzetten? Dit product wordt dan dubbel geboekt (overboeking) — dit blijft duidelijk als conflict gemarkeerd bij de betrokken reservatie(s).`
  );
}

// Voert een aanroep uit die op zo'n beschikbaarheidsconflict kan botsen; vraagt
// bij een conflict bevestiging (hierboven) en herhaalt de aanroep dan met
// force_overboeken: true toegevoegd aan de body. Bij elke andere fout, of als
// Jonas annuleert, gooit dit gewoon de oorspronkelijke fout door.
async function apiMetOverboekenRetry(pad, opties, body) {
  try {
    return await api(pad, { ...opties, body: JSON.stringify(body) });
  } catch (err) {
    if (!magOverboekenNaBevestiging(err)) throw err;
    return await api(pad, { ...opties, body: JSON.stringify({ ...body, force_overboeken: true }) });
  }
}

// Vult het gemeente-veld automatisch in zodra een geldige postcode is ingetypt
// EN het gemeente-veld zelf nog leeg staat — zo wordt een reeds ingevulde of
// handmatig aangepaste gemeente nooit overschreven. Faalt de opzoeking (geen
// internet, onbekende postcode, ...), dan gebeurt er gewoon niets: manueel
// invullen blijft altijd mogelijk, zoals voorheen.
async function vulGemeenteAutomatischIn(postcodeVeldId, gemeenteVeldId) {
  const postcodeVeld = document.getElementById(postcodeVeldId);
  const gemeenteVeld = document.getElementById(gemeenteVeldId);
  const postcode = postcodeVeld.value.trim();
  if (gemeenteVeld.value.trim() || !/^\d{4}$/.test(postcode)) return;
  try {
    const { gemeente } = await api(`/api/klanten/postcode-opzoeken/${postcode}`);
    if (gemeente && !gemeenteVeld.value.trim()) gemeenteVeld.value = gemeente;
  } catch (_) {
    // Stil falen — gemeente blijft leeg, manueel invullen kan nog altijd.
  }
}

function fmtDatum(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('nl-BE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtEuro(bedrag) {
  // Jonas: bedragen overal (Dashboard, Statistieken, boekingen, ...) in het
  // Belgische formaat tonen: punt als duizendtal-scheiding, komma voor de
  // centen, bv. "€ 1.234,56" i.p.v. de vorige afgeronde "€ 1235".
  const n = Number(bedrag) || 0;
  return `€ ${n.toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Tijdstip-dropdown voor levering/afhaling (zoals in het oude bookingonline.co.uk-
// systeem): vaste tijdsloten per 15 minuten, met bovenaan een gratis flexibel tijdsvak.
const TIJDSTIP_FLEXIBEL_WAARDE = 'Tussen 07:00 en 12:00 uur (gratis)';

const TIJDSTIP_HHMM_PATROON = /^([01]\d|2[0-3]):(00|15|30|45)$/;

// Losse kwartier-opties (00:00 t/m 23:45), herbruikt door zowel het
// voorkeur-tijdstip-veld in het reservatieformulier als de Dashboard-selects.
function genereerKwartierOpties(geselecteerdeTijd) {
  const opties = [];
  for (let m = 0; m < 24 * 60; m += 15) {
    const uur = String(Math.floor(m / 60)).padStart(2, '0');
    const minuut = String(m % 60).padStart(2, '0');
    const tijd = `${uur}:${minuut}`;
    opties.push(`<option value="${tijd}"${tijd === geselecteerdeTijd ? ' selected' : ''}>${tijd}</option>`);
  }
  return opties.join('');
}

function bouwTijdstipOpties(selectEl, standaardTijd) {
  if (!selectEl) return;
  const isBekendeWaarde = standaardTijd === undefined
    || standaardTijd === TIJDSTIP_FLEXIBEL_WAARDE
    || TIJDSTIP_HHMM_PATROON.test(standaardTijd);

  const opties = [
    `<option value=""${standaardTijd === undefined ? ' selected' : ''}>Geen voorkeur</option>`,
  ];
  if (!isBekendeWaarde) {
    // Een bestaande vrije-tekst waarde (bv. van vóór de vaste tijdslots bestonden)
    // niet stilzwijgend laten verdwijnen als het bewerkformulier opgeslagen wordt
    // zonder dat dit veld aangepast werd.
    opties.push(`<option value="${standaardTijd}" selected>${standaardTijd} (bestaande waarde)</option>`);
  }
  opties.push(`<option value="${TIJDSTIP_FLEXIBEL_WAARDE}">Tussen 07:00 en 12:00 uur (GRATIS)</option>`);
  opties.push(genereerKwartierOpties(standaardTijd));
  selectEl.innerHTML = opties.join('');
}

function naarISO(datum) {
  const jaar = datum.getFullYear();
  const maand = String(datum.getMonth() + 1).padStart(2, '0');
  const dag = String(datum.getDate()).padStart(2, '0');
  return `${jaar}-${maand}-${dag}`;
}

// ============================================================
// LOGIN / SESSIE
// ============================================================
const elLogin = document.getElementById('view-login');
const elShell = document.getElementById('app-shell');

// Wie momenteel is ingelogd — vooral nodig op de Gebruikers-pagina, om jezelf
// niet per ongeluk te kunnen verwijderen (de server blokkeert dit ook, maar
// zo is het meteen duidelijk in de lijst zelf).
let huidigeGebruiker = null;

async function checkSessie() {
  try {
    huidigeGebruiker = await api('/api/auth/me');
    toonApp();
  } catch (_) {
    toonLogin();
  }
}

function toonLogin() {
  elLogin.hidden = false;
  elShell.hidden = true;
}

function toonApp() {
  elLogin.hidden = true;
  elShell.hidden = false;
  Promise.all([laadProductenCache(), laadVoertuigen(), laadMailTemplates()]).then(() => {
    vulBoekingenProductFilter();
    wisselView('dashboard');
  });
  // Ster/badge bij Aanvragen-inbox en Dagoverzicht moeten al zichtbaar zijn
  // zonder dat je die pagina's eerst geopend hebt (Dashboard blijft de
  // standaard-pagina bij het openen van de app) — dus apart en meteen ophalen,
  // en daarna periodiek verversen zolang de app openstaat.
  verversAanvragenBadge();
  verversOnlineBevestigdBadge();
  verversWebinzendingenBadge();
  verversDagoverzichtSter();
  if (!navIndicatorenTimer) {
    navIndicatorenTimer = setInterval(() => {
      verversAanvragenBadge();
      verversOnlineBevestigdBadge();
      verversWebinzendingenBadge();
      verversDagoverzichtSter();
    }, 5 * 60 * 1000);
  }
}
let navIndicatorenTimer = null;

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const wachtwoord = document.getElementById('login-wachtwoord').value;
  const elFout = document.getElementById('login-fout');
  elFout.textContent = '';
  try {
    await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, wachtwoord }) });
    huidigeGebruiker = await api('/api/auth/me');
    toonApp();
  } catch (err) {
    elFout.textContent = 'Ongeldige inloggegevens.';
  }
});

document.getElementById('btn-uitloggen').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  toonLogin();
});

// ============================================================
// NAVIGATIE
// ============================================================
const views = ['dashboard', 'planning', 'dagoverzicht', 'aanvragen', 'online-bevestigd', 'webinzendingen', 'boekingen', 'geweigerd', 'klanten', 'beschikbaarheid', 'nieuwe-boeking', 'producten', 'logboek', 'reservatie-import', 'statistieken', 'gebruikers', 'instellingen', 'crew', 'voertuigen', 'routeplanning', 'boeking-detail', 'klant-detail', 'product-detail'];
// Let op: de 'webinzendingen'-pagina was eerder bewust uit de navigatie gehaald
// (toen puur een "test"-tabblad). De pagina, route en webhook zelf bleven wel
// altijd gewoon bestaan en werken — en een inzending die NIET automatisch kon
// omgezet worden naar een aanvraag (onherkend product, ontbrekende datum, ...)
// landt enkel hier, zonder dat er ergens een melding/badge voor was. Daardoor
// kon zo'n website-reservatie makkelijk onopgemerkt blijven liggen. Daarom nu
// terug in de navigatie, mét badge (zie verversWebinzendingenBadge hieronder).

function huidigeViewNaam() {
  return views.find((v) => v !== 'boeking-detail' && v !== 'product-detail' && !document.getElementById(`view-${v}`).hidden) || 'boekingen';
}

function wisselView(naam) {
  views.forEach((v) => {
    document.getElementById(`view-${v}`).hidden = v !== naam;
  });
  document.querySelectorAll('.navbtn').forEach((btn) => {
    btn.classList.toggle('actief', btn.dataset.view === naam);
  });
  if (naam === 'dashboard') laadDashboard();
  if (naam === 'planning') laadPlanning();
  if (naam === 'dagoverzicht') laadDagoverzicht();
  if (naam === 'aanvragen') laadAanvragen();
  if (naam === 'online-bevestigd') laadOnlineBevestigd();
  if (naam === 'boekingen') laadBoekingenOverzicht();
  if (naam === 'geweigerd') laadGeweigerd();
  if (naam === 'klanten') laadKlantenOverzicht();
  if (naam === 'nieuwe-boeking') verversBeschikbaarheid();
  if (naam === 'beschikbaarheid') laadBeschikbaarheidsoverzicht();
  if (naam === 'producten') laadProductenOverzicht();
  if (naam === 'logboek') laadLogboekOverzicht();
  if (naam === 'statistieken') laadStatistieken();
  if (naam === 'gebruikers') laadGebruikersOverzicht();
  if (naam === 'instellingen') laadInstellingen();
  if (naam === 'crew') { laadCrewOverzicht(); laadBezettingPaneel(); laadCrewLocaties(); }
  if (naam === 'voertuigen') laadVoertuigenBeheerOverzicht();
  if (naam === 'routeplanning') rpOpenen();
  if (naam === 'webinzendingen') laadWebinzendingen();
}

document.querySelectorAll('.navbtn').forEach((btn) => {
  btn.addEventListener('click', () => wisselView(btn.dataset.view));
});

// ============================================================
// DASHBOARD
// ============================================================
// Toont wat er op een gekozen dag te leveren en af te halen is, met een kaart
// bovenaan (indien een Google Maps-sleutel geconfigureerd is) en per kaart een
// eenvoudig invoerveld om het geplande tijdstip aan te passen. Dit tijdstip
// wordt bewaard in de leveringen-tabel — dezelfde die later gekoppeld wordt aan
// de leveringen-app, zodat een live status daar gewoon bovenop kan.
let dashboardKaartInstantie = null;
let dashboardKaartMarkers = [];
let dashboardGoogleMapsLaadPoging = null;
// 'dag' = één specifieke dag (Vandaag/Morgen/de datumkiezer met pijltjes);
// 'bereik' = een periode (Deze week/Vorige week/Vorige maand/Aangepast) —
// dan groeperen de kolommen de kaarten per dag i.p.v. één platte lijst.
let dashboardModus = 'dag';
let dashboardBereikVanaf = null;
let dashboardBereikTot = null;

function dashboardVandaagIso() {
  const nu = new Date();
  nu.setMinutes(nu.getMinutes() - nu.getTimezoneOffset()); // lokale datum, niet UTC
  return nu.toISOString().slice(0, 10);
}

// "Kort overzicht" bovenaan het Dashboard — Boekingen/Waarde per
// Vandaag/Deze week/Deze maand/Dit jaar, telkens met wijziging t.o.v.
// dezelfde periode vorig jaar (o.b.v. wanneer de aanvraag binnenkwam, niet
// de leverdatum — zie routes/statistieken.js -> GET /kort-overzicht). Staat
// los van de datum/periode die hierboven in de datumkiezer gekozen is: dit
// blokje toont altijd "nu", dus enkel laden bij het openen van het Dashboard.
async function laadKortOverzicht() {
  const wrap = document.getElementById('kort-overzicht');
  if (!wrap) return;
  try {
    const data = await api('/api/statistieken/kort-overzicht');
    ['vandaag', 'week', 'maand', 'jaar'].forEach((periode) => {
      const tegel = wrap.querySelector(`[data-ko="${periode}"]`);
      if (!tegel || !data[periode]) return;
      const p = data[periode];
      tegel.querySelector('[data-ko-aantal]').textContent = p.aantal;
      tegel.querySelector('[data-ko-waarde]').textContent = fmtEuro(p.waarde);
      koZetWijziging(tegel.querySelector('[data-ko-aantal-wijziging]'), p.aantal_wijziging_pct);
      koZetWijziging(tegel.querySelector('[data-ko-waarde-wijziging]'), p.waarde_wijziging_pct);
    });
  } catch (err) {
    wrap.querySelectorAll('[data-ko-aantal], [data-ko-waarde]').forEach((el) => { el.textContent = '—'; });
  }
}

// pct is null als er vorig jaar niets was om mee te vergelijken (dan tonen
// we niets i.p.v. een misleidende "+100%" of "0%").
function koZetWijziging(el, pct) {
  if (!el) return;
  if (pct === null || pct === undefined) { el.textContent = ''; el.className = 'ko-wijziging'; return; }
  const teken = pct > 0 ? '+' : '';
  el.textContent = `${teken}${pct}%`;
  el.title = 't.o.v. dezelfde periode vorig jaar';
  el.className = 'ko-wijziging ' + (pct > 0 ? 'ko-positief' : pct < 0 ? 'ko-negatief' : 'ko-neutraal');
}

async function laadDashboard() {
  laadKortOverzicht();
  const leveringenEl = document.getElementById('dashboard-leveringen-lijst');
  const ophalingenEl = document.getElementById('dashboard-ophalingen-lijst');
  leveringenEl.innerHTML = '<p class="leeg-bericht">Laden...</p>';
  ophalingenEl.innerHTML = '<p class="leeg-bericht">Laden...</p>';

  const bereikModus = dashboardModus === 'bereik';
  let data;
  if (bereikModus) {
    data = await api(`/api/dashboard?vanaf=${dashboardBereikVanaf}&tot=${dashboardBereikTot}`);
  } else {
    const datumVeld = document.getElementById('dashboard-datum');
    if (!datumVeld.value) datumVeld.value = dashboardVandaagIso();
    data = await api(`/api/dashboard?datum=${datumVeld.value}`);
  }

  dashboardZetKolomTitel('dash-titel-leveringen', '📦 Te leveren', '📦 Eerstvolgende levering', data.leveringenType, data.leveringenDatum);
  dashboardZetKolomTitel('dash-titel-ophalingen', '🔙 Af te halen', '🔙 Eerstvolgende afhaling', data.ophalingenType, data.ophalingenDatum);
  document.getElementById('dash-aantal-leveringen').textContent = `(${data.leveringen.length})`;
  document.getElementById('dash-aantal-ophalingen').textContent = `(${data.ophalingen.length})`;

  renderDashboardKolom(leveringenEl, bereikModus ? data.leveringen : dashboardSorteerOpVolgorde(data.leveringen, 'levering'), 'levering', { bereikModus });
  renderDashboardKolom(ophalingenEl, bereikModus ? data.ophalingen : dashboardSorteerOpVolgorde(data.ophalingen, 'afhaling'), 'afhaling', { bereikModus });
  dashboardRenderAchterstallig('levering', data.leveringenAchterstallig || []);
  dashboardRenderAchterstallig('afhaling', data.ophalingenAchterstallig || []);
  dashboardRenderKaart(data);
}

// "Niet geleverd?"/"Niet afgehaald?"-blok (zie haalOnvoltooidVerleden in
// routes/dashboard.js): boekingen waarvan de effectieve dag al voorbij is
// maar die nog niet voltooid gemarkeerd staan — gemeld door Jonas: zo'n
// boeking verdween voorheen gewoon van het Dashboard zodra haar dag voorbij
// was, zonder enige melding. Blok blijft standaard verborgen (hidden) en
// toont zich enkel als er effectief iets achterstallig is — dus geen extra
// rommel op een normale dag. Hergebruikt dezelfde kaart (renderDashboardKolom,
// bereikModus: true zodat elke kaart haar eigen datum als kop toont — deze
// items kunnen van verschillende dagen zijn) met dezelfde ✅-voltooid-toggle
// en "Dossier →"-knop die er al op staan, dus "afmelden als toch afgehaald"
// en "herplannen" (via een afwijkende datum in het dossier) werken hier
// meteen mee, zonder aparte knoppen te moeten bouwen.
function dashboardRenderAchterstallig(type, items) {
  const blokId = type === 'levering' ? 'dashboard-leveringen-achterstallig-blok' : 'dashboard-ophalingen-achterstallig-blok';
  const lijstId = type === 'levering' ? 'dashboard-leveringen-achterstallig-lijst' : 'dashboard-ophalingen-achterstallig-lijst';
  const aantalId = type === 'levering' ? 'dash-aantal-leveringen-achterstallig' : 'dash-aantal-ophalingen-achterstallig';
  document.getElementById(blokId).hidden = !items.length;
  if (!items.length) return;
  document.getElementById(aantalId).textContent = `(${items.length})`;
  renderDashboardKolom(document.getElementById(lijstId), items, type, { bereikModus: true });
}

// Verschuift Jonas op de Planning-pagina de volgorde van een route (slepen,
// per voertuig), dan moet het Dashboard diezelfde volgorde tonen i.p.v. enkel
// op naam/tijdstip te sorteren — hergebruikt daarvoor exact dezelfde
// groepeer-/sorteerlogica als Planning zelf (planningGroepeerPerVoertuig
// hieronder), gewoon terug plat getrokken tot één lijst. Enkel zinvol op een
// concrete dag (net als in Planning): bij een periode (bereik) loopt de
// volgorde toch door meerdere dagen door elkaar, dus dan blijft de bestaande
// datum/tijdstip-sortering gewoon staan.
function dashboardSorteerOpVolgorde(items, type) {
  const groepen = planningGroepeerPerVoertuig(items, type);
  return [...groepen.values()].flat();
}

function dashboardZetKolomTitel(elId, titelVandaag, titelEerstvolgende, type, kolomDatum) {
  const el = document.getElementById(elId);
  el.textContent = type === 'eerstvolgende' ? `${titelEerstvolgende} — ${fmtDatum(kolomDatum)}` : titelVandaag;
  el.classList.toggle('dashboard-titel-eerstvolgende', type === 'eerstvolgende');
}

function dashboardAdresTekst(b) {
  if (b.leveringswijze === 'afhaling') return 'Klant haalt zelf op / brengt zelf terug';
  return b.leveringsadres
    || [b.klant_adres, [b.klant_postcode, b.klant_gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ')
    || 'Geen adres gekend';
}

// Beheerbare lijst voertuigen (zie Planning-pagina) — geladen bij het opstarten
// en na elke wijziging daar. "naam" is meteen ook de volledige waarde die
// opgeslagen wordt en die later matcht met de teamnaam in de leveringen-app
// bij de sync. Start leeg zodat de eerste render niet op een verouderde/
// hardgecodeerde lijst draait; laadVoertuigen() vult dit aan bij het opstarten.
let VOERTUIGEN = [];

async function laadVoertuigen() {
  try {
    VOERTUIGEN = await api('/api/voertuigen');
  } catch (err) {
    VOERTUIGEN = [];
  }
}

let MAIL_TEMPLATES = [];

async function laadMailTemplates() {
  try {
    MAIL_TEMPLATES = await api('/api/mail-templates');
  } catch (err) {
    MAIL_TEMPLATES = [];
  }
}

function mailTemplateOptiesHtml() {
  if (!MAIL_TEMPLATES.length) return '<option value="">Geen templates ingesteld (zie Instellingen)</option>';
  return MAIL_TEMPLATES.map((t) => `<option value="${t.id}">${t.naam}</option>`).join('');
}

// De 4 vaste sneltoetsen bovenaan een dossier (zie ROL_LABELS verderop) —
// enkel klikbaar als er zowel een e-mailadres bekend is als een template met
// die rol ingesteld staat in Instellingen (anders duidelijk uitgelegd waarom niet).
function dossierSnelknopHtml(rol, label, b) {
  const heeftEmail = !!b.klant_email;
  const heeftTemplate = MAIL_TEMPLATES.some((t) => t.rol === rol);
  const uitgeschakeld = !heeftEmail || !heeftTemplate;
  const titel = !heeftEmail
    ? 'Geen e-mailadres bekend bij deze klant'
    : (!heeftTemplate ? 'Nog geen template ingesteld voor deze knop (zie Instellingen → E-mailtemplates)' : '');
  return `<button type="button" class="dossier-snelknop-mail" data-rol="${rol}" ${uitgeschakeld ? 'disabled' : ''} title="${titel}">${label}</button>`;
}

// Herbruikbare knop+popover datumkiezer op basis van de eigen kalender i.p.v.
// een native <input type="date"> — dat laatste toont dag/maand/jaar OF
// maand/dag/jaar afhankelijk van de browser-/OS-taalinstelling (niet
// betrouwbaar te sturen via de pagina zelf), zie ook koppelAfwijkendeDatumKalender
// in het dossier die ditzelfde probleem al oploste voor de Periode-datums.
// Verwacht in de HTML: een knop `${veldPrefix}-knop`, een popover-container
// `${veldPrefix}-kalender`, en een verborgen <input type="hidden"> met id
// exact `veldPrefix` die de ISO-waarde (YYYY-MM-DD) bijhoudt — zo kan
// bestaande code die gewoon .value van dat veld leest/zet (zoals de
// "Toepassen"-knoppen en snelfilters bij Dashboard/Planning) ongewijzigd
// blijven werken. opGekozen (optioneel) wordt opgeroepen na een klik op een
// dag; het teruggegeven object heeft stelDatum(nieuweDatum) om de waarde ook
// programmatisch te kunnen zetten (bv. vanuit een snelfilterknop).
function maakDatumKnopKalender(veldPrefix, { opGekozen } = {}) {
  const knop = document.getElementById(`${veldPrefix}-knop`);
  const popoverEl = document.getElementById(`${veldPrefix}-kalender`);
  const hiddenVeld = document.getElementById(veldPrefix);
  if (!knop || !popoverEl || !hiddenVeld) return null;

  function bijwerkenKnopTekst() {
    knop.textContent = hiddenVeld.value ? fmtDatum(hiddenVeld.value) : 'Kies datum...';
  }

  const widget = maakKalenderWidget({
    container: popoverEl,
    initieleStart: hiddenVeld.value || null,
    altijdEnkeleDag: true,
    altijdEnkeleDagLabelTekst: (dag) => (dag ? `Gekozen: ${fmtDatum(dag)}` : 'Kies een datum.'),
    opWijziging: (dag) => {
      if (!dag) return; // zelfde dag opnieuw aangeklikt -> niets doen
      hiddenVeld.value = dag;
      bijwerkenKnopTekst();
      popoverEl.hidden = true;
      if (opGekozen) opGekozen(dag);
    },
  });
  bijwerkenKnopTekst();

  knop.addEventListener('click', (e) => {
    e.stopPropagation();
    const wordtGeopend = popoverEl.hidden;
    document.querySelectorAll('.kalender-popover').forEach((el) => { el.hidden = true; });
    popoverEl.hidden = !wordtGeopend;
  });
  popoverEl.addEventListener('click', (e) => e.stopPropagation());

  return {
    stelDatum(nieuweDatum) {
      hiddenVeld.value = nieuweDatum || '';
      bijwerkenKnopTekst();
      widget.stelIn(nieuweDatum || null, nieuweDatum || null);
    },
  };
}
// Klikken buiten een open kalender-popover sluit die — de knoppen die een
// popover openen roepen zelf e.stopPropagation() aan, dus die klikken komen
// hier niet aan; enkel nodig sinds de popovers op meerdere pagina's naast
// elkaar kunnen voorkomen (Dashboard/Planning-bereik, dossier-Periode).
document.addEventListener('click', () => {
  document.querySelectorAll('.kalender-popover:not([hidden])').forEach((el) => { el.hidden = true; });
});

// Chrome/Edge wijzigen de waarde van een <input type="number"> die toevallig
// nog focus heeft wanneer je er met het muiswieltje over scrollt (in plaats
// van gewoon de pagina te scrollen) — daardoor lijkt het alsof ingevoerde
// cijfers (bv. "Valmatten", "Verlengkabel standaard/dubbel" op de productfiche)
// zomaar veranderen/verdwijnen als je naar boven/beneden scrollt terwijl de
// muis toevallig boven zo'n veld hangt. Oplossing: een nummerveld dat focus
// heeft meteen laten "blur"-en zodra er gescrolld wordt, zodat het scrollen
// altijd gewoon de pagina scrollt i.p.v. het getal te wijzigen.
document.addEventListener('wheel', (e) => {
  const el = document.activeElement;
  if (el && el.tagName === 'INPUT' && el.type === 'number') {
    el.blur();
  }
}, { passive: true });

function voertuigSelectOpties(huidigVoertuig) {
  return ['<option value="">🚐 —</option>']
    .concat(VOERTUIGEN.map((v) => `<option value="${v.naam}"${huidigVoertuig === v.naam ? ' selected' : ''}>🚐 ${v.naam}</option>`))
    .join('');
}

function renderDashboardKolom(container, items, type, opties = {}) {
  const { bereikModus = false } = opties;
  if (!items.length) {
    container.innerHTML = `<p class="leeg-bericht">Niets gepland ${bereikModus ? 'in deze periode' : 'voor deze dag'}.</p>`;
    return;
  }
  // Compacte 2-regelige kaart (i.p.v. de eerdere 5 gestapelde regels) — op een
  // drukke dag zijn dit er soms 20+, dus elke kaart moet klein blijven. Regel 1:
  // tijdstip, voertuig, klant, status en de acties (bellen/route/dossier) als
  // iconen op één lijn; regel 2: adres + producten, kleiner en gedimd. De
  // voorkeur van de klant blijft wel bewaard, maar als tooltip i.p.v. een eigen regel.
  const tijdVeld = type === 'levering' ? 'leveringstijd' : 'afhaaltijd';
  const datumVeld = type === 'levering' ? 'gewenste_datum_start' : 'gewenste_datum_einde';
  const voorkeurVeld = type === 'levering' ? 'voorkeur_tijdstip_levering' : 'voorkeur_tijdstip_afhaling';
  const voltooidVeld = type === 'levering' ? 'levering_voltooid' : 'afhaling_voltooid';
  const voltooidWoord = type === 'levering' ? 'geleverd' : 'opgehaald';

  const kaartHtml = (b) => {
    const adres = dashboardAdresTekst(b);
    // Elke kaart draagt haar eigen datum (i.p.v. één gedeelde kolomdatum) — zo
    // werkt hetzelfde stukje HTML zowel op een gewone dag, bij "eerstvolgende"
    // (een andere dag dan de gekozen lege dag) als bij een bereik met meerdere
    // dagen door elkaar, zonder aparte gevallen. Bij een bewust afwijkende
    // leverdatum/afhaaldatum (⚡, zie dossier) is leveringstijd/afhaaltijd zelf
    // al op die afwijkende dag gezet (de server filtert/sorteert hier ook al
    // op, zie utils/effectieveDatum.js) — dus de kaart zelf ook tonen/groeperen
    // op die effectieve dag i.p.v. altijd de huurperiode, anders dook deze
    // kaart in een bereikweergave toch nog onder de verkeerde dagkop op.
    const kaartDatum = b[tijdVeld] ? new Date(b[tijdVeld]).toISOString().slice(0, 10) : (b[datumVeld] || '').slice(0, 10);
    // Zolang Jonas' team nog geen tijdstip expliciet instelde, terugvallen op
    // wat de klant zelf al bij de aanvraag opgaf (voorkeur_tijdstip_*) i.p.v.
    // meteen op de vaste standaardwaarde hieronder — enkel als dat een concreet
    // kwartier is (niet leeg en niet de vrije "tussen 07:00 en 12:00"-optie).
    const tijdWaarde = b[tijdVeld]
      ? new Date(b[tijdVeld]).toISOString().slice(11, 16)
      : (TIJDSTIP_HHMM_PATROON.test(b[voorkeurVeld] || '') ? b[voorkeurVeld] : '');
    const kaartLink = b.leveringswijze !== 'afhaling'
      ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adres)}" target="_blank" rel="noopener" class="dashboard-icoonbtn dashboard-kaart-routelink" title="Route naar ${adres}">📍</a>`
      : '';
    const telLink = b.klant_telefoon
      ? `<a href="tel:${b.klant_telefoon}" class="dashboard-icoonbtn" title="Bel ${b.klant_telefoon}">📞</a>`
      : '';
    // Hoofditem is het (eerste) product i.p.v. de klantnaam — bij meerdere
    // producten in deze boeking duidt "…" aan dat het er meer dan 1 zijn (de
    // volledige lijst staat als tooltip en in de kaart-detail).
    const eersteProduct = b.eerste_product_naam || (b.producten_namen || '').split(',')[0].trim() || '—';
    const meerdereProducten = Number(b.aantal_producten) > 1;
    const productHeadline = meerdereProducten ? `${eersteProduct}…` : eersteProduct;
    const isVoltooid = !!b[voltooidVeld];
    // Korte labels (V1/V2 i.p.v. de volledige naam) om de kaart compact te
    // houden — de volledige naam staat als title-tooltip op de select zelf.
    // Levering en afhaling van dezelfde boeking krijgen elk hun EIGEN voertuig
    // (bv. geleverd met de camionette, later opgehaald met de bus) — dus
    // altijd het veld voor dit specifieke "type" lezen/tonen, nooit gedeeld.
    const voertuigVeld = type === 'levering' ? 'voertuig_levering' : 'voertuig_afhaling';
    const huidigVoertuig = b[voertuigVeld];
    const voertuigOpties = voertuigSelectOpties(huidigVoertuig);
    // Allerlaatste terugval (geen expliciet tijdstip, geen bruikbare klant-
    // voorkeur): 08:00 bij levering, 20:00 bij afhaling, zodat het veld nooit
    // leeg oogt — pas effectief opgeslagen zodra iemand het veld ook echt wijzigt.
    const standaardTijd = type === 'levering' ? '08:00' : '20:00';
    // Rij 1 blijft beperkt tot de compacte bedieningselementen (tijd, voertuig,
    // status, acties) — de productnaam kreeg daar te weinig plaats en werd
    // afgekapt. Rij 2 toont nu productnaam + adres op volle breedte; de
    // klantnaam blijft als tooltip beschikbaar i.p.v. op de kaart zelf.
    return `
      <div class="dashboard-kaart${isVoltooid ? ' dashboard-kaart-voltooid' : ''}" data-boeking-id="${b.id}" data-klant="${b.klant_naam}">
        <div class="dashboard-kaart-rij1">
          <button type="button" class="dashboard-icoonbtn dashboard-kaart-voltooid-toggle"
                  data-boeking-id="${b.id}" data-type="${type}" data-voltooid="${isVoltooid}"
                  data-status="${b.status}" data-saldo="${b.saldo_openstaand != null ? b.saldo_openstaand : ''}"
                  title="${isVoltooid ? `Gemarkeerd als ${voltooidWoord} — klik om terug te zetten` : `Markeer als ${voltooidWoord}`}">${isVoltooid ? '✅' : '⬜'}</button>
          <select class="dashboard-tijd-input" data-boeking-id="${b.id}" data-type="${type}" data-datum="${kaartDatum}" title="Tijdstip">${genereerKwartierOpties(tijdWaarde || standaardTijd)}</select>
          ${(type === 'levering' ? b.leverdatum_afwijkend : b.afhaaldatum_afwijkend)
            ? `<span class="dashboard-icoonbtn" title="Afwijkende ${type === 'levering' ? 'leverdatum' : 'afhaaldatum'} — huurperiode blijft ${fmtDatum(b[datumVeld])}, in te stellen/op te heffen in het dossier">⚡</span>`
            : ''}
          <select class="dashboard-voertuig-select" data-boeking-id="${b.id}" data-type="${type}" title="${huidigVoertuig ? `Voertuig: ${huidigVoertuig}` : 'Geen voertuig toegewezen'}">${voertuigOpties}</select>
          <span class="dashboard-kaart-statuspill">${isVoltooid
            // Zodra voltooid: de "Klaar voor levering (open saldo)"-tekst (zie
            // weergaveStatusLabel) klopt dan niet meer — het is al geleverd/
            // afgehaald — dus die verdwijnt hier bewust. In de plaats: de
            // GELEVERD/AFGEHAALD-badge (in één oogopslag duidelijk dat het al
            // gebeurd is) plus gewoon of het nog betaald moet worden. De
            // toggle-knop hierboven draagt data-status/data-saldo zodat de
            // click-handler (verder in deze functie, renderDashboardKolom) dit
            // terug kan omwisselen zonder de hele kolom opnieuw op te vragen.
            ? `<span class="status-pill status-pill-voltooid">${type === 'levering' ? 'GELEVERD' : 'AFGEHAALD'}</span> ${betaalPillHtml(b.saldo_openstaand)}`
            : statusPillHtml(b.status, b.saldo_openstaand)}</span>
          <span class="dashboard-kaart-acties">
            ${telLink}
            ${kaartLink}
            <button type="button" class="linkbtn dashboard-kaart-dossier" title="Open dossier">Dossier →</button>
          </span>
        </div>
        <div class="dashboard-kaart-rij2" title="${b.klant_naam}${b[voorkeurVeld] ? ` — voorkeur klant: ${b[voorkeurVeld]}` : ''}">
          <strong class="dashboard-kaart-product" title="${b.producten_namen || ''}">${productHeadline}</strong>${zekerAfhalenIconHtml(b, type)} · <span class="dashboard-kaart-adres">${adres}</span>
        </div>
      </div>
    `;
  };

  if (!bereikModus) {
    container.innerHTML = items.map(kaartHtml).join('');
  } else {
    // Bij een periode (meerdere dagen) groeperen we per dag, zodat het net zo
    // overzichtelijk blijft als de dagweergave — gewoon meerdere dagen na elkaar.
    // Groeperen op dezelfde EFFECTIEVE dag als de kaart zelf toont (kaartDatum
    // hierboven) — niet op de ruwe huurperiode-datum. Anders dook een boeking
    // met een afwijkende leverdatum/afhaaldatum (⚡) toch nog onder de kop van
    // de huurperiode-dag op i.p.v. de dag waarop ze echt gepland staat.
    const groepen = new Map();
    items.forEach((b) => {
      const d = b[tijdVeld] ? new Date(b[tijdVeld]).toISOString().slice(0, 10) : (b[datumVeld] || '').slice(0, 10);
      if (!groepen.has(d)) groepen.set(d, []);
      groepen.get(d).push(b);
    });
    container.innerHTML = [...groepen.entries()]
      .sort(([a], [c]) => a.localeCompare(c))
      .map(([d, lijst]) => `<div class="dashboard-datumgroep-kop">${fmtDatum(d)}</div>${lijst.map(kaartHtml).join('')}`)
      .join('');
  }

  container.querySelectorAll('.dashboard-kaart-dossier').forEach((btn) => {
    btn.addEventListener('click', () => openDetail(btn.closest('.dashboard-kaart').dataset.boekingId));
  });
  container.querySelectorAll('.dashboard-tijd-input').forEach((input) => {
    input.addEventListener('change', async () => {
      if (!input.value) return;
      try {
        await api(`/api/dashboard/${input.dataset.boekingId}/tijdstip`, {
          method: 'PUT',
          body: JSON.stringify({ type: input.dataset.type, datum: input.dataset.datum, tijd: input.value }),
        });
        toonToast('Tijdstip opgeslagen');
      } catch (err) {
        alert(err.message);
      }
    });
  });
  container.querySelectorAll('.dashboard-kaart-voltooid-toggle').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const kaart = btn.closest('.dashboard-kaart');
      const nieuweWaarde = btn.dataset.voltooid !== 'true';
      const woord = btn.dataset.type === 'levering' ? 'geleverd' : 'opgehaald';
      try {
        await api(`/api/dashboard/${btn.dataset.boekingId}/voltooid`, {
          method: 'PUT',
          body: JSON.stringify({ type: btn.dataset.type, voltooid: nieuweWaarde }),
        });
        btn.dataset.voltooid = String(nieuweWaarde);
        btn.textContent = nieuweWaarde ? '✅' : '⬜';
        btn.title = nieuweWaarde ? `Gemarkeerd als ${woord} — klik om terug te zetten` : `Markeer als ${woord}`;
        kaart.classList.toggle('dashboard-kaart-voltooid', nieuweWaarde);
        // GELEVERD/AFGEHAALD + betaald/niet-betaald-pill meteen omwisselen met
        // de gewone statuspill, zonder de kolom opnieuw op te vragen (zie
        // kaartHtml hierboven — zelfde logica).
        const pillContainer = kaart.querySelector('.dashboard-kaart-statuspill');
        if (pillContainer) {
          const saldo = btn.dataset.saldo === '' ? null : Number(btn.dataset.saldo);
          pillContainer.innerHTML = nieuweWaarde
            ? `<span class="status-pill status-pill-voltooid">${btn.dataset.type === 'levering' ? 'GELEVERD' : 'AFGEHAALD'}</span> ${betaalPillHtml(saldo)}`
            : statusPillHtml(btn.dataset.status, saldo);
        }
        toonToast(nieuweWaarde ? 'Gemarkeerd als voltooid' : 'Markering ongedaan gemaakt');
      } catch (err) {
        alert(err.message);
      }
    });
  });
  container.querySelectorAll('.dashboard-voertuig-select').forEach((select) => {
    select.addEventListener('change', async () => {
      try {
        await api(`/api/dashboard/${select.dataset.boekingId}/voertuig`, {
          method: 'PUT',
          body: JSON.stringify({ voertuig: select.value, type: select.dataset.type }),
        });
        toonToast(select.value ? `${select.value} toegewezen` : 'Voertuig verwijderd');
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

async function dashboardLaadGoogleMapsScript(apiKey) {
  if (window.google && window.google.maps) return;
  if (!dashboardGoogleMapsLaadPoging) {
    dashboardGoogleMapsLaadPoging = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}`;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Google Maps kon niet geladen worden'));
      document.head.appendChild(script);
    });
  }
  await dashboardGoogleMapsLaadPoging;
}

async function dashboardRenderKaart(data) {
  const mapEl = document.getElementById('dashboard-map');
  const meldingEl = document.getElementById('dashboard-maps-niet-geconfigureerd');

  if (!data.googleMapsApiKey) {
    mapEl.hidden = true;
    meldingEl.hidden = false;
    return;
  }

  try {
    await dashboardLaadGoogleMapsScript(data.googleMapsApiKey);
  } catch (err) {
    mapEl.hidden = true;
    meldingEl.hidden = false;
    meldingEl.textContent = 'De kaart kon niet geladen worden — de rest van het Dashboard werkt gewoon verder.';
    return;
  }

  meldingEl.hidden = true;
  mapEl.hidden = false;

  const alleLocaties = [
    ...(data.magazijn ? [{ ...data.magazijn, soort: 'magazijn', label: 'Belair-Fun (magazijn)' }] : []),
    ...data.leveringen.filter((b) => b.lat != null).map((b) => ({ ...b, soort: 'levering', label: `${b.klant_naam} — levering` })),
    ...data.ophalingen.filter((b) => b.lat != null).map((b) => ({ ...b, soort: 'afhaling', label: `${b.klant_naam} — afhaling` })),
  ];

  if (!dashboardKaartInstantie) {
    dashboardKaartInstantie = new google.maps.Map(mapEl, {
      center: { lat: 51.05, lng: 3.85 }, // ongeveer regio Overmere, tot er markers zijn
      zoom: 10,
      mapTypeId: google.maps.MapTypeId.SATELLITE, // Jonas: kaarten standaard op satelliet i.p.v. gewoon stratenplan
    });
  }

  dashboardKaartMarkers.forEach((m) => m.setMap(null));
  dashboardKaartMarkers = [];

  if (!alleLocaties.length) return;

  const KLEUR = { magazijn: 'green', levering: 'blue', afhaling: 'orange' };
  const bounds = new google.maps.LatLngBounds();
  alleLocaties.forEach((loc) => {
    const positie = { lat: Number(loc.lat), lng: Number(loc.lng) };
    const marker = new google.maps.Marker({
      position: positie,
      map: dashboardKaartInstantie,
      title: loc.label,
      icon: `https://maps.google.com/mapfiles/ms/icons/${KLEUR[loc.soort]}-dot.png`,
    });
    dashboardKaartMarkers.push(marker);
    bounds.extend(positie);
  });
  dashboardKaartInstantie.fitBounds(bounds);
}

// Toont/verbergt de dagkiezer (pijltjes + datumveld) t.o.v. de periode-info,
// naargelang de huidige modus, en markeert de actieve snelfilterknop.
function dashboardToonModusUI(actieveSleutel) {
  document.getElementById('dashboard-datumkiezer').hidden = dashboardModus === 'bereik';
  const bereikInfoEl = document.getElementById('dashboard-bereik-info');
  bereikInfoEl.hidden = dashboardModus !== 'bereik';
  if (dashboardModus === 'bereik') {
    bereikInfoEl.textContent = `${fmtDatum(dashboardBereikVanaf)} — ${fmtDatum(dashboardBereikTot)}`;
  }
  document.querySelectorAll('#dashboard-snelfilters button').forEach((btn) => {
    btn.classList.toggle('actief', btn.dataset.dbereik === actieveSleutel);
  });
}

function dashboardGaNaarDag(iso) {
  dashboardModus = 'dag';
  document.getElementById('dashboard-aangepast-bereik').hidden = true;
  document.getElementById('dashboard-datum').value = iso;
  dashboardToonModusUI(iso === dashboardVandaagIso() ? 'vandaag' : null);
  laadDashboard();
}

function dashboardGaNaarBereik(vanaf, tot, sleutel) {
  dashboardModus = 'bereik';
  dashboardBereikVanaf = vanaf;
  dashboardBereikTot = tot;
  document.getElementById('dashboard-aangepast-bereik').hidden = sleutel !== 'aangepast';
  dashboardToonModusUI(sleutel);
  laadDashboard();
}

document.getElementById('dashboard-datum').addEventListener('change', (e) => dashboardGaNaarDag(e.target.value));
document.getElementById('btn-dashboard-vandaag').addEventListener('click', () => dashboardGaNaarDag(dashboardVandaagIso()));
document.getElementById('btn-dashboard-vorige').addEventListener('click', () => {
  const veld = document.getElementById('dashboard-datum');
  const d = new Date(veld.value || dashboardVandaagIso());
  d.setDate(d.getDate() - 1);
  dashboardGaNaarDag(d.toISOString().slice(0, 10));
});
document.getElementById('btn-dashboard-volgende').addEventListener('click', () => {
  const veld = document.getElementById('dashboard-datum');
  const d = new Date(veld.value || dashboardVandaagIso());
  d.setDate(d.getDate() + 1);
  dashboardGaNaarDag(d.toISOString().slice(0, 10));
});

// Snelfilters boven de kaart: Vandaag/Morgen (dagmodus) en Deze/Vorige week,
// Vorige maand (periodemodus, met de kaarten per dag gegroepeerd) — dezelfde
// datumberekeningen als bij Reservatieoverzicht (zie berekenDatumRange), plus
// "Aangepast" voor een zelf gekozen periode.
// LET OP: deze 2 worden pas verderop in dit bestand effectief aangemaakt (zie
// bij boekingenKalenderWidget) — pas NA de definitie van KALENDER_MAAND_NAMEN/
// maakKalenderWidget() zelf, anders crasht dit script hier meteen (zelfde
// val als bij boekingenKalenderWidget, zie de uitleg daar). Hier alvast als
// 'let' gedeclareerd zodat de click-handlers hieronder er naar kunnen
// verwijzen — die lopen pas na een klik, dus altijd ruim na de toewijzing
// verderop.
let dashboardBereikVanafKalender = null;
let dashboardBereikTotKalender = null;

document.querySelectorAll('#dashboard-snelfilters button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sleutel = btn.dataset.dbereik;
    if (sleutel === 'aangepast') {
      const [vanaf, tot] = dashboardModus === 'bereik'
        ? [dashboardBereikVanaf, dashboardBereikTot]
        : [dashboardVandaagIso(), dashboardVandaagIso()];
      dashboardBereikVanafKalender?.stelDatum(vanaf);
      dashboardBereikTotKalender?.stelDatum(tot);
      document.getElementById('dashboard-aangepast-bereik').hidden = false;
      document.querySelectorAll('#dashboard-snelfilters button').forEach((b) => b.classList.toggle('actief', b === btn));
      return;
    }
    if (sleutel === 'vandaag' || sleutel === 'morgen') {
      const [iso] = berekenDatumRange(sleutel);
      dashboardGaNaarDag(iso);
      return;
    }
    const [vanaf, tot] = berekenDatumRange(sleutel);
    dashboardGaNaarBereik(vanaf, tot, sleutel);
  });
});

document.getElementById('btn-dashboard-bereik-toepassen').addEventListener('click', () => {
  const vanaf = document.getElementById('dashboard-bereik-vanaf').value;
  const tot = document.getElementById('dashboard-bereik-tot').value;
  if (!vanaf || !tot) return alert('Kies zowel een "van"- als een "tot"-datum.');
  if (vanaf > tot) return alert('De "van"-datum moet vóór de "tot"-datum liggen.');
  dashboardGaNaarBereik(vanaf, tot, 'aangepast');
});

// ============================================================
// PLANNING (routes opstellen: voertuig + volgorde per dag)
// ============================================================
// Enkel handmatige volgorde (slepen) — geen automatische routeberekening/
// -optimalisatie (geen kaartafstanden, verkeer, ...). Jonas bouwt de route
// zelf op basis van zijn eigen kennis van het traject; dit is dus bewust een
// eenvoudig hulpmiddel, geen navigatiesysteem.
let planningHuidigeDatum = null;
let planningLaatsteData = null; // voor de PDF-knoppen (laadlijst/leveringslijst/afhaallijst)

// 'dag' = één specifieke dag (Vandaag/Morgen/de datumkiezer met pijltjes, met
// voertuig-toewijzing en sleepbare volgorde); 'bereik' = een periode (Deze
// week/Volgende week/Aangepast, ...) — enkel-lezen overzicht, per dag en dan
// per voertuig gegroepeerd, want de volgorde is altijd per dag bepaald.
let planningModus = 'dag';
let planningBereikVanaf = null;
let planningBereikTot = null;

function planningVandaagIso() {
  const nu = new Date();
  nu.setMinutes(nu.getMinutes() - nu.getTimezoneOffset());
  return nu.toISOString().slice(0, 10);
}

// Effectief tijdstip voor weergave én sortering, met 3 niveaus terugval:
// 1) het tijdstip dat Jonas' team expliciet instelde op Dashboard/Planning
//    (leveringstijd/afhaaltijd) — weegt het zwaarst, want dat is bewust
//    aangepast; 2) ontbreekt dat nog, dan het tijdstip dat de klant zelf al
//    bij de aanvraag opgaf (voorkeur_tijdstip_levering/afhaling) — vroeger
//    werd dit hier genegeerd, waardoor een reservatie met bv. "14:00"
//    toch als 08:00/20:00 in Planning verscheen; 3) pas als geen van beide
//    een bruikbaar concreet kwartier is (leeg, of de vrije "tussen 07:00 en
//    12:00"-optie), de vaste standaardwaarden.
function planningStandaardTijd(type) {
  return type === 'levering' ? '08:00' : '20:00';
}
function planningEffectieveTijdWaarde(b, type) {
  const tijdVeld = type === 'levering' ? 'leveringstijd' : 'afhaaltijd';
  if (b[tijdVeld]) return new Date(b[tijdVeld]).toISOString().slice(11, 16);
  const voorkeurVeld = type === 'levering' ? 'voorkeur_tijdstip_levering' : 'voorkeur_tijdstip_afhaling';
  if (TIJDSTIP_HHMM_PATROON.test(b[voorkeurVeld] || '')) return b[voorkeurVeld];
  return planningStandaardTijd(type);
}
function planningTijdNaarMinuten(hhmm) {
  const [u, m] = String(hhmm).split(':').map(Number);
  return (u || 0) * 60 + (m || 0);
}

async function laadVoertuigenBeheer() {
  const container = document.getElementById('planning-voertuigen-lijst');
  container.innerHTML = VOERTUIGEN.map((v) => `
    <span class="voertuig-chip">🚐 ${v.naam} <button type="button" class="voertuig-chip-verwijder" data-id="${v.id}" data-naam="${v.naam}" title="Voertuig verwijderen">✕</button></span>
  `).join('') || '<span class="leeg-bericht">Nog geen voertuigen.</span>';

  container.querySelectorAll('.voertuig-chip-verwijder').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`"${btn.dataset.naam}" verwijderen uit de lijst? Al toegewezen leveringen/afhalingen blijven gewoon staan, enkel als keuze voor nieuwe toewijzingen verdwijnt hij.`)) return;
      await api(`/api/voertuigen/${btn.dataset.id}`, { method: 'DELETE' });
      await laadVoertuigen();
      laadVoertuigenBeheer();
      laadPlanning();
    });
  });
}

document.getElementById('form-planning-voertuig-toevoegen').addEventListener('submit', async (e) => {
  e.preventDefault();
  const veld = document.getElementById('planning-nieuw-voertuig');
  const naam = veld.value.trim();
  if (!naam) return;
  try {
    await api('/api/voertuigen', { method: 'POST', body: JSON.stringify({ naam }) });
    veld.value = '';
    await laadVoertuigen();
    laadVoertuigenBeheer();
    laadPlanning();
  } catch (err) {
    alert(err.message);
  }
});

// Groepeert de items van één richting per voertuig (en een "Niet toegewezen"
// groep voor de rest), gesorteerd op de handmatige volgorde — ontbreekt die
// (nog nooit gesleept), dan valt de sortering terug op het tijdstip.
function planningGroepeerPerVoertuig(items, type) {
  const voertuigVeld = type === 'levering' ? 'voertuig_levering' : 'voertuig_afhaling';
  const volgordeVeld = type === 'levering' ? 'volgorde_levering' : 'volgorde_afhaling';

  const groepen = new Map();
  VOERTUIGEN.forEach((v) => groepen.set(v.naam, []));
  groepen.set('', []); // "Niet toegewezen" — altijd laatst getoond

  items.forEach((b) => {
    const voertuig = b[voertuigVeld] || '';
    if (!groepen.has(voertuig)) groepen.set(voertuig, []); // ondertussen verwijderd voertuig, maar nog toegewezen: toch tonen
    groepen.get(voertuig).push(b);
  });

  groepen.forEach((lijst) => {
    lijst.sort((a, b) => {
      const va = a[volgordeVeld];
      const vb = b[volgordeVeld];
      if (va != null && vb != null) return va - vb;
      if (va != null) return -1;
      if (vb != null) return 1;
      // Nog nooit gesleept: initieel gewoon op (effectief) tijdstip sorteren
      // i.p.v. op willekeurige volgorde — zie planningEffectieveTijdWaarde.
      return planningTijdNaarMinuten(planningEffectieveTijdWaarde(a, type)) - planningTijdNaarMinuten(planningEffectieveTijdWaarde(b, type));
    });
  });

  return groepen;
}

// Bij meerdere producten in één boeking toont de kop enkel het eerste product
// + "…" (anders past een stop niet compact op één lijn) — de knop hieronder
// klapt de volledige productlijst (met aantallen) open/dicht, i.p.v. dat die
// enkel als (makkelijk te missen) tooltip beschikbaar is.
function planningProductenHtml(b) {
  const eersteProduct = b.eerste_product_naam || (b.producten_namen || '').split(',')[0].trim() || '—';
  const meerdereProducten = Number(b.aantal_producten) > 1;
  const productHeadline = meerdereProducten ? `${eersteProduct}…` : eersteProduct;
  if (!meerdereProducten) return `<strong>${productHeadline}</strong>`;
  return `<strong>${productHeadline}</strong> <button type="button" class="linkbtn planning-stop-product-toggle" title="Volledige productlijst tonen">▾</button>
    <div class="planning-stop-producten-volledig" hidden>${b.producten_namen || ''}</div>`;
}

// Tijdstip-select — zelfde kwartier-dropdown als op het Dashboard, en zelfde
// endpoint (PUT /api/dashboard/:boekingId/tijdstip). data-datum komt uit de
// EFFECTIEVE dag (leveringstijd/afhaaltijd, zie utils/effectieveDatum.js) i.p.v.
// zomaar de huurperiode — bij een bewust afwijkende leverdatum/afhaaldatum (⚡,
// in te stellen in het dossier) staat die al op die afwijkende dag, en moet
// een latere tijdstip-wijziging hier die dag ook behouden i.p.v. terug naar
// de huurperiode te springen.
function planningTijdSelectHtml(b, type) {
  const datumVeld = type === 'levering' ? 'gewenste_datum_start' : 'gewenste_datum_einde';
  const tijdVeld = type === 'levering' ? 'leveringstijd' : 'afhaaltijd';
  const datum = b[tijdVeld] ? new Date(b[tijdVeld]).toISOString().slice(0, 10) : (b[datumVeld] || '').slice(0, 10);
  const tijdWaarde = planningEffectieveTijdWaarde(b, type);
  const afwijkend = type === 'levering' ? b.leverdatum_afwijkend : b.afhaaldatum_afwijkend;
  const badge = afwijkend
    ? `<span class="zeker-afhalen-icoon" title="Afwijkende ${type === 'levering' ? 'leverdatum' : 'afhaaldatum'} — huurperiode blijft ${fmtDatum(b[datumVeld])}, in te stellen/op te heffen in het dossier">⚡</span>`
    : '';
  return `<select class="planning-stop-tijd-input" data-boeking-id="${b.id}" data-type="${type}" data-datum="${datum}" title="Tijdstip">${genereerKwartierOpties(tijdWaarde)}</select>${badge}`;
}

// "Zeker afhalen"-icoontje — enkel bij afhalingen (b.zeker_afhalen komt van de
// server, zie utils/zekerAfhalen.js op het boekingsplatform): dit product
// wordt morgen alweer bij een andere klant verhuurd, dus deze afhaling mag
// niet uitgesteld worden. Bewust klein/subtiel (gewoon een icoontje met
// tooltip, geen opvallende badge) — op vraag van Jonas, dit mag niet aanvoelen
// als een alarm, gewoon een hint bij het product zelf.
function zekerAfhalenIconHtml(b, type) {
  return (type === 'afhaling' && b.zeker_afhalen)
    ? '<span class="zeker-afhalen-icoon" title="Zeker afhalen — dit product wordt morgen alweer verhuurd">⏰</span>'
    : '';
}

// Snelknop "geleverd"/"afgehaald" — zelfde icoon en endpoint als op het
// Dashboard (PUT /api/dashboard/:boekingId/voltooid), nu ook rechtstreeks op
// de Planning-pagina: als de ploegen onderweg zijn zonder de leveringen-app
// te gebruiken, kan Jonas hier meteen afvinken wat al gebeurd is — de kaart
// kleurt dan groen (planning-stop-voltooid), net als op het Dashboard. Nog
// eens klikken zet het gewoon terug (bv. per ongeluk/te vroeg aangevinkt) —
// geen onomkeerbare actie.
function planningVoltooidToggleHtml(b, type) {
  const voltooidVeld = type === 'levering' ? 'levering_voltooid' : 'afhaling_voltooid';
  const voltooidWoord = type === 'levering' ? 'geleverd' : 'opgehaald';
  const isVoltooid = !!b[voltooidVeld];
  return `<button type="button" class="planning-stop-voltooid-toggle" data-boeking-id="${b.id}" data-type="${type}" data-voltooid="${isVoltooid}"
            title="${isVoltooid ? `Gemarkeerd als ${voltooidWoord} — klik om terug te zetten` : `Markeer als ${voltooidWoord}`}">${isVoltooid ? '✅' : '⬜'}</button>`;
}

function planningKoppelVoltooidToggle(container) {
  container.querySelectorAll('.planning-stop-voltooid-toggle').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation(); // niet laten doorwerken naar dragstart/dubbelklik op de kaart zelf
      const nieuweWaarde = btn.dataset.voltooid !== 'true';
      try {
        await api(`/api/dashboard/${btn.dataset.boekingId}/voltooid`, {
          method: 'PUT',
          body: JSON.stringify({ type: btn.dataset.type, voltooid: nieuweWaarde }),
        });
        btn.dataset.voltooid = String(nieuweWaarde);
        btn.textContent = nieuweWaarde ? '✅' : '⬜';
        btn.title = nieuweWaarde ? `Gemarkeerd als ${btn.dataset.type === 'levering' ? 'geleverd' : 'opgehaald'} — klik om terug te zetten` : `Markeer als ${btn.dataset.type === 'levering' ? 'geleverd' : 'opgehaald'}`;
        const stop = btn.closest('.planning-stop');
        if (stop) stop.classList.toggle('planning-stop-voltooid', nieuweWaarde);
        toonToast(nieuweWaarde ? 'Gemarkeerd als voltooid' : 'Markering ongedaan gemaakt');
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

function planningStopHtml(b, type, groepNaam) {
  const adres = dashboardAdresTekst(b);
  const voertuigVeld = type === 'levering' ? 'voertuig_levering' : 'voertuig_afhaling';
  const voltooidVeld = type === 'levering' ? 'levering_voltooid' : 'afhaling_voltooid';
  return `
    <div class="planning-stop planning-stop-sleepbaar${b[voltooidVeld] ? ' planning-stop-voltooid' : ''}" draggable="true" data-boeking-id="${b.id}" data-klant="${b.klant_naam}" data-groep="${groepNaam}">
      <span class="planning-stop-greep" title="Sleep om de volgorde te wijzigen">⠿</span>
      ${planningVoltooidToggleHtml(b, type)}
      ${planningTijdSelectHtml(b, type)}
      <span class="planning-stop-info" title="${b.klant_naam} — dubbelklik voor het dossier">
        ${planningProductenHtml(b)}${zekerAfhalenIconHtml(b, type)} · ${adres}
      </span>
      <select class="planning-stop-voertuig" data-boeking-id="${b.id}" data-type="${type}" title="Voertuig">${voertuigSelectOpties(b[voertuigVeld])}</select>
    </div>
  `;
}

// Klap-knop voor de volledige productlijst — herbruikt in zowel de gewone
// dagweergave als het periode-overzicht (zie planningKoppelDragDrop hieronder
// voor de sleeplogica, die enkel in dagmodus gekoppeld wordt).
function planningKoppelProductToggle(container) {
  container.querySelectorAll('.planning-stop-product-toggle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const stop = btn.closest('.planning-stop');
      const volledigEl = stop.querySelector('.planning-stop-producten-volledig');
      const uitgeklapt = stop.classList.toggle('planning-stop-uitgeklapt');
      if (volledigEl) volledigEl.hidden = !uitgeklapt;
      btn.textContent = uitgeklapt ? '▴' : '▾';
      btn.title = uitgeklapt ? 'Inklappen' : 'Volledige productlijst tonen';
    });
  });
}

// Tijdstip wijzigen — net als bij voertuig toewijzen herladen we daarna de
// lijst: zolang een stop nog geen handmatige volgorde heeft, hangt zijn
// positie af van het (nu net gewijzigde) tijdstip.
function planningKoppelTijdInput(container) {
  container.querySelectorAll('.planning-stop-tijd-input').forEach((input) => {
    input.addEventListener('change', async () => {
      if (!input.value) return;
      try {
        await api(`/api/dashboard/${input.dataset.boekingId}/tijdstip`, {
          method: 'PUT',
          body: JSON.stringify({ type: input.dataset.type, datum: input.dataset.datum, tijd: input.value }),
        });
        toonToast('Tijdstip opgeslagen');
        laadPlanning();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// Dubbelklikken op de info (product + adres) van een planning-stop -> recht-
// streeks naar het boekingdossier, om de gegevens te controleren — op vraag
// van Jonas. Bewust op ".planning-stop-info" i.p.v. de hele kaart: zo blijven
// slepen (dragstart op de kaart zelf) en de tijd-/voertuig-selects gewoon
// werken zonder interferentie. Gebruikt in zowel de dagweergave als het
// periode-overzicht (zie planningRenderKolom/planningRenderBereikKolom).
function planningKoppelDubbelklik(container) {
  container.querySelectorAll('.planning-stop-info').forEach((info) => {
    info.addEventListener('dblclick', () => {
      const stop = info.closest('.planning-stop');
      if (stop) openDetail(stop.dataset.boekingId);
    });
  });
}

// Bijgehouden tussen dragstart en drop: het gesleepte element zelf en zijn
// kolom (leveringen- of ophalingenlijst) — enkel binnen dezelfde kolom ÉN
// dezelfde voertuiggroep mag een stop verplaatst worden.
let planningGesleeptStop = null;
let planningGesleeptContainer = null;

function planningKoppelDragDrop(container, type) {
  container.querySelectorAll('.planning-stop-sleepbaar').forEach((stop) => {
    stop.addEventListener('dragstart', () => {
      planningGesleeptStop = stop;
      planningGesleeptContainer = container;
      stop.classList.add('planning-stop-wordt-gesleept');
    });
    stop.addEventListener('dragend', () => {
      stop.classList.remove('planning-stop-wordt-gesleept');
      container.querySelectorAll('.planning-stop-sleep-over').forEach((el) => el.classList.remove('planning-stop-sleep-over'));
      planningGesleeptStop = null;
      planningGesleeptContainer = null;
    });
    stop.addEventListener('dragover', (e) => {
      if (!planningGesleeptStop || planningGesleeptStop === stop || planningGesleeptContainer !== container) return;
      if (stop.dataset.groep !== planningGesleeptStop.dataset.groep) return; // enkel binnen dezelfde voertuiggroep
      e.preventDefault();
      stop.classList.add('planning-stop-sleep-over');
    });
    stop.addEventListener('dragleave', () => stop.classList.remove('planning-stop-sleep-over'));
    stop.addEventListener('drop', async (e) => {
      e.preventDefault();
      stop.classList.remove('planning-stop-sleep-over');
      if (!planningGesleeptStop || planningGesleeptStop === stop) return;
      if (planningGesleeptContainer !== container || stop.dataset.groep !== planningGesleeptStop.dataset.groep) return;

      // Vóór of na het doelelement invoegen, naargelang de muispositie t.o.v.
      // het midden ervan.
      const rect = stop.getBoundingClientRect();
      const voorHelft = (e.clientY - rect.top) < rect.height / 2;
      stop.parentNode.insertBefore(planningGesleeptStop, voorHelft ? stop : stop.nextSibling);

      const groep = stop.dataset.groep;
      const volgorde = [...container.querySelectorAll('.planning-stop')]
        .filter((el) => el.dataset.groep === groep)
        .map((el, i) => ({ boekingId: el.dataset.boekingId, positie: i + 1 }));
      try {
        await api('/api/planning/volgorde', { method: 'PUT', body: JSON.stringify({ type, volgorde }) });
        laadPlanning();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

function planningRenderKolom(container, items, type) {
  if (!items.length) {
    container.innerHTML = '<p class="leeg-bericht">Niets gepland voor deze dag.</p>';
    return;
  }
  const groepen = planningGroepeerPerVoertuig(items, type);
  let html = '';
  groepen.forEach((lijst, voertuigNaam) => {
    if (!lijst.length) return;
    html += `<div class="planning-voertuiggroep-kop">${voertuigNaam ? `🚐 ${voertuigNaam}` : '⬜ Niet toegewezen'} (${lijst.length})`
      + (voertuigNaam ? ` <button type="button" class="linkbtn planning-route-btn" data-voertuig="${voertuigNaam.replace(/"/g, '&quot;')}" data-type="${type}">🗺️ Route-inschatting</button>` : '')
      + `</div>`;
    html += lijst.map((b) => planningStopHtml(b, type, voertuigNaam)).join('');
  });
  container.innerHTML = html;

  container.querySelectorAll('.planning-stop-voertuig').forEach((select) => {
    select.addEventListener('change', async () => {
      try {
        await api(`/api/dashboard/${select.dataset.boekingId}/voertuig`, {
          method: 'PUT',
          body: JSON.stringify({ voertuig: select.value, type: select.dataset.type }),
        });
        toonToast(select.value ? `${select.value} toegewezen` : 'Voertuig verwijderd');
        laadPlanning();
      } catch (err) {
        alert(err.message);
      }
    });
  });

  planningKoppelProductToggle(container);
  planningKoppelTijdInput(container);
  planningKoppelVoltooidToggle(container);
  planningKoppelDragDrop(container, type);
  planningKoppelRouteInschatting(container);
  planningKoppelDubbelklik(container);
}

// ============================================================
// ROUTE-INSCHATTING (punt 6): de knop gaat rechtstreeks naar de
// Routeplanning-pagina (kaart + sleepbare volgorde) met dit voertuig/deze
// dag/richting al gekozen — geen aparte tekstweergave hier meer.
// ============================================================
function planningKoppelRouteInschatting(container) {
  container.querySelectorAll('.planning-route-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const datum = document.getElementById('planning-datum').value;
      wisselView('routeplanning');
      rpOpenen({ voertuigNaam: btn.dataset.voertuig, datum, type: btn.dataset.type });
    });
  });
}

// ============================================================
// ROUTEPLANNING (eigen pagina): dezelfde route-inschatting als hierboven,
// maar met een kaart (Leaflet + OpenStreetMap-tegels + OSRM-routegeometrie)
// en de mogelijkheid om de volgorde nog te wijzigen door te slepen — de
// volgorde die hier gezet wordt is dezelfde als op de Planning-pagina
// (zelfde /api/planning/volgorde-endpoint), dus beide pagina's blijven altijd
// gesynchroniseerd.
// ============================================================
let rpKaart = null;
let rpMarkers = [];
let rpPolyline = null;
let rpGesleeptStop = null;

function rpVulVoertuigSelect(voorkeurNaam) {
  const select = document.getElementById('rp-voertuig');
  const huidige = voorkeurNaam || select.value;
  select.innerHTML = VOERTUIGEN.length
    ? VOERTUIGEN.map((v) => `<option value="${v.naam}">${v.naam}</option>`).join('')
    : '<option value="">Geen voertuigen ingesteld</option>';
  if (huidige && VOERTUIGEN.some((v) => v.naam === huidige)) select.value = huidige;
}

// voorkeur: optioneel { voertuigNaam, datum, type } — gebruikt bij het
// doorklikken vanuit de Planning-pagina ("🗺️ Op kaart bekijken").
function rpOpenen(voorkeur) {
  rpVertrekHandmatig = false;
  rpVulVoertuigSelect(voorkeur && voorkeur.voertuigNaam);
  const datumEl = document.getElementById('rp-datum');
  if (voorkeur && voorkeur.datum) datumEl.value = voorkeur.datum;
  else if (!datumEl.value) datumEl.value = new Date().toISOString().slice(0, 10);
  if (voorkeur && voorkeur.type) document.getElementById('rp-type').value = voorkeur.type;
  if (voorkeur && voorkeur.voertuigNaam) document.getElementById('rp-voertuig').value = voorkeur.voertuigNaam;
  if (document.getElementById('rp-voertuig').value) rpLaadRoute();
}

function rpInitKaart() {
  if (rpKaart) return;
  rpKaart = L.map('rp-kaart').setView([51.05, 3.85], 9); // ongeveer regio Overmere, tot er stops zijn
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bijdragers',
    maxZoom: 19,
  }).addTo(rpKaart);
}

const rpMagazijnIcon = L.divIcon({
  html: '🏠',
  className: 'rp-magazijn-icoon',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

function rpRenderKaart(data) {
  rpInitKaart();
  rpMarkers.forEach((m) => rpKaart.removeLayer(m));
  rpMarkers = [];
  if (rpPolyline) { rpKaart.removeLayer(rpPolyline); rpPolyline = null; }

  if (data.magazijn) {
    const magazijnMarker = L.marker([data.magazijn.lat, data.magazijn.lng], { icon: rpMagazijnIcon }).addTo(rpKaart)
      .bindPopup(`<strong>🏠 Magazijn</strong><br>${data.magazijn.adres}<br>Vertrek ${data.magazijn.vertrekTijd} · terug ~${data.magazijn.terugTijd}`);
    rpMarkers.push(magazijnMarker);
  }

  const gekend = data.stops.filter((s) => !s.geenLocatie && s.lat != null && s.lng != null);
  gekend.forEach((s, i) => {
    const marker = L.marker([s.lat, s.lng]).addTo(rpKaart)
      .bindPopup(`<strong>${i + 1}. ${s.klantNaam}</strong><br>${s.adres || ''}<br>Aankomst ~${s.aankomstTijd}`);
    rpMarkers.push(marker);
  });

  const bolvormBoundsPunten = data.magazijn ? [[data.magazijn.lat, data.magazijn.lng], ...gekend.map((s) => [s.lat, s.lng])] : gekend.map((s) => [s.lat, s.lng]);
  if (data.geometrie && Array.isArray(data.geometrie.coordinates) && data.geometrie.coordinates.length) {
    const latlngs = data.geometrie.coordinates.map(([lng, lat]) => [lat, lng]);
    rpPolyline = L.polyline(latlngs, { color: '#e8631e', weight: 4 }).addTo(rpKaart);
    rpKaart.fitBounds(rpPolyline.getBounds(), { padding: [30, 30] });
  } else if (bolvormBoundsPunten.length) {
    rpKaart.fitBounds(L.latLngBounds(bolvormBoundsPunten), { padding: [30, 30] });
  }
}

function rpRenderLijst(data, voertuigNaam, datum, type) {
  const container = document.getElementById('rp-lijst');
  if (!data.stops.length) {
    container.innerHTML = '<p class="leeg-bericht">Niets gepland voor deze combinatie.</p>';
    return;
  }
  const magazijnVertrekHtml = data.magazijn ? `
    <div class="rp-stop rp-magazijn-rij">
      <span class="rp-stop-greep">🏠</span>
      <span class="rp-stop-info"><strong>Magazijn (vertrek)</strong><br><span class="uitleg">${data.magazijn.adres} · ${data.magazijn.vertrekTijd}</span></span>
    </div>
  ` : '';
  const magazijnTerugHtml = data.magazijn ? `
    <div class="rp-stop rp-magazijn-rij">
      <span class="rp-stop-greep">🏠</span>
      <span class="rp-stop-info"><strong>Magazijn (terug)</strong><br><span class="uitleg">${data.magazijn.adres} · ~${data.magazijn.terugTijd}${data.magazijn.terugRijtijdMinuten != null ? ` (${data.magazijn.terugRijtijdMinuten} min rijden)` : ''}</span></span>
    </div>
  ` : '';

  container.innerHTML = magazijnVertrekHtml + data.stops.map((s, i) => `
    <div class="rp-stop" draggable="true" data-boeking-id="${s.boekingId}">
      <span class="rp-stop-greep" title="Sleep om de volgorde te wijzigen">⠿</span>
      <span class="rp-stop-nr">${i + 1}</span>
      <span class="rp-stop-info">
        <strong>${s.klantNaam}</strong>${s.geenLocatie ? ' <span class="uitleg">(adres niet gelokaliseerd)</span>' : ''}<br>
        <span class="uitleg">${s.adres || ''}</span><br>
        <span class="uitleg">Aankomst ~${s.aankomstTijd}${s.rijtijdMinuten != null ? ` (${s.rijtijdMinuten} min rijden)` : ''}${s.opstelMinuten ? ` · ${s.opstelMinuten} min opstellen` : ''}</span>
      </span>
    </div>
  `).join('') + magazijnTerugHtml;

  container.querySelectorAll('.rp-stop:not(.rp-magazijn-rij)').forEach((el) => {
    el.addEventListener('dragstart', () => {
      rpGesleeptStop = el;
      el.classList.add('rp-stop-wordt-gesleept');
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('rp-stop-wordt-gesleept');
      container.querySelectorAll('.rp-stop-sleep-over').forEach((n) => n.classList.remove('rp-stop-sleep-over'));
      rpGesleeptStop = null;
    });
    el.addEventListener('dragover', (e) => {
      if (!rpGesleeptStop || rpGesleeptStop === el) return;
      e.preventDefault();
      el.classList.add('rp-stop-sleep-over');
    });
    el.addEventListener('dragleave', () => el.classList.remove('rp-stop-sleep-over'));
    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      el.classList.remove('rp-stop-sleep-over');
      if (!rpGesleeptStop || rpGesleeptStop === el) return;
      const rect = el.getBoundingClientRect();
      const voorHelft = (e.clientY - rect.top) < rect.height / 2;
      el.parentNode.insertBefore(rpGesleeptStop, voorHelft ? el : el.nextSibling);

      const volgorde = [...container.querySelectorAll('.rp-stop:not(.rp-magazijn-rij)')].map((node, idx) => ({ boekingId: node.dataset.boekingId, positie: idx + 1 }));
      try {
        await api('/api/planning/volgorde', { method: 'PUT', body: JSON.stringify({ type, volgorde }) });
        rpLaadRoute();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// true zodra Jonas zelf de vertrektijd heeft ingetikt (om te simuleren "als ik
// om X vertrek...") — dan sturen we die mee als override i.p.v. het
// automatisch afgeleide tijdstip te laten overschrijven bij elke herlading.
// Wordt gereset bij een nieuwe voertuig/dag/richting-keuze (rpOpenen).
let rpVertrekHandmatig = false;

async function rpLaadRoute() {
  const datum = document.getElementById('rp-datum').value;
  const voertuigNaam = document.getElementById('rp-voertuig').value;
  const type = document.getElementById('rp-type').value;
  const vertrektijdEl = document.getElementById('rp-vertrektijd');
  const samenvatting = document.getElementById('rp-samenvatting');
  if (!datum || !voertuigNaam) {
    samenvatting.textContent = 'Kies een datum en een voertuig.';
    return;
  }
  samenvatting.textContent = 'Route wordt berekend...';
  try {
    let url = `/api/planning/route-inschatting?voertuigNaam=${encodeURIComponent(voertuigNaam)}&datum=${encodeURIComponent(datum)}&type=${encodeURIComponent(type)}`;
    if (rpVertrekHandmatig && vertrektijdEl.value) url += `&vertrekTijd=${encodeURIComponent(vertrektijdEl.value)}`;
    const data = await api(url);
    vertrektijdEl.value = data.vertrekTijd || '';
    rpRenderKaart(data);
    rpRenderLijst(data, voertuigNaam, datum, type);
    if (!data.stops.length) {
      samenvatting.textContent = 'Niets gepland voor deze combinatie.';
    } else {
      const uur = Math.floor(data.totaalMinuten / 60);
      const min = data.totaalMinuten % 60;
      samenvatting.textContent = `Vertrek magazijn ${data.vertrekTijd} → terug rond ${data.eindTijd} (±${uur}u${String(min).padStart(2, '0')}, waarvan ${data.totaalRijtijdMinuten} min rijden) — gewoon een inschatting.`
        + ((data.waarschuwingen || []).length ? ` ${data.waarschuwingen.join(' ')}` : '');
    }
  } catch (err) {
    samenvatting.textContent = err.message;
  }
}

document.getElementById('btn-rp-laden').addEventListener('click', rpLaadRoute);
document.getElementById('rp-voertuig').addEventListener('change', () => { rpVertrekHandmatig = false; rpLaadRoute(); });
document.getElementById('rp-type').addEventListener('change', () => { rpVertrekHandmatig = false; rpLaadRoute(); });
document.getElementById('rp-datum').addEventListener('change', () => { rpVertrekHandmatig = false; rpLaadRoute(); });
document.getElementById('rp-vertrektijd').addEventListener('change', () => { rpVertrekHandmatig = true; rpLaadRoute(); });

// Bereik-weergave (Deze week/Volgende week/Aangepast, ...): per dag gegroepeerd
// en daarbinnen per voertuig. Voertuig toewijzen kan hier ook al (zelfde
// select als in dagmodus) — enkel slepen (de volgorde is altijd per dag) en
// de laadlijst/leveringslijst/afhaallijst kan enkel op de dag zelf.
function planningBereikStopHtml(b, type) {
  const adres = dashboardAdresTekst(b);
  const voertuigVeld = type === 'levering' ? 'voertuig_levering' : 'voertuig_afhaling';
  const voltooidVeld = type === 'levering' ? 'levering_voltooid' : 'afhaling_voltooid';
  return `
    <div class="planning-stop${b[voltooidVeld] ? ' planning-stop-voltooid' : ''}" data-boeking-id="${b.id}" data-klant="${b.klant_naam}">
      ${planningVoltooidToggleHtml(b, type)}
      ${planningTijdSelectHtml(b, type)}
      <span class="planning-stop-info" title="${b.klant_naam} — dubbelklik voor het dossier">
        ${planningProductenHtml(b)}${zekerAfhalenIconHtml(b, type)} · ${adres}
      </span>
      <select class="planning-stop-voertuig" data-boeking-id="${b.id}" data-type="${type}" title="Voertuig">${voertuigSelectOpties(b[voertuigVeld])}</select>
    </div>
  `;
}

function planningRenderBereikKolom(container, items, type) {
  if (!items.length) {
    container.innerHTML = '<p class="leeg-bericht">Niets gepland in deze periode.</p>';
    return;
  }
  const datumVeld = type === 'levering' ? 'gewenste_datum_start' : 'gewenste_datum_einde';
  const tijdVeld = type === 'levering' ? 'leveringstijd' : 'afhaaltijd';
  // Groeperen op de effectieve dag (leveringstijd/afhaaltijd), niet zomaar de
  // huurperiode — bij een bewust afwijkende leverdatum/afhaaldatum (⚡, zie
  // dossier) staat die al op die afwijkende dag (de server filtert/sorteert
  // deze bereiklijst ook al zo, zie utils/effectieveDatum.js), anders dook
  // zo'n stop toch nog onder de verkeerde dagkop op.
  const perDag = new Map();
  items.forEach((b) => {
    const dag = b[tijdVeld] ? new Date(b[tijdVeld]).toISOString().slice(0, 10) : (b[datumVeld] || '').slice(0, 10);
    if (!perDag.has(dag)) perDag.set(dag, []);
    perDag.get(dag).push(b);
  });

  let html = '';
  [...perDag.entries()].sort(([a], [c]) => a.localeCompare(c)).forEach(([dag, lijst]) => {
    html += `<div class="planning-dag-kop">${fmtDatum(dag)}</div>`;
    const groepen = planningGroepeerPerVoertuig(lijst, type);
    groepen.forEach((groepLijst, voertuigNaam) => {
      if (!groepLijst.length) return;
      html += `<div class="planning-voertuiggroep-kop">${voertuigNaam ? `🚐 ${voertuigNaam}` : '⬜ Niet toegewezen'} (${groepLijst.length})</div>`;
      html += groepLijst.map((b) => planningBereikStopHtml(b, type)).join('');
    });
  });
  container.innerHTML = html;

  container.querySelectorAll('.planning-stop-voertuig').forEach((select) => {
    select.addEventListener('change', async () => {
      try {
        await api(`/api/dashboard/${select.dataset.boekingId}/voertuig`, {
          method: 'PUT',
          body: JSON.stringify({ voertuig: select.value, type: select.dataset.type }),
        });
        toonToast(select.value ? `${select.value} toegewezen` : 'Voertuig verwijderd');
        laadPlanning();
      } catch (err) {
        alert(err.message);
      }
    });
  });

  planningKoppelProductToggle(container);
  planningKoppelTijdInput(container);
  planningKoppelVoltooidToggle(container);
  planningKoppelDubbelklik(container);
}

// Toont/verbergt de dagkiezer, voertuigbeheer en PDF-knoppen t.o.v. de
// periode-info, naargelang de huidige modus — zelfde principe als
// dashboardToonModusUI hierboven.
function planningToonModusUI(actieveSleutel) {
  document.getElementById('planning-datumkiezer').hidden = planningModus === 'bereik';
  const bereikInfoEl = document.getElementById('planning-bereik-info');
  bereikInfoEl.hidden = planningModus !== 'bereik';
  if (planningModus === 'bereik') {
    bereikInfoEl.textContent = `${fmtDatum(planningBereikVanaf)} — ${fmtDatum(planningBereikTot)}`;
  }
  document.querySelectorAll('#planning-snelfilters button').forEach((btn) => {
    btn.classList.toggle('actief', btn.dataset.pbereik === actieveSleutel);
  });
  document.getElementById('planning-uitleg').hidden = planningModus === 'bereik';
  document.getElementById('planning-uitleg-bereik').hidden = planningModus !== 'bereik';
  document.getElementById('planning-voertuigbeheer').hidden = planningModus === 'bereik';
  document.querySelectorAll('#planning-dashboard-kolommen .planning-kolom-acties').forEach((el) => {
    el.hidden = planningModus === 'bereik';
  });
}

function planningGaNaarDag(iso) {
  planningModus = 'dag';
  document.getElementById('planning-aangepast-bereik').hidden = true;
  document.getElementById('planning-datum').value = iso;
  planningToonModusUI(iso === planningVandaagIso() ? 'vandaag' : null);
  laadPlanning();
}

// Vanuit een boekingdossier rechtstreeks naar Planning voor een specifieke
// dag van die boeking (leverdatum of afhaaldatum) — op vraag van Jonas, als
// omgekeerde van de dubbelklik-navigatie hieronder (dossier -> Planning).
// wisselView('planning') zorgt zelf al voor een eerste laadPlanning()-aanroep,
// maar planningGaNaarDag() erna is nodig om planningModus zeker op 'dag' te
// zetten (anders zou een eerder geopende periode-weergave blijven hangen) en
// om effectief naar de juiste datum te springen.
function planningGaNaarPlanningVoorDag(datumIso) {
  if (!datumIso) return;
  wisselView('planning');
  planningGaNaarDag(String(datumIso).slice(0, 10));
}

function planningGaNaarBereik(vanaf, tot, sleutel) {
  planningModus = 'bereik';
  planningBereikVanaf = vanaf;
  planningBereikTot = tot;
  document.getElementById('planning-aangepast-bereik').hidden = sleutel !== 'aangepast';
  planningToonModusUI(sleutel);
  laadPlanning();
}

async function laadPlanning() {
  await laadVoertuigen();
  laadVoertuigenBeheer();

  const leveringenEl = document.getElementById('planning-leveringen-lijst');
  const ophalingenEl = document.getElementById('planning-ophalingen-lijst');
  leveringenEl.innerHTML = '<p class="leeg-bericht">Laden...</p>';
  ophalingenEl.innerHTML = '<p class="leeg-bericht">Laden...</p>';

  const bereikModus = planningModus === 'bereik';
  let data;
  if (bereikModus) {
    data = await api(`/api/planning?vanaf=${planningBereikVanaf}&tot=${planningBereikTot}`);
  } else {
    const datumVeld = document.getElementById('planning-datum');
    if (!datumVeld.value) datumVeld.value = planningVandaagIso();
    planningHuidigeDatum = datumVeld.value;
    data = await api(`/api/planning?datum=${planningHuidigeDatum}`);
  }
  planningLaatsteData = data;

  document.getElementById('planning-aantal-leveringen').textContent = `(${data.leveringen.length})`;
  document.getElementById('planning-aantal-ophalingen').textContent = `(${data.ophalingen.length})`;

  if (bereikModus) {
    planningRenderBereikKolom(leveringenEl, data.leveringen, 'levering');
    planningRenderBereikKolom(ophalingenEl, data.ophalingen, 'afhaling');
  } else {
    planningRenderKolom(leveringenEl, data.leveringen, 'levering');
    planningRenderKolom(ophalingenEl, data.ophalingen, 'afhaling');
  }

  // Persoonlijke agendapunten (zie onder) — los van leveringen/ophalingen,
  // dus een eigen, niet-blokkerende laadbeurt.
  laadPlanningAgenda();
}

// ============================================================
// PLANNING — Persoonlijke agendapunten (zie migratie 066/routes/agenda.js):
// losse items zoals "we nemen deel aan een beurs", getoond als derde kolom
// naast Te leveren/Af te halen. Bewust een platte, ongegroepeerde lijst
// (geen voertuigen/volgorde hier, zie planningRenderKolom/-BereikKolom
// hierboven voor dat stuk) — meegeladen voor dezelfde dag/periode als de
// rest van Planning.
// ============================================================
function planningAgendaItemHtml(item) {
  const periodeLabel = item.datum_start === item.datum_einde
    ? fmtDatum(item.datum_start)
    : `${fmtDatum(item.datum_start)} – ${fmtDatum(item.datum_einde)}`;
  return `
    <div class="agenda-item" data-id="${item.id}" data-titel="${escapeHtmlVeilig(item.titel)}" data-omschrijving="${escapeHtmlVeilig(item.omschrijving || '')}" data-datum-start="${item.datum_start}" data-datum-einde="${item.datum_einde}">
      <div class="agenda-item-kop">
        <strong>${escapeHtmlVeilig(item.titel)}</strong>
        <span class="agenda-item-acties">
          <button type="button" class="linkbtn agenda-bewerken" title="Bewerken">✎</button>
          <button type="button" class="verwijder agenda-verwijderen" title="Verwijderen">✕</button>
        </span>
      </div>
      <div class="agenda-item-periode">${periodeLabel}</div>
      ${item.omschrijving ? `<div class="agenda-item-omschrijving">${escapeHtmlVeilig(item.omschrijving)}</div>` : ''}
    </div>`;
}

// item = null -> nieuw item (datums voorgesteld als vandaag — deze kolom is
// bewust LOS van de dag/periode die Planning daarboven toont, zie
// laadPlanningAgenda hieronder); item = bestaand object -> bewerken,
// formulier voorgevuld. Zelfde formulier voor beide (enkel pa-id maakt het
// verschil tussen POST en PUT bij het opslaan, zie hieronder).
function planningAgendaFormToon(item) {
  const standaardDatum = planningVandaagIso();
  document.getElementById('pa-id').value = item ? item.id : '';
  document.getElementById('pa-titel').value = item ? item.titel : '';
  document.getElementById('pa-omschrijving').value = item ? (item.omschrijving || '') : '';
  document.getElementById('pa-datum-start').value = item ? item.datum_start : standaardDatum;
  document.getElementById('pa-datum-einde').value = item ? item.datum_einde : standaardDatum;
  document.getElementById('planning-agenda-fout').textContent = '';
  document.getElementById('form-planning-agenda').hidden = false;
}

function planningAgendaFormVerbergen() {
  document.getElementById('form-planning-agenda').hidden = true;
}

document.getElementById('btn-planning-agenda-toevoegen').addEventListener('click', () => planningAgendaFormToon(null));
document.getElementById('btn-planning-agenda-annuleren').addEventListener('click', planningAgendaFormVerbergen);

document.getElementById('form-planning-agenda').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('planning-agenda-fout');
  elFout.textContent = '';
  const id = document.getElementById('pa-id').value;
  const datumStart = document.getElementById('pa-datum-start').value;
  const body = {
    titel: document.getElementById('pa-titel').value.trim(),
    omschrijving: document.getElementById('pa-omschrijving').value.trim() || null,
    datum_start: datumStart,
    datum_einde: document.getElementById('pa-datum-einde').value || datumStart,
  };
  if (!body.titel) { elFout.textContent = 'Titel is verplicht.'; return; }
  if (!body.datum_start) { elFout.textContent = 'Kies een datum.'; return; }
  try {
    if (id) {
      await api(`/api/agenda-items/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    } else {
      await api('/api/agenda-items', { method: 'POST', body: JSON.stringify(body) });
    }
    planningAgendaFormVerbergen();
    laadPlanningAgenda();
  } catch (err) {
    elFout.textContent = err.message;
  }
});

function planningAgendaKoppelActies(container) {
  container.querySelectorAll('.agenda-bewerken').forEach((btn) => {
    btn.addEventListener('click', () => {
      const regel = btn.closest('.agenda-item');
      planningAgendaFormToon({
        id: regel.dataset.id,
        titel: regel.dataset.titel,
        omschrijving: regel.dataset.omschrijving,
        datum_start: regel.dataset.datumStart,
        datum_einde: regel.dataset.datumEinde,
      });
    });
  });
  container.querySelectorAll('.agenda-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const regel = btn.closest('.agenda-item');
      if (!confirm('Dit agendapunt verwijderen?')) return;
      try {
        await api(`/api/agenda-items/${regel.dataset.id}`, { method: 'DELETE' });
        laadPlanningAgenda();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// FIX (Jonas: een beurs toegevoegd terwijl Planning op een andere dag/
// periode stond, en het item verscheen nergens): bewust GEEN filter op
// planningHuidigeDatum/planningModus meer — deze kolom toont altijd gewoon
// alle lopende + nog komende persoonlijke items (?vanaf=vandaag, geen
// bovengrens), ongeacht welke dag/periode je daarboven aan het bekijken bent.
// Verlopen items (datum_einde in het verleden) vallen vanzelf weg, geen
// aparte opruiming nodig.
async function laadPlanningAgenda() {
  const container = document.getElementById('planning-agenda-lijst');
  if (!container) return;
  let items;
  try {
    items = await api(`/api/agenda-items?vanaf=${planningVandaagIso()}`);
  } catch (err) {
    container.innerHTML = `<p class="leeg-bericht">Kon persoonlijke items niet laden: ${err.message}</p>`;
    return;
  }
  document.getElementById('planning-aantal-agenda').textContent = `(${items.length})`;
  container.innerHTML = items.length
    ? items.map(planningAgendaItemHtml).join('')
    : '<p class="leeg-bericht">Geen persoonlijke items.</p>';
  planningAgendaKoppelActies(container);
}

document.getElementById('planning-datum').addEventListener('change', (e) => planningGaNaarDag(e.target.value));
document.getElementById('btn-planning-vorige').addEventListener('click', () => {
  const veld = document.getElementById('planning-datum');
  const d = new Date(veld.value || planningVandaagIso());
  d.setDate(d.getDate() - 1);
  planningGaNaarDag(d.toISOString().slice(0, 10));
});
document.getElementById('btn-planning-volgende').addEventListener('click', () => {
  const veld = document.getElementById('planning-datum');
  const d = new Date(veld.value || planningVandaagIso());
  d.setDate(d.getDate() + 1);
  planningGaNaarDag(d.toISOString().slice(0, 10));
});
document.getElementById('btn-planning-vandaag').addEventListener('click', () => planningGaNaarDag(planningVandaagIso()));

// Snelfilters boven Planning: Vandaag/Morgen (dagmodus, zelfde als de
// datumkiezer) en Deze/Volgende/Vorige week, Vorige maand (bereik-modus,
// enkel-lezen) — hergebruikt dezelfde berekenDatumRange als het Dashboard.
// Zelfde kanttekening als bij dashboardBereikVanafKalender hierboven: pas
// verderop in dit bestand effectief aangemaakt, na KALENDER_MAAND_NAMEN/
// maakKalenderWidget().
let planningBereikVanafKalender = null;
let planningBereikTotKalender = null;

document.querySelectorAll('#planning-snelfilters button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sleutel = btn.dataset.pbereik;
    if (sleutel === 'aangepast') {
      const [vanaf, tot] = planningModus === 'bereik'
        ? [planningBereikVanaf, planningBereikTot]
        : [planningVandaagIso(), planningVandaagIso()];
      planningBereikVanafKalender?.stelDatum(vanaf);
      planningBereikTotKalender?.stelDatum(tot);
      document.getElementById('planning-aangepast-bereik').hidden = false;
      document.querySelectorAll('#planning-snelfilters button').forEach((b) => b.classList.toggle('actief', b === btn));
      return;
    }
    if (sleutel === 'vandaag' || sleutel === 'morgen') {
      const [iso] = berekenDatumRange(sleutel);
      planningGaNaarDag(iso);
      return;
    }
    const [vanaf, tot] = berekenDatumRange(sleutel);
    planningGaNaarBereik(vanaf, tot, sleutel);
  });
});

document.getElementById('btn-planning-bereik-toepassen').addEventListener('click', () => {
  const vanaf = document.getElementById('planning-bereik-vanaf').value;
  const tot = document.getElementById('planning-bereik-tot').value;
  if (!vanaf || !tot) return alert('Kies zowel een "van"- als een "tot"-datum.');
  if (vanaf > tot) return alert('De "van"-datum moet vóór de "tot"-datum liggen.');
  planningGaNaarBereik(vanaf, tot, 'aangepast');
});

// ============================================================
// PLANNING — laadlijst / leveringslijst / afhaallijst (PDF)
// ============================================================
// Geen aparte PDF-bibliotheek nodig: net als "Print drop sheet" bij
// Boekingenoverzicht (zie bouwDropSheetHtml hierboven) bouwen we een
// afdrukvriendelijke HTML-versie op en gebruiken we window.print() — in het
// printvenster kiest Jonas gewoon "Opslaan als PDF" i.p.v. een fysieke printer.
function planningLogistiekTotalen(b) {
  const producten = b.producten_detail || [];
  const totalen = {
    gewicht: 0, valmatten: 0, piketten: 0, zandzakken: 0,
    kabelStandaard: 0, kabelDubbel: 0,
    motoren: new Map(), // type -> aantal
    overige: new Map(), // omschrijving -> aantal
  };
  producten.forEach((p) => {
    const aantal = Number(p.aantal) || 1;
    totalen.gewicht += (Number(p.gewicht_kg) || 0) * aantal;
    totalen.valmatten += (Number(p.aantal_valmatten) || 0) * aantal;
    totalen.piketten += (Number(p.aantal_piketten) || 0) * aantal;
    totalen.zandzakken += (Number(p.aantal_zandzakken) || 0) * aantal;
    totalen.kabelStandaard += (Number(p.verlengkabel_standaard) || 0) * aantal;
    totalen.kabelDubbel += (Number(p.verlengkabel_dubbel) || 0) * aantal;
    if (p.motor_type) {
      totalen.motoren.set(p.motor_type, (totalen.motoren.get(p.motor_type) || 0) + (Number(p.aantal_motors) || 1) * aantal);
    }
    if (p.overige_benodigdheden) {
      totalen.overige.set(p.overige_benodigdheden, (totalen.overige.get(p.overige_benodigdheden) || 0) + aantal);
    }
  });
  return totalen;
}
function planningMotorenLabel(motorenMap) {
  return [...motorenMap.entries()].map(([type, aantal]) => `${aantal}x ${type}`).join(', ');
}
function planningOverigeLabel(overigeMap) {
  return [...overigeMap.entries()].map(([naam, aantal]) => (aantal > 1 ? `${aantal}x ${naam}` : naam)).join(', ');
}

function planningPrintKopHtml(titel, subtitel) {
  const vandaag = new Date().toLocaleDateString('nl-BE');
  return `<h2>${titel}</h2><p class="uitleg">${subtitel} — afgedrukt op ${vandaag}</p>`;
}

// Laadlijst: per voertuig, met per stop de logistieke gegevens (gewicht,
// motor, valmatten/piketten/zandzakken) en een subtotaal per voertuig +
// eindtotaal — wat Jonas nodig heeft om de wagen(s) te beladen. Enkel zinvol
// voor een specifieke dag, dus enkel beschikbaar in dagmodus (zie
// planningToonModusUI, die de knop dan verbergt).
function planningBouwLaadlijstHtml() {
  const data = planningLaatsteData;
  if (!data || !data.leveringen.length) return '<p class="leeg-bericht">Niets te leveren op deze dag.</p>';
  const groepen = planningGroepeerPerVoertuig(data.leveringen, 'levering');
  let html = planningPrintKopHtml('Laadlijst', `Te leveren op ${fmtDatum(planningHuidigeDatum)}`);
  const eindtotaal = { gewicht: 0, valmatten: 0, piketten: 0, zandzakken: 0, kabelStandaard: 0, kabelDubbel: 0, motoren: new Map(), overige: new Map() };
  const merge = (doel, bron) => { bron.forEach((aantal, key) => doel.set(key, (doel.get(key) || 0) + aantal)); };

  groepen.forEach((lijst, voertuigNaam) => {
    if (!lijst.length) return;
    html += `<div class="planning-print-groep-kop">${voertuigNaam ? `🚐 ${voertuigNaam}` : '⬜ Niet toegewezen'}</div>`;
    html += `<table class="planning-print-tabel"><thead><tr>
      <th>Tijd</th><th>Klant</th><th>Product(en)</th><th>Motor</th>
      <th>Gewicht</th><th>Valmatten</th><th>Piketten</th><th>Zandzakken</th><th>Kabel std/dub</th><th>Overige</th>
    </tr></thead><tbody>`;
    const subtotaal = { gewicht: 0, valmatten: 0, piketten: 0, zandzakken: 0, kabelStandaard: 0, kabelDubbel: 0, motoren: new Map(), overige: new Map() };
    lijst.forEach((b) => {
      const t = planningLogistiekTotalen(b);
      subtotaal.gewicht += t.gewicht;
      subtotaal.valmatten += t.valmatten;
      subtotaal.piketten += t.piketten;
      subtotaal.zandzakken += t.zandzakken;
      subtotaal.kabelStandaard += t.kabelStandaard;
      subtotaal.kabelDubbel += t.kabelDubbel;
      merge(subtotaal.motoren, t.motoren);
      merge(subtotaal.overige, t.overige);
      html += `<tr>
        <td>${planningEffectieveTijdWaarde(b, 'levering')}</td>
        <td>${b.klant_naam}</td>
        <td>${b.producten_namen || '—'}</td>
        <td>${planningMotorenLabel(t.motoren) || '—'}</td>
        <td>${t.gewicht ? t.gewicht.toFixed(0) + ' kg' : '—'}</td>
        <td>${t.valmatten || '—'}</td>
        <td>${t.piketten || '—'}</td>
        <td>${t.zandzakken || '—'}</td>
        <td>${(t.kabelStandaard || t.kabelDubbel) ? `${t.kabelStandaard}/${t.kabelDubbel}` : '—'}</td>
        <td>${planningOverigeLabel(t.overige) || '—'}</td>
      </tr>`;
    });
    html += `<tr class="planning-print-totaalrij">
      <td colspan="4">Subtotaal ${voertuigNaam || 'niet toegewezen'}</td>
      <td>${subtotaal.gewicht.toFixed(0)} kg</td><td>${subtotaal.valmatten}</td><td>${subtotaal.piketten}</td><td>${subtotaal.zandzakken}</td>
      <td>${subtotaal.kabelStandaard}/${subtotaal.kabelDubbel}</td><td>${planningOverigeLabel(subtotaal.overige) || '—'}</td>
    </tr>`;
    html += '</tbody></table>';
    eindtotaal.gewicht += subtotaal.gewicht;
    eindtotaal.valmatten += subtotaal.valmatten;
    eindtotaal.piketten += subtotaal.piketten;
    eindtotaal.zandzakken += subtotaal.zandzakken;
    eindtotaal.kabelStandaard += subtotaal.kabelStandaard;
    eindtotaal.kabelDubbel += subtotaal.kabelDubbel;
    merge(eindtotaal.motoren, subtotaal.motoren);
    merge(eindtotaal.overige, subtotaal.overige);
  });

  html += `<p class="planning-print-eindtotaal">Totaal alle voertuigen: ${eindtotaal.gewicht.toFixed(0)} kg · ${eindtotaal.valmatten} valmatten · ${eindtotaal.piketten} piketten · ${eindtotaal.zandzakken} zandzakken · ${eindtotaal.kabelStandaard}/${eindtotaal.kabelDubbel} kabels (std/dub)${eindtotaal.motoren.size ? ' · ' + planningMotorenLabel(eindtotaal.motoren) : ''}${eindtotaal.overige.size ? ' · ' + planningOverigeLabel(eindtotaal.overige) : ''}</p>`;
  return html;
}

// Leveringslijst/afhaallijst: eenvoudige, per voertuig gegroepeerde route-
// lijst (tijd/klant/telefoon/adres/producten) zonder de logistieke totalen —
// dit is wat de chauffeur onderweg nodig heeft, geen laadgegevens.
function planningBouwEenvoudigeLijstHtml(items, type, titel) {
  if (!items.length) return '<p class="leeg-bericht">Niets gepland op deze dag.</p>';
  const groepen = planningGroepeerPerVoertuig(items, type);
  let html = planningPrintKopHtml(titel, `${type === 'levering' ? 'Te leveren' : 'Af te halen'} op ${fmtDatum(planningHuidigeDatum)}`);
  groepen.forEach((lijst, voertuigNaam) => {
    if (!lijst.length) return;
    html += `<div class="planning-print-groep-kop">${voertuigNaam ? `🚐 ${voertuigNaam}` : '⬜ Niet toegewezen'} (${lijst.length})</div>`;
    html += `<table class="planning-print-tabel"><thead><tr><th>Tijd</th><th>Klant</th><th>Telefoon</th><th>Adres</th><th>Product(en)</th></tr></thead><tbody>`;
    lijst.forEach((b) => {
      const adres = dashboardAdresTekst(b);
      html += `<tr>
        <td>${planningEffectieveTijdWaarde(b, type)}</td>
        <td>${b.klant_naam}</td>
        <td>${b.klant_telefoon || '—'}</td>
        <td>${adres}</td>
        <td>${b.producten_namen || '—'}</td>
      </tr>`;
    });
    html += '</tbody></table>';
  });
  return html;
}

function planningAfdrukken(html) {
  document.getElementById('planning-print').innerHTML = html;
  document.body.classList.add('print-modus-planning');
  window.print();
}

document.getElementById('btn-planning-laadlijst').addEventListener('click', () => planningAfdrukken(planningBouwLaadlijstHtml()));
document.getElementById('btn-planning-leveringslijst').addEventListener('click', () => {
  planningAfdrukken(planningBouwEenvoudigeLijstHtml(planningLaatsteData ? planningLaatsteData.leveringen : [], 'levering', 'Leveringslijst'));
});
document.getElementById('btn-planning-afhaallijst').addEventListener('click', () => {
  planningAfdrukken(planningBouwEenvoudigeLijstHtml(planningLaatsteData ? planningLaatsteData.ophalingen : [], 'afhaling', 'Afhaallijst'));
});

// ============================================================
// DAGOVERZICHT — dagafsluiting: nog te factureren, vuile/natte producten,
// bijzonderheden bij de boekingen van een gekozen dag.
// ============================================================
function dagoverzichtVandaagIso() {
  return new Date().toISOString().slice(0, 10);
}

function dagoverzichtGaNaarDag(iso) {
  document.getElementById('dagoverzicht-datum').value = iso;
  laadDagoverzicht();
}

document.getElementById('dagoverzicht-datum').addEventListener('change', (e) => dagoverzichtGaNaarDag(e.target.value));
document.getElementById('btn-dagoverzicht-vandaag').addEventListener('click', () => dagoverzichtGaNaarDag(dagoverzichtVandaagIso()));
document.getElementById('btn-dagoverzicht-vorige').addEventListener('click', () => {
  const veld = document.getElementById('dagoverzicht-datum');
  const d = new Date(veld.value || dagoverzichtVandaagIso());
  d.setDate(d.getDate() - 1);
  dagoverzichtGaNaarDag(d.toISOString().slice(0, 10));
});
document.getElementById('btn-dagoverzicht-volgende').addEventListener('click', () => {
  const veld = document.getElementById('dagoverzicht-datum');
  const d = new Date(veld.value || dagoverzichtVandaagIso());
  d.setDate(d.getDate() + 1);
  dagoverzichtGaNaarDag(d.toISOString().slice(0, 10));
});

function dagoverzichtFacturatieHtml(lijst) {
  if (!lijst.length) return '<p class="leeg-bericht">Niets meer te factureren. 👍</p>';
  return `<ul class="dagoverzicht-lijst">${lijst.map((b) => `
    <li>
      <label class="dagoverzicht-vink">
        <input type="checkbox" class="dagoverzicht-facturatie-afvinken" data-boeking-id="${b.id}" />
        <span class="dagoverzicht-datum">${fmtDatum(b.gewenste_datum_start)}</span>
        <button type="button" class="linkbtn dagoverzicht-naar-dossier" data-boeking-id="${b.id}">${b.klant_naam}</button>
        <span class="dagoverzicht-detail">${fmtEuro(b.saldo)}</span>
      </label>
    </li>
  `).join('')}</ul>`;
}

// "Binnenkort"-reminderlijst (facturatie_na_levering, zie migratie 062) —
// zelfde opmaak als dagoverzichtFacturatieHtml hierboven, maar zonder vink
// (er valt hier nog niets af te handelen) en zonder saldo (dat is normaal
// gezien nog gewoon volledig open, dat is precies de bedoeling).
function dagoverzichtFacturatieToekomstHtml(lijst) {
  if (!lijst.length) return '<p class="leeg-bericht">Niets op de planning.</p>';
  return `<ul class="dagoverzicht-lijst">${lijst.map((b) => `
    <li>
      <span class="dagoverzicht-datum">${fmtDatum(b.gewenste_datum_start)}</span>
      <button type="button" class="linkbtn dagoverzicht-naar-dossier" data-boeking-id="${b.id}">${b.klant_naam}</button>
    </li>
  `).join('')}</ul>`;
}

function dagoverzichtVuilHtml(lijst) {
  if (!lijst.length) return '<p class="leeg-bericht">Geen vuile/natte producten op dit moment.</p>';
  return `<ul class="dagoverzicht-lijst">${lijst.map((p) => `
    <li>
      <strong>${p.naam}</strong>
      <button type="button" class="linkbtn dagoverzicht-product-gereinigd" data-product-id="${p.id}">Markeer als gereinigd</button>
    </li>
  `).join('')}</ul>`;
}

function dagoverzichtBijzonderhedenHtml(lijst) {
  if (!lijst.length) return '<p class="leeg-bericht">Geen bijzonderheden bij de boekingen van vandaag.</p>';
  return `<ul class="dagoverzicht-lijst">${lijst.map((b) => `
    <li>
      <button type="button" class="linkbtn dagoverzicht-naar-dossier" data-boeking-id="${b.id}">${b.klant_naam}</button>
      ${b.speciaal_verzoek ? `<span class="dagoverzicht-detail">— ⭐ ${b.speciaal_verzoek_notitie || 'speciaal verzoek'}</span>` : ''}
      ${b.notities ? `<div class="dagoverzicht-notitie">${b.notities}</div>` : ''}
    </li>
  `).join('')}</ul>`;
}

function dagoverzichtKoppelDossierLinks(container) {
  container.querySelectorAll('.dagoverzicht-naar-dossier').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openDetail(btn.dataset.boekingId);
    });
  });
}

function dagoverzichtKoppelFacturatieVinken(container) {
  container.querySelectorAll('.dagoverzicht-facturatie-afvinken').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const li = chk.closest('li');
      li.style.opacity = '0.5';
      try {
        await api(`/api/dagoverzicht/facturatie/${chk.dataset.boekingId}`, {
          method: 'PUT',
          body: JSON.stringify({ afgehandeld: true }),
        });
        laadDagoverzicht();
      } catch (err) {
        li.style.opacity = '';
        chk.checked = false;
        alert(err.message);
      }
    });
  });
}

function dagoverzichtKoppelProductGereinigd(container) {
  container.querySelectorAll('.dagoverzicht-product-gereinigd').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/producten/${btn.dataset.productId}`, {
          method: 'PUT',
          body: JSON.stringify({ staat: 'proper' }),
        });
        laadDagoverzicht();
        laadProductenCache();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

async function laadDagoverzicht() {
  const datumVeld = document.getElementById('dagoverzicht-datum');
  if (!datumVeld.value) datumVeld.value = dagoverzichtVandaagIso();
  const datum = datumVeld.value;

  const data = await api(`/api/dagoverzicht?datum=${datum}`);

  const facturatieEl = document.getElementById('dagoverzicht-facturatie');
  facturatieEl.innerHTML = dagoverzichtFacturatieHtml(data.teFactureren);
  dagoverzichtKoppelDossierLinks(facturatieEl);
  dagoverzichtKoppelFacturatieVinken(facturatieEl);

  const facturatieToekomstEl = document.getElementById('dagoverzicht-facturatie-toekomst');
  facturatieToekomstEl.innerHTML = dagoverzichtFacturatieToekomstHtml(data.teFacturerenToekomst);
  dagoverzichtKoppelDossierLinks(facturatieToekomstEl);

  const vuilEl = document.getElementById('dagoverzicht-vuil');
  vuilEl.innerHTML = dagoverzichtVuilHtml(data.vuileProducten);
  dagoverzichtKoppelProductGereinigd(vuilEl);

  const bijzonderhedenEl = document.getElementById('dagoverzicht-bijzonderheden');
  bijzonderhedenEl.innerHTML = dagoverzichtBijzonderhedenHtml(data.bijzonderheden);
  dagoverzichtKoppelDossierLinks(bijzonderhedenEl);

  // Terwijl we toch bezig zijn: als dit toevallig vandaag is, meteen ook de
  // ster in de menubalk mee bijwerken (anders loopt hij pas achteraf gelijk
  // via de periodieke verversing).
  if (datum === dagoverzichtVandaagIso()) {
    document.getElementById('ster-dagoverzicht').hidden = !(data.bijzonderheden && data.bijzonderheden.length);
  }

  // TODO-lijstje is los van de gekozen dag (zie laadTodo hieronder) — altijd
  // meeladen wanneer het Dagoverzicht geopend/ververst wordt.
  laadTodo();
}

// ============================================================
// TODO — Jonas' eigen, vrije takenlijstje op het Dagoverzicht (zie migratie
// 057/routes/todo.js). Bewust helemaal los van boekingen/klanten: enkel
// tekst + een vink. Zelfde opzet (lijst + afvinken) als "Nog te factureren"
// hierboven, vandaar ook dezelfde .dagoverzicht-lijst-opmaak.
// ============================================================
function todoItemHtml(item) {
  return `
    <li>
      <div class="todo-item${item.afgewerkt ? ' todo-afgewerkt' : ''}" data-id="${item.id}">
        <input type="checkbox" class="todo-vink" ${item.afgewerkt ? 'checked' : ''} />
        <span class="todo-tekst">${item.tekst}</span>
        <button type="button" class="verwijder todo-verwijder" title="Verwijderen">✕</button>
      </div>
    </li>`;
}

function todoKoppelActies(container) {
  container.querySelectorAll('.todo-vink').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const regel = chk.closest('.todo-item');
      const id = regel.dataset.id;
      chk.disabled = true;
      try {
        await api(`/api/todo/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ afgewerkt: chk.checked }),
        });
        laadTodo();
      } catch (err) {
        chk.checked = !chk.checked;
        chk.disabled = false;
        alert(err.message);
      }
    });
  });
  container.querySelectorAll('.todo-verwijder').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const regel = btn.closest('.todo-item');
      const id = regel.dataset.id;
      try {
        await api(`/api/todo/${id}`, { method: 'DELETE' });
        laadTodo();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

async function laadTodo() {
  const container = document.getElementById('dagoverzicht-todo');
  if (!container) return;
  const items = await api('/api/todo');
  container.innerHTML = items.length
    ? items.map(todoItemHtml).join('')
    : '<li class="leeg-bericht">Nog geen taken — voeg er hieronder eentje toe.</li>';
  todoKoppelActies(container);
}

async function todoToevoegen() {
  const veld = document.getElementById('todo-nieuw-tekst');
  const tekst = veld.value.trim();
  if (!tekst) return;
  veld.disabled = true;
  try {
    await api('/api/todo', { method: 'POST', body: JSON.stringify({ tekst }) });
    veld.value = '';
    laadTodo();
  } catch (err) {
    alert(err.message);
  } finally {
    veld.disabled = false;
    veld.focus();
  }
}
document.getElementById('btn-todo-toevoegen').addEventListener('click', todoToevoegen);
document.getElementById('todo-nieuw-tekst').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); todoToevoegen(); }
});

// Ster naast "Dagoverzicht" in de menubalk: licht op zodra er bijzonderheden
// zijn bij een boeking van VANDAAG (los van welke datum je eventueel net aan
// het bekijken bent op de pagina zelf), zodat het zeker opvalt.
async function verversDagoverzichtSter() {
  try {
    const data = await api(`/api/dagoverzicht?datum=${dagoverzichtVandaagIso()}`);
    document.getElementById('ster-dagoverzicht').hidden = !(data.bijzonderheden && data.bijzonderheden.length);
  } catch (e) { /* stil falen — ster blijft gewoon zoals hij was */ }
}

// Badge + ster naast "Aanvragen-inbox": aantal openstaande aanvragen, ook al
// staat de app op Dashboard (de standaard-pagina bij openen).
function zetAanvragenBadge(aantal) {
  const badge = document.getElementById('badge-aanvragen');
  const ster = document.getElementById('ster-aanvragen');
  if (aantal > 0) {
    badge.hidden = false;
    badge.textContent = aantal;
    ster.hidden = false;
  } else {
    badge.hidden = true;
    ster.hidden = true;
  }
}
async function verversAanvragenBadge() {
  try {
    const [nieuw, inBehandeling] = await Promise.all([
      api('/api/boekingen?status=nieuw'),
      api('/api/boekingen?status=in_behandeling'),
    ]);
    zetAanvragenBadge(nieuw.length + inBehandeling.length);
  } catch (e) { /* stil falen */ }
}

// ============================================================
// AANVRAGEN-INBOX
// ============================================================
async function laadAanvragen() {
  const container = document.getElementById('lijst-aanvragen');
  container.innerHTML = '<p class="leeg-bericht">Laden...</p>';
  const [nieuw, inBehandeling] = await Promise.all([
    api('/api/boekingen?status=nieuw'),
    api('/api/boekingen?status=in_behandeling'),
  ]);
  const aanvragen = [...nieuw, ...inBehandeling];

  zetAanvragenBadge(aanvragen.length);

  if (!aanvragen.length) {
    container.innerHTML = '<p class="leeg-bericht">Geen openstaande aanvragen.</p>';
    return;
  }

  container.innerHTML = '';
  for (const b of aanvragen) {
    const kaart = document.createElement('div');
    kaart.className = 'kaart';
    kaart.innerHTML = `
      <div class="kaart-info">
        <h3>${b.klant_naam} ${statusPillHtml(b.status, null, b.laatste_mail_verstuurd_op)}${speciaalSterHtml(b)}</h3>
        <p>📅 ${fmtDatum(b.gewenste_datum_start)}${b.gewenste_datum_start !== b.gewenste_datum_einde ? ' – ' + fmtDatum(b.gewenste_datum_einde) : ''}</p>
        <p>🎪 ${b.producten_namen || '—'}</p>
        <p>📍 ${b.leveringsadres || '—'}</p>
        <p>📞 ${b.klant_telefoon || '—'}</p>
        <p class="beschikbaarheid-badge" data-boeking-id="${b.id}">⏳ Beschikbaarheid controleren…</p>
        ${opvolgenBadgeHtml(b)}
      </div>
      <div class="kaart-acties"></div>
    `;
    const acties = kaart.querySelector('.kaart-acties');

    if (b.status === 'nieuw') {
      acties.appendChild(maakActieKnop('In behandeling nemen', 'btn-behandeling', () => wijzigStatus(b.id, 'in_behandeling')));
    }
    // Jonas: na het accepteren van een aanvraag in de inbox wil hij meteen naar
    // het dossier van die boeking doorgestuurd worden (i.p.v. in de inbox-lijst
    // te blijven) -- openDetail() navigeert vanzelf naar de dossierpagina omdat
    // we hier nog niet in het dossier zitten (zie openDetail()'s eigen uitleg).
    acties.appendChild(maakActieKnop('Accepteren', 'btn-accepteren', async () => {
      await wijzigStatus(b.id, 'geaccepteerd');
      openDetail(b.id);
    }));
    acties.appendChild(maakActieKnop('Weigeren', 'btn-weigeren', () => {
      const reden = prompt('Reden van weigering (optioneel):') || '';
      wijzigStatus(b.id, 'geweigerd', reden);
    }));
    // Jonas: "zou ik bij bezet en alternatief voorstellen, dit niet bij
    // Weigeren zetten, maar effectief, ReedsBezet/alternatief knop maken" --
    // aparte knop, vaste reden (geen prompt), toont wel meteen de
    // alternatieven-kiezer in de klaargezette weigeringsmail. Jonas: "pas
    // gebruiken als het effectief reeds geboekt staat bij iemand anders" --
    // dus pas tonen zodra de beschikbaarheidscheck hieronder (async) een
    // echt conflict teruggeeft, niet standaard bij elke aanvraag.
    const reedsBezetKnop = maakActieKnop('🔁 Reeds bezet — alternatief', 'btn-reeds-bezet', () => {
      wijzigStatus(b.id, 'geweigerd', 'Reeds bezet in de gevraagde periode', true);
    });
    reedsBezetKnop.hidden = true;
    reedsBezetKnop.dataset.boekingId = b.id;
    acties.appendChild(reedsBezetKnop);
    const bekijkKnop = maakActieKnop('Bekijk', '', () => openDetail(b.id));
    acties.appendChild(bekijkKnop);

    container.appendChild(kaart);
  }

  // Beschikbaarheid per aanvraag apart (en async) ophalen i.p.v. de hele lijst te
  // laten wachten op elke controle — zo verschijnt de inbox meteen, en verschijnt
  // de beschikbaarheid-badge van elke kaart zodra die gekend is. Belangrijk bij
  // (o.a. automatisch vanuit het website-formulier aangemaakte) aanvragen die al
  // even blijven liggen: de beschikbaarheid kan ondertussen gewijzigd zijn door
  // een andere boeking op dezelfde datum.
  for (const b of aanvragen) {
    api(`/api/boekingen/${b.id}/beschikbaarheid`)
      .then((resultaat) => {
        const el = container.querySelector(`.beschikbaarheid-badge[data-boeking-id="${b.id}"]`);
        if (!el) return;
        if (resultaat.beschikbaar) {
          el.textContent = '✓ Nog beschikbaar';
          el.className = 'beschikbaarheid-badge beschikbaarheid-ok';
        } else {
          el.innerHTML = `⚠ Niet meer beschikbaar — ${bouwConflictInfoHtml(resultaat.conflicten)}`;
          el.className = 'beschikbaarheid-badge beschikbaarheid-fout';
          el.querySelectorAll('.conflict-link').forEach((link) => {
            link.addEventListener('click', (e) => { e.stopPropagation(); openDetail(link.dataset.boekingId); });
          });
          const reedsBezetKnop = container.querySelector(`.btn-reeds-bezet[data-boeking-id="${b.id}"]`);
          if (reedsBezetKnop) reedsBezetKnop.hidden = false;
        }
      })
      .catch(() => {
        const el = container.querySelector(`.beschikbaarheid-badge[data-boeking-id="${b.id}"]`);
        if (el) el.textContent = '';
      });
  }
}

// Kleine lokale escape-helper -- deze codebase gebruikt verder nergens HTML-
// escaping (intern admin-scherm), maar klant/adresgegevens rechtstreeks in
// innerHTML zetten verdient toch een minimum aan veiligheid.
function escapeHtmlVeilig(tekst) {
  return String(tekst == null ? '' : tekst).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Jonas: "handig zou zijn, dat ik bij het aanvraag overzicht kan zien waar en
// bij wie deze bevestigd staat" -- toont per product MET welke klant/locatie
// het conflicteert, en maakt dat meteen klikbaar naar dat dossier (zie
// .conflict-link hierboven en bij de dossier-banner hieronder). `conflicten`
// komt van GET /api/boekingen/:id/beschikbaarheid (resultaat.conflicten).
function bouwConflictInfoHtml(conflicten) {
  if (!conflicten || !conflicten.length) return 'niet meer beschikbaar';
  return conflicten.map((c) => {
    const boekingenHtml = (c.boekingen || []).map((bk) => {
      const periode = fmtDatum(bk.gewenste_datum_start) + (bk.gewenste_datum_start !== bk.gewenste_datum_einde ? ' – ' + fmtDatum(bk.gewenste_datum_einde) : '');
      const wie = [bk.klant_naam, bk.locatie].filter(Boolean).join(' — ');
      return `<span class="conflict-link" data-boeking-id="${bk.id}" title="Klik om dat dossier te bekijken">${escapeHtmlVeilig(wie || 'onbekende boeking')} (${periode})</span>`;
    }).join(', ');
    return `<strong>${escapeHtmlVeilig(c.product_naam)}</strong>: reeds bezet bij ${boekingenHtml || 'een andere boeking'}`;
  }).join('; ');
}

// ============================================================
// ONLINE BEVESTIGD — aanvragen die de klant zelf bevestigde via de knop in de
// e-mail (klant_bevestigd_op gezet), en nog op status 'bevestigd' staan (dus
// nog niet verder afgewerkt met een betaalverzoek). Een klant-zelfbevestiging
// springt meteen naar 'bevestigd' i.p.v. 'geaccepteerd' (zie
// routes/klant-bevestiging.js) — zo toont het reservatieoverzicht meteen de
// juiste fase i.p.v. "In verwerking" te blijven staan. Zelfde opzet als de
// Aanvragen-inbox hierboven, maar dan puur ter info + doorklik — de
// eigenlijke vervolgstappen gebeuren in het dossier zelf.
// ============================================================
function zetOnlineBevestigdBadge(aantal) {
  const badge = document.getElementById('badge-online-bevestigd');
  const ster = document.getElementById('ster-online-bevestigd');
  if (aantal > 0) {
    badge.hidden = false;
    badge.textContent = aantal;
    ster.hidden = false;
  } else {
    badge.hidden = true;
    ster.hidden = true;
  }
}
async function verversOnlineBevestigdBadge() {
  try {
    const bevestigd = await api('/api/boekingen?status=bevestigd&klant_bevestigd=1');
    zetOnlineBevestigdBadge(bevestigd.length);
  } catch (e) { /* stil falen */ }
}

// Badge naast "Website-inzendingen": een inzending met verwerkt=false is er
// één waarvoor de automatische omzetting naar een aanvraag NIET gelukt is
// (onherkend product, ontbrekende datum, ...) — zonder dit badge zag Jonas
// zo'n inzending nergens vanzelf verschijnen (geen aanvraag, dus geen plek in
// de Aanvragen-inbox), en kon een nieuwe website-reservatie dus onopgemerkt
// blijven liggen totdat hij toevallig op deze pagina keek.
function zetWebinzendingenBadge(aantal) {
  const badge = document.getElementById('badge-webinzendingen');
  badge.hidden = !(aantal > 0);
  badge.textContent = aantal;
}
async function verversWebinzendingenBadge() {
  try {
    const inzendingen = await api('/api/webinzendingen/website-formulier');
    zetWebinzendingenBadge(inzendingen.filter((i) => !i.verwerkt).length);
  } catch (e) { /* stil falen */ }
}
async function laadOnlineBevestigd() {
  const container = document.getElementById('lijst-online-bevestigd');
  container.innerHTML = '<p class="leeg-bericht">Laden...</p>';
  const bevestigd = await api('/api/boekingen?status=bevestigd&klant_bevestigd=1&sortering=laatst_toegevoegd');

  zetOnlineBevestigdBadge(bevestigd.length);

  if (!bevestigd.length) {
    container.innerHTML = '<p class="leeg-bericht">Geen openstaande online bevestigingen.</p>';
    return;
  }

  container.innerHTML = '';
  for (const b of bevestigd) {
    const kaart = document.createElement('div');
    kaart.className = 'kaart';
    kaart.innerHTML = `
      <div class="kaart-info">
        <h3>${b.klant_naam} ${statusPillHtml(b.status)}</h3>
        <p>✅ Zelf bevestigd op ${fmtDatumTijd(b.klant_bevestigd_op)}</p>
        <p>📅 ${fmtDatum(b.gewenste_datum_start)}${b.gewenste_datum_start !== b.gewenste_datum_einde ? ' – ' + fmtDatum(b.gewenste_datum_einde) : ''}</p>
        <p>🎪 ${b.producten_namen || '—'}</p>
        <p>📍 ${b.leveringsadres || '—'}</p>
        <p>📞 ${b.klant_telefoon || '—'}</p>
      </div>
      <div class="kaart-acties"></div>
    `;
    const acties = kaart.querySelector('.kaart-acties');
    acties.appendChild(maakActieKnop('Bekijk', '', () => openDetail(b.id)));
    container.appendChild(kaart);
  }
}

function maakActieKnop(label, klasse, onClick) {
  const btn = document.createElement('button');
  btn.textContent = label;
  if (klasse) btn.className = klasse;
  btn.addEventListener('click', onClick);
  return btn;
}

async function wijzigStatus(boekingId, nieuweStatus, opmerking, toonAlternatieven = false) {
  try {
    await api(`/api/boekingen/${boekingId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status: nieuweStatus, opmerking }),
    });
    laadAanvragen();
    verversOnlineBevestigdBadge();
    if (!document.getElementById('view-boekingen').hidden) laadBoekingenOverzicht();
    if (!document.getElementById('view-geweigerd').hidden) laadGeweigerd();
    if (!document.getElementById('view-online-bevestigd').hidden) laadOnlineBevestigd();
    // Bij een statuswijziging vanuit het dossier zelf (snelknoppen of de vrije "Andere
    // status instellen"-lijst) blijven we in het dossier — enkel de inhoud herladen,
    // zodat Jonas meteen de bijgewerkte statusbalk/kleur ziet in plaats van uit het
    // dossier te worden gestuurd. Vanuit de Aanvragen-inbox (waar het dossier niet
    // zichtbaar is) verandert er hier niets: dat blijft gewoon de kaartenlijst tonen.
    if (!document.getElementById('view-boeking-detail').hidden) openDetail(boekingId);
    // Meteen de weigeringsmail klaarzetten (ff controle -> versturen) — zelfde
    // 2-klik-flow als de vaste dossierknoppen, op vraag van Jonas: bij een
    // weigering moet de klant onmiddellijk een mailtje kunnen krijgen. De
    // alternatieven-kiezer verschijnt enkel als DEZE aanroep dat expliciet
    // vraagt (zie de "Reeds bezet — alternatief"-knop) -- een gewone
    // Weigering (om het even welke andere reden) toont dat paneel niet.
    if (nieuweStatus === 'geweigerd') {
      const template = MAIL_TEMPLATES.find((t) => t.rol === 'weigering');
      if (template) openTemplateVoorvertoning(boekingId, template.id, toonAlternatieven);
    }
  } catch (err) {
    alert(err.message);
  }
}

// ============================================================
// GEWEIGERD — overzicht van geweigerde aanvragen, apart van het gewone
// Reservatieoverzicht (op vraag van Jonas: goed overzicht houden van hoeveel
// er geweigerd wordt, zonder dat dit tussen de echte reservaties staat). Een
// "Volledig verwijderde" boeking staat hier NIET tussen — dat blijft, zoals
// voorheen, definitief en zonder spoor.
// ============================================================
async function laadGeweigerd() {
  const container = document.getElementById('lijst-geweigerd');
  container.innerHTML = '<p class="leeg-bericht">Laden...</p>';
  const geweigerd = await api('/api/boekingen?status=geweigerd&sortering=laatst_geweigerd');

  document.getElementById('geweigerd-aantal').textContent = geweigerd.length;

  if (!geweigerd.length) {
    container.innerHTML = '<p class="leeg-bericht">Geen geweigerde aanvragen.</p>';
    return;
  }

  container.innerHTML = '';
  for (const b of geweigerd) {
    const kaart = document.createElement('div');
    kaart.className = 'kaart';
    kaart.innerHTML = `
      <div class="kaart-info">
        <h3>${b.klant_naam}</h3>
        <p>📅 ${fmtDatum(b.gewenste_datum_start)}${b.gewenste_datum_start !== b.gewenste_datum_einde ? ' – ' + fmtDatum(b.gewenste_datum_einde) : ''}</p>
        <p>🎪 ${b.producten_namen || '—'}</p>
        ${b.weigeringsreden ? `<p>✕ Reden: ${b.weigeringsreden}</p>` : ''}
      </div>
      <div class="kaart-acties"></div>
    `;
    const acties = kaart.querySelector('.kaart-acties');
    acties.appendChild(maakActieKnop('Bekijk', '', () => openDetail(b.id)));
    container.appendChild(kaart);
  }
}

// ============================================================
// BOEKINGENOVERZICHT
// ============================================================
// De actieve status/periode-filters van het Boekingenoverzicht — gedeeld tussen het
// laden van de lijst en de export/afdruk-knoppen, zodat die altijd overeenkomen
// met wat er op het scherm staat.
// "Laatste nieuwe reservaties" is een losse sorteer-knop (geen periode/status-
// filter): toont wat het RECENTST is aangemaakt, los van de leverdatum — handig
// om snel na te kijken wat er net is ingevoerd/geïmporteerd. Blijft aanstaan tot
// Jonas hem opnieuw uitklikt of op "Filteren" klikt.
let boekingenSorteringLaatsteNieuwe = false;

function huidigeBoekingenFilterParams() {
  const status = document.getElementById('filter-status').value;
  const productId = document.getElementById('filter-product').value;
  const vanaf = document.getElementById('filter-vanaf').value;
  const tot = document.getElementById('filter-tot').value;
  const zoek = document.getElementById('filter-zoek').value;
  const openSaldo = document.getElementById('filter-open-saldo').checked;
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (productId) params.set('product_id', productId);
  if (vanaf) params.set('vanaf', vanaf);
  if (tot) params.set('tot', tot);
  if (zoek.trim()) params.set('zoek', zoek.trim());
  // Komt bovenop de gekozen status/periode hierboven (zie bouwBoekingenFilter in
  // boekingen.js) — dus bv. "Deze week" + dit vinkje toont enkel de boekingen
  // van deze week die ook nog een openstaand saldo hebben, niet alle openstaande.
  if (openSaldo) params.set('open_saldo', '1');
  if (boekingenSorteringLaatsteNieuwe) params.set('sortering', 'laatst_toegevoegd');
  return params;
}

// Productfilter-dropdown vullen zodra de productenlijst gekend is (gedeelde
// cache, zie laadProductenCache) — gegroepeerd per categorie, zoals overal elders.
function vulBoekingenProductFilter() {
  const select = document.getElementById('filter-product');
  if (select.dataset.gevuld) return;
  const groepen = groepeerLijstPerCategorie(productenCache);
  let html = '<option value="">Alle</option>';
  groepen.forEach((lijst, categorie) => {
    if (!lijst.length) return;
    html += `<optgroup label="${categorie}">${lijst.map((p) => `<option value="${p.id}">${p.naam}</option>`).join('')}</optgroup>`;
  });
  select.innerHTML = html;
  select.dataset.gevuld = '1';
}

// Ontleedt het (vrije-tekst) leveringsadres of het klantadres in 3 kolommen:
// straat + nr, postcode, gemeente (zie dezelfde helper server-side in boekingen.js
// voor de CSV-export — beide moeten identiek splitsen).
function ontleedAdres(b) {
  if (b.leveringswijze === 'afhaling') {
    return { straat: 'Afhaling', postcode: '', gemeente: '' };
  }
  if (b.leveringsadres) {
    const match = b.leveringsadres.match(/^(.*?),?\s*(\d{4})\s+(.+)$/);
    if (match) {
      return { straat: match[1].trim(), postcode: match[2], gemeente: match[3].trim() };
    }
    return { straat: b.leveringsadres, postcode: '', gemeente: '' };
  }
  return {
    straat: b.klant_adres || '—',
    postcode: b.klant_postcode || '',
    gemeente: b.klant_gemeente || '',
  };
}

// Zelfde opsplitsing, maar rechtstreeks op een kant-en-klare adrestekst (bv. voor
// de klantgegevens in het dossier, waar "Afhaling" geen rol speelt — daar toont
// de "Leveringswijze"-rij dat al apart).
function ontleedAdresVrijeTekst(adres) {
  if (!adres) return { straat: '—', postcode: '', gemeente: '' };
  const match = adres.match(/^(.*?),?\s*(\d{4})\s+(.+)$/);
  if (match) return { straat: match[1].trim(), postcode: match[2], gemeente: match[3].trim() };
  return { straat: adres, postcode: '', gemeente: '' };
}

// Zelfde opsplitsing als hierboven, maar voor het VOORINVULLEN van een
// bewerkbaar formulierveld — daar mag geen "—" in het straat-veld verschijnen
// als het adres leeg is (dat betekent hier: "leeg = adres van de klant" moet
// leeg blijven, niet stilzwijgend vastklikken op de weergave-placeholder).
function ontleedAdresVoorFormulier(adres) {
  if (!adres) return { straat: '', postcode: '', gemeente: '' };
  return ontleedAdresVrijeTekst(adres);
}

// Vaste opties voor "Type ondergrond"/"Toegankelijkheid" in het dossier — zelfde
// lijst als het dropdown-menu op het live aanvraagformulier van de website.
// "Toegankelijkheid" stond op het aanvraagformulier enkel als voorbeeldwaarde
// ("Vrije doorgang") zichtbaar, niet als volledige lijst — deze 4 opties zijn
// een redelijke inschatting; Jonas kan dit laten aanpassen indien de website
// een andere/langere lijst gebruikt.
const ONDERGROND_OPTIES = ['Gras', 'Steen', 'Braakliggend', 'Zand', 'Klinkers'];
const TOEGANKELIJKHEID_OPTIES = ['Vrije doorgang', 'Smalle doorgang', 'Trappen aanwezig', 'Moeilijk bereikbaar'];

// Korte code per type ondergrond voor de "Ondergrond"-kolom in het
// boekingenoverzicht — één afkorting per keuze uit ONDERGROND_OPTIES i.p.v.
// enkel het binaire gras/hard-onderscheid van voorheen.
const ONDERGROND_AFKORTINGEN = {
  Gras: 'O/G',
  Steen: 'O/S',
  Braakliggend: 'O/B',
  Zand: 'O/Z',
  Klinkers: 'O/K',
};
function ondergrondAfkorting(type) {
  if (!type) return '—';
  const waarde = type.trim();
  if (ONDERGROND_AFKORTINGEN[waarde]) return ONDERGROND_AFKORTINGEN[waarde];
  // Oudere vrije-tekst-waarde van vóór de dropdown-conversie, of een type dat
  // niet in de lijst staat: toon toch een korte afkorting o.b.v. de eerste
  // letter i.p.v. niets te tonen.
  return waarde ? 'O/' + waarde.charAt(0).toUpperCase() : '—';
}

// Bouwt <option>-elementen voor een vaste keuzelijst, met een lege eerste optie
// (voor "niet ingevuld") en — belangrijk — de HUIDIGE waarde als extra optie
// toegevoegd wanneer die niet in de standaardlijst voorkomt. Zo verdwijnt een
// oudere, vrij ingetypte waarde (van vóór deze dropdown er was) niet stilzwijgend
// uit beeld zodra het dossier opnieuw bewaard wordt.
function bouwKeuzeOpties(opties, huidigeWaarde) {
  const lijst = opties.slice();
  if (huidigeWaarde && !lijst.includes(huidigeWaarde)) lijst.push(huidigeWaarde);
  return '<option value=""></option>' + lijst
    .map((o) => `<option value="${o}" ${o === huidigeWaarde ? 'selected' : ''}>${o}</option>`)
    .join('');
}

// Laatst opgehaalde lijst bijhouden, zodat "Print drop sheet" dezelfde
// resultaten kan hergebruiken zonder een aparte fetch (en zodat de kolom exact
// overeenkomt met wat op het scherm staat).
let laatsteBoekingenOverzichtData = [];

// Zelfde inline tijdstip-select als op het Dashboard (zie renderDashboardKolom
// hierboven) — nu ook in het Reservatieoverzicht, zodat Jonas de leverings-/
// afhaaltijd daar meteen kan bijsturen zonder eerst het dossier te openen.
// Zelfde terugval-logica: nog geen expliciet tijdstip? → klant-voorkeur als die
// een concreet kwartier is, anders de vaste standaardtijd (enkel ter weergave,
// pas echt opgeslagen zodra het veld effectief gewijzigd wordt).
function overzichtTijdSelectHtml(b, type) {
  const tijdVeld = type === 'levering' ? 'leveringstijd' : 'afhaaltijd';
  const datumVeld = type === 'levering' ? 'gewenste_datum_start' : 'gewenste_datum_einde';
  const voorkeurVeld = type === 'levering' ? 'voorkeur_tijdstip_levering' : 'voorkeur_tijdstip_afhaling';
  const standaardTijd = type === 'levering' ? '08:00' : '20:00';
  const datum = (b[datumVeld] || '').slice(0, 10);
  const tijdWaarde = b[tijdVeld]
    ? new Date(b[tijdVeld]).toISOString().slice(11, 16)
    : (TIJDSTIP_HHMM_PATROON.test(b[voorkeurVeld] || '') ? b[voorkeurVeld] : '');
  const titel = type === 'levering' ? 'Leveringstijd' : 'Afhaaltijd';
  return `<select class="overzicht-tijd-input" data-boeking-id="${b.id}" data-type="${type}" data-datum="${datum}" title="${titel}">${genereerKwartierOpties(tijdWaarde || standaardTijd)}</select>`;
}

async function laadBoekingenOverzicht() {
  const params = huidigeBoekingenFilterParams();
  const boekingen = await api(`/api/boekingen?${params.toString()}`);
  laatsteBoekingenOverzichtData = boekingen;

  // Totaal/openstaand komen rechtstreeks van de server (BEREKEND_TOTAAL_SQL in
  // routes/boekingen.js) — het echte, volledige saldo (incl. transportkost/
  // toeslag-korting/vaste totaalprijs), niet enkel het productensubtotaal.
  const totaal = boekingen.reduce((som, b) => som + Number(b.totaal || 0), 0);
  const openstaand = boekingen.reduce((som, b) => som + Number(b.saldo_openstaand || 0), 0);
  const ontvangen = totaal - openstaand;
  const gemiddeld = boekingen.length ? totaal / boekingen.length : 0;
  document.getElementById('stat-aantal').textContent = boekingen.length;
  document.getElementById('stat-totaal').textContent = fmtEuro(totaal);
  document.getElementById('stat-openstaand').textContent = fmtEuro(openstaand);
  document.getElementById('stat-ontvangen').textContent = fmtEuro(ontvangen);
  document.getElementById('stat-gemiddeld').textContent = fmtEuro(gemiddeld);

  const tbody = document.getElementById('tabel-boekingen');
  tbody.innerHTML = '';
  document.getElementById('check-alles').checked = false;
  if (!boekingen.length) {
    tbody.innerHTML = '<tr><td colspan="13" class="leeg-bericht">Geen boekingen gevonden.</td></tr>';
    return;
  }
  for (const b of boekingen) {
    const adres = ontleedAdres(b);
    // Het echte openstaand saldo (van de server, zie BEREKEND_TOTAAL_SQL in
    // routes/boekingen.js) i.p.v. het eerder enkel op het productensubtotaal
    // gebaseerde "berekende" saldo — dit is nu hetzelfde saldo als in het dossier.
    const saldo = Number(b.saldo_openstaand) || 0;
    const saldoVoldaan = saldo <= 0.01;
    const tr = document.createElement('tr');
    tr.className = `rij-kleur-${effectieveStatusKleur(b.status, b.laatste_mail_verstuurd_op)}`;
    tr.innerHTML = `
      <td><input type="checkbox" class="check-boeking-rij" data-boeking-id="${b.id}" /></td>
      <td>${fmtDatum(b.gewenste_datum_start)}</td>
      <td>${overzichtTijdSelectHtml(b, 'levering')}</td>
      <td>${overzichtTijdSelectHtml(b, 'afhaling')}</td>
      <td>${producttenKolomHtml(b.producten_namen)}</td>
      <td>${adres.straat}</td>
      <td>${adres.postcode}</td>
      <td>${adres.gemeente}</td>
      <td>${b.klant_naam}</td>
      <td class="saldo-cel${saldoVoldaan ? ' voldaan' : ''}" title="Totaal: ${fmtEuro(b.totaal)}">${saldoVoldaan ? '✓ Voldaan' : fmtEuro(saldo)}</td>
      <td>${statusKleurDotHtml(b.status, saldo, b.laatste_mail_verstuurd_op)}${speciaalSterHtml(b)}</td>
      <td title="${b.type_ondergrond || ''}">${ondergrondAfkorting(b.type_ondergrond)}</td>
      <td>Bekijk →</td>
    `;
    tr.querySelector('.check-boeking-rij').addEventListener('click', (e) => e.stopPropagation());
    const productenDetails = tr.querySelector('.producten-kolom-meer');
    if (productenDetails) productenDetails.addEventListener('click', (e) => e.stopPropagation());
    tr.querySelectorAll('.overzicht-tijd-input').forEach((select) => {
      select.addEventListener('click', (e) => e.stopPropagation());
      select.addEventListener('change', async () => {
        if (!select.value || !select.dataset.datum) return;
        try {
          await api(`/api/dashboard/${select.dataset.boekingId}/tijdstip`, {
            method: 'PUT',
            body: JSON.stringify({ type: select.dataset.type, datum: select.dataset.datum, tijd: select.value }),
          });
          toonToast('Tijdstip opgeslagen');
        } catch (err) {
          alert(err.message);
        }
      });
    });
    tr.addEventListener('click', () => openDetail(b.id));
    tbody.appendChild(tr);
  }
}

document.getElementById('check-alles').addEventListener('change', (e) => {
  document.querySelectorAll('#tabel-boekingen .check-boeking-rij').forEach((c) => { c.checked = e.target.checked; });
});

document.getElementById('btn-filter-toepassen').addEventListener('click', () => {
  wisBoekingenKalenderSelectie();
  boekingenSorteringLaatsteNieuwe = false;
  document.getElementById('btn-laatste-nieuwe').classList.remove('actief');
  laadBoekingenOverzicht();
});
// Ook filteren bij Enter in het zoekveld, zonder dat "Filteren" apart aangeklikt hoeft te worden.
document.getElementById('filter-zoek').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-filter-toepassen').click();
});

document.getElementById('btn-laatste-nieuwe').addEventListener('click', (e) => {
  wisBoekingenKalenderSelectie();
  boekingenSorteringLaatsteNieuwe = !boekingenSorteringLaatsteNieuwe;
  e.target.classList.toggle('actief', boekingenSorteringLaatsteNieuwe);
  laadBoekingenOverzicht();
});

// Exporteren (Excel/CSV) en afdrukken van het overzicht — op basis van dezelfde
// status/periode-filter die nu op het scherm staat.
document.getElementById('btn-boekingen-exporteren').addEventListener('click', () => {
  const params = huidigeBoekingenFilterParams();
  window.location.href = `/api/boekingen/export.csv?${params.toString()}`;
});

document.getElementById('btn-boekingen-afdrukken').addEventListener('click', () => {
  window.print();
});

// "Print drop sheet": een leveringsgerichte afdruk (i.p.v. de gewone tabel) voor
// de chauffeur/crew — adres, tijdstip en product groot en overzichtelijk, met
// ruimte om af te vinken. Werkt op dezelfde, al geladen resultaten als het scherm
// (zelfde filter/periode), gesorteerd op leverdatum zodat de route logisch loopt.
function bouwDropSheetHtml(boekingenLijst) {
  if (!boekingenLijst.length) {
    return '<p class="leeg-bericht">Geen boekingen in deze selectie.</p>';
  }
  const gesorteerd = boekingenLijst.slice().sort((a, b) => (a.gewenste_datum_start || '').localeCompare(b.gewenste_datum_start || ''));
  const rijenHtml = gesorteerd.map((b) => {
    const adres = ontleedAdres(b);
    const adresTekst = b.leveringswijze === 'afhaling' ? 'Afhaling in het depot' : [adres.straat, [adres.postcode, adres.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return `
      <tr>
        <td class="ds-vink"><span class="ds-checkbox"></span></td>
        <td>${fmtDatum(b.gewenste_datum_start)}${b.gewenste_datum_einde && b.gewenste_datum_einde !== b.gewenste_datum_start ? ' t/m ' + fmtDatum(b.gewenste_datum_einde) : ''}</td>
        <td>${b.voorkeur_tijdstip_levering || '—'} / ${b.voorkeur_tijdstip_afhaling || '—'}</td>
        <td>${b.producten_namen || '—'}</td>
        <td><strong>${b.klant_naam}</strong><br>${b.klant_telefoon || ''}</td>
        <td>${adresTekst}</td>
        <td class="ds-opmerking"></td>
      </tr>`;
  }).join('');
  const vandaag = new Date().toLocaleDateString('nl-BE');
  return `
    <h2>Drop sheet — afgedrukt op ${vandaag}</h2>
    <table class="ds-tabel">
      <thead>
        <tr><th></th><th>Datum</th><th>Levering / afhaling</th><th>Product(en)</th><th>Klant</th><th>Adres</th><th>Opmerking</th></tr>
      </thead>
      <tbody>${rijenHtml}</tbody>
    </table>`;
}

document.getElementById('btn-drop-sheet').addEventListener('click', () => {
  document.getElementById('drop-sheet-print').innerHTML = bouwDropSheetHtml(laatsteBoekingenOverzichtData);
  document.body.classList.add('print-modus-dropsheet');
  window.print();
});
window.addEventListener('afterprint', () => {
  document.body.classList.remove('print-modus-dropsheet');
  document.body.classList.remove('print-modus-planning');
});

// Bulk e-mail: verstuurt via Jonas' eigen Microsoft 365-account (Graph API,
// zie src/utils/mailer.js) naar de klanten van de aangevinkte boekingen.
const modalBulkEmail = document.getElementById('modal-bulk-email');
document.getElementById('btn-modal-bulk-email-sluiten').addEventListener('click', () => { modalBulkEmail.hidden = true; });
modalBulkEmail.addEventListener('click', (e) => { if (e.target === modalBulkEmail) modalBulkEmail.hidden = true; });

function geselecteerdeBoekingIds() {
  return Array.from(document.querySelectorAll('#tabel-boekingen .check-boeking-rij:checked')).map((c) => c.dataset.boekingId);
}

function bouwBulkEmailNietGeconfigureerdHtml() {
  return `
    <h3>✉️ Bulk e-mail versturen</h3>
    <p class="leeg-bericht">Microsoft 365 is nog niet gekoppeld aan dit platform. Zodra dat is ingesteld (zie de opzet-instructies), kan je hier mails versturen vanaf je eigen mailadres.</p>
  `;
}

function bouwBulkEmailFormulierHtml(aantal) {
  return `
    <h3>✉️ Bulk e-mail versturen</h3>
    <p class="uitleg">Naar de klanten van de ${aantal} geselecteerde boeking${aantal === 1 ? '' : 'en'}. Gebruik <code>{{naam}}</code> in onderwerp of tekst om automatisch de klantnaam in te vullen. De mail vertrekt vanaf je eigen gekoppelde mailadres.</p>
    <form id="form-bulk-email">
      <label>Onderwerp<input type="text" id="be-onderwerp" placeholder="bv. Herinnering: uw reservatie bij Belair-Fun" required /></label>
      <label>Bericht<textarea id="be-inhoud" rows="8" placeholder="Beste {{naam}}," required></textarea></label>
      <p class="foutmelding" id="be-fout"></p>
      <button type="submit">Versturen</button>
    </form>
    <div id="be-resultaten"></div>
  `;
}

function bouwBulkEmailResultatenHtml(resultaten) {
  const statusLabel = { verstuurd: '✓ Verstuurd', overgeslagen: '⚠ Overgeslagen', mislukt: '✗ Mislukt' };
  const rijen = resultaten
    .map((r) => `<div class="be-resultaat-rij be-resultaat-${r.status}"><span>${r.klant_naam}</span><span>${statusLabel[r.status] || r.status}${r.reden ? ' — ' + r.reden : ''}</span></div>`)
    .join('');
  const aantalVerstuurd = resultaten.filter((r) => r.status === 'verstuurd').length;
  return `
    <h4>Resultaat: ${aantalVerstuurd} van ${resultaten.length} verstuurd</h4>
    <div class="be-resultaten-lijst">${rijen}</div>
  `;
}

document.getElementById('btn-bulk-email').addEventListener('click', async () => {
  const ids = geselecteerdeBoekingIds();
  if (!ids.length) {
    alert('Vink eerst één of meer boekingen aan in de tabel.');
    return;
  }
  const inhoud = document.getElementById('modal-bulk-email-inhoud');
  inhoud.innerHTML = '<p class="leeg-bericht">Bezig met laden…</p>';
  modalBulkEmail.hidden = false;

  const status = await api('/api/boekingen/mail-status');
  if (!status.geconfigureerd) {
    inhoud.innerHTML = bouwBulkEmailNietGeconfigureerdHtml();
    return;
  }
  inhoud.innerHTML = bouwBulkEmailFormulierHtml(ids.length);

  document.getElementById('form-bulk-email').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('be-fout');
    const knop = e.target.querySelector('button[type="submit"]');
    elFout.textContent = '';
    knop.disabled = true;
    knop.textContent = 'Bezig met versturen…';
    try {
      const resultaat = await api('/api/boekingen/bulk-email', {
        method: 'POST',
        body: JSON.stringify({
          boeking_ids: ids,
          onderwerp: document.getElementById('be-onderwerp').value,
          inhoud: document.getElementById('be-inhoud').value,
        }),
      });
      document.getElementById('be-resultaten').innerHTML = bouwBulkEmailResultatenHtml(resultaat.resultaten);
      e.target.hidden = true;
    } catch (err) {
      elFout.textContent = err.message;
      knop.disabled = false;
      knop.textContent = 'Versturen';
    }
  });
});

// KLANTEN: lijst + zoeken, en klantdetail (gegevens + volledige boekingshistoriek).
async function laadKlantenOverzicht() {
  const zoek = document.getElementById('klanten-zoek').value.trim();
  const params = new URLSearchParams();
  if (zoek) params.set('zoek', zoek);
  const klanten = await api(`/api/klanten?${params.toString()}`);

  const tbody = document.getElementById('tabel-klanten');
  tbody.innerHTML = '';
  if (!klanten.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="leeg-bericht">Geen klanten gevonden.</td></tr>';
    return;
  }
  for (const k of klanten) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${k.naam}</td>
      <td>${k.klant_type === 'bedrijf' ? 'Bedrijf' : 'Particulier'}</td>
      <td>${k.telefoon || '—'}</td>
      <td>${k.email || '—'}</td>
      <td>${k.aantal_boekingen}</td>
      <td>${fmtEuro(k.totale_waarde)}</td>
      <td>${k.laatste_boeking ? fmtDatum(k.laatste_boeking) : '—'}</td>
      <td>Bekijk →</td>
    `;
    tr.addEventListener('click', () => openKlantDetail(k.id));
    tbody.appendChild(tr);
  }
}

document.getElementById('btn-klanten-filter-toepassen').addEventListener('click', () => laadKlantenOverzicht());
document.getElementById('klanten-zoek').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-klanten-filter-toepassen').click();
});

document.getElementById('btn-klant-detail-terug').addEventListener('click', () => wisselView('klanten'));

async function openKlantDetail(klantId) {
  const k = await api(`/api/klanten/${klantId}`);
  const inhoud = document.getElementById('klant-detail-inhoud');

  const boekingenRijenHtml = (k.boekingen || []).length
    ? k.boekingen.map((b) => `
        <tr class="klikbaar-rij" data-boeking-id="${b.id}">
          <td>${fmtDatum(b.gewenste_datum_start)}${b.gewenste_datum_einde && b.gewenste_datum_einde !== b.gewenste_datum_start ? ' t/m ' + fmtDatum(b.gewenste_datum_einde) : ''}</td>
          <td>${b.producten_namen || '—'}</td>
          <td>${fmtEuro(b.waarde)}</td>
          <td>${statusPillHtml(b.status, b.saldo_openstaand)}</td>
          <td>Bekijk →</td>
        </tr>`).join('')
    : '<tr><td colspan="5" class="leeg-bericht">Nog geen boekingen.</td></tr>';

  inhoud.innerHTML = `
    <div class="detail-layout">
      <div class="detail-kolom detail-kolom-links">
        <div class="paneel">
          <div class="detail-kolom-kop">
            <h3>${k.naam}</h3>
            <button type="button" id="btn-klant-bewerken" class="linkbtn">✎ Bewerken</button>
          </div>
          <div id="klant-gegevens-weergave">
            <div class="detail-rij"><span>Type</span><span>${k.klant_type === 'bedrijf' ? 'Bedrijf' : 'Particulier'}</span></div>
            ${k.klant_type === 'bedrijf' ? `<div class="detail-rij"><span>BTW-nummer</span><span>${k.btw_nummer || '—'}</span></div>` : ''}
            ${k.klant_type === 'bedrijf' ? `<div class="detail-rij"><span>Contactpersoon</span><span>${k.contactpersoon || '—'}</span></div>` : ''}
            <div class="detail-rij"><span>Telefoon</span><span>${k.telefoon || '—'}</span></div>
            <div class="detail-rij"><span>E-mail</span><span>${k.email || '—'}</span></div>
            <div class="detail-rij"><span>Adres</span><span>${[k.adres, k.adres_lijn2, [k.postcode, k.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—'}</span></div>
            <div class="detail-rij"><span>Facturatieadres</span><span>${[k.facturatie_adres, [k.facturatie_postcode, k.facturatie_gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '— (zelfde als adres)'}</span></div>
            <div class="detail-rij"><span>Marketing opt-in</span><span>${{ ja: 'Ja', nee: 'Nee', nog_niet_gevraagd: 'Nog niet gevraagd' }[k.marketing_opt_in] || '—'}</span></div>
          </div>
          <form id="form-klant-bewerken" hidden>
            <label>Naam / bedrijfsnaam<input type="text" id="kb-naam" value="${k.naam || ''}" /></label>
            <label>Type
              <select id="kb-type">
                <option value="particulier" ${k.klant_type !== 'bedrijf' ? 'selected' : ''}>Particulier</option>
                <option value="bedrijf" ${k.klant_type === 'bedrijf' ? 'selected' : ''}>Bedrijf</option>
              </select>
            </label>
            <label>BTW-nummer (indien bedrijf)<input type="text" id="kb-btw" value="${k.btw_nummer || ''}" /></label>
            <label id="kb-contactpersoon-wrap" ${k.klant_type === 'bedrijf' ? '' : 'hidden'}>Contactpersoon<input type="text" id="kb-contactpersoon" value="${k.contactpersoon || ''}" /></label>
            <label>Telefoon<input type="text" id="kb-telefoon" value="${k.telefoon || ''}" /></label>
            <label>E-mail<input type="email" id="kb-email" value="${k.email || ''}" /></label>
            <label>Adres<input type="text" id="kb-adres" value="${k.adres || ''}" /></label>
            <label>2de adreslijn (optioneel)<input type="text" id="kb-adres-lijn2" value="${k.adres_lijn2 || ''}" placeholder="bv. naam feestzaal, indien openbare locatie" /></label>
            <label>Postcode<input type="text" id="kb-postcode" value="${k.postcode || ''}" /></label>
            <label>Gemeente<input type="text" id="kb-gemeente" value="${k.gemeente || ''}" /></label>
            <p class="uitleg">Facturatieadres — enkel invullen als dit afwijkt van het adres hierboven (bv. boekhouding op een ander adres). Leeg = facturen gebruiken gewoon het adres hierboven. Wordt meegestuurd naar EenvoudigFactureren.</p>
            <label>Facturatie — straat + nr<input type="text" id="kb-fact-adres" value="${k.facturatie_adres || ''}" /></label>
            <label>Facturatie — postcode<input type="text" id="kb-fact-postcode" value="${k.facturatie_postcode || ''}" /></label>
            <label>Facturatie — gemeente<input type="text" id="kb-fact-gemeente" value="${k.facturatie_gemeente || ''}" /></label>
            <label>Marketing opt-in
              <select id="kb-marketing">
                <option value="nog_niet_gevraagd" ${k.marketing_opt_in === 'nog_niet_gevraagd' ? 'selected' : ''}>Nog niet gevraagd</option>
                <option value="ja" ${k.marketing_opt_in === 'ja' ? 'selected' : ''}>Ja</option>
                <option value="nee" ${k.marketing_opt_in === 'nee' ? 'selected' : ''}>Nee</option>
              </select>
            </label>
            <div class="form-acties">
              <button type="submit">Opslaan</button>
              <button type="button" id="btn-klant-bewerken-annuleren" class="linkbtn">Annuleren</button>
            </div>
            <p id="klant-bewerken-fout" class="foutmelding"></p>
          </form>
        </div>
      </div>
      <div class="detail-kolom detail-kolom-rechts">
        <div class="paneel">
          <h4>Boekingshistoriek (${k.aantal_boekingen} boeking${k.aantal_boekingen === 1 ? '' : 'en'}, totaal ${fmtEuro(k.totale_waarde)})</h4>
          <table class="tabel">
            <thead><tr><th>Datum</th><th>Product(en)</th><th>Waarde</th><th>Status</th><th></th></tr></thead>
            <tbody>${boekingenRijenHtml}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  inhoud.querySelectorAll('.klikbaar-rij').forEach((tr) => {
    tr.addEventListener('click', () => openDetail(tr.dataset.boekingId));
  });

  document.getElementById('kb-postcode').addEventListener('blur', () => vulGemeenteAutomatischIn('kb-postcode', 'kb-gemeente'));
  document.getElementById('kb-type').addEventListener('change', (e) => {
    document.getElementById('kb-contactpersoon-wrap').hidden = e.target.value !== 'bedrijf';
  });

  document.getElementById('btn-klant-bewerken').addEventListener('click', () => {
    document.getElementById('klant-gegevens-weergave').hidden = true;
    document.getElementById('form-klant-bewerken').hidden = false;
  });
  document.getElementById('btn-klant-bewerken-annuleren').addEventListener('click', () => {
    document.getElementById('klant-gegevens-weergave').hidden = false;
    document.getElementById('form-klant-bewerken').hidden = true;
  });
  document.getElementById('form-klant-bewerken').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('klant-bewerken-fout');
    elFout.textContent = '';
    try {
      await api(`/api/klanten/${klantId}`, {
        method: 'PUT',
        body: JSON.stringify({
          naam: document.getElementById('kb-naam').value.trim() || null,
          klant_type: document.getElementById('kb-type').value,
          btw_nummer: document.getElementById('kb-btw').value.trim() || null,
          contactpersoon: document.getElementById('kb-contactpersoon').value.trim() || null,
          telefoon: document.getElementById('kb-telefoon').value.trim() || null,
          email: document.getElementById('kb-email').value.trim() || null,
          adres: document.getElementById('kb-adres').value.trim() || null,
          adres_lijn2: document.getElementById('kb-adres-lijn2').value.trim() || null,
          postcode: document.getElementById('kb-postcode').value.trim() || null,
          gemeente: document.getElementById('kb-gemeente').value.trim() || null,
          facturatie_adres: document.getElementById('kb-fact-adres').value.trim() || null,
          facturatie_postcode: document.getElementById('kb-fact-postcode').value.trim() || null,
          facturatie_gemeente: document.getElementById('kb-fact-gemeente').value.trim() || null,
          marketing_opt_in: document.getElementById('kb-marketing').value,
        }),
      });
      openKlantDetail(klantId);
    } catch (err) {
      elFout.textContent = err.message;
    }
  });

  wisselView('klant-detail');
}

// GEBRUIKERS: accounts voor het beheerscherm — lijst, toevoegen, bewerken
// (naam/e-mail/wachtwoord resetten) en verwijderen. Elke ingelogde gebruiker
// mag dit beheren; de server blokkeert enkel zelf-verwijderen en het
// verwijderen van de laatste overblijvende gebruiker.
async function laadGebruikersOverzicht() {
  const gebruikers = await api('/api/gebruikers');
  const tbody = document.getElementById('tabel-gebruikers');
  tbody.innerHTML = '';
  for (const g of gebruikers) {
    const isJezelf = huidigeGebruiker && g.id === huidigeGebruiker.adminId;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${g.naam || '—'}${isJezelf ? ' <span class="uitleg">(jij)</span>' : ''}</td>
      <td>${g.email}</td>
      <td>${fmtDatum(g.aangemaakt_op)}</td>
      <td><button type="button" class="linkbtn btn-gebruiker-bewerken" data-id="${g.id}">✎ Bewerken</button></td>
      <td>${isJezelf ? '' : `<button type="button" class="linkbtn gevaar btn-gebruiker-verwijderen" data-id="${g.id}" data-naam="${(g.naam || g.email).replace(/"/g, '&quot;')}">🗑 Verwijderen</button>`}</td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll('.btn-gebruiker-bewerken').forEach((btn) => {
    btn.addEventListener('click', () => openGebruikerBewerken(btn.dataset.id, gebruikers.find((g) => g.id === btn.dataset.id)));
  });
  tbody.querySelectorAll('.btn-gebruiker-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Gebruiker "${btn.dataset.naam}" verwijderen? Die kan dan niet meer inloggen.`)) return;
      try {
        await api(`/api/gebruikers/${btn.dataset.id}`, { method: 'DELETE' });
        laadGebruikersOverzicht();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

document.getElementById('form-nieuwe-gebruiker').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('nieuwe-gebruiker-fout');
  elFout.textContent = '';
  try {
    await api('/api/gebruikers', {
      method: 'POST',
      body: JSON.stringify({
        naam: document.getElementById('ng-naam').value.trim() || null,
        email: document.getElementById('ng-email').value.trim(),
        wachtwoord: document.getElementById('ng-wachtwoord').value,
      }),
    });
    document.getElementById('form-nieuwe-gebruiker').reset();
    document.getElementById('nieuwe-gebruiker-details').open = false;
    laadGebruikersOverzicht();
  } catch (err) {
    elFout.textContent = err.message;
  }
});

const modalGebruikerBewerken = document.getElementById('modal-gebruiker-bewerken');
document.getElementById('btn-modal-gebruiker-bewerken-sluiten').addEventListener('click', () => { modalGebruikerBewerken.hidden = true; });
modalGebruikerBewerken.addEventListener('click', (e) => { if (e.target === modalGebruikerBewerken) modalGebruikerBewerken.hidden = true; });

function openGebruikerBewerken(id, gebruiker) {
  const inhoud = document.getElementById('modal-gebruiker-bewerken-inhoud');
  inhoud.innerHTML = `
    <h3>Gebruiker bewerken</h3>
    <form id="form-gebruiker-bewerken">
      <label>Naam<input type="text" id="gb-naam" value="${gebruiker.naam || ''}" /></label>
      <label>E-mail<input type="email" id="gb-email" value="${gebruiker.email}" /></label>
      <label>Nieuw wachtwoord <span class="uitleg">(leeg laten om het huidige te behouden)</span><input type="password" id="gb-wachtwoord" minlength="8" /></label>
      <div class="form-acties">
        <button type="submit">Opslaan</button>
        <button type="button" id="btn-gebruiker-bewerken-annuleren" class="linkbtn">Annuleren</button>
      </div>
      <p id="gebruiker-bewerken-fout" class="foutmelding"></p>
    </form>
  `;
  document.getElementById('btn-gebruiker-bewerken-annuleren').addEventListener('click', () => { modalGebruikerBewerken.hidden = true; });
  document.getElementById('form-gebruiker-bewerken').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('gebruiker-bewerken-fout');
    elFout.textContent = '';
    try {
      const wachtwoord = document.getElementById('gb-wachtwoord').value;
      await api(`/api/gebruikers/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          naam: document.getElementById('gb-naam').value.trim() || null,
          email: document.getElementById('gb-email').value.trim(),
          wachtwoord: wachtwoord || undefined,
        }),
      });
      modalGebruikerBewerken.hidden = true;
      laadGebruikersOverzicht();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });
  modalGebruikerBewerken.hidden = false;
}

// ============================================================
// CREW (logistiek: crewleden van de leveringen-app + meldingen sturen)
// ============================================================
// Vult een <select> met de beheerbare voertuigen, met "Geen" als eerste optie
// — herbruikt voor zowel het "nieuw crewlid"-formulier als de bewerken-modal.
function vulVoertuigSelect(select, geselecteerdId) {
  select.innerHTML = '<option value="">Geen — zelf kiezen in de app</option>'
    + VOERTUIGEN.map((v) => `<option value="${v.id}" ${String(v.id) === String(geselecteerdId || '') ? 'selected' : ''}>${(v.naam || '').replace(/"/g, '&quot;')}</option>`).join('');
}

// Huidige bezetting: wie zit vandaag in welk voertuig, apart per levering/
// afhaling (zelfde voertuig_bemanning-tabel/logica als de leveringen-app,
// hier rechtstreeks vanop het platform op te volgen/aan te passen — zie
// GET/PUT /api/crew/bezetting in routes/crew.js).
let bezettingFase = 'levering';
async function laadBezettingPaneel() {
  const container = document.getElementById('bezetting-voertuigen');
  container.innerHTML = '<p class="uitleg">Bezig met laden...</p>';
  try {
    const [data, crew] = await Promise.all([
      api(`/api/crew/bezetting?fase=${bezettingFase}`),
      api('/api/crew'),
    ]);
    if (!data.voertuigen.length) {
      container.innerHTML = '<p class="uitleg">Nog geen voertuigen ingesteld — zie de Voertuigen-pagina.</p>';
      return;
    }
    container.innerHTML = data.voertuigen.map((v) => {
      const leden = data.bemanning[v.id] || [];
      const ledenNamen = leden.map((l) => l.naam).join(', ') || 'Nog niemand toegewezen';
      return `
        <details class="bezetting-voertuig-blok" data-voertuig-id="${v.id}">
          <summary>${(v.naam || '').replace(/"/g, '&quot;')} <span class="uitleg" style="font-weight:normal">— ${ledenNamen}</span></summary>
          <div class="grid-2">
            ${crew.map((c) => `
              <label class="checkbox">
                <input type="checkbox" class="bezetting-cb" value="${c.id}" ${leden.some((l) => String(l.id) === String(c.id)) ? 'checked' : ''} />
                ${(c.naam || c.username).replace(/"/g, '&quot;')}
              </label>
            `).join('')}
          </div>
          <button type="button" class="linkbtn bezetting-opslaan" data-voertuig-id="${v.id}">Bemanning opslaan</button>
        </details>
      `;
    }).join('');
    container.querySelectorAll('.bezetting-opslaan').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const details = btn.closest('.bezetting-voertuig-blok');
        const gebruikerIds = Array.from(details.querySelectorAll('.bezetting-cb:checked')).map((cb) => parseInt(cb.value, 10));
        try {
          await api('/api/crew/bezetting', {
            method: 'PUT',
            body: JSON.stringify({ voertuigId: btn.dataset.voertuigId, fase: bezettingFase, gebruikerIds }),
          });
          toonToast('Bemanning opgeslagen');
          laadBezettingPaneel();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<p class="foutmelding">${err.message}</p>`;
  }
}
document.getElementById('bezetting-fase-toggle').querySelectorAll('.kal-modus-knop').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.fase === bezettingFase) return;
    bezettingFase = btn.dataset.fase;
    document.getElementById('bezetting-fase-toggle').querySelectorAll('.kal-modus-knop')
      .forEach((b) => b.classList.toggle('actief', b === btn));
    laadBezettingPaneel();
  });
});

// Live locatie van crewleden — enkel gevuld terwijl iemand de leveringen-app
// effectief open heeft (zie GET /api/crew/locaties). Zelfde kaart-aanpak als
// bij Routeplanning (rp*): eenmalig initialiseren, daarna enkel markers
// vervangen.
let crewLocKaart = null;
let crewLocMarkers = [];
function crewLocTijdGeleden(iso) {
  const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return 'net nu';
  if (diffMin < 60) return diffMin + ' min geleden';
  return Math.round(diffMin / 60) + ' u geleden';
}
async function laadCrewLocaties() {
  const lijstEl = document.getElementById('crew-locatie-lijst');
  const kaartEl = document.getElementById('crew-locatie-kaart');
  let locs;
  try {
    locs = await api('/api/crew/locaties');
  } catch (err) {
    lijstEl.textContent = err.message;
    return;
  }

  if (!crewLocKaart) {
    crewLocKaart = L.map('crew-locatie-kaart').setView([51.05, 3.85], 9);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bijdragers',
      maxZoom: 19,
    }).addTo(crewLocKaart);
  }
  crewLocMarkers.forEach((m) => crewLocKaart.removeLayer(m));
  crewLocMarkers = [];

  if (!locs.length) {
    lijstEl.textContent = 'Nog niemand heeft de leveringen-app recent open gehad.';
  } else {
    lijstEl.innerHTML = locs.map((l) => `<div>📍 ${l.naam} — ${crewLocTijdGeleden(l.updated_at)}</div>`).join('');
    const bounds = [];
    locs.forEach((l) => {
      const marker = L.marker([l.lat, l.lng]).addTo(crewLocKaart)
        .bindPopup(`<strong>${l.naam}</strong><br>${crewLocTijdGeleden(l.updated_at)}`);
      crewLocMarkers.push(marker);
      bounds.push([l.lat, l.lng]);
    });
    crewLocKaart.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
  }
  setTimeout(() => crewLocKaart && crewLocKaart.invalidateSize(), 100);
}

async function laadCrewOverzicht() {
  const crew = await api('/api/crew');
  vulVoertuigSelect(document.getElementById('nc-standaard-voertuig'));
  const tbody = document.getElementById('tabel-crew');
  tbody.innerHTML = '';
  for (const c of crew) {
    const voertuigNaam = c.standaard_voertuig_id
      ? (VOERTUIGEN.find((v) => String(v.id) === String(c.standaard_voertuig_id)) || {}).naam
      : null;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${c.naam || '—'}</td>
      <td>${c.username}</td>
      <td>${c.rol === 'admin' ? 'Admin' : 'Plaatser'}</td>
      <td>${c.telefoon || '—'}</td>
      <td>${c.opmerking || '—'}</td>
      <td>${voertuigNaam || '—'}</td>
      <td><button type="button" class="linkbtn btn-crew-melding" data-id="${c.id}" data-naam="${(c.naam || c.username).replace(/"/g, '&quot;')}">🔔 Melding</button></td>
      <td><button type="button" class="linkbtn btn-crew-bewerken" data-id="${c.id}">✎ Bewerken</button></td>
      <td><button type="button" class="linkbtn gevaar btn-crew-verwijderen" data-id="${c.id}" data-naam="${(c.naam || c.username).replace(/"/g, '&quot;')}">🗑 Verwijderen</button></td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll('.btn-crew-bewerken').forEach((btn) => {
    btn.addEventListener('click', () => openCrewBewerken(btn.dataset.id, crew.find((c) => String(c.id) === btn.dataset.id)));
  });
  tbody.querySelectorAll('.btn-crew-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Crewlid "${btn.dataset.naam}" verwijderen? Die kan dan niet meer inloggen op de crew-app.`)) return;
      try {
        await api(`/api/crew/${btn.dataset.id}`, { method: 'DELETE' });
        laadCrewOverzicht();
      } catch (err) {
        alert(err.message);
      }
    });
  });
  tbody.querySelectorAll('.btn-crew-melding').forEach((btn) => {
    btn.addEventListener('click', () => openMeldingModal('crew', btn.dataset.id, btn.dataset.naam));
  });
}

document.getElementById('form-nieuwe-crew').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('nieuwe-crew-fout');
  elFout.textContent = '';
  try {
    await api('/api/crew', {
      method: 'POST',
      body: JSON.stringify({
        naam: document.getElementById('nc-naam').value.trim(),
        username: document.getElementById('nc-username').value.trim(),
        wachtwoord: document.getElementById('nc-wachtwoord').value,
        rol: document.getElementById('nc-rol').value,
        telefoon: document.getElementById('nc-telefoon').value.trim() || null,
        opmerking: document.getElementById('nc-opmerking').value.trim() || null,
        standaardVoertuigId: document.getElementById('nc-standaard-voertuig').value || null,
      }),
    });
    document.getElementById('form-nieuwe-crew').reset();
    document.getElementById('nieuwe-crew-details').open = false;
    laadCrewOverzicht();
  } catch (err) {
    elFout.textContent = err.message;
  }
});

const modalCrewBewerken = document.getElementById('modal-crew-bewerken');
document.getElementById('btn-modal-crew-bewerken-sluiten').addEventListener('click', () => { modalCrewBewerken.hidden = true; });
modalCrewBewerken.addEventListener('click', (e) => { if (e.target === modalCrewBewerken) modalCrewBewerken.hidden = true; });

function openCrewBewerken(id, crewlid) {
  const inhoud = document.getElementById('modal-crew-bewerken-inhoud');
  inhoud.innerHTML = `
    <h3>Crewlid bewerken</h3>
    <form id="form-crew-bewerken">
      <label>Naam<input type="text" id="cb-naam" value="${(crewlid.naam || '').replace(/"/g, '&quot;')}" /></label>
      <label>Rol
        <select id="cb-rol">
          <option value="plaatser" ${crewlid.rol !== 'admin' ? 'selected' : ''}>Plaatser</option>
          <option value="admin" ${crewlid.rol === 'admin' ? 'selected' : ''}>Admin (crew-app)</option>
        </select>
      </label>
      <label>Telefoon<input type="text" id="cb-telefoon" value="${(crewlid.telefoon || '').replace(/"/g, '&quot;')}" /></label>
      <label>Opmerking<input type="text" id="cb-opmerking" value="${(crewlid.opmerking || '').replace(/"/g, '&quot;')}" /></label>
      <label>Standaard voertuig <span class="uitleg">(voor een vast voertuig-account, bv. de iPad in een bestelwagen)</span>
        <select id="cb-standaard-voertuig"></select>
      </label>
      <label>Nieuw wachtwoord <span class="uitleg">(leeg laten om het huidige te behouden)</span><input type="password" id="cb-wachtwoord" minlength="6" /></label>
      <div class="form-acties">
        <button type="submit">Opslaan</button>
        <button type="button" id="btn-crew-bewerken-annuleren" class="linkbtn">Annuleren</button>
      </div>
      <p id="crew-bewerken-fout" class="foutmelding"></p>
    </form>
  `;
  vulVoertuigSelect(document.getElementById('cb-standaard-voertuig'), crewlid.standaard_voertuig_id);
  document.getElementById('btn-crew-bewerken-annuleren').addEventListener('click', () => { modalCrewBewerken.hidden = true; });
  document.getElementById('form-crew-bewerken').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('crew-bewerken-fout');
    elFout.textContent = '';
    try {
      const wachtwoord = document.getElementById('cb-wachtwoord').value;
      await api(`/api/crew/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          naam: document.getElementById('cb-naam').value.trim() || null,
          rol: document.getElementById('cb-rol').value,
          telefoon: document.getElementById('cb-telefoon').value.trim() || null,
          opmerking: document.getElementById('cb-opmerking').value.trim() || null,
          standaardVoertuigId: document.getElementById('cb-standaard-voertuig').value || null,
          wachtwoord: wachtwoord || undefined,
        }),
      });
      modalCrewBewerken.hidden = true;
      laadCrewOverzicht();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });
  modalCrewBewerken.hidden = false;
}

// ============================================================
// VOERTUIGEN (logistiek: voertuigen beheren, toegangscode vast iPad-account,
// meldingen sturen)
// ============================================================
async function laadVoertuigenBeheerOverzicht() {
  const voertuigen = await api('/api/voertuigen');
  const tbody = document.getElementById('tabel-voertuigen-beheer');
  tbody.innerHTML = '';
  for (const v of voertuigen) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${v.naam}</td>
      <td>${v.toegangscode ? `<code>${v.toegangscode}</code>` : '<span class="uitleg">nog geen code ingesteld</span>'}</td>
      <td><button type="button" class="linkbtn btn-voertuig-code" data-id="${v.id}" data-naam="${v.naam.replace(/"/g, '&quot;')}">🔑 ${v.toegangscode ? 'Nieuwe code' : 'Code aanmaken'}</button></td>
      <td><button type="button" class="linkbtn btn-voertuig-melding" data-id="${v.id}" data-naam="${v.naam.replace(/"/g, '&quot;')}">🔔 Melding</button></td>
      <td><button type="button" class="linkbtn gevaar btn-voertuig-verwijderen" data-id="${v.id}" data-naam="${v.naam.replace(/"/g, '&quot;')}">🗑 Verwijderen</button></td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll('.btn-voertuig-code').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Nieuwe toegangscode aanmaken voor "${btn.dataset.naam}"? De iPad in dit voertuig moet dan opnieuw aanmelden met de nieuwe code (tenzij die al ingelogd bleef).`)) return;
      try {
        await api(`/api/voertuigen/${btn.dataset.id}/nieuwe-toegangscode`, { method: 'POST' });
        laadVoertuigenBeheerOverzicht();
      } catch (err) {
        alert(err.message);
      }
    });
  });
  tbody.querySelectorAll('.btn-voertuig-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Voertuig "${btn.dataset.naam}" verwijderen uit de lijst?`)) return;
      try {
        await api(`/api/voertuigen/${btn.dataset.id}`, { method: 'DELETE' });
        laadVoertuigenBeheerOverzicht();
        laadVoertuigen();
      } catch (err) {
        alert(err.message);
      }
    });
  });
  tbody.querySelectorAll('.btn-voertuig-melding').forEach((btn) => {
    btn.addEventListener('click', () => openMeldingModal('voertuig', btn.dataset.id, btn.dataset.naam));
  });
}

document.getElementById('form-nieuw-voertuig-beheer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('nieuw-voertuig-beheer-fout');
  elFout.textContent = '';
  try {
    await api('/api/voertuigen', { method: 'POST', body: JSON.stringify({ naam: document.getElementById('nv-naam').value.trim() }) });
    document.getElementById('form-nieuw-voertuig-beheer').reset();
    document.getElementById('nieuw-voertuig-beheer-details').open = false;
    laadVoertuigenBeheerOverzicht();
    laadVoertuigen();
  } catch (err) {
    elFout.textContent = err.message;
  }
});

// ============================================================
// MELDING STUREN (modal, gedeeld tussen Crew en Voertuigen)
// ============================================================
let meldingDoel = null; // { type: 'crew'|'voertuig', id, naam }
const modalMelding = document.getElementById('modal-melding');
document.getElementById('btn-modal-melding-sluiten').addEventListener('click', () => { modalMelding.hidden = true; });
document.getElementById('btn-melding-annuleren').addEventListener('click', () => { modalMelding.hidden = true; });
modalMelding.addEventListener('click', (e) => { if (e.target === modalMelding) modalMelding.hidden = true; });

function openMeldingModal(type, id, naam) {
  meldingDoel = { type, id, naam };
  document.getElementById('modal-melding-titel').textContent = type === 'crew' ? `Melding naar ${naam}` : `Melding naar voertuig ${naam}`;
  document.getElementById('form-melding').reset();
  document.getElementById('melding-fout').textContent = '';
  document.getElementById('melding-resultaat').hidden = true;
  modalMelding.hidden = false;
}

document.getElementById('form-melding').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('melding-fout');
  const elResultaat = document.getElementById('melding-resultaat');
  elFout.textContent = '';
  elResultaat.hidden = true;
  if (!meldingDoel) return;
  try {
    const pad = meldingDoel.type === 'crew' ? `/api/crew/${meldingDoel.id}/melding` : `/api/voertuigen/${meldingDoel.id}/melding`;
    const resultaat = await api(pad, {
      method: 'POST',
      body: JSON.stringify({
        titel: document.getElementById('melding-titel').value.trim(),
        bericht: document.getElementById('melding-bericht').value.trim(),
      }),
    });
    elResultaat.hidden = false;
    elResultaat.textContent = resultaat.verstuurd
      ? `✓ Verstuurd (${resultaat.verstuurd}${resultaat.mislukt ? `, ${resultaat.mislukt} mislukt` : ''}).`
      : (resultaat.opgeslagen ? 'Opgeslagen — verschijnt zodra het toestel ververst (push nog niet geconfigureerd).' : 'Verstuurd.');
  } catch (err) {
    elFout.textContent = err.message;
  }
});

// ============================================================
// TEMPLATE-MAIL VOORVERTONING ("ff controle" vóór versturen) — gedeeld door
// zowel de 4 vaste dossier-sneltoetsen bovenaan een dossier als de vrije
// templatelijst bij Communicatie (zie openDetail()).
// ============================================================
let tpvDoel = null; // { boekingId, templateId }
const modalTemplatePreview = document.getElementById('modal-template-preview');
document.getElementById('btn-modal-template-preview-sluiten').addEventListener('click', () => { modalTemplatePreview.hidden = true; });
document.getElementById('btn-tpv-annuleren').addEventListener('click', () => { modalTemplatePreview.hidden = true; });
modalTemplatePreview.addEventListener('click', (e) => { if (e.target === modalTemplatePreview) modalTemplatePreview.hidden = true; });

async function openTemplateVoorvertoning(boekingId, templateId, toonAlternatieven = false) {
  const elFout = document.getElementById('tpv-fout');
  elFout.textContent = '';
  document.getElementById('tpv-titel').textContent = 'Mail wordt klaargemaakt...';
  document.getElementById('tpv-naar').textContent = '';
  document.getElementById('tpv-onderwerp').value = '';
  document.getElementById('tpv-inhoud').innerHTML = '';
  tpvDoel = { boekingId, templateId };
  modalTemplatePreview.hidden = false;
  try {
    const preview = await api(`/api/boekingen/${boekingId}/template-preview/${templateId}`);
    document.getElementById('tpv-titel').textContent = 'Mail versturen';
    document.getElementById('tpv-naar').textContent = preview.klantEmail || '—';
    document.getElementById('tpv-onderwerp').value = preview.onderwerp;
    document.getElementById('tpv-inhoud').innerHTML = preview.inhoud;
  } catch (err) {
    elFout.textContent = err.message;
  }
  toonAlternatievenKiezerIndienNodig(toonAlternatieven);
}

// Jonas (bij een geweigerde aanvraag omdat het product al volzet is): "een
// optie dat ik zelf kan aanklikken welke ik als alternatief voorstel" -- maar
// uitdrukkelijk NIET gekoppeld aan elke gewone Weigering ("dit niet bij
// Weigeren zetten, maar effectief een ReedsBezet/alternatief knop maken").
// Verschijnt dus enkel wanneer de aanroeper dat expliciet vraagt (de "Reeds
// bezet — alternatief"-knoppen), nooit automatisch op basis van de
// template-rol alleen.
function toonAlternatievenKiezerIndienNodig(toonAlternatieven) {
  const paneel = document.getElementById('tpv-alternatieven');
  if (!toonAlternatieven) {
    paneel.hidden = true;
    return;
  }
  paneel.hidden = false;
  vulAlternatievenLijst('');
}

function vulAlternatievenLijst(zoekterm) {
  const lijstEl = document.getElementById('tpv-alternatieven-lijst');
  const term = (zoekterm || '').trim().toLowerCase();
  const groepen = productenPerCategorie();
  let html = '';
  groepen.forEach((producten, categorie) => {
    // 'hidden' = Jonas toonde dit product bewust nergens meer (zie
    // zichtbaarheid-veld bij een product) -- dan ook hier niet voorstellen.
    const zichtbareProducten = producten.filter((p) => p.zichtbaarheid !== 'hidden' && (!term || p.naam.toLowerCase().includes(term)));
    if (!zichtbareProducten.length) return;
    html += `<p class="tpv-alternatieven-categorie">${escapeHtmlVeilig(categorie)}</p>`;
    html += zichtbareProducten.map((p) => `
      <label class="tpv-alternatieven-item"><input type="checkbox" value="${p.id}" data-naam="${escapeHtmlVeilig(p.naam)}" /> ${escapeHtmlVeilig(p.naam)}</label>
    `).join('');
  });
  lijstEl.innerHTML = html || '<p class="uitleg">Geen producten gevonden.</p>';
}

document.getElementById('tpv-alternatieven-zoek').addEventListener('input', (e) => vulAlternatievenLijst(e.target.value));

// Bouwt het HTML-blokje met de aangevinkte producten + Jonas' vaste
// afsluitzin, en voegt dat in op de cursorpositie in de mailtekst (of aan
// het einde als er nog niet in geklikt was) -- blijft nadien gewoon vrij
// bewerkbaar, net als de rest van de mailtekst (zie tpv-bewerk-hint).
document.getElementById('btn-tpv-alternatieven-invoegen').addEventListener('click', () => {
  const aangevinkt = [...document.querySelectorAll('#tpv-alternatieven-lijst input:checked')].map((el) => el.dataset.naam);
  if (!aangevinkt.length) { alert('Vink eerst minstens één product aan.'); return; }
  const inhoudEl = document.getElementById('tpv-inhoud');
  const snippet = `<p>Als alternatief kunnen we volgende modellen aanraden:</p><ul>${aangevinkt.map((naam) => `<li>${escapeHtmlVeilig(naam)}</li>`).join('')}</ul><p>Zie zeker ook nog tal van andere modellen op onze website: <a href="https://www.belair-fun.be">www.belair-fun.be</a></p>`;

  inhoudEl.focus();
  const selectie = window.getSelection();
  const cursorStaatErin = selectie.rangeCount > 0 && inhoudEl.contains(selectie.getRangeAt(0).commonAncestorContainer);
  if (!cursorStaatErin) {
    // Geen (geldige) cursorpositie in de mailtekst zelf -> gewoon aan het einde toevoegen.
    const bereik = document.createRange();
    bereik.selectNodeContents(inhoudEl);
    bereik.collapse(false);
    selectie.removeAllRanges();
    selectie.addRange(bereik);
  }
  document.execCommand('insertHTML', false, snippet);
  document.querySelectorAll('#tpv-alternatieven-lijst input:checked').forEach((el) => { el.checked = false; });
});

// Onderwerp en inhoud zijn in de voorvertoning zelf nog rechtstreeks bewerkbaar
// (bv. om snel enkelvoud/meervoud recht te zetten) — wat daar op het moment van
// versturen staat, wordt letterlijk verstuurd (i.p.v. de template opnieuw in te
// vullen), en dat is ook wat er in Communicatie gelogd wordt.
document.getElementById('btn-tpv-versturen').addEventListener('click', async () => {
  const elFout = document.getElementById('tpv-fout');
  elFout.textContent = '';
  if (!tpvDoel) return;
  const knop = document.getElementById('btn-tpv-versturen');
  knop.disabled = true;
  try {
    await api(`/api/boekingen/${tpvDoel.boekingId}/verstuur-template`, {
      method: 'POST',
      body: JSON.stringify({
        templateId: tpvDoel.templateId,
        onderwerp: document.getElementById('tpv-onderwerp').value,
        inhoud: document.getElementById('tpv-inhoud').innerHTML,
      }),
    });
    modalTemplatePreview.hidden = true;
    toonToast('Mail verstuurd');
    openDetail(tpvDoel.boekingId);
  } catch (err) {
    elFout.textContent = err.message;
  } finally {
    knop.disabled = false;
  }
});

// Snelfilters (zoals in het huidige bookingonline.co.uk-systeem)
function berekenDatumRange(bereik) {
  const vandaag = new Date();
  vandaag.setHours(0, 0, 0, 0);

  switch (bereik) {
    case 'vandaag':
      return [naarISO(vandaag), naarISO(vandaag)];
    case 'morgen': {
      const morgen = new Date(vandaag);
      morgen.setDate(morgen.getDate() + 1);
      return [naarISO(morgen), naarISO(morgen)];
    }
    // Jonas: "Komende 7 dagen, inclusief vandaag" — dus vandaag + de
    // volgende 6 dagen (7 dagen in totaal), geen volledige kalenderweek.
    case 'komende-7-dagen': {
      const eind = new Date(vandaag);
      eind.setDate(eind.getDate() + 6);
      return [naarISO(vandaag), naarISO(eind)];
    }
    // Zelfde opzet als "komende-7-dagen" hierboven, maar dan 30 dagen (dus
    // vandaag + de volgende 29 dagen = 30 dagen in totaal) — bewust een eigen
    // key i.p.v. "komende-maand" hieronder te hergebruiken: die laatste is al
    // in gebruik op Dashboard/Planning als vandaag + 30 dagen (31 dagen in
    // totaal, een ietwat ander venster) en blijft daar ongewijzigd.
    case 'komende-30-dagen': {
      const eind = new Date(vandaag);
      eind.setDate(eind.getDate() + 29);
      return [naarISO(vandaag), naarISO(eind)];
    }
    // "Vorige 7/30 dagen" — op vraag van Jonas altijd MET vandaag erbij (dus
    // geen "de 7/30 dagen vóór vandaag, vandaag niet meegerekend"): vandaag
    // min 6 (resp. 29) dagen t.e.m. vandaag zelf, 7 (resp. 30) dagen in
    // totaal — het spiegelbeeld van "komende-7-dagen"/"komende-30-dagen"
    // hierboven, niet dezelfde bereik-grootte als het bestaande "vorige-week"/
    // "vorige-maand" hieronder (die zijn volledige kalenderweek/-maand, geen
    // rollend venster van N dagen).
    case 'vorige-7-dagen': {
      const start = new Date(vandaag);
      start.setDate(start.getDate() - 6);
      return [naarISO(start), naarISO(vandaag)];
    }
    case 'vorige-30-dagen': {
      const start = new Date(vandaag);
      start.setDate(start.getDate() - 29);
      return [naarISO(start), naarISO(vandaag)];
    }
    case 'vorige-week': {
      const dagVanWeek = (vandaag.getDay() + 6) % 7; // 0 = maandag
      const start = new Date(vandaag);
      start.setDate(vandaag.getDate() - dagVanWeek - 7);
      const eind = new Date(start);
      eind.setDate(start.getDate() + 6);
      return [naarISO(start), naarISO(eind)];
    }
    case 'deze-week': {
      const dagVanWeek = (vandaag.getDay() + 6) % 7; // 0 = maandag
      const start = new Date(vandaag);
      start.setDate(vandaag.getDate() - dagVanWeek);
      const eind = new Date(start);
      eind.setDate(start.getDate() + 6);
      return [naarISO(start), naarISO(eind)];
    }
    case 'volgende-week': {
      const dagVanWeek = (vandaag.getDay() + 6) % 7; // 0 = maandag
      const start = new Date(vandaag);
      start.setDate(vandaag.getDate() - dagVanWeek + 7);
      const eind = new Date(start);
      eind.setDate(start.getDate() + 6);
      return [naarISO(start), naarISO(eind)];
    }
    case 'deze-maand': {
      const start = new Date(vandaag.getFullYear(), vandaag.getMonth(), 1);
      const eind = new Date(vandaag.getFullYear(), vandaag.getMonth() + 1, 0);
      return [naarISO(start), naarISO(eind)];
    }
    // Jonas: "Komende maand" = vandaag en de komende 30 dagen (dus geen
    // volledige kalendermaand, gewoon een vast venster van 31 dagen).
    case 'komende-maand': {
      const eind = new Date(vandaag);
      eind.setDate(eind.getDate() + 30);
      return [naarISO(vandaag), naarISO(eind)];
    }
    case 'vorige-maand': {
      const start = new Date(vandaag.getFullYear(), vandaag.getMonth() - 1, 1);
      const eind = new Date(vandaag.getFullYear(), vandaag.getMonth(), 0);
      return [naarISO(start), naarISO(eind)];
    }
    case 'komende-6-maanden': {
      const eind = new Date(vandaag);
      eind.setMonth(eind.getMonth() + 6);
      return [naarISO(vandaag), naarISO(eind)];
    }
    case 'dit-jaar': {
      const start = new Date(vandaag.getFullYear(), 0, 1);
      const eind = new Date(vandaag.getFullYear(), 11, 31);
      return [naarISO(start), naarISO(eind)];
    }
    case 'vorig-jaar': {
      const start = new Date(vandaag.getFullYear() - 1, 0, 1);
      const eind = new Date(vandaag.getFullYear() - 1, 11, 31);
      return [naarISO(start), naarISO(eind)];
    }
    // "Alles" toont niet letterlijk alles: het verleden moet je bewust opzoeken
    // (via "Vorige maand", de eigen Vanaf/Tot-datums, ...) — de standaardweergave
    // toont vanaf vandaag, zodat afgelopen boekingen niet standaard tussen de
    // toekomstige blijven staan.
    case 'alles':
    default:
      return [naarISO(vandaag), ''];
  }
}

// Kalender bovenaan het Reservatieoverzicht: zie de instantie van
// maakKalenderWidget() verderop (na de definitie van maakKalenderWidget zelf
// en KALENDER_MAAND_NAMEN — die moeten al bestaan vóór render() voor het
// eerst loopt, anders crasht dit script hier en draait al het JS-script dat
// erna komt niet meer, incl. checkSessie() op het einde van het bestand).
document.querySelectorAll('#snelfilters button').forEach((btn) => {
  btn.addEventListener('click', () => {
    wisBoekingenKalenderSelectie();
    const [vanaf, tot] = berekenDatumRange(btn.dataset.range);
    document.getElementById('filter-vanaf').value = vanaf;
    document.getElementById('filter-tot').value = tot;
    document.querySelectorAll('#snelfilters button').forEach((b) => b.classList.toggle('actief', b === btn));
    boekingenSorteringLaatsteNieuwe = false;
    document.getElementById('btn-laatste-nieuwe').classList.remove('actief');
    laadBoekingenOverzicht();
  });
});

// Bij het laden van de pagina staat "Alles" al actief (zie index.html) — meteen
// hetzelfde "vanaf vandaag"-standaardbereik toepassen, zodat het Boekingenoverzicht
// er meteen zo uitziet als na een klik op die knop.
{
  const [standaardVanaf, standaardTot] = berekenDatumRange('alles');
  document.getElementById('filter-vanaf').value = standaardVanaf;
  document.getElementById('filter-tot').value = standaardTot;
}

// "Filters resetten": alles terug naar de standaardweergave in één klik —
// status/product op "Alle", geen zoekterm, geen openstaand-saldo-vinkje, geen
// kalenderselectie, geen "laatste nieuwe"-sortering, en de periode terug op
// "Alles" (vanaf vandaag) — zelfde stappen als een klik op die snelfilterknop.
document.getElementById('btn-filter-reset').addEventListener('click', () => {
  wisBoekingenKalenderSelectie();
  document.getElementById('filter-status').value = '';
  document.getElementById('filter-product').value = '';
  document.getElementById('filter-open-saldo').checked = false;
  document.getElementById('filter-zoek').value = '';
  const [resetVanaf, resetTot] = berekenDatumRange('alles');
  document.getElementById('filter-vanaf').value = resetVanaf;
  document.getElementById('filter-tot').value = resetTot;
  document.querySelectorAll('#snelfilters button').forEach((b) => b.classList.toggle('actief', b.dataset.range === 'alles'));
  boekingenSorteringLaatsteNieuwe = false;
  document.getElementById('btn-laatste-nieuwe').classList.remove('actief');
  laadBoekingenOverzicht();
});

// ============================================================
// BOEKING DETAIL (volledige pagina)
// ============================================================
let boekingDetailVorigeView = 'boekingen';
document.getElementById('btn-boeking-detail-terug').addEventListener('click', () => wisselView(boekingDetailVorigeView));

const COMMUNICATIE_TYPE_LABELS = { email: 'E-mail', telefoon: 'Telefoon', sms: 'SMS', notitie: 'Notitie' };
const COMMUNICATIE_RICHTING_LABELS = { uitgaand: 'Uitgaand', inkomend: 'Inkomend', intern: 'Intern' };

async function openDetail(boekingId) {
  // openDetail() wordt op twee verschillende manieren aangeroepen: (1) om
  // vanuit een lijst (Aanvragen/Boekingenoverzicht) NAAR het dossier te
  // navigeren, en (2) om enkel de inhoud van een reeds open dossier te
  // verversen na een opslag-actie (prijs/aantal wijzigen, betaling loggen, ...).
  // Onthoud hier VOOR de (asynchrone) fetch of we al in het dossier zaten —
  // enkel in geval (1) moet aan het einde ook effectief naar die pagina
  // omgeschakeld worden. Zonder deze check kon een trage ververs-aanroep na
  // een opslag Jonas tegen zijn wil terug het dossier intrekken, ook nadat hij
  // ondertussen alweer naar een ander tabblad was geklikt.
  const navigeertNaarDetail = document.getElementById('view-boeking-detail').hidden;
  // Onthoud van welke pagina we komen, zodat "Terug naar overzicht" daar naartoe gaat.
  if (navigeertNaarDetail) {
    boekingDetailVorigeView = huidigeViewNaam();
  }
  const b = await api(`/api/boekingen/${boekingId}`);
  const inhoud = document.getElementById('boeking-detail-inhoud');

  // Deze pagina wordt na elke opslag-actie (product toevoegen, betaling, communicatie
  // loggen, ...) volledig herrenderd. Zonder dit zou een ingeklapt paneel dat de
  // gebruiker net had opengeklapt (bv. om een communicatie-item te loggen) meteen
  // weer dichtklappen na het opslaan — net wanneer je het resultaat wil zien. Onthoud
  // daarom welke secties open stonden vóór de herrender, en herstel dat nadien.
  const geopendeSecties = ['details-locatie-transport', 'details-fotos', 'details-ondertekend-document', 'details-communicatie', 'details-historiek']
    .filter((id) => document.getElementById(id)?.open);

  // Overboeking-conflict: zijn de producten die AL op deze boeking staan zelf
  // (deels) dubbel geboekt met een andere reservatie op dezelfde periode? Dit
  // kan bewust zo zijn (Jonas bevestigde dat via magOverboekenNaBevestiging bij
  // het aanmaken/wijzigen) — dit toont dat conflict dan gewoon duidelijk, in
  // plaats van het onopgemerkt te laten. Dezelfde check als de badge in de
  // Aanvragen-inbox, die de boeking zelf al uitsluit bij het tellen.
  const conflictInfo = await api(`/api/boekingen/${boekingId}/beschikbaarheid`).catch(() => ({ beschikbaar: true, problemen: [] }));
  const productHeeftConflict = (p) => conflictInfo.problemen.some((msg) => msg.startsWith(`${p.product_naam}:`));

  // De prijs zelf wordt niet meer hier, maar in de Prijstabel hiernaast getoond/
  // bewerkt (zie prijstabelProductenHtml) — hier enkel welke producten (en
  // hoeveel) er op deze boeking staan, en de mogelijkheid om er één te verwijderen.
  // Klein thumbnailtje van het product (indien er één is ingesteld bij het
  // product zelf) zodat een springkasteel meteen visueel herkenbaar is — ook
  // handig voor de laadlijsten/routeplanner die hier later op verder bouwen.
  const productThumbnailHtml = (p) => {
    const url = p.product_afbeeldingen && p.product_afbeeldingen[0];
    return url ? `<img class="product-thumbnail" src="${url}" alt="" />` : '';
  };

  // Bij Feestmaterialen/Servies/Bestek (zie AANTAL_CATEGORIEEN) is het aantal
  // ook ná het toevoegen nog manueel bij te sturen (bv. toch 4 stoelen i.p.v.
  // 3) — bij de andere categorieën (max. 1 exemplaar per model per boeking)
  // blijft het gewoon een vaste tekst.
  const productenHtml = b.producten
    .map((p) => {
      const magAantalAanpassen = (p.product_categorieen || []).some((c) => AANTAL_CATEGORIEEN.includes(c));
      const aantalHtml = magAantalAanpassen
        ? ` × <input type="number" min="1" class="product-aantal-invoer" data-id="${p.id}" value="${p.aantal}" title="Aantal" />`
        : (p.aantal > 1 ? ` × ${p.aantal}` : '');
      const certificaatKnop = p.product_heeft_certificaat
        ? `<button type="button" class="linkbtn btn-stuur-certificaat" data-product-id="${p.product_id}" title="Stuur het certificaat van ${p.product_naam} naar ${b.klant_email || 'de klant'}">📄 Certificaat</button>`
        : '';
      // Overboeking: dit product is op deze periode ook (deels) bezet door een
      // andere reservatie — zie conflictInfo hierboven. Blijft rood zichtbaar
      // zolang dat conflict bestaat, zodat het nooit onopgemerkt blijft.
      const conflict = productHeeftConflict(p);
      const conflictHtml = conflict ? ' ⚠️ <span class="conflict-tekst">dubbel geboekt op deze periode</span>' : '';
      // Automatisch vanuit het webformulier aangemaakt, maar de productnaam
      // werd niet herkend in de productenlijst (zie ruwe_naam/migratie 049) —
      // blijft rood zichtbaar tot Jonas deze regel verwijdert en het juiste
      // product zelf kiest via de productenkiezer hieronder.
      const nietHerkend = !p.product_id;
      const nietHerkendHtml = nietHerkend ? ' ⚠️ <span class="conflict-tekst">niet herkend — zelf juist product kiezen</span>' : '';
      // Gekozen optie (bv. "Met zwembadje", zie migratie 055) — toont de vaste
      // momentopname (optie_naam/optie_meerkost) van deze regel, niet de
      // huidige stand van het product (die kan intussen gewijzigd zijn).
      const optieHtml = p.optie_naam
        ? ` <span class="product-regel-optie">— ${p.optie_naam}${Number(p.optie_meerkost) ? ` (+${fmtEuro(p.optie_meerkost)})` : ''}</span>`
        : '';
      return `<div class="detail-rij product-regel${(conflict || nietHerkend) ? ' product-regel-conflict' : ''}"><span>${productThumbnailHtml(p)}<strong>${p.product_naam}</strong>${aantalHtml}${optieHtml}${conflictHtml}${nietHerkendHtml}</span><span>${certificaatKnop}${fmtEuro(p.prijs)} <button type="button" class="linkbtn gevaar btn-product-verwijderen" data-id="${p.id}" title="Product verwijderen">✕</button></span></div>`;
    })
    .join('');

  // Bovenaan de Producten-kaart een duidelijke samenvattende melding als er
  // ergens een conflict is — niet enkel de rode rij zelf, zodat het ook opvalt
  // zonder dat je elke productregel afzonderlijk moet lezen.
  const conflictBannerHtml = !conflictInfo.beschikbaar
    ? `<p class="beschikbaarheid-badge beschikbaarheid-fout">⚠ Overboeking: ${bouwConflictInfoHtml(conflictInfo.conflicten)}</p>`
    : '';

  // In de Prijstabel zelf staat elk product als aparte, manueel bij te sturen
  // regel (automatisch voorgesteld o.b.v. dagprijs/weekendprijs en het aantal
  // dagen, maar hier altijd te overschrijven) — dat is waar Jonas de prijzen
  // effectief controleert/aanpast, los van de Producten-lijst hiernaast die
  // enkel gaat over wélke producten (en hoeveel) er op deze boeking staan.
  // boeking_producten.prijs is overal in de rest van de app (subtotaal, CSV,
  // facturatie, ...) de prijs PER STUK (totaal = prijs × aantal), maar hier
  // altijd het TOTAAL voor de regel tonen/bewerken (1 duidelijk veld, 1 lijn
  // per product) i.p.v. de stuksprijs — bij een aantal > 1 (bv. 11 tafels)
  // typte Jonas in het stuksprijs-veld soms per ongeluk het totaalbedrag in,
  // wat dan foutief vermenigvuldigd werd. Bij het opslaan rekenen we hier
  // gewoon terug naar de stuksprijs (totaal / aantal) — bij aantal 1 is dat
  // toch hetzelfde bedrag, dus geen gedragswijziging daar.
  // Jonas: in deze tabel moet je ook een product kunnen wissen en het aantal
  // kunnen aanpassen, i.p.v. daarvoor altijd naar de Producten-kaart hierboven
  // te moeten gaan — hergebruikt gewoon dezelfde .product-aantal-invoer/
  // .btn-product-verwijderen klassen (en dus dezelfde al bestaande
  // event-listeners, zie verderop) als die kaart, enkel met eigen opmaak
  // (prijstabel-aantal-invoer) om in deze smalle rij te passen. Zelfde
  // AANTAL_CATEGORIEEN-regel als daar: enkel bij Feestmaterialen/Servies/
  // Bestek is het aantal effectief aan te passen, de andere producten blijven
  // op max. 1 exemplaar (gewoon verwijderen + opnieuw toevoegen voor die).
  const prijstabelProductenHtml = b.producten.length
    ? b.producten.map((pr) => {
        const totaal = Number(pr.prijs) * pr.aantal;
        const optieLabel = pr.optie_naam ? ` — ${pr.optie_naam}` : '';
        const magAantalAanpassen = (pr.product_categorieen || []).some((c) => AANTAL_CATEGORIEEN.includes(c));
        const aantalHtml = magAantalAanpassen
          ? ` × <input type="number" min="1" class="product-aantal-invoer prijstabel-aantal-invoer" data-id="${pr.id}" value="${pr.aantal}" title="Aantal" />`
          : (pr.aantal > 1 ? ` × ${pr.aantal}` : '');
        // 🔒 bij een manueel ingestelde prijs (prijs_handmatig, migratie 061) —
        // zo'n regel wordt bewust NIET meer automatisch herberekend bij een
        // latere periodewijziging (zie PUT /:id in boekingen.js), maar dat was
        // tot nu toe nergens in de Prijstabel zelf te zien. "↺ Automatisch"
        // zet 'm terug op de gewone dagprijs/weekendprijs-formule voor de
        // huidige periode (zie reset_automatisch, zelfde route hierboven).
        const handmatigHtml = pr.prijs_handmatig
          ? ` <span class="prijstabel-handmatig-badge" title="Manueel ingestelde prijs — wordt NIET automatisch aangepast bij een latere periodewijziging">🔒</span><button type="button" class="linkbtn btn-prijs-automatisch" data-id="${pr.id}" title="Terug naar de automatische dagprijs/weekendprijs-formule voor de huidige periode">↺ Automatisch</button>`
          : '';
        return `<div class="prijstabel-rij prijstabel-productregel"><span>${pr.product_naam}${optieLabel}${aantalHtml}${handmatigHtml}</span><span class="prijstabel-prijs-invoer-wrap">€<input type="number" step="0.01" min="0" class="product-prijs-invoer" data-id="${pr.id}" data-aantal="${pr.aantal}" value="${totaal.toFixed(2)}" title="Totaalprijs voor deze regel — hier manueel bij te sturen" /><button type="button" class="linkbtn gevaar btn-product-verwijderen" data-id="${pr.id}" title="Product verwijderen">✕</button></span></div>`;
      }).join('')
    : '<div class="prijstabel-rij prijstabel-sub"><span>Geen producten</span><span></span></div>';

  const historiekHtml = b.historiek
    .map((h) => `<div class="historiek-item">${fmtDatum(h.gewijzigd_op)} — ${h.van_status ? STATUS_LABELS[h.van_status] + ' → ' : ''}${STATUS_LABELS[h.naar_status]}${h.opmerking ? ' (' + h.opmerking + ')' : ''}</div>`)
    .join('');

  // Foto's genomen door de chauffeur in de crew-app (plaatsing/afhaling) —
  // rechtstreeks tonen op een klein grid, klik = volledige grootte in nieuw
  // tabblad. Groepeer per fase zodat duidelijk is wanneer een foto genomen werd.
  const fotosPerFase = { plaatsing: [], afhaling: [] };
  (b.fotos || []).forEach((f) => { (fotosPerFase[f.fase] || (fotosPerFase[f.fase] = [])).push(f); });
  const fotosGroepHtml = (label, lijst) => {
    if (!lijst.length) return '';
    return `<div class="fotos-groep">
      <p class="fotos-groep-titel">${label}</p>
      <div class="fotos-grid">${lijst.map((f) => `
        <a href="${f.data_url}" target="_blank" rel="noopener" title="${f.naam || ''} — ${fmtDatum(f.aangemaakt_op)}">
          <img src="${f.data_url}" alt="${f.naam || ''}" class="foto-thumbnail" />
        </a>
      `).join('')}</div>
    </div>`;
  };
  const fotosHtml = fotosGroepHtml('Bij plaatsing', fotosPerFase.plaatsing || [])
    + fotosGroepHtml('Bij afhaling', fotosPerFase.afhaling || []);

  const overgangen = TOEGELATEN_OVERGANGEN[b.status] || [];
  const actiesHtml = overgangen
    .map((s) => `<button data-status="${s}">${STATUS_LABELS[s]}</button>`)
    .join('');

  // Volledig adres samenstellen voor de Google Maps-link (geen API-sleutel nodig voor
  // een eenvoudige "bekijk op kaart"-link — enkel een echte afstandsberekening vergt er een).
  const adresVolledig = b.leveringsadres || [b.klant_adres, [b.klant_postcode, b.klant_gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const mapsUrl = adresVolledig ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adresVolledig)}` : null;
  const adresOntleed = ontleedAdresVrijeTekst(adresVolledig);
  // Voor het bewerkformulier: start van het WERKELIJK actieve adres (zelfde
  // als de read-only weergave hierboven, dus mét fallback naar het adres van
  // de klant) — Jonas zag anders lege straat/postcode-velden staan zodra er
  // geen eigen leveringsadres was, en typte dan enkel een gemeente in; die
  // onvolledige combinatie (gemeente zonder postcode) kon bij het herladen
  // niet meer correct ontleed worden en leek daardoor "niet opgeslagen". De
  // checkbox hieronder bepaalt — net als bij een nieuwe boeking — expliciet
  // of dit een eigen adres is of gewoon het adres van de klant moet blijven
  // volgen (dan slaat Opslaan leveringsadres = null op).
  const kgHeeftEigenAdres = !!b.leveringsadres;
  const kgAdresOntleed = kgHeeftEigenAdres
    ? ontleedAdresVrijeTekst(b.leveringsadres)
    : { straat: b.klant_adres || '', postcode: b.klant_postcode || '', gemeente: b.klant_gemeente || '' };

  const p = b.prijstabel;
  const betalingLogHtml = (b.betaling_transacties || [])
    .slice().reverse()
    .map((t) => `<div class="historiek-item betaling-item">
        <span>${fmtDatum(t.aangemaakt_op)} — ${fmtEuro(t.bedrag)} ontvangen${t.opmerking ? ' (' + t.opmerking + ')' : ''}</span>
        <button type="button" class="linkbtn gevaar btn-betaling-verwijderen" data-id="${t.id}" title="Betaling verwijderen">✕</button>
      </div>`)
    .join('') || '<p class="leeg-bericht">Nog geen betalingen geregistreerd.</p>';

  // Voorgestelde transportkost (o.b.v. de gekende afstand) tonen zolang die nog niet
  // (of niet meer, na een adreswijziging) overeenkomt met de bevestigde transportkost.
  const voorgesteldeTransportkost = b.voorgestelde_transportkost;
  const huidigeTransportkost = b.transportkost != null ? Number(b.transportkost) : null;
  const toonBevestigBalk = b.leveringswijze === 'levering'
    && voorgesteldeTransportkost != null
    && (huidigeTransportkost == null || Math.round(voorgesteldeTransportkost * 100) !== Math.round(huidigeTransportkost * 100));

  const communicatieHtml = (b.communicatie || [])
    .map((c) => `<div class="communicatie-item">
        <div class="communicatie-item-kop"><span>${COMMUNICATIE_TYPE_LABELS[c.type] || c.type} · ${COMMUNICATIE_RICHTING_LABELS[c.richting] || c.richting}</span><span>${fmtDatum(c.aangemaakt_op)}</span></div>
        ${c.onderwerp ? `<div class="communicatie-item-onderwerp">${c.onderwerp}</div>` : ''}
        ${c.inhoud ? `<div class="communicatie-item-inhoud">${c.inhoud}</div>` : ''}
      </div>`)
    .join('') || '<p class="leeg-bericht">Nog geen communicatie gelogd.</p>';

  // laatste_mail_verstuurd_op komt niet rechtstreeks mee met GET /api/boekingen/:id
  // (enkel het Reservatieoverzicht/Aanvragen-inbox hebben dat al klaarstaan) —
  // hier afgeleid uit de al meegegeven communicatie-array (zie laatsteUitgaandeMailOp).
  const laatsteMailVerstuurdOp = laatsteUitgaandeMailOp(b.communicatie);

  inhoud.innerHTML = `
    <div class="paneel">
      <h3>${b.klant_naam} ${statusPillHtml(b.status, b.prijstabel.saldo_openstaand, laatsteMailVerstuurdOp)}${speciaalSterHtml(b)}</h3>
      ${b.speciaal_verzoek ? `<div class="speciaal-verzoek-banner">⭑ Speciaal verzoek${b.speciaal_verzoek_notitie ? ': ' + b.speciaal_verzoek_notitie : ''}</div>` : ''}
      ${statusStepperHtml(b.status, b.prijstabel.saldo_openstaand, laatsteMailVerstuurdOp)}
      <p class="uitleg" style="margin: 0 0 0.4rem;">Klik op een fase hierboven om ernaartoe te springen, of klik de actieve fase nogmaals aan om terug te gaan naar de vorige status.</p>
      <div class="status-acties">${actiesHtml || '<p class="leeg-bericht">Geen volgende stap voorgesteld</p>'}</div>
      <p class="dossier-snelknoppen-label">✉️ E-mails versturen</p>
      <div class="dossier-snelknoppen">${dossierSnelknopHtml('aanvraag_bevestiging', '📨 Aanvraagbevestiging', b)}${dossierSnelknopHtml('betaalverzoek', '💳 Betaalverzoek', b)}${dossierSnelknopHtml('reservatie_bevestiging', '✅ Reservatiebevestiging', b)}${dossierSnelknopHtml('review_verzoek', '⭐ Review vragen', b)}${conflictInfo.beschikbaar ? '' : dossierSnelknopHtml('weigering', '🔁 Reeds bezet — alternatief', b)}</div>
    </div>

    <div class="detail-layout">
      <div class="detail-kolom detail-kolom-links">
        <div class="detail-kolom-klant paneel">
          <div class="detail-kolom-kop">
            <h4>Klantgegevens</h4>
            <button type="button" id="btn-klantgegevens-bewerken" class="linkbtn">✎ Bewerken</button>
          </div>
          <button type="button" id="btn-naar-klantfiche" class="linkbtn">👤 Volledige klantfiche (incl. facturatiegegevens, historiek)</button>

          <div id="klantgegevens-weergave">
            <div class="detail-rij"><span>Telefoon</span><span>${b.klant_telefoon || '—'}</span></div>
            <div class="detail-rij"><span>E-mail</span><span>${b.klant_email || '—'}</span></div>
            <div class="detail-rij"><span>Leveringswijze</span><span>${b.leveringswijze || '—'}</span></div>
            <div class="detail-rij"><span>Straat + nr</span><span>${adresOntleed.straat || '—'}</span></div>
            <div class="detail-rij"><span>Postcode</span><span>${adresOntleed.postcode || '—'}</span></div>
            <div class="detail-rij"><span>Gemeente</span><span>${adresOntleed.gemeente || '—'}</span></div>
            <div class="detail-rij"><span>Ondergrond</span><span>${b.type_ondergrond || '—'}</span></div>
            <div class="detail-rij"><span>Toegankelijkheid</span><span>${b.toegankelijkheid || '—'}</span></div>
            <div class="detail-rij"><span>Voorkeur levering</span><span>${b.voorkeur_tijdstip_levering || '—'}</span></div>
            <div class="detail-rij"><span>Voorkeur afhaling</span><span>${b.voorkeur_tijdstip_afhaling || '—'}</span></div>
            <div class="detail-rij"><span>Huurvoorwaarden</span><span>${b.huurvoorwaarden_geaccepteerd ? 'Geaccepteerd' : 'Niet geaccepteerd'}</span></div>
            <div class="detail-rij"><span>Speciaal verzoek</span><span>${b.speciaal_verzoek ? (b.speciaal_verzoek_notitie || 'Ja') : '—'}</span></div>
          </div>

          <form id="form-klantgegevens-bewerken" hidden>
            <label>Naam<input type="text" id="kg-naam" value="${b.klant_naam || ''}" /></label>
            <label>Telefoon<input type="text" id="kg-telefoon" value="${b.klant_telefoon || ''}" /></label>
            <label>E-mail<input type="email" id="kg-email" value="${b.klant_email || ''}" /></label>
            <label>Leveringswijze
              <select id="kg-leveringswijze">
                <option value="levering" ${b.leveringswijze === 'levering' ? 'selected' : ''}>Levering door ons team</option>
                <option value="afhaling" ${b.leveringswijze === 'afhaling' ? 'selected' : ''}>Afhaling door klant</option>
              </select>
            </label>
            <label class="checkbox">
              <input type="checkbox" id="kg-adres-idem-klant" ${kgHeeftEigenAdres ? '' : 'checked'} /> Plaatsingsadres is hetzelfde als het adres van de klant
            </label>
            <div id="kg-veld-leveringsadres" ${kgHeeftEigenAdres ? '' : 'hidden'}>
              <label>Straat + nr<input type="text" id="kg-straat" value="${kgAdresOntleed.straat}" /></label>
              <label>Postcode<input type="text" id="kg-postcode" value="${kgAdresOntleed.postcode}" /></label>
              <label>Gemeente<input type="text" id="kg-gemeente" value="${kgAdresOntleed.gemeente}" /></label>
            </div>
            <label>Type ondergrond<select id="kg-ondergrond">${bouwKeuzeOpties(ONDERGROND_OPTIES, b.type_ondergrond)}</select></label>
            <label>Toegankelijkheid<select id="kg-toegankelijkheid">${bouwKeuzeOpties(TOEGANKELIJKHEID_OPTIES, b.toegankelijkheid)}</select></label>
            <label>Tijdstip levering<select id="kg-tijdstip-levering"></select></label>
            <label>Tijdstip afhaling<select id="kg-tijdstip-afhaling"></select></label>
            <label class="checkbox">
              <input type="checkbox" id="kg-speciaal-verzoek" ${b.speciaal_verzoek ? 'checked' : ''} /> Speciaal verzoek voor deze boeking (paars sterretje in de overzichten)
            </label>
            <label>Toelichting speciaal verzoek<input type="text" id="kg-speciaal-verzoek-notitie" value="${b.speciaal_verzoek_notitie || ''}" placeholder="bv. allergie, extra toegangscode, moeilijke locatie, ..." /></label>
            <div class="form-acties">
              <button type="submit">Opslaan</button>
              <button type="button" id="btn-klantgegevens-annuleren" class="linkbtn">Annuleren</button>
            </div>
            <p id="klantgegevens-fout" class="foutmelding"></p>
          </form>
        </div>

        <div class="detail-kolom-producten paneel">
          <h4>Producten</h4>
          ${conflictBannerHtml}
          <div id="detail-producten-lijst">${productenHtml || '<p class="leeg-bericht">Geen producten</p>'}</div>
          <h5>Product toevoegen</h5>
          <div id="dp-productenkiezer" class="productenkiezer"></div>
          <p id="product-toevoegen-fout" class="foutmelding"></p>
        </div>

        <div class="detail-kolom-opmerkingen paneel">
          <h4>Opmerkingen</h4>
          <form id="form-notities">
            <textarea id="dd-notities" rows="3" placeholder="Interne opmerkingen over deze boeking...">${b.notities || ''}</textarea>
            <button type="submit">Opmerkingen opslaan</button>
          </form>
        </div>
      </div>

      <div class="detail-kolom detail-kolom-financieel">
        <div class="detail-kolom-periode paneel">
          <h4>Periode</h4>
          <div id="kalender-dossier-periode" class="kalender-widget kalender-widget-compact"></div>
          <p id="periode-fout" class="foutmelding"></p>
          <button type="button" id="btn-periode-naar-planning" class="secundair">📅 Ga naar Planning (${fmtDatum(b.gewenste_datum_start)})</button>
          ${b.gewenste_datum_einde && b.gewenste_datum_einde !== b.gewenste_datum_start
            ? `<button type="button" id="btn-periode-naar-planning-afhaling" class="linkbtn">Planning afhaaldag (${fmtDatum(b.gewenste_datum_einde)})</button>`
            : ''}
          <label class="moet-zeker-afhalen-toggle" title="Zet dit manueel aan als deze afhaling om een andere reden dan voorraad niet mag uitgesteld worden — verschijnt dan met hetzelfde ⏰-icoontje op Dashboard, Planning en in de leveringen-app als de automatische melding.">
            <input type="checkbox" id="dd-moet-zeker-afhalen" ${(b.levering && b.levering.afhaling_moet_zeker) ? 'checked' : ''} />
            ⏰ Moet zeker afgehaald worden
          </label>

          <div class="afwijkende-datum-blok" title="Laat de dag waarop je ploeg effectief plaatst afwijken van de huurperiode hierboven — bv. plaatsing al een dag vroeger om logistieke redenen, terwijl met de klant de huurperiode hierboven afgesproken blijft. De huurperiode (en dus de prijs/factuur) verandert hierdoor NIET. Geldt voor Dashboard, Planning én de leveringen-app.">
            <div class="afwijkende-datum-label">⚡ Leverdatum, indien anders dan de huurperiode (${fmtDatum(b.gewenste_datum_start)})</div>
            <button type="button" class="afwijkende-datum-waarde-knop" id="dd-leverdatum-afwijkend-knop">
              ${(b.levering && b.levering.leverdatum_afwijkend && b.levering.leveringstijd)
                ? fmtDatum(b.levering.leveringstijd)
                : 'Geen afwijking — klik om een datum te kiezen'}
            </button>
            <div id="dd-leverdatum-afwijkend-kalender" class="kalender-popover" hidden></div>
            ${(b.levering && b.levering.leverdatum_afwijkend)
              ? '<button type="button" id="btn-leverdatum-afwijkend-wissen" class="linkbtn">Afwijking opheffen</button>'
              : ''}
          </div>
          <div class="afwijkende-datum-blok" title="Laat de dag waarop je ploeg effectief afhaalt afwijken van de huurperiode hierboven. De huurperiode (en dus de prijs/factuur) verandert hierdoor NIET. Geldt voor Dashboard, Planning én de leveringen-app.">
            <div class="afwijkende-datum-label">⚡ Afhaaldatum, indien anders dan de huurperiode (${fmtDatum(b.gewenste_datum_einde)})</div>
            <button type="button" class="afwijkende-datum-waarde-knop" id="dd-afhaaldatum-afwijkend-knop">
              ${(b.levering && b.levering.afhaaldatum_afwijkend && b.levering.afhaaltijd)
                ? fmtDatum(b.levering.afhaaltijd)
                : 'Geen afwijking — klik om een datum te kiezen'}
            </button>
            <div id="dd-afhaaldatum-afwijkend-kalender" class="kalender-popover" hidden></div>
            ${(b.levering && b.levering.afhaaldatum_afwijkend)
              ? '<button type="button" id="btn-afhaaldatum-afwijkend-wissen" class="linkbtn">Afwijking opheffen</button>'
              : ''}
          </div>
        </div>

        <div class="detail-kolom-prijstabel paneel">
          <h4>Prijstabel &amp; betaling</h4>
          <label class="checkbox" title="Voor klanten die pas NA levering gefactureerd worden (bv. een eventkantoor) — de status mag dan gewoon naar 'Klaar voor levering' (Betaald volledig/Gefactureerd/Voldaan manueel), zonder dat het openstaand saldo hieronder automatisch als betaald geregistreerd wordt. Verschijnt zo in 'Nog te factureren' op het Dagoverzicht.">
            <input type="checkbox" id="dd-facturatie-na-levering" ${b.facturatie_na_levering ? 'checked' : ''} /> Factureer na levering (niet automatisch als betaald markeren)
          </label>
          <div class="prijstabel">
            ${prijstabelProductenHtml}
            <div class="prijstabel-rij prijstabel-sub"><span>Subtotaal producten</span><span>${fmtEuro(p.subtotaal_producten)}</span></div>
            <div class="prijstabel-rij"><span>Levering / transport</span><span>${fmtEuro(p.transportkost)}</span></div>
            <div class="prijstabel-rij">
              <span>Toeslag / korting</span>
              <span class="toeslag-invoer">
                <input type="number" id="dd-toeslag-korting" step="0.01" value="${b.toeslag_korting != null ? b.toeslag_korting : ''}" placeholder="0.00" />
                <select id="dd-toeslag-type" title="Vast bedrag (€) of percentage (%) van het productensubtotaal">
                  <option value="bedrag" ${(b.toeslag_korting_type || 'bedrag') === 'bedrag' ? 'selected' : ''}>€</option>
                  <option value="percentage" ${b.toeslag_korting_type === 'percentage' ? 'selected' : ''}>%</option>
                </select>
              </span>
            </div>
            ${b.toeslag_korting_type === 'percentage' && b.toeslag_korting != null
              ? `<div class="prijstabel-rij prijstabel-sub"><span></span><span>= ${fmtEuro(p.toeslag_korting)}</span></div>`
              : ''}
            <button type="button" id="btn-toeslag-opslaan" class="secundair">Toeslag/korting opslaan</button>
            ${p.vaste_totaalprijs != null
              ? `<div class="prijstabel-rij prijstabel-sub"><span>Berekend totaal (zonder vaste prijs)</span><span>${fmtEuro(p.berekend_totaal)}</span></div>`
              : ''}
            <div class="prijstabel-rij prijstabel-totaal">
              <label class="vaste-totaalprijs-toggle" title="Vink aan om het totaal manueel te overschrijven i.p.v. het berekende totaal — bv. bij een vaste prijsafspraak">
                <input type="checkbox" id="dd-vaste-totaalprijs-aan" ${b.vaste_totaalprijs != null ? 'checked' : ''} />
                Totaal${p.vaste_totaalprijs != null ? ' <span class="details-badge">vaste prijs</span>' : ''}
              </label>
              <span class="toeslag-invoer">
                <input type="number" id="dd-vaste-totaalprijs" step="0.01" min="0"
                  value="${b.vaste_totaalprijs != null ? b.vaste_totaalprijs : p.totaal}"
                  placeholder="bedrag, Enter om op te slaan" ${b.vaste_totaalprijs != null ? '' : 'disabled'} />
              </span>
            </div>
            <div class="prijstabel-rij prijstabel-sub"><span>Incl. BTW (${p.btw_percentage}%)</span><span>${fmtEuro(p.btw_bedrag)}</span></div>
            <div class="prijstabel-rij"><span>Reeds betaald</span><span class="veld-met-wissen">${fmtEuro(p.betaald_bedrag)}${(b.betaling_transacties || []).length ? ' <button type="button" id="btn-laatste-betaling-verwijderen" class="linkbtn gevaar" title="Laatste betaling verwijderen">✕</button>' : ''}</span></div>
            <div class="prijstabel-rij prijstabel-saldo ${p.saldo_openstaand <= 0 ? 'voldaan' : ''}"><span>Openstaand saldo</span><span>${fmtEuro(p.saldo_openstaand)}</span></div>
          </div>
          <form id="form-nieuwe-betaling" class="grid-2">
            <label>Bedrag (€)<input type="number" id="np-betaling-bedrag" step="0.01" min="0.01" placeholder="bedrag, Enter om op te slaan" /></label>
            <label>Opmerking<input type="text" id="np-betaling-opmerking" placeholder="optioneel, bv. 'overschrijving'" /></label>
          </form>
          ${p.saldo_openstaand > 0.01
            ? `<button type="button" id="btn-betaling-volledig" class="secundair">✓ Betaald (${fmtEuro(p.saldo_openstaand)})</button>`
            : ''}
          <div class="betaling-log">${betalingLogHtml}</div>
          <p id="betaling-fout" class="uitleg" style="color:#c0392b"></p>
          <div class="ef-blok">
            <button type="button" class="linkbtn btn-ef" data-boeking-id="${b.id}" data-soort="factuur">🧾 Factuur (EenvoudigFactureren)</button>
            <button type="button" class="linkbtn btn-ef" data-boeking-id="${b.id}" data-soort="betaalverzoek">💳 Betaalverzoek aanmaken</button>
            <button type="button" class="linkbtn btn-ef" data-boeking-id="${b.id}" data-soort="offerte">📄 Offerte aanmaken</button>
            ${b.eenvoudigfactureren_laatste_url ? `<a href="${b.eenvoudigfactureren_laatste_url}" target="_blank" rel="noopener" class="uitleg">Laatst aangemaakte document ↗</a>` : ''}
            ${b.laatste_gestructureerde_mededeling ? `<p class="uitleg" title="Automatisch gegenereerd bij het laatste betaalverzoek — mod97, zie utils/eenvoudigFactureren.js">Mededeling: <strong>${b.laatste_gestructureerde_mededeling}</strong></p>` : ''}
            <p id="ef-resultaat" class="melding" hidden></p>
          </div>
        </div>
      </div>
    </div>

    <details class="paneel" id="details-locatie-transport" ${(toonBevestigBalk || geopendeSecties.includes('details-locatie-transport')) ? 'open' : ''}>
      <summary>Locatie &amp; transportkost${toonBevestigBalk ? '<span class="details-badge">bevestiging nodig</span>' : ''}</summary>
      <div class="paneel-inhoud">
        ${mapsUrl ? `<div class="detail-rij"><span></span><span><a href="${mapsUrl}" target="_blank" rel="noopener">Bekijk op Google Maps ↗</a></span></div>` : ''}
        <form id="form-locatie" class="grid-2">
          <label>Afstand tot Overmere (km)<input type="number" id="dd-afstand-km" step="0.1" min="0" value="${b.afstand_km != null ? b.afstand_km : ''}" placeholder="automatisch of manueel" /></label>
        </form>
        <button type="button" id="btn-herbereken-afstand" class="secundair">↻ Afstand herberekenen via Google Maps</button>
        <p id="herbereken-afstand-status" class="uitleg" style="margin-top:0.3rem"></p>
        <p class="uitleg">De afstand wordt automatisch berekend (eerste 10km gratis, dan € 0,50/km x4 voor levering + ophaling). Dit gebeurt automatisch; hieronder enkel bevestigen of manueel bijsturen indien nodig.</p>
        ${toonBevestigBalk ? `
          <div class="bevestig-balk">
            <span>Voorgestelde transportkost o.b.v. ${b.afstand_km} km: <strong>${fmtEuro(voorgesteldeTransportkost)}</strong></span>
            <button type="button" id="btn-bevestig-transportkost" class="secundair">✓ Bevestig transportkost</button>
          </div>
        ` : ''}
        <div class="prijstabel-rij" style="max-width:320px">
          <span>Transportkost</span>
          <span class="veld-met-wissen">
            <input type="number" id="dd-transportkost" step="0.01" min="0" value="${b.transportkost != null ? b.transportkost : ''}" placeholder="0.00" />
            <button type="button" id="btn-transportkost-wissen" class="linkbtn gevaar" title="Transportkost wissen">✕</button>
          </span>
        </div>
      </div>
    </details>

    <details class="paneel" id="details-fotos" ${geopendeSecties.includes('details-fotos') ? 'open' : ''}>
      <summary>Foto's${(b.fotos || []).length ? ` <span class="details-badge details-badge-neutraal">${b.fotos.length}</span>` : ''}</summary>
      <div class="paneel-inhoud">
        ${fotosHtml || '<p class="leeg-bericht">Nog geen foto\'s — die verschijnen hier automatisch zodra de chauffeur er één neemt in de crew-app.</p>'}
      </div>
    </details>

    <details class="paneel" id="details-ondertekend-document" ${geopendeSecties.includes('details-ondertekend-document') ? 'open' : ''}>
      <summary>Ondertekend document</summary>
      <div class="paneel-inhoud">
        ${(b.levering && b.levering.plaatsing_bevestigd && b.levering.plaatsing_handtekening) ? `
          <p class="uitleg" style="margin-top:0">Adresgegevens, betaalstatus, de plaatsingschecklist, de handtekening van de klant en de huurvoorwaarden, samengebundeld in één document.</p>
          <a class="linkbtn" href="/api/boekingen/${b.id}/ondertekend-document.pdf" target="_blank" rel="noopener">📄 Document bekijken/downloaden</a>
          <button type="button" id="btn-ondertekend-versturen" class="linkbtn" ${b.klant_email ? '' : 'disabled title="Deze klant heeft geen e-mailadres bekend"'}>✉️ Versturen naar klant</button>
          <p id="ondertekend-versturen-resultaat" class="melding" hidden></p>
        ` : '<p class="leeg-bericht">Nog niet ondertekend door de klant — dit document verschijnt hier automatisch zodra de plaatsing bevestigd is in de leveringen-app.</p>'}
      </div>
    </details>

    <details class="paneel" id="details-communicatie" ${geopendeSecties.includes('details-communicatie') ? 'open' : ''}>
      <summary>Communicatie</summary>
      <div class="paneel-inhoud">
        <div class="dossier-snelknoppen">${dossierSnelknopHtml('informatie_verzenden', 'ℹ️ Informatie verzenden', b)}</div>
        <p class="uitleg" style="margin:0 0 0.6rem;">Stuurt een e-mail met links naar het logboek en de certificaten van alle producten in deze boeking.</p>
        <div class="template-verstuur-blok">
          <select id="template-select">${mailTemplateOptiesHtml()}</select>
          <button type="button" id="btn-template-versturen" class="linkbtn" data-boeking-id="${b.id}">📧 Template versturen</button>
          <p id="template-versturen-resultaat" class="melding" hidden></p>
        </div>
        <form id="form-communicatie" class="grid-2">
          <label>Type
            <select id="cm-type">
              <option value="email">E-mail</option>
              <option value="telefoon">Telefoon</option>
              <option value="sms">SMS</option>
              <option value="notitie">Notitie</option>
            </select>
          </label>
          <label>Richting
            <select id="cm-richting">
              <option value="uitgaand">Uitgaand</option>
              <option value="inkomend">Inkomend</option>
              <option value="intern">Intern</option>
            </select>
          </label>
          <label>Onderwerp<input type="text" id="cm-onderwerp" placeholder="bv. Bevestigingsmail" /></label>
          <label>Inhoud/notitie<input type="text" id="cm-inhoud" placeholder="korte samenvatting" /></label>
          <button type="submit">+ Toevoegen aan log</button>
        </form>
        <div class="communicatie-lijst">${communicatieHtml}</div>
      </div>
    </details>

    <details class="paneel" id="details-historiek" ${geopendeSecties.includes('details-historiek') ? 'open' : ''}>
      <summary>Historiek</summary>
      <div class="paneel-inhoud">
        ${historiekHtml || '<p class="leeg-bericht">Geen historiek</p>'}
      </div>
    </details>

    <div class="paneel gevaar-zone">
      <button type="button" id="btn-boeking-verwijderen" class="linkbtn gevaar">🗑 Boeking volledig verwijderen</button>
    </div>
  `;

  bouwTijdstipOpties(document.getElementById('kg-tijdstip-levering'), b.voorkeur_tijdstip_levering || undefined);
  bouwTijdstipOpties(document.getElementById('kg-tijdstip-afhaling'), b.voorkeur_tijdstip_afhaling || undefined);

  document.getElementById('btn-naar-klantfiche').addEventListener('click', () => openKlantDetail(b.klant_id));

  document.getElementById('btn-periode-naar-planning').addEventListener('click', () => planningGaNaarPlanningVoorDag(b.gewenste_datum_start));
  const btnPeriodeNaarPlanningAfhaling = document.getElementById('btn-periode-naar-planning-afhaling');
  if (btnPeriodeNaarPlanningAfhaling) {
    btnPeriodeNaarPlanningAfhaling.addEventListener('click', () => planningGaNaarPlanningVoorDag(b.gewenste_datum_einde));
  }

  // Manuele "zeker afhalen"-vlag — los van de automatische berekening o.b.v.
  // voorraad, verschijnt met hetzelfde ⏰-icoontje zodra deze aanstaat (zie
  // routes/dashboard.js -> PUT /:boekingId/moet-zeker-afhalen).
  document.getElementById('dd-moet-zeker-afhalen').addEventListener('change', async (e) => {
    const checkbox = e.target;
    try {
      await api(`/api/dashboard/${b.id}/moet-zeker-afhalen`, {
        method: 'PUT',
        body: JSON.stringify({ waarde: checkbox.checked }),
      });
      toonToast(checkbox.checked ? '⏰ Zeker afhalen: aangezet' : 'Zeker afhalen: uitgezet');
    } catch (err) {
      checkbox.checked = !checkbox.checked;
      alert(err.message);
    }
  });

  // Afwijkende leverdatum/afhaaldatum (⚡, zie routes/dashboard.js ->
  // PUT /:boekingId/afwijkende-datum) — laat de dag waarop de ploeg effectief
  // rijdt afwijken van de huurperiode hierboven, zonder de prijs/factuur aan
  // te raken. Opslaan zodra een dag in de kalender-popover gekozen wordt, of
  // via de wis-knop (datum weer op null, enkel zichtbaar zolang de afwijking
  // actief staat) — dossier telkens herladen zodat de wis-knop/badges/waarde
  // meteen kloppen.
  async function slaAfwijkendeDatumOp(type, datum) {
    try {
      await api(`/api/dashboard/${b.id}/afwijkende-datum`, {
        method: 'PUT',
        body: JSON.stringify({ type, datum }),
      });
      toonToast(datum ? '⚡ Afwijkende datum opgeslagen' : 'Afwijking opgeheven');
      openDetail(b.id);
    } catch (err) {
      alert(err.message);
    }
  }
  // Eigen kalender-popover i.p.v. de native <input type="date"> (op vraag van
  // Jonas: die toonde mm/dd/jjjj i.p.v. dag/maand/jaar — browserafhankelijk en
  // niet via de pagina zelf bij te sturen — en opende altijd op de huidige
  // maand i.p.v. meteen op de maand van de huurperiode, dus veel scrollen bij
  // een afwijking verder in de toekomst). Hergebruikt dezelfde kalenderwidget
  // en dag/maand/jaar-opmaak (fmtDatum) als de rest van het scherm.
  function koppelAfwijkendeDatumKalender(type, veldPrefix, huurperiodeDatum, bestaandeWaarde) {
    const knop = document.getElementById(`${veldPrefix}-knop`);
    const popoverEl = document.getElementById(`${veldPrefix}-kalender`);
    if (!knop || !popoverEl) return;
    const widget = maakKalenderWidget({
      container: popoverEl,
      // initieleStart bepaalt bij het aanmaken meteen de getoonde maand (zie
      // hieronder) — de daaropvolgende stelIn() corrigeert de selectie zelf
      // (leeg, of de echt bestaande waarde) zonder de maand te laten
      // terugspringen, zie de uitleg bij maakKalenderWidget/stelIn.
      initieleStart: bestaandeWaarde || huurperiodeDatum,
      altijdEnkeleDag: true,
      altijdEnkeleDagLabelTekst: (dag) => (dag ? `Gekozen: ${fmtDatum(dag)}` : 'Kies een datum.'),
      opWijziging: (dag) => {
        if (!dag) return; // zelfde dag opnieuw aangeklikt -> niets doen, "Afwijking opheffen" doet dat expliciet
        popoverEl.hidden = true;
        slaAfwijkendeDatumOp(type, dag);
      },
    });
    widget.stelIn(bestaandeWaarde || null, bestaandeWaarde || null);

    knop.addEventListener('click', (e) => {
      e.stopPropagation();
      const wordtGeopend = popoverEl.hidden;
      // Andere open kalender-popovers in dit dossier eerst sluiten.
      document.querySelectorAll('.kalender-popover').forEach((el) => { el.hidden = true; });
      popoverEl.hidden = !wordtGeopend;
    });
    popoverEl.addEventListener('click', (e) => e.stopPropagation());
  }
  koppelAfwijkendeDatumKalender(
    'levering', 'dd-leverdatum-afwijkend', b.gewenste_datum_start,
    (b.levering && b.levering.leverdatum_afwijkend && b.levering.leveringstijd) ? new Date(b.levering.leveringstijd).toISOString().slice(0, 10) : null
  );
  koppelAfwijkendeDatumKalender(
    'afhaling', 'dd-afhaaldatum-afwijkend', b.gewenste_datum_einde,
    (b.levering && b.levering.afhaaldatum_afwijkend && b.levering.afhaaltijd) ? new Date(b.levering.afhaaltijd).toISOString().slice(0, 10) : null
  );
  const btnLeverdatumWissen = document.getElementById('btn-leverdatum-afwijkend-wissen');
  if (btnLeverdatumWissen) btnLeverdatumWissen.addEventListener('click', () => slaAfwijkendeDatumOp('levering', null));
  const btnAfhaaldatumWissen = document.getElementById('btn-afhaaldatum-afwijkend-wissen');
  if (btnAfhaaldatumWissen) btnAfhaaldatumWissen.addEventListener('click', () => slaAfwijkendeDatumOp('afhaling', null));

  document.getElementById('btn-klantgegevens-bewerken').addEventListener('click', () => {
    document.getElementById('klantgegevens-weergave').hidden = true;
    document.getElementById('form-klantgegevens-bewerken').hidden = false;
  });
  document.getElementById('btn-klantgegevens-annuleren').addEventListener('click', () => {
    document.getElementById('klantgegevens-weergave').hidden = false;
    document.getElementById('form-klantgegevens-bewerken').hidden = true;
  });
  document.getElementById('kg-adres-idem-klant').addEventListener('change', (e) => {
    document.getElementById('kg-veld-leveringsadres').hidden = e.target.checked;
  });

  document.getElementById('form-klantgegevens-bewerken').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('klantgegevens-fout');
    elFout.textContent = '';
    try {
      // Straat/postcode/gemeente herbouwen tot één adresstring (zoals overal
      // elders in de app opgeslagen/getoond) — enkel wanneer minstens één van
      // de 3 velden is ingevuld; anders blijft dit null, dus "leeg = adres van
      // de klant" (zie ontleedAdresVoorFormulier hierboven).
      const kgAdresIdemKlant = document.getElementById('kg-adres-idem-klant').checked;
      const kgStraat = document.getElementById('kg-straat').value.trim();
      const kgPostcode = document.getElementById('kg-postcode').value.trim();
      const kgGemeente = document.getElementById('kg-gemeente').value.trim();
      const kgLeveringsadres = kgAdresIdemKlant
        ? null
        : (kgStraat || kgPostcode || kgGemeente)
          ? [kgStraat, [kgPostcode, kgGemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ')
          : null;
      await Promise.all([
        api(`/api/klanten/${b.klant_id}`, {
          method: 'PUT',
          body: JSON.stringify({
            naam: document.getElementById('kg-naam').value.trim() || null,
            telefoon: document.getElementById('kg-telefoon').value.trim() || null,
            email: document.getElementById('kg-email').value.trim() || null,
          }),
        }),
        api(`/api/boekingen/${boekingId}`, {
          method: 'PUT',
          body: JSON.stringify({
            leveringswijze: document.getElementById('kg-leveringswijze').value,
            leveringsadres: kgLeveringsadres,
            type_ondergrond: document.getElementById('kg-ondergrond').value.trim() || null,
            toegankelijkheid: document.getElementById('kg-toegankelijkheid').value.trim() || null,
            voorkeur_tijdstip_levering: document.getElementById('kg-tijdstip-levering').value || null,
            voorkeur_tijdstip_afhaling: document.getElementById('kg-tijdstip-afhaling').value || null,
            speciaal_verzoek: document.getElementById('kg-speciaal-verzoek').checked,
            speciaal_verzoek_notitie: document.getElementById('kg-speciaal-verzoek-notitie').value.trim() || null,
          }),
        }),
      ]);
      openDetail(boekingId);
      laadBoekingenOverzicht();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });

  document.getElementById('btn-boeking-verwijderen').addEventListener('click', async () => {
    const bevestiging = confirm(
      `Boeking van ${b.klant_naam} (${fmtDatum(b.gewenste_datum_start)}) volledig en onherroepelijk verwijderen?\n\nDit verwijdert ook alle betalingen, communicatie en historiek van deze boeking.`
    );
    if (!bevestiging) return;
    try {
      await api(`/api/boekingen/${boekingId}`, { method: 'DELETE' });
      laadAanvragen();
      laadBoekingenOverzicht();
      wisselView(boekingDetailVorigeView);
    } catch (err) {
      alert(err.message);
    }
  });

  inhoud.querySelectorAll('.status-acties button').forEach((btn) => {
    btn.addEventListener('click', () => {
      let opmerking;
      if (btn.dataset.status === 'geweigerd') {
        opmerking = prompt('Reden van weigering (optioneel):') || '';
      }
      wijzigStatus(b.id, btn.dataset.status, opmerking);
    });
  });

  // De drie grote fase-knoppen bovenaan: een klik op een andere fase springt
  // meteen naar de eerste status van die fase (ook een stap overslaan/teruggaan
  // is toegelaten); een klik op de reeds actieve fase "deselecteert" ze weer,
  // terug naar de laatste status van de vorige fase. "Geweigerd" is een eigen
  // knop die altijd zichtbaar is, zowel om naartoe als vanaf te schakelen.
  inhoud.querySelectorAll('.status-stepper button[data-fase]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const faseAttr = btn.dataset.fase;
      if (faseAttr === 'geweigerd') {
        if (b.status === 'geweigerd') {
          wijzigStatus(b.id, 'nieuw');
        } else {
          const reden = prompt('Reden van weigering (optioneel):') || '';
          wijzigStatus(b.id, 'geweigerd', reden);
        }
        return;
      }
      const faseIndex = Number(faseAttr);
      const huidigeIndex = STATUS_FASEN.findIndex((f) => f.statussen.includes(b.status));
      if (faseIndex === huidigeIndex) {
        if (faseIndex === 0) return; // al de eerste fase, niets om naar terug te gaan
        const vorigeFase = STATUS_FASEN[faseIndex - 1];
        wijzigStatus(b.id, vorigeFase.statussen[vorigeFase.statussen.length - 1]);
      } else {
        wijzigStatus(b.id, STATUS_FASEN[faseIndex].statussen[0]);
      }
    });
  });

  document.getElementById('dd-facturatie-na-levering').addEventListener('change', async (e) => {
    await api(`/api/boekingen/${boekingId}`, {
      method: 'PUT',
      body: JSON.stringify({ facturatie_na_levering: e.target.checked }),
    });
    openDetail(boekingId);
    laadBoekingenOverzicht();
  });

  document.getElementById('btn-toeslag-opslaan').addEventListener('click', async () => {
    const toeslagKorting = document.getElementById('dd-toeslag-korting').value;
    const toeslagKortingType = document.getElementById('dd-toeslag-type').value;
    await api(`/api/boekingen/${boekingId}`, {
      method: 'PUT',
      body: JSON.stringify({
        toeslag_korting: toeslagKorting !== '' ? parseFloat(toeslagKorting) : null,
        toeslag_korting_type: toeslagKortingType,
      }),
    });
    openDetail(boekingId);
    laadBoekingenOverzicht();
  });

  // Vaste totaalprijs: een vinkje i.p.v. aparte opslaan/wissen-knoppen — aan
  // zetten maakt het bedragveld meteen bewerkbaar (vooringevuld met het
  // berekende totaal), uit zetten wist de vaste prijs meteen terug naar het
  // berekende totaal. Opslaan gebeurt met Enter of door het veld te verlaten
  // (zelfde "Enter om op te slaan"-gevoel als de andere velden hier).
  const vasteTotaalprijsVeld = document.getElementById('dd-vaste-totaalprijs');
  document.getElementById('dd-vaste-totaalprijs-aan').addEventListener('change', async (e) => {
    if (e.target.checked) {
      vasteTotaalprijsVeld.disabled = false;
      vasteTotaalprijsVeld.focus();
      vasteTotaalprijsVeld.select();
    } else {
      vasteTotaalprijsVeld.disabled = true;
      await api(`/api/boekingen/${boekingId}`, {
        method: 'PUT',
        body: JSON.stringify({ vaste_totaalprijs: null }),
      });
      openDetail(boekingId);
      laadBoekingenOverzicht();
    }
  });
  const slaVasteTotaalprijsOp = async () => {
    const waarde = vasteTotaalprijsVeld.value;
    if (waarde === '') return;
    await api(`/api/boekingen/${boekingId}`, {
      method: 'PUT',
      body: JSON.stringify({ vaste_totaalprijs: parseFloat(waarde) }),
    });
    openDetail(boekingId);
    laadBoekingenOverzicht();
  };
  vasteTotaalprijsVeld.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    slaVasteTotaalprijsOp();
  });
  vasteTotaalprijsVeld.addEventListener('blur', () => {
    // Enkel opslaan bij het verlaten van het veld als het vinkje aanstaat
    // (anders zou een per ongeluk focuste, uitgeschakelde invoer alsnog
    // proberen op te slaan) én de waarde effectief gewijzigd is.
    if (!vasteTotaalprijsVeld.disabled && vasteTotaalprijsVeld.value !== String(b.vaste_totaalprijs != null ? b.vaste_totaalprijs : '')) {
      slaVasteTotaalprijsOp();
    }
  });

  // Transportkost zit in het inklapbare "Locatie & transportkost"-blok — dit
  // gebeurt normaal automatisch, dus sla meteen op bij wijziging (net als afstand).
  document.getElementById('dd-transportkost').addEventListener('change', async (e) => {
    const transportkost = e.target.value;
    await api(`/api/boekingen/${boekingId}`, {
      method: 'PUT',
      body: JSON.stringify({ transportkost: transportkost !== '' ? parseFloat(transportkost) : null }),
    });
    openDetail(boekingId);
    laadBoekingenOverzicht();
  });

  document.getElementById('btn-transportkost-wissen').addEventListener('click', async () => {
    await api(`/api/boekingen/${boekingId}`, {
      method: 'PUT',
      body: JSON.stringify({ transportkost: null }),
    });
    openDetail(boekingId);
    laadBoekingenOverzicht();
  });

  const btnBevestigTransportkost = document.getElementById('btn-bevestig-transportkost');
  if (btnBevestigTransportkost) {
    btnBevestigTransportkost.addEventListener('click', async () => {
      await api(`/api/boekingen/${boekingId}`, {
        method: 'PUT',
        body: JSON.stringify({ transportkost: voorgesteldeTransportkost }),
      });
      openDetail(boekingId);
      laadBoekingenOverzicht();
    });
  }

  inhoud.querySelectorAll('.btn-betaling-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Deze betaling verwijderen?')) return;
      const elBetalingFout = document.getElementById('betaling-fout');
      if (elBetalingFout) elBetalingFout.textContent = '';
      try {
        await api(`/api/boekingen/${boekingId}/betaling/${btn.dataset.id}`, { method: 'DELETE' });
        openDetail(boekingId);
        laadBoekingenOverzicht();
      } catch (err) {
        // Zonder dit bleef een mislukte verwijdering (bv. netwerkfout, sessie
        // verlopen, of een onverwachte serverfout) onzichtbaar: de knop leek
        // dan simpelweg niets te doen. Toon de fout voortaan expliciet.
        if (elBetalingFout) elBetalingFout.textContent = 'Kon de betaling niet verwijderen: ' + err.message;
      }
    });
  });

  // Snelknop naast "Reeds betaald" zelf: verwijdert de LAATST geregistreerde
  // betaling (zonder dat Jonas hiervoor eerst naar de aparte historiek
  // hieronder moet scrollen/zoeken) — vooral bedoeld om een per ongeluk
  // geregistreerde/foutief ingegeven betaling meteen weer recht te zetten.
  // Bij twijfel over WELKE betaling dit precies is, toont de bevestiging
  // expliciet bedrag + datum (en opmerking indien aanwezig).
  const btnLaatsteBetalingVerwijderen = document.getElementById('btn-laatste-betaling-verwijderen');
  if (btnLaatsteBetalingVerwijderen) {
    btnLaatsteBetalingVerwijderen.addEventListener('click', async () => {
      const transacties = b.betaling_transacties || [];
      const laatste = transacties[transacties.length - 1];
      if (!laatste) return;
      const omschrijving = `${fmtEuro(laatste.bedrag)} ontvangen op ${fmtDatum(laatste.aangemaakt_op)}${laatste.opmerking ? ' (' + laatste.opmerking + ')' : ''}`;
      if (!confirm(`Laatste betaling verwijderen?

${omschrijving}`)) return;
      const elBetalingFout = document.getElementById('betaling-fout');
      if (elBetalingFout) elBetalingFout.textContent = '';
      try {
        await api(`/api/boekingen/${boekingId}/betaling/${laatste.id}`, { method: 'DELETE' });
        openDetail(boekingId);
        laadBoekingenOverzicht();
      } catch (err) {
        if (elBetalingFout) elBetalingFout.textContent = 'Kon de betaling niet verwijderen: ' + err.message;
      }
    });
  }

  document.getElementById('form-locatie').addEventListener('change', async (e) => {
    if (e.target.id !== 'dd-afstand-km') return;
    const afstand = e.target.value;
    await api(`/api/boekingen/${boekingId}`, {
      method: 'PUT',
      body: JSON.stringify({ afstand_km: afstand !== '' ? parseFloat(afstand) : null }),
    });
  });

  // Periode wijzigen (bv. telefonische correctie) — sla meteen op bij een klik
  // in de kalender, net als de afstand hierboven. De backend controleert of de
  // reeds toegevoegde producten nog wel beschikbaar zijn op de nieuwe datum(s).
  const origineleStart = b.gewenste_datum_start ? String(b.gewenste_datum_start).slice(0, 10) : null;
  const origineleEinde = b.gewenste_datum_einde ? String(b.gewenste_datum_einde).slice(0, 10) : null;
  // Elke klik in de kalender slaat meteen op (zie comment hierboven) — bij
  // een periode opbouwen met meerdere snelle kliks (bv. eerst 18 aanklikken,
  // dan bijsturen naar 19-20) loopt er dus voor elke tussenklik een eigen
  // PUT-aanroep. Zonder volgnummer kon een TRAGERE, oudere aanvraag (bv. voor
  // de eerst aangeklikte 18de) later binnenkomen dan de nieuwste, en zo een
  // foutmelding tonen die niet bij de uiteindelijk getoonde periode hoort —
  // precies wat Jonas meldde (foutmelding over 18/09 terwijl de kalender al
  // 19-20/09 toonde). Enkel de reactie op de LAATSTE klik nog verwerken.
  let periodeVerzoekVolgnummer = 0;
  const dossierPeriodeKalender = maakKalenderWidget({
    container: document.getElementById('kalender-dossier-periode'),
    initieleStart: origineleStart,
    initieleEinde: origineleEinde,
    toonDagBereikKnoppen: true,
    opWijziging: async (start, einde) => {
      const elFout = document.getElementById('periode-fout');
      elFout.textContent = '';
      const ditVerzoek = ++periodeVerzoekVolgnummer;
      try {
        await apiMetOverboekenRetry(
          `/api/boekingen/${boekingId}`,
          { method: 'PUT' },
          { gewenste_datum_start: start, gewenste_datum_einde: einde || start }
        );
        if (ditVerzoek !== periodeVerzoekVolgnummer) return; // ondertussen alweer een nieuwere klik gebeurd
        toonToast('Periode opgeslagen');
        openDetail(boekingId);
        laadBoekingenOverzicht();
      } catch (err) {
        if (ditVerzoek !== periodeVerzoekVolgnummer) return; // idem — deze reactie is niet meer de nieuwste
        elFout.textContent = err.message;
        dossierPeriodeKalender.stelIn(origineleStart, origineleEinde);
      }
    },
  });

  // Product toevoegen aan deze bestaande boeking (bv. telefonisch bijbesteld) —
  // via de productenkiezer (klik-om-toe-te-voegen, zie hieronder bij "PRODUCTENKIEZER").
  // Staat het product er al op en mag een aantal > 1 (zie AANTAL_CATEGORIEEN),
  // dan telt een nieuwe klik het gekozen aantal (zie het aantal-veld bij de rij
  // in de kiezer, standaard 1) erbij i.p.v. een dubbele regel te maken.
  async function dossierProductToevoegen(productId, aantal = 1, optieKeuzeId = null) {
    const elFout = document.getElementById('product-toevoegen-fout');
    elFout.textContent = '';
    const product = productenCache.find((p) => p.id === productId);
    if (!product) return;
    const gekozenOptie = bepaalOptieKeuze(product, optieKeuzeId);
    const gekozenOptieId = gekozenOptie ? gekozenOptie.id : null;
    const magAantal = (product.categorieen || []).some((c) => AANTAL_CATEGORIEEN.includes(c));
    const toeTeVoegenAantal = magAantal ? aantal : 1;
    // Zelfde product MET dezelfde optie telt op (zie voegProductRijToe) — een
    // andere optie voor hetzelfde product komt op een eigen regel.
    const bestaandeRegel = b.producten.find((p) => p.product_id === productId && (p.optie_keuze_id || null) === gekozenOptieId);
    try {
      if (bestaandeRegel) {
        if (!magAantal) {
          toonToast(`${product.naam} staat al op deze boeking`);
          return;
        }
        // Een expliciet ingevuld aantal (>1) is het bedoelde EINDAANTAL voor
        // deze regel, geen optelling bovenop wat er al stond -- enkel een
        // "kale" klik (aantal nog op de standaardwaarde 1) telt +1 bij het
        // bestaande aantal op, als snelle manier om een regel met telkens 1
        // te laten groeien.
        const nieuwAantal = toeTeVoegenAantal > 1 ? toeTeVoegenAantal : bestaandeRegel.aantal + toeTeVoegenAantal;
        await apiMetOverboekenRetry(
          `/api/boekingen/${boekingId}/producten/${bestaandeRegel.id}`,
          { method: 'PUT' },
          { aantal: nieuwAantal }
        );
      } else {
        await apiMetOverboekenRetry(
          `/api/boekingen/${boekingId}/producten`,
          { method: 'POST' },
          { product_id: productId, aantal: toeTeVoegenAantal, optie_keuze_id: gekozenOptieId }
        );
      }
      openDetail(boekingId);
      laadBoekingenOverzicht();
    } catch (err) {
      elFout.textContent = `Kon product niet toevoegen: ${err.message}`;
    }
  }
  // Let op: GEEN exclBoekingId hier (bewust anders dan eerder) — deze boeking
  // zelf moet wél meetellen als "bezet", anders daalt het "(X vrij)"-cijfer
  // nooit wanneer je net een product aan DEZE boeking toevoegt (gemeld door
  // Jonas: het product bleef altijd "beschikbaar" staan in de kiezer, ook na
  // selectie, omdat de boeking zelf volledig buiten de telling viel).
  ververProductenKiezer('dp-productenkiezer', b.gewenste_datum_start, b.gewenste_datum_einde, null, dossierProductToevoegen, false);
  // Conflict-info in de banner bovenaan het dossier: klik op de botsende
  // klant/locatie springt rechtstreeks naar DAT andere dossier (zie
  // bouwConflictInfoHtml hierboven, gedeeld met de Aanvragen-inbox-badge).
  inhoud.querySelectorAll('.conflict-link').forEach((link) => {
    link.addEventListener('click', (e) => { e.stopPropagation(); openDetail(link.dataset.boekingId); });
  });
  inhoud.querySelectorAll('.btn-product-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Dit product uit de boeking verwijderen?')) return;
      try {
        await api(`/api/boekingen/${boekingId}/producten/${btn.dataset.id}`, { method: 'DELETE' });
        toonToast('Product verwijderd');
        await openDetail(boekingId);
        laadBoekingenOverzicht();
      } catch (err) {
        // Zonder dit zou een mislukte verwijdering (bv. even geen verbinding)
        // stilzwijgend niets doen: het product blijft staan én het totaal
        // klopt dan nog steeds, maar zonder duidelijke melding lijkt dat een
        // bug ("ik heb het gewist maar het bedrag past niet aan").
        document.getElementById('product-toevoegen-fout').textContent = `Kon product niet verwijderen: ${err.message}`;
      }
    });
  });
  inhoud.querySelectorAll('.btn-stuur-certificaat').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!b.klant_email) return alert('Deze klant heeft geen e-mailadres gekend — voeg dat eerst toe bij de klant.');
      if (!confirm(`Certificaat versturen naar ${b.klant_email}?`)) return;
      try {
        await api(`/api/producten/${btn.dataset.productId}/certificaat/verstuur`, {
          method: 'POST',
          body: JSON.stringify({ email: b.klant_email }),
        });
        toonToast('Certificaat verstuurd naar ' + b.klant_email);
      } catch (err) {
        alert(err.message);
      }
    });
  });

  // Prijs per productregel: automatisch voorgesteld o.b.v. dagprijs/weekendprijs
  // en het aantal dagen, maar hier altijd manueel bij te sturen. De server slaat
  // altijd de prijs PER STUK op (boeking_producten.prijs) — bij aantal 1 is dat
  // meteen ook het totaal.
  async function slaProductEenheidsprijsOp(regelId, eenheidsprijs) {
    try {
      await api(`/api/boekingen/${boekingId}/producten/${regelId}`, {
        method: 'PUT',
        body: JSON.stringify({ prijs: eenheidsprijs }),
      });
      toonToast('Prijs opgeslagen');
      await openDetail(boekingId);
      laadBoekingenOverzicht();
    } catch (err) {
      document.getElementById('product-toevoegen-fout').textContent = `Kon prijs niet opslaan: ${err.message}`;
    }
  }

  // Het veld toont/bewerkt altijd het TOTAAL voor de regel (zie opmerking
  // hierboven) — bij het opslaan rekenen we terug naar de stuksprijs die de
  // server effectief bijhoudt (totaal / aantal; bij aantal 1 blijft dat
  // gewoon hetzelfde bedrag).
  // FIX (Jonas: "plots zet hij daar getallen die totaal niet kloppen met wat
  // ik ingeef"): het aantal waarmee hier terug naar de stuksprijs gerekend
  // werd, was het aantal zoals het stond toen DEZE pagina werd opgebouwd
  // (vastgezet in een closure-variabele bij het aanmaken van de listener) —
  // niet noodzakelijk meer het aantal dat je ziet staan op het moment dat je
  // de prijs wijzigt. Sinds het aantal-veld (hieronder) nu ook vlak naast dit
  // prijsveld in dezelfde rij staat, is het net heel verleidelijk om eerst
  // het aantal en meteen daarna de prijs aan te passen zonder te wachten tot
  // de pagina na het aantal herladen is — met zo'n verouderd aantal gaf dat
  // een volledig verkeerde stuksprijs, die bij de volgende herlading (met het
  // intussen wél bijgewerkte aantal) tot een totaal leidde dat nergens meer
  // op leek. Nu wordt het aantal-veld van dezelfde regel altijd LIVE
  // afgelezen op het moment zelf, i.p.v. een verouderde momentopname.
  inhoud.querySelectorAll('.product-prijs-invoer').forEach((el) => {
    el.addEventListener('change', () => {
      const rij = el.closest('.prijstabel-productregel');
      const aantalVeld = rij ? rij.querySelector('.product-aantal-invoer') : null;
      const aantal = aantalVeld ? (parseInt(aantalVeld.value, 10) || 1) : (Number(el.dataset.aantal) || 1);
      const totaal = el.value !== '' ? parseFloat(el.value) : 0;
      slaProductEenheidsprijsOp(el.dataset.id, totaal / aantal);
    });
  });

  // "↺ Automatisch" bij een vergrendelde (🔒 prijs_handmatig) regel: terug
  // naar de gewone dagprijs/weekendprijs-formule voor de huidige periode, en
  // deze regel weer meenemen bij een volgende periodewijziging (zie
  // reset_automatisch, zelfde route als slaProductEenheidsprijsOp hierboven).
  inhoud.querySelectorAll('.btn-prijs-automatisch').forEach((el) => {
    el.addEventListener('click', async () => {
      try {
        await api(`/api/boekingen/${boekingId}/producten/${el.dataset.id}`, {
          method: 'PUT',
          body: JSON.stringify({ reset_automatisch: true }),
        });
        toonToast('Prijs terug op automatisch gezet');
        await openDetail(boekingId);
        laadBoekingenOverzicht();
      } catch (err) {
        document.getElementById('product-toevoegen-fout').textContent = `Kon niet terugzetten: ${err.message}`;
      }
    });
  });

  // Aantal per productregel (enkel bij Feestmaterialen/Servies/Bestek, zie
  // AANTAL_CATEGORIEEN) — ook ná het toevoegen nog manueel bij te sturen.
  // Gebruikt apiMetOverboekenRetry (zelfde als dossierProductToevoegen
  // hierboven): als het nieuwe aantal niet meer past, krijgt Jonas hier nu
  // ook de "Toch doorzetten?"-bevestiging i.p.v. enkel een foutmelding zonder
  // enige manier om dit te overrulen.
  inhoud.querySelectorAll('.product-aantal-invoer').forEach((el) => {
    el.addEventListener('change', async () => {
      const nieuwAantal = parseInt(el.value, 10) || 1;
      try {
        await apiMetOverboekenRetry(
          `/api/boekingen/${boekingId}/producten/${el.dataset.id}`,
          { method: 'PUT' },
          { aantal: nieuwAantal }
        );
        toonToast('Aantal opgeslagen');
        await openDetail(boekingId);
        laadBoekingenOverzicht();
      } catch (err) {
        document.getElementById('product-toevoegen-fout').textContent = `Kon aantal niet opslaan: ${err.message}`;
      }
    });
  });

  document.getElementById('btn-herbereken-afstand').addEventListener('click', async (e) => {
    const btn = e.target;
    const elStatus = document.getElementById('herbereken-afstand-status');
    btn.disabled = true;
    elStatus.textContent = 'Bezig met berekenen via Google Maps...';
    try {
      await api(`/api/boekingen/${boekingId}/herbereken-afstand`, { method: 'POST' });
      openDetail(boekingId);
      laadBoekingenOverzicht();
    } catch (err) {
      elStatus.textContent = err.message;
      btn.disabled = false;
    }
  });

  document.getElementById('form-nieuwe-betaling').addEventListener('submit', (e) => e.preventDefault());
  document.getElementById('np-betaling-bedrag').addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const bedrag = parseFloat(e.target.value);
    if (!bedrag || bedrag <= 0) return;
    const opmerking = document.getElementById('np-betaling-opmerking').value.trim();
    const elBetalingFout = document.getElementById('betaling-fout');
    if (elBetalingFout) elBetalingFout.textContent = '';
    try {
      await api(`/api/boekingen/${boekingId}/betaling`, {
        method: 'POST',
        body: JSON.stringify({ bedrag, opmerking: opmerking || null }),
      });
      openDetail(boekingId);
      laadBoekingenOverzicht();
    } catch (err) {
      if (elBetalingFout) elBetalingFout.textContent = 'Kon de betaling niet registreren: ' + err.message;
    }
  });

  // Snelknop "✓ Betaald": in de meeste gevallen wordt gewoon het volledige
  // openstaand saldo in één keer betaald — dan hoeft Jonas dat bedrag niet
  // eerst zelf te berekenen/overtypen in het veld hierboven. Het "nieuwe
  // betaling"-veld blijft daarnaast gewoon bestaan voor een deelbetaling.
  const btnBetalingVolledig = document.getElementById('btn-betaling-volledig');
  if (btnBetalingVolledig) {
    btnBetalingVolledig.addEventListener('click', async () => {
      const elBetalingFout = document.getElementById('betaling-fout');
      if (elBetalingFout) elBetalingFout.textContent = '';
      try {
        await api(`/api/boekingen/${boekingId}/betaling`, {
          method: 'POST',
          body: JSON.stringify({ bedrag: p.saldo_openstaand, opmerking: 'Volledig betaald' }),
        });
        openDetail(boekingId);
        laadBoekingenOverzicht();
      } catch (err) {
        if (elBetalingFout) elBetalingFout.textContent = 'Kon de betaling niet registreren: ' + err.message;
      }
    });
  }

  document.getElementById('form-notities').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/boekingen/${boekingId}`, {
      method: 'PUT',
      body: JSON.stringify({ notities: document.getElementById('dd-notities').value }),
    });
    openDetail(boekingId);
  });

  const EF_LABEL = { factuur: 'Factuur', betaalverzoek: 'Betaalverzoek', offerte: 'Offerte' };
  document.querySelectorAll('.btn-ef').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const resultaat = document.getElementById('ef-resultaat');
      const soort = btn.dataset.soort;
      if (!confirm(`${EF_LABEL[soort] || 'Document'} aanmaken in EenvoudigFactureren voor deze boeking?`)) return;
      resultaat.hidden = true;
      btn.disabled = true;
      const oorspronkelijk = btn.textContent;
      btn.textContent = 'Bezig...';
      try {
        const data = await api(`/api/boekingen/${btn.dataset.boekingId}/eenvoudigfactureren`, {
          method: 'POST',
          body: JSON.stringify({ soort }),
        });
        resultaat.hidden = false;
        resultaat.className = 'melding ok';
        resultaat.innerHTML = (data.viaFallback
          ? `${EF_LABEL[soort] || 'Document'}-eindpunt niet gevonden bij EenvoudigFactureren — in plaats daarvan een factuur aangemaakt. `
          : '✓ Aangemaakt. ')
          + (data.url ? `<a href="${data.url}" target="_blank" rel="noopener">Openen ↗</a>` : '');
        // Meteen zelf in een nieuw tabblad openen — Jonas moet daarvoor niet
        // ook nog eens apart op de link hierboven klikken. Lukt dat niet (bv.
        // pop-upblokkering), dan blijft die link hierboven gewoon staan als terugval.
        if (data.url) window.open(data.url, '_blank', 'noopener');
        openDetail(boekingId);
      } catch (err) {
        resultaat.hidden = false;
        resultaat.className = 'melding fout';
        resultaat.textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = oorspronkelijk;
      }
    });
  });

  document.getElementById('btn-template-versturen').addEventListener('click', () => {
    const templateId = document.getElementById('template-select').value;
    if (!templateId) return;
    openTemplateVoorvertoning(boekingId, templateId);
  });

  const btnOndertekendVersturen = document.getElementById('btn-ondertekend-versturen');
  if (btnOndertekendVersturen) {
    btnOndertekendVersturen.addEventListener('click', async () => {
      const resultaatEl = document.getElementById('ondertekend-versturen-resultaat');
      btnOndertekendVersturen.disabled = true;
      try {
        await api(`/api/boekingen/${boekingId}/verstuur-ondertekend-document`, { method: 'POST' });
        toonToast('Document verstuurd naar de klant');
        openDetail(boekingId);
      } catch (err) {
        resultaatEl.hidden = false;
        resultaatEl.textContent = err.message;
        btnOndertekendVersturen.disabled = false;
      }
    });
  }

  // De 4 vaste sneltoetsen bovenaan het dossier (zie dossierSnelknopHtml) —
  // elke rol wijst naar precies één template (afgedwongen in de databank).
  document.querySelectorAll('.dossier-snelknop-mail').forEach((btn) => {
    btn.addEventListener('click', () => {
      const template = MAIL_TEMPLATES.find((t) => t.rol === btn.dataset.rol);
      if (!template) return; // knop staat sowieso disabled zonder template
      openTemplateVoorvertoning(boekingId, template.id, btn.dataset.rol === 'weigering');
    });
  });

  document.getElementById('form-communicatie').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/boekingen/${boekingId}/communicatie`, {
      method: 'POST',
      body: JSON.stringify({
        type: document.getElementById('cm-type').value,
        richting: document.getElementById('cm-richting').value,
        onderwerp: document.getElementById('cm-onderwerp').value.trim() || null,
        inhoud: document.getElementById('cm-inhoud').value.trim() || null,
      }),
    });
    openDetail(boekingId);
  });

  // Enkel effectief naar het dossier omschakelen als dit een echte navigatie
  // was (zie de uitleg bovenaan deze functie) — anders zou een trage
  // ververs-aanroep na een opslag Jonas terug het dossier kunnen intrekken
  // nadat hij ondertussen al naar een andere pagina was genavigeerd.
  if (navigeertNaarDetail) wisselView('boeking-detail');
}

// ============================================================
// NIEUWE BOEKING
// ============================================================
let productenCache = [];

async function laadProductenCache() {
  productenCache = await api('/api/producten');
}

// Klant zoeken
let zoekTimer = null;
document.getElementById('klant-zoek').addEventListener('input', (e) => {
  clearTimeout(zoekTimer);
  const term = e.target.value.trim();
  const resultaten = document.getElementById('klant-zoekresultaten');
  if (!term) { resultaten.innerHTML = ''; return; }
  zoekTimer = setTimeout(async () => {
    const klanten = await api(`/api/klanten?zoek=${encodeURIComponent(term)}`);
    resultaten.innerHTML = '';
    klanten.forEach((k) => {
      const div = document.createElement('div');
      div.className = 'resultaat';
      div.textContent = `${k.naam} — ${k.telefoon || k.email || ''}`;
      div.addEventListener('click', () => selecteerKlant(k));
      resultaten.appendChild(div);
    });
  }, 300);
});

function selecteerKlant(klant) {
  document.getElementById('klant-id').value = klant.id;
  const el = document.getElementById('klant-geselecteerd');
  el.hidden = false;
  el.textContent = `Geselecteerd: ${klant.naam}`;
  document.getElementById('klant-zoekresultaten').innerHTML = '';
  document.getElementById('klant-zoek').value = '';
  document.getElementById('nieuwe-klant-details').open = false;
}

// Plaatsingsadres: idem klant, of apart veld
document.getElementById('adres-idem-klant').addEventListener('change', (e) => {
  document.getElementById('veld-leveringsadres').hidden = e.target.checked;
});

// Productrijen — ingedeeld in secties (categorieën), en met live beschikbaarheid
const PRODUCT_CATEGORIE_VOLGORDE = ['Springkastelen', 'Attracties', 'Obstakelbanen', 'Feestmaterialen', 'Servies/Bestek/glazen'];
// Categorieën waar een aantal > 1 wél zin heeft (tafels, stoelen, glazen, ...) —
// bij Springkastelen/Attracties/Obstakelbanen kan een aanvraag maar 1 exemplaar
// van elk model kiezen, ook al staan er meerdere fysieke exemplaren in voorraad.
const AANTAL_CATEGORIEEN = ['Feestmaterialen', 'Servies/Bestek/glazen'];
// Speciale waarde voor de "+ Nieuwe categorie…" optie in de categorie-dropdowns.
const NIEUWE_CATEGORIE_WAARDE = '__nieuwe_categorie__';

// Alle categorieën: eerst de 5 vaste in hun vaste volgorde, daarna elke extra
// categorie die Jonas zelf heeft aangemaakt (via "+ Nieuwe categorie…"),
// alfabetisch. Zo krijgt een nieuwe categorie meteen overal haar eigen sectie
// i.p.v. onder "Overige" te belanden.
// Neemt optioneel een expliciete productenlijst i.p.v. de (mogelijk nog niet
// ververste) productenCache — belangrijk vlak na het aanmaken van een product
// in een gloednieuwe categorie, zodat die meteen in de juiste sectie verschijnt.
function alleCategorieen(bronProducten) {
  const bron = bronProducten || productenCache;
  const gevonden = new Set();
  bron.forEach((p) => (p.categorieen || []).forEach((c) => { if (c) gevonden.add(c); }));
  const extra = [...gevonden]
    .filter((c) => !PRODUCT_CATEGORIE_VOLGORDE.includes(c))
    .sort((a, b) => a.localeCompare(b, 'nl'));
  return [...PRODUCT_CATEGORIE_VOLGORDE, ...extra];
}

// Producten gegroepeerd per categorie (in de vaste volgorde + eigen categorieën, rest onder "Overige").
function productenPerCategorie() {
  const groepen = new Map();
  const categorieen = alleCategorieen();
  categorieen.forEach((c) => groepen.set(c, []));
  groepen.set('Overige', []);

  productenCache.forEach((p) => {
    const productCategorieen = p.categorieen || [];
    const gekozenCategorie = categorieen.find((c) => productCategorieen.includes(c)) || 'Overige';
    groepen.get(gekozenCategorie).push(p);
  });
  return groepen;
}

// Vaste lijst van de 5 échte categorieën, los van welke producten er op dit
// moment al in zitten — gebruikt bij het bewerken van een product, zodat je
// een product ook naar een (nu nog lege of verkeerd ingevulde) categorie kan
// verplaatsen.
function bouwCategorieKeuzeOpties(geselecteerdeCategorie) {
  const opties = alleCategorieen()
    .map((c) => `<option value="${c}" ${c === geselecteerdeCategorie ? 'selected' : ''}>${c}</option>`)
    .join('');
  return `${opties}<option value="${NIEUWE_CATEGORIE_WAARDE}">+ Nieuwe categorie…</option>`;
}

// Toont/verbergt het tekstveld voor een nieuwe categorienaam wanneer de
// "+ Nieuwe categorie…" optie gekozen wordt in een categorie-dropdown.
function koppelNieuweCategorieVeld(selectId, veldId) {
  const select = document.getElementById(selectId);
  const veld = document.getElementById(veldId);
  select.addEventListener('change', () => {
    veld.hidden = select.value !== NIEUWE_CATEGORIE_WAARDE;
    if (!veld.hidden) veld.querySelector('input').focus();
  });
}

// Geeft de effectieve categorienaam terug: de gekozen optie, of de ingevulde
// nieuwe naam als "+ Nieuwe categorie…" gekozen werd. Gooit een fout als die
// laatste leeg is.
function leesGekozenCategorie(selectId, nieuweNaamInputId) {
  const waarde = document.getElementById(selectId).value;
  if (waarde !== NIEUWE_CATEGORIE_WAARDE) return waarde;
  const nieuweNaam = document.getElementById(nieuweNaamInputId).value.trim();
  if (!nieuweNaam) throw new Error('Vul een naam in voor de nieuwe categorie.');
  return nieuweNaam;
}

// ============================================================
// PRODUCTENKIEZER (herbruikbare component) — accordion-stijl productenlijst
// met het werkelijk resterend aantal per product, in plaats van de vroegere
// categorie+model-dropdowns. Gebruikt zowel bij "Nieuwe boeking" als bij
// "Product toevoegen" in een bestaand dossier (zie openDetail hierboven).
// Jonas vroeg hierom na een screenshot van een ander systeem: sneller klikken
// i.p.v. 2 dropdowns per product, en meteen zien hoeveel er nog vrij zijn.
// Een (deels) bezet product blijft gewoon aanklikbaar — komt enkel onderaan
// in een apart "Reeds (deels) bezet"-blok terecht; een klik daarop loopt via
// dezelfde apiMetOverboekenRetry-bevestiging als de rest van de app.
// ============================================================

// Haalt voor ALLE producten tegelijk het werkelijk resterend aantal op voor
// de gekozen periode (zie POST /api/boekingen/beschikbaarheid-overzicht) —
// één aanroep i.p.v. één per product, belangrijk bij 100+ producten.
async function laadResterendeAantallen(datumStart, datumEinde, exclBoekingId) {
  if (!datumStart) return new Map();
  try {
    const { resultaten } = await api('/api/boekingen/beschikbaarheid-overzicht', {
      method: 'POST',
      body: JSON.stringify({
        gewenste_datum_start: datumStart,
        gewenste_datum_einde: datumEinde || datumStart,
        excl_boeking_id: exclBoekingId || undefined,
      }),
    });
    return new Map(resultaten.map((r) => [r.product_id, r]));
  } catch (_) {
    return new Map(); // bij twijfel: geen resterend-aantal tonen, blijft wel aanklikbaar
  }
}

function productenKiezerRijHtml(product, resterendInfo) {
  const resterend = resterendInfo ? resterendInfo.resterend : null;
  const bezet = resterend !== null && resterend <= 0;
  const resterendHtml = resterend === null
    ? ''
    : ` <span class="productenkiezer-resterend${bezet ? ' productenkiezer-resterend-bezet' : ''}">(${Math.max(resterend, 0)} vrij)</span>`;
  // Bij Feestmaterialen/Servies-Bestek (zie AANTAL_CATEGORIEEN) kan je meer dan
  // 1 stuk van hetzelfde product boeken (tafels, stoelen, glazen, ...) — daar
  // een aantal-veld bij zodat je bv. meteen 20 stoelen toevoegt i.p.v. 20 keer
  // te moeten klikken. Klikken op dit veld zelf telt niet als "toevoegen" (zie
  // koppelProductenKiezerKlikken hieronder).
  const magAantal = (product.categorieen || []).some((c) => AANTAL_CATEGORIEEN.includes(c));
  const aantalVeldHtml = magAantal
    ? `<input type="number" class="productenkiezer-aantal" min="1" value="1" title="Aantal om toe te voegen" />`
    : '';
  // Keuzelijst bij dit product (bv. "met/zonder zwembadje", zie migratie 055) —
  // standaard de keuze met standaard=true voorgeselecteerd, anders gewoon de
  // eerste. Klikken/wijzigen in deze dropdown mag zelf niet als "toevoegen"
  // tellen (zie koppelProductenKiezerKlikken), net als het aantal-veld hierboven.
  const opties = product.opties || [];
  const optieVeldHtml = opties.length
    ? `<select class="productenkiezer-optie" title="${product.optie_label || 'Optie'}">
        ${opties.map((o) => `<option value="${o.id}" data-meerkost="${o.meerkost}" ${o.standaard ? 'selected' : ''}>${o.naam}${Number(o.meerkost) ? ` (+${fmtEuro(o.meerkost)})` : ''}</option>`).join('')}
      </select>`
    : '';
  // data-resterend: het ruwe (mogelijk negatieve) cijfer bijgehouden op de rij
  // zelf, zodat werkProductenKiezerResterendBij() dit meteen client-side kan
  // bijstellen zodra Jonas een product aanklikt — zonder daarvoor een nieuwe
  // ronde naar de server te moeten doen (zie ook de uitleg daar).
  return `<div class="productenkiezer-rij${bezet ? ' productenkiezer-rij-bezet' : ''}" data-id="${product.id}" data-naam="${(product.naam || '').toLowerCase()}" data-resterend="${resterend === null ? '' : resterend}" title="${bezet ? 'Al (deels) bezet op deze periode — klik om toch (over) te boeken' : 'Klik om toe te voegen'}">
    <span class="productenkiezer-plus">+</span>
    <span class="productenkiezer-naam">${product.naam}</span>
    ${resterendHtml}
    ${optieVeldHtml}
    ${aantalVeldHtml}
    <span class="productenkiezer-prijs">${fmtEuro(product.prijs || 0)}</span>
  </div>`;
}

// Bouwt de volledige kiezer-inhoud: per categorie een uitklapbare lijst van de
// producten. Bij Nieuwe boeking (toonBezetBlok = true, standaard) komen de
// producten die op deze periode al (deels) bezet zijn apart, helemaal
// onderaan — handig daar om meteen te zien wat nog vrij is over het hele
// assortiment. Bij een bestaand dossier (toonBezetBlok = false) wil Jonas die
// aparte lijst niet zien — daar staat elk product gewoon in zijn eigen
// categorie, met het resterend aantal (en dus eventueel "0 vrij" in het rood)
// gewoon zichtbaar op de rij zelf, zonder apart "reeds bezet"-blok.
function bouwProductenKiezerHtml(resterendeKaart, toonBezetBlok = true) {
  const groepen = productenPerCategorie();
  let beschikbaarHtml = '';
  let bezetHtml = '';
  groepen.forEach((producten, categorie) => {
    if (!producten.length) return;
    const rijenHtml = [];
    producten.forEach((p) => {
      const info = resterendeKaart.get(p.id);
      const bezet = info && info.resterend <= 0;
      if (bezet && toonBezetBlok) {
        bezetHtml += productenKiezerRijHtml(p, info);
      } else {
        rijenHtml.push(productenKiezerRijHtml(p, info));
      }
    });
    if (rijenHtml.length) {
      beschikbaarHtml += `<details class="productenkiezer-categorie">
        <summary>${categorie} (${rijenHtml.length})</summary>
        ${rijenHtml.join('')}
      </details>`;
    }
  });
  const bezetBlokHtml = (toonBezetBlok && bezetHtml)
    ? `<div class="productenkiezer-categorie productenkiezer-bezet-blok">
         <h5>⚠️ Reeds (deels) bezet op deze periode</h5>
         ${bezetHtml}
       </div>`
    : '';
  return (beschikbaarHtml || '<p class="leeg-bericht">Geen producten.</p>') + bezetBlokHtml;
}

// Filteren op naam: opent automatisch de categorieën met een match en
// verbergt categorieën zonder — zonder filter terug naar de standaard
// (ingeklapte) staat, zoals bij het Beschikbaarheid-overzicht.
function koppelProductenKiezerZoek(container) {
  const zoekInput = container.querySelector('.productenkiezer-zoek');
  zoekInput.addEventListener('input', () => {
    const term = zoekInput.value.trim().toLowerCase();
    container.querySelectorAll('.productenkiezer-rij').forEach((rij) => {
      rij.hidden = !!term && !rij.dataset.naam.includes(term);
    });
    container.querySelectorAll('details.productenkiezer-categorie').forEach((details) => {
      const heeftZichtbare = Array.from(details.querySelectorAll('.productenkiezer-rij')).some((rij) => !rij.hidden);
      details.hidden = !!term && !heeftZichtbare;
      details.open = !!term;
    });
  });
}

function koppelProductenKiezerKlikken(container, opKiezen) {
  container.addEventListener('click', (e) => {
    // Klikken/typen in het aantal-veld of de optie-dropdown zelf telt niet als
    // "toevoegen" — anders zou je die velden niet rustig kunnen aanklikken om
    // een aantal/keuze te wijzigen.
    if (e.target.closest('.productenkiezer-aantal')) return;
    if (e.target.closest('.productenkiezer-optie')) return;
    const rij = e.target.closest('.productenkiezer-rij');
    if (!rij) return;
    const aantalVeld = rij.querySelector('.productenkiezer-aantal');
    const aantal = aantalVeld ? (parseInt(aantalVeld.value, 10) || 1) : 1;
    const optieVeld = rij.querySelector('.productenkiezer-optie');
    const optieKeuzeId = optieVeld ? optieVeld.value : null;
    opKiezen(rij.dataset.id, aantal, optieKeuzeId);
    // Terug op 1 na het toevoegen, zodat een volgende klik niet per ongeluk
    // hetzelfde (grotere) aantal herhaalt.
    if (aantalVeld) aantalVeld.value = '1';
  });
}

// Herlaadt en herbouwt één productenkiezer-instantie volledig — aan te roepen
// telkens de periode wijzigt (of bij een eerste render). `exclBoekingId` sluit
// de boeking zelf uit bij het tellen (dossier-variant van de kiezer).
// `toonBezetBlok`: zie bouwProductenKiezerHtml hierboven — bij Nieuwe boeking
// true (standaard), bij het dossier (zie openDetail) expliciet false.
async function ververProductenKiezer(containerId, datumStart, datumEinde, exclBoekingId, opKiezen, toonBezetBlok = true) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!datumStart) {
    container.innerHTML = '<p class="leeg-bericht">Kies eerst een datum (of periode) om te zien wat nog vrij is.</p>';
    return;
  }
  const behoudenZoekterm = container.querySelector('.productenkiezer-zoek')?.value || '';
  const resterendeKaart = await laadResterendeAantallen(datumStart, datumEinde, exclBoekingId);
  container.innerHTML = `<input type="text" class="productenkiezer-zoek" placeholder="🔍 Product zoeken..." value="${behoudenZoekterm}" />${bouwProductenKiezerHtml(resterendeKaart, toonBezetBlok)}`;
  koppelProductenKiezerZoek(container);
  koppelProductenKiezerKlikken(container, opKiezen);
  if (behoudenZoekterm) container.querySelector('.productenkiezer-zoek').dispatchEvent(new Event('input'));
}

// Stelt het getoonde "(X vrij)"-cijfer van één rij in een productenkiezer
// meteen client-side bij — op vraag van Jonas: bij Nieuwe boeking wordt een
// aangeklikt product pas bij het indienen effectief opgeslagen, dus een
// nieuwe ronde naar de server (zoals ververProductenKiezer dat doet) zou het
// net-toegevoegde product nog niet meetellen. deltaAantal is negatief bij
// toevoegen, positief bij verwijderen uit de "gekozen producten"-lijst.
function werkProductenKiezerResterendBij(containerId, productId, deltaAantal) {
  const container = document.getElementById(containerId);
  const rij = container?.querySelector(`.productenkiezer-rij[data-id="${productId}"]`);
  if (!rij || rij.dataset.resterend === '') return; // geen cijfer gekend (bv. nog geen datum) -> niets bij te stellen
  const nieuweWaarde = Number(rij.dataset.resterend) + deltaAantal;
  rij.dataset.resterend = String(nieuweWaarde);
  const bezet = nieuweWaarde <= 0;
  rij.classList.toggle('productenkiezer-rij-bezet', bezet);
  rij.title = bezet ? 'Al (deels) bezet op deze periode — klik om toch (over) te boeken' : 'Klik om toe te voegen';
  const elResterend = rij.querySelector('.productenkiezer-resterend');
  if (elResterend) {
    elResterend.textContent = `(${Math.max(nieuweWaarde, 0)} vrij)`;
    elResterend.classList.toggle('productenkiezer-resterend-bezet', bezet);
  }
}

// Zelfde beschikbaarheidscheck, maar dan met de concrete overlappende boeking(en)
// erbij — enkel gebruikt door het Beschikbaarheid-overzicht, om vanuit "reeds
// bezet" rechtstreeks naar die boeking te kunnen doorklikken.
async function bepaalBezetteProductenMetBoeking(datumStart, datumEinde) {
  const resultaatPerProduct = new Map();
  await Promise.all(
    productenCache.map(async (p) => {
      try {
        const resultaat = await api('/api/boekingen/beschikbaarheid-check', {
          method: 'POST',
          body: JSON.stringify({ product_id: p.id, gewenste_datum_start: datumStart, gewenste_datum_einde: datumEinde, aantal: 1 }),
        });
        if (!resultaat.beschikbaar) resultaatPerProduct.set(p.id, resultaat.overlappendeBoekingen || []);
      } catch (_) {
        // bij twijfel niet blokkeren
      }
    })
  );
  return resultaatPerProduct;
}

async function verversBeschikbaarheid() {
  const datumStart = document.getElementById('datum-start').value;
  const datumEinde = document.getElementById('datum-einde').value || datumStart;
  await ververProductenKiezer('nb-productenkiezer', datumStart, datumEinde, null, (productId, aantal, optieKeuzeId) => voegProductRijToe(productId, aantal, optieKeuzeId));
}

// ============================================================
// KALENDERWIDGET (herbruikbare component) — visuele maandkalender waarmee een
// dag of een periode rechtstreeks met de muis gekozen wordt. Gebruikt op
// Beschikbaarheid, Nieuwe boeking en in het boekingdossier (Periode-blok).
// Geen aparte datumvelden of Single Day/Date Range-knoppen meer: de eerste
// klik kiest een dag, een volgende (andere) klik maakt er een periode van, en
// een klik daarna start gewoon een nieuwe selectie. Elke instantie houdt zijn
// eigen maand/selectie bij en meldt wijzigingen via "opWijziging".
// ============================================================
const KALENDER_MAAND_NAMEN = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];

function volgendeDagIso(iso) {
  const d = new Date(iso);
  d.setDate(d.getDate() + 1);
  return naarISO(d);
}

function maakKalenderWidget({
  container, initieleStart, initieleEinde, opWijziging, toonBekijkKnop, bekijkKnopTekst, opBekijk,
  toonDagBereikKnoppen, altijdEnkeleDag, opMaandWijziging, altijdEnkeleDagLabelTekst,
}) {
  let start = initieleStart || null;
  let einde = initieleEinde || start;
  // Los van de huidige start/einde-waarden bijgehouden: een reeds vooraf
  // ingevulde datum (bv. "vandaag" als standaard) mag niet aanzien worden als
  // "de gebruiker klikte al één keer" — anders plakt de eerste echte klik zich
  // vast aan die vooraf ingevulde datum in plaats van een verse keuze te zijn.
  // (Enkel relevant voor de klassieke twee-klik-interactie hieronder.)
  let klaarVoorTweedeKlik = false;
  // Bij een expliciete Dag/Meerdere dagen-knoppenkeuze (toonDagBereikKnoppen) is
  // dit altijd expliciet bijgehouden i.p.v. afgeleid uit start/einde — dat was
  // precies de bron van de "werkt soms niet zuiver"-verwarring bij de impliciete
  // twee-klik-interactie (een derde klik die je niet als "nieuwe start" verwachtte).
  let modus = (initieleEinde && initieleEinde !== initieleStart) ? 'bereik' : 'dag';
  // Dagen die een lichte kleurmarkering krijgen (bv. "heeft al een reservatie") —
  // leeg tot de consument dit zelf instelt via stelGemarkeerdeDagenIn(). Welke
  // maand net getoond wordt, wordt via opMaandWijziging teruggekoppeld zodat de
  // consument enkel de relevante maand moet ophalen (en niet elke maand vooraf).
  let gemarkeerdeDagen = new Set();
  let laatstGemeldeMaand = null;
  let weergaveMaand = new Date();
  if (start) {
    const d = new Date(start);
    if (!Number.isNaN(d.getTime())) weergaveMaand = new Date(d.getFullYear(), d.getMonth(), 1);
  }
  weergaveMaand.setDate(1);

  container.classList.add('kalender-widget');
  container.innerHTML = `
    <div class="kalender-nav">
      <button type="button" class="kal-vorige-maand linkbtn" aria-label="Vorige maand">‹</button>
      <span class="kal-maand-label"></span>
      <button type="button" class="kal-volgende-maand linkbtn" aria-label="Volgende maand">›</button>
    </div>
    <div class="kalender-dagnamen">
      <span>ma</span><span>di</span><span>wo</span><span>do</span><span>vr</span><span>za</span><span>zo</span>
    </div>
    <div class="kalender-grid"></div>
    ${toonDagBereikKnoppen ? `
      <div class="kalender-dag-bereik-toggle">
        <button type="button" class="kal-modus-knop" data-modus="dag">Dag</button>
        <button type="button" class="kal-modus-knop" data-modus="bereik">Meerdere dagen</button>
      </div>
    ` : ''}
    <div class="kalender-onderaan">
      <p class="kalender-geselecteerd-tekst"></p>
      ${toonBekijkKnop ? `<button type="button" class="kal-bekijk-knop linkbtn">${bekijkKnopTekst || 'Bekijk ↓'}</button>` : ''}
    </div>
  `;
  const elMaandLabel = container.querySelector('.kal-maand-label');
  const elGrid = container.querySelector('.kalender-grid');
  const elLabel = container.querySelector('.kalender-geselecteerd-tekst');

  container.querySelector('.kal-vorige-maand').addEventListener('click', () => {
    weergaveMaand.setMonth(weergaveMaand.getMonth() - 1);
    render();
  });
  container.querySelector('.kal-volgende-maand').addEventListener('click', () => {
    weergaveMaand.setMonth(weergaveMaand.getMonth() + 1);
    render();
  });
  if (toonBekijkKnop) {
    container.querySelector('.kal-bekijk-knop').addEventListener('click', () => opBekijk && opBekijk());
  }
  if (toonDagBereikKnoppen) {
    container.querySelectorAll('.kal-modus-knop').forEach((btn) => {
      btn.addEventListener('click', () => zetModus(btn.dataset.modus));
    });
  }

  // Wisselen tussen "Dag" en "Meerdere dagen": bij Dag wordt de selectie altijd
  // teruggebracht tot één dag; bij Meerdere dagen wordt een losse dag automatisch
  // meteen uitgebreid met de volgende dag, zodat er direct een balkje van 2 dagen
  // staat dat daarna manueel verder verlengd/verkort kan worden.
  function zetModus(nieuweModus) {
    if (nieuweModus === modus) return;
    modus = nieuweModus;
    if (modus === 'dag') {
      if (start) einde = start;
    } else if (start && (!einde || einde === start)) {
      einde = volgendeDagIso(start);
    }
    render();
    opWijziging(start, einde);
  }

  function kiesDag(iso) {
    // Eenvoudige modus voor bv. het Reservatieoverzicht: elke klik kiest exact
    // één dag (nooit een periode), en een klik op de reeds geselecteerde dag
    // zet de selectie weer uit (start/einde -> null = "geen datum geselecteerd").
    if (altijdEnkeleDag) {
      start = (start === iso) ? null : iso;
      einde = start;
      render();
      opWijziging(start, einde);
      return;
    }
    if (toonDagBereikKnoppen) {
      if (modus === 'dag') {
        start = iso;
        einde = iso;
      } else if (!start) {
        start = iso;
        einde = iso;
      } else if (iso < start) {
        start = iso;
      } else {
        einde = iso;
      }
      render();
      opWijziging(start, einde);
      return;
    }
    if (!klaarVoorTweedeKlik) {
      // Eerste klik van een nieuwe selectie -> altijd een verse, eendaagse
      // keuze, ongeacht wat er toevallig al (bv. als standaard) ingesteld stond.
      start = iso;
      einde = iso;
      klaarVoorTweedeKlik = true;
    } else {
      // Tweede klik -> maakt er een periode van (kleinste datum = start, grootste = einde).
      const vorigeStart = start;
      start = iso < vorigeStart ? iso : vorigeStart;
      einde = iso < vorigeStart ? vorigeStart : iso;
      klaarVoorTweedeKlik = false;
    }
    render();
    opWijziging(start, einde);
  }

  function render() {
    const jaar = weergaveMaand.getFullYear();
    const maand = weergaveMaand.getMonth();
    elMaandLabel.textContent = `${KALENDER_MAAND_NAMEN[maand]} ${jaar}`;
    const vandaag = naarISO(new Date());
    const eersteDagVanMaand = new Date(jaar, maand, 1);
    // Maandag = eerste kolom (Europese conventie, zoals de rest van het scherm).
    const leadingLeeg = (eersteDagVanMaand.getDay() + 6) % 7;
    const aantalDagen = new Date(jaar, maand + 1, 0).getDate();

    let html = '';
    for (let i = 0; i < leadingLeeg; i++) html += '<span class="kalender-dag kalender-dag-leeg"></span>';
    for (let dag = 1; dag <= aantalDagen; dag++) {
      const iso = naarISO(new Date(jaar, maand, dag));
      let klasse = 'kalender-dag';
      if (iso === vandaag) klasse += ' kalender-vandaag';
      if (gemarkeerdeDagen.has(iso)) klasse += ' kalender-dag-heeft-boeking';
      if (iso === start || iso === einde) klasse += ' kalender-geselecteerd';
      else if (start && einde && iso > start && iso < einde) klasse += ' kalender-in-bereik';
      html += `<button type="button" class="${klasse}" data-iso="${iso}">${dag}</button>`;
    }
    elGrid.innerHTML = html;
    elGrid.querySelectorAll('.kalender-dag:not(.kalender-dag-leeg)').forEach((el) => {
      el.addEventListener('click', () => kiesDag(el.dataset.iso));
    });

    // Enkel melden wanneer de getoonde maand ook echt wijzigt (niet bij elke
    // render, bv. na een gewone dagklik) — zo haalt de consument de "dagen met
    // reservaties" maar één keer per bezochte maand op i.p.v. bij elke klik.
    if (opMaandWijziging) {
      const maandIso = `${jaar}-${String(maand + 1).padStart(2, '0')}`;
      if (maandIso !== laatstGemeldeMaand) {
        laatstGemeldeMaand = maandIso;
        opMaandWijziging(maandIso);
      }
    }

    if (toonDagBereikKnoppen) {
      container.querySelectorAll('.kal-modus-knop').forEach((btn) => {
        btn.classList.toggle('actief', btn.dataset.modus === modus);
      });
    }

    if (altijdEnkeleDag) {
      // altijdEnkeleDagLabelTekst: optionele override van de onderstaande
      // standaardtekst (geschreven voor de kalender-filter op het
      // Reservatieoverzicht) — bv. voor de afwijkende-leverdatum/afhaaldatum-
      // popovers in het dossier, waar "filteren" niet van toepassing is.
      elLabel.textContent = altijdEnkeleDagLabelTekst
        ? altijdEnkeleDagLabelTekst(start)
        : (start
          ? `Gefilterd op ${fmtDatum(start)} — klik opnieuw om te wissen.`
          : 'Alle reservaties worden getoond — klik op een dag om te filteren.');
    } else if (start && einde && start !== einde) {
      elLabel.textContent = `Periode: ${fmtDatum(start)} t.e.m. ${fmtDatum(einde)}`;
    } else if (start) {
      elLabel.textContent = `Datum: ${fmtDatum(start)}`;
    } else {
      elLabel.textContent = 'Kies een datum in de kalender.';
    }
  }

  render();

  return {
    stelIn(nieuweStart, nieuweEinde) {
      start = nieuweStart || null;
      einde = nieuweEinde || start;
      klaarVoorTweedeKlik = false;
      if (toonDagBereikKnoppen) modus = (einde && einde !== start) ? 'bereik' : 'dag';
      if (start) {
        const d = new Date(start);
        if (!Number.isNaN(d.getTime())) weergaveMaand = new Date(d.getFullYear(), d.getMonth(), 1);
      }
      render();
    },
    stelGemarkeerdeDagenIn(dagen) {
      gemarkeerdeDagen = new Set(dagen || []);
      render();
    },
  };
}

// Kalender bovenaan het Reservatieoverzicht (op vraag van Jonas, naar het
// voorbeeld van het oude "Booking Online"-systeem): één klik op een dag in de
// kalender toont meteen enkel de reservaties van die dag (vanaf = tot = die
// dag); een klik op diezelfde dag heft de kalenderfilter weer op en herstelt
// de Vanaf/Tot die ervoor actief waren. De bestaande snelfilters/Vanaf-Tot-
// velden/zoekveld blijven exact zoals ze waren — dit is een extra,
// onafhankelijke manier om diezelfde velden te vullen, geen vervanging.
// Belangrijk: deze instantiatie moet NA de definitie van maakKalenderWidget()
// en KALENDER_MAAND_NAMEN hierboven staan (dus hier, en niet bij de rest van
// het Boekingenoverzicht-blok verderop in dit bestand) — render() binnen
// maakKalenderWidget() gebruikt KALENDER_MAAND_NAMEN synchroon bij het
// aanmaken, en die 'const' bestaat pas vanaf haar eigen regel. Eén klik
// vroeger aanroepen gaf een ReferenceError die de rest van dit script-bestand
// (incl. checkSessie() op het einde) liet afbreken.
// Zelfde reden als hierboven (moet na KALENDER_MAAND_NAMEN/maakKalenderWidget()
// staan): de Van/Tot-datumknoppen bij het "Aangepast"-bereik van Dashboard en
// Planning (zie dashboardBereikVanafKalender/planningBereikVanafKalender e.a.,
// hoger in dit bestand als 'let null' gedeclareerd zodat hun click-handlers
// er al naar konden verwijzen).
dashboardBereikVanafKalender = maakDatumKnopKalender('dashboard-bereik-vanaf');
dashboardBereikTotKalender = maakDatumKnopKalender('dashboard-bereik-tot');
planningBereikVanafKalender = maakDatumKnopKalender('planning-bereik-vanaf');
planningBereikTotKalender = maakDatumKnopKalender('planning-bereik-tot');

let boekingenKalenderActief = false;
let boekingenKalenderVorigeVanaf = '';
let boekingenKalenderVorigeTot = '';

// Door elke andere manier om de periode te wijzigen (snelfilter, manuele
// Vanaf/Tot + Filteren, "Laatste nieuwe reservaties") aangeroepen, zodat de
// kalender nooit een gemarkeerde dag toont die niet meer overeenkomt met wat
// er effectief gefilterd is.
function wisBoekingenKalenderSelectie() {
  if (!boekingenKalenderActief) return;
  boekingenKalenderActief = false;
  boekingenKalenderWidget.stelIn(null, null);
}

const boekingenKalenderWidget = maakKalenderWidget({
  container: document.getElementById('kalender-boekingenoverzicht'),
  altijdEnkeleDag: true,
  // Lichte kleurmarkering op dagen die al een reservatie hebben (op vraag van
  // Jonas) — enkel voor de getoonde maand opgehaald, en opnieuw bij elke
  // maandwissel (zie opMaandWijziging in maakKalenderWidget). Faalt de
  // oproep (bv. netwerkhapering), dan blijft de kalender gewoon bruikbaar,
  // enkel zonder markering.
  opMaandWijziging: (maandIso) => {
    api(`/api/boekingen/dagen-met-reservaties?maand=${maandIso}`)
      .then((data) => boekingenKalenderWidget.stelGemarkeerdeDagenIn(data.dagen))
      .catch(() => {});
  },
  opWijziging: (dag) => {
    if (!dag) {
      // Zelfde dag opnieuw aangeklikt -> kalenderfilter uit, vorige Vanaf/Tot terug.
      boekingenKalenderActief = false;
      document.getElementById('filter-vanaf').value = boekingenKalenderVorigeVanaf;
      document.getElementById('filter-tot').value = boekingenKalenderVorigeTot;
      laadBoekingenOverzicht();
      return;
    }
    if (!boekingenKalenderActief) {
      boekingenKalenderVorigeVanaf = document.getElementById('filter-vanaf').value;
      boekingenKalenderVorigeTot = document.getElementById('filter-tot').value;
      boekingenKalenderActief = true;
    }
    document.getElementById('filter-vanaf').value = dag;
    document.getElementById('filter-tot').value = dag;
    document.querySelectorAll('#snelfilters button').forEach((b) => b.classList.remove('actief'));
    boekingenSorteringLaatsteNieuwe = false;
    document.getElementById('btn-laatste-nieuwe').classList.remove('actief');
    laadBoekingenOverzicht();
  },
});

const nieuweBoekingKalender = maakKalenderWidget({
  container: document.getElementById('kalender-nieuwe-boeking'),
  toonDagBereikKnoppen: true,
  opWijziging: (start, einde) => {
    document.getElementById('datum-start').value = start || '';
    document.getElementById('datum-einde').value = (einde && einde !== start) ? einde : '';
    verversBeschikbaarheid();
  },
});

// ============================================================
// BESCHIKBAARHEID-OVERZICHT (snel zien wat nog vrij is op een datum/periode,
// bv. tijdens een telefonische aanvraag — met doorklik naar een nieuwe boeking)
// ============================================================
function groepeerLijstPerCategorie(lijst) {
  const groepen = new Map();
  const categorieen = alleCategorieen(lijst);
  categorieen.forEach((c) => groepen.set(c, []));
  groepen.set('Overige', []);
  lijst.forEach((p) => {
    const productCategorieen = p.categorieen || [];
    const gekozenCategorie = categorieen.find((c) => productCategorieen.includes(c)) || 'Overige';
    groepen.get(gekozenCategorie).push(p);
  });
  return groepen;
}

// "Reeds bezet" toont gewoon meteen alles — en is, sinds Jonas dat vroeg,
// aanklikbaar zodra we weten welke boeking het product bezet houdt: dan gaat
// een klik rechtstreeks naar dat dossier (bij meerdere overlappende boekingen
// naar de eerst gevonden). Zonder gekende boeking (zou niet mogen voorkomen,
// maar bij twijfel niet blokkeren) blijft het item gewoon niet-klikbaar.
// "Nog beschikbaar" toont per categorie een uitklapbare lijst (dicht bij
// binnenkomst) — met 107+ producten is een altijd-open lijst te lang, maar
// Jonas wil hier geen dropdown: een categorie aanklikken schuift open.
function renderBeschikbaarheidKolom(containerId, producten, modus, boekingPerProduct) {
  const container = document.getElementById(containerId);
  const groepen = groepeerLijstPerCategorie(producten);
  let html = '';
  groepen.forEach((lijst, categorie) => {
    if (!lijst.length) return;
    const itemsHtml = lijst
      .map((p) => {
        if (modus === 'bezet') {
          const boekingId = boekingPerProduct && boekingPerProduct.get(p.id);
          const klikbaar = !!boekingId;
          return `<div class="besch-item${klikbaar ? ' klikbaar' : ''}"${klikbaar ? ` data-boeking-id="${boekingId}" title="Klik om naar deze boeking te gaan"` : ''}>${p.naam}</div>`;
        }
        return `<div class="besch-item klikbaar" data-id="${p.id}">${p.naam}</div>`;
      })
      .join('');
    html += modus === 'beschikbaar'
      ? `<details class="besch-categorie">
           <summary>${categorie} (${lijst.length})</summary>
           ${itemsHtml}
         </details>`
      : `<div class="besch-categorie">
           <h4>${categorie} (${lijst.length})</h4>
           ${itemsHtml}
         </div>`;
  });
  container.innerHTML = html || '<p class="leeg-bericht">Geen producten in deze lijst.</p>';
  if (modus === 'beschikbaar') {
    container.querySelectorAll('.besch-item').forEach((el) => {
      el.addEventListener('click', () => {
        startNieuweBoekingVoorProduct(
          el.dataset.id,
          document.getElementById('besch-datum-start').value,
          document.getElementById('besch-datum-einde').value
        );
      });
    });
  } else {
    container.querySelectorAll('.besch-item.klikbaar').forEach((el) => {
      el.addEventListener('click', () => openDetail(el.dataset.boekingId));
    });
  }
}

async function ververBeschikbaarheidsoverzicht() {
  const datumStart = document.getElementById('besch-datum-start').value;
  if (!datumStart) {
    document.getElementById('besch-beschikbaar').innerHTML = '<p class="leeg-bericht">Kies eerst een datum.</p>';
    document.getElementById('besch-bezet').innerHTML = '';
    return;
  }
  const datumEinde = document.getElementById('besch-datum-einde').value || datumStart;
  const bezetMetBoeking = await bepaalBezetteProductenMetBoeking(datumStart, datumEinde);
  const beschikbaar = productenCache.filter((p) => !bezetMetBoeking.has(p.id));
  const bezet = productenCache.filter((p) => bezetMetBoeking.has(p.id));
  const boekingPerProduct = new Map();
  bezetMetBoeking.forEach((overlappendeBoekingen, productId) => {
    if (overlappendeBoekingen.length) boekingPerProduct.set(productId, overlappendeBoekingen[0].id);
  });
  renderBeschikbaarheidKolom('besch-beschikbaar', beschikbaar, 'beschikbaar');
  renderBeschikbaarheidKolom('besch-bezet', bezet, 'bezet', boekingPerProduct);
}

const beschikbaarheidKalender = maakKalenderWidget({
  container: document.getElementById('kalender-beschikbaarheid'),
  toonBekijkKnop: true,
  bekijkKnopTekst: 'Bekijk datum ↓',
  opBekijk: () => document.querySelector('.beschikbaarheid-kolommen').scrollIntoView({ behavior: 'smooth', block: 'start' }),
  opWijziging: (start, einde) => {
    document.getElementById('besch-datum-start').value = start || '';
    document.getElementById('besch-datum-einde').value = einde || start || '';
    ververBeschikbaarheidsoverzicht();
  },
});

function laadBeschikbaarheidsoverzicht() {
  const elStart = document.getElementById('besch-datum-start');
  const elEinde = document.getElementById('besch-datum-einde');
  if (!elStart.value) {
    elStart.value = naarISO(new Date());
    elEinde.value = elStart.value;
  }
  beschikbaarheidKalender.stelIn(elStart.value, elEinde.value || elStart.value);
  ververBeschikbaarheidsoverzicht();
}

// Vanuit het beschikbaarheidsoverzicht meteen een nieuwe boeking starten met het
// aangeklikte product en de gekozen datum/periode al ingevuld.
function startNieuweBoekingVoorProduct(productId, datumStart, datumEinde) {
  wisselView('nieuwe-boeking');
  document.getElementById('producten-rijen').innerHTML = '';
  document.getElementById('datum-start').value = datumStart;
  document.getElementById('datum-einde').value = (datumEinde && datumEinde !== datumStart) ? datumEinde : '';
  nieuweBoekingKalender.stelIn(datumStart, datumEinde || datumStart);
  verversBeschikbaarheid().then(() => voegProductRijToe(productId));
}

// Zoekt binnen de opties van een product de gekozen keuze op (voor het label
// in de "gekozen producten"-rij, zie werkProductRijTekstBij) — valt terug op
// de standaard-keuze (of de eerste) als er geen expliciete optieKeuzeId werd
// meegegeven, bv. bij het snel-toevoegen vanuit startNieuweBoekingVoorProduct
// hieronder (dat niet via de kiezer-dropdown loopt).
function bepaalOptieKeuze(product, optieKeuzeId) {
  const opties = product.opties || [];
  if (!opties.length) return null;
  if (optieKeuzeId) return opties.find((o) => o.id === optieKeuzeId) || null;
  return opties.find((o) => o.standaard) || opties[0];
}

// Rij in de "gekozen producten"-lijst van Nieuwe boeking — elke rij staat voor
// één product (+ aantal, + eventueel een gekozen optie), aangevuld via de
// productenkiezer hierboven i.p.v. zelf een categorie/model te kiezen uit een
// dropdown.
function werkProductRijTekstBij(rij, naam) {
  const aantal = Number(rij.dataset.aantal) || 1;
  const optieNaam = rij.dataset.optieNaam || '';
  rij.querySelector('.rij-tekst').textContent = `${naam}${optieNaam ? ' — ' + optieNaam : ''}${aantal > 1 ? ' × ' + aantal : ''}`;
}

// Door de productenkiezer aangeroepen bij een klik op een product: staat het
// al in de lijst MET DEZELFDE gekozen optie, en mag een aantal > 1 (zie
// AANTAL_CATEGORIEEN), dan telt een volgende klik het gekozen aantal (zie het
// aantal-veld bij de rij in de kiezer, standaard 1) erbij i.p.v. een dubbele
// rij te maken. Een andere optie voor hetzelfde product (bv. 2x wit + 3x
// zwart) krijgt bewust een eigen rij.
function voegProductRijToe(productId, aantal = 1, optieKeuzeId = null) {
  const product = productenCache.find((p) => p.id === productId);
  if (!product) return;
  const gekozenOptie = bepaalOptieKeuze(product, optieKeuzeId);
  const gekozenOptieId = gekozenOptie ? gekozenOptie.id : '';
  const magAantal = (product.categorieen || []).some((c) => AANTAL_CATEGORIEEN.includes(c));
  const bestaandeRij = document.querySelector(
    `#producten-rijen .product-rij[data-product-id="${productId}"][data-optie-keuze-id="${gekozenOptieId}"]`
  );
  if (bestaandeRij) {
    if (!magAantal) {
      toonToast(`${product.naam} staat al in de lijst`);
      return;
    }
    const toegevoegd = magAantal ? aantal : 1;
    const huidigAantal = Number(bestaandeRij.dataset.aantal);
    // Zelfde redenering als bij dossierProductToevoegen: een expliciet
    // ingevuld aantal (>1) is het bedoelde EINDAANTAL, geen optelling.
    const nieuwAantal = toegevoegd > 1 ? toegevoegd : huidigAantal + toegevoegd;
    const effectieveDelta = nieuwAantal - huidigAantal;
    bestaandeRij.dataset.aantal = nieuwAantal;
    werkProductRijTekstBij(bestaandeRij, product.naam);
    // Op vraag van Jonas: het "(X vrij)"-cijfer in de kiezer eronder meteen
    // bijstellen — dit product is nog niet opgeslagen (pas bij indienen van
    // het formulier), dus een nieuwe ronde naar de server zou dit nog niet
    // meetellen (zie werkProductenKiezerResterendBij hierboven).
    werkProductenKiezerResterendBij('nb-productenkiezer', productId, -effectieveDelta);
    return;
  }
  const toegevoegd = magAantal ? aantal : 1;
  const rij = document.createElement('div');
  rij.className = 'product-rij';
  rij.dataset.productId = productId;
  rij.dataset.aantal = String(toegevoegd);
  rij.dataset.optieKeuzeId = gekozenOptieId;
  rij.dataset.optieNaam = gekozenOptie ? gekozenOptie.naam : '';
  rij.innerHTML = `
    <span class="rij-tekst"></span>
    <button type="button" class="verwijder">✕</button>
  `;
  rij.querySelector('.verwijder').addEventListener('click', () => {
    // Terugdraaien van de hieronder gedane client-side aftrek: dit product
    // staat niet meer in de "gekozen producten"-lijst, dus het cijfer in de
    // kiezer moet terug omhoog.
    werkProductenKiezerResterendBij('nb-productenkiezer', productId, Number(rij.dataset.aantal));
    rij.remove();
  });
  document.getElementById('producten-rijen').appendChild(rij);
  werkProductRijTekstBij(rij, product.naam);
  werkProductenKiezerResterendBij('nb-productenkiezer', productId, -toegevoegd);
}

document.getElementById('nk-postcode').addEventListener('blur', () => vulGemeenteAutomatischIn('nk-postcode', 'nk-gemeente'));
document.getElementById('nk-type').addEventListener('change', (e) => {
  document.getElementById('nk-contactpersoon-wrap').hidden = e.target.value !== 'bedrijf';
});

// Formulier indienen
document.getElementById('form-nieuwe-boeking').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('nieuwe-boeking-fout');
  elFout.textContent = '';

  try {
    let klantId = document.getElementById('klant-id').value;

    if (!klantId) {
      const naam = document.getElementById('nk-naam').value.trim();
      if (!naam) throw new Error('Kies een bestaande klant of vul minstens een naam in voor een nieuwe klant.');
      const nieuweKlant = await api('/api/klanten', {
        method: 'POST',
        body: JSON.stringify({
          naam,
          klant_type: document.getElementById('nk-type').value,
          btw_nummer: document.getElementById('nk-btw').value || null,
          contactpersoon: document.getElementById('nk-contactpersoon').value || null,
          telefoon: document.getElementById('nk-telefoon').value || null,
          email: document.getElementById('nk-email').value || null,
          adres: document.getElementById('nk-adres').value || null,
          adres_lijn2: document.getElementById('nk-adres-lijn2').value || null,
          postcode: document.getElementById('nk-postcode').value || null,
          gemeente: document.getElementById('nk-gemeente').value || null,
        }),
      });
      klantId = nieuweKlant.id;
    }

    // Elke rij staat al voor een concreet, via de productenkiezer aangeklikt
    // product (zie voegProductRijToe) — geen losse validatie op een lege
    // product_id meer nodig, die kan hier niet meer voorkomen.
    const producten = Array.from(document.querySelectorAll('#producten-rijen .product-rij')).map((rij) => ({
      product_id: rij.dataset.productId,
      aantal: Number(rij.dataset.aantal) || 1,
      optie_keuze_id: rij.dataset.optieKeuzeId || null,
    }));
    if (!producten.length) throw new Error('Voeg minstens één product toe.');
    if (!document.getElementById('datum-start').value) throw new Error('Kies een datum (of periode) in de kalender.');

    const adresIdemKlant = document.getElementById('adres-idem-klant').checked;
    const nbStraat = document.getElementById('leveringsadres-straat').value.trim();
    const nbPostcode = document.getElementById('leveringsadres-postcode').value.trim();
    const nbGemeente = document.getElementById('leveringsadres-gemeente').value.trim();
    const nbLeveringsadres = (nbStraat || nbPostcode || nbGemeente)
      ? [nbStraat, [nbPostcode, nbGemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ')
      : null;

    const boeking = await apiMetOverboekenRetry(
      '/api/boekingen',
      { method: 'POST' },
      {
        klant_id: klantId,
        producten,
        gewenste_datum_start: document.getElementById('datum-start').value,
        gewenste_datum_einde: document.getElementById('datum-einde').value || document.getElementById('datum-start').value,
        leveringswijze: document.getElementById('leveringswijze').value,
        adres_idem_klant: adresIdemKlant,
        leveringsadres: adresIdemKlant ? null : nbLeveringsadres,
        type_ondergrond: document.getElementById('type-ondergrond').value || null,
        toegankelijkheid: document.getElementById('toegankelijkheid').value || null,
        voorkeur_tijdstip_levering: document.getElementById('voorkeur-levering').value || null,
        voorkeur_tijdstip_afhaling: document.getElementById('voorkeur-afhaling').value || null,
        huurvoorwaarden_geaccepteerd: document.getElementById('huurvoorwaarden').checked,
        notities: document.getElementById('notities').value || null,
        bron: 'manueel',
      }
    );

    document.getElementById('form-nieuwe-boeking').reset();
    document.getElementById('nk-contactpersoon-wrap').hidden = true;
    document.getElementById('producten-rijen').innerHTML = '';
    document.getElementById('klant-id').value = '';
    document.getElementById('klant-geselecteerd').hidden = true;
    document.getElementById('veld-leveringsadres').hidden = false;
    nieuweBoekingKalender.stelIn(null, null);
    verversBeschikbaarheid();

    toonToast(`Boeking aangemaakt (status: ${STATUS_LABELS[boeking.status]}).`);
    openDetail(boeking.id);
  } catch (err) {
    elFout.textContent = err.message;
  }
});

// ============================================================
// PRODUCTEN (beheer: overzicht per sectie, nieuw product, staat, keuringen)
// ============================================================
// Zelfde minimum als MIN_CONTROLES_PER_JAAR in routes/producten.js (FOD-
// verplichting) — enkel voor de uitleg-tekst hier, de server bepaalt de
// echte waarschuwing in het Logboek-overzicht.
const LOGBOEK_MINIMUM_CONTROLES = 5;

// Op module-niveau i.p.v. lokaal in openProductDetail() — ook nodig in
// openLogboekDetail() hieronder. 'plaatsing' staat er ENKEL in voor de
// weergave (label bij een logboekregel) — die regels worden automatisch door
// de database aangemaakt zodra een plaatsing bevestigd wordt in de
// leveringen-app (zie migratie 047), dus LOGBOEK_TYPES (de 3 manueel
// kiesbare types bij "+ Toevoegen") bevat 'plaatsing' bewust NIET.
const LOGBOEK_TYPE_LABELS = { controle: 'Controle/nazicht', reiniging: 'Reiniging', herstelling: 'Herstelling', plaatsing: 'Plaatsing (automatisch)' };
const LOGBOEK_TYPES = ['controle', 'reiniging', 'herstelling'];

// Op vraag van Jonas: bij een logboek-invoer moet je meerdere types tegelijk
// kunnen aanvinken (bv. "gereinigd" EN "gecontroleerd" op dezelfde dag) i.p.v.
// een <select> met maar één keuze. Deze twee helpers worden op alle 3 de
// plekken waar een logboek-type gekozen wordt hergebruikt: #ls-type (Snel
// invoeren, index.html), #lbd-type (openLogboekDetail) en #lb-type
// (openProductDetail). "prefix" bepaalt enkel de id's (bv. "ls" → checkbox-
// id's "ls-type-controle" enz.), zodat de 3 plekken elkaars DOM niet raken.
function logboekTypeCheckboxenHtml(prefix) {
  const vakjes = LOGBOEK_TYPES.map((t) => `
    <label class="checkbox"><input type="checkbox" id="${prefix}-type-${t}" value="${t}" /> ${LOGBOEK_TYPE_LABELS[t]}</label>
  `).join('');
  return `<div class="logboek-type-keuze"><span>Type</span><div class="logboek-type-keuze-rij">${vakjes}</div></div>`;
}

function leesGekozenLogboekTypes(prefix) {
  return LOGBOEK_TYPES.filter((t) => document.getElementById(`${prefix}-type-${t}`).checked);
}

function groepeerPerCategorie(producten) {
  const groepen = new Map();
  const categorieen = alleCategorieen(producten);
  categorieen.forEach((c) => groepen.set(c, []));
  groepen.set('Overige', []);
  producten.forEach((p) => {
    const productCategorieen = p.categorieen || [];
    const gekozenCategorie = categorieen.find((c) => productCategorieen.includes(c)) || 'Overige';
    groepen.get(gekozenCategorie).push(p);
  });
  return groepen;
}

function productKaartHtml(p) {
  const afbeelding = (p.afbeeldingen && p.afbeeldingen[0]) || '';
  const staat = p.staat || 'proper';
  return `
    <div class="product-kaart" data-id="${p.id}">
      <button type="button" class="kaart-verwijder-knop" data-verwijder-id="${p.id}" title="Product verwijderen">✕</button>
      ${afbeelding
        ? `<img class="product-kaart-afbeelding" src="${afbeelding}" alt="${p.naam}" />`
        : '<div class="product-kaart-afbeelding"></div>'}
      <div class="product-kaart-inhoud">
        <h4>${p.naam}</h4>
        <span class="prijs prijs-tiers">
          <span>Dag: ${fmtEuro(p.prijs)}</span>
          <span>Weekend: ${p.weekendprijs != null ? fmtEuro(p.weekendprijs) : '–'}</span>
          <span>Afhaal: ${p.afhaalprijs != null ? fmtEuro(p.afhaalprijs) : '–'}</span>
        </span>
        <span class="afmetingen">${p.afmetingen || ''}</span>
        <span class="staat-badge ${staat}">${staat === 'proper' ? 'Proper' : 'Nat/vuil'}</span>
        <button type="button" class="staat-knop" data-staat-toggle="${p.id}" data-huidige-staat="${staat}">
          ${staat === 'proper' ? 'Markeer als nat/vuil' : 'Markeer als gereinigd'}
        </button>
      </div>
    </div>
  `;
}

async function laadProductenOverzicht() {
  const producten = await api('/api/producten');

  // Categorie-dropdown van "Nieuw product toevoegen" up-to-date houden, incl.
  // eventuele nieuwe categorieën die intussen zijn aangemaakt.
  const npCategorieSelect = document.getElementById('np-categorie');
  const huidigeKeuze = npCategorieSelect.value && npCategorieSelect.value !== NIEUWE_CATEGORIE_WAARDE ? npCategorieSelect.value : '';
  npCategorieSelect.innerHTML = bouwCategorieKeuzeOpties(huidigeKeuze);

  const groepen = groepeerPerCategorie(producten);
  const container = document.getElementById('producten-secties');
  container.innerHTML = '';
  groepen.forEach((lijst, categorie) => {
    if (!lijst.length) return;
    const sectie = document.createElement('div');
    sectie.className = 'producten-sectie';
    const verwijderAllesKnop = `<button type="button" class="linkbtn gevaar sectie-verwijder-alles" data-categorie="${categorie}">Verwijder alles in "${categorie}"</button>`;
    sectie.innerHTML = `
      <div class="producten-sectie-kop"><h3>${categorie} (${lijst.length})</h3>${verwijderAllesKnop}</div>
      <div class="product-kaarten-grid">${lijst.map(productKaartHtml).join('')}</div>
    `;
    container.appendChild(sectie);
  });

  container.querySelectorAll('.product-kaart').forEach((kaart) => {
    kaart.addEventListener('click', (e) => {
      if (e.target.closest('.staat-knop') || e.target.closest('.kaart-verwijder-knop')) return; // knoppen hebben eigen click-afhandeling
      openProductDetail(kaart.dataset.id);
    });
  });
  container.querySelectorAll('.staat-knop').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const nieuweStaat = btn.dataset.huidigeStaat === 'proper' ? 'vuil' : 'proper';
      await api(`/api/producten/${btn.dataset.staatToggle}`, {
        method: 'PUT',
        body: JSON.stringify({ staat: nieuweStaat }),
      });
      laadProductenOverzicht();
      laadProductenCache();
    });
  });

  // Snel één product verwijderen vanuit het overzicht, zonder de modal te openen.
  container.querySelectorAll('.kaart-verwijder-knop').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const naam = btn.closest('.product-kaart').querySelector('h4').textContent;
      if (!confirm(`"${naam}" definitief verwijderen? Dit kan niet ongedaan gemaakt worden.`)) return;
      try {
        await api(`/api/producten/${btn.dataset.verwijderId}`, { method: 'DELETE' });
        laadProductenOverzicht();
        laadProductenCache();
      } catch (err) {
        alert(err.message);
      }
    });
  });

  // Een volledige categorie (bv. de opkuis van "Overige" na een import) in één
  // keer leegmaken — producten die al in een boeking gebruikt worden, worden
  // overgeslagen i.p.v. de hele actie te laten mislukken.
  container.querySelectorAll('.sectie-verwijder-alles').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const categorie = btn.dataset.categorie;
      const lijst = groepen.get(categorie) || [];
      if (!lijst.length) return;
      if (!confirm(`Alle ${lijst.length} producten in "${categorie}" definitief verwijderen? Dit kan niet ongedaan gemaakt worden.`)) return;
      let verwijderd = 0;
      let overgeslagen = 0;
      for (const p of lijst) {
        try {
          await api(`/api/producten/${p.id}`, { method: 'DELETE' });
          verwijderd += 1;
        } catch (err) {
          overgeslagen += 1;
        }
      }
      alert(`${verwijderd} product(en) verwijderd.${overgeslagen ? ` ${overgeslagen} niet verwijderd (al gebruikt in een boeking).` : ''}`);
      laadProductenOverzicht();
      laadProductenCache();
    });
  });
}

document.getElementById('form-nieuw-product').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('nieuw-product-fout');
  elFout.textContent = '';
  try {
    const categorie = leesGekozenCategorie('np-categorie', 'np-nieuwe-categorie-naam');
    const afbeelding = document.getElementById('np-afbeelding').value.trim();
    await api('/api/producten', {
      method: 'POST',
      body: JSON.stringify({
        naam: document.getElementById('np-naam').value.trim(),
        categorieen: [categorie],
        prijs: parseFloat(document.getElementById('np-prijs').value) || 0,
        weekendprijs: document.getElementById('np-weekendprijs').value !== '' ? parseFloat(document.getElementById('np-weekendprijs').value) : null,
        afhaalprijs: document.getElementById('np-afhaalprijs').value !== '' ? parseFloat(document.getElementById('np-afhaalprijs').value) : null,
        afmetingen: document.getElementById('np-afmetingen').value || null,
        afbeeldingen: afbeelding ? [afbeelding] : [],
        max_boekingen_per_dag: parseInt(document.getElementById('np-max-per-dag').value, 10) || 1,
        availability_buffer_dagen: parseInt(document.getElementById('np-buffer-dagen').value, 10) || 0,
        zichtbaarheid: document.getElementById('np-zichtbaarheid').value,
        motor_type: document.getElementById('np-motor-type').value || null,
        gewicht_kg: document.getElementById('np-gewicht-kg').value !== '' ? parseFloat(document.getElementById('np-gewicht-kg').value) : null,
        aantal_valmatten: document.getElementById('np-aantal-valmatten').value !== '' ? parseInt(document.getElementById('np-aantal-valmatten').value, 10) : null,
        aantal_piketten: document.getElementById('np-aantal-piketten').value !== '' ? parseInt(document.getElementById('np-aantal-piketten').value, 10) : null,
        aantal_zandzakken: document.getElementById('np-aantal-zandzakken').value !== '' ? parseInt(document.getElementById('np-aantal-zandzakken').value, 10) : null,
        aantal_motors: document.getElementById('np-aantal-motors').value !== '' ? parseInt(document.getElementById('np-aantal-motors').value, 10) : null,
        verlengkabel_standaard: document.getElementById('np-verlengkabel-standaard').value !== '' ? parseInt(document.getElementById('np-verlengkabel-standaard').value, 10) : null,
        verlengkabel_dubbel: document.getElementById('np-verlengkabel-dubbel').value !== '' ? parseInt(document.getElementById('np-verlengkabel-dubbel').value, 10) : null,
        gemiddelde_opsteltijd_minuten: document.getElementById('np-opsteltijd').value !== '' ? parseInt(document.getElementById('np-opsteltijd').value, 10) : null,
        overige_benodigdheden: document.getElementById('np-overige-benodigdheden').value.trim() || null,
        materiaal_opmerking: document.getElementById('np-materiaal-opmerking').value.trim() || null,
      }),
    });
    document.getElementById('form-nieuw-product').reset();
    document.getElementById('np-nieuwe-categorie-veld').hidden = true;
    document.getElementById('nieuw-product-details').open = false;
    laadProductenOverzicht();
    laadProductenCache();
  } catch (err) {
    elFout.textContent = err.message;
  }
});
koppelNieuweCategorieVeld('np-categorie', 'np-nieuwe-categorie-veld');

document.getElementById('form-bulk-import').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('bulk-import-fout');
  const elResultaat = document.getElementById('bulk-import-resultaat');
  elFout.textContent = '';
  elResultaat.textContent = '';
  const regels = document.getElementById('bi-regels').value;
  if (!regels.trim()) { elFout.textContent = 'Plak eerst de productenlijst hierboven.'; return; }
  try {
    const res = await api('/api/producten/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ regels }),
    });
    elResultaat.textContent = `Klaar: ${res.aangemaakt} nieuw aangemaakt, ${res.bijgewerkt} bijgewerkt.`
      + (res.overgeslagen.length ? ` ${res.overgeslagen.length} overgeslagen (zie console).` : '')
      + (res.onherkendeCategorie && res.onherkendeCategorie.length
        ? ` Let op: bij ${res.onherkendeCategorie.length} product(en) werd de categorie niet herkend (in "Overige" beland, zie console) — controleer de schrijfwijze of pas de categorie manueel aan via het product.`
        : '');
    if (res.overgeslagen.length) console.warn('Overgeslagen rijen bij bulk-import:', res.overgeslagen);
    if (res.onherkendeCategorie && res.onherkendeCategorie.length) console.warn('Onherkende categorie bij bulk-import:', res.onherkendeCategorie);
    document.getElementById('bi-regels').value = '';
    document.getElementById('bulk-import-details').open = false;
    laadProductenOverzicht();
    laadProductenCache();
  } catch (err) {
    elFout.textContent = err.message;
  }
});

// Productdetail (volledige pagina, zie view-product-detail): bewerken +
// keuringen/certificaten/logboek — zelfde "onthoud vanwaar je kwam"-patroon
// als boekingDetailVorigeView hierboven.
let productDetailVorigeView = 'producten';
document.getElementById('btn-product-detail-terug').addEventListener('click', () => wisselView(productDetailVorigeView));

// Leest een bestand (via een <input type="file">) in als base64-tekst, zonder
// de "data:...;base64," voorloop — dat is wat de certificaat-routes verwachten.
function leesBestandAlsBase64(bestand) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Kon het bestand niet inlezen'));
    reader.readAsDataURL(bestand);
  });
}

// Certificaat-blok in het product-bewerkscherm: toont het huidige document
// (met bekijk-/verwijderknop en een mini-formulier om het meteen naar een
// e-mailadres door te sturen) of, als er nog geen is, een upload-veld.
function certificaatBlokHtml(p) {
  if (!p.heeft_certificaat) {
    return `
      <form id="form-certificaat-upload" class="form-certificaat">
        <input type="file" id="cert-bestand" accept="application/pdf,image/jpeg,image/png" required />
        <button type="submit">Upload certificaat</button>
      </form>
      <p class="uitleg">PDF, JPG of PNG, max. 8MB.</p>
    `;
  }
  return `
    <div class="certificaat-huidig">
      <span>📄 ${p.certificaat_bestandsnaam}</span>
      <a href="/api/producten/${p.id}/certificaat" target="_blank" rel="noopener" class="linkbtn">Bekijken/downloaden</a>
      <button type="button" id="btn-certificaat-verwijderen" class="linkbtn gevaar">Verwijderen</button>
    </div>
    <form id="form-certificaat-verstuur" class="form-certificaat">
      <label>Doorsturen naar e-mailadres<input type="email" id="cert-email" placeholder="klant@voorbeeld.be" required /></label>
      <button type="submit">Verstuur</button>
    </form>
    <p id="certificaat-fout" class="foutmelding"></p>
  `;
}

function koppelCertificaatBlok(productId) {
  const uploadForm = document.getElementById('form-certificaat-upload');
  if (uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bestand = document.getElementById('cert-bestand').files[0];
      if (!bestand) return;
      try {
        const dataBase64 = await leesBestandAlsBase64(bestand);
        await api(`/api/producten/${productId}/certificaat`, {
          method: 'PUT',
          body: JSON.stringify({ bestandsnaam: bestand.name, mimetype: bestand.type, dataBase64 }),
        });
        toonToast('Certificaat geüpload');
        openProductDetail(productId);
      } catch (err) {
        alert(err.message);
      }
    });
  }

  const verwijderBtn = document.getElementById('btn-certificaat-verwijderen');
  if (verwijderBtn) {
    verwijderBtn.addEventListener('click', async () => {
      if (!confirm('Certificaat verwijderen?')) return;
      await api(`/api/producten/${productId}/certificaat`, { method: 'DELETE' });
      toonToast('Certificaat verwijderd');
      openProductDetail(productId);
    });
  }

  const verstuurForm = document.getElementById('form-certificaat-verstuur');
  if (verstuurForm) {
    verstuurForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const elFout = document.getElementById('certificaat-fout');
      elFout.textContent = '';
      try {
        await api(`/api/producten/${productId}/certificaat/verstuur`, {
          method: 'POST',
          body: JSON.stringify({ email: document.getElementById('cert-email').value.trim() }),
        });
        toonToast('Certificaat verstuurd');
        document.getElementById('cert-email').value = '';
      } catch (err) {
        elFout.textContent = err.message;
      }
    });
  }
}

// Infofiche/handleidingblok — zelfde opzet als het certificaatblok hierboven.
// Bewust GEEN automatisch meesturen: dit is enkel voor Jonas zelf (bekijken,
// manueel naar een e-mailadres doorsturen op aanvraag) of om de publieke
// downloadlink te kopiëren, zodat hij die zelf ergens kan plakken/delen
// (bv. in een mailtemplate via {{handleiding_links}}, zie Instellingen →
// E-mailtemplates) zonder dat er standaard een bijlage bij elke mail komt.
function infoficheBlokHtml(p) {
  if (!p.heeft_infofiche) {
    return `
      <form id="form-infofiche-upload" class="form-certificaat">
        <input type="file" id="info-bestand" accept="application/pdf,image/jpeg,image/png" required />
        <button type="submit">Upload infofiche</button>
      </form>
      <p class="uitleg">PDF, JPG of PNG, max. 8MB.</p>
    `;
  }
  const publiekeLink = `${window.location.origin}/api/product-info/${p.id}/infofiche`;
  return `
    <div class="certificaat-huidig">
      <span>📄 ${p.infofiche_bestandsnaam}</span>
      <a href="/api/producten/${p.id}/infofiche" target="_blank" rel="noopener" class="linkbtn">Bekijken/downloaden</a>
      <button type="button" id="btn-infofiche-verwijderen" class="linkbtn gevaar">Verwijderen</button>
    </div>
    <label>Publieke link voor de klant (niet automatisch verstuurd — zelf plakken waar nodig)
      <input type="text" id="info-publieke-link" value="${publiekeLink}" readonly onclick="this.select()" />
    </label>
    <form id="form-infofiche-verstuur" class="form-certificaat">
      <label>Doorsturen naar e-mailadres<input type="email" id="info-email" placeholder="klant@voorbeeld.be" required /></label>
      <button type="submit">Verstuur</button>
    </form>
    <p id="infofiche-fout" class="foutmelding"></p>
  `;
}

function koppelInfoficheBlok(productId) {
  const uploadForm = document.getElementById('form-infofiche-upload');
  if (uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bestand = document.getElementById('info-bestand').files[0];
      if (!bestand) return;
      try {
        const dataBase64 = await leesBestandAlsBase64(bestand);
        await api(`/api/producten/${productId}/infofiche`, {
          method: 'PUT',
          body: JSON.stringify({ bestandsnaam: bestand.name, mimetype: bestand.type, dataBase64 }),
        });
        toonToast('Infofiche geüpload');
        openProductDetail(productId);
      } catch (err) {
        alert(err.message);
      }
    });
  }

  const verwijderBtn = document.getElementById('btn-infofiche-verwijderen');
  if (verwijderBtn) {
    verwijderBtn.addEventListener('click', async () => {
      if (!confirm('Infofiche verwijderen?')) return;
      await api(`/api/producten/${productId}/infofiche`, { method: 'DELETE' });
      toonToast('Infofiche verwijderd');
      openProductDetail(productId);
    });
  }

  const verstuurForm = document.getElementById('form-infofiche-verstuur');
  if (verstuurForm) {
    verstuurForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const elFout = document.getElementById('infofiche-fout');
      elFout.textContent = '';
      try {
        await api(`/api/producten/${productId}/infofiche/verstuur`, {
          method: 'POST',
          body: JSON.stringify({ email: document.getElementById('info-email').value.trim() }),
        });
        toonToast('Infofiche verstuurd');
        document.getElementById('info-email').value = '';
      } catch (err) {
        elFout.textContent = err.message;
      }
    });
  }
}

// Origineel logboek van de fabrikant (zie migratie 045) — zelfde
// upload/verwijder-opzet als certificaat/infofiche hierboven, maar bewust
// GEEN apart "verstuur"-formulier: dit bestand staat nooit op zich, het
// wordt automatisch samengevoegd bij het genereren van het logboek-PDF
// (zie genereerProductRapportPdf in utils/productRapport.js).
function logboekOrigineelBlokHtml(p) {
  if (!p.heeft_logboek_origineel) {
    return `
      <form id="form-logboek-origineel-upload" class="form-certificaat">
        <input type="file" id="lo-bestand" accept="application/pdf,image/jpeg,image/png" required />
        <button type="submit">Upload origineel logboek</button>
      </form>
      <p class="uitleg">PDF, JPG of PNG, max. 8MB.</p>
    `;
  }
  return `
    <div class="certificaat-huidig">
      <span>📄 ${p.logboek_origineel_bestandsnaam}</span>
      <a href="/api/producten/${p.id}/logboek-origineel" target="_blank" rel="noopener" class="linkbtn">Bekijken/downloaden</a>
      <button type="button" id="btn-logboek-origineel-verwijderen" class="linkbtn gevaar">Verwijderen</button>
    </div>
  `;
}

function koppelLogboekOrigineelBlok(productId) {
  const uploadForm = document.getElementById('form-logboek-origineel-upload');
  if (uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bestand = document.getElementById('lo-bestand').files[0];
      if (!bestand) return;
      try {
        const dataBase64 = await leesBestandAlsBase64(bestand);
        await api(`/api/producten/${productId}/logboek-origineel`, {
          method: 'PUT',
          body: JSON.stringify({ bestandsnaam: bestand.name, mimetype: bestand.type, dataBase64 }),
        });
        toonToast('Origineel logboek geüpload');
        openProductDetail(productId);
      } catch (err) {
        alert(err.message);
      }
    });
  }

  const verwijderBtn = document.getElementById('btn-logboek-origineel-verwijderen');
  if (verwijderBtn) {
    verwijderBtn.addEventListener('click', async () => {
      if (!confirm('Origineel logboek verwijderen?')) return;
      await api(`/api/producten/${productId}/logboek-origineel`, { method: 'DELETE' });
      toonToast('Origineel logboek verwijderd');
      openProductDetail(productId);
    });
  }
}

async function openProductDetail(productId) {
  // Zelfde patroon als openDetail() (boekingen): enkel bij een ECHTE navigatie
  // (nog niet op de productpagina) onthouden we vanwaar we komen en schakelen
  // we aan het einde om — een ververs-aanroep na een opslag (zie de vele
  // openProductDetail(productId)-aanroepen hieronder) mag Jonas niet tegen
  // zijn wil terug naar deze pagina trekken als hij intussen al elders zat.
  const navigeertNaarDetail = document.getElementById('view-product-detail').hidden;
  if (navigeertNaarDetail) {
    productDetailVorigeView = huidigeViewNaam();
  }
  const p = await api(`/api/producten/${productId}`);
  const inhoud = document.getElementById('product-detail-inhoud');

  const keuringenHtml = (p.keuringen || [])
    .map((k) => `<div class="keuring-item"><span>${k.type_keuring}</span><span>Vervalt: ${fmtDatum(k.vervaldatum)}</span></div>`)
    .join('') || '<p class="leeg-bericht">Nog geen keuringen/certificaten toegevoegd.</p>';

  const logboekHtml = (p.logboek || [])
    .map((l) => `<div class="keuring-item">
        <span>${LOGBOEK_TYPE_LABELS[l.type] || l.type} — ${fmtDatum(l.datum)}${l.uitgevoerd_door ? ` — door ${l.uitgevoerd_door}` : ''}${l.notitie ? ` (${l.notitie})` : ''}</span>
        <button type="button" class="linkbtn gevaar btn-logboek-verwijderen" data-logboek-id="${l.id}" title="Verwijderen">✕</button>
      </div>`)
    .join('') || '<p class="leeg-bericht">Nog geen logboek-items toegevoegd.</p>';

  // Opties bij het boeken (bv. "Met/zonder zwembadje", "Wit"/"Zwart", zie
  // migratie 055) — max. 1 keuzelijst per product (bevestigd door Jonas), dus
  // gewoon een platte lijst keuzes i.p.v. een aparte groepen-structuur. ★
  // markeert de standaard-keuze (vooraf geselecteerd bij het boeken).
  const optiesHtml = (p.opties || [])
    .map((o) => `<div class="keuring-item">
        <span>${o.standaard ? '★ ' : ''}${o.naam}${Number(o.meerkost) ? ` (+${fmtEuro(o.meerkost)})` : ' (geen meerkost)'}</span>
        <span>
          ${!o.standaard ? `<button type="button" class="linkbtn btn-optie-standaard" data-optie-id="${o.id}" title="Als standaard-keuze instellen">★ Standaard</button>` : ''}
          <button type="button" class="linkbtn gevaar btn-optie-verwijderen" data-optie-id="${o.id}" title="Verwijderen">✕</button>
        </span>
      </div>`)
    .join('') || '<p class="leeg-bericht">Nog geen opties toegevoegd.</p>';

  // Volledige pagina i.p.v. de vroegere krappe modal (op vraag van Jonas: "dit
  // is zo bekrompen en onoverzichtelijk") — zelfde .detail-layout/.paneel-opzet
  // als het boeking- en klantdossier: linkerkolom (breder) voor het
  // bewerk-formulier zelf, rechterkolom voor de losse, kortere blokken
  // (keuringen, certificaat, logboek, infofiche) elk in hun eigen kaart.
  inhoud.innerHTML = `
    <h3>${p.naam}</h3>
    <div class="detail-layout">
      <div class="detail-kolom detail-kolom-links">
        <div class="paneel">
          <form id="form-product-bewerken">
            <h4>Basisgegevens</h4>
            <div class="grid-2">
              <label>Naam<input type="text" id="pb-naam" value="${p.naam}" /></label>
              <label>Categorie
                <select id="pb-categorie">${bouwCategorieKeuzeOpties((p.categorieen && p.categorieen[0]) || '')}</select>
              </label>
              <label id="pb-nieuwe-categorie-veld" hidden>Naam nieuwe categorie<input type="text" id="pb-nieuwe-categorie-naam" placeholder="bv. Verlichting" /></label>
              <label>Dagprijs (€)<input type="number" id="pb-prijs" step="0.01" min="0" value="${p.prijs}" /></label>
              <label>Weekendprijs (€)<input type="number" id="pb-weekendprijs" step="0.01" min="0" value="${p.weekendprijs != null ? p.weekendprijs : ''}" /></label>
              <label>Afhaalprijs (€)<input type="number" id="pb-afhaalprijs" step="0.01" min="0" value="${p.afhaalprijs != null ? p.afhaalprijs : ''}" /></label>
              <label>Afmetingen<input type="text" id="pb-afmetingen" value="${p.afmetingen || ''}" /></label>
              <label>Afbeelding (URL)<input type="text" id="pb-afbeelding" value="${(p.afbeeldingen && p.afbeeldingen[0]) || ''}" /></label>
              <label>Kostprijs (€, aankoop)<input type="number" id="pb-kostprijs" step="0.01" min="0" value="${p.kostprijs != null ? p.kostprijs : ''}" placeholder="optioneel, voor terugverdiend-overzicht" /></label>
              <label>Aankoopdatum<input type="date" id="pb-aankoopdatum" value="${p.aankoopdatum ? String(p.aankoopdatum).slice(0, 10) : ''}" /></label>
              <label>Serienummer<input type="text" id="pb-serienummer" value="${p.serienummer || ''}" /></label>
              <label>Bouwjaar<input type="number" id="pb-bouwjaar" min="1990" max="2100" value="${p.bouwjaar != null ? p.bouwjaar : ''}" /></label>
              <label>Max. boekingen per dag<input type="number" id="pb-max-per-dag" min="1" value="${p.max_boekingen_per_dag}" /></label>
              <label>Buffer-dagen tussen boekingen<input type="number" id="pb-buffer-dagen" min="0" value="${p.availability_buffer_dagen}" /></label>
              <label>Deelt voorraad met (optioneel)
                <select id="pb-deelt-voorraad-met">
                  <option value="">— geen koppeling —</option>
                  ${productenCache
                    .filter((pr) => pr.id !== p.id)
                    .map((pr) => {
                      const effectiefGekoppeld =
                        p.deelt_voorraad_met_product_id === pr.id ||
                        pr.deelt_voorraad_met_product_id === p.id;
                      return `<option value="${pr.id}" ${effectiefGekoppeld ? 'selected' : ''}>${pr.naam}</option>`;
                    })
                    .join('')}
                </select>
              </label>
              <label>Zichtbaarheid
                <select id="pb-zichtbaarheid">
                  <option value="bookbaar" ${p.zichtbaarheid === 'bookbaar' ? 'selected' : ''}>Bookbaar</option>
                  <option value="featured" ${p.zichtbaarheid === 'featured' ? 'selected' : ''}>Featured</option>
                  <option value="hidden" ${p.zichtbaarheid === 'hidden' ? 'selected' : ''}>Verborgen</option>
                </select>
              </label>
            </div>
            <h4 style="margin-top:1.2rem">Laadlijst / materiaal (voor de routeplanner)</h4>
            <div class="grid-2">
              <label>Type motor
                <select id="pb-motor-type">
                  <option value="" ${!p.motor_type ? 'selected' : ''}>— Onbekend —</option>
                  <option value="Standaard motor" ${p.motor_type === 'Standaard motor' ? 'selected' : ''}>Standaard motor</option>
                  <option value="Zware motor" ${p.motor_type === 'Zware motor' ? 'selected' : ''}>Zware motor</option>
                </select>
              </label>
              <label>Gewicht unit (kg)<input type="number" id="pb-gewicht-kg" min="0" step="0.1" value="${p.gewicht_kg != null ? p.gewicht_kg : ''}" /></label>
              <label>Valmatten (harde ondergrond)<input type="number" id="pb-aantal-valmatten" min="0" step="1" value="${p.aantal_valmatten != null ? p.aantal_valmatten : ''}" /></label>
              <label>Piketten (zachte ondergrond)<input type="number" id="pb-aantal-piketten" min="0" step="1" value="${p.aantal_piketten != null ? p.aantal_piketten : ''}" /></label>
              <label>Zandzakken (harde ondergrond)<input type="number" id="pb-aantal-zandzakken" min="0" step="1" value="${p.aantal_zandzakken != null ? p.aantal_zandzakken : ''}" /></label>
              <label>Aantal motors<input type="number" id="pb-aantal-motors" min="0" step="1" value="${p.aantal_motors != null ? p.aantal_motors : ''}" /></label>
              <label>Verlengkabel standaard<input type="number" id="pb-verlengkabel-standaard" min="0" step="1" value="${p.verlengkabel_standaard != null ? p.verlengkabel_standaard : ''}" /></label>
              <label>Verlengkabel dubbel<input type="number" id="pb-verlengkabel-dubbel" min="0" step="1" value="${p.verlengkabel_dubbel != null ? p.verlengkabel_dubbel : ''}" /></label>
              <label>Opsteltijd (minuten, voor routeplanner)<input type="number" id="pb-opsteltijd" min="0" step="1" value="${p.gemiddelde_opsteltijd_minuten != null ? p.gemiddelde_opsteltijd_minuten : ''}" /></label>
            </div>
            <label>Overige benodigdheden<input type="text" id="pb-overige-benodigdheden" value="${p.overige_benodigdheden || ''}" placeholder="bv. Ballen + 2 stokken" /></label>
            <label>Opmerking materiaal<input type="text" id="pb-materiaal-opmerking" value="${p.materiaal_opmerking || ''}" placeholder="optioneel" /></label>
            <div class="form-acties">
              <button type="submit">Wijzigingen opslaan</button>
              <button type="button" id="btn-product-verwijderen" class="linkbtn gevaar">✕ Product verwijderen</button>
            </div>
            <p id="product-bewerken-fout" class="foutmelding"></p>
          </form>
        </div>
      </div>
      <div class="detail-kolom detail-kolom-rechts">
        <div class="paneel">
          <h4>Opties bij het boeken</h4>
          <p class="uitleg">Een keuzelijst die je zelf kiest bij het boeken van dit product, bv. "Met zwembadje" (met eventuele meerkost) of "Wit"/"Zwart". De meerkost van de gekozen optie telt automatisch mee in de prijs van die boeking. ★ = standaard, staat vooraf geselecteerd.</p>
          <label>Naam van de keuzelijst (optioneel, getoond bij het boeken)<input type="text" id="po-label" value="${p.optie_label || ''}" placeholder="bv. Zwembadje, Hoezen, Kleur" /></label>
          <button type="button" id="btn-optie-label-opslaan" class="linkbtn">Label opslaan</button>
          <div class="keuringen-lijst" style="margin-top:0.8rem">${optiesHtml}</div>
          <form id="form-optie-toevoegen" class="form-keuring-toevoegen">
            <label>Naam keuze<input type="text" id="po-naam" placeholder="bv. Met zwembadje" /></label>
            <label>Meerkost (€)<input type="number" id="po-meerkost" step="0.01" min="0" value="0" /></label>
            <label class="checkbox"><input type="checkbox" id="po-standaard" /> Standaard (vooraf geselecteerd)</label>
            <button type="submit">+ Toevoegen</button>
          </form>
          <p id="optie-fout" class="foutmelding"></p>
        </div>

        <div class="paneel">
          <h4>Logboek (controle/reiniging/herstelling)</h4>
          <p class="uitleg">Verplicht minstens ${LOGBOEK_MINIMUM_CONTROLES}x per jaar een controle/nazicht noteren (FOD-verplichting, een bevestigde plaatsing telt automatisch mee) — zie ook het overzicht onder "Logboek" in het menu.</p>
          <label class="checkbox"><input type="checkbox" id="pb-logboek-verplicht" ${p.logboek_verplicht ? 'checked' : ''} /> Dit product hoort thuis in het Logboek-overzicht</label>
          <p class="uitleg-klein" style="margin-top:0.2rem">Zet dit uit voor producten waar de FOD-verplichting niet op slaat (bv. feestmaterialen) — ze verdwijnen dan ook uit "Snel invoeren".</p>
          <p>
            <a href="/api/producten/${p.id}/logboek.pdf" target="_blank" rel="noopener" class="linkbtn">📄 Logboek afdrukken (laatste 5)</a>
            <a href="/api/producten/${p.id}/logboek.pdf?volledig=1" target="_blank" rel="noopener" class="linkbtn">📄 Volledig logboek</a>
          </p>
          <div class="keuringen-lijst">${logboekHtml}</div>
          <form id="form-logboek-toevoegen" class="form-keuring-toevoegen">
            ${logboekTypeCheckboxenHtml('lb')}
            <label>Datum<input type="date" id="lb-datum" value="${new Date().toISOString().slice(0, 10)}" /></label>
            <label>Uitgevoerd door<input type="text" id="lb-door" placeholder="naam" /></label>
            <label>Notitie<input type="text" id="lb-notitie" placeholder="optioneel" /></label>
            <button type="submit">+ Toevoegen</button>
          </form>
        </div>

        <div class="paneel">
          <h4>Keuringen / certificaten</h4>
          <div class="keuringen-lijst">${keuringenHtml}</div>
          <form id="form-keuring-toevoegen" class="form-keuring-toevoegen">
            <label>Type<input type="text" id="kt-type" placeholder="bv. jaarlijkse keuring" /></label>
            <label>Vervaldatum<input type="date" id="kt-vervaldatum" /></label>
            <button type="submit">+ Toevoegen</button>
          </form>
        </div>

        <div class="paneel">
          <h4>Certificaat-document</h4>
          <div id="certificaat-blok">${certificaatBlokHtml(p)}</div>
        </div>

        <div class="paneel">
          <h4>Origineel logboek (fabrikant)</h4>
          <p class="uitleg">Het papieren/PDF-logboek dat je bij aankoop kreeg — wordt automatisch ACHTERAAN het hierboven afgedrukte logboek-PDF toegevoegd, zodat je één samengevoegd document hebt bij een controle.</p>
          <div id="logboek-origineel-blok">${logboekOrigineelBlokHtml(p)}</div>
        </div>

        <div class="paneel">
          <h4>Infofiche / handleiding</h4>
          <div id="infofiche-blok">${infoficheBlokHtml(p)}</div>
        </div>
      </div>
    </div>
  `;

  koppelNieuweCategorieVeld('pb-categorie', 'pb-nieuwe-categorie-veld');

  document.getElementById('form-product-bewerken').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('product-bewerken-fout');
    elFout.textContent = '';
    try {
      const categorie = leesGekozenCategorie('pb-categorie', 'pb-nieuwe-categorie-naam');
      const afbeelding = document.getElementById('pb-afbeelding').value.trim();
      await api(`/api/producten/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({
          naam: document.getElementById('pb-naam').value,
          categorieen: [categorie],
          prijs: parseFloat(document.getElementById('pb-prijs').value) || 0,
          weekendprijs: document.getElementById('pb-weekendprijs').value !== '' ? parseFloat(document.getElementById('pb-weekendprijs').value) : null,
          afhaalprijs: document.getElementById('pb-afhaalprijs').value !== '' ? parseFloat(document.getElementById('pb-afhaalprijs').value) : null,
          afmetingen: document.getElementById('pb-afmetingen').value || null,
          afbeeldingen: afbeelding ? [afbeelding] : [],
          kostprijs: document.getElementById('pb-kostprijs').value !== '' ? parseFloat(document.getElementById('pb-kostprijs').value) : null,
          aankoopdatum: document.getElementById('pb-aankoopdatum').value || null,
          serienummer: document.getElementById('pb-serienummer').value.trim() || null,
          bouwjaar: document.getElementById('pb-bouwjaar').value !== '' ? parseInt(document.getElementById('pb-bouwjaar').value, 10) : null,
          max_boekingen_per_dag: parseInt(document.getElementById('pb-max-per-dag').value, 10) || 1,
          availability_buffer_dagen: parseInt(document.getElementById('pb-buffer-dagen').value, 10) || 0,
          deelt_voorraad_met_product_id: document.getElementById('pb-deelt-voorraad-met').value || null,
          zichtbaarheid: document.getElementById('pb-zichtbaarheid').value,
          logboek_verplicht: document.getElementById('pb-logboek-verplicht').checked,
          motor_type: document.getElementById('pb-motor-type').value || null,
          gewicht_kg: document.getElementById('pb-gewicht-kg').value !== '' ? parseFloat(document.getElementById('pb-gewicht-kg').value) : null,
          aantal_valmatten: document.getElementById('pb-aantal-valmatten').value !== '' ? parseInt(document.getElementById('pb-aantal-valmatten').value, 10) : null,
          aantal_piketten: document.getElementById('pb-aantal-piketten').value !== '' ? parseInt(document.getElementById('pb-aantal-piketten').value, 10) : null,
          aantal_zandzakken: document.getElementById('pb-aantal-zandzakken').value !== '' ? parseInt(document.getElementById('pb-aantal-zandzakken').value, 10) : null,
          aantal_motors: document.getElementById('pb-aantal-motors').value !== '' ? parseInt(document.getElementById('pb-aantal-motors').value, 10) : null,
          verlengkabel_standaard: document.getElementById('pb-verlengkabel-standaard').value !== '' ? parseInt(document.getElementById('pb-verlengkabel-standaard').value, 10) : null,
          verlengkabel_dubbel: document.getElementById('pb-verlengkabel-dubbel').value !== '' ? parseInt(document.getElementById('pb-verlengkabel-dubbel').value, 10) : null,
          gemiddelde_opsteltijd_minuten: document.getElementById('pb-opsteltijd').value !== '' ? parseInt(document.getElementById('pb-opsteltijd').value, 10) : null,
          overige_benodigdheden: document.getElementById('pb-overige-benodigdheden').value.trim() || null,
          materiaal_opmerking: document.getElementById('pb-materiaal-opmerking').value.trim() || null,
        }),
      });
      // Blijf op de pagina (zoals het boekingdossier) i.p.v. terug naar het
      // overzicht te springen — gewoon herladen in-place + een toast, zodat
      // Jonas meteen ziet dat het is opgeslagen zonder zijn plek kwijt te raken.
      toonToast('Wijzigingen opgeslagen');
      openProductDetail(productId);
      laadProductenOverzicht();
      laadProductenCache();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });

  document.getElementById('btn-product-verwijderen').addEventListener('click', async () => {
    const elFout = document.getElementById('product-bewerken-fout');
    elFout.textContent = '';
    if (!confirm(`"${p.naam}" definitief verwijderen? Dit kan niet ongedaan gemaakt worden.`)) return;
    try {
      await api(`/api/producten/${productId}`, { method: 'DELETE' });
      // Hier WEL terug naar het overzicht navigeren — het product bestaat
      // niet meer, dus hier verder blijven/herladen kan niet.
      wisselView(productDetailVorigeView);
      laadProductenOverzicht();
      laadProductenCache();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });

  document.getElementById('btn-optie-label-opslaan').addEventListener('click', async () => {
    const elFout = document.getElementById('optie-fout');
    elFout.textContent = '';
    try {
      await api(`/api/producten/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ optie_label: document.getElementById('po-label').value.trim() || null }),
      });
      toonToast('Label opgeslagen');
      laadProductenCache();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });

  document.getElementById('form-optie-toevoegen').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('optie-fout');
    elFout.textContent = '';
    const naam = document.getElementById('po-naam').value.trim();
    if (!naam) return;
    const meerkost = parseFloat(document.getElementById('po-meerkost').value) || 0;
    const standaard = document.getElementById('po-standaard').checked;
    try {
      await api(`/api/producten/${productId}/opties`, {
        method: 'POST',
        body: JSON.stringify({ naam, meerkost, standaard }),
      });
      openProductDetail(productId); // herladen zodat de nieuwe optie meteen zichtbaar is
      laadProductenCache();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });

  inhoud.querySelectorAll('.btn-optie-standaard').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/producten/opties/${btn.dataset.optieId}`, {
        method: 'PUT',
        body: JSON.stringify({ standaard: true }),
      });
      openProductDetail(productId);
      laadProductenCache();
    });
  });

  inhoud.querySelectorAll('.btn-optie-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Deze optie verwijderen? Boekingen waar deze al gekozen werd, blijven gewoon de gekozen naam/meerkost tonen.')) return;
      await api(`/api/producten/opties/${btn.dataset.optieId}`, { method: 'DELETE' });
      openProductDetail(productId);
      laadProductenCache();
    });
  });

  document.getElementById('form-keuring-toevoegen').addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = document.getElementById('kt-type').value.trim();
    const vervaldatum = document.getElementById('kt-vervaldatum').value;
    if (!type || !vervaldatum) return;
    await api(`/api/producten/${productId}/keuringen`, {
      method: 'POST',
      body: JSON.stringify({ type_keuring: type, vervaldatum }),
    });
    openProductDetail(productId); // herladen zodat de nieuwe keuring meteen zichtbaar is
  });

  document.getElementById('form-logboek-toevoegen').addEventListener('submit', async (e) => {
    e.preventDefault();
    const types = leesGekozenLogboekTypes('lb');
    const datum = document.getElementById('lb-datum').value;
    if (!types.length || !datum) return;
    const notitie = document.getElementById('lb-notitie').value.trim();
    const uitgevoerdDoor = document.getElementById('lb-door').value.trim();
    await api(`/api/producten/${productId}/logboek`, {
      method: 'POST',
      body: JSON.stringify({ types, datum, notitie: notitie || null, uitgevoerd_door: uitgevoerdDoor || null }),
    });
    openProductDetail(productId); // herladen zodat het nieuwe logboek-item meteen zichtbaar is
  });

  inhoud.querySelectorAll('.btn-logboek-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Dit logboek-item verwijderen?')) return;
      await api(`/api/producten/logboek/${btn.dataset.logboekId}`, { method: 'DELETE' });
      openProductDetail(productId);
    });
  });

  koppelCertificaatBlok(productId);
  koppelInfoficheBlok(productId);
  koppelLogboekOrigineelBlok(productId);

  // Zie de uitleg bovenaan deze functie — enkel bij een echte navigatie
  // effectief omschakelen.
  if (navigeertNaarDetail) wisselView('product-detail');
}

// ============================================================
// LOGBOEK-OVERZICHT + TERUGVERDIEND (zie src/routes/producten.js:
// GET /logboek-overzicht en GET /terugverdiend-overzicht) — op vraag van
// Jonas na een FOD-controle: in één oogopslag zien welke springkastelen
// achterstaan op de verplichte nazichten, zonder elk product apart te hoeven
// openen. "Snel invoeren" bovenaan is voor het praktische geval "ik heb
// vandaag 3 kastelen gereinigd" — product kiezen + toevoegen, formulier
// blijft staan voor de volgende. Een rij aanklikken opent de volledige
// historiek van dat product (openLogboekDetail, niet de hele productfiche).
// ============================================================
async function laadLogboekOverzicht() {
  const data = await api('/api/producten/logboek-overzicht');
  document.getElementById('logboek-minimum').textContent = data.minimum_per_jaar;

  // Select voor "Snel invoeren" vullen — behoudt de huidig gekozen waarde
  // over een herlaad heen (na toevoegen) zodat die niet steeds terugspringt
  // naar het eerste product in de lijst.
  const lsProduct = document.getElementById('ls-product');
  const huidigeKeuze = lsProduct.value;
  lsProduct.innerHTML = data.producten.map((p) => `<option value="${p.id}">${p.naam}</option>`).join('');
  if (huidigeKeuze && data.producten.some((p) => p.id === huidigeKeuze)) lsProduct.value = huidigeKeuze;

  const tabelLogboek = document.getElementById('tabel-logboek-overzicht');
  tabelLogboek.innerHTML = data.producten.map((p) => `
    <tr>
      <td>${p.naam}</td>
      <td class="${p.voldoet_aan_minimum ? 'logboek-ok' : 'logboek-waarschuwing'}">
        ${p.aantal_controles_dit_jaar} / ${data.minimum_per_jaar}${p.voldoet_aan_minimum ? ' ✓' : ' ⚠️'}
      </td>
      <td>${p.laatste_controle ? fmtDatum(p.laatste_controle) : '—'}</td>
      <td>${p.laatste_plaatsing ? fmtDatum(p.laatste_plaatsing) : '—'}</td>
      <td>${p.laatste_reiniging ? fmtDatum(p.laatste_reiniging) : '—'}</td>
      <td>${p.laatste_herstelling ? fmtDatum(p.laatste_herstelling) : '—'}</td>
      <td><button type="button" class="linkbtn btn-logboek-open-product" data-product-id="${p.id}">Openen →</button></td>
    </tr>
  `).join('') || '<tr><td colspan="7" class="leeg-bericht">Geen producten gevonden.</td></tr>';

  tabelLogboek.querySelectorAll('.btn-logboek-open-product').forEach((btn) => {
    btn.addEventListener('click', () => openLogboekDetail(btn.dataset.productId));
  });

  // Badge op de menuknop: aantal producten dat nog niet aan het minimum zit —
  // zelfde soort signalering als bij Aanvragen/Online bevestigd elders.
  const aantalAchterstallig = data.producten.filter((p) => !p.voldoet_aan_minimum).length;
  const badge = document.getElementById('badge-logboek');
  badge.hidden = aantalAchterstallig === 0;
  badge.textContent = aantalAchterstallig;
}

// Statisch formulier (staat vast in index.html, wordt niet herladen via
// innerHTML) — listener dus één keer op module-niveau registreren, zelfde
// patroon als de andere vaste formulieren in dit bestand (niet opnieuw
// binden telkens laadLogboekOverzicht() draait, anders stapelen de
// listeners op).
document.getElementById('ls-datum').value = new Date().toISOString().slice(0, 10);
// #ls-type-keuze is een statische, lege <div> in index.html — de checkbox-
// groep wordt hier één keer opgebouwd (zelfde reden als de listener
// hieronder maar één keer geregistreerd wordt: dit formulier wordt nooit
// opnieuw via innerHTML vervangen).
document.getElementById('ls-type-keuze').innerHTML = logboekTypeCheckboxenHtml('ls');
document.getElementById('form-logboek-snel').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('logboek-snel-fout');
  elFout.textContent = '';
  const productId = document.getElementById('ls-product').value;
  const types = leesGekozenLogboekTypes('ls');
  const datum = document.getElementById('ls-datum').value;
  const notitieEl = document.getElementById('ls-notitie');
  const uitgevoerdDoor = document.getElementById('ls-door').value.trim();
  if (!productId || !types.length || !datum) { elFout.textContent = 'Kies een product, minstens één type en een datum.'; return; }
  try {
    await api(`/api/producten/${productId}/logboek`, {
      method: 'POST',
      body: JSON.stringify({ types, datum, notitie: notitieEl.value.trim() || null, uitgevoerd_door: uitgevoerdDoor || null }),
    });
    toonToast('Toegevoegd aan logboek');
    notitieEl.value = '';
    LOGBOEK_TYPES.forEach((t) => { document.getElementById(`ls-type-${t}`).checked = false; });
    await laadLogboekOverzicht();
  } catch (err) {
    elFout.textContent = err.message;
  }
});

// Focust de logboek-detailweergave van één product — status (certificaat/
// handleiding/staat), logboek afdrukken, en de volledige historiek met een
// invoerformulier erboven. Bewust NIET de volledige productfiche (prijzen/
// materiaal/motor) — dat blijft via "Volledige productfiche bewerken →" of
// de Producten-pagina zelf.
async function openLogboekDetail(productId) {
  // Zelfde "onthoud vanwaar je kwam"-patroon als openProductDetail hierboven —
  // beide delen dezelfde pagina/container, dus dezelfde navigeertNaarDetail-check.
  const navigeertNaarDetail = document.getElementById('view-product-detail').hidden;
  if (navigeertNaarDetail) {
    productDetailVorigeView = huidigeViewNaam();
  }
  const p = await api(`/api/producten/${productId}`);
  const inhoud = document.getElementById('product-detail-inhoud');

  const staat = p.staat || 'proper';
  const logboekHtml = (p.logboek || [])
    .map((l) => `<div class="keuring-item">
        <span>${LOGBOEK_TYPE_LABELS[l.type] || l.type} — ${fmtDatum(l.datum)}${l.uitgevoerd_door ? ` — door ${l.uitgevoerd_door}` : ''}${l.notitie ? ` (${l.notitie})` : ''}</span>
        <button type="button" class="linkbtn gevaar btn-logboek-verwijderen" data-logboek-id="${l.id}" title="Verwijderen">✕</button>
      </div>`)
    .join('') || '<p class="leeg-bericht">Nog geen logboek-items toegevoegd.</p>';

  inhoud.innerHTML = `
    <h3>${p.naam} — Logboek</h3>
    <div class="paneel">
      <p class="uitleg">
        Certificaat: ${p.certificaat_bestandsnaam ? `${p.certificaat_bestandsnaam} (${fmtDatum(p.certificaat_upload_op)})` : 'nog niet geüpload'}
        · Handleiding: ${p.infofiche_bestandsnaam ? `${p.infofiche_bestandsnaam} (${fmtDatum(p.infofiche_upload_op)})` : 'nog niet geüpload'}
        · Staat: <span class="staat-badge ${staat}">${staat === 'proper' ? 'Proper' : 'Nat/vuil'}</span>
      </p>
      <p>
        <a href="/api/producten/${p.id}/logboek.pdf" target="_blank" rel="noopener" class="linkbtn">📄 Logboek afdrukken (laatste 5, voor FOD-controle)</a>
        <a href="/api/producten/${p.id}/logboek.pdf?volledig=1" target="_blank" rel="noopener" class="linkbtn">📄 Volledig logboek (alle regels)</a>
        <button type="button" class="linkbtn" id="btn-logboek-detail-volledig">Volledige productfiche bewerken →</button>
      </p>

      <h4>Nieuwe invoer</h4>
      <form id="form-logboek-toevoegen-detail" class="form-keuring-toevoegen">
        ${logboekTypeCheckboxenHtml('lbd')}
        <label>Datum<input type="date" id="lbd-datum" value="${new Date().toISOString().slice(0, 10)}" /></label>
        <label>Uitgevoerd door<input type="text" id="lbd-door" placeholder="naam" /></label>
        <label>Notitie<input type="text" id="lbd-notitie" placeholder="optioneel" /></label>
        <button type="submit">+ Toevoegen</button>
      </form>
      <p id="logboek-detail-fout" class="foutmelding"></p>

      <h4>Historiek</h4>
      <div class="keuringen-lijst">${logboekHtml}</div>
    </div>
  `;

  document.getElementById('btn-logboek-detail-volledig').addEventListener('click', () => {
    openProductDetail(productId);
  });

  document.getElementById('form-logboek-toevoegen-detail').addEventListener('submit', async (e) => {
    e.preventDefault();
    const elFout = document.getElementById('logboek-detail-fout');
    elFout.textContent = '';
    const types = leesGekozenLogboekTypes('lbd');
    const datum = document.getElementById('lbd-datum').value;
    const notitie = document.getElementById('lbd-notitie').value.trim();
    const uitgevoerdDoor = document.getElementById('lbd-door').value.trim();
    if (!types.length || !datum) { elFout.textContent = 'Kies minstens één type en een datum.'; return; }
    try {
      await api(`/api/producten/${productId}/logboek`, {
        method: 'POST',
        body: JSON.stringify({ types, datum, notitie: notitie || null, uitgevoerd_door: uitgevoerdDoor || null }),
      });
      toonToast('Toegevoegd aan logboek');
      await openLogboekDetail(productId);
      laadLogboekOverzicht();
    } catch (err) {
      elFout.textContent = err.message;
    }
  });

  inhoud.querySelectorAll('.btn-logboek-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Dit logboek-item verwijderen?')) return;
      await api(`/api/producten/logboek/${btn.dataset.logboekId}`, { method: 'DELETE' });
      await openLogboekDetail(productId);
      laadLogboekOverzicht();
    });
  });

  if (navigeertNaarDetail) wisselView('product-detail');
}

async function laadTerugverdiendOverzicht() {
  const rijen = await api('/api/producten/terugverdiend-overzicht');
  const tabel = document.getElementById('tabel-terugverdiend-overzicht');
  tabel.innerHTML = rijen.map((p) => `
    <tr>
      <td>${p.naam}</td>
      <td>${p.aankoopdatum ? fmtDatum(p.aankoopdatum) : '—'}</td>
      <td>${fmtEuro(p.kostprijs)}</td>
      <td>${fmtEuro(p.omzet)}</td>
      <td class="${p.terugverdiend ? 'logboek-ok' : ''}">
        ${p.percentage_terugverdiend != null ? `${p.percentage_terugverdiend}%` : '—'}${p.terugverdiend ? ' ✓' : ''}
      </td>
    </tr>
  `).join('') || '<tr><td colspan="5" class="leeg-bericht">Nog geen product met een kostprijs ingevuld.</td></tr>';
}

// ============================================================
// WEBSITE-FORMULIER (test-koppeling) — toont ruwe inzendingen die via de
// webhook binnenkomen (bv. vanuit Gravity Forms), enkel ter observatie. Er
// wordt hier bewust nog niets automatisch omgezet in een aanvraag/boeking.
// ============================================================
function fmtDatumTijd(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('nl-BE', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// Best-effort: probeer een klantnaam te herkennen in de ruwe formulierdata,
// puur voor een leesbaar kaartopschrift — de rest van de velden tonen we
// hieronder gewoon allemaal, ongeacht hoe Gravity Forms ze precies noemt.
function raadWebinzendingTitel(data) {
  const voornaam = data['Voornaam'] || data.voornaam || '';
  const achternaam = data['Achternaam'] || data.achternaam || '';
  const naam = `${voornaam} ${achternaam}`.trim();
  return naam || data['Product'] || data.product || 'Website-inzending';
}

// ============================================================
// INSTELLINGEN (systeemkoppelingen)
// ============================================================
async function laadInstellingen() {
  const versieEl = document.getElementById('instellingen-versie');
  try {
    const gezondheid = await api('/api/gezondheid');
    versieEl.textContent = gezondheid.versie
      ? `v${gezondheid.versie} — bijgewerkt op ${fmtDatum(gezondheid.gewijzigd_op)}`
      : 'Onbekend (oudere versie zonder versie-info)';
  } catch (err) {
    versieEl.textContent = 'Kon versie niet ophalen — ' + err.message;
  }

  const meldingNietGeconfigureerd = document.getElementById('instellingen-sync-niet-geconfigureerd');
  const knop = document.getElementById('btn-sync-leveringen-app');
  const resultaat = document.getElementById('instellingen-sync-resultaat');
  resultaat.hidden = true;
  try {
    const status = await api('/api/sync/leveringen-app/status');
    meldingNietGeconfigureerd.hidden = !!status.geconfigureerd;
    knop.disabled = !status.geconfigureerd;
  } catch (err) {
    meldingNietGeconfigureerd.hidden = true;
  }
  await laadMailTemplates();
  renderMailTemplatesInstellingen();
  await laadHandtekening();
  laadEigenHandtekening();
}

// ============================================================
// E-MAILTEMPLATES (Instellingen) — beheer van de sjablonen die vanuit een
// boekingdossier verstuurd kunnen worden: ofwel via één van de 4 vaste
// sneltoetsen bovenaan het dossier (ROL_LABELS hieronder, zie dossierSnelknopHtml()
// en de .dossier-snelknop-mail-listeners in openDetail()), ofwel vrij via de lijst
// bij Communicatie.
// Opmaak gebeurt via Quill (CDN, zie index.html) i.p.v. een platte textarea —
// editor.root.innerHTML is de echte HTML die uiteindelijk verstuurd wordt.
// ============================================================
const ROL_LABELS = {
  aanvraag_bevestiging: 'Knop 1 — Aanvraagbevestiging',
  betaalverzoek: 'Knop 2 — Betaalverzoek',
  reservatie_bevestiging: 'Knop 3 — Reservatiebevestiging',
  review_verzoek: 'Knop 4 — Review-verzoek',
  informatie_verzenden: 'Knop 5 — Informatie verzenden (logboek + certificaten)',
  weigering: 'Weigeringsmail (bij "Weigeren" van een aanvraag)',
  klant_zelfbevestiging: 'Automatische mail (als de klant zelf bevestigt via de knop in de e-mail)',
};

function maakRijkeTekstEditor(container, initieelHtml) {
  const editor = new Quill(container, {
    theme: 'snow',
    modules: {
      toolbar: [
        ['bold', 'italic', 'underline'],
        [{ list: 'ordered' }, { list: 'bullet' }],
        ['link', 'image'],
        [{ color: [] }],
        ['clean'],
      ],
    },
  });
  if (initieelHtml) editor.root.innerHTML = initieelHtml;
  return editor;
}

// Rollen die al door een ANDERE template bezet zijn, mag je hier niet nog eens
// kiezen (de databank zou het toch weigeren, maar dit is duidelijker dan
// pas na het opslaan een foutmelding te krijgen).
function rolOptiesHtml(huidigeRol, eigenTemplateId) {
  const bezetteRollen = MAIL_TEMPLATES.filter((t) => t.rol && t.id !== eigenTemplateId).map((t) => t.rol);
  const opties = ['<option value="">Geen (enkel via de vrije lijst bij Communicatie)</option>']
    .concat(Object.entries(ROL_LABELS).map(([rol, label]) => {
      const bezet = bezetteRollen.includes(rol);
      return `<option value="${rol}" ${rol === huidigeRol ? 'selected' : ''} ${bezet ? 'disabled' : ''}>${label}${bezet ? ' — al in gebruik' : ''}</option>`;
    }));
  return opties.join('');
}

function renderMailTemplatesInstellingen() {
  const container = document.getElementById('lijst-mail-templates');
  if (!MAIL_TEMPLATES.length) {
    container.innerHTML = '<p class="leeg-bericht">Nog geen templates.</p>';
    return;
  }
  container.innerHTML = MAIL_TEMPLATES.map((t) => `
    <details class="paneel">
      <summary>${t.naam}${t.rol ? ` <span class="details-badge details-badge-neutraal">${ROL_LABELS[t.rol]}</span>` : ''}</summary>
      <div class="paneel-inhoud">
        <form class="form-template-bewerken" data-id="${t.id}">
          <label>Naam<input type="text" class="tpl-naam" value="${(t.naam || '').replace(/"/g, '&quot;')}" required /></label>
          <label>Onderwerp<input type="text" class="tpl-onderwerp" value="${(t.onderwerp || '').replace(/"/g, '&quot;')}" required /></label>
          <label>Dossierknop<select class="tpl-rol">${rolOptiesHtml(t.rol, t.id)}</select></label>
          <label>Inhoud</label>
          <div class="rijke-tekst-editor"><div class="tpl-inhoud-editor" data-id="${t.id}"></div></div>
          <div class="form-acties">
            <button type="submit">Opslaan</button>
            <button type="button" class="linkbtn gevaar btn-template-verwijderen" data-id="${t.id}" data-naam="${(t.naam || '').replace(/"/g, '&quot;')}">🗑 Verwijderen</button>
          </div>
          <p class="foutmelding tpl-fout"></p>
        </form>
      </div>
    </details>
  `).join('');

  // Eén Quill-editor per template — bijgehouden in een Map (i.p.v. op het
  // element zelf) zodat de submit-handler hieronder er zo aan kan.
  const editorsPerTemplate = new Map();
  container.querySelectorAll('.tpl-inhoud-editor').forEach((el) => {
    const template = MAIL_TEMPLATES.find((t) => t.id === el.dataset.id);
    editorsPerTemplate.set(el.dataset.id, maakRijkeTekstEditor(el, template ? template.inhoud : ''));
  });

  container.querySelectorAll('.form-template-bewerken').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const elFout = form.querySelector('.tpl-fout');
      elFout.textContent = '';
      try {
        await api(`/api/mail-templates/${form.dataset.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            naam: form.querySelector('.tpl-naam').value.trim(),
            onderwerp: form.querySelector('.tpl-onderwerp').value.trim(),
            inhoud: editorsPerTemplate.get(form.dataset.id).root.innerHTML,
            rol: form.querySelector('.tpl-rol').value || null,
          }),
        });
        toonToast('Template opgeslagen');
        await laadMailTemplates();
        renderMailTemplatesInstellingen();
      } catch (err) {
        elFout.textContent = err.message;
      }
    });
  });
  container.querySelectorAll('.btn-template-verwijderen').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Template "${btn.dataset.naam}" verwijderen?`)) return;
      try {
        await api(`/api/mail-templates/${btn.dataset.id}`, { method: 'DELETE' });
        await laadMailTemplates();
        renderMailTemplatesInstellingen();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// De "nieuwe template"-editor staat buiten #lijst-mail-templates (dus wordt
// niet elke render vervangen) — dus maar één keer aanmaken, bij het opstarten.
const nieuweTemplateEditor = maakRijkeTekstEditor(document.getElementById('nt-inhoud-editor'));

document.getElementById('form-nieuwe-template').addEventListener('submit', async (e) => {
  e.preventDefault();
  const elFout = document.getElementById('nieuwe-template-fout');
  elFout.textContent = '';
  try {
    await api('/api/mail-templates', {
      method: 'POST',
      body: JSON.stringify({
        naam: document.getElementById('nt-naam').value.trim(),
        onderwerp: document.getElementById('nt-onderwerp').value.trim(),
        inhoud: nieuweTemplateEditor.root.innerHTML,
        rol: document.getElementById('nt-rol').value || null,
      }),
    });
    document.getElementById('form-nieuwe-template').reset();
    nieuweTemplateEditor.setText('');
    document.getElementById('nt-rol').value = '';
    document.getElementById('nieuwe-template-details').open = false;
    await laadMailTemplates();
    renderMailTemplatesInstellingen();
  } catch (err) {
    elFout.textContent = err.message;
  }
});

// ============================================================
// E-MAILHANDTEKENING (Instellingen) — één gedeelde handtekening, automatisch
// onderaan elke template-mail geplakt (zie utils/mailTemplates.js/boekingen.js
// server-side). Bewust GEEN Quill hier: Quill zou een geplakte (Outlook-)
// handtekening herleiden tot enkel de opmaak die zijn eigen toolbar kent, en zo
// net de bedoeling (exact dezelfde opmaak/logo) missen. In plaats daarvan een
// kaal contenteditable-vak (native plak-gedrag van de browser blijft behouden)
// met een "HTML-bron bewerken"-toggle voor wie de code zelf wil bijschaven.
// ============================================================
const handtekeningEditor = document.getElementById('handtekening-editor');
const handtekeningBron = document.getElementById('handtekening-bron');
const btnHandtekeningBronToggle = document.getElementById('btn-handtekening-bron-toggle');

async function laadHandtekening() {
  try {
    const { html } = await api('/api/mail-templates/handtekening');
    handtekeningEditor.innerHTML = html || '';
    handtekeningBron.value = html || '';
  } catch (err) {
    // Stil falen (bv. nog niet ingelogd bij eerste laadbeurt) — Instellingen
    // blijft verder gewoon bruikbaar, dit is een klein extraatje.
  }
}

// Bron-modus toont de ruwe HTML in een textarea i.p.v. het visuele vak — bij
// het wisselen wordt de inhoud van de ene naar de andere overgenomen, zodat
// een aanpassing in de bron ook meteen zichtbaar is in het voorbeeld en omgekeerd.
btnHandtekeningBronToggle.addEventListener('click', () => {
  const naarBron = handtekeningBron.hidden;
  if (naarBron) {
    handtekeningBron.value = handtekeningEditor.innerHTML;
    handtekeningEditor.hidden = true;
    handtekeningBron.hidden = false;
    btnHandtekeningBronToggle.textContent = '👁 Voorbeeld tonen';
  } else {
    handtekeningEditor.innerHTML = handtekeningBron.value;
    handtekeningEditor.hidden = false;
    handtekeningBron.hidden = true;
    btnHandtekeningBronToggle.textContent = '</> HTML-bron bewerken';
  }
});

document.getElementById('btn-handtekening-opslaan').addEventListener('click', async () => {
  const elFout = document.getElementById('handtekening-fout');
  const elResultaat = document.getElementById('handtekening-resultaat');
  elFout.textContent = '';
  elResultaat.hidden = true;
  // Altijd opslaan wat er nu zichtbaar/actief staat (bron-textarea als die
  // open staat, anders het visuele vak) — zodat een niet-toegepaste
  // bronwijziging niet stilzwijgend verloren gaat.
  const html = handtekeningBron.hidden ? handtekeningEditor.innerHTML : handtekeningBron.value;
  try {
    await api('/api/mail-templates/handtekening', { method: 'PUT', body: JSON.stringify({ html }) });
    handtekeningEditor.innerHTML = html;
    handtekeningBron.value = html;
    elResultaat.hidden = false;
    elResultaat.textContent = '✓ Handtekening opgeslagen.';
  } catch (err) {
    elFout.textContent = err.message;
  }
});

// Eigen (per-gebruiker) handtekening — zelfde bewerk-patroon als hierboven,
// maar bewaart voor de eigen, ingelogde account (zie migratie 033 / PUT
// /api/auth/mijn-handtekening) en overschrijft daarmee enkel voor die
// gebruiker de gedeelde standaard hierboven.
const eigenHandtekeningEditor = document.getElementById('eigen-handtekening-editor');
const eigenHandtekeningBron = document.getElementById('eigen-handtekening-bron');
const btnEigenHandtekeningBronToggle = document.getElementById('btn-eigen-handtekening-bron-toggle');

function laadEigenHandtekening() {
  const naamBadge = document.getElementById('eigen-handtekening-naam');
  naamBadge.textContent = huidigeGebruiker ? `(${huidigeGebruiker.naam})` : '';
  const html = (huidigeGebruiker && huidigeGebruiker.email_handtekening) || '';
  eigenHandtekeningEditor.innerHTML = html;
  eigenHandtekeningBron.value = html;
}

btnEigenHandtekeningBronToggle.addEventListener('click', () => {
  const naarBron = eigenHandtekeningBron.hidden;
  if (naarBron) {
    eigenHandtekeningBron.value = eigenHandtekeningEditor.innerHTML;
    eigenHandtekeningEditor.hidden = true;
    eigenHandtekeningBron.hidden = false;
    btnEigenHandtekeningBronToggle.textContent = '👁 Voorbeeld tonen';
  } else {
    eigenHandtekeningEditor.innerHTML = eigenHandtekeningBron.value;
    eigenHandtekeningEditor.hidden = false;
    eigenHandtekeningBron.hidden = true;
    btnEigenHandtekeningBronToggle.textContent = '</> HTML-bron bewerken';
  }
});

async function bewaarEigenHandtekening(html) {
  const elFout = document.getElementById('eigen-handtekening-fout');
  const elResultaat = document.getElementById('eigen-handtekening-resultaat');
  elFout.textContent = '';
  elResultaat.hidden = true;
  try {
    await api('/api/auth/mijn-handtekening', { method: 'PUT', body: JSON.stringify({ html }) });
    eigenHandtekeningEditor.innerHTML = html;
    eigenHandtekeningBron.value = html;
    if (huidigeGebruiker) huidigeGebruiker.email_handtekening = html;
    elResultaat.hidden = false;
    elResultaat.textContent = html ? '✓ Eigen handtekening opgeslagen.' : '✓ Gewist — je mails gebruiken nu terug de standaard.';
  } catch (err) {
    elFout.textContent = err.message;
  }
}

document.getElementById('btn-eigen-handtekening-opslaan').addEventListener('click', () => {
  const html = eigenHandtekeningBron.hidden ? eigenHandtekeningEditor.innerHTML : eigenHandtekeningBron.value;
  bewaarEigenHandtekening(html);
});

document.getElementById('btn-eigen-handtekening-wissen').addEventListener('click', () => {
  if (!confirm('Eigen handtekening wissen? Je mails gebruiken dan terug de standaard handtekening.')) return;
  eigenHandtekeningBron.hidden = true;
  eigenHandtekeningEditor.hidden = false;
  btnEigenHandtekeningBronToggle.textContent = '</> HTML-bron bewerken';
  bewaarEigenHandtekening('');
});

document.getElementById('btn-sync-leveringen-app').addEventListener('click', async () => {
  const knop = document.getElementById('btn-sync-leveringen-app');
  const resultaat = document.getElementById('instellingen-sync-resultaat');
  knop.disabled = true;
  const oorspronkelijkeTekst = knop.textContent;
  knop.textContent = 'Synchroniseren...';
  resultaat.hidden = true;
  try {
    const data = await api('/api/sync/leveringen-app', { method: 'POST' });
    const onherkend = (data.onherkendeVoertuigen || []).length
      ? ` Let op — niet-herkende voertuignaam in de leveringen-app: ${data.onherkendeVoertuigen.join(', ')}.`
      : '';
    const fouten = (data.fouten || []).length ? ` (${data.fouten.length} fout(en), zie console)` : '';
    if ((data.fouten || []).length) console.error('Sync-fouten:', data.fouten);
    const teruggekoppeld = data.statusTeruggekoppeld ? ` "Voltooid"-status van ${data.statusTeruggekoppeld} boeking(en) teruggehaald.` : '';
    resultaat.textContent = `${data.verstuurd} boeking(en) verstuurd — ${data.aangemaakt} nieuw, ${data.bijgewerkt} bijgewerkt.${teruggekoppeld}${onherkend}${fouten}`;
    resultaat.className = 'melding ok';
    resultaat.hidden = false;
  } catch (err) {
    resultaat.textContent = err.message;
    resultaat.className = 'melding fout';
    resultaat.hidden = false;
  } finally {
    knop.disabled = false;
    knop.textContent = oorspronkelijkeTekst;
  }
});

document.getElementById('btn-sync-website').addEventListener('click', async () => {
  const knop = document.getElementById('btn-sync-website');
  const resultaat = document.getElementById('instellingen-website-sync-resultaat');
  knop.disabled = true;
  const oorspronkelijkeTekst = knop.textContent;
  knop.textContent = 'Synchroniseren...';
  resultaat.hidden = true;
  try {
    const data = await api('/api/sync/website', { method: 'POST' });
    const onbekend = (data.unknown || []).length
      ? ` Let op — ${data.unknown.length} onherkende productnaam/namen (komen niet overeen met een producttitel/alias op de website): ${data.unknown.map((u) => `${u.name} (${u.count}x)`).join(', ')}.`
      : '';
    resultaat.textContent = `${data.verstuurd} boeking(en) verstuurd — ${data.mapped} gekoppeld, ${data.inserted} blokkering(en) toegevoegd, ${data.ignored} genegeerd.${onbekend}`;
    resultaat.className = (data.unknown || []).length ? 'melding fout' : 'melding ok';
    resultaat.hidden = false;
  } catch (err) {
    resultaat.textContent = err.message;
    resultaat.className = 'melding fout';
    resultaat.hidden = false;
  } finally {
    knop.disabled = false;
    knop.textContent = oorspronkelijkeTekst;
  }
});

// ============================================================
// STATISTIEKEN
// ============================================================
let statHuidigJaar = null;

function statEscapeHtml(s) {
  return (s || '').toString().replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Kolomgrafiek "Reservaties per maand" — 12 kolommen die vanaf dezelfde
// basislijn omhoog groeien, hoogte relatief t.o.v. de drukste maand. Bij
// "geen enkele boeking bevestigd dit jaar" krijgt elke kolom een minimale,
// duidelijk grijze streep i.p.v. een misleidend lege grafiek.
// Een "mooi" afgerond maximum voor de y-as (bv. 237 -> 250, 1842 -> 2000),
// zodat de gridlines op ronde getallen vallen i.p.v. willekeurige waarden.
function statBerekenNiceMax(waarde) {
  if (waarde <= 0) return 10;
  const stap = waarde <= 20 ? 5 : waarde <= 50 ? 10 : waarde <= 100 ? 20 : waarde <= 300 ? 50 : waarde <= 1000 ? 100 : waarde <= 3000 ? 500 : 1000;
  return Math.ceil(waarde / stap) * stap;
}

// Lijngrafiek (i.p.v. gegroepeerde kolommen) voor "Reservaties per maand" —
// op vraag van Jonas, die exact zo'n lijngrafiek (jaar-over-jaar, elke lijn
// een eigen kleur) uit zijn vorige systeem liet zien: een trend volgen is
// met lijnen veel duidelijker af te lezen dan met kolommen naast elkaar,
// zeker met twaalf maanden op de x-as. Optioneel (toonVergelijking) een
// tweede lijn (vorig jaar) erbij, zelfde schaal (max over beide jaren).
// Kleuren (blauw/oranje) herbruikt uit de bestaande legende hiernaast —
// gevalideerd als kleurenblind-veilig paar (zie dataviz-skill).
function statRenderLijngrafiekPerMaand(perMaand, perMaandVorigJaar, toonVergelijking, huidigJaarLabel, vorigJaarLabel) {
  const W = 760;
  const H = 300;
  const marge = { boven: 26, rechts: 16, onder: 34, links: 38 };
  const breedte = W - marge.links - marge.rechts;
  const hoogte = H - marge.boven - marge.onder;

  const reeksen = toonVergelijking ? perMaand.concat(perMaandVorigJaar) : perMaand;
  const niceMax = statBerekenNiceMax(Math.max(1, ...reeksen.map((m) => m.aantal)));
  const x = (i) => marge.links + (i / (perMaand.length - 1)) * breedte;
  const y = (waarde) => marge.boven + hoogte - (waarde / niceMax) * hoogte;

  // data-jaar/-maand/-aantal i.p.v. een <title>-tooltip: zie
  // statBindLijnTooltip hieronder, die op hover een eigen gestileerde
  // tooltip toont (op vraag van Jonas, naar het voorbeeld van een
  // gelijkaardig "Bookings By Month"-scherm dat hij liet zien) i.p.v. de
  // trage/onopvallende browser-eigen title-tooltip.
  const puntenNaarPolylineEnPunten = (reeks, labelJaar, reeksKlasse) => {
    const polylinePunten = reeks.map((m, i) => `${x(i).toFixed(1)},${y(m.aantal).toFixed(1)}`).join(' ');
    const punten = reeks.map((m, i) => `<circle class="stat-lijn-punt stat-lijn-punt-${reeksKlasse}" data-jaar="${statEscapeHtml(labelJaar)}" data-maand="${statEscapeHtml(m.label)}" data-aantal="${m.aantal}" cx="${x(i).toFixed(1)}" cy="${y(m.aantal).toFixed(1)}" r="8" fill="transparent"></circle>`).join('');
    const stippen = reeks.map((m, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(m.aantal).toFixed(1)}" r="3"></circle>`).join('');
    return { polylinePunten, punten, stippen };
  };

  const huidig = puntenNaarPolylineEnPunten(perMaand, huidigJaarLabel, 'huidig');
  const vorig = toonVergelijking ? puntenNaarPolylineEnPunten(perMaandVorigJaar, vorigJaarLabel, 'vorig') : null;

  // 4 horizontale gridlines (0, 1/3, 2/3, max) met waarde-labels.
  const gridlines = [0, niceMax / 3, (niceMax / 3) * 2, niceMax].map((waarde) => {
    const gy = y(waarde).toFixed(1);
    return `
      <line x1="${marge.links}" y1="${gy}" x2="${W - marge.rechts}" y2="${gy}" class="stat-lijn-grid" />
      <text x="${marge.links - 8}" y="${gy}" class="stat-lijn-as-label" text-anchor="end" dominant-baseline="middle">${Math.round(waarde)}</text>`;
  }).join('');

  const maandLabels = perMaand.map((m, i) => `<text x="${x(i).toFixed(1)}" y="${H - 10}" class="stat-lijn-as-label" text-anchor="middle">${m.label}</text>`).join('');

  // Geen cijfer op elk punt (dat botst al snel, zeker waar de twee lijnen
  // dicht bij elkaar liggen) — enkel het laatste bekende punt van elke lijn
  // krijgt een label, zodat de actuele stand in één oogopslag te zien is.
  // Exacte waarde per maand: zie de title-tooltip op elk punt (hover).
  // Altijd in neutrale tekstkleur, nooit in de lijnkleur (identiteit zit al
  // in de lijn/legende).
  const laatsteLabel = (reeks, dy) => {
    let laatsteIndex = -1;
    reeks.forEach((m, i) => { if (m.aantal > 0) laatsteIndex = i; });
    if (laatsteIndex === -1) return '';
    const m = reeks[laatsteIndex];
    return `<text x="${(x(laatsteIndex) + 8).toFixed(1)}" y="${(y(m.aantal) + dy).toFixed(1)}" class="stat-lijn-waarde-label" text-anchor="start">${m.aantal}</text>`;
  };
  const huidigeLabels = laatsteLabel(perMaand, -8);
  const vorigeLabels = toonVergelijking ? laatsteLabel(perMaandVorigJaar, 14) : '';

  return `
    <svg viewBox="0 0 ${W} ${H}" class="stat-lijn-svg" role="img" aria-label="Reservaties per maand, ${huidigJaarLabel}${toonVergelijking ? ' vergeleken met ' + vorigJaarLabel : ''}">
      ${gridlines}
      ${maandLabels}
      ${toonVergelijking ? `<polyline points="${vorig.polylinePunten}" class="stat-lijn stat-lijn-vorig" /><g class="stat-lijn-stip stat-lijn-stip-vorig">${vorig.stippen}</g>${vorig.punten}` : ''}
      <polyline points="${huidig.polylinePunten}" class="stat-lijn stat-lijn-huidig" />
      <g class="stat-lijn-stip stat-lijn-stip-huidig">${huidig.stippen}</g>
      ${huidig.punten}
      ${huidigeLabels}
      ${vorigeLabels}
    </svg>`;
}

// Eigen (gestileerde) hover-tooltip voor de punten in de lijngrafiek
// hierboven — Jonas liet een voorbeeldscherm zien ("Bookings By Month") met
// precies zo'n eenvoudig kadertje op hover (jaar + "maand : aantal") en
// vroeg om het "echt zo verfijnd" te houden, dus bewust geen extra franjes
// (geen kruis-lijnen e.d.) — enkel dit kadertje.
function statBindLijnTooltip() {
  const wrap = document.getElementById('stat-grafiek-maand-wrap');
  const tooltip = document.getElementById('stat-lijn-tooltip');
  if (!wrap || !tooltip) return;
  wrap.querySelectorAll('.stat-lijn-punt').forEach((punt) => {
    punt.addEventListener('mouseenter', () => statToonLijnTooltip(punt, wrap, tooltip));
    punt.addEventListener('mouseleave', () => { tooltip.hidden = true; });
  });
}

function statToonLijnTooltip(punt, wrap, tooltip) {
  const wrapRect = wrap.getBoundingClientRect();
  const puntRect = punt.getBoundingClientRect();
  tooltip.style.left = `${puntRect.left + puntRect.width / 2 - wrapRect.left}px`;
  tooltip.style.top = `${puntRect.top - wrapRect.top}px`;
  tooltip.classList.toggle('stat-lijn-tooltip-vorig', punt.classList.contains('stat-lijn-punt-vorig'));
  tooltip.innerHTML = `<strong>${statEscapeHtml(punt.dataset.jaar)}</strong>${statEscapeHtml(punt.dataset.maand)} : ${statEscapeHtml(punt.dataset.aantal)}`;
  tooltip.hidden = false;
}

// Balkgrafiek voor de top-gemeentes/top-producten — horizontale balken
// vanaf een gedeelde linker basislijn, lengte relatief t.o.v. het hoogste
// aantal in de getoonde top-8.
function statRenderBalkgrafiek(rijen, labelVeld) {
  if (!rijen.length) return '<p class="stat-leeg-bericht">Nog geen gegevens voor dit jaar.</p>';
  const maxAantal = Math.max(1, ...rijen.map((r) => r.aantal));
  return rijen.map((r) => {
    const breedtePct = Math.max(3, Math.round((r.aantal / maxAantal) * 100));
    const label = statEscapeHtml(r[labelVeld]);
    return `
      <div class="stat-balk-rij" title="${label}: ${r.aantal}">
        <span class="stat-balk-label">${label}</span>
        <div class="stat-balk-track"><div class="stat-balk-vulling" style="width: ${breedtePct}%"></div></div>
        <span class="stat-balk-waarde">${r.aantal}</span>
      </div>`;
  }).join('');
}

// Jonas: "mag je alles weergeven, maar mss de eerste 8 weergeven, en dan met
// een dropdown menu voor de volledige lijst te zien met hun aantallen" — de
// balkgrafiek hierboven blijft de top 8, deze <details> (standaard
// ingeklapt, zelfde patroon als bij Producten per categorie) toont de
// volledige lijst met exacte aantallen.
function statRenderGemeentesVolledig(rijen) {
  const summary = document.querySelector('#stat-gemeentes-volledig-wrap summary');
  if (summary) summary.textContent = `Volledige lijst (${rijen.length} gemeente${rijen.length === 1 ? '' : 's'})`;
  const tbody = document.getElementById('stat-gemeentes-volledig-tbody');
  if (!tbody) return;
  tbody.innerHTML = rijen.map((r) => `<tr><td>${statEscapeHtml(r.gemeente)}</td><td>${r.aantal}</td></tr>`).join('')
    || '<tr><td colspan="2" class="leeg-bericht">Geen gegevens voor dit jaar.</td></tr>';
}

// Producten per categorie — per categorie een subkopje + dezelfde balkgrafiek
// als voorheen voor "top producten", maar nu per categorie i.p.v. één
// algemene top-8, en binnen de vrij gekozen periode (zie laadProductenPeriode).
// Elke categorie staat in een <details>, standaard ingeklapt (op vraag van
// Jonas — anders wordt dit paneel al snel te lang) — het totaal aantal
// verhuringen staat mee in de titel, zodat dat ook zichtbaar is zonder open te
// klappen. Zelfde uitklap-patroon als bij Beschikbaarheid hierboven.
function statRenderProductenPerCategorie(productenPerCategorie) {
  if (!productenPerCategorie.length) {
    return '<p class="stat-leeg-bericht">Geen verhuringen in deze periode.</p>';
  }
  return productenPerCategorie.map((cat) => {
    const totaalAantal = cat.producten.reduce((som, p) => som + Number(p.aantal || 0), 0);
    return `
    <details class="stat-categorie-blok">
      <summary class="stat-categorie-titel">${statEscapeHtml(cat.categorie)} <span class="stat-categorie-totaal">(${totaalAantal})</span></summary>
      <div class="stat-balkgrafiek">${statRenderBalkgrafiek(cat.producten, 'product_naam')}</div>
    </details>
  `;
  }).join('');
}

// "Populairste producten" (historisch, vorig systeem): zelfde ingeklapt-per-
// categorie-patroon als statRenderProductenPerCategorie hierboven, maar met
// de volledige tabel (aantal/%/omzet/%) i.p.v. een balkgrafiek, want deze
// rijen komen zonder product_id/live aantal binnen. "(overig)" bevat elke
// naam die niet aan een huidig product gekoppeld kon worden (vaak
// catering/materiaal) — zie vindCategorieVoorNaam in statistieken.js.
function statRenderProductenPopulariteitHistorisch(groepen) {
  if (!groepen.length) return '';
  return groepen.map((groep) => {
    const rijenHtml = groep.producten.map((p) => `
      <tr>
        <td>${statEscapeHtml(p.product_naam)}</td>
        <td>${Math.round(Number(p.aantal_boekingen))}</td>
        <td>${Number(p.pct_boekingen).toFixed(1)}%</td>
        <td>${fmtEuro(p.omzet)}</td>
        <td>${Number(p.pct_omzet).toFixed(1)}%</td>
      </tr>`).join('');
    return `
    <details class="stat-categorie-blok">
      <summary class="stat-categorie-titel">${statEscapeHtml(groep.categorie)} <span class="stat-categorie-totaal">(${groep.producten.length})</span></summary>
      <table class="tabel">
        <thead><tr><th>Product</th><th>Aantal boekingen</th><th>% boekingen</th><th>Omzet</th><th>% omzet</th></tr></thead>
        <tbody>${rijenHtml}</tbody>
      </table>
    </details>`;
  }).join('');
}

// Ververst enkel het "Producten per categorie"-paneel, o.b.v. de vrij gekozen
// vanaf/tot-periode — losgekoppeld van de jaar-selector die de rest van de
// pagina stuurt, want Jonas moet dit binnen élke gekozen periode kunnen zien.
async function laadProductenPeriode() {
  const vanaf = document.getElementById('stat-product-vanaf').value;
  const tot = document.getElementById('stat-product-tot').value;
  const params = new URLSearchParams();
  if (vanaf) params.set('vanaf', vanaf);
  if (tot) params.set('tot', tot);
  const data = await api(`/api/statistieken/producten${params.toString() ? '?' + params.toString() : ''}`);
  document.getElementById('stat-product-vanaf').value = data.vanaf;
  document.getElementById('stat-product-tot').value = data.tot;
  document.getElementById('stat-product-vanaf').dataset.aangepast = '1';
  document.getElementById('stat-producten-per-categorie').innerHTML = statRenderProductenPerCategorie(data.productenPerCategorie);
}

document.getElementById('btn-stat-product-periode').addEventListener('click', laadProductenPeriode);

async function laadStatistieken() {
  const selJaar = document.getElementById('stat-jaar');
  const jaarParam = statHuidigJaar || selJaar.value || '';
  const data = await api(`/api/statistieken${jaarParam ? '?jaar=' + jaarParam : ''}`);
  statHuidigJaar = data.jaar;

  if (!selJaar.dataset.gevuld) {
    selJaar.innerHTML = data.beschikbareJaren.map((j) => `<option value="${j}">${j}</option>`).join('');
    selJaar.dataset.gevuld = '1';
  }
  selJaar.value = data.jaar;

  document.getElementById('stat-tegel-aantal').textContent = data.totaalBoekingen;
  document.getElementById('stat-tegel-waarde').textContent = fmtEuro(data.totaleWaarde);
  document.getElementById('stat-tegel-bevestigd').textContent = data.totaalBevestigd;
  document.getElementById('stat-tegel-eenheden').textContent = data.totaalEenheden;
  document.getElementById('stat-historisch-notitie').hidden = !data.heeftHistorischeData;

  const toonVergelijking = document.getElementById('stat-vergelijk-vorig-jaar').checked;
  const huidigJaarLabel = String(data.jaar);
  const vorigJaarLabel = String(data.jaar - 1);
  document.getElementById('stat-grafiek-maand').innerHTML = statRenderLijngrafiekPerMaand(
    data.perMaand, data.perMaandVorigJaar, toonVergelijking, huidigJaarLabel, vorigJaarLabel
  );
  statBindLijnTooltip();
  // Legende enkel tonen bij twee reeksen — bij één reeks zegt de titel al genoeg.
  const legende = document.getElementById('stat-legende');
  legende.hidden = !toonVergelijking;
  if (toonVergelijking) {
    legende.innerHTML = `
      <span class="stat-legende-item"><span class="stat-legende-swatch stat-legende-huidig"></span>${huidigJaarLabel}</span>
      <span class="stat-legende-item"><span class="stat-legende-swatch stat-legende-vorig"></span>${vorigJaarLabel}</span>`;
  }

  document.getElementById('stat-grafiek-gemeentes').innerHTML = statRenderBalkgrafiek(data.topGemeentes, 'gemeente');
  statRenderGemeentesVolledig(data.alleGemeentes || []);

  // Producten per categorie: standaard het volledige geselecteerde jaar, tenzij
  // Jonas via "Toepassen" al een eigen periode had gekozen (dan die behouden
  // i.p.v. te overschrijven bij elke jaarwissel).
  const productVanafVeld = document.getElementById('stat-product-vanaf');
  const productTotVeld = document.getElementById('stat-product-tot');
  if (!productVanafVeld.dataset.aangepast) {
    productVanafVeld.value = data.productVanaf;
    productTotVeld.value = data.productTot;
    document.getElementById('stat-producten-per-categorie').innerHTML = statRenderProductenPerCategorie(data.productenPerCategorie);
  }

  const productenHistorischPaneel = document.getElementById('stat-paneel-producten-historisch');
  const productenHistorischGroepen = data.productenPopulariteitHistorischPerCategorie || [];
  const totaalProductenHistorisch = productenHistorischGroepen.reduce((som, g) => som + g.producten.length, 0);
  productenHistorischPaneel.hidden = !totaalProductenHistorisch;
  if (totaalProductenHistorisch) {
    document.getElementById('stat-producten-populariteit-historisch').innerHTML = statRenderProductenPopulariteitHistorisch(productenHistorischGroepen);
  }

  await laadTerugverdiendOverzicht();
}

document.getElementById('stat-jaar').addEventListener('change', (e) => {
  statHuidigJaar = e.target.value;
  // Bij een jaarwissel de producten-periode terug op "heel dat jaar" zetten —
  // een eerder handmatig gekozen periode (mogelijk van een ander jaar) zou
  // hier anders blijven hangen.
  delete document.getElementById('stat-product-vanaf').dataset.aangepast;
  laadStatistieken();
});
document.getElementById('stat-vergelijk-vorig-jaar').addEventListener('change', laadStatistieken);

async function laadWebinzendingen() {
  const container = document.getElementById('lijst-webinzendingen');
  container.innerHTML = '<p class="leeg-bericht">Laden...</p>';
  let inzendingen;
  try {
    inzendingen = await api('/api/webinzendingen/website-formulier');
  } catch (err) {
    container.innerHTML = `<p class="foutmelding">Kon inzendingen niet ophalen: ${err.message}</p>`;
    return;
  }
  zetWebinzendingenBadge(inzendingen.filter((i) => !i.verwerkt).length);
  if (!inzendingen.length) {
    container.innerHTML = '<p class="leeg-bericht">Nog geen inzendingen ontvangen. Zodra de webhook op de website is ingesteld, verschijnen nieuwe formulier-inzendingen hier.</p>';
    return;
  }
  container.innerHTML = inzendingen.map((inz) => {
    const succes = !!inz.boeking_id;
    const statusHtml = succes
      ? '<p class="webinzending-status webinzending-status-succes">✓ Automatisch omgezet naar een aanvraag</p>'
      : (inz.verwerkings_fout ? `<p class="webinzending-status webinzending-status-fout">⚠ ${inz.verwerkings_fout}</p>` : '');
    return `
    <div class="kaart webinzending${inz.verwerkt ? ' webinzending-bekeken' : ''}" data-id="${inz.id}">
      <div class="kaart-info">
        <h3>${raadWebinzendingTitel(inz.ruwe_data)}</h3>
        <p>${fmtDatumTijd(inz.ontvangen_op)}${!succes && inz.verwerkt ? ' · bekeken' : ''}</p>
        ${statusHtml}
        <div class="webinzending-velden">
          ${Object.entries(inz.ruwe_data || {}).map(([label, waarde]) => `
            <div class="detail-rij"><span>${label}</span><span>${(waarde ?? '—') || '—'}</span></div>
          `).join('')}
        </div>
      </div>
      <div class="kaart-acties">
        ${succes ? `<button type="button" class="secundair btn-webinzending-bekijk-aanvraag" data-boeking-id="${inz.boeking_id}">Bekijk aanvraag →</button>` : ''}
        ${!inz.verwerkt ? `<button type="button" class="btn-webinzending-bekeken" data-id="${inz.id}">Markeer als bekeken</button>` : ''}
      </div>
    </div>
  `;
  }).join('');
  container.querySelectorAll('.btn-webinzending-bekeken').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/webinzendingen/website-formulier/${btn.dataset.id}/verwerkt`, { method: 'POST' });
      laadWebinzendingen();
    });
  });
  container.querySelectorAll('.btn-webinzending-bekijk-aanvraag').forEach((btn) => {
    btn.addEventListener('click', () => openDetail(btn.dataset.boekingId));
  });
}

// ============================================================
// RESERVATIES IMPORTEREN (bulk, uit een Excel-export)
// Het bestand wordt hier in de browser ingelezen (met SheetJS, via CDN) —
// enkel de al ontlede gegevens per rij gaan naar de server voor matching
// tegen de productenlijst en het opsporen van mogelijke dubbels.
// ============================================================
const RI_KOLOM_VARIANTEN = {
  datumStart: ['delivery date'],
  tijdstipLevering: ['drop off'],
  datumEinde: ['collection date'],
  tijdstipAfhaling: ['collection'],
  klantNaam: ['customer name'],
  telefoon: ['mobile'],
  email: ['email'],
  adres: ['delivery address 1', 'delivery address'],
  gemeente: ['delivery town'],
  postcode: ['delivery postcode'],
  itemsTekst: ['item'],
  balance: ['balance'],
  ondergrondRuw: ['surface'],
  notities: ['customer notes'],
};

function riNormaliseerHeader(s) {
  return (s || '').toString().trim().toLowerCase();
}

// De echte kopregel staat niet noodzakelijk op de eerste rij (bv. als er een
// titel boven staat, zoals in Jonas' eigen exports) — we zoeken de eerste rij
// die "customer name" bevat.
function riVindHeaderRij(ruweRijen) {
  for (let i = 0; i < ruweRijen.length; i++) {
    const rij = (ruweRijen[i] || []).map(riNormaliseerHeader);
    if (rij.includes('customer name')) return i;
  }
  return -1;
}

function riBouwKolomIndex(headerRij) {
  const genormaliseerd = headerRij.map(riNormaliseerHeader);
  const index = {};
  Object.entries(RI_KOLOM_VARIANTEN).forEach(([veld, varianten]) => {
    const i = genormaliseerd.findIndex((h) => varianten.includes(h));
    if (i !== -1) index[veld] = i;
  });
  return index;
}

function riParseDatum(ruw) {
  const t = (ruw || '').toString().trim();
  if (!t) return null;
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0].slice(0, 10);
  const eu = t.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})/);
  if (eu) return `${eu[3]}-${eu[2].padStart(2, '0')}-${eu[1].padStart(2, '0')}`;
  return null;
}

function riParseTijd(ruw) {
  const t = (ruw || '').toString().trim();
  if (!t || t === '00:00') return null; // "00:00" komt hier steeds voor als "niet ingevuld", niet als een echt tijdstip
  return t;
}

// In het echte exportbestand staat een deel van de GSM-nummers als een puur
// getal i.p.v. tekst (bv. 487018363 i.p.v. "0487/01 83 63") — Excel laat de
// voorloop-nul dan vallen. Belgische mobiele nummers hebben 9 cijfers ná de
// voorloop-nul, dus die zetten we er terug voor als het patroon klopt.
function riNormaliseerTelefoon(ruw) {
  const t = (ruw || '').toString().trim();
  if (!t) return null;
  if (/^\d{9}$/.test(t)) return `0${t}`; // bv. 487018363 -> 0487018363
  if (/^32\d{9}$/.test(t)) return `0${t.slice(2)}`; // bv. 32497853609 (landcode zonder +) -> 0497853609
  return t;
}

async function riLeesBestand(file) {
  const data = await file.arrayBuffer();
  const werkboek = XLSX.read(data, { type: 'array' });
  const blad = werkboek.Sheets[werkboek.SheetNames[0]];
  const ruweRijen = XLSX.utils.sheet_to_json(blad, { header: 1, defval: null, raw: false });

  const headerRijIndex = riVindHeaderRij(ruweRijen);
  if (headerRijIndex === -1) {
    throw new Error('Kon de kopregel niet vinden (verwacht o.a. een kolom "Customer Name"). Is dit het juiste bestand?');
  }
  const kolomIndex = riBouwKolomIndex(ruweRijen[headerRijIndex]);
  if (kolomIndex.klantNaam === undefined || kolomIndex.datumStart === undefined) {
    throw new Error('Kolommen "Customer Name" en/of "Delivery Date" niet gevonden in de kopregel.');
  }

  const veld = (rij, naam) => (kolomIndex[naam] !== undefined ? rij[kolomIndex[naam]] : null);
  const rijen = [];
  for (let i = headerRijIndex + 1; i < ruweRijen.length; i++) {
    const rij = ruweRijen[i] || [];
    if (!rij.some((c) => c != null && String(c).trim() !== '')) continue; // lege regel overslaan
    const itemsTekst = veld(rij, 'itemsTekst') || '';
    rijen.push({
      rijnummer: rijen.length + 1,
      klantNaam: veld(rij, 'klantNaam'),
      telefoon: riNormaliseerTelefoon(veld(rij, 'telefoon')),
      email: veld(rij, 'email'),
      adres: veld(rij, 'adres'),
      gemeente: veld(rij, 'gemeente'),
      postcode: veld(rij, 'postcode'),
      datumStart: riParseDatum(veld(rij, 'datumStart')),
      datumEinde: riParseDatum(veld(rij, 'datumEinde')),
      tijdstipLevering: riParseTijd(veld(rij, 'tijdstipLevering')),
      tijdstipAfhaling: riParseTijd(veld(rij, 'tijdstipAfhaling')),
      ondergrondRuw: veld(rij, 'ondergrondRuw'),
      notities: veld(rij, 'notities'),
      balance: veld(rij, 'balance'),
      itemsRuw: itemsTekst.split('/').map((s) => s.trim()).filter(Boolean),
    });
  }
  return rijen;
}

const RI_STATUS_LABEL = {
  nieuw: '<span class="status-pill status-groen">nieuw</span>',
  mogelijk_dubbel: '<span class="status-pill status-geel">mogelijke dubbel</span>',
  fout: '<span class="status-pill status-rood">niet importeerbaar</span>',
};
const RI_RIJ_KLEUR = { nieuw: 'groen', mogelijk_dubbel: 'geel', fout: 'rood' };

let riLaatsteRijen = [];

function riRenderTabel(rijen) {
  riLaatsteRijen = rijen;
  const container = document.getElementById('ri-tabel');
  container.innerHTML = `
    <table class="tabel">
      <thead>
        <tr>
          <th></th><th>Klant</th><th>Periode</th><th>Producten</th><th>Saldo</th><th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${rijen.map((r, i) => {
          const productenTekst = (r.producten || []).map((p) => `${p.naam}${p.aantal > 1 ? ' ×' + p.aantal : ''}`).join(', ')
            || '<em>geen</em>';
          const kanNiet = r.status === 'fout';
          const magStandaardAan = r.status === 'nieuw';
          const waarschuwingen = (r.waarschuwingen || []).concat(r.problemen || []);
          return `
            <tr class="rij-kleur-${RI_RIJ_KLEUR[r.status] || 'grijs'}">
              <td><input type="checkbox" class="ri-check" data-idx="${i}" ${magStandaardAan ? 'checked' : ''} ${kanNiet ? 'disabled' : ''} /></td>
              <td>${r.klantNaam || '<em>onbekend</em>'}<br><span class="uitleg">${r.email || r.telefoon || ''}</span></td>
              <td>${r.datumStart || '?'}${r.datumEinde && r.datumEinde !== r.datumStart ? ' t.e.m. ' + r.datumEinde : ''}</td>
              <td>${productenTekst}</td>
              <td>${fmtEuro(r.saldoOpenstaand)}</td>
              <td>
                ${RI_STATUS_LABEL[r.status] || r.status}
                ${r.dubbel ? `<div class="uitleg">lijkt op boeking van ${r.dubbel.klant_naam} (status: ${r.dubbel.status})</div>` : ''}
                ${waarschuwingen.map((w) => `<div class="uitleg">⚠ ${w}</div>`).join('')}
              </td>
            </tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}

document.getElementById('ri-bestand').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  const elStatus = document.getElementById('ri-laad-status');
  const elResultaat = document.getElementById('ri-resultaat');
  elResultaat.hidden = true;
  elStatus.textContent = '';
  if (!file) return;
  try {
    elStatus.textContent = 'Bestand inlezen...';
    const rijen = await riLeesBestand(file);
    if (!rijen.length) throw new Error('Geen bruikbare rijen gevonden in dit bestand.');
    elStatus.textContent = `${rijen.length} rij(en) gevonden — bezig met controleren tegen de productenlijst en bestaande boekingen...`;
    const res = await api('/api/reservatie-import/preview', {
      method: 'POST',
      body: JSON.stringify({ rijen }),
    });
    elStatus.textContent = `${res.rijen.length} rij(en) klaar om te bekijken hieronder.`;
    riRenderTabel(res.rijen);
    elResultaat.hidden = false;
  } catch (err) {
    elStatus.textContent = '';
    alert('Kon het bestand niet verwerken: ' + err.message);
  }
});

document.getElementById('ri-alles-aan').addEventListener('click', () => {
  document.querySelectorAll('.ri-check:not(:disabled)').forEach((el) => { el.checked = true; });
});
document.getElementById('ri-alles-uit').addEventListener('click', () => {
  document.querySelectorAll('.ri-check').forEach((el) => { el.checked = false; });
});

document.getElementById('ri-importeer-knop').addEventListener('click', async () => {
  const elStatus = document.getElementById('ri-import-status');
  const geselecteerd = Array.from(document.querySelectorAll('.ri-check:checked')).map((el) => riLaatsteRijen[Number(el.dataset.idx)]);
  if (!geselecteerd.length) { elStatus.textContent = 'Vink minstens één rij aan om te importeren.'; return; }
  if (!confirm(`${geselecteerd.length} reservatie(s) importeren?`)) return;
  elStatus.textContent = 'Bezig met importeren...';
  try {
    const res = await api('/api/reservatie-import/bevestig', {
      method: 'POST',
      body: JSON.stringify({ rijen: geselecteerd }),
    });
    let tekst = `Klaar: ${res.aangemaakt} reservatie(s) aangemaakt.`;
    if (res.overgeslagen.length) {
      tekst += ` ${res.overgeslagen.length} overgeslagen:`;
      tekst += res.overgeslagen.map((o) => `\n– rij ${o.rijnummer}: ${o.reden}`).join('');
    }
    elStatus.textContent = tekst;
    elStatus.style.whiteSpace = 'pre-line';
    if (res.overgeslagen.length) console.warn('Overgeslagen rijen bij reservatie-import:', res.overgeslagen);
    if (res.aangemaakt > 0) {
      document.getElementById('ri-resultaat').hidden = true;
      document.getElementById('ri-bestand').value = '';
    }
    laadBoekingenOverzicht();
  } catch (err) {
    elStatus.textContent = 'Fout: ' + err.message;
  }
});

// ============================================================
// START
// ============================================================
bouwTijdstipOpties(document.getElementById('voorkeur-levering'), '10:00');
bouwTijdstipOpties(document.getElementById('voorkeur-afhaling'), '20:00');
checkSessie();
