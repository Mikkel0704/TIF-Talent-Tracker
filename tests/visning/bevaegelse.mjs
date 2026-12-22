// Bevaegelse (v15.88) i HELE appen: index.html koeres uaendret mod efterligningen i
// stoette/firebase-stedfortraeder.js. Modulet er slaaet FRA, til admin slaar en aargang til
// (clubConfig/modules.bevaegelse.{aar} = true). Testen ser, hvem der faar fanen (spiller,
// traener, admin, Se som spiller), at admin skriver true og deleteField, at en aargang, der
// slaas fra, mens barnet staar paa siden, flytter barnet, at programmets ur foelger vaeguret
// (et falsk ur), at "Færdig" paa en runde med gentagelser starter pausen, begge programmer
// (Kort og Fuld) - og at INTET skrives i databasen, mens programmet koerer.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const sted = readFileSync(new URL("./stoette/firebase-stedfortraeder.js", import.meta.url), "utf8");
const PV = /const PRIVACY_VERSION = "([^"]+)"/.exec(html)[1];
const FS = "https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js";
const ok_ = { active: true, mustChangePassword: false, privacyAcceptedAt: "2026-11-01T10:00:00Z", privacyVersion: PV };
let ok = 0, fejlet = 0;
const t = (n, b, info) => { b ? (ok++, console.log("  ok   " + n)) : (fejlet++, console.log("  FEJL  " + n + (info !== undefined ? "\n         " + JSON.stringify(info).slice(0, 600) : ""))); };
const ens = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const browser = await chromium.launch();

const BRUGERE = {
  s17:   { email: "s17@x.invalid", role: "player", playerId: "p1", years: ["2017"], ...ok_ },
  s16:   { email: "s16@x.invalid", role: "player", playerId: "p2", years: ["2016"], ...ok_ },
  demo:  { email: "d@x.invalid",   role: "player", playerId: "p3", years: ["2017"], demo: true, ...ok_ },
  tr16:  { email: "t16@x.invalid", role: "coach", years: ["2016"], ...ok_ },
  tr:    { email: "t@x.invalid",   role: "coach", years: ["2016", "2017"], ...ok_ },
  admin: { email: "a@x.invalid",   role: "admin", years: ["2017", "2016"], ...ok_ }
};
const spiller = (name, year, gender) => ({ name, year, gender, points: 0, passed: {}, history: [] });
const VIDEO = "https://eksempel.invalid/guides/b_a/1_pogos.mp4";
const DATA = moduler => ({
  users: BRUGERE,
  players: { p1: spiller("Ida Test", "2017", "pige"), p2: spiller("Mads Test", "2016", "dreng"), p3: spiller("Demo Test", "2017", "dreng") },
  clubConfig: {
    ...(moduler ? { modules: moduler } : {}),
    guideVideos: { b_a: { url: VIDEO, sti: "guides/b_a/1_pogos.mp4", lagt: "2026-12-01T10:00:00Z" } }
  }
});

