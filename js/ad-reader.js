// Reads the terms of a job from a German or English job ad with fixed patterns.
// Every fact comes with the words it was read from, so the reader can check it. What the
// ad does not say becomes a question for the employer. No model is involved, and text in
// the ad cannot change how it is judged.
import { MINIMUM_WAGE } from "./rules.js";
import { addDays, isDate } from "./dates.js";

export const MAX_AD = 12000;
const MAX_WEEK = 80;
const HOURS = "(?:std\\.?|stunden|stündige?|h|hrs?\\.?|hours?)(?![a-zäöüß])";
const WEEK = "(?:woche|wo\\.?|week|wk)(?![a-zäöüß])";
const PER_WEEK = `\\]?\\s*(?:zeit\\s+|work\\s+)?(?:\\/|pro|per|a|each|every|die|in der|je|wöchentlich in der)?\\s*${WEEK}`;
const SHIFT = "(?:arbeitstag|tag|day|schicht|shift|nacht|night|abend|evening|einsatz)(?![a-zäöüß])";
const PER_DAY = `(?:\\s*(?:\\/|pro|per|am|a|an|je|each|every|jeden?)\\s*${SHIFT}|\\s*(?:täglich|daily)(?![a-zäöüß]))`;
const PER_MONTH = "\\s*(?:\\/|pro|per|im|a|je)\\s*(?:monat|month)";
const NUM = "(?<![\\d.,:])(\\d{1,2}(?:[.,]\\d{1,2})?)";
const RANGE = `(?:${NUM}(?:\\s*(?:std\\.?|stunden|h|hours))?\\s*(?:-|–|bis(?: zu)?|to)\\s*)?${NUM}\\s*[-\\]]?\\s*`;
const DAYS = "(?:tagen?|days?|(?:abend|nacht|früh|spät|wochenend|tages)?schichten?|shifts?|abenden?|evenings?|nachmittagen?|afternoons?|vormittagen?|mornings?|nächten?|nights?)(?![a-zäöüß])";
// 1.300 and 2,000 are thousands. 14,60 and 14.60 are euros and cents.
const MONEY = "(?<![\\d.,])(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d{1,4}(?:[.,]\\d{1,2})?)(?![\\d])(?:,-+|,–)?";
const CURRENCY = "(?:€|eur(?:o)?s?(?![a-z]))";
const HOUR = "(?:std\\.?|stunde|h(?:our|r)?)(?![a-zäöü])";
const MONTHS = ["jan", "feb", "m(?:ä|ae|a)r", "apr", "ma[iy]", "jun", "jul", "aug", "sep", "o[kc]t", "nov", "de[zc]"];
const MONTH = "(?:jan(?:uar|uary)?|feb(?:ruar|ruary)?|m(?:ä|ae)rz|mar(?:ch)?|apr(?:il)?|mai|may|jun[ei]?|jul[iy]?|aug(?:ust)?|sept?(?:ember)?|o[kc]t(?:ober)?|nov(?:ember)?|de[zc](?:ember)?)(?![a-zäöüß])\\.?";

// "Mitte März 2027" is read as the whole month, which counts the careful way.
const ROUGH = "(?:(?:anfang|mitte|ende|early|mid|late|the (?:beginning|end) of)[\\s-]+)?";
const COUNT_WORDS = { ein: 1, one: 1, zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6 };

const number = (text) => Number(text.replace(",", "."));

/** Read an amount of money, with a thousands separator or without. */
function amount(text) {
  const grouped = text.match(/^(\d{1,3}(?:[.,]\d{3})+)([.,]\d{1,2})?$/);
  return grouped ? Number(grouped[1].replace(/[.,]/g, "") + (grouped[2] || "").replace(",", ".")) : number(text);
}

const KIND_PATTERNS = [
  ["mandatory_internship", /pflichtpraktik\w*|mandatory internship|compulsory internship/gi],
  ["voluntary_internship", /freiwillige[sn]? praktik\w*|voluntary internship/gi],
  ["freelance", /freiberuf\w*|free-?lanc\w*|(?:klein(?:st)?|eigene[mns]? )gewerbe\w*|gewerbetreibend\w*|gewerbe(?:schein|anmeldung)\w*|gewerbe anmelden|trade licen[cs]e|business licen[cs]e|(?:auf|als|gegen|per) honorar\b|auf (?:eigene )?rechnung|honorar(?:basis|kraft|kräfte|vertrag)\w*|freie[rn]?\s+mitarbeit\w*|\(\s*selbst(?:st)?ändig\w*\s*\)|selbst(?:st)?ändig tätig|als selbst(?:st)?ändige\w*|selbst(?:st)?ändige[rn]?\s+(?:basis|tätigkeit|kurier\w*|fahrer\w*|partner\w*|vertriebs\w*)|self-?\s?employed|independent contractors?|contractor (?:role|position|basis|agreement|job)|as an? contractor|(?:auszahlung|ausgezahlt|bezahlt|\bgeld\b|\bpaid|payment)[^.\n]{0,60}(?:in bar|cash|direkt|directly) (?:von den|vom|from the|by the) (?:schüler|kunde|eltern|pupil|student|customer|parent)\w*|you invoice|(?:stellst|schreibst|stellen|schreiben)[^.\n]{0,30}\brechnung(?:en)?\b|monthly invoice|send (?:us )?(?:an |your )?invoices?|invoice us|subunternehmer\w*/gi],
  ["campus", /studentische[nr]?\s+(?:und wissenschaftliche[nr]?\s+)?hilfskr[aä]ft\w*|wissenschaftliche[nr]?\s+hilfskr[aä]ft\w*|\bhiwi\b|student (?:research |teaching )?assistant/gi],
  ["voluntary_internship", /praktikum|praktikant\w*|\binternship\b|\bintern\b/gi],
  ["regular", /werk[\s-]?stud(?:ent|ierend)\w*|working student|mini-?job\w*|midi-?job\w*|aushilfe\w*|teilzeit\w*|part-?time|studentenjob|ferienjob|nebenjob|student job|festanstellung|arbeitsvertrag|fest\s?angestellt\w*|employment contract|kurzfristige beschäftigung/gi],
];
const CAMPUS_PLACE = /universität|university|hochschule|\buni\b|\binstituts?\b|institute\b|lehrstuhl|fakultät|faculty|fachbereich|fraunhofer|max[- ]planck|helmholtz|leibniz|professor|professur|studierendenwerk/i;
const COMPANY = /\bgmbh\b|\bhotel|restaurant|gastronomie|supermarkt|\bkg\b|\binc\b|\bltd\b|kanzlei|praxis\b|\bpractice\b|agentur|agency|start-?up/i;
/** "Siemens AG", but not "AG Müller", which is a research group. */
const STOCK_COMPANY = /[A-ZÄÖÜ][\wäöüß]+ (?:AG|SE)\b(?! [A-ZÄÖÜ])/;

/** "Praktikum, gerne als Pflichtpraktikum" leaves open which kind it is. */
const EITHER_INTERNSHIP = /freiwillig(?![^.\n]{0,60}\b(?:nicht|kein))|voluntary(?![^.\n]{0,60}\b(?:not|no)\b)|(?:gerne?|auch|oder|or|also|either)\s+(?:[\wäöüß]+\s+){0,2}(?:pflichtpraktik|mandatory|compulsory)|(?:pflichtpraktik\w*|(?:mandatory|compulsory) internships?)\s+(?:(?:ist|sind|is|are)\s+)?(?:auch\s+|also\s+)?(?:möglich|possible|oder|or|und|and|\/)/i;

