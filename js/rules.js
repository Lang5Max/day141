// The rules this site applies, each with the sentence it comes from and a link to it.
// "kind" says how much weight a source has: a statute binds, the ministry's guidance tells
// immigration offices how to read it, and a city or agency page is that body's own view.
// Every quote was compared with its source on CHECKED.

export const CHECKED = "2026-12-22";

const LAW = "https://www.gesetze-im-internet.de";
const GUIDANCE = "https://innen.hessen.de/sites/innen.hessen.de/files/2025-02/aktualisierung_der_anwendungshinweise_des_bundesministeriums_des_inneren_und_fuer_heimat_zum_fachkraefteeinwanderungsgesetz.pdf";
const LEIPZIG = "https://static.leipzig.de/fileadmin/mediendatenbank/leipzig-de/Stadt/02.3_Dez3_Umwelt_Ordnung_Sport/32_Ordnungsamt/Auslaenderangelegenheiten/Information-Arbeitstagekonto-fur-Studierende-aus-Nicht-EU-Staaten.pdf";

export const RULES = {
  account: {
    title: "140 working days a year",
    plain: "A student residence permit lets you take jobs that add up to no more than 140 working days a year. The law calls this the working-day account (Arbeitstagekonto).",
    quote: "Die Aufenthaltserlaubnis berechtigt nach Maßgabe der folgenden Sätze nur zur Ausübung von Beschäftigungen, die insgesamt bis zu 140 Arbeitstage im Jahr nicht überschreiten dürfen (Arbeitstagekonto).",
    source: "§ 16b (3) sentence 1 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16b.html`,
  },
  day_count: {
    title: "Counting by day",
    plain: "For part-time jobs (Teilzeitbeschäftigungen), a day with up to 4 hours of work costs half a day. A longer day costs a full day.",
    quote: "Die Beschäftigungen können für jeden Tag, an dem die Arbeitszeit bis zu vier Stunden beträgt, als halber Arbeitstag, ansonsten als voller Arbeitstag auf das Arbeitstagekonto angerechnet werden",
    source: "§ 16b (3) sentence 3 no. 1 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16b.html`,
  },
  week_count: {
    title: "Counting by week",
    plain: "Instead, a whole calendar week of a part-time job can cost a flat 2.5 days: in lecture time if you work up to 20 hours that week, and outside lecture time however much you work.",
    quote: "die Beschäftigungen können je Kalenderwoche a) während der Vorlesungszeit, wenn sie bis zu 20 Stunden je Kalenderwoche ausgeübt werden, und b) außerhalb der Vorlesungszeit unabhängig von der Verteilung der Arbeitszeit als zweieinhalb Arbeitstage auf das Arbeitstagekonto angerechnet werden.",
    source: "§ 16b (3) sentence 3 no. 2 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16b.html`,
  },
  break_hours: {
    title: "No hour limit in the semester break",
    plain: "The law speaks of part-time jobs. The ministry tells the offices that a week in the semester break may cost 2.5 days whatever the hours, so also at full time.",
    quote: "In der vorlesungsfreien Zeit besteht folglich für die Erwerbstätigkeit des Ausländers keine zeitliche Begrenzung.",
    source: "Interior ministry guidance, no. 16b.3.3.2",
    kind: "guidance",
    url: GUIDANCE,
  },
  cheaper: {
    title: "The cheaper count wins, week by week",
    plain: "For every single calendar week, the count that is better for you applies.",
    quote: "Die Günstigkeitsprüfung nach Satz 3 erfolgt derart, dass einzeln für jede Kalenderwoche bestimmt wird, ob eine Anrechnung der ausgeübten Tätigkeit nach Satz 3 Nummer 1 oder Nummer 2 erfolgt.",
    source: "§ 16b (3) sentence 4 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16b.html`,
  },
  only_worked_days: {
    title: "Only days you really worked count",
    plain: "Holidays, sick days and other days off cost nothing, paid or not. Breaks are not working time.",
    quote: "Angerechnet werden nur die Arbeitstage oder halben Arbeitstage, an denen tatsächlich gearbeitet wurde.",
    source: "Interior ministry guidance, no. 16b.3.3.3",
    kind: "guidance",
    url: GUIDANCE,
  },
  proof: {
    title: "You keep the proof",
    plain: "The immigration office keeps no account for you. If it asks, you have to show how much you worked.",
    quote: "wonach seitens des Studenten ein geeigneter Nachweis zum Umfang der ausgeübten Erwerbstätigkeit zu führen ist.",
    source: "Interior ministry guidance, no. 16b.3.3",
    kind: "guidance",
    url: GUIDANCE,
  },
  calendar_year: {
    title: "The year is the calendar year",
    plain: "The account starts again in January, whenever you arrived. This is Leipzig's reading, and Hanover's information sheet says the same. The law only says \"a year\".",
    quote: "Maßgeblich für die Berechnung des Arbeitstagekontos ist das Kalenderjahr.",
    source: "City of Leipzig, information sheet, May 2024",
    kind: "authority",
    url: LEIPZIG,
  },
  campus_job: {
    title: "Student jobs at a university are free",
    plain: "Student side jobs (studentische Nebentätigkeiten), such as a student assistant at a university or research institute, do not use up the account. If it is unclear whether a job qualifies, the university is asked.",
    quote: "Studentische Nebentätigkeiten werden nicht angerechnet.",
    source: "§ 16b (3) sentence 2 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16b.html`,
  },
  mandatory_internship: {
    title: "Mandatory internships are part of your studies",
    plain: "An internship your study rules require belongs to the purpose of the permit and does not use up the account.",
    quote: "Der Aufenthaltszweck des Studiums umfasst auch studienvorbereitende Maßnahmen und das Absolvieren eines Pflichtpraktikums.",
    source: "§ 16b (1) sentence 2 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16b.html`,
  },
  voluntary_internship: {
    title: "Voluntary internships are normal jobs, and offices differ",
    plain: "A voluntary internship is treated as employment, so its days count here. Leipzig says it can need approval and asks students to contact their immigration office first. The same sheet counts no days for an extra internship in your subject that your university recommends.",
    quote: "Sonstige empfohlene oder freiwillige Beschäftigungen, die als Praktikum bezeichnet werden, stellen eine zustimmungspflichtige Beschäftigung dar. Bitte sprechen Sie in diesem Fall bei der für Sie zuständigen Ausländerbehörde vor.",
    source: "City of Leipzig, information sheet, May 2024",
    kind: "authority",
    url: LEIPZIG,
  },
  self_employed: {
    title: "Freelance work needs permission first",
    plain: "The student permit covers employment, not self-employment. Freelancing, gig work on your own invoice or work with a trade licence needs the immigration office's permission before you start.",
    quote: "Durch die dortige Festlegung des Umfangs der Beschäftigung ist zugleich die selbständige Tätigkeit nicht erlaubt.",
    source: "Interior ministry guidance, no. 16b.3.0",
    kind: "guidance",
    url: GUIDANCE,
  },
  self_employed_permission: {
    title: "How that permission works",
    plain: "The immigration office can allow self-employment next to your studies while you keep your student permit.",
    quote: "Einem Ausländer, dem eine Aufenthaltserlaubnis zu einem anderen Zweck erteilt wird oder erteilt worden ist, kann unter Beibehaltung dieses Aufenthaltszwecks die Ausübung einer selbständigen Tätigkeit erlaubt werden",
    source: "§ 21 (6) AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__21.html`,
  },
  more_days: {
    title: "Working more than the account",
    plain: "Work beyond the limit needs a permit from the immigration office first. It may need the Federal Employment Agency's approval too.",
    quote: "Die Ausübung einer über das Verbot oder die Beschränkung hinausgehenden Erwerbstätigkeit bedarf der Erlaubnis.",
    source: "§ 4a (1) sentence 3 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__4a.html`,
  },
  consequence: {
    title: "What is at stake",
    plain: "Working without the permission you need can cost you the residence permit. The office decides case by case.",
    quote: "Eine nach § 16b Absatz 1, 5 oder 7 zum Zweck des Studiums erteilte Aufenthaltserlaubnis kann widerrufen werden, wenn 1. der Ausländer ohne die erforderliche Erlaubnis eine Erwerbstätigkeit ausübt",
    source: "§ 52 (3) no. 1 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__52.html`,
  },
  language_course: {
    title: "Language course permit: 20 hours a week",
    plain: "A permit for a language course that does not prepare for studies allows a job of up to 20 hours a week. There is no working-day account.",
    quote: "Die Aufenthaltserlaubnis nach Absatz 1 zur Teilnahme an einem Sprachkurs berechtigt nur zur Ausübung einer Beschäftigung von bis zu 20 Stunden je Woche.",
    source: "§ 16f (3) sentence 4 AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16f.html`,
  },
  training: {
    title: "Vocational training permit: 20 hours a week",
    plain: "A permit for vocational training (Ausbildung) allows a separate side job of up to 20 hours a week. There is no working-day account.",
    quote: "Die Aufenthaltserlaubnis berechtigt nur zur Ausübung einer vom Zweck nach Absatz 1 oder Absatz 2 unabhängigen Beschäftigung von bis zu 20 Stunden je Woche.",
    source: "§ 16a (3) AufenthG",
    kind: "statute",
    url: `${LAW}/aufenthg_2004/__16a.html`,
  },
  eu_citizen: {
    title: "EU citizens have no working-day account",
    plain: "EU citizens can live and work in Germany without a residence permit, so the 140 days do not apply. The insurance, wage and working-time rules still do.",
    quote: "Freizügigkeitsberechtigte Unionsbürger und ihre Familienangehörigen haben das Recht auf Einreise und Aufenthalt nach Maßgabe dieses Gesetzes.",
    source: "§ 2 (1) FreizügG/EU",
    kind: "statute",
    url: `${LAW}/freiz_gg_eu_2004/__2.html`,
  },
  insurance_20h: {
    title: "The other 20-hour rule: insurance",
    plain: "Separate from your permit: working more than 20 hours a week can end your student status in health, care and unemployment insurance. Evening, weekend and semester-break work can be an exception, for at most 26 weeks in 12 months. The health insurer decides.",
    quote: "nicht mehr als 26 Wochen die 20-Stunden-Grenze überschreiten",
    source: "Techniker Krankenkasse, the 26-week rule",
    kind: "authority",
    url: "https://www.tk.de/firmenkunden/versicherung/versicherung-richtig-einstufen/haeufige-fragen-zu-studenten-und-praktikanten/wie-oft-duerfen-werkstudenten-ueber-20-std-arbeiten-2036712",
  },
  insurance_internship: {
    title: "Mandatory internships and insurance",
    plain: "A mandatory internship during your studies is exempt from the usual social insurance contributions on that job, regardless of hours and pay. Accident insurance still applies. You still need health coverage.",
    quote: "sind sie immer pflichtig in der Unfallversicherung, auch wenn sie in den anderen Zweigen der Sozialversicherung versicherungsfrei sind",
    source: "Techniker Krankenkasse, accident insurance for student internships",
    kind: "authority",
    url: "https://www.tk.de/firmenkunden/versicherung/meldeverfahren-faq/haeufige-fragen-meldeverfahren/studentische-praktikanten-in-der-unfallversicherung-2194528",
  },
  minimum_wage: {
    title: "Minimum wage",
    plain: "€13.90 an hour before tax in 2026, €14.60 from 1 January 2027.",
    quote: "Der Mindestlohn beträgt 1. ab 1. Januar 2026 13,90 Euro brutto je Zeitstunde, 2. ab 1. Januar 2027 14,60 Euro brutto je Zeitstunde.",
    source: "§ 1 MiLoV5",
    kind: "statute",
    url: `${LAW}/milov5/__1.html`,
  },
  minimum_wage_interns: {
    title: "Minimum wage for internships",
    plain: "Mandatory internships, and voluntary ones of up to three months alongside your studies, are outside the minimum wage. Longer voluntary internships are inside it.",
    quote: "ein Praktikum von bis zu drei Monaten begleitend zu einer Berufs- oder Hochschulausbildung leisten, wenn nicht zuvor ein solches Praktikumsverhältnis mit demselben Ausbildenden bestanden hat",
    source: "§ 22 (1) no. 3 MiLoG",
    kind: "statute",
    url: `${LAW}/milog/__22.html`,
  },
  minijob: {
    title: "Minijob limit",
    plain: "A job that regularly pays up to €603 a month in 2026, or €633 in 2027, is a minijob. A minijob has no separate working-day rule: its days use up your account like any other job's.",
    quote: "Sie wird berechnet, indem der Mindestlohn mit 130 vervielfacht, durch drei geteilt und auf volle Euro aufgerundet wird.",
    source: "§ 8 (1a) SGB IV",
    kind: "statute",
    url: `${LAW}/sgb_4/__8.html`,
  },
  daily_hours: {
    title: "Eight hours a day, ten at most",
    plain: "A working day may have 8 hours. Up to 10 is allowed only if it averages out to 8 within six months. With six working days, that makes 60 hours the most for one week.",
    quote: "Die werktägliche Arbeitszeit der Arbeitnehmer darf acht Stunden nicht überschreiten. Sie kann auf bis zu zehn Stunden nur verlängert werden, wenn innerhalb von sechs Kalendermonaten oder innerhalb von 24 Wochen im Durchschnitt acht Stunden werktäglich nicht überschritten werden.",
    source: "§ 3 ArbZG",
    kind: "statute",
    url: `${LAW}/arbzg/__3.html`,
  },
  sunday: {
    title: "Sunday work is the exception",
    plain: "Work on Sundays and public holidays is banned in general. § 10 of the same law lists the exceptions, such as restaurants, hotels, hospitals and events.",
    quote: "Arbeitnehmer dürfen an Sonn- und gesetzlichen Feiertagen von 0 bis 24 Uhr nicht beschäftigt werden.",
    source: "§ 9 (1) ArbZG",
    kind: "statute",
    url: `${LAW}/arbzg/__9.html`,
  },
};

export const ACCOUNT_DAYS = 140;
export const FLAT_WEEK = 2.5;
export const WEEK_HOURS = 20;

/** The hourly minimum wage by year, from § 1 MiLoV5. */
export const MINIMUM_WAGE = { 2026: 13.9, 2027: 14.6 };

/** The monthly minijob limit for a year: minimum wage × 130 ÷ 3, rounded up (§ 8 (1a) SGB IV). */
export function minijobLimit(year) {
  return Math.ceil(Math.round(MINIMUM_WAGE[year] * 100) * 130 / 300);
}

export const YEARS = Object.keys(MINIMUM_WAGE).map(Number);

/** Residence situations the page offers. */
export const PERMITS = {
  study: "Student permit (§ 16b)",
  language: "Language course permit (§ 16f)",
  training: "Vocational training permit (§ 16a)",
  eu: "EU citizen",
  other: "Something else, or not sure",
};

/** Kinds of work the page offers. */
export const KINDS = {
  regular: "Job, working student or minijob",
  campus: "Student job at a university",
  mandatory_internship: "Mandatory internship",
  voluntary_internship: "Voluntary internship",
  freelance: "Freelance or gig work",
};
