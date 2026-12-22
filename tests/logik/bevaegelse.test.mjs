// Bevaegelse (v15.88): de to programmer, Kort og Fuld. Den rigtige data og beregning hentes ud
// af index.html (blokken "BEVAEGELSE - DATA"), saa testen regner paa den kode, siden koerer.
// Modulet har ingen point og gemmer intet - her er det kun oevelserne, trinnene, springene og tiden.
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const start = html.indexOf("// BEVAEGELSE - DATA.");
const slut = html.indexOf("// BEVAEGELSE - SIDEN");
if (start < 0 || slut < 0 || slut < start) throw new Error("kunne ikke finde Bevægelse-blokken i index.html");
const B = new Function(html.slice(start, slut) + "\nreturn { BEVAEGELSE, BEVAEGELSE_OPVARMNING, BEVAEGELSE_PROGRAMMER, bevaegelseOevelse, bevaegelseProgram, bevaegelseRunder, bevaegelseTrin, bevaegelseStoreSpring, bevaegelseAnslaaet, bevaegelseMinutter };")();

let ok = 0, fejl = 0;
const t = (n, b, info) => { b ? (ok++, console.log("  ok   " + n)) : (fejl++, console.log("  FEJL  " + n + (info !== undefined ? "\n         " + JSON.stringify(info) : ""))); };
const ens = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ex = k => B.bevaegelseOevelse(k);

console.log("\nBevægelse · øvelserne");
t("syv øvelser i programmets rækkefølge - sprintene tidligt", ens(B.BEVAEGELSE.map(e => e.navn), ["Hopsaløb", "Sprint", "Fjederhop", "Skøjtehop", "Løbespring", "Længdehop", "Hop ned og op"]));
t("koderne følger videopladserne: b, g, a, c, e, d, f", ens(B.BEVAEGELSE.map(e => e.kode), ["b", "g", "a", "c", "e", "d", "f"]));
t("hver øvelse har en beskrivelse på 1-3 sætninger og et Husk", B.BEVAEGELSE.every(e => {
  const s = e.tekst.split(/[.!?](?=\s+[A-ZÆØÅ0-9]|\s*$)/).filter(x => x.trim()).length;
  return s >= 1 && s <= 3 && e.husk && e.husk.length > 5;
}), B.BEVAEGELSE.map(e => e.tekst));
t("på tid: Hopsaløb 20 s (pause 30) og Fjederhop 20 s (pause 45)", ex("b").sek === 20 && ex("b").pause === 30 && ex("a").sek === 20 && ex("a").pause === 45 && !ex("a").maal);
t("pogos: hurtige, fjedrende hop i 20 sekunder - stop før tid, hvis de bliver tunge", /20 sekunder/.test(ex("a").tekst) && /Stop før tid, hvis hoppene bliver tunge/.test(ex("a").tekst));
t("sprint: 15 meter pr. runde, 90 s pause", ex("g").maal === "Sprint 15 meter" && ex("g").pause === 90 && ex("g").sprint === true);
t("gentagelser: skaters 5 til hver side, bound 5 på hvert ben, broad 5 spring, drop 5 hop fra et lavt trin - 45 s pause",
  ex("c").maal === "5 til hver side" && ex("e").maal === "5 på hvert ben" && ex("d").maal === "5 spring" && ex("f").maal === "5 hop fra et lavt trin"
  && ["c", "e", "d", "f"].every(k => ex(k).pause === 45 && !ex(k).sek));
t("anslået tid pr. runde: sprint 5 s, skaters og bound 15 s, broad og drop 20 s", ex("g").anslaaetSek === 5 && ex("c").anslaaetSek === 15 && ex("e").anslaaetSek === 15 && ex("d").anslaaetSek === 20 && ex("f").anslaaetSek === 20);
t("drop jumps: kun fra et lavt trin, højst 20-30 cm, ikke en kasse", /lavt trin/.test(ex("f").husk) && /20-30 cm/.test(ex("f").husk) && /kasse/.test(ex("f").husk));
t("opvarmningen: 120 s, let løb på stedet, høje knæ og hælspark", B.BEVAEGELSE_OPVARMNING.sek === 120 && /Let løb på stedet, høje knæ og hælspark/.test(B.BEVAEGELSE_OPVARMNING.tekst));
t("ingen tekst nævner point", !JSON.stringify([B.BEVAEGELSE, B.BEVAEGELSE_OPVARMNING, B.BEVAEGELSE_PROGRAMMER]).toLowerCase().includes("point"));

