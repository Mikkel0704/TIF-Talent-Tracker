// Bevaegelse (v15.88): programmet paa 10 minutter. Den rigtige data og beregning hentes ud af
// index.html (blokken "BEVAEGELSE - DATA"), saa testen regner paa den kode, siden koerer.
// Modulet har ingen point og gemmer intet - her er det kun oevelserne, trinnene og tiden.
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const start = html.indexOf("// BEVAEGELSE - DATA.");
const slut = html.indexOf("// BEVAEGELSE - SIDEN");
if (start < 0 || slut < 0 || slut < start) throw new Error("kunne ikke finde Bevægelse-blokken i index.html");
const blok = html.slice(start, slut);
const B = new Function(blok + "\nreturn { BEVAEGELSE, BEVAEGELSE_OPVARMNING, BEVAEGELSE_PROGRAM, bevaegelseTrin, bevaegelseVarighed, bevaegelseTidslinje, bevaegelseUr, bevaegelseStatus, bevaegelseOevelse };")();

let ok = 0, fejl = 0;
const t = (n, b, info) => { b ? (ok++, console.log("  ok   " + n)) : (fejl++, console.log("  FEJL  " + n + (info !== undefined ? "\n         " + JSON.stringify(info) : ""))); };
const ens = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log("\nBevægelse · øvelserne");
t("syv øvelser i programmets rækkefølge", ens(B.BEVAEGELSE.map(e => e.navn), ["Pogos", "Skips", "Skaters", "Broad jumps", "Straight bound", "Drop jumps", "Sprints"]));
t("koderne er a-g - ét lille bogstav hver", ens(B.BEVAEGELSE.map(e => e.kode), ["a", "b", "c", "d", "e", "f", "g"]));
t("hver øvelse har en beskrivelse på 1-3 sætninger og et Husk", B.BEVAEGELSE.every(e => {
  // En saetning slutter med . ! eller ? foran et stort bogstav, et tal eller enden ("pr. runde" er ikke en ny).
  const s = e.tekst.split(/[.!?](?=\s+[A-ZÆØÅ0-9]|\s*$)/).filter(x => x.trim()).length;
  return s >= 1 && s <= 3 && e.husk && e.husk.length > 5;
}), B.BEVAEGELSE.map(e => e.tekst));
t("drop jumps siger: kun fra et lavt trin, højst 20-30 cm, ikke en kasse", /lavt trin/.test(B.bevaegelseOevelse("f").husk) && /20-30 cm/.test(B.bevaegelseOevelse("f").husk) && /kasse/.test(B.bevaegelseOevelse("f").husk));
t("broad jumps og drop jumps: 4 hop pr. runde", /4 hop pr\. runde/.test(B.bevaegelseOevelse("d").tekst) && /4 hop pr\. runde/.test(B.bevaegelseOevelse("f").tekst));
t("sprints: 15 meter og gå roligt tilbage", /15 meter/.test(B.bevaegelseOevelse("g").tekst) && /roligt tilbage/.test(B.bevaegelseOevelse("g").tekst));
t("ingen tekst nævner point", !JSON.stringify([B.BEVAEGELSE, B.BEVAEGELSE_OPVARMNING]).toLowerCase().includes("point"));
t("opvarmningen: let løb på stedet, høje knæ og hælspark", /Let løb på stedet/.test(B.BEVAEGELSE_OPVARMNING.tekst) && /høje knæ/.test(B.BEVAEGELSE_OPVARMNING.tekst) && /hælspark/.test(B.BEVAEGELSE_OPVARMNING.tekst));

console.log("\nBevægelse · programmet");
t("programmet varer præcis 600 sekunder (10:00)", B.bevaegelseVarighed() === 600, B.bevaegelseVarighed());
const tl = B.bevaegelseTidslinje().map(x => B.bevaegelseUr(x.start) + " " + x.navn);
t("tidslinjen: 0:00 Opvarmning, 1:00 Pogos, 2:20 Skips, 3:40 Skaters, 5:00 Broad jumps, 6:20 Straight bound, 7:40 Drop jumps, 9:00 Sprints, 10:00 Færdig",
  ens(tl, ["0:00 Opvarmning", "1:00 Pogos", "2:20 Skips", "3:40 Skaters", "5:00 Broad jumps", "6:20 Straight bound", "7:40 Drop jumps", "9:00 Sprints", "10:00 Færdig"]), tl);
t("og i sekunder: 0, 60, 140, 220, 300, 380, 460, 540, 600", ens(B.bevaegelseTidslinje().map(x => x.start), [0, 60, 140, 220, 300, 380, 460, 540, 600]));
const trin = B.bevaegelseTrin();
t("trinnene ligger i forlængelse af hinanden uden huller", trin.every((x, i) => i === 0 ? x.start === 0 : x.start === trin[i - 1].start + trin[i - 1].sek));
t("opvarmning 60 s først", trin[0].type === "opvarmning" && trin[0].sek === 60);
for (const k of ["a", "b", "c", "d", "e", "f"]) {
  const mine = trin.filter(x => x.kode === k);
  t(`${B.bevaegelseOevelse(k).navn}: 2 runder af 20 s arbejde + 20 s pause (80 s)`,
    ens(mine.map(x => x.type + x.runde + ":" + x.sek), ["kor1:20", "pause1:20", "kor2:20", "pause2:20"]) && mine.every(x => x.runder === 2));
}
const sprint = trin.filter(x => x.kode === "g");
t("sprints: 3 vinduer af 20 s (sprint og gå tilbage), ingen pause for sig", ens(sprint.map(x => x.type + x.runde + "/" + x.runder + ":" + x.sek), ["sprint1/3:20", "sprint2/3:20", "sprint3/3:20"]));
t("28 trin i alt", trin.length === 28, trin.length);

console.log("\nBevægelse · uret");
const st = ms => B.bevaegelseStatus(ms);
t("ved start: Opvarmning, 60 s tilbage, 10:00 i alt", st(0).trin.navn === "Opvarmning" && st(0).igen === 60 && B.bevaegelseUr(st(0).ialtIgen) === "10:00");
t("efter 59,5 s: stadig opvarmning, uret viser 1", st(59500).trin.type === "opvarmning" && Math.ceil(st(59500).igen) === 1);
t("præcis 1:00: Pogos runde 1/2 arbejde, næste øvelse Skips", st(60000).trin.kode === "a" && st(60000).trin.type === "kor" && st(60000).trin.runde === 1 && st(60000).naesteOevelse === "Skips");
t("1:25: Pogos pause efter runde 1, 15 s tilbage", st(85000).trin.type === "pause" && st(85000).trin.runde === 1 && st(85000).igen === 15);
t("9:00: Sprint 1/3", st(540000).trin.type === "sprint" && st(540000).trin.runde === 1);
t("9:59: Sprint 3/3, næste er Færdig", st(599000).trin.runde === 3 && st(599000).naesteOevelse === "Færdig");
t("10:00 og senere: færdig", st(600000).faerdig && st(3600000).faerdig);
t("negativ eller manglende tid regnes som start", st(-5000).nr === 0 && st(undefined).nr === 0);
t("uret skrives m:ss og runder op", B.bevaegelseUr(600) === "10:00" && B.bevaegelseUr(59.2) === "1:00" && B.bevaegelseUr(0) === "0:00" && B.bevaegelseUr(-3) === "0:00");

console.log(`\n${ok} ok, ${fejl} fejl`);
process.exit(fejl ? 1 : 0);