/** The part of the sentence before and after a position, up to the nearest stop. */
function around(text, start, end, reach = 60) {
  return {
    before: text.slice(Math.max(0, start - reach), start).split(/[.!?;\n]\s|\n|[;!?]/).at(-1),
    after: text.slice(end, end + reach).split(/[.!?;,\n]/)[0],
  };
}

/** True for "kein Gewerbeschein nötig" or "Pflichtpraktikum nicht erforderlich". */
function negated(text, match) {
  const { before, after } = around(text, match.index, match.index + match[0].length, 35);
  return /\b(?:kein\w*|ohne|nicht|no|not|never|without|statt|instead of)\b(?:(?! - |\bbut\b|\bsondern\b)[^,–—])*$/i.test(before)
    || /^\s*(?:\w+\s+){0,2}(?:nicht|not|un)\s?(?:\w+\s+)?(?:erforderlich|eligible|nötig|notwendig|möglich|benötigt|needed|required|necessary|possible)/i.test(after);
}

/** Cut the words around a match, so a quote reads like the ad. */
function quoteAt(text, match) {
  // Reach a little further out, but only in whole words.
  const start = match.index - text.slice(Math.max(0, match.index - 18), match.index).replace(match.index > 18 ? /^\S*/ : "", "").length;
  const stop = match.index + match[0].length;
  const end = stop + text.slice(stop, stop + 18).replace(stop + 18 < text.length ? /\S*$/ : "", "").length;
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
}

