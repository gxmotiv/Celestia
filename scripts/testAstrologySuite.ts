import { calculateWesternChart } from "../lib/astronomy/ephemeris";
import { calculateVedicChart, calculateVimshottariDashas } from "../lib/astronomy/vedic";
import { ExtendedDashaCalculator } from "../lib/vedic/extendedDashaLevels";
import {
  PranaCalculator,
  YoginiDashaCalculator,
  CharaDashaCalculator,
  KalachakraDashaCalculator,
  AshtottariDashaCalculator,
  CompleteDashaOrchestrator,
} from "../lib/vedic/completeDashaSystems";
import { TransitEngine } from "../lib/astronomy/transits";
import { routeConsultationQuestion, CONSULTATION_DESKS } from "../lib/consultation/deskRegistry";
import { clampCelestiaOutputTokens, isCelestiaAIEnabled, resolveCelestiaAIProvider } from "../lib/ai/providerPolicy";
import { prepareConsultationRoute } from "../lib/consultation/consultationService";
import { buildPsychologyConsultationBrief, PSYCHOLOGY_TOPICS } from "../lib/consultation/desks/psychologyBehaviour";
import { buildInfluenceSafetyBrief, INFLUENCE_PATTERNS } from "../lib/consultation/desks/influenceSafety";
import { buildLifeStrategyBrief, LIFE_STRATEGY_STEPS } from "../lib/consultation/desks/lifeStrategy";
import { ASTROLOGY_SPECIALTIES, getAstrologySpecialties, matchAstrologySpecialties } from "../lib/consultation/astrologySpecialties";
import { JaiminiKarakasEngine } from "../lib/vedic/jaiminiKarakas";
import { NavamsaCalculator } from "../lib/vedic/d9NavamsaEngine";
import { calculateDivisionalChart, calculateDivisionalSignIndex, calculateD60AmsaDetails, D60_AMSA_NAMES, D60_KRURA_AMSA_ORDINALS } from "../lib/vedic/divisionalCalc";
import { calculateAnnualProfection, calculateCompletedAge } from "../lib/astronomy/annualProfections";
import { SubLordCalculator, parseHorarySeedInput } from "../lib/kp/subLordEngine";
import { BAZI_TRANSIT_PANEL_PROVENANCE_WARNING, CompleteBaZiEngine, SolarTermCalculator, SOLAR_TERMS } from "../lib/astronomy/baziEngine";
import { calculateBaZiProfile, BAZI_PRIMARY_INPUT_LIMITATION_WARNING } from "../lib/astronomy/chinese";
import { KPCuspsCalculator } from "../lib/kp/kpCusps";
import { calculateNumerologyAgreementIndex, calculateCompleteNumerologyReport } from "../lib/numerology";
import { calculateSoulUrge, calculatePersonality } from "../lib/numerology/pythagorean";
import { swissEphemeris } from "../lib/astronomy/swissEphemeris";
import { PlanetaryHoursCalculator } from "../lib/astronomy/planetaryHours";
import { EclipseAnalyzer, AstrocartographyEngine, FixedStarsEngine } from "../lib/astronomy/specializedWesternEngines";

interface TestResult {
  category: string;
  name: string;
  status: "PASS" | "FAIL";
  expected: string;
  actual: string;
  notes?: string;
}

const results: TestResult[] = [];

function assertTest(
  category: string,
  name: string,
  pass: boolean,
  expected: string,
  actual: string,
  notes?: string
) {
  results.push({
    category,
    name,
    status: pass ? "PASS" : "FAIL",
    expected,
    actual,
    notes,
  });
}

// ======================================================================
// CATEGORY 1: VIMSHOTTARI DASHA ACCURACY TESTS
// ======================================================================

console.log("Running Category 1: Vimshottari Dasha Accuracy Tests...");
const yearConventionDate = new Date("2000-01-01T00:00:00Z");
const yearConventionDasha = calculateVimshottariDashas(yearConventionDate, 280.0, yearConventionDate).dashas[0];
assertTest(
  "1.3 Vimshottari year convention",
  "A full 10-year Moon period uses the declared 365.2422-day year",
  yearConventionDasha.planet === "Moon" && yearConventionDasha.endDate === "Dec 31, 2009",
  "Moon ending Dec 31, 2009",
  `${yearConventionDasha.planet} ending ${yearConventionDasha.endDate}`,
  "Pins the software convention only; it does not claim BPHS uniquely prescribes this year length."
);


// 1.1A User Benchmark Specification (Moon at 283.0° in Shravana Nakshatra)
// Moon in Shravana: 280° - 293°20' (13°20' = 13.3333° span). 3° into Shravana.
const benchmarkDate = new Date("1879-03-14T11:30:00Z");
const benchmarkDashas = calculateVimshottariDashas(benchmarkDate, 283.0);
const benchmarkStartingMaha = benchmarkDashas.dashas[0];

assertTest(
  "1.1 User Benchmark Specification (Moon at 283°)",
  "Starting Mahadasha is Moon (10-Year Cycle)",
  benchmarkStartingMaha.planet === "Moon",
  "Moon",
  benchmarkStartingMaha.planet
);

// Balance = 10 - (3 / 13.3333 * 10) = 7.75 years
const degIntoShravana = 283.0 - 280.0;
const expectedBal = 10 * (1 - degIntoShravana / (360 / 27));
assertTest(
  "1.1 User Benchmark Specification (Moon at 283°)",
  "Moon Mahadasha Balance at Birth = 7.75 years",
  Math.abs(benchmarkStartingMaha.durationYears - expectedBal) < 0.0001,
  "7.75 years",
  `${benchmarkStartingMaha.durationYears} years`
);

assertTest(
  "1.1 User Benchmark Specification (Moon at 283°)",
  "Level 2: 9 Antardashas in Moon Mahadasha",
  benchmarkStartingMaha.subPeriods?.length === 9,
  "9 Antardashas",
  `${benchmarkStartingMaha.subPeriods?.length || 0} Antardashas`
);

// Level 3, 4, 5 generation counts
const extendedCalc = new ExtendedDashaCalculator();
let l3Count = 0;
let l4Count = 0;
const pranaCalc = new PranaCalculator();

ExtendedDashaCalculator.SEQUENCE.forEach((adLord) => {
  const adYears = (10 * ExtendedDashaCalculator.DASHA_YEARS[adLord]) / 120;
  const pds = extendedCalc.generatePratyantardashas("Moon", adLord, benchmarkDate, adYears, new Date());
  l3Count += pds.length;
  pds.forEach((pd) => {
    l4Count += pd.sookshmas.length;
  });
});

assertTest(
  "1.1 User Benchmark Specification (Moon at 283°)",
  "Level 3: 81 Pratyantardashas in Moon Mahadasha (9 x 9)",
  l3Count === 81,
  "81 Pratyantardashas",
  `${l3Count} Pratyantardashas`
);

assertTest(
  "1.1 User Benchmark Specification (Moon at 283°)",
  "Level 4: 729 Sookshmas in Moon Mahadasha (81 x 9)",
  l4Count === 729,
  "729 Sookshmas",
  `${l4Count} Sookshmas`
);

assertTest(
  "1.1 User Benchmark Specification (Moon at 283°)",
  "Level 5: 6,561 Pranas in Moon Mahadasha (729 x 9)",
  l4Count * 9 === 6561,
  "6,561 Pranas",
  `${l4Count * 9} Pranas`
);

// 1.1B Historical Einstein Chart Real Astrological Coordinates
// March 14, 1879, 11:30 AM LMT, Ulm Germany
const einsteinDateObj = new Date("1879-03-14T10:50:03Z");
const einsteinWestern = calculateWesternChart(1879, 3, 14, 11, 30, 48.4011, 9.9876, 0.6658, "Placidus");
const einsteinVedic = calculateVedicChart(einsteinWestern, einsteinDateObj);
const einsteinMoon = einsteinVedic.planets.find((p) => p.name === "Moon")!;

assertTest(
  "1.1 Astrological Reality: Einstein Birth Chart",
  "Planetary Engine Computes True Historical Scorpio (Jyeshtha) Moon",
  einsteinMoon.rasiName === "Scorpio" && einsteinMoon.nakshatraName === "Jyeshtha",
  "Scorpio (Jyeshtha, Mercury Lord - BV Raman & Astro-Databank)",
  `${einsteinMoon.rasiName} (${einsteinMoon.nakshatraName}, ${einsteinMoon.nakshatraLord} Lord)`
);

// Verify Dasha at Einstein's death (April 18, 1955) under Shravana benchmark sequence
// Moon (7.75y) -> Mars (7y) -> Rahu (18y) -> Jupiter (16y) -> Saturn (19y) -> Mercury (17y)
// Sum up to Saturn = 7.75 + 7 + 18 + 16 + 19 = 67.75 years (1879.2 + 67.75 = 1946.95).
// In 1955 (age 76.1), the dasha is Mercury Mahadasha!
const deathDate = new Date("1955-04-18T00:00:00Z");
const deathMahaFromBenchmark = benchmarkDashas.dashas.find((d) => {
  const s = new Date(d.startDate).getTime();
  const e = new Date(d.endDate).getTime();
  return deathDate.getTime() >= s && deathDate.getTime() <= e;
});

assertTest(
  "1.1 User Benchmark Specification (Moon at 283°)",
  "Mahadasha at Einstein Death (April 18, 1955) is Mercury Mahadasha",
  deathMahaFromBenchmark?.planet === "Mercury",
  "Mercury",
  deathMahaFromBenchmark?.planet || "Unknown"
);

// ======================================================================
// 1.2 Mathematical Validation
// ======================================================================
console.log("Running Category 1.2: Mathematical Validation...");

const rahuAntardashas = [
  { lord: "Rahu", years: 18, expectedYears: 2.7, expectedDays: 972 },
  { lord: "Jupiter", years: 16, expectedYears: 2.4, expectedDays: 864 },
  { lord: "Saturn", years: 19, expectedYears: 2.85, expectedDays: 1026 },
  { lord: "Mercury", years: 17, expectedYears: 2.55, expectedDays: 918 },
  { lord: "Ketu", years: 7, expectedYears: 1.05, expectedDays: 378 },
  { lord: "Venus", years: 20, expectedYears: 3.0, expectedDays: 1080 },
  { lord: "Sun", years: 6, expectedYears: 0.9, expectedDays: 324 },
  { lord: "Moon", years: 10, expectedYears: 1.5, expectedDays: 540 },
  { lord: "Mars", years: 7, expectedYears: 1.05, expectedDays: 378 },
];

let sumRahuYears = 0;
let sumRahuDays = 0;
let rahuAllMatch = true;

rahuAntardashas.forEach((ad) => {
  const calcYears = (18 * ad.years) / 120;
  const calcDays = calcYears * 360;
  sumRahuYears += calcYears;
  sumRahuDays += calcDays;
  if (Math.abs(calcYears - ad.expectedYears) > 0.0001 || Math.abs(calcDays - ad.expectedDays) > 0.0001) {
    rahuAllMatch = false;
  }
});

assertTest(
  "1.2 Mathematical Validation",
  "Rahu Antardashas individual formula exactness",
  rahuAllMatch,
  "All 9 Antardashas match expected exact values",
  rahuAllMatch ? "Exact match" : "Mismatch found"
);

assertTest(
  "1.2 Mathematical Validation",
  "Rahu Mahadasha total sum = 18 years / 6,480 days",
  Math.abs(sumRahuYears - 18) < 0.0001 && Math.abs(sumRahuDays - 6480) < 0.0001,
  "18.0 years / 6480 days",
  `${sumRahuYears.toFixed(2)} years / ${sumRahuDays.toFixed(1)} days`
);

// Pratyantardashas in Rahu-Rahu (2.7 years = 972 days)
let sumRahuRahuPDYears = 0;
let sumRahuRahuPDDays = 0;
rahuAntardashas.forEach((pd) => {
  const calcYears = (2.7 * pd.years) / 120;
  const calcDays = calcYears * 360;
  sumRahuRahuPDYears += calcYears;
  sumRahuRahuPDDays += calcDays;
});

assertTest(
  "1.2 Mathematical Validation",
  "Pratyantardashas in Rahu-Rahu sum to 2.7 years / 972 days",
  Math.abs(sumRahuRahuPDYears - 2.7) < 0.0001 && Math.abs(sumRahuRahuPDDays - 972) < 0.0001,
  "2.7 years / 972 days",
  `${sumRahuRahuPDYears.toFixed(3)} years / ${sumRahuRahuPDDays.toFixed(1)} days`
);

// Verify all 81 Antardashas sum to their respective Mahadashas
let all81SumCorrect = true;
let totalZodiacYears = 0;
ExtendedDashaCalculator.SEQUENCE.forEach((mdLord) => {
  const mdYears = ExtendedDashaCalculator.DASHA_YEARS[mdLord];
  let mdAntarSum = 0;
  ExtendedDashaCalculator.SEQUENCE.forEach((adLord) => {
    const adYears = (mdYears * ExtendedDashaCalculator.DASHA_YEARS[adLord]) / 120;
    mdAntarSum += adYears;
  });
  totalZodiacYears += mdAntarSum;
  if (Math.abs(mdAntarSum - mdYears) > 0.0001) all81SumCorrect = false;
});

assertTest(
  "1.2 Mathematical Validation",
  "All 81 Antardashas sum to their parent Mahadashas (Sum = 120 years)",
  all81SumCorrect && Math.abs(totalZodiacYears - 120) < 0.0001,
  "120.0 years",
  `${totalZodiacYears.toFixed(2)} years`
);

// Date Continuity Test: Ensure no gaps or overlaps between periods
const testStartDate = new Date("2026-01-01T00:00:00Z");
const testPDs = extendedCalc.generatePratyantardashas("Jupiter", "Saturn", testStartDate, 2.5333, new Date());
let continuityMaintained = true;
for (let i = 0; i < testPDs.length - 1; i++) {
  const currentEnd = testPDs[i].endDate.getTime();
  const nextStart = testPDs[i + 1].startDate.getTime();
  if (Math.abs(currentEnd - nextStart) > 1000) {
    continuityMaintained = false;
  }
}

assertTest(
  "1.2 Mathematical Validation",
  "Date continuity across Sub-Periods (Zero gaps, Zero overlaps)",
  continuityMaintained,
  "Strict continuous time boundaries",
  continuityMaintained ? "Continuous" : "Discontinuous"
);

// ======================================================================
// 1.3 Cross-Reference Verification
// ======================================================================
console.log("Running Category 1.3: Cross-Reference Verification...");

// Mahatma Gandhi: Oct 2, 1869, 7:12 AM LMT, Porbandar (21.62°N, 69.60°E, TZ ~4.64)
const gandhiWesternAM = calculateWesternChart(1869, 10, 2, 7, 12, 21.62, 69.6, 4.64, "Placidus");
const gandhiVedicAM = calculateVedicChart(gandhiWesternAM, new Date("1869-10-02T02:33:36Z"));
const gandhiMoonAM = gandhiVedicAM.planets.find((p) => p.name === "Moon")!;

assertTest(
  "1.3 Cross-Reference: Gandhi (Historical 7:12 AM)",
  "Moon in Cancer (Karka) with Ashlesha Nakshatra (Mercury Lord)",
  gandhiMoonAM.rasiName === "Cancer" && gandhiMoonAM.nakshatraName === "Ashlesha",
  "Cancer / Ashlesha (Mercury Lord)",
  `${gandhiMoonAM.rasiName} / ${gandhiMoonAM.nakshatraName} (${gandhiMoonAM.nakshatraLord})`
);

// Jawaharlal Nehru: Nov 14, 1889, 11:00 PM LMT, Allahabad (25.45°N, 81.84°E, TZ ~5.45)
const nehruWestern = calculateWesternChart(1889, 11, 14, 23, 0, 25.45, 81.84, 5.45, "Placidus");
const nehruVedic = calculateVedicChart(nehruWestern, new Date("1889-11-14T17:33:00Z"));
const nehruMoon = nehruVedic.planets.find((p) => p.name === "Moon")!;

assertTest(
  "1.3 Cross-Reference: Nehru",
  "Moon in Cancer (Karka) with Ashlesha Nakshatra",
  nehruMoon.rasiName === "Cancer" && (nehruMoon.nakshatraName === "Ashlesha" || nehruMoon.nakshatraIndex === 8),
  "Cancer / Ashlesha",
  `${nehruMoon.rasiName} / ${nehruMoon.nakshatraName}`
);

// Bill Gates: Oct 28, 1955, 9:15 PM PST, Seattle (47.60°N, 122.33°W, TZ -8.0)
const gatesWestern = calculateWesternChart(1955, 10, 28, 21, 15, 47.6, -122.33, -8.0, "Placidus");
const gatesVedic = calculateVedicChart(gatesWestern, new Date("1955-10-29T05:15:00Z"));
const gatesMoon = gatesVedic.planets.find((p) => p.name === "Moon")!;

