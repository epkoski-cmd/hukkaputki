// Hukkaputki – käydyt paikat ja saavutukset
// Käyttäjä merkitsee baarin käydyksi baarikortin "Kävin täällä" -napista.
// Tieto tallennetaan VAIN käyttäjän omaan selaimeen (localStorage):
// ei tiliä, ei palvelinta, eikä kukaan muu näe sitä.
//
// Saavutukset palkitsevat tutkimisesta (asemat, piilohelmet), eivät
// juomisen määrästä tai nopeudesta.
//
// Tämä ladataan ennen app.js:ää, koska app.js:n baarikortit käyttävät
// kaynninNappi-funktiota. Tekstit (t) tulevat app.js:stä ja kielet.js:stä.

const KAYNTI_AVAIN = "kaydyt"; // localStorage-avain

// ---------- Tallennus ----------

// Lukee käydyt baarit selaimen muistista. Palauttaa Setin baarien id:istä.
// Jos muisti on tyhjä tai rikki (tai yksityinen selaustila estää sen),
// aloitetaan tyhjästä.
function lueKaydyt() {
  try {
    const lista = JSON.parse(localStorage.getItem(KAYNTI_AVAIN) || "[]");
    return new Set(Array.isArray(lista) ? lista : []);
  } catch (virhe) {
    return new Set();
  }
}

const kaydyt = lueKaydyt();

function tallennaKaydyt() {
  try {
    localStorage.setItem(KAYNTI_AVAIN, JSON.stringify([...kaydyt]));
  } catch (virhe) {
    console.warn("Käyntejä ei voitu tallentaa", virhe);
  }
}

// Käydyt baarit, jotka ovat yhä listalla (poistettu baari ei lasketa).
function kaydytBaarit() {
  return BAARIT.filter((b) => kaydyt.has(b.id));
}

// ---------- Saavutusten säännöt ----------

// Asemat, joilla on baareja, linjan järjestyksessä.
function baariAsemat() {
  return ASEMAT.filter((a) => BAARIT.some((b) => b.asema === a.id));
}

// Montako eri asemaa annetuista baareista löytyy.
function eriAsemia(baarit) {
  return new Set(baarit.map((b) => b.asema)).size;
}

// Jokaisella saavutuksella on id ja edistys-funktio, joka palauttaa
// [montako tehty, montako tarvitaan]. Saavutus on ansaittu, kun tehty ≥ tarvitaan.
// Nimet ja kuvaukset ovat kielet.js:ssä avaimilla saav_<id> ja saav_<id>_kuvaus.
const SAAVUTUKSET = [
  { id: "ensimmainen", edistys: (k) => [Math.min(k.length, 1), 1] },
  { id: "asemat3", edistys: (k) => [Math.min(eriAsemia(k), 3), 3] },
  { id: "helmi", edistys: (k) => [Math.min(k.filter((b) => b.piilohelmi).length, 1), 1] },
  {
    id: "helmetKaikki",
    edistys: (k) => [k.filter((b) => b.piilohelmi).length, BAARIT.filter((b) => b.piilohelmi).length],
  },
  {
    // Linjan päät: ensimmäinen ja viimeinen asema, jolla on baareja.
    id: "paastaPaahan",
    edistys: (k) => {
      const asemat = baariAsemat();
      const paat = [asemat[0].id, asemat[asemat.length - 1].id];
      return [paat.filter((id) => k.some((b) => b.asema === id)).length, 2];
    },
  },
  {
    id: "kivenlahti",
    edistys: (k) => [
      k.filter((b) => b.asema === "kivenlahti").length,
      BAARIT.filter((b) => b.asema === "kivenlahti").length,
    ],
  },
  { id: "kokoLinja", edistys: (k) => [eriAsemia(k), baariAsemat().length] },
  { id: "kaikki", edistys: (k) => [k.length, BAARIT.length] },
];

function onAnsaittu(saavutus, baarit) {
  const [tehty, tarvitaan] = saavutus.edistys(baarit);
  return tehty >= tarvitaan;
}

// Ansaittujen saavutusten id:t juuri nyt.
function ansaitut() {
  const baarit = kaydytBaarit();
  return new Set(SAAVUTUKSET.filter((s) => onAnsaittu(s, baarit)).map((s) => s.id));
}

// ---------- "Kävin täällä" -nappi ----------

// Palauttaa napin HTML:n baarikorttiin (app.js:n baariKortti käyttää tätä).
function kaynninNappi(baari) {
  const kayty = kaydyt.has(baari.id);
  return `<button type="button" class="kaynti-nappi" data-kaynti="${baari.id}"
    aria-pressed="${kayty}">${kayty ? t("kayty") : t("kavinTaalla")}</button>`;
}