// valg.ur: installer et falsk ur (Date og timere), valg.udenApi: ingen vibration og ingen Wake Lock.
async function aabn(uid, moduler, valg = {}){
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Copenhagen" });
  const page = await ctx.newPage(); const fejl = []; let nativ = 0;
  page.on("pageerror", e => fejl.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text())) fejl.push(m.text()); });
  page.on("dialog", async d => { nativ++; await d.dismiss(); });
  if (valg.ur) await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
  await page.route("**/*", r => { const u = r.request().url();
    if (u === "https://app.test/") return r.fulfill({ contentType: "text/html", body: html });
    if (u.startsWith("https://www.gstatic.com/firebasejs/")) return r.fulfill({ contentType: "application/javascript", body: sted });
    return r.abort(); });
  await page.addInitScript(([d, br, pv, udenApi]) => {
    window.__db = d; window.__bruger = br; window.__skrivninger = []; window.__lyt = [];
    try { sessionStorage.setItem("tif-demo-consent-seen", pv); } catch {}
    window.__vib = []; window.__laas = { bedt: 0, sluppet: 0 };
    // Siden kan skjules og vises af testen (som naar telefonen laegges vaek).
    window.__synlig = "visible";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => window.__synlig });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => window.__synlig !== "visible" });
    if (udenApi) {
      Object.defineProperty(Navigator.prototype, "vibrate", { configurable: true, value: undefined });
      Object.defineProperty(Navigator.prototype, "wakeLock", { configurable: true, get: () => undefined });
    } else {
      Object.defineProperty(navigator, "vibrate", { configurable: true, value: m => { window.__vib.push(m); return true; } });
      Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async type => {
        window.__laas.bedt++; window.__laas.type = type;
        const lyt = [];
        return { released: false, addEventListener: (n, f) => lyt.push(f),
          release: async function(){ if (!this.released) { this.released = true; window.__laas.sluppet++; lyt.forEach(f => f()); } } };
      } } });
    }
  }, [DATA(moduler), { uid, email: BRUGERE[uid].email }, PV, !!valg.udenApi]);
  await page.goto("https://app.test/");
  await page.waitForFunction(() => !document.getElementById("mainNav").classList.contains("hidden"), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(valg.vent ?? 400);
  const faner = () => page.evaluate(() => [...document.querySelectorAll("#mainNav button")].filter(b => getComputedStyle(b).display !== "none").map(b => b.id.replace("tab-", "")));
  const side = () => page.evaluate(() => [...document.querySelectorAll(".page")].filter(p => !p.classList.contains("hidden")).map(p => p.id));
  const gaaTil = async id => { await page.click("#tab-" + id); await page.waitForTimeout(150); };
  const tekst = s => page.evaluate(x => document.querySelector(x)?.innerText || "", s);
  const dialog = () => page.evaluate(() => { const d = document.getElementById("appDialog"); return d && !d.classList.contains("hidden") ? document.getElementById("dialogTekst").textContent : null; });
  const svar = async ja => { await page.click(ja ? "#dialogJa" : "#dialogNej"); await page.waitForTimeout(250); };
  const skrivninger = () => page.evaluate(() => JSON.stringify(window.__skrivninger));
  // Programmets skaerm, som den staar.
  const ur = () => page.evaluate(() => { const g = id => document.getElementById(id)?.textContent.trim() ?? null; const bag = document.getElementById("bevKoersel");
    return { aaben: !!bag && !bag.classList.contains("hidden"), tilstand: g("bevTilstand"), navn: g("bevNavn"), runde: g("bevRunde"), ur: g("bevUr"),
      ialt: g("bevIalt"), naeste: g("bevNaeste"), pause: g("bevPause"), tekst: g("bevTekst"), klasse: bag?.className || "",
      faerdigKnap: !!document.getElementById("bevFaerdig"), urKlasse: document.getElementById("bevUr")?.className || "" }; });
  return { page, fejl, nativ: () => nativ, faner, side, gaaTil, tekst, dialog, svar, skrivninger, ur, luk: () => ctx.close() };
}
// Serveren aendrer indstillingen (som naar admin trykker paa en anden telefon).
const serverSaetter = (a, data) => a.page.evaluate(async ([fs, d]) => { const m = await import(fs);
  await m.setDoc(m.doc({}, "clubConfig", "modules"), d, { merge: true }); }, [FS, data]);

// ------------------------------------------------------------------ hvem ser fanen
console.log("\nBevægelse er slået fra som standard");
let a = await aabn("s17", null);
t("spiller i 2017 uden indstilling: ingen fane Bevægelse", !(await a.faner()).includes("bevaegelse"), await a.faner());
await a.gaaTil("guide");
t("og intet afsnit om Bevægelse under Guides", !/"Bevægelse"/.test(await a.tekst("#parentGuideCard")));
t("ingen JS-fejl", a.fejl.length === 0, a.fejl);
await a.luk();
for (const [navn, moduler] of [["false", { bevaegelse: { "2017": false } }], ["teksten \"true\"", { bevaegelse: { "2017": "true" } }], ["kun en anden årgang", { bevaegelse: { "2016": true } }],
  ["kun Talentmærket", { talentmaerke: { "2017": false } }]]) {
  a = await aabn("s17", moduler);
  t(`spiller i 2017 med ${navn}: stadig ingen fane`, !(await a.faner()).includes("bevaegelse"), await a.faner());
  await a.luk();
}
a = await aabn("tr16", null);
t("træner uden indstilling: ingen fane", !(await a.faner()).includes("bevaegelse"));
await a.luk();
a = await aabn("admin", null);
t("admin ser altid fanen - også uden indstilling", (await a.faner()).includes("bevaegelse"));
await a.luk();

console.log("\nBevægelse slået til for 2017");
const TIL = { bevaegelse: { "2017": true } };
a = await aabn("s17", TIL);
let faner = await a.faner();
t("spiller i 2017 ser fanen Bevægelse - lige efter Jonglering", faner.includes("bevaegelse") && faner.indexOf("bevaegelse") === faner.indexOf("juggle") + 1, faner);
t("fanen hedder præcis \"Bevægelse\"", await a.page.evaluate(() => document.getElementById("tab-bevaegelse").textContent) === "Bevægelse");
await a.gaaTil("bevaegelse");
t("siden åbner", ens(await a.side(), ["bevaegelse"]));
const sideTekst = await a.tekst("#bevaegelse");
const oevelser = await a.page.evaluate(() => [...document.querySelectorAll("#bevaegelseArea .ladderrow b")].map(b => b.textContent));
t("alle syv øvelser står i programmets rækkefølge", ens(oevelser, ["Hopsaløb", "Sprint", "Fjederhop", "Skøjtehop", "Løbespring", "Længdehop", "Hop ned og op"]), oevelser);
t("hver øvelse har et Husk", (sideTekst.match(/Husk: /g) || []).length === 7);
const valg = await a.page.evaluate(() => [...document.querySelectorAll("#bevaegelseProgramArea button")].map(b => ({ id: b.id, tekst: b.innerText.replace(/\s+/g, " ").trim() })));
t("startskærmen: vælg Kort eller Fuld med minutter, runder, sprint og store spring",
  ens(valg, [{ id: "bevStart-kort", tekst: "▶ Kort ca. 19 min · 2 runder · 3 sprint · 60 store spring" }, { id: "bevStart-fuld", tekst: "▶ Fuld ca. 26 min · 3 runder · 4 sprint · 90 store spring" }]), valg);