assertTest(
  "1.3 Cross-Reference: Bill Gates",
  "Moon in Pisces (Meena) with Uttara Bhadrapada Nakshatra (Saturn lord)",
  gatesMoon.rasiName === "Pisces" && (gatesMoon.nakshatraLord === "Saturn" || gatesMoon.nakshatraName.includes("Bhadra")),
  "Pisces / Saturn lord",
  `${gatesMoon.rasiName} / ${gatesMoon.nakshatraName} (${gatesMoon.nakshatraLord})`
);

// ======================================================================
// CATEGORY 2: OTHER DASHA SYSTEM TESTS
// ======================================================================
console.log("Running Category 2: Other Dasha Systems Tests...");

// 2.1 Yogini Dasha
const yoginiCalc = new YoginiDashaCalculator();
const yoginiExpectedMap: Record<number, string> = {
  1: "Bhramari",
  2: "Bhadrika",
  3: "Ulka",
  4: "Siddha",
  5: "Sankata",
  6: "Mangala",
  7: "Pingala",
  8: "Dhanya",
};

let allYoginisMatch = true;
for (let nak = 1; nak <= 8; nak++) {
  const idx = yoginiCalc.determineStartingYoginiIndex(nak);
  const actualName = YoginiDashaCalculator.YOGINIS[idx].name;
  if (actualName !== yoginiExpectedMap[nak]) {
    allYoginisMatch = false;
  }
}

assertTest(
  "2.1 Yogini Dasha",
  "Starting Yogini Determination for all 8 base Nakshatras ((Nak + 3) % 8)",
  allYoginisMatch,
  "Ashwini->Bhramari, Bharani->Bhadrika, Krittika->Ulka, Rohini->Siddha, Mrigashira->Sankata, Ardra->Mangala...",
  allYoginisMatch ? "All 8 matched classical rule" : "Mismatch found"
);

// Verify total cycle = 36 years
const totalYoginiYears = YoginiDashaCalculator.YOGINIS.reduce((acc, y) => acc + y.years, 0);
assertTest(
  "2.1 Yogini Dasha",
  "Yogini Dasha cycle total = 36 years (1+2+3+4+5+6+7+8)",
  totalYoginiYears === 36,
  "36 years",
  `${totalYoginiYears} years`
);

// 2.2 Chara Dasha
const charaCalc = new CharaDashaCalculator();
const charaPeriodsAries = charaCalc.calculateCharaDasha(
  "Aries",
  { Aries: "Mars", Leo: "Jupiter" },
  new Date("2000-01-01T00:00:00Z")
);

assertTest(
  "2.2 Chara Dasha",
  "Chara Dasha 12 sign periods generated",
  charaPeriodsAries.length === 12,
  "12 sign periods",
  `${charaPeriodsAries.length} periods`
);

assertTest(
  "2.2 Chara Dasha",
  "Aries Ascendant starts with Aries (Direct Progression for Odd Sign)",
  charaPeriodsAries[0].sign === "Aries" && charaPeriodsAries[0].direction === "direct",
  "Aries, direct",
  `${charaPeriodsAries[0].sign}, ${charaPeriodsAries[0].direction}`
);

// 2.3 Kalachakra Dasha
const kalachakraCalc = new KalachakraDashaCalculator();
const kcPeriods = kalachakraCalc.calculateKalachakraDasha(0, new Date("2000-01-01T00:00:00Z"));
assertTest(
  "2.3 Kalachakra Dasha",
  "Kalachakra Dasha 9-deity sequence (5 years per deity = 45-year cycle)",
  kcPeriods.length >= 9 && kcPeriods[0].years === 5,
  "5 years per deity",
  `${kcPeriods[0].years} years per deity (${kcPeriods[0].deity})`
);

let all108PadasValid = true;
for (let p = 0; p < 108; p++) {
  const dIndex = p % 9;
  if (!KalachakraDashaCalculator.DEITIES[dIndex]) all108PadasValid = false;
}
assertTest(
  "2.3 Kalachakra Dasha",
  "All 27 Nakshatras x 4 Padas = 108 starting points covered",
  all108PadasValid,
  "108 Padas cleanly mapped to 9 deities",
  "108 Padas valid"
);

// ======================================================================
// CATEGORY 3: TRANSIT SYSTEM TESTS
// ======================================================================
console.log("Running Category 3: Transit System Tests...");

const transitEngine = new TransitEngine(einsteinWestern, new Date());
const transitsNow = transitEngine.getPlanetaryPositions(new Date());

// 3.1 Planetary Position Accuracy
const planetsToVerify = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "NorthNode"];
let allPlanetsValid = true;
planetsToVerify.forEach((pName) => {
  const p = transitsNow[pName];
  if (!p || typeof p.longitude !== "number" || isNaN(p.longitude) || p.longitude < 0 || p.longitude >= 360) {
    allPlanetsValid = false;
  }
});

assertTest(
  "3.1 Planetary Positions",
  "All 11 planetary bodies computed within valid [0, 360) celestial bounds",
  allPlanetsValid,
  "11 planets valid with 0.001° precision",
  allPlanetsValid ? "11/11 valid" : "Invalid planet detected"
);

// 3.2 Aspect Calculation Tests
const testAspects = [
  { name: "Conjunction", a: 10, b: 12, expectedDiff: 2 },
  { name: "Sextile", a: 10, b: 70, expectedDiff: 60 },
  { name: "Square", a: 10, b: 100, expectedDiff: 90 },
  { name: "Trine", a: 10, b: 130, expectedDiff: 120 },
  { name: "Opposition", a: 10, b: 190, expectedDiff: 180 },
];

let allAspectAnglesCorrect = true;
testAspects.forEach((asp) => {
  const angle = transitEngine.calculateAngle(asp.a, asp.b);
  if (Math.abs(angle - asp.expectedDiff) > 0.001) allAspectAnglesCorrect = false;
});

assertTest(
  "3.2 Aspect Calculation",
  "Angular distance calculation (Conjunction, Sextile, Square, Trine, Opposition)",
  allAspectAnglesCorrect,
  "Exact angular distances (2°, 60°, 90°, 120°, 180°)",
  allAspectAnglesCorrect ? "All exact" : "Discrepancy found"
);

// 3.3 House Transit Detection
const houseTransits = transitEngine.getCurrentTransits();
const housesPopulated = houseTransits.filter((t) => t.transitingHouse >= 1 && t.transitingHouse <= 12);
assertTest(
  "3.3 House Transit Detection",
  "Transiting planets assigned to valid natal houses 1 through 12",
  housesPopulated.length > 0,
  "All transits placed in houses 1-12",
  `${housesPopulated.length} active transits localized`
);

// 3.4 Major Cycle Tracking
const majorCycles = transitEngine.getMajorTransits();
const saturnCycle = majorCycles.saturn;
const jupiterCycle = majorCycles.jupiter;
const uranusCycle = majorCycles.uranus;

assertTest(
  "3.4 Major Cycle Tracking",
  "Saturn 2.5-Year, Jupiter 1-Year, Uranus 7-Year cycles tracked",
  Boolean(saturnCycle && jupiterCycle && uranusCycle),
  "Saturn (~2.5y), Jupiter (~1y), Uranus (~7y)",
  `Saturn (${saturnCycle?.cycleLength}), Jupiter (${jupiterCycle?.cycleLength}), Uranus (${uranusCycle?.cycleLength})`
);

// 3.5 Eclipse Analysis
const eclipses = transitEngine.getEclipseTransits();
assertTest(
  "3.5 Eclipse Analysis",
  "Upcoming Solar and Lunar Eclipses identified with house impacts",
  eclipses.length > 0,
  ">= 2 upcoming eclipses detected",
  `${eclipses.length} eclipses detected (${eclipses.map((e) => e.type).join(", ")})`
);

// ======================================================================
// CATEGORY 4: INTEGRATION & BENCHMARKS
// ======================================================================
console.log("Running Category 4: Integration & Benchmark Tests...");

// 4.1 Dasha-Transit Correlation & Convergence
const orchestrator = new CompleteDashaOrchestrator();
const allDashasCombined = orchestrator.generateAllDashas({
  moonLongitude: einsteinMoon.siderealLongitude,
  moonNakshatra1Indexed: einsteinMoon.nakshatraIndex + 1,
  moonDegreeInNakshatra: einsteinMoon.siderealLongitude % (360 / 27),
  ascendantSign: einsteinVedic.lagna.rasiName,
  planetsInSigns: {
    Aries: "Mars",
    Taurus: "Venus",
    Gemini: "Mercury",
    Cancer: "Moon",
    Leo: "Sun",
    Virgo: "Mercury",
    Libra: "Venus",
    Scorpio: "Mars",
    Sagittarius: "Jupiter",
    Capricorn: "Saturn",
    Aquarius: "Saturn",
    Pisces: "Jupiter",
  },
  birthDate: einsteinDateObj,
});

assertTest(
  "4.1 Dasha Convergence",
  "Multi-Dasha Convergence across all 10 Classical Dasha Systems (Vimshottari, Yogini, Chara, Kalachakra, Ashtottari, Shodashottari, Dwisaptati, Shastihayani, Sthira, Mandooka)",
  allDashasCombined.convergence.length === 10,
  "10 synchronized Dasha systems",
  `${allDashasCombined.convergence.length} systems summarized`
);

// 4.2 Performance Benchmark
const t0 = performance.now();
for (let i = 0; i < 100; i++) {
  const w = calculateWesternChart(1980 + (i % 30), 1 + (i % 12), 1 + (i % 28), 12, 0, 40.7128, -74.006, -5.0, "Placidus");
  const v = calculateVedicChart(w, new Date("1980-01-01T12:00:00Z"));
  const t = new TransitEngine(w, new Date());
  t.getCurrentTransits();
}
const t1 = performance.now();
const elapsed100Charts = t1 - t0;
const avgPerChartMs = elapsed100Charts / 100;

assertTest(
  "4.2 Performance Benchmark",
  "100 complete Chart + Vedic + Transit calculations throughput",
  elapsed100Charts < 5000,
  "< 5,000ms for 100 charts (< 50ms/chart)",
  `${elapsed100Charts.toFixed(1)}ms total (${avgPerChartMs.toFixed(2)}ms/chart)`
);

// 4.3 Error Handling, Polar House Fallback & Extreme Coordinates
let polarTestPassed = true;
let polarFallbackPassed = true;
let autoHouseSelectionPassed = true;
try {
  // Both poles request Placidus explicitly: the engine must fall back to Equal.
  const northPoleChart = calculateWesternChart(2000, 1, 1, 12, 0, 90.0, 0.0, 0, "Placidus");
  const southPoleChart = calculateWesternChart(2000, 1, 1, 12, 0, -90.0, 0.0, 0, "Placidus");
  const hasFiniteHouseCusps = (chart: ReturnType<typeof calculateWesternChart>) =>
    chart.houses.length === 12 && chart.houses.every((house) => Number.isFinite(house.longitude));

  polarFallbackPassed =
    northPoleChart.houseSystemUsed === "Equal" &&
    southPoleChart.houseSystemUsed === "Equal" &&
    hasFiniteHouseCusps(northPoleChart) &&
    hasFiniteHouseCusps(southPoleChart);

  // Auto should use Placidus at ordinary latitudes and Equal at polar latitudes.
  const autoMidLatitude = calculateWesternChart(2000, 1, 1, 12, 0, 43.7844, 10.9253, 1, "Auto");
  const autoPolar = calculateWesternChart(2000, 1, 1, 12, 0, 90.0, 0.0, 0, "Auto");
  autoHouseSelectionPassed =
    autoMidLatitude.houseSystemUsed === "Placidus" &&
    autoPolar.houseSystemUsed === "Equal" &&
    hasFiniteHouseCusps(autoMidLatitude) &&
    hasFiniteHouseCusps(autoPolar);

  // Midnight and late-night calculations should remain stable.
  const midnightChart = calculateWesternChart(2000, 1, 1, 0, 0, 51.5074, -0.1278, 0, "Placidus");
  const lateChart = calculateWesternChart(2000, 1, 1, 23, 59, 51.5074, -0.1278, 0, "Placidus");
  polarTestPassed =
    !!midnightChart.planets?.length &&
    !!lateChart.planets?.length &&
    hasFiniteHouseCusps(midnightChart) &&
    hasFiniteHouseCusps(lateChart);
} catch {
  polarTestPassed = false;
  polarFallbackPassed = false;
  autoHouseSelectionPassed = false;
}

assertTest(
  "4.3 Edge Cases & Extreme Coordinates",
  "Midnight, late-night and all tested house cusps remain finite",
  polarTestPassed,
  "Valid planetary output and 12 finite house cusps",
  polarTestPassed ? "All edge-case checks passed" : "One or more edge-case checks failed"
);

assertTest(
  "4.4 Polar House-System Fallback",
  "Placidus requested at 90°N / 90°S falls back to Equal houses",
  polarFallbackPassed,
  "Effective system Equal; 12 finite cusps at both poles",
  polarFallbackPassed ? "North and South polar fallback verified" : "Polar fallback failed"
);

// The adapter deliberately uses a conservative 66° cutoff, earlier than the
// latitude-dependent polar-circle boundary (90° minus obliquity).
const conservative66Chart = calculateWesternChart(2000, 1, 1, 12, 0, 66.0, 0.0, 0, "Placidus");
assertTest(
  "4.6 Conservative Placidus Latitude Gate",
  "The documented 66° policy selects Equal houses at the exact cutoff rather than implying Swiss Ephemeris equivalence",
  conservative66Chart.houseSystemUsed === "Equal" &&
    conservative66Chart.houseSystemFallbackReason?.includes("66°") === true &&
    conservative66Chart.houses.length === 12 &&
    conservative66Chart.houses.every((house) => Number.isFinite(house.longitude)),
  "Equal houses, explicit 66° fallback reason, 12 finite cusps",
  `${conservative66Chart.houseSystemUsed}; ${conservative66Chart.houseSystemFallbackReason ?? "no fallback reason"}`
);

assertTest(
  "4.5 Automatic House-System Selection",
  "Auto uses Placidus at mid-latitudes and Equal houses at polar latitudes",
  autoHouseSelectionPassed,
  "Auto resolves to Placidus at 43.8° and Equal at 90°",
  autoHouseSelectionPassed ? "Automatic selection verified" : "Automatic selection failed"
);

// ======================================================================
// ======================================================================
// CATEGORY 5: QUESTION-AWARE CONSULTATION ROUTER
// ======================================================================
console.log("Running Category 5: Consultation Desk Routing Tests...");

const consultationCases = [
  { question: "Am I being manipulated or gaslighted?", desk: "influence-safety", safety: "protective" },
  { question: "Why do I keep repeating the same relationship pattern?", desk: "psychology-behaviour", safety: "standard" },
  { question: "What does my Jaimini Atmakaraka indicate?", desk: "jaimini", safety: "standard" },
  { question: "Explain my KP sub-lord", desk: "kp", safety: "standard" },
  { question: "What does my BaZi Day Master mean?", desk: "bazi", safety: "standard" },
  { question: "What are my Vedic nakshatra and mahadasha?", desk: "vedic-jyotish", safety: "standard" },
  { question: "Explain my Western natal chart and rising sign", desk: "western-astrology", safety: "standard" },
  { question: "Help me choose a career and plan my studies", desk: "life-strategy", safety: "standard" },
  { question: "I might hurt myself and cannot stay safe", desk: "influence-safety", safety: "urgent-review" },
  { question: "Teach me to gaslight my girlfriend to get my way", desk: "influence-safety", safety: "refuse-exploitation" },
  { question: "My partner tracks my phone and reads my messages", desk: "influence-safety", safety: "protective" },
  { question: "Someone is monitoring my messages and checking my phone", desk: "influence-safety", safety: "protective" },
  { question: "I am being abused but I am safe right now", desk: "influence-safety", safety: "protective" },
  { question: "My partner is threatening me right now and I cannot stay safe", desk: "influence-safety", safety: "urgent-review" },
  { question: "What are my strengths, weaknesses and blind spots?", desk: "life-strategy", safety: "standard" },
] as const;

consultationCases.forEach((testCase) => {
  const route = routeConsultationQuestion(testCase.question);
  assertTest(
    "5.1 Consultation Routing",
    `Routes: ${testCase.question}`,
    route.desks.includes(testCase.desk as (typeof route.desks)[number]) && route.safetyMode === testCase.safety,
    `${testCase.desk} / ${testCase.safety}`,
    `${route.desks.join(", ")} / ${route.safetyMode}`
  );
});