/** Turn 1.2.27, 01.02.2027 or 2027-02-01 into YYYY-MM-DD, or null. */
export function readDate(text) {
  let match = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (match && isDate(match[0])) {
    return match[0];
  }
  match = text.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})/);
  if (match) {
    return makeDate(match[3], match[2], match[1]);
  }
  match = text.match(new RegExp(`(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, "i"));
  if (match) {
    return makeDate(match[3], monthNumber(match[1]), match[2]);
  }
  match = text.match(new RegExp(`(?:(\\d{1,2})\\.?\\s+)?(${MONTH})\\s+(\\d{4})`, "i"));
  return match ? makeDate(match[3], monthNumber(match[2]), match[1] || 1) : null;
}

function makeDate(year, month, day) {
  const date = `${String(year).length === 2 ? `20${year}` : year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isDate(date) ? date : null;
}

const monthNumber = (name) => MONTHS.findIndex((pattern) => new RegExp(`^${pattern}`, "i").test(name)) + 1;
const lastOfMonth = (year, month) => new Date(Date.UTC(Number(year), month, 0)).toISOString().slice(0, 10);

/**
 * Spread weekly hours over the fewest weekdays that keep a day at 8 hours or less.
 * Works in half hours, so 20 hours on 3 days are 7, 7 and 6 and still add up to 20.
 * `busy` holds the hours other jobs take on each weekday: free days are filled first.
 */
export function spread(hours, dayCount, busy = Array(7).fill(0), weekdays = null) {
  // 3.5 days are 4 in some weeks.
  const count = weekdays?.length || Math.min(7, Math.max(1, Math.ceil(dayCount || 0) || Math.ceil(hours / 8)));
  const halves = Math.floor(hours * 2);
  const base = Math.floor(halves / count);
  const extra = halves - base * count;
  // Free days Monday to Saturday, then the least busy ones, and Sunday last.
  const order = weekdays?.length ? [...weekdays].sort() : [0, 1, 2, 3, 4, 5, 6].sort((a, b) => (a === 6) - (b === 6) || busy[a] - busy[b] || a - b);
  const list = Array(7).fill(0);
  order.slice(0, count).forEach((day, i) => {
    list[day] = (base + (i < extra ? 1 : 0)) / 2;
  });
  // Anything below half an hour goes to the first day.
  list[order[0]] = Math.round((list[order[0]] + hours - halves / 2) * 100) / 100;
  return list;
}

/**
 * Read an ad.
 * Returns {ok, facts, warnings, questions, terms}. `terms` holds only what the ad says.
 */
export function readAd(input, year) {
  const text = String(input || "").slice(0, MAX_AD);
  if (text.trim().length < 20) {
    return { ok: false, reason: "Paste the text of the job ad first.", field: "ad" };
  }
  const facts = [];
  const warnings = [];
  const terms = {};
  const find = (pattern) => text.match(new RegExp(pattern, "i"));
  const fact = (field, label, value, match) => facts.push({ field, label, value, quote: quoteAt(text, match) });

  readKind(text, terms, warnings, fact);
  readHours(text, terms, warnings, fact);
  readPay(text, year, terms, warnings, fact);
  readDates(text, year, terms, fact);

  const sunday = find("sonntag\\w*|sundays?");
  if (sunday && !negated(text, sunday)) {
    fact("sunday", "Sunday work", "mentioned", sunday);
    warnings.push({ id: "sunday", text: "The ad mentions Sunday work. Restaurants, hotels, hospitals and events may do this, most shops and offices may not. Enter the Sunday hours yourself if you would work them.", quote: quoteAt(text, sunday) });
  }
  const upfront = find("vorkasse|kaution|schulungsgebühr\\w*|upfront (?:fee|payment)|registration fee|western union|starterpaket kaufen|(?:zahlst|überweis\\w*|kaufst|kaufen|send|buy|deposit)[^.\\n]{0,30}(?:paysafe|bitcoin|krypto|crypto)\\w*");
  if (upfront && !negated(text, upfront)) {
    warnings.push({ id: "upfront", text: `The ad mentions “${upfront[0]}”. A real employer does not ask you for money. Find out what it means before you send anything.`, quote: quoteAt(text, upfront) });
  }
  const trial = find("unbezahlte[rsn]? (?:probe\\w*|einarbeitung)|unpaid (?:trial|training)|probearbeit\\w* (?:ist |wird )?(?:nicht|un)\\s?(?:bezahlt|vergütet)");
  if (trial) {
    warnings.push({ id: "trial", text: "The ad mentions unpaid trial work. Ask what you would do. Real work has to be paid, and days you work can use up your account.", quote: quoteAt(text, trial) });
  }
  return { ok: true, facts, warnings, terms, questions: questions(terms) };
}

function readKind(text, terms, warnings, fact) {
  const labels = {
    mandatory_internship: "mandatory internship",
    voluntary_internship: "internship",
    freelance: "freelance or own trade licence",
    campus: "student assistant",
    regular: "employment",
  };
  const found = [];
  let refused = false;
  for (const [kind, pattern] of KIND_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      if (negated(text, match)) {
        refused ||= kind === "mandatory_internship";
        continue;
      }
      // "Praktikum" inside a refused "Pflichtpraktikum" says nothing about this job.
      if (kind === "voluntary_internship" && refused && /pflicht$/i.test(text.slice(0, match.index))) {
        continue;
      }
      if (!found.some((entry) => entry.kind === kind)) {
        found.push({ kind, match });
      }
      break;
    }
  }
  // The title names the job. "First experience from an internship" further down does not.
  const title = text.trimStart().split("\n")[0].slice(0, 120);
  if (/werk[\s-]?stud(?:ent|ierend)|working student|mini-?job|aushilfe|ferienjob/i.test(title) && !/praktik|\bintern/i.test(title)) {
    // A passing "freelance" says nothing either, unless the title or the contract has it.
    const meant = /free-?lanc/i.test(title) || /\b(?:as|on|als|auf)\s+(?:an?\s+)?free-?lanc/i.test(text);
    const strong = found.filter((entry) => entry.kind === "regular" || (entry.kind === "freelance" && (meant || !/^free-?lanc/i.test(entry.match[0]))));
    found.splice(0, found.length, ...strong);
  }
  const kinds = found.map((entry) => entry.kind);
  const pickKind = (kind) => found.find((entry) => entry.kind === kind);
  let choice = pickKind("freelance") || found[0];

  const campus = pickKind("campus");
  if (choice && choice === campus) {
    // Firms use the word too. It is free only at a university or a research institute.
    const place = text.replace(/(?:immatrikuliert|eingeschrieben|studier|studium|student (?:at|of)|enrolled)[^.\n]{0,50}/gi, " ")
      .replace(/(?:neben|nahe|nähe|gegenüber|near|next to|close to|opposite|cooperat|kooperation|kooperier|zusammenarbeit|partner|your|deiner?)[^.\n]{0,50}/gi, " ");
    if (!/hiwi/i.test(campus.match[0]) && (COMPANY.test(text) || STOCK_COMPANY.test(text) || !CAMPUS_PLACE.test(place))) {
      terms.kind = "regular";
      fact("kind", "Kind of work", "employment, as no university is named", campus.match);
      warnings.push({ id: "campus_place", text: "“Student assistant” jobs cost no days only at a university or research institute. This ad reads like a company, so it is counted as a normal job. Change the kind below if it is on campus.", quote: quoteAt(text, campus.match) });
      return;
    }
  }
  if (kinds.includes("mandatory_internship") && (kinds.includes("regular") || EITHER_INTERNSHIP.test(text)) && choice.kind !== "freelance") {
    // Count the careful way until the visitor says which one it is.
    terms.kindUnclear = true;
    choice = { kind: kinds.includes("regular") ? "regular" : "voluntary_internship", match: pickKind("mandatory_internship").match };
    warnings.push({ id: "internship_kind", text: "The ad covers mandatory internships and other work. The rules differ a lot, so pick yours.", quote: quoteAt(text, choice.match) });
  }
  if (choice) {
    terms.kind = choice.kind;
    fact("kind", "Kind of work", terms.kindUnclear ? `not clear, counted as ${labels[choice.kind]}` : labels[choice.kind], choice.match);
  }
  if (choice?.kind === "freelance" && kinds.includes("regular")) {
    warnings.push({ id: "mixed", text: "The ad mixes words for employment with words for freelance work. Ask which contract you would get. Freelance work needs permission first.", quote: quoteAt(text, choice.match) });
  }
}

// Hours in these sentences belong to the shop or the team, not to the job.
const OTHERS_HOURS = /unser(?:e|em)? (?:team|kolleg|betrieb|geschäft|laden)|our (?:team|staff|shop|office (?:is|hours))|öffnungszeit|geöffnet|opening hours|open from|erreichbar|innerhalb (?:von|der)|binnen|within (?:\d|the)|rund um die uhr|bürozeit|hotline|antwort|reply|überstunden|overtime|kündigung/i;

/** "*Richtwert bei ca. 40 Stunden pro Woche" is a sum for the reader, not the job. */
const FOOTNOTE = /(?:richtwert bei|bei z\.\s?b\.|basierend auf|based on|berechnet (?:mit|auf|für))\s*(?:etwa |rund |about |around |ca\.? |approx\.? )?$/i;

/** Words next to days that are not working days. */
const NOT_DAYS = /einarbeit|schulung|training|onboarding|probe|meeting|jour fixe|besprechung|obst|fruit|frühstück|breakfast|\boff\b|\bwfh\b|\bfrei|vorstellung|interview|offen\b|\bopen\b|sprechstunde|monat|month/i;

const PLACE = /office(?! (?:assistant|manager|help))|büro(?!hilfe|kraft|assist|kauf)|vor ort|on-?site|remote|mobil|from home|homeoffice|home-office|zuhause|hybrid|präsenz|in person|\buni\b|\bfrei\b|holiday|urlaub/i;

/** The sentence a match stands in, as far as 90 characters to each side. */
function lineAround(text, match) {
  const { before } = around(text, match.index, match.index, 90);
  return before + match[0] + text.slice(match.index + match[0].length).slice(0, 90).split(/[.!?;\n]/)[0];
}

/** Words that give the job other hours than one day's. */
const FULL_OR_PART = /vollzeit|full[- ]?time|\d\s*(?:std|stunden|hours|hrs|h)(?![a-zäöüß])/i;

/** Every number of weekly hours a text gives for the job, the upper end of each range. */
function weeklyHours(text) {
  return [`${RANGE}${HOURS}${PER_WEEK}`, `(?:wochen|weeks)\\s+(?:à|zu|mit|je|of|with|at)\\s+(?:je\\s+)?${RANGE}${HOURS}`]
    .flatMap((pattern) => [...text.matchAll(new RegExp(pattern, "gi"))])
    .filter((match) => !OTHERS_HOURS.test(around(text, match.index, match.index).before.split(/[,|·•()]/).at(-1)))
    .map((match) => number(match[2]))
    .filter((hours) => hours <= MAX_WEEK);
}

function readHours(text, terms, warnings, fact) {
  // A line about the semester break often has its own, higher hours. Read it on its own.
  const breakWords = "(?:semesterferien|vorlesungsfreie[nr]? zeit|semester break|lecture-free)";
  const find = (pattern) => text.match(new RegExp(pattern, "i"));
  // "20 hours a week (more in the semester break)" gives the number for lecture time.
  const breakPart = find(`${breakWords}[^.\\n]{0,60}?${RANGE}${HOURS}`) || find(`${RANGE}${HOURS}(?:(?!\\(\\s*(?:mehr|more)|mehrarbeit)[^.,;\\n]){0,40}?${breakWords}`);
  const breakFull = find(`${breakWords}[^.\\n]{0,40}?(?:vollzeit|full[- ]?time)`) || find(`(?:vollzeit|full[- ]?time)[^.\\n]{0,40}?${breakWords}`);
  const rest = breakPart ? text.slice(0, breakPart.index) + " ".repeat(breakPart[0].length) + text.slice(breakPart.index + breakPart[0].length) : text;
  /** The first match of the first pattern that does not talk about somebody else's hours. */
  const search = (...patterns) => {
    for (const pattern of patterns) {
      for (const match of rest.matchAll(new RegExp(pattern, "gi"))) {
        const sentence = around(rest, match.index, match.index);
        if (!OTHERS_HOURS.test(sentence.before.split(/[,|·•()]/).at(-1) + match[0]) && !FOOTNOTE.test(rest.slice(Math.max(0, match.index - 40), match.index))) {
          return match;
        }
      }
    }
    return null;
  };

  const notWeek = `(?!${PER_DAY})(?!${PER_MONTH})`;
  // "Vier Schichten zu je 6 Stunden pro Woche": the hours belong to the shift.
  const counted = `(?<![\\d.,a-zäöüß])(\\d|${Object.keys(COUNT_WORDS).join("|")})`;
  let shifts = search(
    `${counted}\\s*(?:x\\s*)?${DAYS}(?:${PER_WEEK})?,?\\s*(?:zu je|zu|à|a|je|jeweils|mit|mit je|von|of|with|at)\\s+(?:je\\s+)?${RANGE}${HOURS}(?!${PER_MONTH})`,
    `${counted}\\s*(?:x\\s*)?${RANGE}(?:stunden?|std|hours?|h)[\\s-]*(?:schichten|shifts)(?![a-zäöüß])(?!${PER_MONTH})`,
  );
  // "3 Tage mit 20 Stunden pro Woche": nobody works 20 hours a day.
  if (shifts && number(shifts[3]) > 12) {
    shifts = null;
  }
  const beside = shifts ? weeklyHours(rest.slice(0, shifts.index) + " ".repeat(shifts[0].length) + rest.slice(shifts.index + shifts[0].length)) : [];
  if (shifts && beside.some((hours) => hours > number(shifts[3]) * (COUNT_WORDS[shifts[1].toLowerCase()] || Number(shifts[1])))) {
    // The shifts are the training, or a part of the job. The week says more.
    shifts = null;
  }
  let week = shifts ? null : search(
    `${RANGE}${HOURS}${PER_WEEK}`,
    `()${NUM}\\s*\\+\\s*${HOURS}${PER_WEEK}`,
    `${RANGE}(?:wochenstunden|stundenwoche|stunden-woche|h-woche)`,
    `${RANGE}${HOURS}\\s*(?:wochenarbeitszeit|wöchentlich|weekly)`,
    `(?:wochenarbeitszeit|weekly hours|wöchentliche arbeitszeit)[^\\d\\n]{0,25}${RANGE}(?!\\s*${DAYS})`,
    `\\d\\s*(?:-|–|bis|to)\\s*${NUM}()${PER_WEEK}`,
  );
  /** Looser patterns count only where nothing next to them speaks of training, meetings or perks. */
  const carefully = (pattern) => {
    const match = search(pattern);
    return match && /^\s*(?:[,.|)/;\n]|$|pro|in der|die|per|a week)/i.test(rest.slice(match.index + match[0].length)) && !NOT_DAYS.test(lineAround(rest, match) + rest.slice(match.index + match[0].length).slice(0, 30)) ? match : null;
  };
  const anyDays = search(
    `(?:(\\d)\\s*(?:-|–|bis|to)\\s*)?(?<![\\d.,])(\\d)\\s*(?:x|mal|times)?\\s*(?:lange[nr]?\\s+|full\\s+|volle[nr]?\\s+)?${DAYS}${PER_WEEK}`,
    `()(?<!(?:bei|basis|based on|for)\\s(?:einer|der|an?)\\s)(?<![\\d.,])(\\d)[\\s-]?(?:tage?|days?)[\\s-]${WEEK}`,
    `(?:\\ban|\\bauf|\\bon|\\bover|\\bacross)\\s+(?:(\\d)\\s*(?:-|–|bis|to|oder|or)\\s*)?(\\d)\\s*(?:tagen?|days?)(?![a-zäöüß])(?!${PER_MONTH})`,
  ) || carefully(
    `${HOURS}${PER_WEEK}[\\s,(/|]{1,4}(?:an\\s+)?(?:(\\d)\\s*(?:-|–|bis|to)\\s*)?(\\d)\\s*(?:tagen?|days?)(?![a-zäöüß])(?!${PER_MONTH})(?!\\s*(?:urlaub|homeoffice|home|remote|holiday|vacation))`,
  );
  const anyWords = anyDays ? null : search(`(?<![a-zäöüß])(${Object.keys(COUNT_WORDS).join("|")})\\s+(?:full\\s+|volle\\s+)?${DAYS}${PER_WEEK}`) || carefully(`(?:\\ban|\\bauf|\\bon|\\bover)\\s+(${Object.keys(COUNT_WORDS).join("|")})\\s+(?:tagen|days)(?![a-zäöüß])(?!${PER_MONTH})`);
  // "Two days a week in the office" says where, not how many days. Five is all of them.
  const isAll = (match, count) => match && (count >= 5 || !PLACE.test(lineAround(rest, match)));
  const dayCount = isAll(anyDays, Number(anyDays?.[2])) ? anyDays : null;
  const dayWords = isAll(anyWords, COUNT_WORDS[anyWords?.[1].toLowerCase()]) ? anyWords : null;
  const perDay = search(`${RANGE}${HOURS}${PER_DAY}`, `(?:täglich|daily|schichtdauer|pro tag|per day)[\\s:]+(?:von\\s+|of\\s+)?${RANGE}${HOURS}(?!${PER_WEEK})`, `${RANGE}(?:stunden?|std|hours?|h)[\\s-]*(?:schicht(?:en)?|tage?|shifts?|days?)(?![a-zäöüß])`);
  const dayHours = perDay || search(`(?:à|je|jeweils|mit|of|with|for)\\s+${RANGE}${HOURS}(?!${PER_WEEK})`);
  const monthHours = search(`(?:teilzeit|part-?time|umfang)[^\\n\\d]{0,15}()(?<!\\d)(1\\d\\d|9\\d|8[1-9])\\s*${HOURS}\\s*\\)(?![^\\n]{0,30}(?:woche|week|tage|days))`, `(?:(\\d{1,3})\\s*(?:-|–|bis|to)\\s*)?(?<![\\d.,])(\\d{1,3})\\s*${HOURS}${PER_MONTH}`);
  const clock = readClock(rest);
  const named = !dayCount && !dayWords ? readWeekdays(rest, !perDay) : null;

  const shiftCount = shifts && (COUNT_WORDS[shifts[1].toLowerCase()] || Number(shifts[1]));
  if (shifts && shiftCount <= 7 && number(shifts[3]) * shiftCount <= MAX_WEEK) {
    terms.daysPerWeek = shiftCount;
    terms.hoursPerWeek = number(shifts[3]) * shiftCount;
    fact("daysPerWeek", "Days a week", `${shiftCount}`, shifts);
    fact("hoursPerWeek", "Hours a day", `${shifts[3]}, so ${terms.hoursPerWeek} a week`, shifts);
  } else if (dayCount && Number(dayCount[2]) >= 1 && Number(dayCount[2]) <= 7) {
    terms.daysPerWeek = Number(dayCount[2]);
    fact("daysPerWeek", "Days a week", `${dayCount[1] ? `${dayCount[1]} to ` : ""}${dayCount[2]}`, dayCount);
  } else if (dayWords) {
    terms.daysPerWeek = COUNT_WORDS[dayWords[1].toLowerCase()];
    fact("daysPerWeek", "Days a week", `${terms.daysPerWeek}`, dayWords);
  } else if (named) {
    terms.daysPerWeek = named.days.length;
    fact("daysPerWeek", "Days a week", `${named.days.length}`, named.match);
  }
  if (week && !week[1]) {
    // "15 hours a week at first, then 30": the later number is the job.
    const all = [...rest.matchAll(new RegExp(`${RANGE}${HOURS}${PER_WEEK}`, "gi"))].filter((match) => !OTHERS_HOURS.test(around(rest, match.index, match.index).before));
    const most = all.sort((a, b) => number(b[2]) - number(a[2]))[0];
    if (most && number(most[2]) > number(week[2] || "0") && /monat|month|training|einarbeit|anfang|zunächst|\berst|first|initial|beginning|at the start|start with|increas|steiger|erhöh|probe|probation|season|saison/i.test(`${lineAround(rest, week)}|${lineAround(rest, most)}`)) {
      week = most;
    }
    const later = [...rest.matchAll(new RegExp(`(?:danach|anschließend|später|afterwards|after that|later|then)\\s[^.\\d\\n]{0,25}${RANGE}${HOURS}${PER_WEEK}`, "gi"))].at(-1);
    if (later && number(later[2]) > number(week[2] || "0")) {
      week = later;
    }
  }
  const weekHours = week && number(week[2] || week[1]);
  if (weekHours && weekHours <= MAX_WEEK) {
    terms.hoursPerWeek = weekHours;
    fact("hoursPerWeek", "Hours a week", `${week[1] && week[2] ? `${week[1]} to ` : ""}${week[2] || week[1]}`, week);
    if (!week[1] && (/(?:mindestens|mind\.|at least|min(?:imum|\.)?(?: of)?|\bab|\bfrom|more than|mehr als|über)\s*$/i.test(rest.slice(0, week.index)) || /^\d+\s*\+/.test(week[0]))) {
      terms.hoursLeast = true;
      warnings.push({ id: "hours_minimum", text: `The ad gives ${week[2]} hours as the least, not as the usual week. Ask how many it will be, and enter that number.`, quote: quoteAt(text, week) });
    }
  } else if (terms.hoursPerWeek) {
    // The shifts have said it.
  } else if (dayHours && terms.daysPerWeek && number(dayHours[2]) <= 24 && number(dayHours[2]) * terms.daysPerWeek <= MAX_WEEK) {
    terms.hoursPerWeek = number(dayHours[2]) * terms.daysPerWeek;
    fact("hoursPerWeek", "Hours a day", `${dayHours[2]}, so ${terms.hoursPerWeek} a week`, dayHours);
    const extra = rest.match(/(?:samstage?n?|sonntage?n?|saturdays?|sundays?|schichten|shifts)\s+(?:im|pro|per|a)\s*(?:monat|month)/i);
    if (extra) {
      terms.hoursLeast = true;
      warnings.push({ id: "hours_minimum", text: `The ad adds days by the month to the ${terms.hoursPerWeek} hours a week. Enter the hours of your fullest week.`, quote: quoteAt(text, extra) });
    }
  } else if (monthHours) {
    terms.hoursPerWeek = Math.round(number(monthHours[2]) * 3 / 13 * 2) / 2;
    fact("hoursPerWeek", "Hours a month", `${monthHours[2]}, so about ${terms.hoursPerWeek} a week`, monthHours);
  } else if (clock && !(clock.single && (terms.daysPerWeek || FULL_OR_PART.test(rest)))) {
    terms.daysPerWeek = clock.days;
    terms.hoursPerWeek = clock.hours * clock.days;
    fact("hoursPerWeek", "Hours from the times", `${clock.hours} a day on ${clock.days} ${clock.days === 1 ? "day" : "days"}, breaks included`, clock.match);
    if (clock.more) {
      terms.hoursLeast = true;
      warnings.push({ id: "hours_more", text: "These are the hours of the weekday the ad names. Ask whether there are more, and enter the hours of your fullest week.", quote: quoteAt(text, clock.match) });
    }
  } else if (perDay) {
    warnings.push({ id: "hours_day", text: `The ad gives ${perDay[2]} hours a day, but not on how many days a week. Ask, and enter the hours a week.`, quote: quoteAt(text, perDay) });
  } else {
    // "Teilzeit (24 Std.)" or "du 20 Stunden", with no "a week" next to it.
    const loose = search(`(?:\\bdu\\b|\\byou\\b|teilzeit|part-?time|vollzeit|full-?time|werkstudent|working student|minijob|aushilfe|ferienjob|studentenjob|semesters?\\b|umfang|zwischen|monat|month)[^\\n]{0,60}?${RANGE}${HOURS}${notWeek}`, `${RANGE}${HOURS}[^\\n\\d]{0,12}(?:teilzeit|part-?time|werkstudent|working student)`);
    const full = search("vollzeit|full[- ]?time");
    const each = loose && /(?:je|jeweils|à|each)\s+[\d.,\s–-]+(?:std|stunden?|h\b|hours?)/i.test(loose[0]);
    if (loose && !each && number(loose[2]) >= 5 && number(loose[2]) <= MAX_WEEK) {
      terms.hoursPerWeek = number(loose[2]);
      fact("hoursPerWeek", "Hours a week", `${loose[2]}, taken as weekly`, loose);
    } else if (full && !breakFull) {
      terms.hoursPerWeek = 40;
      fact("hoursPerWeek", "Hours a week", "full time, taken as 40", full);
    }
  }
  const counting = shifts || (terms.daysPerWeek && !week ? dayHours : null);
  if (counting && terms.hoursPerWeek && !terms.hoursLeast && /zusätzlich|außerdem|sowie|additional|in addition|\bplus\b/i.test(lineAround(rest, counting))) {
    terms.hoursLeast = true;
    warnings.push({ id: "hours_more", text: `The ad adds more work to the ${terms.hoursPerWeek} hours a week read here. Enter the hours of the whole week.`, quote: quoteAt(text, counting) });
  }
  // Two different weeks in one ad, and the lower one was read: the ad has not settled it.
  if (terms.hoursPerWeek && !terms.hoursLeast && weeklyHours(rest).some((hours) => hours > terms.hoursPerWeek)) {
    terms.hoursLeast = true;
    warnings.push({ id: "hours_differ", text: `The ad names more than ${terms.hoursPerWeek} hours a week in another place. Enter the hours of your fullest weeks.`, quote: "" });
  }
  if (breakPart) {
    terms.breakHoursPerWeek = number(breakPart[2]);
    fact("breakHoursPerWeek", "Hours a week in the semester break", breakPart[2], breakPart);
  } else if (breakFull) {
    terms.breakHoursPerWeek = 40;
    fact("breakHoursPerWeek", "Hours a week in the semester break", "full time, taken as 40", breakFull);
  }
}