t("vejledningen: højst 2 gange om ugen med hviledag, start med Kort, Fuld efter ca. 4 uger, de yngste på Kort, hold pauserne",
  /Højst 2 gange om ugen - med mindst én hviledag imellem/.test(sideTekst) && /Start med Kort\. Gå til Fuld efter ca\. 4 uger, når dine landinger er bløde og sikre/.test(sideTekst)
  && /De yngste spillere bliver på Kort/.test(sideTekst) && /Hold pauserne\. Du bliver hurtigere af at løbe og springe frisk - ikke træt/.test(sideTekst));
t("kortene: Skøjtehop '5 til hver side', Kort 2 · Fuld 3 runder, 45 sek. pause; Fjederhop '20 sek.'; Sprint Kort 3 · Fuld 4", await a.page.evaluate(() => {
  const r = n => [...document.querySelectorAll("#bevaegelseArea .ladderrow")].find(x => x.querySelector("b").textContent === n)?.innerText.replace(/\s+/g, " ") || "";
  return /5 til hver side/.test(r("Skøjtehop")) && /Kort 2 · Fuld 3 runder · 45 sek\. pause/.test(r("Skøjtehop")) && /20 sek\./.test(r("Fjederhop")) && /Stop før tid/.test(r("Fjederhop"))
    && /Kort 3 · Fuld 4 sprint · 90 sek\. pause/.test(r("Sprint")); }));
t("intet om 10 minutter eller 20 sekunders pause", !/10 minutter|20 sekunders pause/.test(sideTekst));
t("ingen engelske øvelsesnavne på siden", !/Pogos|Skips|Skaters|Broad jumps|Straight bound|Drop jumps|Sprints/.test(sideTekst));
t("sikkerheden: græs eller blødt underlag, lavt trin, stop hvis det gør ondt, ca. 15 meter",
  /græs eller et andet blødt underlag/.test(sideTekst) && /lavt trin/.test(sideTekst) && /Gør det ondt, så stop/.test(sideTekst) && /15 meter plads/.test(sideTekst));
t("siden nævner ingen point", !/point/i.test(sideTekst));
t("ingen vandret scroll ved 390 px", await a.page.evaluate(() => document.documentElement.scrollWidth <= 390));
await a.page.screenshot({ path: new URL("./bevaegelse-side.png", import.meta.url).pathname, fullPage: true, animations: "disabled" });

console.log("\nInstruktionsvideoen (plads b_a)");
const knapper = await a.page.evaluate(() => [...document.querySelectorAll("#bevaegelseArea .ladderrow")].map(r => ({ navn: r.querySelector("b").textContent,
  video: [...r.querySelectorAll("button.videoknap")].map(b => b.getAttribute("onclick")) })));
t("Fjederhop har knappen \"▶ Se video\" - samme knap som fodteknikken (visGuideVideo('b_a'))", ens(knapper.find(k => k.navn === "Fjederhop"), { navn: "Fjederhop", video: ["visGuideVideo('b_a')"] }), knapper);
t("øvelserne uden video viser ingen knap", knapper.filter(k => k.navn !== "Fjederhop").every(k => k.video.length === 0), knapper);
await a.page.click('#bevaegelseArea button.videoknap');
await a.page.waitForTimeout(150);
t("afspilleren åbner med titlen Fjederhop og videoens adresse", await a.page.evaluate(v => { const b = document.getElementById("guideVideoBag");
  return !!b && !b.classList.contains("hidden") && document.getElementById("guideVideoTitel").textContent === "Fjederhop" && document.getElementById("guideVideoEl").getAttribute("src") === v; }, VIDEO));
await a.page.click("#guideVideoLuk"); await a.page.waitForTimeout(100);

await a.gaaTil("guide");
const guideTekst = await a.tekst("#parentGuideCard");
t("Guides har et afsnit om Bevægelse", /"Bevægelse":/.test(guideTekst));
t("afsnittet nævner ingen point", !/point/i.test((/"Bevægelse":[^\n]*/.exec(guideTekst) || [""])[0]));