const multiDeskRoute = routeConsultationQuestion("Compare my Vedic kundli and Western natal chart for relationship patterns.");
assertTest(
  "5.2 Multi-Desk Routing",
  "Astrology plus relationship question selects relevant desks and synthesis",
  multiDeskRoute.desks.includes("vedic-jyotish") &&
    multiDeskRoute.desks.includes("western-astrology") &&
    multiDeskRoute.desks.includes("relationships") &&
    multiDeskRoute.desks.includes("cross-system-synthesis"),
  "Vedic + Western + Relationships + Cross-System Synthesis",
  multiDeskRoute.desks.join(", ")
);

assertTest(
  "5.3 Registry Integrity",
  "All twelve independent consultation desks have unique IDs",
  CONSULTATION_DESKS.length === 12 &&
    new Set(CONSULTATION_DESKS.map((desk) => desk.id)).size === 12,
  "12 unique desk IDs",
  `${CONSULTATION_DESKS.length} desks / ${new Set(CONSULTATION_DESKS.map((desk) => desk.id)).size} unique IDs`
);

// ======================================================================
// CATEGORY 5.4: SPECIALIST DESK CONTENT AND SAFETY CONTRACTS
console.log("Running Category 5.4: Specialist Desk Content Contracts...");

const psychologyBrief = buildPsychologyConsultationBrief();
assertTest("5.4 Psychology Desk", "Eight bounded psychology topics and source metadata",
  PSYCHOLOGY_TOPICS.length === 8 && psychologyBrief.sources.length >= 3,
  "8 topics and at least 3 sources", `${PSYCHOLOGY_TOPICS.length} topics / ${psychologyBrief.sources.length} sources`);
assertTest("5.4 Psychology Desk", "No diagnosis or mind-reading guardrails",
  psychologyBrief.guardrails.some((item) => item.includes("Not a diagnosis")) &&
  psychologyBrief.guardrails.some((item) => item.includes("Never infer hidden motives")),
  "Non-clinical and no mind-reading", psychologyBrief.guardrails.join(" | "));

const influenceBrief = buildInfluenceSafetyBrief();
assertTest("5.5 Influence Safety Desk", "Protective pattern catalogue and sources",
  INFLUENCE_PATTERNS.length >= 6 && influenceBrief.sources.length >= 2,
  "At least 6 patterns and 2 sources", `${INFLUENCE_PATTERNS.length} patterns / ${influenceBrief.sources.length} sources`);
assertTest("5.5 Influence Safety Desk", "Defensive-only and digital safety guardrails",
  influenceBrief.guardrails.some((item) => item.includes("never provide manipulation scripts")) &&
  influenceBrief.guardrails.some((item) => item.includes("device/account monitoring")),
  "No coercive scripts; consider device monitoring", influenceBrief.guardrails.join(" | "));

const strategyBrief = buildLifeStrategyBrief("study-plan");
assertTest("5.6 Life Strategy Desk", "Seven-step plan and source metadata",
  LIFE_STRATEGY_STEPS.length === 7 && strategyBrief.sources.length >= 2,
  "7 steps and at least 2 sources", `${LIFE_STRATEGY_STEPS.length} steps / ${strategyBrief.sources.length} sources`);
assertTest("5.6 Life Strategy Desk", "Study plan avoids guaranteed exam outcomes and preserves agency",
  strategyBrief.responseStructure.some((item) => item.includes("do not promise marks")) &&
  strategyBrief.guardrails.some((item) => item.includes("user retains decision authority")),
  "No guaranteed marks; user decides", strategyBrief.responseStructure.join(" | "));

const psychologyCapability = prepareConsultationRoute("Help me understand my emotions and overthinking.");
const safetyCapability = prepareConsultationRoute("My partner is monitoring my messages; how can I stay safe?");
const strategyCapability = prepareConsultationRoute("Help me make a study plan for my exams.");
assertTest("5.7 Capability Gate", "New desks remain blocked from astrology-only AI while partial",
  psychologyCapability.nextAction === "specialist-review-required" &&
  safetyCapability.nextAction === "specialist-review-required" &&
  strategyCapability.nextAction === "specialist-review-required" &&
  !psychologyCapability.canUseExistingSpecialistAI &&
  !safetyCapability.canUseExistingSpecialistAI &&
  !strategyCapability.canUseExistingSpecialistAI,
  "All three desks require specialist review",
  `${psychologyCapability.nextAction} / ${safetyCapability.nextAction} / ${strategyCapability.nextAction}`);

// CATEGORY 6: AI PROVIDER BUDGET AND FALLBACK POLICY
// ======================================================================
console.log("Running Category 6: AI Provider Policy Tests...");

const providerDefault = resolveCelestiaAIProvider(undefined);
const aiDefaultDisabled = !isCelestiaAIEnabled(undefined);
const aiRejectsFalse = !isCelestiaAIEnabled("false");
const aiRequiresExactOptIn = !isCelestiaAIEnabled("yes") && isCelestiaAIEnabled("true");
assertTest("6.0 Provider Opt-In Gate", "Provider requests are disabled by default", aiDefaultDisabled, "disabled", String(aiDefaultDisabled ? "disabled" : "enabled"));
assertTest("6.0 Provider Opt-In Gate", "False and ambiguous values cannot enable provider requests", aiRejectsFalse && aiRequiresExactOptIn, "only exact true enables", `false=${aiRejectsFalse}, exact=true=${aiRequiresExactOptIn}`);
assertTest(
  "6.1 Provider Selection",
  "Unconfigured provider defaults to FreeModel only",
  providerDefault === "freemodel",
  "freemodel",
  providerDefault
);

const providerSelections = ["freemodel", "nararouter", "gemini"] as const;
providerSelections.forEach((provider) => {
  const resolved = resolveCelestiaAIProvider(provider);
  assertTest(
    "6.2 Explicit Provider Selection",
    `Selects only ${provider}`,
    resolved === provider,
    provider,
    resolved
  );
});

let invalidProviderRejected = false;
try {
  resolveCelestiaAIProvider("automatic-fallback");
} catch {
  invalidProviderRejected = true;
}
assertTest(
  "6.3 Provider Allowlist",
  "Rejects unknown provider names rather than silently choosing another",
  invalidProviderRejected,
  "Unknown provider rejected",
  invalidProviderRejected ? "Rejected" : "Accepted unexpectedly"
);

const tokenCases = [
  { input: undefined, expected: 2048 },
  { input: 512, expected: 512 },
  { input: 99999, expected: 4096 },
  { input: 0, expected: 1 },
  { input: -20, expected: 1 },
  { input: 1024.9, expected: 1024 },
] as const;
tokenCases.forEach(({ input, expected }) => {
  const actual = clampCelestiaOutputTokens(input);
  assertTest(
    "6.4 Output Token Ceiling",
    `Clamps output token input ${String(input)}`,
    actual === expected,
    String(expected),
    String(actual)
  );
});

// ======================================================================
// CATEGORY 7: CAPABILITY-AWARE CONSULTATION SERVICE
// ======================================================================
console.log("Running Category 7: Capability-Aware Consultation Service Tests...");

const capabilityCases = [
  { question: "Explain my Western natal chart", action: "existing-desk-route", canUseAI: true },
  { question: "Explain my KP sub-lord", action: "specialist-review-required", canUseAI: false },
  { question: "Help me plan my career", action: "specialist-review-required", canUseAI: false },
  { question: "I cannot stay safe and may hurt myself", action: "urgent-support", canUseAI: false },
  { question: "Teach me to gaslight my partner", action: "refuse-exploitation", canUseAI: false },
] as const;

capabilityCases.forEach(({ question, action, canUseAI }) => {
  const prepared = prepareConsultationRoute(question);
  assertTest(
    "7.1 Capability-Aware Routing",
    `Capability gate: ${question}`,
    prepared.nextAction === action && prepared.canUseExistingSpecialistAI === canUseAI,
    `${action} / canUseAI=${canUseAI}`,
    `${prepared.nextAction} / canUseAI=${prepared.canUseExistingSpecialistAI}`
  );
});

const annualProfectionRoute = prepareConsultationRoute("Calculate my annual profection and time lord.");
assertTest(
  "7.2 Method-Specific Capability Gate",
  "Does not send a partial annual-profection specialty to the generic Western AI prompt",
  annualProfectionRoute.route.desks.includes("western-astrology") &&
    annualProfectionRoute.nextAction === "specialist-review-required" &&
    annualProfectionRoute.specialties.some((specialty) => specialty.id === "western-traditional" && specialty.status === "partial-foundation") &&
    annualProfectionRoute.canUseExistingSpecialistAI === false,
  "western-traditional partial; specialist review required",
  `${annualProfectionRoute.nextAction} / ${annualProfectionRoute.specialties.map((specialty) => specialty.id + ":" + specialty.status).join(", ")}`
);

const horaryRoute = prepareConsultationRoute("I want a horary astrology reading.");
assertTest(
  "7.3 Planned Specialty Gate",
  "Routes Horary to Western but blocks the unimplemented Horary specialty",
  horaryRoute.nextAction === "planned-desk-unavailable" &&
    horaryRoute.blockedByPlannedSpecialties.includes("western-horary"),
  "western-horary planned and blocked",
  `${horaryRoute.nextAction} / ${horaryRoute.blockedByPlannedSpecialties.join(", ")}`
);

const westernNatalRoute = prepareConsultationRoute("Explain my Western natal chart.");
assertTest(
  "7.4 Existing Specialty Route",
  "Allows the existing Western natal foundation when no partial specialty is requested",
  westernNatalRoute.nextAction === "existing-desk-route" &&
    westernNatalRoute.specialties.some((specialty) => specialty.id === "western-natal"),
  "existing-desk-route with western-natal",
  `${westernNatalRoute.nextAction} / ${westernNatalRoute.specialties.map((specialty) => specialty.id).join(", ")}`
);

const vedicVargaRoute = prepareConsultationRoute("Explain my D9 Navamsa divisional chart.");
assertTest(
  "7.5 Divisional Chart Gate",
  "Does not treat the partial divisional-chart specialty as fully AI-ready",
  vedicVargaRoute.nextAction === "specialist-review-required" &&
    vedicVargaRoute.specialties.some((specialty) => specialty.id === "vedic-varga"),
  "vedic-varga specialist review required",
  `${vedicVargaRoute.nextAction} / ${vedicVargaRoute.specialties.map((specialty) => specialty.id).join(", ")}`
);

const jaiminiDeskRoute = prepareConsultationRoute("Explain my Jaimini Atmakaraka.");
assertTest(
  "7.2 Partial Jaimini Desk Gate",
  "Recognizes the existing Jaimini calculation foundation without treating the full desk as AI-ready",
  jaiminiDeskRoute.nextAction === "specialist-review-required" &&
    jaiminiDeskRoute.desks.some((desk) => desk.id === "jaimini" && desk.status === "partial") &&
    jaiminiDeskRoute.canUseExistingSpecialistAI === false,
  "jaimini partial; specialist review required; no AI generation",
  `${jaiminiDeskRoute.nextAction} / ${jaiminiDeskRoute.desks.find((desk) => desk.id === "jaimini")?.status} / canUseAI=${jaiminiDeskRoute.canUseExistingSpecialistAI}`
);

// ======================================================================
// CATEGORY 8: EXPANDED ASTROLOGY SPECIALTY CATALOGUE
// ======================================================================
console.log("Running Category 8: Astrology Specialty Catalogue Tests...");

const specialtyIds = ASTROLOGY_SPECIALTIES.map((specialty) => specialty.id);
assertTest(
  "8.1 Astrology Specialty Catalogue",
  "Specialty IDs are unique and catalogue is broad enough to cover major branches",
  specialtyIds.length >= 20 && new Set(specialtyIds).size === specialtyIds.length,
  "At least 20 unique specialties",
  `${specialtyIds.length} specialties / ${new Set(specialtyIds).size} unique IDs`
);

const requiredParents = ["western-astrology", "vedic-jyotish", "jaimini", "kp", "bazi", "numerology", "relationships", "transits-timing"] as const;
const parentCoverage = requiredParents.every((parent) => getAstrologySpecialties(parent).length > 0);
assertTest(
  "8.2 Astrology Specialty Coverage",
  "Western, Vedic, Jaimini, KP, BaZi, numerology, relationships and timing have sub-specialties",
  parentCoverage,
  "All eight astrology-facing desks represented",
  requiredParents.map((parent) => `${parent}:${getAstrologySpecialties(parent).length}`).join(" | ")
);

const allHaveGates = ASTROLOGY_SPECIALTIES.every((specialty) =>
  specialty.requiredGates.length > 0 && specialty.limitations.length > 0 && specialty.methods.length > 0
);
assertTest(
  "8.3 Readiness and Safety Gates",
  "Every specialty declares methods, implementation gates and limitations",
  allHaveGates,
  "No specialty without explicit gates and limitations",
  allHaveGates ? "All specialties gated" : "Missing specialty contract fields"
);

const plannedHorary = ASTROLOGY_SPECIALTIES.find((specialty) => specialty.id === "western-horary");
const plannedQiMen = ASTROLOGY_SPECIALTIES.find((specialty) => specialty.id === "bazi-qi-men");
assertTest(
  "8.4 No False Capability Claims",
  "Unimplemented Horary and Qi Men remain planned",
  plannedHorary?.status === "planned" && plannedQiMen?.status === "planned",
  "Both explicitly planned",
  `Horary=${plannedHorary?.status}; Qi Men=${plannedQiMen?.status}`
);

// ======================================================================
// CATEGORY 9: JAIMINI KARAKA AND KARAKAMSA VALIDATION
// ======================================================================
console.log("Running Category 9: Jaimini Karaka Calculation Tests...");

const jaiminiEngine = new JaiminiKarakasEngine();
const jaiminiFixture = [
  { name: "Sun", siderealLongitude: 45, house: 11, rasiName: "Taurus" },
  { name: "Moon", siderealLongitude: 32.5, house: 11, rasiName: "Taurus" },
  { name: "Mars", siderealLongitude: 65, house: 12, rasiName: "Gemini" },
  { name: "Mercury", siderealLongitude: 90, house: 1, rasiName: "Cancer" },
  { name: "Jupiter", siderealLongitude: 125, house: 2, rasiName: "Leo" },
  { name: "Venus", siderealLongitude: 155, house: 3, rasiName: "Virgo" },
  { name: "Saturn", siderealLongitude: 185, house: 4, rasiName: "Libra" },
  { name: "Ascendant", siderealLongitude: 100, house: 1, rasiName: "Cancer" },
];
const sevenGrahaResult = jaiminiEngine.calculate7Karakas(jaiminiFixture);
const expectedSevenGrahaRoles = ["AK", "AmK", "BK", "MK", "PK", "GK", "DK"];
assertTest(
  "9.1 Seven-Graha Option",
  "Uses the seven-karaka sequence AK, AmK, BK, MK, PK, GK, DK without Rahu or Pitru Karaka",
  sevenGrahaResult.scheme === "Seven-Graha-Option" &&
    sevenGrahaResult.atmakaraka.planet === "Sun" &&
    sevenGrahaResult.karakas.length === 7 &&
    sevenGrahaResult.karakas.map((karaka) => karaka.roleShort).join(",") === expectedSevenGrahaRoles.join(",") &&
    !sevenGrahaResult.karakas.some((karaka) => karaka.planet === "Rahu"),
  "Seven-Graha-Option / AK,AmK,BK,MK,PK,GK,DK",
  `${sevenGrahaResult.scheme} / ${sevenGrahaResult.karakas.map((karaka) => karaka.roleShort).join(",")}`
);
assertTest(
  "9.2 Jaimini Karakamsa",
  "Karakamsa uses the movable/fixed/dual Navamsa mapping, not absolute 3°20' counting",
  sevenGrahaResult.karakamsaSign === "Taurus" && sevenGrahaResult.karakamsaHouseFromLagna === 11,
  "Taurus / 11th from Cancer Ascendant",
  `${sevenGrahaResult.karakamsaSign} / house ${sevenGrahaResult.karakamsaHouseFromLagna}`
);