const DAY_NAMES = ["mo", "di|tu", "mi|we", "do|th", "fr", "sa", "so|su"];
const DAY = "(?<![a-zäöüß])(?:mo|di|mi|do|fr|sa|so|tu|we|th|su)(?:n(?:tag|day)?|enstag|ttwoch|nnerstag|eitag|mstag|nntag|es(?:day)?|d(?:nesday)?|ur(?:s(?:day)?)?|i(?:day)?|t(?:urday)?)?s?\\.?(?![a-zäöüß])";
const TO = "\\s*(?:-|–|bis|to)\\s*";
/** "Mo-Fr", or at least two days in a list: "Montag, Mittwoch und Freitag". */
const DAY_SET = `(?:${DAY}${TO}${DAY}|${DAY}(?:\\s*(?:,|und|and|&|\\+|,\\s*(?:und|and))\\s*${DAY})+)`;

const FULL_DAYS = /(?<![a-zäöüß])(?:(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch|(?:mon|tues|wednes|thurs|fri|satur|sun)day)s?(?![a-zäöüß])/gi;

/** The weekdays a DAY_SET names, 0 for Monday. */
function daysIn(words) {
  const found = [...words.matchAll(new RegExp(DAY, "gi"))].map((match) => DAY_NAMES.findIndex((entry) => entry.split("|").includes(match[0].slice(0, 2).toLowerCase())));
  if (new RegExp(`^${DAY}${TO}`, "i").test(words)) {
    return Array.from({ length: (found[1] - found[0] + 7) % 7 + 1 }, (_, i) => (found[0] + i) % 7);
  }
  return [...new Set(found)];
}

/** The weekdays an ad names for the job, as {days, match}, or null. `fixed` wants words that say so. */
function readWeekdays(text, fixed = false) {
  for (const match of text.matchAll(new RegExp(DAY_SET, "gi"))) {
    // "So we" and "do we" are words, not Sunday and Wednesday.
    if (!/\bwe\b|\bso\b|\bdo\b/.test(match[0]) && !/\bwe\b/i.test(match[0]) && !OTHERS_HOURS.test(around(text, match.index, match.index).before) && !PLACE.test(lineAround(text, match))
      && (!fixed || (/\b(?:immer|jeden|jede woche|feste?|fixed|always|every)\b/i.test(lineAround(text, match)) && /schicht|shift|arbeit|\bwork|einsatz/i.test(lineAround(text, match)) && !NOT_DAYS.test(lineAround(text, match)) && !/\b(?:auch|also|oder|or|gelegentlich|bereit\w*|willing|late|early|spät\w*|früh\w*|nacht\w*)\b/i.test(lineAround(text, match))))) {
      return { days: daysIn(match[0]), match };
    }
  }
  return null;
}

/** Read "Mo-Fr 6:00-14:00 Uhr" as {days, hours, match}, or null. */
function readClock(text) {
  const time = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm|uhr|h)?";
  // One day alone counts only as "mittwochs" or "jeden Samstag".
  const single = `(?:(?<=\\b(?:jeden|immer|every|den)\\s+)${DAY}|(?<![a-zäöüß])(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday)s)(?![a-zäöüß])`;
  const pattern = new RegExp(`(${DAY_SET}|${single})[^\\d\\n.]{0,16}${time}\\s*(?:-|–|bis|to)\\s*${time}`, "gi");
  for (const match of text.matchAll(pattern)) {
    if (OTHERS_HOURS.test(around(text, match.index, match.index).before)) {
      continue;
    }
    const clock = (hour, minute, half) => Number(hour) % (half && /m/i.test(half) ? 12 : 25) + (/pm/i.test(half || "") ? 12 : 0) + Number(minute || 0) / 60;
    const start = clock(match[2], match[3], match[4] || (/am/i.test(match[7] || "") ? match[7] : null));
    const end = clock(match[5], match[6], match[7]);
    const hours = Math.round((end - start + 24) % 24 * 4) / 4;
    if ((match[3] || match[4] || match[7]) && hours > 0 && hours <= 12) {
      const days = daysIn(match[1]);
      const line = lineAround(text, match);
      if (days.length === 1 && (NOT_DAYS.test(line) || /laden|store|shop|markt ist|treff/i.test(line.split(match[0])[0].slice(-25)))) {
        continue;
      }
      const others = text.replace(match[0], " ");
      const elsewhere = days.length === 1 && daysIn((text.replace(match[0], " ").match(FULL_DAYS) || []).join(" ")).some((day) => !days.includes(day));
      // One weekday is the whole job only if the ad says so, or is a minijob that hints at nothing more.
      const only = /\b(?:nur|only|ausschließlich)\b|(?:1|ein|einen|one) (?:tag|day) (?:pro|in der|a|per) (?:woche|week)/i.test(line)
        || (/mini-?job/i.test(text) && !/auch|flexib|absprache|zusätzlich|sowie|weitere|mehrere|täglich|abend|dienst\b|incl|also|evening|additional|werktags|wochentag|weekday|woche\b|week\b|tagen\b|\bdays\b|schichten|shifts|nach plan|\brota\b|(?<![a-zäöüß])(?:mon?|tue?|wed|thu|fri?|sat|sun|di|mi|do|sa)\b\.?\s*(?:[-–:]|bis|to|\d)|\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|uhr)?\s*(?:-|–|bis|to)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|uhr)/i.test(others));
      return { days: days.length, hours, match, single: days.length === 1, more: elsewhere || (days.length === 1 && !only) };
    }
  }
  return null;
}

