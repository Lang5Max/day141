// Lecture periods in 2027 as each university publishes them, first and last day.
// Christmas and Whitsun breaks inside a period stay part of it: universities differ on
// whether they are lecture time, and counting them as lecture time is the careful choice.
export const UNIVERSITIES = {
  darmstadt: {
    name: "TU Darmstadt",
    url: "https://www.tu-darmstadt.de/studieren/studierende_tu/semestermine/index.de.jsp",
    lectures: [["2026-10-12", "2027-02-12"], ["2027-04-12", "2027-07-16"], ["2027-10-11", "2028-02-11"]],
  },
  dresden: {
    name: "TU Dresden",
    url: "https://tu-dresden.de/studium/im_studium/studienorganisation/studienjahresablauf",
    lectures: [["2026-10-12", "2027-02-06"], ["2027-04-05", "2027-07-17"], ["2027-10-11", "2028-02-05"]],
  },
  frankfurt: {
    name: "Goethe University Frankfurt",
    url: "https://www.uni-frankfurt.de/de/studium/studienorganisation/semestertermine",
    lectures: [["2026-10-12", "2027-02-12"], ["2027-04-12", "2027-07-16"], ["2027-10-11", "2028-02-11"]],
  },
  freiburg: {
    name: "University of Freiburg",
    url: "https://uni-freiburg.de/studium/im-studium/semester-und-vorlesungszeiten/",
    lectures: [["2026-10-19", "2027-02-13"], ["2027-04-19", "2027-07-24"], ["2027-10-18", "2028-02-12"]],
  },
  hannover: {
    name: "Leibniz University Hannover",
    url: "https://www.uni-hannover.de/de/studium/semestertermine",
    lectures: [["2026-10-12", "2027-01-30"], ["2027-04-05", "2027-07-17"], ["2027-10-11", "2028-01-29"]],
  },
  stuttgart: {
    name: "University of Stuttgart",
    url: "https://www.uni-stuttgart.de/studium/bewerbung/semestertermine",
    lectures: [["2026-10-12", "2027-02-13"], ["2027-04-12", "2027-07-24"], ["2027-10-18", "2028-02-12"]],
  },
};
