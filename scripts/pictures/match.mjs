// Finds the picture that fits a title, from the bank of professional medical pictures. Used by assign.mjs and by the tests.
const UK = [[/haem/g, "hem"], [/anaem/g, "anem"], [/aemi/g, "emi"], [/oedem/g, "edem"], [/oesoph/g, "esoph"], [/paed/g, "ped"], [/gynaec/g, "gynec"], [/tumour/g, "tumor"], [/leuka?em/g, "leukem"], [/diarrhoe/g, "diarrhe"], [/faec/g, "fec"], [/foet/g, "fet"], [/caec/g, "cec"], [/orrhoe/g, "orrhe"], [/ischaem/g, "ischem"], [/caesar/g, "cesar"], [/sulph/g, "sulf"], [/labour/g, "labor"], [/fibre/g, "fiber"], [/isation/g, "ization"], [/uraem/g, "urem"], [/dyspnoe/g, "dyspne"], [/apnoe/g, "apne"], [/coeli/g, "celi"], [/homoe/g, "home"]];
const STOP = new Set("the and for with from into its are was that this than then what when how why your our all any not has have can may via per using use used new old high low mag very part one two three more most common other others study notes note medical medicine disease diseases disorder disorders syndrome clinical patient patients child children adult adults human normal abnormal type types stage stages acute chronic general system systemic management treatment diagnosis causes cause complete introduction overview approach review guide exam questions question mcqs mcq answers illustration image images picture depicting showing micrograph histopathology related animation still shot book caption name file edit seen case cases level related between after before during without within year week unit lecture presentation principles basic basics important importance key different classification features feature assessment evaluation criteria criterion sites site components component development correlates correlate presentation master update likely severity utility confirmation point points model answer symptoms signs sign progress final paper section sheet summary essentials quick topic topics five four six seven eight nine ten first second third number selection interpretation indications complications complication prevention position body cell cells patholog pathology surgery surgical paediatric pediatric adolescent".split(" "));
export const norm = (t) => { let s = String(t).toLowerCase(); try { s = decodeURIComponent(s); } catch { /* keep */ } s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); for (const [a, b] of UK) s = s.replace(a, b); return s; };
export const stem = (w) => w.replace(/(ies)$/, "y").replace(/(oses|osis|otic)$/, "os").replace(/(itides|itis)$/, "itis").replace(/(omas|omata)$/, "oma").replace(/([^sui])s$/, "$1").replace(/(al|ic|ary)$/, "");
export const words = (t) => [...new Set(norm(t).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem).filter((w) => w.length > 2))];