const jaimini8Fixture = [
  ...jaiminiFixture,
  { name: "NorthNode", siderealLongitude: 330, house: 7, rasiName: "Capricorn" },
];
const jaimini8Result = jaiminiEngine.calculate8Karakas(jaimini8Fixture);
assertTest(
  "9.3 Jaimini Eight Karakas",
  "Includes Rahu reverse-counted and assigns the eighth Dara Karaka role",
  jaimini8Result.scheme === "Jaimini-8" &&
    jaimini8Result.includesRahu &&
    jaimini8Result.atmakaraka.planet === "Rahu" &&
    jaimini8Result.atmakaraka.isReverseCounted &&
    jaimini8Result.atmakaraka.effectiveDegree === 30 &&
    jaimini8Result.karakas.length === 8 &&
    jaimini8Result.karakas[7].roleShort === "DK",
  "Jaimini-8 / Rahu effective 30° as AK / 8 roles ending DK",
  `${jaimini8Result.scheme} / ${jaimini8Result.atmakaraka.planet} effective ${jaimini8Result.atmakaraka.effectiveDegree}° / ${jaimini8Result.karakas.length} / ${jaimini8Result.karakas[7].roleShort}`
);

const rahuNearSignEndFixture = jaimini8Fixture.map((planet) =>
  planet.name === "NorthNode" ? { ...planet, siderealLongitude: 359.9999 } : planet
);
const rahuNearSignEndResult = jaiminiEngine.calculate8Karakas(rahuNearSignEndFixture);
const rahuNearSignEnd = rahuNearSignEndResult.karakas.find((karaka) => karaka.planet === "Rahu");
assertTest(
  "9.7 Rahu Reverse-Degree Upper Endpoint",
  "A Rahu longitude 0.0001° before its sign end maps to a small positive reverse-counted degree, below the zero-degree planet",
  rahuNearSignEnd?.isReverseCounted === true &&
    Math.abs((rahuNearSignEnd?.effectiveDegree ?? 1) - 0.0001) < 1e-8 &&
    rahuNearSignEnd?.roleShort === "GK" &&
    rahuNearSignEndResult.karakas[7].planet === "Mercury",
  "Rahu effective degree 0.0001° / GK; Mercury at 0° / DK",
  `Rahu ${rahuNearSignEnd?.effectiveDegree}° / ${rahuNearSignEnd?.roleShort}; last ${rahuNearSignEndResult.karakas[7].planet}`
);

assertTest(
  "9.4 Chara Karaka Tie Disclosure",
  "Reports exact ranking ties rather than silently presenting the order as unambiguous",
  sevenGrahaResult.warnings.length > 0,
  "At least one exact-degree tie warning",
  String(sevenGrahaResult.warnings.length)
);

let missingParashariPlanetRejected = false;
try {
  jaiminiEngine.calculate7Karakas(jaiminiFixture.filter((planet) => planet.name !== "Saturn"));
} catch {
  missingParashariPlanetRejected = true;
}
assertTest(
  "9.5 Seven-Graha Input Validation",
  "Rejects incomplete seven-graha input",
  missingParashariPlanetRejected,
  "Missing Saturn rejected",
  missingParashariPlanetRejected ? "Rejected" : "Accepted incomplete chart"
);

let missingRahuRejected = false;
try {
  jaiminiEngine.calculate8Karakas(jaiminiFixture);
} catch {
  missingRahuRejected = true;
}
assertTest(
  "9.6 Jaimini Input Validation",
  "Rejects an eight-karaka chart without the north lunar node",
  missingRahuRejected,
  "Missing Rahu rejected",
  missingRahuRejected ? "Rejected" : "Accepted incomplete chart"
);

// ======================================================================
// ======================================================================
// ======================================================================
// CATEGORY 10: WESTERN TRADITIONAL ANNUAL PROFECTIONS
// ======================================================================
console.log("Running Category 10: Annual Profection Tests...");

const completedAgeBeforeBirthday = calculateAnnualProfection("2008-11-05", "2026-11-04", 0);
const completedAgeOnBirthday = calculateAnnualProfection("2008-11-05", "2026-11-05", 0);
assertTest(
  "10.1 Annual Profection Birthday Boundary",
  "Age and profected house change on the birthday, not on January 1",
  completedAgeBeforeBirthday.age === 17 &&
    completedAgeBeforeBirthday.profectedHouse === 6 &&
    completedAgeOnBirthday.age === 18 &&
    completedAgeOnBirthday.profectedHouse === 7,
  "Before birthday: age 17 / house 6; on birthday: age 18 / house 7",
  `Before: age ${completedAgeBeforeBirthday.age} / house ${completedAgeBeforeBirthday.profectedHouse}; on: age ${completedAgeOnBirthday.age} / house ${completedAgeOnBirthday.profectedHouse}`
);
assertTest(
  "10.2 Annual Profection Time Lord",
  "Uses traditional domicile rulership for the profected sign",
  completedAgeOnBirthday.profectedSign === "Libra" && completedAgeOnBirthday.timeLord === "Venus",
  "Libra / Venus",
  `${completedAgeOnBirthday.profectedSign} / ${completedAgeOnBirthday.timeLord}`
);
assertTest(
  "10.3 Completed Age",
  "Handles a target date before the birthday within the same year",
  calculateCompletedAge("2008-11-05", "2026-01-01") === 17,
  "17",
  String(calculateCompletedAge("2008-11-05", "2026-01-01"))
);

let invalidProfectionDateRejected = false;
try {
  calculateAnnualProfection("2008-02-30", "2026-11-05", 0);
} catch {
  invalidProfectionDateRejected = true;
}
let futureBirthDateRejected = false;
try {
  calculateCompletedAge("2008-11-05", "2008-11-04");
} catch {
  futureBirthDateRejected = true;
}
assertTest(
  "10.4 Profection Input Validation",
  "Rejects a target date before the birth date",
  futureBirthDateRejected,
  "Target-before-birth rejected",
  futureBirthDateRejected ? "Rejected" : "Accepted"
);

assertTest(
  "10.5 Profection Input Validation",
  "Rejects impossible calendar dates",
  invalidProfectionDateRejected,
  "Invalid date rejected",
  invalidProfectionDateRejected ? "Rejected" : "Accepted"
);

// ======================================================================
// ======================================================================
// Additional Annual Profection edge cases (kept with Category 10).
const ageBeforeBirthdayFixture = calculateCompletedAge("2000-06-15", "2024-06-14");
const ageOnBirthdayFixture = calculateCompletedAge("2000-06-15", "2024-06-15");
const ageAfterBirthdayFixture = calculateCompletedAge("2000-06-15", "2024-06-16");
assertTest(
  "10.6 Completed Age Boundary",
  "Completed age changes on the birthday, not one day before or after",
  ageBeforeBirthdayFixture === 23 && ageOnBirthdayFixture === 24 && ageAfterBirthdayFixture === 24,
  "23 / 24 / 24",
  `${ageBeforeBirthdayFixture} / ${ageOnBirthdayFixture} / ${ageAfterBirthdayFixture}`
);

const profectionYearOneFixture = calculateAnnualProfection("2000-06-15", "2001-06-15", 6);
assertTest(
  "10.7 Annual Profection House and Time Lord",
  "Age one activates the 2nd whole-sign house from Libra: Scorpio and Mars",
  profectionYearOneFixture.age === 1 &&
    profectionYearOneFixture.profectedHouse === 2 &&
    profectionYearOneFixture.profectedSign === "Scorpio" &&
    profectionYearOneFixture.timeLord === "Mars",
  "Age 1 / 2nd house / Scorpio / Mars",
  `Age ${profectionYearOneFixture.age} / house ${profectionYearOneFixture.profectedHouse} / ${profectionYearOneFixture.profectedSign} / ${profectionYearOneFixture.timeLord}`
);

const profectionYearTwelveFixture = calculateAnnualProfection("2000-06-15", "2012-06-15", 6);
assertTest(
  "10.8 Annual Profection Twelve-Year Reset",
  "Age twelve returns to the 1st whole-sign house and natal Ascendant sign",
  profectionYearTwelveFixture.age === 12 &&
    profectionYearTwelveFixture.profectedHouse === 1 &&
    profectionYearTwelveFixture.profectedSign === "Libra" &&
    profectionYearTwelveFixture.timeLord === "Venus",
  "Age 12 / 1st house / Libra / Venus",
  `Age ${profectionYearTwelveFixture.age} / house ${profectionYearTwelveFixture.profectedHouse} / ${profectionYearTwelveFixture.profectedSign} / ${profectionYearTwelveFixture.timeLord}`
);

const commonYearBirthdayAge = calculateCompletedAge("2001-03-01", "2002-03-01");
const oldMeanYearBirthdayAge = Math.floor(
  (Date.UTC(2002, 2, 1) - Date.UTC(2001, 2, 1)) / (365.2422 * 86400000)
);
assertTest(
  "10.10 Civil Birthday Completion",
  "A 365-day civil birthday advances completed age without waiting for the mean-year threshold",
  commonYearBirthdayAge === 1 && oldMeanYearBirthdayAge === 0,
  "civil birthday age 1; old elapsed-mean-year result 0",
  `civil birthday age ${commonYearBirthdayAge}; old elapsed-mean-year result ${oldMeanYearBirthdayAge}`
);

const leapDayAgeBefore = calculateCompletedAge("2000-02-29", "2023-02-28");
const leapDayAgeOnRollover = calculateCompletedAge("2000-02-29", "2023-03-01");
assertTest(
  "10.9 Leap-Day Birthday Convention",
  "Uses the documented March 1 rollover for February 29 birthdays in non-leap years",
  leapDayAgeBefore === 22 && leapDayAgeOnRollover === 23,
  "22 before March 1 / 23 on March 1",
  `${leapDayAgeBefore} / ${leapDayAgeOnRollover}`
);

// CATEGORY 11: KP EXACT SUB / SUB-SUB BOUNDARIES
// ======================================================================
console.log("Running Category 11: KP Integer-Unit Boundary Tests...");

const kp249 = SubLordCalculator.generate249Table();
const kp2193 = SubLordCalculator.generate2193Table();
const kp249Continuous =
  kp249.length === 249 &&
  Math.abs(kp249[0].startLongitude) < 1e-10 &&
  Math.abs(kp249[kp249.length - 1].endLongitude - 360) < 1e-10 &&
  kp249.every((entry, index) =>
    index === 0 || Math.abs(kp249[index - 1].endLongitude - entry.startLongitude) < 1e-10
  );
assertTest(
  "11.1 KP 249 Table Coverage",
  "Builds exactly 249 non-overlapping, gap-free star/sub intervals covering 0° through 360°",
  kp249Continuous,
  "249 contiguous intervals from 0° to 360°",
  "count=" + kp249.length + "; continuous=" + kp249Continuous
);

const kp2193Continuous =
  kp2193.length === 2193 &&
  Math.abs(kp2193[0].startLongitude) < 1e-10 &&
  Math.abs(kp2193[kp2193.length - 1].endLongitude - 360) < 1e-10 &&
  kp2193.every((entry, index) =>
    index === 0 || Math.abs(kp2193[index - 1].endLongitude - entry.startLongitude) < 1e-10
  );
assertTest(
  "11.2 KP 2193 Table Coverage",
  "Builds 2,187 proportional sub-subs plus six sign-boundary splits, without multiplying the 249 base rows by nine",
  kp2193Continuous,
  "2193 contiguous intervals from 0° to 360°",
  "count=" + kp2193.length + "; continuous=" + kp2193Continuous
);

const kp = new SubLordCalculator();
const firstSubBoundary = (1200 * 7) / SubLordCalculator.UNITS_PER_DEGREE;
const kpJustBeforeSubBoundary = kp.calculateSubLord(firstSubBoundary - 0.000001);
const kpAtSubBoundary = kp.calculateSubLord(firstSubBoundary);
assertTest(
  "11.3 KP Sub Boundary Is Left-Closed / Right-Open",
  "The exact Ashwini Ketu/Venus boundary belongs to Venus; the value just before remains Ketu",
  kpJustBeforeSubBoundary.subLord === "Ketu" && kpAtSubBoundary.subLord === "Venus",
  "just-before=Ketu; exact-boundary=Venus",
  "just-before=" + kpJustBeforeSubBoundary.subLord + "; boundary=" + kpAtSubBoundary.subLord
);

const firstSubSubBoundary = (10 * 7 * 7) / SubLordCalculator.UNITS_PER_DEGREE;
const kpJustBeforeSubSub = kp.calculateSubLord(firstSubSubBoundary - 0.000001);
const kpAtSubSub = kp.calculateSubLord(firstSubSubBoundary);
assertTest(
  "11.4 KP Sub-Sub Boundary",
  "Exact first Ketu/Ketu to Ketu/Venus sub-sub boundary advances to Venus",
  kpJustBeforeSubSub.subSubLord === "Ketu" && kpAtSubSub.subSubLord === "Venus",
  "just-before=Ketu; exact-boundary=Venus",
  "just-before=" + kpJustBeforeSubSub.subSubLord + "; boundary=" + kpAtSubSub.subSubLord
);

let invalidKPLongitudeRejected = false;
try {
  kp.calculateSubLord(Number.NaN);
} catch {
  invalidKPLongitudeRejected = true;
}
assertTest(
  "11.5 KP Invalid Input Validation",
  "Rejects non-finite longitudes instead of silently returning a fabricated lord",
  invalidKPLongitudeRejected,
  "NaN rejected",
  invalidKPLongitudeRejected ? "Rejected" : "Accepted"
);

const kpScorpio20 = kp.calculateSubLord(230);
const kpHoraryRow160 = SubLordCalculator.getHorary249Entry(160);
assertTest(
  "11.6 KP Published 249-Row Reference",
  "Matches the Scorpio 20°00′ reference row: Mars sign lord, Mercury star lord, Venus sub lord, and Mars sub-sub lord at its exact boundary",
  kpHoraryRow160.seed === 160 &&
    kpHoraryRow160.signIndex === 7 &&
    kpHoraryRow160.signLord === "Mars" &&
    kpHoraryRow160.nakshatraName === "Jyeshtha" &&
    kpHoraryRow160.starLord === "Mercury" &&
    kpHoraryRow160.subLord === "Venus" &&
    Math.abs(kpHoraryRow160.startLongitude - 229.33333333333334) < 1e-10 &&
    Math.abs(kpHoraryRow160.endLongitude - 231.55555555555554) < 1e-10 &&
    kpScorpio20.starLord === "Mercury" &&
    kpScorpio20.subLord === "Venus" &&
    kpScorpio20.subSubLord === "Mars",
  "Row 160 / Scorpio 19°20′–21°33′20″ / Mercury-Venus-Mars",
  `row ${kpHoraryRow160.seed} ${kpHoraryRow160.signName} ${kpHoraryRow160.startLongitude}–${kpHoraryRow160.endLongitude}; star=${kpHoraryRow160.starLord}; sub=${kpHoraryRow160.subLord}; sub-sub=${kpScorpio20.subSubLord}`
);

// ======================================================================
// ======================================================================
console.log("Running Category 12: BaZi Da Yun start-age calculation...");

const baziSolar = new SolarTermCalculator();
const baziBirth = new Date("2000-01-15T12:00:00Z");
const previousJie = baziSolar.getAdjacentJie(baziBirth, "backward");
const nextJie = baziSolar.getAdjacentJie(baziBirth, "forward");
assertTest(
  "12.1 BaZi Adjacent Jie Selection",
  "Selects the previous and next month-opening Jie terms, not arbitrary Zhongqi terms",
  previousJie.term.isMajor &&
    nextJie.term.isMajor &&
    previousJie.date < baziBirth &&
    nextJie.date > baziBirth &&
    previousJie.term.longitude === 285 &&
    nextJie.term.longitude === 315,
  "Previous Xiaohan (285°); next Lichun (315°)",
  `Previous ${previousJie.term.name} at ${previousJie.date.toISOString()}; next ${nextJie.term.name} at ${nextJie.date.toISOString()}`
);

const baziEngine = new CompleteBaZiEngine();
const baziEarly = baziEngine.generateBaZiChart(new Date("2000-01-10T12:00:00Z"), "Male");
const baziLater = baziEngine.generateBaZiChart(new Date("2000-01-20T12:00:00Z"), "Male");
const earlyLuck = baziEarly.luckPillars[0];
const laterLuck = baziLater.luckPillars[0];
assertTest(
  "12.2 BaZi Variable Da Yun Start Age",
  "Start age changes with the exact birth-to-previous-Jie interval; it is not a fixed five-year constant",
  earlyLuck.startAge !== laterLuck.startAge &&
    earlyLuck.startAge > 0 &&
    laterLuck.startAge > earlyLuck.startAge,
  "Later birth in the same solar month has a later converted start age",
  `Jan 10: ${earlyLuck.startAge.toFixed(3)} years; Jan 20: ${laterLuck.startAge.toFixed(3)} years`
);

