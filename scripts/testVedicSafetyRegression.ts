import { calculateVedicChart, evaluateDignity } from "../lib/astronomy/vedic";
import type { WesternChartData } from "../lib/astronomy/ephemeris";
import { calculateDivisionalChart, calculateDivisionalSignIndex } from "../lib/vedic/divisionalCalc";
import type { VedicPlanet } from "../lib/astronomy/vedic";
import { NavamsaCalculator } from "../lib/vedic/d9NavamsaEngine";

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean, detail: string): void {
  if (condition) { passed++; console.log(`[PASS] ${name}`); }
  else { failed++; console.error(`[FAIL] ${name}: ${detail}`); }
}
function expectThrow(name: string, run: () => unknown, messagePart: string): void {
  try { run(); check(name, false, "Expected invalid input to be rejected."); }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    check(name, message.includes(messagePart), message);
  }
}

console.log("Vedic safety and regression checks");

// D30's odd-sign 25°–30° Venus segment maps to Libra; even-sign mapping is Scorpio.
const oddSigns = [0,  2, 4, 6, 8, 10];
const evenSigns = [1, 3, 5, 7, 9, 11];
const offsets = [25 - 1e-7, 25, 25 + 1e-7];
for (const signIndex of oddSigns) {
  const expected = [2, 6, 6];
  offsets.forEach((degree, index) => {
    const actual = calculateDivisionalSignIndex(signIndex * 30 + degree, "D30");
    check(`D30 odd sign ${signIndex} at ${degree.toFixed(7)}°`, actual === expected[index], `Expected ${expected[index]}, got ${actual}.`);
  });
}
for (const signIndex of evenSigns) {
  const expected = [9, 7, 7];
  offsets.forEach((degree, index) => {
    const actual = calculateDivisionalSignIndex(signIndex * 30 + degree, "D30");
    check(`D30 even sign ${signIndex} at ${degree.toFixed(7)}°`, actual === expected[index], `Expected ${expected[index]}, got ${actual}.`);
  });
}

// The application does not select one universal dignity scheme for lunar nodes.
for (const signIndex of Array.from({ length: 12 }, (_, index) => index)) {
  for (const degree of [0, 15, 29.999]) {
    for (const node of ["Rahu", "Ketu", "NorthNode", "SouthNode"]) {
      const actual = evaluateDignity(node, signIndex, degree);
      check(`${node} dignity is convention-dependent: sign ${signIndex}, ${degree}°`, actual === "Convention-dependent", `Received ${actual}.`);
    }
  }
}

const navamsaCalculator = new NavamsaCalculator();
for (const signIndex of Array.from({ length: 12 }, (_, index) => index)) {
  for (const node of ["Rahu", "Ketu", "NorthNode", "SouthNode"]) {
    const actual = navamsaCalculator.evaluateD9Dignity(node, signIndex);
    check(
      `D9 ${node} dignity is convention-dependent in sign ${signIndex}`,
      actual === "Convention-dependent",
      `Received ${actual}.`
    );
  }
}


const nodePlanets = (["Rahu", "Ketu", "NorthNode", "SouthNode"] as const).map((name, index) => ({
  id: name,
  name,
  sanskritName: name,
  symbol: index % 2 === 0 ? "☊" : "☋",
  siderealLongitude: 30 + index,
  rasiIndex: 1,
  rasiName: "Taurus",
  rasiSanskrit: "Vrishabha",
  rasiDegree: 1,
  rasiDegreeFormatted: "1° Taurus",
  house: 1,
  nakshatraIndex: 0,
  nakshatraName: "Ashwini",
  nakshatraLord: "Ketu",
  nakshatraDeity: "Ashvins",
  pada: 1,
  navamsaRasiIndex: 0,
  navamsaRasiName: "Aries",
  dignity: "Convention-dependent" as const,
  isRetrograde: false
}) as VedicPlanet);
for (const divisionCode of ["D1", "D9", "D30", "D60"]) {
  const chart = calculateDivisionalChart(nodePlanets, 0, divisionCode);
  check(
    `${divisionCode} chart keeps nodal dignity convention-dependent`,
    chart.planets.every((planet) => planet.dignity === "Convention-dependent"),
    chart.planets.map((planet) => `${planet.name}: ${planet.dignity}`).join(", ")
  );
}
const navamsaRahu = navamsaCalculator.calculateNavamsa(40, "Rahu");
const navamsaKetu = navamsaCalculator.calculateNavamsa(220, "Ketu");
check(
  "D9 positions and strength explanations disclose unselected node dignity",
  navamsaRahu.dignity === "Convention-dependent" &&
    navamsaKetu.dignity === "Convention-dependent" &&
    navamsaRahu.strength.factors.some((factor) => factor.includes("Node dignity not scored")) &&
    navamsaKetu.strength.factors.some((factor) => factor.includes("Node dignity not scored")),
  `Rahu=${navamsaRahu.dignity}; Ketu=${navamsaKetu.dignity}`
);

check(
  "Representative classical seven-planet dignity rules remain unchanged",
  evaluateDignity("Sun", 0, 0) === "Exalted" &&
  evaluateDignity("Jupiter", 3, 10) === "Exalted" &&
  evaluateDignity("Venus", 5, 10) === "Debilitated",
  "A representative Sun, Jupiter or Venus dignity changed unexpectedly."
);

function westernFixture(overrides: Record<string, unknown> = {}): WesternChartData {
  const base = {
    julianDay: 2451545,
    ascendant: { longitude: 120 },
    planets: [
      { id: "Sun", name: "Sun", longitude: 280, isRetrograde: false, symbol: "☉" },
      { id: "Moon", name: "Moon", longitude: 283, isRetrograde: false, symbol: "☽" }
    ]
  };
  return { ...base, ...overrides } as unknown as WesternChartData;
}
const birthDate = new Date("2000-01-01T00:00:00.000Z");
expectThrow(
  "Missing Moon is rejected instead of substituting the first planet",
  () => calculateVedicChart(westernFixture({ planets: [
    { id: "Sun", name: "Sun", longitude: 280, isRetrograde: false, symbol: "☉" }
  ] }), birthDate),
  "exactly one Moon"
);
expectThrow(
  "Duplicate Moon entries are rejected",
  () => calculateVedicChart(westernFixture({ planets: [
    { id: "Moon1", name: "Moon", longitude: 283, isRetrograde: false, symbol: "☽" },
    { id: "Moon2", name: "Moon", longitude: 284, isRetrograde: false, symbol: "☽" }
  ] }), birthDate),
  "exactly one Moon"
);
expectThrow(
  "Non-finite Moon longitude is rejected",
  () => calculateVedicChart(westernFixture({ planets: [
    { id: "Moon", name: "Moon", longitude: Number.NaN, isRetrograde: false, symbol: "☽" }
  ] }), birthDate),
  "non-finite longitude"
);
expectThrow(
  "Non-finite Ascendant longitude is rejected",
  () => calculateVedicChart(westernFixture({ ascendant: { longitude: Number.NaN } }), birthDate),
  "Ascendant longitude"
);
expectThrow(
  "Non-finite Julian Day is rejected",
  () => calculateVedicChart(westernFixture({ julianDay: Number.NaN }), birthDate),
  "Julian Day"
);
expectThrow(
  "Invalid birth date is rejected",
  () => calculateVedicChart(westernFixture(), new Date(Number.NaN)),
  "valid birth date"
);

console.log("--------------------------------------------------");
console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log("--------------------------------------------------");
if (failed > 0) process.exit(1);
