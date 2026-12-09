// Overzichtsscherm voor een TV in bureel/magazijn (public/scherm.html) —
// bewust een volledig losstaand, klein scriptje (geen hergebruik van
// app.js/index.html): dit scherm heeft geen login, geen navigatie, en moet
// dagenlang ongemoeid op een TV kunnen openstaan zonder dat er iemand ooit
// op klikt. Haalt zijn data op bij GET /api/scherm (zie routes/scherm.js).

const VERVERS_INTERVAL_MS = 60 * 1000; // Jonas: "moet elke minuut bijgewerkt worden"

function fmtTijd(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
}

function fmtDatumLang(iso) {
  if (!iso) return '';
  // Losse 'YYYY-MM-DD'-datums (zonder tijdzone-component) als lokale datum
  // lezen i.p.v. als UTC-middernacht — anders kan de getoonde dag één dag
  // verschuiven naargelang de tijdzone van de TV/browser.
  const [jaar, maand, dag] = iso.split('-').map(Number);
  const d = new Date(jaar, (maand || 1) - 1, dag || 1);
  return d.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' });
}

function klokTick() {
  const nu = new Date();
  document.getElementById('klok-tijd').textContent = nu.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  document.getElementById('klok-datum').textContent = nu.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function adresVan(item) {
  if (item.leveringswijze === 'afhaling') return 'Afhaling door klant';
  return item.leveringsadres
    || [item.klant_adres, [item.klant_postcode, item.klant_gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ')
    || '—';
}

function bouwDagItemHtml(item, soort) {
  const tijd = fmtTijd(soort === 'levering' ? item.leveringstijd : item.afhaaltijd);
  const voltooid = soort === 'levering' ? item.levering_voltooid : item.afhaling_voltooid;
  const voertuig = soort === 'levering' ? item.voertuig_levering : item.voertuig_afhaling;
  const details = [item.producten_namen, adresVan(item), voertuig ? `Wagen: ${voertuig}` : null]
    .filter(Boolean).join(' · ');
  return `
    <div class="scherm-item${voltooid ? ' voltooid' : ''}">
      <div class="scherm-item-rij1">
        <span class="scherm-item-tijd">${tijd || '—'}</span>
        <span class="scherm-item-status">${voltooid ? '✓ Voltooid' : 'Nog te doen'}</span>
      </div>
      <div class="scherm-item-klant">${item.klant_naam}</div>
      <div class="scherm-item-details">${details}</div>
    </div>`;
}

function renderLijst(containerId, items, bouwHtml, leegTekst) {
  const el = document.getElementById(containerId);
  if (!items.length) {
    el.innerHTML = `<p class="leeg">${leegTekst}</p>`;
    return;
  }
  el.innerHTML = items.map(bouwHtml).join('');
}

function renderDag(data) {
  document.getElementById('vandaag-datum').textContent = fmtDatumLang(data.vandaag.datum);

  // Jonas: als vandaag helemaal niets gepland is, splits de grote
  // "Vandaag"-rij dan in een leeg "Vandaag"-vakje + de eerstkomende
  // leveringen (ipv de normale Leveringen/Afhalingen-kolommen), zodat
  // duidelijk is dat er niets is maar de eerstkomende leveringen wel
  // prominent zichtbaar blijven. Zodra er op de dag zelf wel iets gepland
  // staat, terug de normale configuratie.
  const vandaagLeeg = data.vandaag.leveringen.length === 0 && data.vandaag.ophalingen.length === 0;
  const kolommenNormaal = document.getElementById('dag-kolommen-normaal');
  const kolommenLeeg = document.getElementById('dag-kolommen-leeg');
  const paneelEerstkomendeKlein = document.getElementById('paneel-eerstkomende-klein');
  if (kolommenNormaal) kolommenNormaal.hidden = vandaagLeeg;
  if (kolommenLeeg) kolommenLeeg.hidden = !vandaagLeeg;
  // Het kleine paneel in de zijbalk toont dezelfde info als de grote
  // kolom hierboven zodra die actief is — dan niet dubbel tonen.
  if (paneelEerstkomendeKlein) paneelEerstkomendeKlein.hidden = vandaagLeeg;

  if (vandaagLeeg) {
    renderEerstkomendeGroot(data.eerstkomende);
  } else {
    document.getElementById('lev-aantal').textContent = data.vandaag.leveringen.length;
    document.getElementById('afh-aantal').textContent = data.vandaag.ophalingen.length;
    renderLijst('lev-lijst', data.vandaag.leveringen, (i) => bouwDagItemHtml(i, 'levering'), 'Niets te doen');
    renderLijst('afh-lijst', data.vandaag.ophalingen, (i) => bouwDagItemHtml(i, 'afhaling'), 'Niets te doen');
  }

  document.getElementById('morgen-datum').textContent = fmtDatumLang(data.morgen.datum);
  const morgenAlles = [
    ...data.morgen.leveringen.map((i) => ({ ...i, soort: 'levering' })),
    ...data.morgen.ophalingen.map((i) => ({ ...i, soort: 'afhaling' })),
  ].sort((a, b) => {
    const ta = a.soort === 'levering' ? a.leveringstijd : a.afhaaltijd;
    const tb = b.soort === 'levering' ? b.leveringstijd : b.afhaaltijd;
    return (ta || '').localeCompare(tb || '');
  });
  renderLijst('morgen-lijst', morgenAlles, (item) => {
    const tijd = fmtTijd(item.soort === 'levering' ? item.leveringstijd : item.afhaaltijd);
    const icoon = item.soort === 'levering' ? '📦' : '↩️';
    return `<div class="morgen-item">${icoon} <strong>${tijd || '—'}</strong> — ${item.klant_naam} <span class="scherm-item-details">(${adresVan(item)})</span></div>`;
  }, 'Niets gepland');
}

// Groepeert per datum (zelfde datum-header-stijl als de rest van het scherm)
// — Jonas: "mss de eerst komende leveringen ook opzetten", bovenop Vandaag/
// Morgen hierboven. De backend liet al lege tussenliggende dagen weg, dus
// hier gewoon na elkaar tonen, per datum gegroepeerd.
function renderEerstkomende(items) {
  const el = document.getElementById('eerstkomende-lijst');
  if (!items.length) {
    el.innerHTML = '<p class="leeg">Niets gepland</p>';
    return;
  }
  let huidigeDatum = null;
  const stukken = [];
  items.forEach((item) => {
    if (item.datum !== huidigeDatum) {
      huidigeDatum = item.datum;
      stukken.push(`<div class="eerstkomende-datumkop">${fmtDatumLang(huidigeDatum)}</div>`);
    }
    const tijd = fmtTijd(item.tijd);
    const icoon = item.soort === 'levering' ? '📦' : '↩️';
    stukken.push(`<div class="morgen-item${item.voltooid ? ' voltooid' : ''}">${icoon} <strong>${tijd || '—'}</strong> — ${item.klant_naam} <span class="scherm-item-details">(${adresVan(item)})</span></div>`);
  });
  el.innerHTML = stukken.join('');
}

// Dezelfde kaart-stijl als de normale Leveringen/Afhalingen-items
// (.scherm-item), maar dan op basis van de "platte" eerstkomende-rij-vorm
// (tijd/voltooid/voertuig al samengevoegd i.p.v. per leverings-/afhaalveld)
// — gebruikt wanneer vandaag leeg is en deze lijst de grote "Vandaag"-kolom
// vervangt (zie renderDag), zodat ze er even prominent uitzien.
function bouwEerstkomendItemHtml(item) {
  const tijd = fmtTijd(item.tijd);
  const icoon = item.soort === 'levering' ? '📦' : '↩️';
  const details = [item.producten_namen, adresVan(item), item.voertuig ? `Wagen: ${item.voertuig}` : null]
    .filter(Boolean).join(' · ');
  return `
    <div class="scherm-item${item.voltooid ? ' voltooid' : ''}">
      <div class="scherm-item-rij1">
        <span class="scherm-item-tijd">${icoon} ${tijd || '—'}</span>
        <span class="scherm-item-status">${item.voltooid ? '✓ Voltooid' : 'Nog te doen'}</span>
      </div>
      <div class="scherm-item-klant">${item.klant_naam}</div>
      <div class="scherm-item-details">${details}</div>
    </div>`;
}

// Grote variant van renderEerstkomende hieronder, voor de hoofdkolom i.p.v.
// het compacte paneel in de zijbalk (zie renderDag: enkel zichtbaar/gevuld
// als vandaag volledig leeg is).
function renderEerstkomendeGroot(items) {
  const el = document.getElementById('eerstkomende-lijst-groot');
  if (!el) return;
  if (!items.length) {
    el.innerHTML = '<p class="leeg">Niets gepland</p>';
    return;
  }
  let huidigeDatum = null;
  const stukken = [];
  items.forEach((item) => {
    if (item.datum !== huidigeDatum) {
      huidigeDatum = item.datum;
      stukken.push(`<div class="eerstkomende-datumkop">${fmtDatumLang(huidigeDatum)}</div>`);
    }
    stukken.push(bouwEerstkomendItemHtml(item));
  });
  el.innerHTML = stukken.join('');
}

// Jonas: "een kleine blok voor Aanvragen inbox: met daarin het aantal niet
// verwerkte aanvragen" — bewust verborgen als het er 0 zijn (zie CSS), zodat
// het scherm enkel opvalt als er effectief iets binnenkwam.
function renderAanvragenBadge(aantal) {
  const el = document.getElementById('aanvragen-badge');
  const getalEl = document.getElementById('aanvragen-aantal');
  if (!el || !getalEl) return;
  getalEl.textContent = aantal;
  el.hidden = !(aantal > 0);
}

function renderNakijken(nakijken) {
  renderLijst('nakijken-lijst', nakijken, (p) => {
    const sinds = p.staat_bijgewerkt_op ? fmtDatumLang(p.staat_bijgewerkt_op.slice(0, 10)) : null;
    return `<div class="nakijken-item"><strong>${p.naam}</strong>${sinds ? `<div class="scherm-item-details">sinds ${sinds}</div>` : ''}</div>`;
  }, 'Niets na te kijken');
}

function renderTodos(todos) {
  renderLijst('todo-lijst', todos, (t) => `<div class="todo-item">${t.tekst}</div>`, 'Niets op de lijst');
}

let kaartInstantie = null;
let kaartMarkers = [];
let googleMapsLaadPoging = null;

async function laadGoogleMapsScript(apiKey) {
  if (window.google && window.google.maps) return;
  if (!googleMapsLaadPoging) {
    googleMapsLaadPoging = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}`;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Google Maps kon niet geladen worden'));
      document.head.appendChild(script);
    });
  }
  await googleMapsLaadPoging;
}

async function renderKaart(data) {
  const wrapper = document.getElementById('kaart-wrapper');
  if (!data.googleMapsApiKey) {
    wrapper.hidden = true;
    return;
  }
  try {
    await laadGoogleMapsScript(data.googleMapsApiKey);
  } catch (err) {
    wrapper.hidden = true;
    return;
  }

  // Jonas: als vandaag leeg is (zie renderDag) toont de hoofdkolom de
  // eerstkomende leveringen i.p.v. vandaag — dan moet de kaart ook die
  // locaties tonen in plaats van (de lege) vandaag.
  const vandaagLeeg = data.vandaag.leveringen.length === 0 && data.vandaag.ophalingen.length === 0;
  const locaties = [
    ...(data.magazijn ? [{ ...data.magazijn, label: 'Belair-Fun (magazijn)', kleur: 'green' }] : []),
    ...(vandaagLeeg
      ? (data.eerstkomende || []).filter((b) => b.lat != null).map((b) => ({
          ...b,
          label: `${b.klant_naam} — ${b.soort === 'levering' ? 'levering' : 'afhaling'} (${fmtDatumLang(b.datum)})`,
          kleur: b.soort === 'levering' ? 'blue' : 'orange',
        }))
      : [
          ...data.vandaag.leveringen.filter((b) => b.lat != null).map((b) => ({ ...b, label: `${b.klant_naam} — levering`, kleur: 'blue' })),
          ...data.vandaag.ophalingen.filter((b) => b.lat != null).map((b) => ({ ...b, label: `${b.klant_naam} — afhaling`, kleur: 'orange' })),
        ]),
  ];

  if (!locaties.length) {
    wrapper.hidden = true;
    return;
  }
  wrapper.hidden = false;

  const mapEl = document.getElementById('scherm-map');
  if (!kaartInstantie) {
    kaartInstantie = new google.maps.Map(mapEl, {
      center: { lat: 51.05, lng: 3.85 },
      zoom: 10,
      disableDefaultUI: true,
      mapTypeId: google.maps.MapTypeId.SATELLITE, // Jonas: kaarten standaard op satelliet i.p.v. gewoon stratenplan
    });
  }
  kaartMarkers.forEach((m) => m.setMap(null));
  kaartMarkers = [];

  const bounds = new google.maps.LatLngBounds();
  locaties.forEach((loc) => {
    const positie = { lat: Number(loc.lat), lng: Number(loc.lng) };
    const marker = new google.maps.Marker({
      position: positie,
      map: kaartInstantie,
      title: loc.label,
      icon: `https://maps.google.com/mapfiles/ms/icons/${loc.kleur}-dot.png`,
    });
    kaartMarkers.push(marker);
    bounds.extend(positie);
  });
  kaartInstantie.fitBounds(bounds);
}

async function ververs() {
  try {
    const resp = await fetch('/api/scherm');
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    renderDag(data);
    renderEerstkomende(data.eerstkomende);
    renderAanvragenBadge(data.aanvragenAantal);
    renderNakijken(data.nakijken);
    renderTodos(data.todos);
    renderKaart(data);
    document.getElementById('scherm-status').textContent = `Bijgewerkt ${fmtTijd(data.nu)} · ververst elke minuut`;
  } catch (err) {
    document.getElementById('scherm-status').textContent = `Kon niet verversen (${err.message}) — volgende poging binnen de minuut`;
  }
}

klokTick();
setInterval(klokTick, 1000);
ververs();
setInterval(ververs, VERVERS_INTERVAL_MS);