console.log("\nBevægelse · Kort og Fuld");
t("Kort: 2 runder og 3 sprint · Fuld: 3 runder og 4 sprint", ens(B.BEVAEGELSE_PROGRAMMER.kort, { navn: "Kort", runder: 2, sprints: 3, form: "blokke" }) && ens(B.BEVAEGELSE_PROGRAMMER.fuld, { navn: "Fuld", runder: 3, sprints: 4, form: "blokke" }));
t("store spring: Kort 60, Fuld 90 (skaters begge sider, bound begge ben, broad, drop)", B.bevaegelseStoreSpring("kort") === 60 && B.bevaegelseStoreSpring("fuld") === 90, [B.bevaegelseStoreSpring("kort"), B.bevaegelseStoreSpring("fuld")]);
t("pogos og skips tæller ikke som store spring", ex("a").store === 0 && ex("b").store === 0);
for (const id of ["kort", "fuld"]) {
  const trin = B.bevaegelseTrin(id), p = B.BEVAEGELSE_PROGRAMMER[id];
  t(`${p.navn}: opvarmningen én gang, først`, trin[0].type === "opvarmning" && trin[0].sek === 120 && trin.filter(x => x.type === "opvarmning").length === 1);
  t(`${p.navn}: runderne i rækkefølge, hver efterfulgt af sin pause`, (() => {
    const forventet = [];
    for (const e of B.BEVAEGELSE) { const n = e.sprint ? p.sprints : p.runder;
      for (let r = 1; r <= n; r++) forventet.push((e.sek ? "tid" : "maal") + ":" + e.kode + r + "/" + n, "pause:" + e.kode + r + "/" + n); }
    forventet.pop();
    return ens(trin.slice(1).map(x => x.type + ":" + x.kode + x.runde + "/" + x.runder), forventet);
  })());
  t(`${p.navn}: den allersidste pause er væk - programmet slutter med drop jumps`, trin.at(-1).type === "maal" && trin.at(-1).kode === "f" && trin.at(-1).runde === p.runder);
  t(`${p.navn}: pauserne følger øvelsen`, trin.filter(x => x.type === "pause").every(x => x.sek === ex(x.kode).pause));
  t(`${p.navn}: gentagelserne pr. runde er de samme som i det andet program`, trin.filter(x => x.type === "maal").every(x => x.maal === ex(x.kode).maal));
}
// Kort: 120 + skips 2*(20+30) + sprints 3*(5+90) + pogos 2*(20+45) + skaters og bound 2 * 2*(15+45)
//       + broad 2*(20+45) + drop 2*20+45 (ingen sidste pause) = 1090 s
// Fuld: 120 + 3*50 + 4*95 + 3*65 + 2 * 3*60 + 3*65 + 3*20+2*45 = 1550 s
t("anslået varighed regnes af data: Kort 1090 s, Fuld 1550 s", B.bevaegelseAnslaaet("kort") === 1090 && B.bevaegelseAnslaaet("fuld") === 1550, [B.bevaegelseAnslaaet("kort"), B.bevaegelseAnslaaet("fuld")]);
t("og vises som ca. 19 og ca. 26 min (rundet op)", B.bevaegelseMinutter(B.bevaegelseAnslaaet("kort")) === 19 && B.bevaegelseMinutter(B.bevaegelseAnslaaet("fuld")) === 26);
t("resten fra et trin er summen af de trin, der er tilbage", B.bevaegelseAnslaaet("kort", 1) === 1090 - 120 && B.bevaegelseAnslaaet("kort", B.bevaegelseTrin("kort").length) === 0);
t("minutterne rundes op og er mindst 1", B.bevaegelseMinutter(0) === 1 && B.bevaegelseMinutter(61) === 2 && B.bevaegelseMinutter(60) === 1);
t("et ukendt program giver ingen trin", B.bevaegelseTrin("lang").length === 0 && B.bevaegelseStoreSpring("lang") === 0);
t("ændres runderne i data, følger springene og trinnene med", (() => {
  const gem = B.BEVAEGELSE_PROGRAMMER.kort.runder; B.BEVAEGELSE_PROGRAMMER.kort.runder = 4;
  const r = B.bevaegelseStoreSpring("kort") === 120 && B.bevaegelseTrin("kort").filter(x => x.kode === "c" && x.type === "maal").length === 4;
  B.BEVAEGELSE_PROGRAMMER.kort.runder = gem; return r; })());

console.log("\nBevægelse · rundgang (alle øvelser én gang, så hele runden igen)");
B.BEVAEGELSE_PROGRAMMER.proeve = { navn: "Prøve", runder: 2, sprints: 3, form: "rundgang" };
{
  const trin = B.bevaegelseTrin("proeve").filter(x => x.type !== "pause" && x.type !== "opvarmning").map(x => x.kode + x.runde);
  t("runde 1 af alle øvelser, så runde 2 af alle - sprinten tager sin 3. runde til sidst",
    ens(trin, ["b1", "g1", "a1", "c1", "e1", "d1", "f1", "b2", "g2", "a2", "c2", "e2", "d2", "f2", "g3"]), trin);
  const alle = B.bevaegelseTrin("proeve");
  t("hver runde har sin pause, og den allersidste pause er væk", alle.at(-1).type !== "pause" && alle.filter(x => x.type === "pause").length === trin.length - 1);
  t("samme antal store spring og samme anslåede tid (kun den sidste, udeladte pause er en anden)", B.bevaegelseStoreSpring("proeve") === B.bevaegelseStoreSpring("kort")
    && B.bevaegelseAnslaaet("proeve") === B.bevaegelseAnslaaet("kort") + B.bevaegelseOevelse("f").pause - B.bevaegelseOevelse("g").pause);
}
delete B.BEVAEGELSE_PROGRAMMER.proeve;
t("Kort og Fuld er i dag blokke: alle runder af én øvelse i træk", B.BEVAEGELSE_PROGRAMMER.kort.form === "blokke" && B.BEVAEGELSE_PROGRAMMER.fuld.form === "blokke");

console.log(`\n${ok} ok, ${fejl} fejl`);
process.exit(fejl ? 1 : 0);