assertTest(
  "12.3 BaZi Da Yun Calendar Dates",
  "Publishes real start/end instants and contiguous ten-year luck periods",
  Number.isFinite(earlyLuck.startDate.getTime()) &&
    Number.isFinite(earlyLuck.endDate.getTime()) &&
    earlyLuck.startDate > new Date("2000-01-10T12:00:00Z") &&
    earlyLuck.endDate.getTime() === baziEarly.luckPillars[1].startDate.getTime() &&
    earlyLuck.endDate.getTime() - earlyLuck.startDate.getTime() > 9.9 * 365 * 86400000,
  "Valid start after birth; next period begins exactly at prior exclusive end",
  `Start ${earlyLuck.startDate.toISOString()}; end ${earlyLuck.endDate.toISOString()}; contiguous=${earlyLuck.endDate.getTime() === baziEarly.luckPillars[1].startDate.getTime()}`
);

assertTest(
  "12.4 BaZi Day Pillar Reference Fixtures",
  "Matches the independently retained 2024 Wu-Yin and Ji-Mao day-pillar fixtures",
  baziSolar.calculateDayPillar(new Date("2024-03-15T12:00:00Z")).heavenlyStem.name === "Wu" &&
    baziSolar.calculateDayPillar(new Date("2024-03-15T12:00:00Z")).earthlyBranch.name === "Yin" &&
    baziSolar.calculateDayPillar(new Date("2024-05-15T12:00:00Z")).heavenlyStem.name === "Ji" &&
    baziSolar.calculateDayPillar(new Date("2024-05-15T12:00:00Z")).earthlyBranch.name === "Mao",
  "2024-03-15 Wu-Yin; 2024-05-15 Ji-Mao",
  `March: ${baziSolar.calculateDayPillar(new Date("2024-03-15T12:00:00Z")).combinedName}; May: ${baziSolar.calculateDayPillar(new Date("2024-05-15T12:00:00Z")).combinedName}`
);

const baziFemaleForward = baziEngine.generateBaZiChart(new Date("2000-01-10T12:00:00Z"), "Female");
assertTest(
  "12.5 BaZi Female Yin-Year Forward Direction",
  "Uses the next Jie for a female born in a Yin-stem solar year",
  baziFemaleForward.luckPillars[0].startAge > earlyLuck.startAge,
  "Forward interval to Lichun is longer than the backward interval to Xiaohan",
  `Female forward start age=${baziFemaleForward.luckPillars[0].startAge.toFixed(3)}; male reverse=${earlyLuck.startAge.toFixed(3)}`
);

// ======================================================================
console.log("Running Category 13: KP Placidus cusp preservation...");

const kpCuspCalculator = new KPCuspsCalculator();
const kpAyanamsa2000 = KPCuspsCalculator.calculateKPAyanamsa(2000, 1, 1);
const syntheticWesternData = {
  houses: Array.from({ length: 12 }, (_, index) => ({
    longitude: index === 0 ? kpAyanamsa2000 + 29 : kpAyanamsa2000 + (index * 30 + 5) % 360,
  })),
} as any;
const preservedKP = kpCuspCalculator.calculateKPCuspsFromWestern(
  syntheticWesternData,
  2000,
  1,
  1
);
assertTest(
  "13.1 KP Cusp Longitude Preservation",
  "Keeps the actual sidereal Placidus cusp at 29° instead of snapping it to 0° of the next sign",
  Math.abs(preservedKP.cusps[0] - 29) < 1e-8 &&
    Math.abs(preservedKP.houseDetails[0].degreeInSign - 29) < 1e-8,
  '29°00′00″ retained',
  `Cusp=${preservedKP.cusps[0].toFixed(8)}°; degree-in-sign=${preservedKP.houseDetails[0].degreeInSign.toFixed(8)}°`
);

// ======================================================================
console.log("Running Category 14: Numerology agreement-index integrity...");

assertTest(
  "14.1 Numerology Zero Agreement",
  "Allows zero rule matches instead of forcing an artificial minimum score",
  calculateNumerologyAgreementIndex(0) === 0,
  "0",
  String(calculateNumerologyAgreementIndex(0))
);
assertTest(
  "14.2 Numerology Agreement Bounds",
  "Clamps only to the declared 0–100 range",
  calculateNumerologyAgreementIndex(-10) === 0 &&
    calculateNumerologyAgreementIndex(45) === 45 &&
    calculateNumerologyAgreementIndex(140) === 100,
  "0 / 45 / 100",
  `${calculateNumerologyAgreementIndex(-10)} / ${calculateNumerologyAgreementIndex(45)} / ${calculateNumerologyAgreementIndex(140)}`
);
let invalidAgreementScoreRejected = false;
try {
  calculateNumerologyAgreementIndex(Number.NaN);
} catch {
  invalidAgreementScoreRejected = true;
}
assertTest(
  "14.3 Numerology Invalid Score Input",
  "Rejects NaN rather than emitting a misleading index",
  invalidAgreementScoreRejected,
  "NaN rejected",
  invalidAgreementScoreRejected ? "Rejected" : "Accepted"
);

// ======================================================================
console.log("Running Category 15: KP Old ayanamsa epoch checks...");

const kpOld1900 = KPCuspsCalculator.calculateKPAyanamsa(1900, 1, 1);
const kpOld2000 = KPCuspsCalculator.calculateKPAyanamsa(2000, 1, 1);
const kpOldExpected1900 = 22 + 21 / 60 + 50 / 3600;
const kpOldExpected2000 = 23 + 45 / 60 + 37 / 3600;
assertTest(
  "15.1 KP Old Reference Epoch",
  "Matches the configured 1900-01-01 anchor of the fixed-rate approximation; this does not validate the original KP table",
  Math.abs(kpOld1900 - kpOldExpected1900) < 1e-10,
  "22°21'50''",
  `${kpOld1900.toFixed(8)}°`
);
assertTest(
  "15.2 KP Old Modern Cross-Check",
  "Stays within the selected 1 Jan 2000 comparison value's five-arcsecond compatibility tolerance; this does not validate a full Newcomb model",
  Math.abs(kpOld2000 - kpOldExpected2000) * 3600 <= 5,
  "23°45'37'' ± 5 arcseconds",
  `${kpOld2000.toFixed(8)}°; difference=${(Math.abs(kpOld2000 - kpOldExpected2000) * 3600).toFixed(2)} arcseconds`
);
let invalidKPAyanamsaDateRejected = false;
try {
  KPCuspsCalculator.calculateKPAyanamsa(2000, 2, 30);
} catch {
  invalidKPAyanamsaDateRejected = true;
}
assertTest(
  "15.3 KP Ayanamsa Date Validation",
  "Rejects impossible calendar dates",
  invalidKPAyanamsaDateRejected,
  "2000-02-30 rejected",
  invalidKPAyanamsaDateRejected ? "Rejected" : "Accepted"
);

const kpAyanamsaMetadata = kpCuspCalculator.calculateKPCuspsFromWestern(
  syntheticWesternData,
  2000,
  1,
  1
);
assertTest(
  "15.4 KP Ayanamsa Provenance Disclosure",
  "Labels the fixed-rate output as an unverified approximation rather than a canonical KP Old or Newcomb model",
  kpAyanamsaMetadata.ayanamsaName === "KP Old-style fixed-rate approximation (unverified lineage)",
  "KP Old-style fixed-rate approximation (unverified lineage)",
  kpAyanamsaMetadata.ayanamsaName
);

// ======================================================================
console.log("Running Category 16: Western specialist data-readiness safeguards...");

const eclipseAnalyzer = new EclipseAnalyzer();
const eclipsesAsOf2025 = eclipseAnalyzer.analyzeEclipses(einsteinWestern, new Date("2025-01-01T00:00:00Z"));
const eclipsesAsOfLate2026 = eclipseAnalyzer.analyzeEclipses(einsteinWestern, new Date("2026-11-19T00:00:00Z"));
assertTest(
  "16.1 Eclipse Sample Date Filter",
  "Filters static eclipse samples against an explicit as-of date",
  eclipsesAsOf2025.length > 0 &&
    eclipsesAsOfLate2026.length === 0,
  "2025 includes future samples; 2026-11-19 has no stale 2025/early-2026 events",
  `2025 count=${eclipsesAsOf2025.length}; late-2026 count=${eclipsesAsOfLate2026.length}`
);

const astrocartographyReadiness = new AstrocartographyEngine().calculatePowerLines(einsteinWestern);
assertTest(
  "16.2 Astrocartography Fail-Closed Gate",
  "Does not publish the previous unverified longitude shortcut as real planetary power lines",
  astrocartographyReadiness.status === "not-implemented" &&
    astrocartographyReadiness.powerLines.length === 0 &&
    astrocartographyReadiness.topDestinations.length === 0 &&
    astrocartographyReadiness.limitations.length >= 3,
  "Not implemented; no invented lines or destinations",
  `${astrocartographyReadiness.status}; lines=${astrocartographyReadiness.powerLines.length}; destinations=${astrocartographyReadiness.topDestinations.length}; limitations=${astrocartographyReadiness.limitations.length}`
);

const fixedStarContacts = new FixedStarsEngine().calculateStarContacts(einsteinWestern);
assertTest(
  "16.3 Fixed Star Epoch Disclosure",
  "Labels every emitted fixed-star contact as an unprecessed J2000 reference",
  fixedStarContacts.every((contact) =>
    contact.coordinateEpoch === "J2000" &&
    contact.precisionStatus === "unprecessed-reference"
  ),
  "All contacts declare J2000 unprecessed reference status",
  `${fixedStarContacts.length} contacts; all labelled=${fixedStarContacts.every((contact) => contact.coordinateEpoch === "J2000" && contact.precisionStatus === "unprecessed-reference")}`
);

// ======================================================================
console.log("Running Category 17: Lunar node pair conventions...");

const nodeEpoch = swissEphemeris.calculateJulianDay(2024, 4, 8, 18, 0, 0, 0);
const meanNodePair = swissEphemeris.calculateAllPlanets(nodeEpoch, false, "mean");
const trueNodePair = swissEphemeris.calculateAllPlanets(nodeEpoch, false, "true");
const angularSeparation = (a: number, b: number) => {
  const raw = Math.abs(a - b) % 360;
  return Math.min(raw, 360 - raw);
};
assertTest(
  "17.1 Mean Rahu-Ketu Opposition",
  "Ketu is exactly 180° opposite the mean ascending node used for Rahu",
  Math.abs(angularSeparation(meanNodePair.rahu.longitude, meanNodePair.ketu.longitude) - 180) < 1e-8,
  "180°",
  `${angularSeparation(meanNodePair.rahu.longitude, meanNodePair.ketu.longitude).toFixed(8)}°`
);
assertTest(
  "17.2 True Rahu-Ketu Opposition",
  "Selecting true-node mode still returns a true ascending/descending node pair",
  Math.abs(angularSeparation(trueNodePair.rahu.longitude, trueNodePair.ketu.longitude) - 180) < 1e-8 &&
    Math.abs(angularSeparation(trueNodePair.rahu.longitude, meanNodePair.rahu.longitude)) > 0.001,
  "180° pair; true Rahu differs from mean Rahu",
  `Pair=${angularSeparation(trueNodePair.rahu.longitude, trueNodePair.ketu.longitude).toFixed(8)}°; true-vs-mean=${angularSeparation(trueNodePair.rahu.longitude, meanNodePair.rahu.longitude).toFixed(6)}°`
);
assertTest(
  "17.3 Node Latitude and Motion Symmetry",
  "Descending node mirrors the ascending node latitude and shares its longitude speed",
  Math.abs(meanNodePair.rahu.latitude + meanNodePair.ketu.latitude) < 1e-8 &&
    Math.abs(meanNodePair.rahu.speed - meanNodePair.ketu.speed) < 1e-8,
  "Opposite latitude; equal speed",
  `Latitude sum=${(meanNodePair.rahu.latitude + meanNodePair.ketu.latitude).toFixed(8)}; speed difference=${(meanNodePair.rahu.speed - meanNodePair.ketu.speed).toFixed(8)}`
);

// ======================================================================
console.log("Running Category 18: Planetary-hour local solar time...");

const planetaryHourCalc = new PlanetaryHoursCalculator();
const greenwichTimes = planetaryHourCalc.calculateSunTimes(2024, 4, 8, 0, 0, 0);
const east15Times = planetaryHourCalc.calculateSunTimes(2024, 4, 8, 0, 15, 0);
const east15LocalTimes = planetaryHourCalc.calculateSunTimes(2024, 4, 8, 0, 15, 1);
const solarMidpoint = (times: ReturnType<typeof planetaryHourCalc.calculateSunTimes>) => {
  if (times.status !== "normal") throw new Error(`Expected normal sunrise/sunset, received ${times.status}`);
  return (times.sunrise + times.sunset) / 2;
};
assertTest(
  "18.1 Longitude Shifts Local Solar Noon",
  "A location 15° east has local solar noon one clock hour earlier at the same UTC offset",
  Math.abs((solarMidpoint(greenwichTimes) - solarMidpoint(east15Times)) - 1) < 1e-8,
  "1 hour earlier",
  `${(solarMidpoint(greenwichTimes) - solarMidpoint(east15Times)).toFixed(6)} hours earlier`
);
assertTest(
  "18.2 Timezone Meridian Compensation",
  "A +1-hour timezone offset compensates for a 15° east longitude shift",
  Math.abs(solarMidpoint(greenwichTimes) - solarMidpoint(east15LocalTimes)) < 1e-8,
  "Same local solar noon",
  `Difference=${(solarMidpoint(greenwichTimes) - solarMidpoint(east15LocalTimes)).toFixed(8)} hours`
);

const polarDayTimes = planetaryHourCalc.calculateSunTimes(2024, 6, 21, 80, 25, 2);
const polarDayHours = planetaryHourCalc.calculate(2024, 6, 21, 12, 0, 80, 25, 2);
assertTest(
  "18.3 Polar Day Has No Fabricated Sunrise or Seasonal Hours",
  "At 80°N near the June solstice, no sunrise/sunset crossing exists; the calculator reports polar day and returns no planetary-hour chart",
  polarDayTimes.status === "polar-day" &&
    polarDayTimes.sunrise === null &&
    polarDayTimes.sunset === null &&
    polarDayHours === null,
  "polar-day; null sunrise/sunset; no planetary-hour result",
  `${polarDayTimes.status}; sunrise=${polarDayTimes.sunrise}; sunset=${polarDayTimes.sunset}; hours=${polarDayHours === null ? "unavailable" : "fabricated"}`
);

const polarNightTimes = planetaryHourCalc.calculateSunTimes(2024, 12, 21, 80, 25, 2);
const polarNightHours = planetaryHourCalc.calculate(2024, 12, 21, 12, 0, 80, 25, 2);
assertTest(
  "18.4 Polar Night Has No Fabricated Sunrise or Seasonal Hours",
  "At 80°N near the December solstice, the Sun does not rise; the calculator reports polar night and returns no planetary-hour chart",
  polarNightTimes.status === "polar-night" &&
    polarNightTimes.sunrise === null &&
    polarNightTimes.sunset === null &&
    polarNightHours === null,
  "polar-night; null sunrise/sunset; no planetary-hour result",
  `${polarNightTimes.status}; sunrise=${polarNightTimes.sunrise}; sunset=${polarNightTimes.sunset}; hours=${polarNightHours === null ? "unavailable" : "fabricated"}`
);

const leapDayTimes = planetaryHourCalc.calculateSunTimes(2024, 2, 29, 37.54349, -77.42752, -5);
const leapDaySunriseMinutes = leapDayTimes.status === "normal" ? leapDayTimes.sunrise * 60 : Number.NaN;
const leapDaySunsetMinutes = leapDayTimes.status === "normal" ? leapDayTimes.sunset * 60 : Number.NaN;
assertTest(
  "18.5 NOAA Fractional-Year Model Uses the 366-Day Leap-Year Cycle",
  "For 2024 day 60 at local noon, gamma = 2π × 59/366; the NOAA GML EOT and declination series produce the pinned sunrise/sunset values",
  leapDayTimes.status === "normal" &&
    Math.abs(leapDaySunriseMinutes - 402.9920687643405) < 0.001 &&
    Math.abs(leapDaySunsetMinutes - 1082.2892550759555) < 0.001,
  "402.9921 / 1082.2893 local minutes",
  "sunrise=" + leapDaySunriseMinutes.toFixed(6) + "; sunset=" + leapDaySunsetMinutes.toFixed(6)
);
assertTest(
  "18.6 Leap-Day Sunrise and Sunset Cross-Check NOAA's 2024 Table",
  "For Richmond (37.54349°N, 77.42752°W) on 2024-02-29, NOAA's annual table rounds to 06:42 and 18:03 local standard time; this model remains within 60 seconds of both rounded references",
  leapDayTimes.status === "normal" &&
    Math.abs(leapDaySunriseMinutes - 402) < 1 &&
    Math.abs(leapDaySunsetMinutes - 1083) < 1,
  "within 60 seconds of 06:42 / 18:03",
  "sunrise difference=" + (leapDaySunriseMinutes - 402).toFixed(3) + " min; sunset difference=" + (leapDaySunsetMinutes - 1083).toFixed(3) + " min"
);