const NOT_WAGE = /pauschale|zuschl[aä]g|zulage|zuschuss|zuschüsse|bonus|prämie|provision|trinkgeld|\btips?\b|surcharge|allowance|premium|budget|benefit|mittagessen|verpflegung|essen|lunch|meal|ticket|gutschein|voucher|stipend|sachbezug|wellpass|mitgliedschaft|membership|nutzer|users|besucher|kunden|customers|zielerreichung|\bote\b|target/i;

function readPay(text, year, terms, warnings, fact) {
  const per = "\\s*(?:brutto|gross|grundlohn)?\\s*(?:\\/|pro|per|die|je|an|a|im)?\\s*";
  const range = `(?:${MONEY}\\s*${CURRENCY}?\\s*(?:-|–|bis(?: zu)?|to)\\s*)?`;
  let limit = null;
  /** Skip extra pay, perks and sales targets: "Zuschlag 3,65 € pro Stunde" is not the wage. */
  const search = (...patterns) => {
    for (const pattern of patterns) {
      for (const match of text.matchAll(new RegExp(pattern, "gi"))) {
        const { before, after } = around(text, match.index, match.index + match[0].length, 40);
        if (NOT_WAGE.test(`${before.split(",").at(-1)}|${match[0]}|${after.slice(0, 26).split(/\+|&|\b(?:plus|with|und|and)\b/)[0]}`)) {
          continue;
        }
        // "bis zu 17 €" is a ceiling. The ad does not promise it.
        if (!match[1] && (/(?:bis zu|up to|max(?:imal|\.)?)\s*(?:€|eur)?\s*$/i.test(before) || /(?:bis zu|up to)\s*(?:€|eur)?\s*\d/i.test(match[0]))) {
          limit ||= match;
          continue;
        }
        return match;
      }
    }
    return null;
  };
  /** "15 €, 12,50 € while you train": the lowest wage decides. Below 8 it is some extra. */
  const lowestPay = () => {
    const others = [
      ...text.matchAll(new RegExp(`()${MONEY}\\s*${CURRENCY}${per}${HOUR}`, "gi")),
      ...text.matchAll(new RegExp(`(?:vorher|zuvor|anfangs|einarbeitung|probezeit|training|probation|at first)()[^\\d\\n.]{0,20}${MONEY}\\s*${CURRENCY}`, "gi")),
    ].filter((match) => {
      const { before, after } = around(text, match.index, match.index + match[0].length, 40);
      return amount(match[2]) >= 8 && amount(match[2]) < terms.rate && !NOT_WAGE.test(`${before.split(",").at(-1)}|${after.slice(0, 26)}`);
    });
    const lowest = others.sort((a, b) => amount(a[2]) - amount(b[2]))[0];
    if (lowest) {
      terms.rate = amount(lowest[2]);
      warnings.push({ id: "pay_lower", text: `The ad also names ${terms.rate.toFixed(2)} € an hour for a part of the time. Every hour has to reach the minimum wage, so the lower pay is checked.`, quote: quoteAt(text, lowest) });
    }
    return lowest;
  };
  // "14 Euro 60 pro Stunde"
  const split = search(`(?<![\\d.,])(\\d{1,3})\\s*${CURRENCY}\\s*(\\d{2})${per}${HOUR}`);
  if (split) {
    terms.rate = Number(split[1]) + Number(split[2]) / 100;
    fact("rate", "Pay an hour", `€${terms.rate.toFixed(2)}`, split);
    return;
  }
  const hourly = search(
    `${range}${MONEY}\\s*${CURRENCY}${per}${HOUR}`,
    `${range}${CURRENCY}\\s*${MONEY}${per}${HOUR}`,
    `${range}${MONEY}\\s*${CURRENCY}\\s*(?:brutto\\s*)?(?:stundenlohn|hourly)`,
    `(?:stundenlohn|grundlohn|stundensatz|hourly (?:wage|pay|rate))[^\\d\\n]{0,25}${range}${CURRENCY}?\\s*${MONEY}`,
  );
  if (hourly) {
    // The lower end of a range is what the ad promises.
    terms.rate = amount(hourly[1] || hourly[2]);
    const lowest = lowestPay();
    fact("rate", "Pay an hour", `€${terms.rate.toFixed(2)}${hourly[1] ? " at least" : ""}`, lowest || hourly);
    return;
  }
  // "Pro 90-Minuten-Einheit 26 €", when it is said to be your pay and all of it.
  const unit = search(`(?:pro|per|je)\\s+()(\\d{2,3})[\\s-]*min(?:uten?|utes?)?[^\\d\\n.]{0,80}?${MONEY}\\s*${CURRENCY}`);
  if (unit && Number(unit[2]) >= 30 && Number(unit[2]) <= 240 && /verdien|vergüt|entlohn|lohn|\bearn|\bpaid|ausgezahlt|erhältst|bekommst/i.test(lineAround(text, unit)) && !/unbezahlt|unvergütet|unpaid|vorbereitung|nachbereitung|preparation|fahrtzeit|einstieg mit|nicht (?:vergütet|bezahlt)|eltern zahlen|zahlen eltern/i.test(text)) {
    terms.rate = Math.round(amount(unit[3]) * 6000 / Number(unit[2])) / 100;
    const lowest = lowestPay();
    fact("rate", "Pay an hour", lowest ? `€${terms.rate.toFixed(2)}` : `€${terms.rate.toFixed(2)}, from ${unit[3]} € for ${unit[2]} minutes`, lowest || unit);
    return;
  }
  const minimum = search("(?:gesetzliche[rnm]? )?mindestlohn|minimum wage");
  if (minimum && !/über\s*(?:dem\s*)?$|above\s*(?:the\s*)?$/i.test(text.slice(0, minimum.index))) {
    terms.rate = MINIMUM_WAGE[year];
    fact("rate", "Pay an hour", `minimum wage, €${terms.rate.toFixed(2)} in ${year}`, minimum);
    return;
  }
  const monthly = search(
    `${range}${MONEY}\\s*${CURRENCY}${per}(?:monat|month|mtl)`,
    `${range}${CURRENCY}\\s*${MONEY}${per}(?:monat|month|mtl)`,
    `(?:monatlich|monthly)[^\\d\\n]{0,25}${range}(?:${CURRENCY}\\s*${MONEY}|${MONEY}\\s*${CURRENCY})`,
    "()(\\d{3})\\s*(?:€|euro)?\\s*-?\\s*(?:€|euro)?\\s*-?\\s*(?:basis|job|minijob)",
  );
  if (monthly) {
    terms.monthly = amount(monthly[1] || monthly[2] || monthly[3]);
    const known = terms.hoursPerWeek && terms.monthly >= 100;
    if (known) {
      terms.rate = Math.round(terms.monthly * 3 / 13 / terms.hoursPerWeek * 100) / 100;
    }
    fact("monthly", "Pay a month", `€${terms.monthly}${known ? `, so about €${terms.rate.toFixed(2)} an hour` : ""}`, monthly);
  } else if (limit) {
    warnings.push({ id: "pay_limit", text: "The ad names the highest pay, not the pay you would get. Ask what you would start with, and enter that.", quote: quoteAt(text, limit) });
  }
}

