// A made-up job board. It holds job terms and nothing about the law: the <day-141> badge
// asks Day 141, and this page only listens to the verdict to hide what does not fit.
const JOBS = [
  { title: "Night porter", firm: "Hotel Beispielhof", text: "Three nights a week at the front desk, all year.", kind: "regular", hours: 24, days: 3, pay: 15.2, from: "2027-01-01", to: "2027-12-31" },
  { title: "Working student, data team", firm: "Musterwerk GmbH", text: "Python, coffee and a patient mentor.", kind: "regular", hours: 20, days: 4, pay: 18.5, from: "2027-01-01", to: "2027-12-31" },
  { title: "Bike courier", firm: "Flitz Lieferdienst", text: "You ride when you like and send us an invoice.", kind: "freelance", hours: 15, days: 4, pay: 19, from: "2027-02-01", to: "2027-12-31" },
  { title: "Tutor for first-year maths", firm: "Department of Mathematics", text: "Two exercise groups and the marking.", kind: "campus", hours: 10, days: 2, pay: 15.5, from: "2027-04-01", to: "2027-09-30" },
  { title: "Ice cream stand", firm: "Eis Exempel", text: "Summer job by the river. Bring sun cream.", kind: "regular", hours: 40, days: 5, pay: 13.5, from: "2027-07-19", to: "2027-09-30" },
  { title: "Harvest helper", firm: "Hof Platzhalter", text: "Apples and pears, full time through the break.", kind: "regular", hours: 40, days: 5, pay: 15, from: "2027-08-01", to: "2027-10-08" },
  { title: "Shop assistant, Saturdays", firm: "Buchhandlung Probe", text: "Every Saturday among books.", kind: "regular", hours: 7, days: 1, from: "2027-01-01", to: "2027-12-31" },
];

const form = document.querySelector("#student");
const list = document.querySelector("#jobs");
const LABELS = { regular: "Employment", freelance: "On invoice", campus: "On campus" };

for (const job of JOBS) {
  const card = document.createElement("article");
  const [title, firm, text, facts] = ["h2", "p", "p", "p"].map((tag) => document.createElement(tag));
  title.textContent = job.title;
  firm.textContent = job.firm;
  firm.className = "firm";
  text.textContent = job.text;
  facts.textContent = `${LABELS[job.kind]} · ${job.hours} hours on ${job.days} ${job.days === 1 ? "day" : "days"} a week · ${job.pay ? `€${job.pay.toFixed(2)} an hour` : "pay on request"} · ${job.from.split("-").reverse().join(".")} to ${job.to.split("-").reverse().join(".")}`;
  facts.className = "facts";
  const badge = document.createElement("day-141");
  for (const name of ["kind", "hours", "days", "pay", "from", "to"]) {
    if (job[name]) {
      badge.setAttribute(name, job[name]);
    }
  }
  badge.setAttribute("year", "2027");
  badge.setAttribute("permit", "study");
  card.append(title, firm, text, facts, badge);
  list.append(card);
}

function tellBadges() {
  for (const badge of list.querySelectorAll("day-141")) {
    badge.setAttribute("university", form.university.value);
    badge.setAttribute("used-days", form.used.value || "0");
  }
}

function filter() {
  const cards = [...list.children];
  for (const card of cards) {
    card.hidden = form.fits.checked && card.querySelector("day-141").result?.verdict === "stop";
  }
  const open = cards.filter((card) => !card.hidden).length;
  document.querySelector("#count").textContent = open === cards.length ? `${open} jobs` : `${open} of ${cards.length} jobs`;
}

form.addEventListener("submit", (event) => event.preventDefault());
form.university.addEventListener("change", tellBadges);
form.used.addEventListener("change", tellBadges);
form.fits.addEventListener("change", filter);
list.addEventListener("day141", filter);
tellBadges();
filter();