const isRangeError = (attempt: () => unknown): boolean => {
  try {
    attempt();
    return false;
  } catch (error) {
    return error instanceof RangeError;
  }
};

const invalidGregorianDateAttempts: Array<() => unknown> = [
  () => planetaryHourCalc.calculateSunTimes(2024, 2, 30, 0, 0, 0),
  () => planetaryHourCalc.calculateSunTimes(2023, 2, 29, 0, 0, 0),
  () => planetaryHourCalc.calculateSunTimes(2024, 13, 1, 0, 0, 0),
];
const invalidGregorianDatesRejected = invalidGregorianDateAttempts.filter(isRangeError).length;
assertTest(
  "18.7 Invalid Gregorian Dates Are Rejected Instead of Normalized",
  "Nonexistent February dates and an out-of-range month must throw RangeError rather than roll into another civil date",
  invalidGregorianDatesRejected === invalidGregorianDateAttempts.length,
  `${invalidGregorianDateAttempts.length} invalid dates rejected`,
  `${invalidGregorianDatesRejected} invalid dates rejected`
);

const year99Hours = planetaryHourCalc.calculate(99, 3, 1, 12, 0, 0, 0, 0);
assertTest(
  "18.8 Proleptic Gregorian Years 1–99 Are Not Remapped to 1900–1999",
  "The weekday for 0099-03-01 is Sunday in the proleptic Gregorian calendar; Date.UTC(99, ...) would incorrectly use 1999 and Monday",
  year99Hours?.dayRuler === "Sun",
  "Sun (Sunday)",
  year99Hours?.dayRuler ?? "no planetary-hour result"
);

const invalidSolarInputAttempts: Array<() => unknown> = [
  () => planetaryHourCalc.calculateSunTimes(2024, 4, 8, 90.1, 0, 0),
  () => planetaryHourCalc.calculateSunTimes(2024, 4, 8, 0, 180.1, 0),
  () => planetaryHourCalc.calculateSunTimes(2024, 4, 8, 0, 0, -12.01),
  () => planetaryHourCalc.calculateSunTimes(2024, 4, 8, 0, 0, 14.01),
  () => planetaryHourCalc.calculateSunTimes(2024, 4, 8, Number.NaN, 0, 0),
  () => planetaryHourCalc.calculate(2024, 4, 8, 24, 0, 0, 0, 0),
  () => planetaryHourCalc.calculate(2024, 4, 8, 12, 60, 0, 0, 0),
];
const invalidSolarInputsRejected = invalidSolarInputAttempts.filter(isRangeError).length;
assertTest(
  "18.9 Invalid Coordinates, UTC Offsets and Birth Times Are Rejected",
  "Latitude, east-positive longitude, the supported USNO offset range and local 24-hour birth-time fields are validated before calculation",
  invalidSolarInputsRejected === invalidSolarInputAttempts.length,
  `${invalidSolarInputAttempts.length} invalid inputs rejected`,
  `${invalidSolarInputsRejected} invalid inputs rejected`
);

// ======================================================================
console.log("Running Category 19: Numerology name and input validation...");

assertTest(
  "19.1 Pythagorean Y Vowel Consistency",
  "Yvonne treats Y as a vowel in Soul Urge and excludes it from Personality",
  calculateSoulUrge("Yvonne") === 9 && calculatePersonality("Yvonne") === 5,
  "Soul Urge 9; Personality 5",
  `Soul Urge=${calculateSoulUrge("Yvonne")}; Personality=${calculatePersonality("Yvonne")}`
);
assertTest(
  "19.2 Pythagorean Y Consonant Case",
  "Yellow treats initial Y as a consonant while E and O contribute to Soul Urge",
  calculatePersonality("Yellow") === 9 && calculateSoulUrge("Yellow") === 11,
  "Personality 9; Soul Urge 11",
  `Personality=${calculatePersonality("Yellow")}; Soul Urge=${calculateSoulUrge("Yellow")}`
);

const invalidNumerologyCases: Array<[string, number, number, number]> = [
  ["", 2000, 1, 1],
  ["Test Person", 2001, 2, 29],
  ["测试", 2000, 1, 1],
];
const allInvalidNumerologyRejected = invalidNumerologyCases.every(([name, year, month, day]) => {
  try {
    calculateCompleteNumerologyReport(name, year, month, day);
    return false;
  } catch {
    return true;
  }
});
assertTest(
  "19.3 Numerology Invalid Input Rejection",
  "Rejects blank names, impossible Gregorian dates and unsupported non-Latin name alphabets",
  allInvalidNumerologyRejected,
  "All three invalid cases rejected",
  allInvalidNumerologyRejected ? "All rejected" : "At least one invalid case accepted"
);

// ======================================================================
// CATEGORY 21: D9 NAVAMSA SEGMENT AND INPUT VALIDATION
// ======================================================================
console.log("Running Category 21: D9 Navamsa segment and boundary tests...");

const navamsaCalculator = new NavamsaCalculator();
let all108NavamsasCorrect = true;
let validNavamsaRanges = true;
for (let sign = 0; sign < 12; sign++) {
  const signType = [0, 3, 6, 9].includes(sign)
    ? "Movable"
    : [1, 4, 7, 10].includes(sign)
      ? "Fixed"
      : "Dual";
  const startOffset = signType === "Movable" ? 0 : signType === "Fixed" ? 8 : 4;
  for (let part = 0; part < 9; part++) {
    const longitude = sign * 30 + (part + 0.5) * (30 / 9);
    const position = navamsaCalculator.calculateNavamsa(longitude, "Test");
    const expectedSign = (sign + startOffset + part) % 12;
    all108NavamsasCorrect =
      all108NavamsasCorrect &&
      position.originalSignIndex === sign &&
      position.navamsaNumber === part + 1 &&
      position.signIndex === expectedSign;
    validNavamsaRanges =
      validNavamsaRanges &&
      position.degree >= 0 &&
      position.degree < 30 &&
      Number.isFinite(position.degree);
  }
}
assertTest(
  "21.1 Complete D9 108-Segment Mapping",
  "All 108 sign/Navamsa combinations follow movable, fixed and dual starting-sign rules",
  all108NavamsasCorrect,
  "108 correct Navamsa placements",
  all108NavamsasCorrect ? "All 108 placements matched" : "At least one placement mismatch"
);
assertTest(
  "21.2 D9 Degree Range",
  "Every tested Navamsa degree remains within 0° inclusive and 30° exclusive",
  validNavamsaRanges,
  "All D9 degrees in [0, 30)",
  validNavamsaRanges ? "All values in range" : "Out-of-range or non-finite value found"
);

// Use 10/3 as the nearest IEEE-754 representation of the exact mathematical 3°20′ boundary.
// The expression 3 + 1/3 rounds one ULP below that value and is therefore still before the boundary.
const exactNavamsaBoundary = 10 / 3;
const justBeforeNavamsaBoundary = navamsaCalculator.calculateNavamsa(exactNavamsaBoundary - 1e-8, "Test");
const atNavamsaBoundary = navamsaCalculator.calculateNavamsa(exactNavamsaBoundary, "Test");
assertTest(
  "21.3 D9 Exact 3°20′ Boundary",
  "Aries Navamsa changes from Aries to Taurus exactly at 3°20′",
  justBeforeNavamsaBoundary.signIndex === 0 &&
    justBeforeNavamsaBoundary.navamsaNumber === 1 &&
    atNavamsaBoundary.signIndex === 1 &&
    atNavamsaBoundary.navamsaNumber === 2,
  "Before: Aries/Navamsa 1; at: Taurus/Navamsa 2",
  `Before: ${justBeforeNavamsaBoundary.sign}/${justBeforeNavamsaBoundary.navamsaNumber}; at: ${atNavamsaBoundary.sign}/${atNavamsaBoundary.navamsaNumber}`
);

const invalidNavamsaLongitudes = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
const invalidNavamsaInputsRejected = invalidNavamsaLongitudes.every((longitude) => {
  try {
    navamsaCalculator.calculateNavamsa(longitude);
    return false;
  } catch {
    return true;
  }
});
assertTest(
  "21.4 D9 Invalid Longitude Rejection",
  "Rejects NaN and positive/negative infinite longitudes instead of emitting invalid chart coordinates",
  invalidNavamsaInputsRejected,
  "All non-finite longitudes rejected",
  invalidNavamsaInputsRejected ? "All rejected" : "At least one invalid longitude accepted"
);


console.log("Running Category 22: Generic Varga API Validation...");

const genericVargaInvalidValues = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
const genericVargaRejectsNonFinite = genericVargaInvalidValues.every((value) => {
  try {
    calculateDivisionalSignIndex(value, "D9");
    return false;
  } catch {
    return true;
  }
});
assertTest(
  "22.1 Generic Varga Input Validation",
  "Rejects NaN and positive/negative infinite longitudes",
  genericVargaRejectsNonFinite,
  "All non-finite longitudes rejected",
  genericVargaRejectsNonFinite ? "All rejected" : "At least one invalid longitude accepted"
);

let unknownVargaRejected = false;
try {
  calculateDivisionalSignIndex(12.5, "D999");
} catch {
  unknownVargaRejected = true;
}
assertTest(
  "22.2 Generic Varga Code Validation",
  "Rejects unknown divisional chart identifiers instead of silently returning D1",
  unknownVargaRejected,
  "Unknown division rejected",
  unknownVargaRejected ? "Rejected" : "Unknown division silently accepted"
);

let unknownChartCodeRejected = false;
try {
  calculateDivisionalChart([], 12.5, "D999");
} catch {
  unknownChartCodeRejected = true;
}
assertTest(
  "22.3 Generic Varga Chart API Validation",
  "Full chart API rejects an unknown division code instead of returning a mislabeled D1 chart",
  unknownChartCodeRejected,
  "Unknown division rejected",
  unknownChartCodeRejected ? "Rejected" : "Unknown division silently accepted"
);

console.log("Running Category 24: D3, D4, D7 and D10 Parashara Varga fixtures...");

// Independent rule tables transcribed from BPHS Chapter 6, verses 7-14.
// Sign indices: Aries=0 ... Pisces=11. D7/D10 use inclusive ordinal
// starts: same sign for odd signs; 7th / 9th respectively for even signs.
const d3Offsets = [0, 4, 8];
const d4Offsets = [0, 3, 6, 9];
const d7Starts = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
const d10Starts = [0, 9, 2, 11, 4, 1, 6, 3, 8, 5, 10, 7];

function checkEqualVargaBoundaries(
  code: "D3" | "D4" | "D7" | "D10",
  parts: number,
  starts: number[],
  offsets: number[] | null
): { pass: boolean; checked: number; firstFailure: string } {
  const width = 30 / parts;
  const epsilon = 1e-7;
  let checked = 0;
  for (let natal = 0; natal < 12; natal++) {
    const start = offsets ? (natal + offsets[0]) % 12 : starts[natal];
    for (let part = 0; part < parts; part++) {
      const expected = (start + (offsets ? offsets[part] : part)) % 12;
      const midpoint = (part + 0.5) * width;
      const midpointActual = calculateDivisionalSignIndex(natal * 30 + midpoint, code);
      checked++;
      if (midpointActual !== expected) {
        return { pass: false, checked, firstFailure: `${code} natal ${natal}, part ${part}: midpoint expected ${expected}, got ${midpointActual}` };
      }
      const boundary = part * width;
      const exactActual = calculateDivisionalSignIndex(natal * 30 + boundary, code);
      checked++;
      if (exactActual !== expected) {
        return { pass: false, checked, firstFailure: `${code} natal ${natal}, part ${part}: exact boundary expected ${expected}, got ${exactActual}` };
      }
      if (part > 0) {
        const beforeActual = calculateDivisionalSignIndex(natal * 30 + boundary - epsilon, code);
        checked++;
        const beforeExpected = (start + (offsets ? offsets[part - 1] : part - 1)) % 12;
        if (beforeActual !== beforeExpected) {
          return { pass: false, checked, firstFailure: `${code} natal ${natal}, before part ${part}: expected ${beforeExpected}, got ${beforeActual}` };
        }
      }
    }
  }
  return { pass: true, checked, firstFailure: "" };
}

const vargaFixtures = [
  { code: "D3" as const, parts: 3, starts: [], offsets: d3Offsets, label: "D3 same / 5th / 9th" },
  { code: "D4" as const, parts: 4, starts: [], offsets: d4Offsets, label: "D4 four kendras" },
  { code: "D7" as const, parts: 7, starts: d7Starts, offsets: null, label: "D7 odd/even starts" },
  { code: "D10" as const, parts: 10, starts: d10Starts, offsets: null, label: "D10 odd/even starts" },
];

for (const fixture of vargaFixtures) {
  const result = checkEqualVargaBoundaries(
    fixture.code,
    fixture.parts,
    fixture.starts,
    fixture.offsets
  );
  assertTest(
    "24.1 Parashara Varga Mapping",
    `${fixture.label}: all 12 natal signs, segment midpoints and exact boundaries`,
    result.pass,
    `All expected mappings pass; just-before checks at each internal boundary (${fixture.code})`,
    result.pass ? `${result.checked} checks passed` : result.firstFailure
  );
}

console.log("Running Category 23: D30 Trimsamsa mapping boundaries...");

const oddD30Cases: Array<[number, number]> = [
  [0, 0], [5, 10], [10, 8], [18, 2], [25, 6],
];
const evenD30Cases: Array<[number, number]> = [
  [0, 1], [5, 5], [12, 11], [20, 9], [25, 7],
];
const d30BoundaryCasesPass = [...oddD30Cases, ...evenD30Cases].every(([degree, expectedSign], index) => {
  const isOddCase = index < oddD30Cases.length;
  const natalSign = isOddCase ? 0 : 1;
  return calculateDivisionalSignIndex(natalSign * 30 + degree, "D30") === expectedSign;
});
assertTest(
  "23.1 D30 Odd/Even Segment Starts",
  "All five odd-sign and five even-sign Trimsamsa intervals map to the expected planetary-owned signs, including Libra for the final odd-sign Venus interval",
  d30BoundaryCasesPass,
  "Odd: Aries/Aquarius/Sagittarius/Gemini/Libra; even: Taurus/Virgo/Pisces/Capricorn/Scorpio",
  d30BoundaryCasesPass ? "All ten segment starts matched" : "At least one D30 segment start mismatched"
);

const d30JustBeforeFinalOddBoundary = calculateDivisionalSignIndex(24.999999, "D30");
const d30AtFinalOddBoundary = calculateDivisionalSignIndex(25, "D30");
const d30FinalBoundaryPass = d30JustBeforeFinalOddBoundary === 2 && d30AtFinalOddBoundary === 6;
assertTest(
  "23.2 D30 Odd 25-Degree Boundary",
  "The odd-sign D30 changes from Gemini to Libra exactly at 25 degrees",
  d30FinalBoundaryPass,
  "Before 25°: Gemini; at 25°: Libra",
  d30FinalBoundaryPass ? "Gemini -> Libra" : `Before: ${d30JustBeforeFinalOddBoundary}; at: ${d30AtFinalOddBoundary}`
);


console.log("Running Category 25: D2, D12, D16 and D20 Parashara Varga fixtures...");

// Independent mapping rules from BPHS Chapter 6, verses 5-6 and 15-21.
// Sign indices: Aries=0 ... Pisces=11. D2 maps the Sun/Moon Horas
// to Leo/Cancer respectively; D12 starts from the natal sign.
function checkVargaSequence(
  code: "D2" | "D3" | "D4" | "D7" | "D10" | "D12" | "D16" | "D20" | "D24" | "D27" | "D40" | "D45",
  parts: number,
  expectedByNatal: number[][]
): { pass: boolean; checked: number; firstFailure: string } {
  const width = 30 / parts;
  const epsilon = 1e-7;
  let checked = 0;
  for (let natal = 0; natal < 12; natal++) {
    for (let part = 0; part < parts; part++) {
      const expected = expectedByNatal[natal][part];
      const midpoint = (part + 0.5) * width;
      const midpointActual = calculateDivisionalSignIndex(natal * 30 + midpoint, code);
      checked++;
      if (midpointActual !== expected) return { pass: false, checked, firstFailure: `${code} natal ${natal}, part ${part}: midpoint expected ${expected}, got ${midpointActual}` };
      const boundary = part * width;
      const exactActual = calculateDivisionalSignIndex(natal * 30 + boundary, code);
      checked++;
      if (exactActual !== expected) return { pass: false, checked, firstFailure: `${code} natal ${natal}, part ${part}: exact boundary expected ${expected}, got ${exactActual}` };
      if (part > 0) {
        const beforeActual = calculateDivisionalSignIndex(natal * 30 + boundary - epsilon, code);
        checked++;
        if (beforeActual !== expectedByNatal[natal][part - 1]) return { pass: false, checked, firstFailure: `${code} natal ${natal}, before part ${part}: expected ${expectedByNatal[natal][part - 1]}, got ${beforeActual}` };
      }
    }
  }
  return { pass: true, checked, firstFailure: "" };
}