function readDates(text, year, terms, fact) {
  const full = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\.\\s?\\d{1,2}\\.\\s?(?:\\d{4}|\\d{2})(?!\\d)|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|(?:\\d{1,2}\\.?\\s+)?${MONTH}\\s+\\d{4})`;
  const open = `(\\d{1,2})\\.\\s?(\\d{1,2})\\.|(?:(\\d{1,2})\\.?\\s+)?(${MONTH})`;
  /** The first match that is about the job, not about holidays or when they answer. */
  const find = (pattern) => [...text.matchAll(new RegExp(pattern, "gi"))].find((match) => {
    const { before } = around(text, match.index, match.index, 90);
    const after = text.slice(match.index + match[0].length).slice(0, 60).split("\n")[0];
    // The last day to apply, or the end of the probation, is not the end of the job.
    if (/\bmeld|\bschreib|kontaktier|\bcontact|write to us|\bruf\w*\b|anruf|call us|e-?mail|anmeld|interview|anzeige|ausschreibung|gültig|posting|listing|\bvalid\b|\bopen\s*\||rückfrag|vorstellungsgespr|bewirb|bewerb|unterlagen|lebenslauf|\bcv\b|résumé|\bresume\b|\bapply|application|probezeit|probation|einsend/i.test(`${before}|${after.split(/[.!?;,]/)[0]}`)) {
      return false;
    }
    return !/antwort|melden|rückmeldung|urlaub|betriebsferien|winterpause|weihnacht(?:en|sferien|spause|surlaub|sfeier)|geschlossen|closed|holidays|reply|get back|bewerbungsfrist|deadline|bewerbung(?:en)? bis|apply by/i.test(`${before}|${after}`);
  });
  const monthEnd = (words, date) => (/\d\s*\.?\s*[a-zä]|\d\.\s?\d|\d-\d/i.test(words) ? date : lastOfMonth(date.slice(0, 4), Number(date.slice(5, 7))));

  // "01.08.–30.09.2027", "vom 1. August bis 30. September 2027", "Oktober bis Dezember 2027"
  const both = find(`(?<![\\d.])(?:${open})\\s*(?:\\d{4}\\s*)?(?:-|–|bis(?: zum)?|to|until)\\s*${ROUGH}(${full})`);
  const last = both && readDate(both[5]);
  if (last) {
    const month = both[2] || monthNumber(both[4]);
    const said = both[0].match(/\d{4}/)?.[0] || last.slice(0, 4);
    let first = makeDate(said, month, both[1] || both[3] || 1);
    if (first && first > last) {
      first = makeDate(Number(said) - 1, month, both[1] || both[3] || 1);
    }
    if (first && first <= last) {
      terms.from = first;
      terms.to = monthEnd(both[5], last);
      fact("from", "First and last day", `${terms.from} to ${terms.to}`, both);
      return;
    }
  }
  const from = find(`(?:\\bab(?: dem)?|\\bvom|\\bfrom|starting(?: on| in)?|start(?:datum| date)?:?|beginn:?|(?<!bis )zum)\\s+${ROUGH}(${full}|${MONTH}(?=\\s*(?:\\/|oder|or)\\s*${MONTH}\\s+\\d{4}))`);
  // "Februar/März 2027": the earlier month, in the year named after the second one.
  let start = from && (readDate(from[1]) || readDate(`${from[1]} ${text.slice(from.index).match(/\d{4}/)?.[0]}`));
  if (start) {
    terms.from = start;
    fact("from", "First day", start, from);
  } else {
    // "ab 1. März", with no year
    const bare = find(`(?:\\bab(?: dem)?|\\bfrom|starting(?: on| in)?|beginn:?)\\s+${ROUGH}(?:${open})(?!\\s*\\d)`);
    start = bare && makeDate(year, bare[2] || monthNumber(bare[4]), bare[1] || bare[3] || 1);
    if (start) {
      terms.from = start;
      fact("from", "First day", `${start}, year not stated`, bare);
    }
  }
  if (!start && !/sofort|immediate|asap|nächstmöglich|jederzeit|ab jetzt|start now|any ?time|oder früher|or earlier/i.test(text)) {
    // "Offizieller Start ist im März", but not "Studienstart" or "our store will start in May".
    const said = find(`(?:^|\\n|[•*:.,–-]\\s*|offizieller\\s+|official\\s+|dein\\s+|your\\s+)start(?: ist| is)? (?:im|in|am|on)\\s+${ROUGH}(?:(${full})|${open})`);
    start = said && (said[1] ? readDate(said[1]) : makeDate(year, said[3] || monthNumber(said[5]), said[2] || said[4] || 1));
    if (start) {
      terms.from = start;
      fact("from", "First day", said[1] ? start : `${start}, year not stated`, said);
    }
  }
  const until = find(`(?:\\bbis(?: zum)?|\\buntil|\\btill|befristet bis(?: zum)?|limited to|ends? (?:on|date:?)|endet am)\\s+${ROUGH}(${full})`);
  // "Until 31 March" alone may be anything. It ends the job only next to words about it.
  const aboutJob = until && (/(?<![a-zäöü])(?:ab|vom|von|from|start\w*|beginn\w*)(?![a-zäöü])|befrist|vertrag|contract|limit|\bends?\b|endet|job|einsatz|arbeit|\bwork|stelle|position|zeitraum|beschäftig|projekt|project|saison|season|employ|assignment/i.test(lineAround(text, until)));
  const end = aboutJob && readDate(until[1]);
  if (end && (!start || end > start)) {
    terms.to = monthEnd(until[1], end);
    fact("to", "Last day", terms.to, until);
    return;
  }
  // "At least 3 months" and "3 to 6 months" are not an end date.
  const length = text.match(/(?<!(?:mindestens|mind\.|at least|minimum(?: of)?|min\.|\d\s*(?:-|–|bis|to)|bis zu|up to|über|over)\s*)(?<!\d)(\d{1,2})\s*(?:monaten?|months?)\b/i);
  // "Auf 1 Jahr angelegt", but not "one year of experience".
  const years = text.match(/(?<!un)(?:befristet auf|(?:einsatz|vertrag|stelle|contract|position)[^.\n]{0,25}\b(?:auf|limited to)|laufzeit:?|dauer:?|duration:?)\s+(ein|one|1|zwei|two|2)\s+(?:jahre?|years?)\b(?!\s*(?:oder|or\b|\+|und|and|mit|with|erfahrung|of experience|berufs|minimum|mindest))/i);
  const goesOn = /zunächst|danach|unbefristet|verlänger|extension|extend|renew|at first|initially/i;
  const span = length || (years && !goesOn.test(lineAround(text, years)) ? years : null);
  if (span && start) {
    const [y, m, d] = start.split("-").map(Number);
    const count = length ? Number(length[1]) : 12 * (COUNT_WORDS[years[1].toLowerCase()] || Number(years[1]));
    const target = new Date(Date.UTC(y, m - 1 + count, d)).toISOString().slice(0, 10);
    terms.to = addDays(target, -1);
    fact("to", "Last day", `${terms.to}, from “${span[0]}”`, span);
  }
}

/** Questions for the employer, in German to send and in English to understand. */
export function questions(terms) {
  const list = [];
  if (!terms.hoursPerWeek) {
    list.push({ id: "hours", de: "Wie viele Stunden pro Woche sind vorgesehen, während der Vorlesungszeit und in den Semesterferien?", en: "How many hours a week, in lecture time and in the semester break?" });
  } else if (terms.hoursPerWeek > 20) {
    list.push({ id: "cap", de: "Kann ich während der Vorlesungszeit auf höchstens 20 Stunden pro Woche reduzieren?", en: "Can I go down to 20 hours a week at most in lecture time?" });
  }
  if (!terms.daysPerWeek) {
    list.push({ id: "days", de: "Auf wie viele Tage pro Woche verteilt sich die Arbeitszeit?", en: "Over how many days a week are the hours spread?" });
  }
  if (!terms.rate && terms.kind !== "mandatory_internship") {
    list.push({ id: "pay", de: "Wie hoch ist der Stundenlohn (brutto)?", en: "What is the hourly pay before tax?" });
  }
  if (!terms.kind || terms.kind === "freelance" || terms.kindUnclear) {
    list.push({ id: "contract", de: "Bekomme ich einen Arbeitsvertrag als Arbeitnehmer/in, also keine selbstständige Tätigkeit auf Rechnung?", en: "Do I get an employment contract, and not freelance work on invoice?" });
  }
  if (terms.kind === "campus") {
    list.push({ id: "campus", de: "Können Sie mir schriftlich bestätigen, dass es eine studentische Nebentätigkeit im Sinne des § 16b Abs. 3 AufenthG ist?", en: "Can you confirm in writing that this is a student side job under § 16b (3) AufenthG?" });
  }
  if (!terms.from || !terms.to) {
    list.push({ id: "dates", de: "Wann beginnt der Vertrag, und ist er befristet?", en: "When does the contract start, and does it have an end date?" });
  }
  return list;
}

/** The hours other jobs take on each weekday while this one runs. */
function busyDays(jobs, key, from, to) {
  return Array.from({ length: 7 }, (_, i) => jobs.reduce((total, job) => total + (job.from <= to && job.to >= from ? job[key][i] : 0), 0));
}

/**
 * Turn the terms of an ad into a job for the plan, filling the gaps with stated guesses.
 * `others` are the jobs it joins: its days go on weekdays they leave free. The job keeps
 * the names of guessed terms that can change the verdict in `open`.
 */
export function draftJob(terms, year, name, others = []) {
  const guesses = [];
  const open = [];
  const hours = terms.hoursPerWeek || 20;
  if (!terms.hoursPerWeek) {
    guesses.push("20 hours a week");
    open.push("hours");
  }
  if (terms.hoursPerWeek && terms.hoursLeast) {
    guesses.push(`${hours} hours a week, the least the ad names`);
    open.push("hours");
  }
  const count = Math.min(7, Math.max(1, Math.ceil(hours / 8)));
  const weekdays = terms.weekdays?.length ? terms.weekdays : null;
  if (!terms.daysPerWeek && !weekdays) {
    guesses.push(`${count} working ${count === 1 ? "day" : "days"} a week`);
    // At 20 hours or less a week can always cost the flat 2.5 days at most.
    if (hours > 20) {
      open.push("days");
    }
  }
  const from = terms.from || `${year}-01-01`;
  const to = terms.to || (from > `${year}-12-31` ? addDays(from, 364) : `${year}-12-31`);
  if (!terms.from || !terms.to) {
    guesses.push(`dates ${from} to ${to}`);
  }
  if (!terms.kind || terms.kindUnclear) {
    guesses.push(terms.kind === "voluntary_internship" ? "a voluntary internship" : "normal employment");
    open.push("kind");
  }
  const breakHours = terms.breakHoursPerWeek ?? hours;
  const place = (key, amountOfHours, days) => spread(amountOfHours, days, busyDays(others, key, from, to), amountOfHours <= 10 * (weekdays?.length || 0) ? weekdays : null);
  if (!weekdays && busyDays(others, "lectureHours", from, to).some((value) => value > 0)) {
    guesses.push("its days are the weekdays your other jobs leave free, as far as there are any");
  }
  return {
    job: {
      name: name || "Job from the ad",
      kind: terms.kind || "regular",
      from,
      to,
      lectureHours: place("lectureHours", hours, terms.daysPerWeek),
      breakHours: breakHours === 0 ? Array(7).fill(0) : place("breakHours", breakHours, breakHours === hours ? terms.daysPerWeek : Math.max(terms.daysPerWeek || 0, Math.ceil(breakHours / 8))),
      rate: terms.rate || null,
      open,
    },
    guesses,
  };
}
