// Lecture periods of 2026 and 2027 as each university publishes them, first and last day.
// Christmas and Whitsun breaks inside a period stay part of it: universities differ on
// whether they are lecture time, and counting them as lecture time is the careful choice.
// A term that a university no longer lists is left out, and the page then asks for it.

const NRW = "https://www.mkw.nrw/service/vorlesungszeiten";
// North Rhine-Westphalia sets one calendar for all its universities.
const nrw = (name) => ({
  name,
  url: NRW,
  lectures: [["2025-10-13", "2026-02-06"], ["2026-04-13", "2026-07-24"], ["2026-10-12", "2027-02-05"], ["2027-04-05", "2027-07-16"], ["2027-10-11", "2028-02-04"]],
});

export const UNIVERSITIES = {
  aachen: nrw("RWTH Aachen"),
  berlin_tu: {
    name: "TU Berlin",
    url: "https://www.tu.berlin/go121981/",
    lectures: [["2025-10-13", "2026-02-14"], ["2026-04-13", "2026-07-18"], ["2026-10-12", "2027-02-13"], ["2027-04-12", "2027-07-16"]],
  },
  bielefeld: nrw("Bielefeld University"),
  bochum: nrw("Ruhr University Bochum"),
  bonn: nrw("University of Bonn"),
  braunschweig: {
    name: "TU Braunschweig",
    url: "https://www.tu-braunschweig.de/imstudium/semestertermine/",
    lectures: [["2026-10-19", "2027-02-06"], ["2027-04-12", "2027-07-24"], ["2027-10-11", "2028-02-05"]],
  },
  cologne: nrw("University of Cologne"),
  darmstadt: {
    name: "TU Darmstadt",
    url: "https://www.tu-darmstadt.de/studieren/studierende_tu/semestermine/index.de.jsp",
    lectures: [["2026-10-12", "2027-02-12"], ["2027-04-12", "2027-07-16"], ["2027-10-11", "2028-02-11"]],
  },
  dortmund: nrw("TU Dortmund"),
  dresden: {
    name: "TU Dresden",
    url: "https://tu-dresden.de/studium/im_studium/studienorganisation/studienjahresablauf",
    lectures: [["2025-10-13", "2026-02-07"], ["2026-04-13", "2026-07-25"], ["2026-10-12", "2027-02-06"], ["2027-04-05", "2027-07-17"], ["2027-10-11", "2028-02-05"]],
  },
  duesseldorf: nrw("Heinrich Heine University Düsseldorf"),
  duisburg_essen: nrw("University of Duisburg-Essen"),
  erlangen: {
    name: "FAU Erlangen-Nuremberg",
    url: "https://www.fau.de/studium/bewerbung-und-zulassung/alle-fristen-und-termine/",
    lectures: [["2026-10-12", "2027-02-05"], ["2027-04-12", "2027-07-16"], ["2027-10-18", "2028-02-11"]],
  },
  frankfurt: {
    name: "Goethe University Frankfurt",
    url: "https://www.uni-frankfurt.de/de/studium/studienorganisation/semestertermine",
    lectures: [["2025-10-13", "2026-02-13"], ["2026-04-13", "2026-07-17"], ["2026-10-12", "2027-02-12"], ["2027-04-12", "2027-07-16"], ["2027-10-11", "2028-02-11"]],
  },
  freiburg: {
    name: "University of Freiburg",
    url: "https://uni-freiburg.de/studium/im-studium/semester-und-vorlesungszeiten/",
    lectures: [["2026-04-20", "2026-07-25"], ["2026-10-19", "2027-02-13"], ["2027-04-19", "2027-07-24"], ["2027-10-18", "2028-02-12"]],
  },
  hamburg: {
    name: "University of Hamburg",
    url: "https://www.uni-hamburg.de/campuscenter/studienorganisation/studienverlauf/semestertermine.html",
    lectures: [["2025-10-13", "2026-01-31"], ["2026-04-06", "2026-07-18"], ["2026-10-12", "2027-01-30"], ["2027-04-05", "2027-07-16"], ["2027-10-18", "2028-02-05"]],
  },
  hannover: {
    name: "Leibniz University Hannover",
    url: "https://www.uni-hannover.de/de/studium/semestertermine",
    // The page gives summer 2026 only through the lecture-free time around it.
    lectures: [["2026-04-07", "2026-07-18"], ["2026-10-12", "2027-01-30"], ["2027-04-05", "2027-07-17"], ["2027-10-11", "2028-01-29"]],
  },
  karlsruhe: {
    name: "KIT Karlsruhe",
    url: "https://www.sle.kit.edu/imstudium/termine-fristen.php",
    lectures: [["2026-04-20", "2026-08-01"], ["2026-10-26", "2027-02-20"], ["2027-04-19", "2027-07-31"], ["2027-10-25", "2028-02-19"]],
  },
  mannheim: {
    name: "University of Mannheim",
    url: "https://www.uni-mannheim.de/studium/termine/semesterzeiten/",
    // Autumn lectures end in December, so January has none.
    noJanuary: true,
    lectures: [["2026-09-07", "2026-12-11"], ["2027-02-15", "2027-06-04"], ["2027-09-06", "2027-12-10"]],
  },
  munich_tum: {
    name: "TU Munich (TUM)",
    url: "https://www.tum.de/studium/bewerbung/infoportal-bewerbung/termine-und-fristen",
    lectures: [["2026-10-12", "2027-02-05"], ["2027-04-12", "2027-07-16"], ["2027-10-18", "2028-02-11"]],
  },
  muenster: nrw("University of Münster"),
  paderborn: nrw("Paderborn University"),
  siegen: nrw("University of Siegen"),
  stuttgart: {
    name: "University of Stuttgart",
    url: "https://www.uni-stuttgart.de/studium/bewerbung/semestertermine",
    lectures: [["2026-10-12", "2027-02-13"], ["2027-04-12", "2027-07-24"], ["2027-10-18", "2028-02-12"]],
  },
  wuppertal: nrw("University of Wuppertal"),
};

/** The lecture periods of a university that touch a year, as {from, to} objects. */
export function lecturesOf(id, year = 2027) {
  return Object.hasOwn(UNIVERSITIES, id)
    ? UNIVERSITIES[id].lectures.filter(([from, to]) => from <= `${year}-12-31` && to >= `${year}-01-01`).map(([from, to]) => ({ from, to }))
    : [];
}