// not a picture for a study card: people posing, landscapes, charts, scanned pages, interface icons, and anything too intimate or gory for a list
const BAD = /\bmaps?\b|_map|prevalence|incidence|distribution|nomogram|\bgraph\b|\bchart\b|flow ?chart|algorithm|decision tree|pie |\bplot\b|histogram|scatter|\bby country|per capita|\bodds\b|probability|survival curve|timeline|mortality rate|percentile|heat ?map|phylogen|haplo|population genetic|ancestry|screen ?capture|website|web page|journal|manuscript|sample size|reference range|working hours|\bdrawing from 1[5-9]|engraving|1[5-8]\d\d (illustration|book|work)|satellite|landscape|missoula|montana|building|portrait|president|logo|icon|antu |vector_add|ICETable|equation|table\d|flag|_map\b|map of|election|company|building|street|church|airport|dog |cat's|kitten|veterinar|canine|feline|bovine|plush|book cover|title page|template|screenshot|user:|wikipedia|penis|penile|vulva|labia|clitor|erect|masturb|nude|naked|corpse|cadaver|autops|decapit|suicid|self-inflicted|self.harm|sexual|coit|condom|orgasm|anal sex|scrotal|testicle photo|OWID|\bfrog|cattle|_dog\b|_in_dog|Amharic|G%C3%A9r|Head_of_a_Woman|Lice_Head|pervasive_effects|fascicular_growth|fibula_CT|Sinogram|Automatic_|Home_Care|Computer_def|Exercise_|Macrostomum|diverse_set|word_|Self-Cath|feedback|Partial_and_Total|, ?[A-Z]{3}\.svg|%2C_[A-Z]{3}\.svg|share[ _-](of|with|who)|death[ _]rate|deaths[ _]from|child[ _]deaths|cases[ _-]of|reported[ _-]cases|fertility|overload|oil on canvas|oil paint|\bpainting|\bmuseum\b|\bPont\b|mouse|mice|\brats?\b|murine|zebrafish|drosophila|gallinaceum|\bIQ\b|hymen|physics|chemistry_|CNX_Chem|CNX_UPhysics|CNX_Precalc|calculus|algebra|sociology|economics|statistics textbook|psychology_/i;
export const isBad = (f, x) => BAD.test(`${f} ${x.d} ${x.g}`) || !/^(cc|public|pd|attribution|gfdl|copyrighted free)/i.test(x.l || "") || x.w / x.h > 3 || x.h / x.w > 2.2;
/** One picture per series: "… low mag", "… high mag", "slice 12" and crops of the same photo look the same to a reader. */
export const series = (f) => { let n = f.split("/").pop(); try { n = decodeURIComponent(n); } catch { /* keep */ } return norm(n).replace(/\.[a-z]+$/, "").replace(/[_\-,.()]+/g, " ").replace(/\b(very|extremely|low|high|intermed|intermediate|mag|magnification|alt|crop|cropped|annotated|labell?ed|extra|coronal|axial|sagittal|transverse|plane|lateral|frontal|a|b|c|d|e|x|en|version|cor|still|shot|blausen)\b/g, " ").replace(/\d+/g, " ").replace(/\s+/g, " ").trim(); };

export function buildIndex(bank) {
  const pics = [], post = new Map(), seen = new Set();
  for (const [f, x] of Object.entries(bank)) {
    if (isBad(f, x)) continue;
    // whoever made the picture is not what it shows: "Patrick J. Lynch" drew hearts, not Lynch syndrome
    const maker = new Set(words(x.c)), about = (l) => new Set(l.filter((w) => !maker.has(w)));
    const name = about(words(f.split("/").pop().replace(/\.[a-z]+$/i, "").replace(/[_-]/g, " ")));
    const cats = about(words(String(x.g).split("|").filter((c) => !/self-published|license|GFDL|CC-|PD |illustrations$|Items with|Taken with|Images (from|by|with)|Media lacking|Textbook|missing caption|Micro/i.test(c)).join(" ")));
    const desc = about(words(String(x.d).split(/(?<=[.!?])\s/).slice(0, 2).join(" ").slice(0, 200)));
    const i = pics.length; pics.push({ f, x, name, cats, desc, series: series(f), n: name.size });
    for (const w of new Set([...name, ...cats, ...desc])) { let l = post.get(w); if (!l) post.set(w, (l = [])); l.push(i); }
  }
  return { pics, post, idf: (w) => Math.log((pics.length + 1) / ((post.get(w)?.length ?? 0) + 1)) };
}
const SLIDE = /Nephron|Librepath|CoRus13|micrograph|histopath|H&E|_mag\b|cytolog/i;
const RANK = { BruceBlaus: 1.35, Manu5: 1.4, servier: 1.15, CFCF: 1.15, LadyofHats: 1.2, Madhero88: 1.2, "Patrick J. Lynch": 1.2, "Doc James": 1.1 };