console.log("\nÅrgangen slås fra, mens barnet står på siden");
await a.gaaTil("bevaegelse");
await a.page.click("#bevStart-fuld"); await a.page.waitForTimeout(150);
t("programmet kører", (await a.ur()).aaben);
await serverSaetter(a, { bevaegelse: { "2017": false } });
await a.page.waitForTimeout(300);
t("fanen forsvinder", !(await a.faner()).includes("bevaegelse"));
t("barnet flyttes til Daglig fodteknik", ens(await a.side(), ["footwork"]), await a.side());
t("og programmet lukkes", !(await a.ur()).aaben);
t("afsnittet under Guides forsvinder også", await a.page.evaluate(() => document.getElementById("guideBevaegelse").classList.contains("hidden")));
await serverSaetter(a, { bevaegelse: { "2017": true } });
await a.page.waitForTimeout(300);
t("slås den til igen, kommer fanen tilbage - uden genindlæsning", (await a.faner()).includes("bevaegelse"));
t("ingen JS-fejl", a.fejl.length === 0, a.fejl);
await a.luk();

a = await aabn("s16", TIL);
t("spiller i 2016 ser ingen fane, når kun 2017 er slået til", !(await a.faner()).includes("bevaegelse"));
await a.gaaTil("guide");
t("og intet afsnit under Guides", !/"Bevægelse":/.test(await a.tekst("#parentGuideCard")));
await a.luk();
a = await aabn("demo", TIL);
t("demo-login i 2017 ser fanen (følger barnets årgang)", (await a.faner()).includes("bevaegelse"));
await a.luk();
a = await aabn("tr16", TIL);
t("træner med kun 2016: ingen fane", !(await a.faner()).includes("bevaegelse"));
await a.luk();
a = await aabn("tr", TIL);
t("træner med 2016 og 2017: fanen, fordi én af årgangene har det", (await a.faner()).includes("bevaegelse"));
await a.gaaTil("bevaegelse");
t("og træneren ser øvelserne", /Hopsaløb[\s\S]*Hop ned og op/.test(await a.tekst("#bevaegelseArea")));
t("ingen JS-fejl", a.fejl.length === 0, a.fejl);
await a.luk();

// ------------------------------------------------------------------ admin slaar til og fra
console.log("\nAdmin slår Bevægelse til og fra pr. årgang");
// Admins reserve-kaaring af Maanedens spiller skriver efter godt et sekund - den skal vaere
// overstaaet, foer skrivningerne taelles.
a = await aabn("admin", { bevaegelse: { "2016": true } }, { vent: 1800 });
await a.gaaTil("admin");
await a.page.evaluate(() => document.querySelectorAll("#admin details").forEach(d => d.open = true));
const linje = aar => a.page.evaluate(y => { const l = [...document.querySelectorAll("#yearControlArea .yearline")].find(x => x.querySelector("b").textContent === y);
  return l ? { tekst: l.querySelector(".small").textContent, knapper: [...l.querySelectorAll("button")].map(b => b.textContent) } : null; }, aar);
let l17 = await linje("2017");
t("2017: 'Bevægelse: fra' og knappen 'Bevægelse fra' ved siden af Talentmærket", /Bevægelse: fra/.test(l17?.tekst) && ens(l17?.knapper.slice(1), ["Mærke til", "Bevægelse fra"]), l17);
t("2016: 'Bevægelse til'", /Bevægelse: til/.test((await linje("2016"))?.tekst) && (await linje("2016")).knapper.includes("Bevægelse til"));
const klikAar = (aar, knap) => a.page.evaluate(([y, k]) => [...document.querySelectorAll("#yearControlArea .yearline")].find(x => x.querySelector("b").textContent === y)
  .querySelectorAll("button").forEach(b => { if (b.textContent === k) b.click(); }), [aar, knap]);