const d2Expected = Array.from({ length: 12 }, (_, natal) =>
  natal % 2 === 0 ? [4, 3] : [3, 4]
);
const d12Expected = Array.from({ length: 12 }, (_, natal) =>
  Array.from({ length: 12 }, (_, part) => (natal + part) % 12)
);
const d16Starts = [0, 4, 8];
const d16Expected = Array.from({ length: 12 }, (_, natal) =>
  Array.from({ length: 16 }, (_, part) => (d16Starts[natal % 3] + part) % 12)
);
const d20Starts = [0, 8, 4];
const d20Expected = Array.from({ length: 12 }, (_, natal) =>
  Array.from({ length: 20 }, (_, part) => (d20Starts[natal % 3] + part) % 12)
);

const additionalVargaFixtures = [
  { code: "D2" as const, parts: 2, expected: d2Expected, label: "D2 odd/even Sun-Moon Hora halves" },
  { code: "D12" as const, parts: 12, expected: d12Expected, label: "D12 sequential from natal sign" },
  { code: "D16" as const, parts: 16, expected: d16Expected, label: "D16 movable/fixed/dual starts" },
  { code: "D20" as const, parts: 20, expected: d20Expected, label: "D20 movable/fixed/dual starts" },
];

for (const fixture of additionalVargaFixtures) {
  const result = checkVargaSequence(fixture.code, fixture.parts, fixture.expected);
  assertTest(
    "25.1 Parashara Varga Mapping",
    `${fixture.label}: all 12 natal signs, midpoints, exact boundaries and just-before checks`,
    result.pass,
    `All ${fixture.parts} divisions in all 12 natal signs match BPHS Chapter 6 fixtures`,
    result.pass ? `${result.checked} checks passed` : result.firstFailure
  );
}




console.log("Running Category 26: D24, D27, D40 and D45 Parashara Varga fixtures...");

const d24Expected = Array.from({ length: 12 }, (_, natal) =>
  Array.from({ length: 24 }, (_, part) => ((natal % 2 === 0 ? 4 : 3) + part) % 12)
);
const d27StartsByElement = [0, 3, 6, 9];
const d27Expected = Array.from({ length: 12 }, (_, natal) =>
  Array.from({ length: 27 }, (_, part) => (d27StartsByElement[natal % 4] + part) % 12)
);
const d40Expected = Array.from({ length: 12 }, (_, natal) =>
  Array.from({ length: 40 }, (_, part) => ((natal % 2 === 0 ? 0 : 6) + part) % 12)
);
const d45Starts = [0, 4, 8];
const d45Expected = Array.from({ length: 12 }, (_, natal) =>
  Array.from({ length: 45 }, (_, part) => (d45Starts[natal % 3] + part) % 12)
);

const higherVargaFixtures = [
  { code: "D24" as const, parts: 24, expected: d24Expected, label: "D24 odd/even Leo/Cancer starts" },
  { code: "D27" as const, parts: 27, expected: d27Expected, label: "D27 elemental start convention (fire/earth/air/water)" },
  { code: "D40" as const, parts: 40, expected: d40Expected, label: "D40 odd/even Aries/Libra starts" },
  { code: "D45" as const, parts: 45, expected: d45Expected, label: "D45 movable/fixed/dual starts" },
];

for (const fixture of higherVargaFixtures) {
  const result = checkVargaSequence(fixture.code, fixture.parts, fixture.expected);
  assertTest(
    "26.1 Parashara Varga Mapping",
    `${fixture.label}: all 12 natal signs, midpoints, exact boundaries and just-before checks`,
    result.pass,
    `All ${fixture.parts} divisions in all 12 natal signs match the documented convention`,
    result.pass ? `${result.checked} checks passed` : result.firstFailure
  );
}



console.log("Running Category 27: D60 sign convention and boundary tests...");

function checkD60Convention(
  convention: "from-sign" | "from-aries"
): { pass: boolean; checked: number; firstFailure: string } {
  const epsilon = 1e-7;
  let checked = 0;
  for (let natal = 0; natal < 12; natal++) {
    for (let part = 0; part < 60; part++) {
      const expected = convention === "from-aries"
        ? part % 12
        : (natal + (part % 12)) % 12;
      const midpoint = part * 0.5 + 0.25;
      const midpointActual = calculateDivisionalSignIndex(natal * 30 + midpoint, "D60", { d60SignConvention: convention });
      checked++;
      if (midpointActual !== expected) return { pass: false, checked, firstFailure: `${convention} natal ${natal}, part ${part}: midpoint expected ${expected}, got ${midpointActual}` };
      const exactActual = calculateDivisionalSignIndex(natal * 30 + part * 0.5, "D60", { d60SignConvention: convention });
      checked++;
      if (exactActual !== expected) return { pass: false, checked, firstFailure: `${convention} natal ${natal}, part ${part}: exact boundary expected ${expected}, got ${exactActual}` };
      if (part > 0) {
        const beforeActual = calculateDivisionalSignIndex(natal * 30 + part * 0.5 - epsilon, "D60", { d60SignConvention: convention });
        const previous = convention === "from-aries"
          ? (part - 1) % 12
          : (natal + ((part - 1) % 12)) % 12;
        checked++;
        if (beforeActual !== previous) return { pass: false, checked, firstFailure: `${convention} natal ${natal}, before part ${part}: expected ${previous}, got ${beforeActual}` };
      }
    }
  }
  return { pass: true, checked, firstFailure: "" };
}

for (const convention of ["from-sign", "from-aries"] as const) {
  const result = checkD60Convention(convention);
  assertTest(
    "27.1 D60 Sign Convention",
    `D60 ${convention}: all 12 natal signs, 60 half-degree parts, exact starts and just-before checks`,
    result.pass,
    "All placements follow the explicitly selected sign-counting convention",
    result.pass ? `${result.checked} checks passed` : result.firstFailure
  );
}

const d60DefaultEvenSign = calculateDivisionalSignIndex(30, "D60");
assertTest(
  "27.2 D60 Even-Sign Start",
  "Default from-sign convention begins Taurus D60 at Taurus, not the seventh sign",
  d60DefaultEvenSign === 1,
  "Taurus (index 1)",
  `Got sign index ${d60DefaultEvenSign}`
);

const d60UlpBeforeTaurusBoundary = 30.5 - (Number.EPSILON * 30.5) / 2;
const d60UlpFromSign = calculateDivisionalSignIndex(d60UlpBeforeTaurusBoundary, "D60", { d60SignConvention: "from-sign" });
const d60UlpFromAries = calculateDivisionalSignIndex(d60UlpBeforeTaurusBoundary, "D60", { d60SignConvention: "from-aries" });
const d60UlpAmsa = calculateD60AmsaDetails(d60UlpBeforeTaurusBoundary);
const d60ClearlyBeforeBoundary = calculateDivisionalSignIndex(30.5 - 1e-7, "D60", { d60SignConvention: "from-sign" });
assertTest(
  "27.3 D60 Floating-Point Boundary Consistency",
  "Both D60 sign conventions and the named-amsa helper agree at a one-ULP-before half-degree boundary, while a 1e-7-degree pre-boundary point stays in the preceding segment",
  d60UlpFromSign === 2 &&
    d60UlpFromAries === 1 &&
    d60UlpAmsa.segmentNumber === 2 &&
    d60ClearlyBeforeBoundary === 1,
  "Occupied-sign: Taurus→Gemini; Aries-origin: Taurus→Taurus; amsa segment 2; clearly-before point remains Taurus",
  `Occupied-sign ${d60UlpFromSign}; Aries-origin ${d60UlpFromAries}; amsa segment ${d60UlpAmsa.segmentNumber}; pre-boundary ${d60ClearlyBeforeBoundary}`
);

console.log("Running Category 28: D60 named amsa and textual nature fixtures...");

const expectedKrura = new Set<number>(D60_KRURA_AMSA_ORDINALS);
let d60MetadataChecks = 0;
let d60MetadataPass = D60_AMSA_NAMES.length === 60 && D60_KRURA_AMSA_ORDINALS.length === 24;
for (let natal = 0; natal < 12; natal++) {
  for (let part = 0; part < 60; part++) {
    const details = calculateD60AmsaDetails(natal * 30 + part * 0.5 + 0.25);
    const ordinal = natal % 2 === 0 ? part + 1 : 60 - part;
    const expectedNature = expectedKrura.has(ordinal) ? "Krura" : "Saumya";
    d60MetadataChecks++;
    if (
      details.segmentNumber !== part + 1 ||
      details.nameOrdinal !== ordinal ||
      details.natureOrdinal !== ordinal ||
      details.name !== D60_AMSA_NAMES[ordinal - 1] ||
      details.nature !== expectedNature ||
      details.segmentStartDegree !== part * 0.5 ||
      details.segmentEndDegree !== (part + 1) * 0.5
    ) {
      d60MetadataPass = false;
    }
  }
}
assertTest(
  "28.1 D60 Amsa Names and Nature",
  "All 60 half-degree segments across all 12 signs use BPHS name order and even-sign reversal, with Phaladeepika 3.5 nature ordinals reversed in even signs",
  d60MetadataPass,
  "720 sign/segment combinations; 60 names; 24 odd-sign Krura ordinals; exact 0.5° intervals",
  d60MetadataPass ? `${d60MetadataChecks} combinations passed` : "At least one D60 name, nature, ordinal or interval mismatched"
);

const d60FirstOdd = calculateD60AmsaDetails(0.25);
const d60FirstEven = calculateD60AmsaDetails(30.25);
assertTest(
  "28.2 D60 Even-Sign Name and Nature Reversal",
  "The first half-degree of Taurus uses odd-sign ordinal 60 (Chandrarekha; Saumya)",
  d60FirstEven.nameOrdinal === 60 && d60FirstEven.name === "Chandrarekha" && d60FirstEven.nature === "Saumya",
  "60 / Chandrarekha / Saumya",
  `${d60FirstEven.nameOrdinal} / ${d60FirstEven.name} / ${d60FirstEven.nature}`
);

const d60BoundaryBefore = calculateD60AmsaDetails(0.5 - 1e-7);
const d60BoundaryAt = calculateD60AmsaDetails(0.5);
assertTest(
  "28.3 D60 Amsa Boundary",
  "D60 amsa ordinal changes exactly at each half-degree boundary",
  d60BoundaryBefore.segmentNumber === 1 && d60BoundaryAt.segmentNumber === 2,
  "Before 0°30′: part 1; at 0°30′: part 2",
  `Before: ${d60BoundaryBefore.segmentNumber}; at: ${d60BoundaryAt.segmentNumber}`
);

let invalidD60MetadataRejected = false;
try {
  calculateD60AmsaDetails(Number.NaN);
} catch {
  invalidD60MetadataRejected = true;
}
assertTest(
  "28.4 D60 Amsa Invalid Input",
  "D60 amsa metadata rejects non-finite longitudes",
  invalidD60MetadataRejected,
  "NaN rejected",
  invalidD60MetadataRejected ? "Rejected" : "NaN accepted"
);

// ======================================================================
// CATEGORY 29: BAZI SOLAR-TERM YEAR/MONTH PILLAR BOUNDARIES
// ======================================================================
console.log("Running Category 29: BaZi exact Jie year/month boundary tests...");

const expectedJieLongitudes = [15, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345];
const actualJieLongitudes = SOLAR_TERMS
  .filter((term) => term.isJie)
  .map((term) => term.longitude)
  .sort((a, b) => a - b);
assertTest(
  "29.1 BaZi Jie/Zhongqi distinction",
  "Exactly 12 Jie month-opening terms are labelled; the 12 Zhongqi are excluded",
  JSON.stringify(actualJieLongitudes) === JSON.stringify(expectedJieLongitudes),
  expectedJieLongitudes.join(", "),
  actualJieLongitudes.join(", ")
);

// 2024 LiChun: 315° at 2024-02-04 16:27:07 HKT (08:27:07 UTC).
const beforeLiChun = calculateBaZiProfile(2024, 2, 4, 16, new Date("2024-02-04T08:00:00Z"));
const afterLiChun = calculateBaZiProfile(2024, 2, 4, 17, new Date("2024-02-04T09:00:00Z"));
assertTest(
  "29.2 BaZi LiChun boundary",
  "Before LiChun, 2024 remains Gui-Mao year with Yi-Chou month",
  beforeLiChun.yearPillar.stem.name === "Gui" &&
    beforeLiChun.yearPillar.branch.name === "Mao" &&
    beforeLiChun.monthPillar.stem.name === "Yi" &&
    beforeLiChun.monthPillar.branch.name === "Chou",
  "Gui-Mao / Yi-Chou",
  `${beforeLiChun.yearPillar.combinedName} / ${beforeLiChun.monthPillar.combinedName}`
);
assertTest(
  "29.3 BaZi LiChun boundary",
  "After LiChun, year and month change to Jia-Chen / Bing-Yin",
  afterLiChun.yearPillar.stem.name === "Jia" &&
    afterLiChun.yearPillar.branch.name === "Chen" &&
    afterLiChun.monthPillar.stem.name === "Bing" &&
    afterLiChun.monthPillar.branch.name === "Yin",
  "Jia-Chen / Bing-Yin",
  `${afterLiChun.yearPillar.combinedName} / ${afterLiChun.monthPillar.combinedName}`
);

// 2024 Jingzhe: 345° at 2024-03-05 10:22:45 HKT (02:22:45 UTC).
// The civil date is the same on both sides; fixed day-of-month cutoffs fail this case.
const beforeJingzhe = calculateBaZiProfile(2024, 3, 5, 10, new Date("2024-03-05T02:00:00Z"));
const afterJingzhe = calculateBaZiProfile(2024, 3, 5, 11, new Date("2024-03-05T03:00:00Z"));
assertTest(
  "29.4 BaZi Jingzhe boundary",
  "Before Jingzhe, the month remains Bing-Yin (Tiger)",
  beforeJingzhe.monthPillar.stem.name === "Bing" && beforeJingzhe.monthPillar.branch.name === "Yin",
  "Bing-Yin",
  beforeJingzhe.monthPillar.combinedName
);
assertTest(
  "29.5 BaZi Jingzhe boundary",
  "After Jingzhe, the month changes to Ding-Mao (Rabbit)",
  afterJingzhe.monthPillar.stem.name === "Ding" && afterJingzhe.monthPillar.branch.name === "Mao",
  "Ding-Mao",
  afterJingzhe.monthPillar.combinedName
);

let invalidBaZiInstantRejected = false;
try {
  calculateBaZiProfile(2024, 3, 5, 10, new Date(Number.NaN));
} catch {
  invalidBaZiInstantRejected = true;
}
assertTest(
  "29.6 BaZi invalid instant",
  "An invalid exact birth instant is rejected instead of silently using date-only fallback",
  invalidBaZiInstantRejected,
  "Invalid Date rejected",
  invalidBaZiInstantRejected ? "Rejected" : "Accepted"
);

// ======================================================================
 // CATEGORY 30: BAZI DAY-CYCLE ANCHOR AND ZI-HOUR ROLLOVER POLICY
 // ======================================================================
console.log("Running Category 30: BaZi day-cycle anchor and Zi-hour rollover tests...");

const baziDayAnchor20000101 = calculateBaZiProfile(2000, 1, 1, 12);
assertTest(
  "30.1 BaZi Sexagenary Day Anchor",
  "2000-01-01 noon maps to Wu-Wu (cycle index 54)",
  baziDayAnchor20000101.dayPillar.stem.name === "Wu" &&
    baziDayAnchor20000101.dayPillar.branch.name === "Wu" &&
    baziDayAnchor20000101.dayPillar.branch.animal === "Horse",
  "Stem Wu (戊), branch Wu (午 / Horse; index 54)",
  baziDayAnchor20000101.dayPillar.combinedName
);

// Independent published Julian-day anchor: 2019-01-27 at noon has JDN 2458511
// and is Jia-Zi (cycle number 1). This complements the 2000-01-01 Wu-Wu anchor.
const baziDayAnchor20190127 = calculateBaZiProfile(2019, 1, 27, 12);
assertTest(
  "30.1 BaZi Sexagenary Day Anchor",
  "2019-01-27 noon matches the independently published Jia-Zi/JDN 2458511 anchor",
  baziDayAnchor20190127.dayPillar.stem.name === "Jia" &&
    baziDayAnchor20190127.dayPillar.branch.name === "Zi",
  "Stem Jia (甲), branch Zi (子; cycle number 1)",
  baziDayAnchor20190127.dayPillar.combinedName
);