// Merkitsee baarin käydyksi tai perii merkinnän. Päivittää kaikki saman
// baarin napit (sama baari voi näkyä sekä putkessa että listassa).
function vaihdaKaynti(baariId) {
  const ennen = ansaitut();
  if (kaydyt.has(baariId)) kaydyt.delete(baariId);
  else kaydyt.add(baariId);
  tallennaKaydyt();

  document.querySelectorAll(`[data-kaynti="${baariId}"]`).forEach((nappi) => {
    const kayty = kaydyt.has(baariId);
    nappi.setAttribute("aria-pressed", kayty);
    nappi.textContent = kayty ? t("kayty") : t("kavinTaalla");
  });

  // Uudet saavutukset ilmoitetaan pienellä ilmoituksella. Jos niitä tuli
  // kerralla useampi, ne näytetään samassa ilmoituksessa pilkulla erotettuna.
  const uudet = SAAVUTUKSET.filter((s) => ansaitut().has(s.id) && !ennen.has(s.id));
  if (uudet.length) {
    naytaIlmoitus(`${t("uusiSaavutus")} ${uudet.map((s) => t("saav_" + s.id)).join(", ")}`);
  }
  piirraSaavutukset();
}

// Yksi kuuntelija koko sivulle: toimii myös myöhemmin piirretyissä korteissa.
document.addEventListener("click", (e) => {
  const nappi = e.target.closest("[data-kaynti]");
  if (nappi) vaihdaKaynti(nappi.dataset.kaynti);
});

// ---------- Ilmoitus ----------

let ilmoitusAjastin;

// Ilmoituselementti on aina sivulla (näkymättömänä), jotta ruudunlukija
// lukee sen tekstin ääneen, kun se muuttuu.
function naytaIlmoitus(teksti) {
  const ilmoitus = document.getElementById("ilmoitus");
  ilmoitus.textContent = teksti;
  ilmoitus.classList.add("on-nakyvissa");
  clearTimeout(ilmoitusAjastin);
  ilmoitusAjastin = setTimeout(() => ilmoitus.classList.remove("on-nakyvissa"), 4000);
}

// ---------- Saavutukset-osio ----------

let saavutuksetAuki = false;

function piirraSaavutukset() {
  const osio = document.getElementById("saavutukset");
  osio.hidden = !saavutuksetAuki;
  if (!saavutuksetAuki) return;

  const baarit = kaydytBaarit();
  const helmia = BAARIT.filter((b) => b.piilohelmi).length;
  const saavutukset = SAAVUTUKSET.map((s) => {
    const [tehty, tarvitaan] = s.edistys(baarit);
    const ansaittu = tehty >= tarvitaan;
    return `
      <li class="saavutus ${ansaittu ? "on-ansaittu" : ""}">
        <span class="saavutus-merkki" aria-hidden="true">${ansaittu ? "🏅" : "🔒"}</span>
        <span>
          <strong>${t("saav_" + s.id)}</strong>
          <span class="saavutus-kuvaus">${t("saav_" + s.id + "_kuvaus")}</span>
        </span>
        <span class="saavutus-edistys">${ansaittu ? "✓" : `${tehty}/${tarvitaan}`}</span>
      </li>`;
  }).join("");

  osio.innerHTML = `
    <h2>${t("saavOtsikko")}</h2>
    <p class="saavutus-luvut">
      ${t("saavBaareja")} <strong>${baarit.length}/${BAARIT.length}</strong> ·
      ${t("saavAsemia")} <strong>${eriAsemia(baarit)}/${baariAsemat().length}</strong> ·
      ${t("saavHelmia")} <strong>${baarit.filter((b) => b.piilohelmi).length}/${helmia}</strong>
    </p>
    ${baarit.length === 0 ? `<p class="putki-huom">${t("saavOhje")}</p>` : ""}
    <ul class="saavutus-lista">${saavutukset}</ul>
    <p class="saavutus-yksityisyys">${t("saavYksityisyys")}</p>
    ${baarit.length ? `<button type="button" class="chip" data-toiminto="tyhjenna">${t("saavTyhjenna")}</button>` : ""}
  `;

  const tyhjenna = osio.querySelector('[data-toiminto="tyhjenna"]');
  if (tyhjenna) {
    tyhjenna.addEventListener("click", () => {
      if (!confirm(t("saavTyhjennaVarmistus"))) return;
      kaydyt.clear();
      tallennaKaydyt();
      document.querySelectorAll("[data-kaynti]").forEach((nappi) => {
        nappi.setAttribute("aria-pressed", "false");
        nappi.textContent = t("kavinTaalla");
      });
      piirraSaavutukset();
    });
  }
}

// Navigaation "Saavutukset" avaa osion (tai sulkee, jos se on jo auki).
document.getElementById("navi-saavutukset").addEventListener("click", (e) => {
  e.preventDefault();
  saavutuksetAuki = !saavutuksetAuki;
  piirraSaavutukset();
  if (saavutuksetAuki) {
    document.getElementById("saavutukset").scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

// Logo vie etusivulle: suljetaan myös saavutukset.
document.getElementById("koti-linkki").addEventListener("click", () => {
  saavutuksetAuki = false;
  piirraSaavutukset();
});