let foer = await a.skrivninger();
await klikAar("2017", "Bevægelse fra"); await a.page.waitForTimeout(200);
t("at slå til spørger først på dansk", /Slå Bevægelse TIL for årgang 2017\?/.test(await a.dialog() || ""), await a.dialog());
await a.svar(false);
t("Annullér skriver intet", (await a.skrivninger()) === foer);
await klikAar("2017", "Bevægelse fra"); await a.page.waitForTimeout(200); await a.svar(true);
let w = JSON.parse(await a.skrivninger()).slice(JSON.parse(foer).length);
t("OK skriver clubConfig/modules med bevaegelse.2017 = true (merge)", w.length === 1 && w[0].navn === "clubConfig" && w[0].id === "modules" && w[0].merge && ens(w[0].data.bevaegelse, { "2017": true }), w);
t("og intet andet (ingen spillere, ingen point)", w.every(x => x.navn === "clubConfig"));
t("2016 står stadig til i databasen", await a.page.evaluate(() => JSON.stringify(window.__db.clubConfig.modules.bevaegelse) === JSON.stringify({ "2016": true, "2017": true })));
l17 = await linje("2017");
t("knappen skifter til 'Bevægelse til'", l17?.knapper.includes("Bevægelse til") && /Bevægelse: til/.test(l17.tekst), l17);
foer = await a.skrivninger();
await klikAar("2017", "Bevægelse til"); await a.page.waitForTimeout(200);
t("at slå fra spørger også", /Slå Bevægelse FRA for årgang 2017\?/.test(await a.dialog() || ""), await a.dialog());
await a.svar(true);
w = JSON.parse(await a.skrivninger()).slice(JSON.parse(foer).length);
// Efterligningen gemmer skrivningen uden deleteField-markoerer (rens) og fjerner feltet i
// databasen (flet). Et tomt bevaegelse-kort i skrivningen + et felt, der er vaek bagefter,
// er derfor deleteField - false eller et manglende felt ville have efterladt "2017".
t("fra skriver deleteField for 2017 (feltet fjernes - ikke false)", w.length === 1 && w[0].id === "modules" && w[0].merge && ens(w[0].data.bevaegelse, {})
  && await a.page.evaluate(() => JSON.stringify(window.__db.clubConfig.modules.bevaegelse) === JSON.stringify({ "2016": true })), w);
t("koden skriver deleteField() ved fra og true ved til", /bevaegelse: \{\[y\]: on \? deleteField\(\) : true\}/.test(html));
t("admin ser stadig fanen", (await a.faner()).includes("bevaegelse"));
t("ingen JS-fejl", a.fejl.length === 0, a.fejl);
await a.luk();

console.log("\nGuidevideo-pladserne i admin");
a = await aabn("admin", null);
await a.gaaTil("admin");
await a.page.evaluate(() => document.querySelectorAll("#admin details").forEach(d => d.open = true));
const grupper = await a.page.evaluate(() => { const ud = {}; let g = null;
  for (const e of document.querySelectorAll("#guideVideoAdminArea .phasehead, #guideVideoAdminArea .coachrow")) {
    if (e.classList.contains("phasehead")) { g = e.textContent.trim(); ud[g] = []; } else ud[g].push({ navn: e.querySelector("b").textContent, status: e.querySelector(".small").textContent, knapper: [...e.querySelectorAll("button")].map(b => b.textContent) }); }
  return ud; });