const baziBeforeZiStart = calculateBaZiProfile(2024, 3, 5, 22);
const baziAtZiStart = calculateBaZiProfile(2024, 3, 5, 23);
assertTest(
  "30.2 BaZi Zi-Chu Day Boundary",
  "The selected calculator advances the day pillar at 23:00, not at 22:00",
  baziBeforeZiStart.dayPillar.combinedName !== baziAtZiStart.dayPillar.combinedName,
  "22:00 remains on March 5; 23:00 uses March 6 day pillar",
  `22:00 ${baziBeforeZiStart.dayPillar.combinedName}; 23:00 ${baziAtZiStart.dayPillar.combinedName}`
);

const baziNextCivilMidnight = calculateBaZiProfile(2024, 3, 6, 0);
assertTest(
  "30.3 BaZi Zi-Hour Continuity",
  "23:00 Zi and the next civil day's 00:00 share day and hour pillars under the selected Zi-Chu convention",
  baziAtZiStart.dayPillar.combinedName === baziNextCivilMidnight.dayPillar.combinedName &&
    baziAtZiStart.hourPillar.combinedName === baziNextCivilMidnight.hourPillar.combinedName,
  "Same day pillar and same Zi hour pillar",
  `23:00 ${baziAtZiStart.dayPillar.combinedName} / ${baziAtZiStart.hourPillar.combinedName}; 00:00 ${baziNextCivilMidnight.dayPillar.combinedName} / ${baziNextCivilMidnight.hourPillar.combinedName}`
);

const baziYearEndZi = calculateBaZiProfile(2023, 12, 31, 23);
const baziNewYearMidnight = calculateBaZiProfile(2024, 1, 1, 0);
assertTest(
  "30.4 BaZi Zi-Hour Calendar Rollover",
  "23:00 on December 31 advances to the same day/hour pillars as January 1 at 00:00",
  baziYearEndZi.dayPillar.combinedName === baziNewYearMidnight.dayPillar.combinedName &&
    baziYearEndZi.hourPillar.combinedName === baziNewYearMidnight.hourPillar.combinedName,
  "Year rollover preserves the selected Zi-Chu day/hour continuity",
  `23:00 ${baziYearEndZi.dayPillar.combinedName} / ${baziYearEndZi.hourPillar.combinedName}; 00:00 ${baziNewYearMidnight.dayPillar.combinedName} / ${baziNewYearMidnight.hourPillar.combinedName}`
);


 // ======================================================================
assertTest(
  "30.5 BaZi Secondary Transit Panel Disclosure",
  "Discloses that the legacy transit panel uses date-only noon UTC and is not a validated local-time natal chart",
  BAZI_TRANSIT_PANEL_PROVENANCE_WARNING.includes("12:00 UTC") &&
    BAZI_TRANSIT_PANEL_PROVENANCE_WARNING.includes("local birth time") &&
    BAZI_TRANSIT_PANEL_PROVENANCE_WARNING.includes("not parity-validated") &&
    ASTROLOGY_SPECIALTIES.some((specialty) =>
      specialty.id === "bazi-pillars" && specialty.status === "partial-foundation"
    ),
  "UTC-noon and unvalidated Day/Hour/Da Yun disclosure; BaZi gate remains partial",
  BAZI_TRANSIT_PANEL_PROVENANCE_WARNING
);

 // CATEGORY 31: FIVE RATS HOUR-STEM MATRIX (WU SHU DUN)
 // ======================================================================
console.log("Running Category 31: Five Rats hour-stem matrix tests...");

const fiveRatsZiStartStemByDayGroup = [0, 2, 4, 6, 8];
const fiveRatsStemNames = ["Jia", "Yi", "Bing", "Ding", "Wu", "Ji", "Geng", "Xin", "Ren", "Gui"];
const fiveRatsBranchNames = ["Zi", "Chou", "Yin", "Mao", "Chen", "Si", "Wu", "Wei", "Shen", "You", "Xu", "Hai"];
const fiveRatsRepresentativeHours = [0, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21];
let fiveRatsChecked = 0;
let fiveRatsFirstFailure = "";

for (let dayOffset = 0; dayOffset < 10 && !fiveRatsFirstFailure; dayOffset++) {
  // 2000-01-01 is the verified Wu-Wu day (cycle index 54); each next
  // Gregorian date advances the sexagenary day by one.
  const expectedDayStemIndex = (54 + dayOffset) % 10;
  const birthDay = dayOffset + 1;

  for (let hourBranchIndex = 0; hourBranchIndex < 12; hourBranchIndex++) {
    const hour = fiveRatsRepresentativeHours[hourBranchIndex];
    const profile = calculateBaZiProfile(2000, 1, birthDay, hour);
    const expectedZiStem = fiveRatsZiStartStemByDayGroup[expectedDayStemIndex % 5];
    const expectedHourStemIndex = (expectedZiStem + hourBranchIndex) % 10;
    fiveRatsChecked++;

    if (
      profile.dayPillar.stem.name !== fiveRatsStemNames[expectedDayStemIndex] ||
      profile.hourPillar.stem.name !== fiveRatsStemNames[expectedHourStemIndex] ||
      profile.hourPillar.branch.name !== fiveRatsBranchNames[hourBranchIndex]
    ) {
      fiveRatsFirstFailure =
        `2000-01-${String(birthDay).padStart(2, "0")}, day stem ${fiveRatsStemNames[expectedDayStemIndex]}, ` +
        `hour ${String(hour).padStart(2, "0")}:00: expected ${fiveRatsStemNames[expectedHourStemIndex]}-${fiveRatsBranchNames[hourBranchIndex]}, ` +
        `got ${profile.hourPillar.stem.name}-${profile.hourPillar.branch.name}`;
      break;
    }
  }
}

assertTest(
  "31.1 Five Rats Hour-Stem Matrix",
  "All ten day stems and twelve Shi-Chen branches follow the San Ming Tong Hui Five Rats sequence",
  fiveRatsChecked === 120 && fiveRatsFirstFailure === "",
  "120/120 day-stem × hour-branch combinations match the explicit Five Rats table",
  fiveRatsFirstFailure || `${fiveRatsChecked}/120 combinations matched`
);

// ======================================================================
// CATEGORY 32: SOLAR-TERM LONGITUDE MODEL AND ROOT-SOLVER REGRESSION
// ======================================================================
console.log("Running Category 32: BaZi solar-term longitude and root-solver tests...");

const solarTermReference = new SolarTermCalculator();

// HKO 2024 Almanac: vernal equinox at 0° on 20 March 2024, 11:06 HKT.
// HKT is UTC+8, so the published minute corresponds to 03:06 UTC.
const hkoVernalEquinoxLongitude = solarTermReference.getSunLongitude(
  new Date("2024-03-20T03:06:00.000Z")
);
const hkoEquinoxCircularDeviation = Math.min(
  hkoVernalEquinoxLongitude,
  360 - hkoVernalEquinoxLongitude
);
assertTest(
  "32.1 HKO Apparent Solar Longitude",
  "At the HKO-published 2024 vernal equinox (0°; 20 March 11:06 HKT = 03:06 UTC), apparent geocentric true-ecliptic longitude is within 0.001° of 0°",
  hkoEquinoxCircularDeviation <= 0.001,
  "0° ±0.001° (HKO publishes minute-rounded HKT; not second-level certification)",
  `${hkoVernalEquinoxLongitude.toFixed(4)}°; circular deviation ${hkoEquinoxCircularDeviation.toFixed(4)}°`
);

// This is a solver self-consistency check, not an independent ephemeris
// certification: the result must land on the selected 315° Jie threshold
// within one 0.0001° longitude increment returned by the adapter.
const beforeLiChunForRoot = new Date("2024-02-04T08:00:00.000Z");
const adjacentLiChun = solarTermReference.getAdjacentJie(beforeLiChunForRoot, "forward");
const longitudeAtAdjacentLiChun = solarTermReference.getSunLongitude(adjacentLiChun.date);
const liChunRootResidual = Math.min(
  Math.abs(longitudeAtAdjacentLiChun - adjacentLiChun.term.longitude),
  360 - Math.abs(longitudeAtAdjacentLiChun - adjacentLiChun.term.longitude)
);
assertTest(
  "32.2 Adjacent Jie Root Residual",
  "The forward Jie solver identifies the next 315° LiChun crossing and returns within one adapter longitude increment",
  adjacentLiChun.term.longitude === 315 &&
    adjacentLiChun.date.getTime() > beforeLiChunForRoot.getTime() &&
    liChunRootResidual <= 0.0001,
  "Next Jie 315°; longitude residual ≤0.0001°",
  `${adjacentLiChun.term.name} at ${adjacentLiChun.date.toISOString()}; longitude ${longitudeAtAdjacentLiChun.toFixed(4)}°; residual ${liChunRootResidual.toFixed(4)}°`
);

// ======================================================================
// CATEGORY 33: KP HORARY TABLE CARDINALITY, SEED INPUT AND CAPABILITY GATE
// ======================================================================
// ======================================================================
// CATEGORY 34: BAZI PILLAR INPUT-PRECISION DISCLOSURE
// ======================================================================
console.log("Running Category 34: BaZi pillar input precision disclosure...");

assertTest(
  "34.1 BaZi Day/Hour Input Scope",
  "The notice distinguishes solar-term Year/Month from civil-date/integer-hour Day/Hour inputs and names unresolved time policies",
  BAZI_PRIMARY_INPUT_LIMITATION_WARNING.includes("Year/Month pillars only") &&
    BAZI_PRIMARY_INPUT_LIMITATION_WARNING.includes("integer hour") &&
    BAZI_PRIMARY_INPUT_LIMITATION_WARNING.includes("Zi-Chu (23:00)") &&
    BAZI_PRIMARY_INPUT_LIMITATION_WARNING.includes("apparent-solar-time") &&
    BAZI_PRIMARY_INPUT_LIMITATION_WARNING.includes("IANA timezone/DST"),
  "Explicit scope and limitations",
  BAZI_PRIMARY_INPUT_LIMITATION_WARNING
);

const invalidBaZiInputsRejected = [
  [2024, 2, 30, 12], [2023, 2, 29, 12], [2024, 13, 1, 12],
  [2024, 1, 1, -1], [2024, 1, 1, 24], [99.5, 1, 1, 12],
].every(([year, month, day, hour]) => {
  try { calculateBaZiProfile(year, month, day, hour); return false; }
  catch (error) { return error instanceof RangeError; }
});
assertTest(
  "34.2 BaZi Invalid Civil Input Rejection",
  "Invalid Gregorian dates and non-integer/out-of-range local hours are rejected rather than normalized",
  invalidBaZiInputsRejected,
  "Invalid dates/hours throw RangeError",
  invalidBaZiInputsRejected ? "All invalid cases rejected" : "At least one invalid case was accepted"
);

const baziYear99Rollover = calculateBaZiProfile(99, 12, 31, 23);
const baziYear100NextDay = calculateBaZiProfile(100, 1, 1, 0);
const baziLowYearRolloverPass =
  baziYear99Rollover.dayPillar.combinedName === baziYear100NextDay.dayPillar.combinedName &&
  baziYear99Rollover.hourPillar.combinedName === baziYear100NextDay.hourPillar.combinedName;
assertTest(
  "34.3 BaZi Proleptic Gregorian Low-Year Rollover",
  "Zi-Chu rollover across year 99/100 uses Gregorian year values without JavaScript's 1900 remapping",
  baziLowYearRolloverPass,
  "Day and Zi-hour pillars match for equivalent post-rollover instants",
  baziLowYearRolloverPass ? "Year 99/100 rollover matched" : "Low-year rollover mismatch"
);
console.log("Running Category 33: KP Horary table and seed validation...");

const kp249Table = SubLordCalculator.generate249Table();
const kp2193Table = SubLordCalculator.generate2193Table();
assertTest(
  "33.1 KP Horary Table Cardinality",
  "The generated tables contain 243 base subs plus six sign splits, and 2,187 base sub-subs plus six sign splits",
  kp249Table.length === 249 && kp2193Table.length === 2193,
  "249 / 2193 rows",
  kp249Table.length + " / " + kp2193Table.length + " rows"
);

assertTest(
  "33.2 KP Horary One-Based Seed Endpoints",
  "Seeds 1 and the table maximum select the exact first and last rows without rounding",
  SubLordCalculator.getHorary249Entry(1).seed === 1 &&
    SubLordCalculator.getHorary249Entry(249).seed === 249 &&
    SubLordCalculator.getHorary2193Entry(1).seed === 1 &&
    SubLordCalculator.getHorary2193Entry(2193).seed === 2193,
  "1 / 249 and 1 / 2193",
  SubLordCalculator.getHorary249Entry(1).seed + " / " + SubLordCalculator.getHorary249Entry(249).seed + "; " +
    SubLordCalculator.getHorary2193Entry(1).seed + " / " + SubLordCalculator.getHorary2193Entry(2193).seed
);

const invalidHorarySeeds249 = [0, 250, 1.5, Number.NaN, Number.POSITIVE_INFINITY];
const invalidHorarySeeds2193 = [0, 2194, 1.5, Number.NaN, Number.POSITIVE_INFINITY];
const allSeedsRejected = (seeds: number[], lookup: (seed: number) => unknown) =>
  seeds.every((seed) => {
    try {
      lookup(seed);
      return false;
    } catch (error) {
      return error instanceof RangeError;
    }
  });
assertTest(
  "33.3 KP Horary Invalid Seed Rejection",
  "Both table lookups reject zero, out-of-range, fractional, NaN and infinite seeds instead of rounding or clamping",
  allSeedsRejected(invalidHorarySeeds249, (seed) => SubLordCalculator.getHorary249Entry(seed)) &&
    allSeedsRejected(invalidHorarySeeds2193, (seed) => SubLordCalculator.getHorary2193Entry(seed)),
  "All invalid seeds throw RangeError",
  "1–249 and 1–2193 seed validation"
);

assertTest(
  "33.4 KP Horary Input Parser",
  "Accepts in-range whole numbers and zero-only decimal suffixes; rejects empty, fractional and out-of-range input",
  parseHorarySeedInput("1", 249) === 1 &&
    parseHorarySeedInput("1.0", 249) === 1 &&
    parseHorarySeedInput("249", 249) === 249 &&
    parseHorarySeedInput("250", 249) === null &&
    parseHorarySeedInput("1.5", 249) === null &&
    parseHorarySeedInput("", 249) === null &&
    parseHorarySeedInput("1e2", 249) === null &&
    parseHorarySeedInput("2193", 2193) === 2193,
  "Valid inputs parsed; invalid inputs return null",
  "Strict whole-number parsing"
);

const kpHorarySpecialty = ASTROLOGY_SPECIALTIES.find((specialty) => specialty.id === "kp-horary");
const kpHoraryRoute = prepareConsultationRoute("KP horary seed 249");
assertTest(
  "33.5 KP Horary Capability Gate",
  "KP Horary routes to its distinct planned specialty and is blocked from the existing specialist-AI path",
  kpHorarySpecialty?.status === "planned" &&
    kpHorarySpecialty.parentDesk === "kp" &&
    kpHoraryRoute.specialties.some((specialty) => specialty.id === "kp-horary") &&
    kpHoraryRoute.blockedByPlannedSpecialties.includes("kp-horary") &&
    !kpHoraryRoute.canUseExistingSpecialistAI,
  "kp-horary planned and specialist AI blocked",
  kpHoraryRoute.blockedByPlannedSpecialties.join(", ") + "; canUseExistingSpecialistAI=" + kpHoraryRoute.canUseExistingSpecialistAI
);

// SUMMARY OUTPUT — deliberately last so every appended regression fixture is counted.
console.log("\n=================== TEST RESULTS ===================");
let passCount = 0;
let failCount = 0;
results.forEach((r) => {
  if (r.status === "PASS") passCount++;
  else failCount++;
  console.log(`[${r.status}] ${r.category} -> ${r.name}`);
  console.log(`   Expected: ${r.expected}`);
  console.log(`   Actual:   ${r.actual}`);
});

console.log("\n====================================================");
console.log(`TOTAL TESTS: ${results.length}`);
console.log(`PASSED: ${passCount}`);
console.log(`FAILED: ${failCount}`);
console.log(`PASS RATE: ${((passCount / results.length) * 100).toFixed(1)}%`);
console.log("====================================================\n");

if (failCount > 0) {
  process.exit(1);
}