/** Parts of the body, so a picture of one organ is never put on a page about another. */
const PARTS = [["heart", /\b(heart|cardi|myocard|coronary|pericard|endocard|aort|valve|atrial|ventric(?!ulo)|ecg)/], ["lung", /\b(lung|pulmon|pleur|bronch|pneumo(?!n?coccus)|respirat|trache|asthma|alveol)/], ["brain", /\b(brain|cerebr|cerebell|neuro(?!blast)|mening|cranial|cortex|cortical|hippocamp|stroke|epilep|spinal|glio)/], ["liver", /\b(liver|hepat|cirrho|gallbladder|bile|biliary|cholecyst|gallston)/], ["gut", /\b(stomach|gastr|intestin|bowel|colon|colorect|rectal|rectum|append|duoden|ile(um|al|o)|jejun|esophag|omentum|hemorrhoid|cecum|double.bubble)/], ["kidney", /\b(kidney|renal|nephr|glomerul|ureter|urothel|bladder)/], ["female", /\b(uter|ovar|cervic(?!al (spine|vert|rib))|endometr|placent|pregnan|fetus|fetal|childbirth|vagin|trophoblast|chorion|decidua|cesarean|breech|fallopian)/], ["breast", /\b(breast|mammar|nipple|mammogr)/], ["male", /\b(prostat|testi[cs]|varicocele|epididym|sperm)/], ["eye", /\b(eye|ocular|retin(?!oid)|cornea|cataract|glaucom|ophthal)/], ["ear nose throat", /\b(ear|otitis|cochlea|nose|nasal|sinusitis|tonsil|laryn|pharyn)/], ["teeth", /\b(tooth|teeth|dental|gingiv|caries)/], ["skin", /\b(skin|dermat|melanom|psorias|eczema)/], ["bone", /\b(bone|osteo|fractur|skelet|skull|femur|humer|tibia|sacrum|pelvi[cs]|vertebr|chondro|joint|arthr)/], ["thyroid", /\b(thyroid|goit|graves|hashimoto)/], ["adrenal", /\b(adren(?!erg)|cushing|pheochrom)/], ["pancreas", /\b(pancrea|islet)/], ["limb", /\b(leg|foot|hand|arm|shoulder|knee|ankle|wrist|osg)\b/]];
export const partsOf = (t) => { const s = norm(t).replace(/[_\-%(),.]+/g, " "); return new Set(PARTS.filter(([, re]) => re.test(s)).map(([k]) => k)); };
/** True when the picture shows a part of the body and the page is about a different one. */
export const wrongPart = (p, parts) => { if (!parts?.size) return false; let n = p.f.split("/").pop(); try { n = decodeURIComponent(n); } catch { /* keep */ } const shown = partsOf(n); return shown.size > 0 && ![...shown].some((k) => parts.has(k)); };

/** The unused pictures that are about every word of the phrase, best first. */
export function find(ix, phrase, { used, usedSeries, pathology = false, need = 1, strict = false, parts = null } = {}) {
  const ws = words(phrase); if (!ws.length) return [];
  const known = ws.filter((w) => ix.post.has(w)); if (known.length / ws.length < need || !known.length) return [];
  const hits = new Map(); for (const w of known) for (const i of ix.post.get(w)) hits.set(i, (hits.get(i) ?? 0) + 1);
  const total = known.reduce((s, w) => s + ix.idf(w), 0) || 1, out = [];
  for (const [i, n] of hits) {
    if (n < known.length) continue;
    const p = ix.pics[i]; if (used?.has(p.f) || usedSeries?.has(p.series)) continue;
    // its own name must say so: a word found only in a long description or category is not enough
    if (!known.every((w) => p.name.has(w))) continue;
    if (wrongPart(p, parts)) continue;
    let s = 0; for (const w of known) s += ix.idf(w) * (p.name.has(w) ? 3 : p.cats.has(w) ? 2 : 1);
    if (s / total < (strict ? 2.6 : 1.9)) continue; // only mentioned in passing: not a picture of it
    s = (s / total) * (RANK[p.x.u] ?? 1) * (SLIDE.test(`${p.f} ${p.x.d} ${p.x.u}`) ? (pathology ? 1.3 : 0.55) : 1) + (known.length / (p.n || 1)) * 0.8 + (p.x.w >= 960 ? 0.15 : 0);
    out.push({ p, s });
  }
  return out.sort((a, b) => b.s - a.s || a.p.f.localeCompare(b.p.f));
}