t("gruppen Bevægelse har de syv øvelser", ens((grupper["Bevægelse"] || []).map(x => x.navn), ["Hopsaløb", "Sprint", "Fjederhop", "Skøjtehop", "Løbespring", "Længdehop", "Hop ned og op"]), Object.keys(grupper));
t("Fjederhop har sin video (Se, Udskift, Slet), Hopsaløb har ingen (Læg op)", ens(grupper["Bevægelse"]?.[2]?.knapper, ["Se", "Udskift", "Slet"]) && ens(grupper["Bevægelse"]?.[0]?.knapper, ["Læg op"]));
t("pladserne hedder b_ + koden, i programmets rækkefølge", await a.page.evaluate(() => [...document.querySelectorAll("#guideVideoAdminArea button")].map(b => b.getAttribute("onclick")).filter(x => /'b_/.test(x)).map(x => /'(b_.)'/.exec(x)[1])
  .filter((x, i, l) => l.indexOf(x) === i).join(",")) === "b_b,b_g,b_a,b_c,b_e,b_d,b_f");
await a.luk();

// ------------------------------------------------------------------ Se som spiller
console.log("\nSe som spiller");
a = await aabn("admin", TIL, { vent: 1800 });
const adminFaner = await a.faner();
await a.gaaTil("admin");
await a.page.evaluate(() => { document.getElementById("adminSeSomSpiller").open = true; });
foer = await a.skrivninger();
await a.page.selectOption("#seSomSpillerValg", "p1");
await a.page.click('#adminSeSomSpiller button:has-text("Vis som spiller")'); await a.page.waitForTimeout(250);
t("Ida (2017, slået til): Fodteknik, Jonglering, Bevægelse og Rangliste", ens(await a.faner(), ["footwork", "juggle", "bevaegelse", "leaderboard"]), await a.faner());
await a.gaaTil("bevaegelse");
t("siden Bevægelse vises i visningen", ens(await a.side(), ["bevaegelse"]) && /Hopsaløb[\s\S]*Hop ned og op/.test(await a.tekst("#bevaegelseArea")));
t("Kort, Fuld og Se video er ikke slået fra (de skriver intet)", await a.page.evaluate(() => [...document.querySelectorAll("#bevaegelseProgramArea button, #bevaegelseArea button")].every(b => !b.disabled)));
await a.page.click("#bevStart-kort"); await a.page.waitForTimeout(150);
t("programmet kan køres i visningen", (await a.ur()).aaben && (await a.ur()).navn === "Opvarmning");
await a.page.click("#bevStop"); await a.page.waitForTimeout(100);
await a.page.evaluate(() => { window.toggleYearBevaegelse("2017"); }); await a.page.waitForTimeout(150);
t("admins knap kaldt direkte i visningen: 'Det her er kun en visning'", /^Det her er kun en visning/.test(await a.dialog() || ""), await a.dialog());
await a.svar(true);
t("visningen har intet skrevet", (await a.skrivninger()) === foer);
await a.page.click('#seSomSpillerBanner button:has-text("Tilbage til admin")'); await a.page.waitForTimeout(250);
t("tilbage: admins faner som før", ens(await a.faner(), adminFaner), await a.faner());
await a.page.selectOption("#seSomSpillerValg", "p2");
await a.page.click('#adminSeSomSpiller button:has-text("Vis som spiller")'); await a.page.waitForTimeout(250);
t("Mads (2016, slået fra): ingen Bevægelse i visningen", ens(await a.faner(), ["footwork", "juggle", "leaderboard"]), await a.faner());
await a.page.evaluate(() => window.showPage("bevaegelse")); await a.page.waitForTimeout(150);
await serverSaetter(a, { updatedAt: null });   // indstillingen svarer igen - siden skal flytte barnet
await a.page.waitForTimeout(300);
t("står visningen alligevel på siden, flyttes den til Daglig fodteknik", ens(await a.side(), ["footwork"]), await a.side());
await a.page.click('#seSomSpillerBanner button:has-text("Tilbage til admin")'); await a.page.waitForTimeout(250);
t("tilbage igen: admin har fanen", (await a.faner()).includes("bevaegelse"));
t("ingen skrivning i visningen (kun testens egen indstilling)", JSON.parse(await a.skrivninger()).slice(JSON.parse(foer).length).every(x => x.navn === "clubConfig" && x.id === "modules" && !("bevaegelse" in x.data)));
t("ingen JS-fejl", a.fejl.length === 0, a.fejl);
await a.luk();

// ------------------------------------------------------------------ programmets ur
const skud = async (a, navn) => a.page.screenshot({ path: new URL(`./bevaegelse-${navn}.png`, import.meta.url).pathname, animations: "disabled" });
// Trykker sig igennem resten: Færdig paa gentagelser, Spring over paa alt andet.
async function gennem(a, til = () => false){
  for (let i = 0; i < 80; i++) {
    const u = await a.ur();
    if (!u.aaben || u.tilstand === "Færdig!" || til(u)) return u;
    await a.page.click(u.faerdigKnap ? "#bevFaerdig" : "#bevSpring");
  }
  return a.ur();
}
console.log("\nKort med et falsk ur");
a = await aabn("s17", TIL, { ur: true });
await a.gaaTil("bevaegelse");
await skud(a, "start");
await a.page.clock.pauseAt(new Date("2026-12-10T12:05:00+01:00"));
const foerProgram = await a.skrivninger();
await a.page.click("#bevStart-kort");
let u = await a.ur();
t("Start: Kør! · Opvarmning · 120 · ca. 19 min tilbage · næste Hopsaløb", u.aaben && u.tilstand === "Kør!" && u.navn === "Opvarmning" && u.ur === "120" && u.ialt === "ca. 19 min" && /Hopsaløb/.test(u.naeste) && /Let løb på stedet/.test(u.tekst), u);
t("et tidsstyret trin har Pause - ingen Færdig-knap", u.pause === "Pause" && !u.faerdigKnap);
t("skærmen holdes vågen (Wake Lock 'screen')", await a.page.evaluate(() => window.__laas.bedt === 1 && window.__laas.type === "screen"));
t("ingen vibration ved start", await a.page.evaluate(() => window.__vib.length === 0));
await a.page.clock.runFor(60000);
u = await a.ur();
t("efter 60 s: 60 tilbage af opvarmningen", u.ur === "60" && u.navn === "Opvarmning", u);
await a.page.clock.runFor(60000);
u = await a.ur();
t("2:00 går den selv videre: Kør! · Hopsaløb · Runde 1/2 · 20 · næste Sprint", u.tilstand === "Kør!" && u.navn === "Hopsaløb" && u.runde === "Runde 1/2" && u.ur === "20" && /Sprint/.test(u.naeste) && /^Husk: /.test(u.tekst), u);
t("og telefonen vibrerer ved skiftet", await a.page.evaluate(() => JSON.stringify(window.__vib)) === "[[350]]");
await a.page.clock.runFor(20000);
u = await a.ur();
t("efter 20 s: Pause 30 · Runde 1/2 klaret · næste Hopsaløb 2/2", u.tilstand === "Pause" && u.navn === "Hopsaløb" && u.runde === "Runde 1/2 klaret" && u.ur === "30" && /Næste: Hopsaløb 2\/2/.test(u.tekst) && /pause/.test(u.klasse), u);
t("pausen vibrerer anderledes", await a.page.evaluate(() => JSON.stringify(window.__vib.at(-1))) === "[120,80,120]");
await a.page.clock.runFor(5000);
await a.page.click("#bevPause");
u = await a.ur();
t("Pause-knappen: 'På pause', knappen hedder Fortsæt, 25 tilbage", u.tilstand === "På pause" && u.pause === "Fortsæt" && u.ur === "25", u);
await a.page.clock.runFor(90000);
t("90 s på pause: uret står stille", (await a.ur()).ur === "25");
await a.page.click("#bevPause");
await a.page.clock.runFor(5000);
u = await a.ur();
t("Fortsæt: uret går videre fra 25 (nu 20)", u.ur === "20" && u.tilstand === "Pause" && u.pause === "Pause", u);
await a.page.clock.runFor(20000);
u = await a.ur();
t("Hopsaløb runde 2/2", u.navn === "Hopsaløb" && u.runde === "Runde 2/2" && u.tilstand === "Kør!", u);
await a.page.clock.runFor(20000);
u = await a.ur();
t("pausen efter sidste runde viser næste øvelse: Gør klar til Sprint", u.tilstand === "Pause" && /Gør klar til Sprint/.test(u.tekst) && /Sprint/.test(u.naeste), u);
// Vaeguret: telefonen sover i 100 s. Kun Date.now flyttes - ingen timere naar at koere. Pausen
// (30 s) er forbi, og programmet staar ved sprinten, som venter paa barnet - ikke laengere.
const vibFoer = await a.page.evaluate(() => window.__vib.length);
await a.page.evaluate(() => { window.__synlig = "hidden"; document.dispatchEvent(new Event("visibilitychange")); });
t("skjules siden, slippes Wake Lock", await a.page.evaluate(() => window.__laas.sluppet === 1));
const nuMs = await a.page.evaluate(() => Date.now());
await a.page.clock.setSystemTime(nuMs + 100000);
await a.page.evaluate(() => { window.__synlig = "visible"; document.dispatchEvent(new Event("visibilitychange")); });
await a.page.waitForTimeout(50);
u = await a.ur();
t("100 s i lommen: sprint 1/3 venter - stort mål, ingen nedtælling", u.navn === "Sprint" && u.runde === "Runde 1/3" && u.ur === "Sprint 15 meter" && /bevmaal/.test(u.urKlasse) && u.tilstand === "Kør!", u);
t("trinnet med gentagelser har en stor Færdig-knap og ingen Pause", u.faerdigKnap && u.pause === null, u);
t("vises siden igen, tages Wake Lock igen", await a.page.evaluate(() => window.__laas.bedt === 2));
t("én vibration for springet i lommen", await a.page.evaluate(n => window.__vib.length === n + 1, vibFoer));
t("tilbage er et skøn: 'ca. N min'", /^ca\. \d+ min$/.test(u.ialt), u.ialt);
await a.page.clock.runFor(60000);
u = await a.ur();
t("et minut senere: sprinten venter stadig", u.runde === "Runde 1/3" && u.ur === "Sprint 15 meter", u);
await a.page.click("#bevFaerdig");
u = await a.ur();
t("Færdig starter pausen: Pause · 90 · Runde 1/3 klaret · gå roligt tilbage", u.tilstand === "Pause" && u.ur === "90" && u.runde === "Runde 1/3 klaret" && /gå roligt tilbage/.test(u.tekst), u);
await skud(a, "pause");
await a.page.click("#bevSpring");
u = await a.ur();
t("Spring over i pausen: Runde 2/3", u.runde === "Runde 2/3" && u.faerdigKnap, u);
await a.page.click("#bevFaerdig");
await a.page.clock.runFor(90000);
u = await a.ur();
t("pausen går selv videre efter 90 s: Runde 3/3", u.runde === "Runde 3/3", u);
await a.page.click("#bevFaerdig");
await a.page.clock.runFor(90000);
u = await a.ur();
t("efter sidste sprint og pause: Fjederhop på tid - 20 s, ingen Færdig-knap", u.navn === "Fjederhop" && u.runde === "Runde 1/2" && u.ur === "20" && !u.faerdigKnap && u.pause === "Pause", u);
await a.page.clock.runFor(20000 + 45000 + 20000 + 45000);
u = await a.ur();
t("Fjederhop kører selv igennem: Skøjtehop 1/2 · 5 til hver side", u.navn === "Skøjtehop" && u.runde === "Runde 1/2" && u.ur === "5 til hver side" && u.faerdigKnap, u);
await skud(a, "gentagelser");
t("ingen vandret scroll med uret åbent", await a.page.evaluate(() => document.documentElement.scrollWidth <= 390));
u = await gennem(a, x => x.navn === "Hop ned og op" && x.runde === "Runde 2/2");
t("sidste trin: Hop ned og op 2/2 · 5 hop fra et lavt trin · næste Færdig", u.ur === "5 hop fra et lavt trin" && /Færdig/.test(u.naeste), u);
await a.page.click("#bevFaerdig");
u = await a.ur();
t("ingen pause efter det allersidste: Færdig-skærmen med det samme", u.aaben && u.tilstand === "Færdig!" && /faerdig/.test(u.klasse), u);
t("Færdig-skærmen siger 3 sprint og 60 store spring", /3 sprint og 60 store spring/.test(u.tekst), u.tekst);
t("færdig vibrerer og slipper Wake Lock", await a.page.evaluate(() => JSON.stringify(window.__vib.at(-1)) === "[200,100,200,100,400]" && window.__laas.sluppet === 2));
await skud(a, "faerdig");
const vibFaerdig = await a.page.evaluate(() => window.__vib.length);
await a.page.clock.runFor(60000);
t("uret er stoppet: ingen nye vibrationer efter færdig", await a.page.evaluate(() => window.__vib.length) === vibFaerdig && (await a.ur()).tilstand === "Færdig!");
await a.page.click("#bevLuk");
t("Luk: skærmen er væk, siden er der stadig", !(await a.ur()).aaben && ens(await a.side(), ["bevaegelse"]));
t("hele programmet: INGEN skrivning i databasen", (await a.skrivninger()) === foerProgram, (await a.skrivninger()).slice(0, 300));

console.log("\nFuld");
await a.page.click("#bevStart-fuld");
u = await a.ur();
t("Fuld starter med opvarmningen og ca. 26 min", u.navn === "Opvarmning" && u.ialt === "ca. 26 min" && /Fuld/.test(await a.tekst("#bevKoersel .bevtop")), u);
const set = [];
for (let i = 0; i < 120; i++) {
  const x = await a.ur();
  if (x.tilstand === "Færdig!") break;
  if (x.tilstand !== "Pause") set.push(x.navn + " " + x.runde);
  await a.page.click(x.faerdigKnap ? "#bevFaerdig" : "#bevSpring");
}
t("Fuld: 3 runder af hver øvelse og 4 sprint", ["Hopsaløb", "Fjederhop", "Skøjtehop", "Løbespring", "Længdehop", "Hop ned og op"].every(n => set.includes(n + " Runde 3/3") && !set.some(s => s.startsWith(n + " Runde 4")))
  && set.includes("Sprint Runde 4/4"), set);
t("ingen pause efter sidste hop: det sidste er Hop ned og op 3/3", set.at(-1) === "Hop ned og op Runde 3/3", set.at(-1));
t("Færdig-skærmen siger 4 sprint og 90 store spring", /4 sprint og 90 store spring/.test((await a.ur()).tekst));
await a.page.click("#bevLuk");
t("Fuld: INGEN skrivning i databasen", (await a.skrivninger()) === foerProgram);

console.log("\nStop midt i");
await a.page.click("#bevStart-kort");
await a.page.clock.runFor(130000);
t("i gang igen: Hopsaløb", (await a.ur()).navn === "Hopsaløb");
const laas = await a.page.evaluate(() => ({ ...window.__laas }));
await a.page.click("#bevStop");
t("Stop lukker skærmen og slipper Wake Lock", !(await a.ur()).aaben && await a.page.evaluate(l => window.__laas.sluppet === l.sluppet + 1 && window.__laas.bedt === l.bedt, laas));
const vibStop = await a.page.evaluate(() => window.__vib.length);
await a.page.clock.runFor(120000);
t("og uret er stoppet", await a.page.evaluate(() => window.__vib.length) === vibStop && !(await a.ur()).aaben);
await a.page.click("#bevStart-kort");
t("et nyt program starter forfra", (await a.ur()).navn === "Opvarmning" && (await a.ur()).ur === "120");
await a.page.click("#bevStop");
t("stadig ingen skrivning", (await a.skrivninger()) === foerProgram);
t("browserens egne bokse blev aldrig brugt", a.nativ() === 0);
t("ingen JS-fejl", a.fejl.length === 0, a.fejl);
await a.luk();

console.log("\nEn browser uden vibration og Wake Lock");
a = await aabn("s17", TIL, { ur: true, udenApi: true });
await a.gaaTil("bevaegelse");
await a.page.clock.pauseAt(new Date("2026-12-10T12:05:00+01:00"));
await a.page.click("#bevStart-kort");
await a.page.clock.runFor(125000);
await a.page.evaluate(() => { window.__synlig = "hidden"; document.dispatchEvent(new Event("visibilitychange")); window.__synlig = "visible"; document.dispatchEvent(new Event("visibilitychange")); });
await gennem(a);
t("programmet kører til ende uden fejl", (await a.ur()).tilstand === "Færdig!" && a.fejl.length === 0, a.fejl);
await a.luk();

await browser.close();
console.log(`\n${ok} ok, ${fejlet} fejl`);
process.exit(fejlet ? 1 : 0);
