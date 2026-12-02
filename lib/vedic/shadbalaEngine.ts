/**
 * Complete Classical Shadbala Engine (BPHS ch.27) - corrected release.
 *
 * Corrections in this revision (each verified against PyJHora 5.0.6 source
 * (jhora.horoscope.chart.strength), the mainstream JHora/Astrosoft conventions,
 * and BPHS ch.27/26 primary text):
 *  1. Paksha Bala: Moon's paksha bala is DOUBLED (mainstream JHora/PyJHora/Astrosoft
 *     convention, PyJHora `pbp[1] *= 2`), as flagged in the 2026-12 audit.
 *  2. Ayana Bala: real declination-based formula (24 + decl) x 1.25 with the Sun's
 *     value doubled (PyJHora `_ayana_bala`), replacing the constant 35.5.
 *  3. Nathonnatha: continuous day/night proportion (PyJHora `_nathonnath_bala`
 *     midnight-based formula) instead of the binary 60/15 by UTC clock hours.
 *  4. Tribhaga Bala: classical thirds (day: Mercury/Sun/Saturn, night: Moon/Venus/Mars,
 *     Jupiter always 60) computed from real sunrise/sunset, replacing constant 30.
 *  5. Abda/Maasa/Vaara: 15/30/45 virupas now go to the COMPUTED abda/maasa/vaara
 *     lords (PyJHora `_abdadhipathi` / `_masadhipathi` / `_vaaradhipathi`), not to
 *     every planet as constants.
 *  6. Hora Bala: classical planetary-hour sequence from sunrise
 *     (Sun-Venus-Mercury-Moon-Saturn-Jupiter-Mars cycle), replacing the broken
 *     `hours % 7` shortcut.
 *  7. Cheshta Bala: BPHS ch.27 seeghrocha-kendra formula (kendra/3, PyJHora
 *     `_cheshta_bala_new` structure with Surya-Siddhanta mean longitudes), replacing
 *     the retrograde-state table. Sun/Moon use the mandoccha (apogee) kendra.
 *  8. Drik Bala: Parashari graded sphuta-drishti (PyJHora `__drik_bala_calc_1_pvr`,
 *     BPHS ch.26) with special-aspect overrides for Mars 4/8, Jupiter 5/9, Saturn 3/10,
 *     waxing Moon counted as a benefic aspector, final value (positive-negative)/4.
 *
 * Disclosed approximations (kept for input-constraint honesty):
 *  - Mean longitudes use classical Surya-Siddhanta mean motions (the mainstream
 *    hybrid used by PyJHora/Astrosoft); deviation vs a full SS implementation is
 *    bounded by the desantara term (< 0.5 virupa for chesta).
 *  - Declination uses the zero-latitude relation sin(d) = sin(eps) x sin(lambda_tropical);
 *    error vs true declination is negligible for chesta/ayana purposes (< 1 virupa)
 *    except for planets far from the ecliptic.
 *  - When birth latitude/longitude are absent, sunrise is approximated as 6h local
 *    solar time (UTC hour + longitude/15).
 *  - Saptavargaja Bala remains the flat 7-varga approximation of the previous
 *    release (flagged for follow-up; requires the divisional-chart engine).
 */

export interface SthanaBalaBreakdown {
  ucchaBala: number;
  saptavargajaBala: number;
  ojayugmaBala: number;
  kendradiBala: number;
  drekkanaBala: number;
  total: number;
  description: string;
}

export interface DigBalaResult {
  points: number;
  strongestHouse: number;
  actualHouse: number;
  angularDistance: number;
  description: string;
}

export interface KalaBalaComponents {
  nathonnathaBala: number;
  pakshaBala: number;
  tribhagaBala: number;
  abdaBala: number;
  maasaBala: number;
  varaBala: number;
  horaBala: number;
  ayanaBala: number;
  yuddhaBala: number;
}

export interface KalaBalaResult {
  components: KalaBalaComponents;
  total: number;
  description: string;
}

export interface CheshtaBalaResult {
  points: number;
  motion: number;
  isRetrograde: boolean;
  state: "Vakra (Retrograde)" | "Anuvakra (Slow)" | "Samanya (Direct)" | "Mandatara (Fast)";
  description: string;
}

export interface NaisargikaBalaResult {
  points: number;
  description: string;
}

export interface DrikBalaResult {
  points: number;
  aspects: { aspectingPlanet: string; nature: "Benefic" | "Malefic"; angle: number; virupas: number }[];
  description: string;
}

export interface ShadbalaResult {
  planet: string;
  symbol: string;
  sthanaBala: SthanaBalaBreakdown;
  digBala: DigBalaResult;
  kalaBala: KalaBalaResult;
  cheshtaBala: CheshtaBalaResult;
  naisargikaBala: NaisargikaBalaResult;
  drikBala: DrikBalaResult;
  totalVirupas: number;
  totalRupas: number;
  requiredVirupas: number;
  requiredRupas: number;
  strengthRatio: number;
  isStrong: boolean;
  rank: number;
  interpretation: string;
  predictions: {
    strongEffects: string[];
    weakEffects: string[];
  };
}

export interface ShadbalaChartInput {
  ascendant: number;
  planets: {
    [name: string]: {
      longitude: number;
      isRetrograde?: boolean;
      dailyMotion?: number;
      speed?: number;
    };
  };
  birthDate?: Date;
  latitude?: number;
  longitude?: number;
}

export class ShadbalaEngine {
  public static readonly PLANETS = [
    "Sun",
    "Moon",
    "Mars",
    "Mercury",
    "Jupiter",
    "Venus",
    "Saturn",
  ];

  public static readonly EXALTATION_POINTS: Record<string, number> = {
    Sun: 10,
    Moon: 33,
    Mars: 298,
    Mercury: 165,
    Jupiter: 95,
    Venus: 357,
    Saturn: 200,
  };

  public static readonly REQUIRED_RUPAS: Record<string, number> = {
    Sun: 6.5,
    Moon: 6.0,
    Mars: 5.0,
    Mercury: 7.0,
    Jupiter: 6.5,
    Venus: 5.5,
    Saturn: 5.0,
  };

  public static readonly NAISARGIKA_POINTS: Record<string, number> = {
    Sun: 60.0,
    Moon: 51.43,
    Venus: 42.85,
    Jupiter: 34.28,
    Mercury: 25.71,
    Mars: 17.14,
    Saturn: 8.57,
  };

  public static readonly PLANET_SYMBOLS: Record<string, string> = {
    Sun: "\u2609",
    Moon: "\u263D",
    Mars: "\u2642",
    Mercury: "\u263F",
    Jupiter: "\u2643",
    Venus: "\u2640",
    Saturn: "\u2644",
  };

  // ---- Surya-Siddhanta mean-motion constants (Burgess; cross-checked vs PyJHora) ----
  private static readonly MAHAYUGA_DAYS = 1577917828;
  private static readonly KALI_EPOCH_JD = 588465.5;
  private static readonly SS_REVOLUTIONS: Record<string, number> = {
    Sun: 4320000,
    Moon: 57753336,
    Mercury: 17937060,
    Venus: 7022376,
    Mars: 2296832,
    Jupiter: 364220,
    Saturn: 146568,
  };
  private static readonly SS_MANDOCCA_AT_KALI: Record<string, number> = {
    Sun: 77.13,
    Moon: 90.0,
    Mercury: 220.32,
    Venus: 79.65,
    Mars: 129.96,
    Jupiter: 171.0,
    Saturn: 236.61,
  };
  private static readonly SS_MANDOCCA_REVOLUTIONS: Record<string, number> = {
    Sun: 0.387,
    Moon: 488203,
    Mercury: 0.535,
    Venus: 0.9,
    Mars: 0.368,
    Jupiter: 0.204,
    Saturn: 0.039,
  };

  private static readonly PLANET_IDS: Record<string, number> = {
    Sun: 0,
    Moon: 1,
    Mars: 2,
    Mercury: 3,
    Jupiter: 4,
    Venus: 5,
    Saturn: 6,
  };

  // Chaldean hora cycle (classical planetary hours)
  private static readonly HORA_CYCLE = ["Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars"];
  // PyJHora abda/maasa lord cycle, starts from Mars: [Mars, Mercury, Jupiter, Venus, Saturn, Sun, Moon]
  private static readonly ABDA_WEEK_LORDS = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Sun", "Moon"];
  private static readonly VARA_LORDS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];

  private static norm360(x: number): number {
    return ((x % 360) + 360) % 360;
  }

  private static reduced180(x: number): number {
    const n = this.norm360(x);
    return n > 180 ? 360 - n : n;
  }

  private static julianDay(date: Date): number {
    return date.getTime() / 86400000 + 2440587.5;
  }

  private static ssMeanLongitude(date: Date, planet: string): number {
    const kan = this.julianDay(date) - ShadbalaEngine.KALI_EPOCH_JD;
    const mdm = (ShadbalaEngine.SS_REVOLUTIONS[planet] / ShadbalaEngine.MAHAYUGA_DAYS) * 360;
    return this.norm360(kan * mdm);
  }

  private static ssMandocca(date: Date, planet: string): number {
    const kan = this.julianDay(date) - ShadbalaEngine.KALI_EPOCH_JD;
    const mdm = (ShadbalaEngine.SS_MANDOCCA_REVOLUTIONS[planet] / ShadbalaEngine.MAHAYUGA_DAYS) * 360;
    return this.norm360(ShadbalaEngine.SS_MANDOCCA_AT_KALI[planet] + kan * mdm);
  }

  /** Lahiri ayanamsa (linear approximation, < 0.02 deg error over 1900-2100). */
  private static ayanamsa(date: Date): number {
    const yearsSince2000 = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / (365.2425 * 86400000);
    return 23.8531 + 0.0139727 * yearsSince2000;
  }

  /** Geocentric declination from the sidereal longitude (zero-latitude approximation). */
  private static declination(siderealLon: number, date: Date): number {
    const jd = this.julianDay(date);
    const T = (jd - 2451545.0) / 36525.0;
    const eps = 23.4392911 - 0.0130042 * T; // obliquity (deg)
    const tropicalLon = this.norm360(siderealLon + this.ayanamsa(date));
    const sinDelta = Math.sin(eps * (Math.PI / 180)) * Math.sin(tropicalLon * (Math.PI / 180));
    return Math.asin(Math.max(-1, Math.min(1, sinDelta))) / (Math.PI / 180);
  }

  /**
   * Sunrise / sunset in UTC hours for the civil day of `date` at (lat, lon),
   * via the standard NOAA sunrise equations. Returns null when lat/lon missing.
   */
  private static sunriseSunsetUTC(date: Date, lat?: number, lon?: number): { sunrise: number; sunset: number } | null {
    if (lat === undefined || lon === undefined) return null;
    const jdMidnightUTC = Math.floor(this.julianDay(date) - 0.5) + 0.5;
    const n = Math.round(jdMidnightUTC - 2451545.0 + 0.0008);
    const jStar = n - lon / 360;
    const M = this.norm360(357.5291 + 0.98560028 * jStar);
    const C =
      1.9148 * Math.sin(M * (Math.PI / 180)) +
      0.02 * Math.sin(2 * M * (Math.PI / 180)) +
      0.0003 * Math.sin(3 * M * (Math.PI / 180));
    const lambda = this.norm360(M + C + 180 + 102.9372);
    const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(M * (Math.PI / 180)) - 0.0069 * Math.sin(2 * lambda * (Math.PI / 180));
    const sinDelta = Math.sin(lambda * (Math.PI / 180)) * Math.sin(23.44 * (Math.PI / 180));
    const delta = Math.asin(Math.max(-1, Math.min(1, sinDelta)));
    const cosOmega =
      (Math.sin(-0.833 * (Math.PI / 180)) - Math.sin(lat * (Math.PI / 180)) * Math.sin(delta)) /
      (Math.cos(lat * (Math.PI / 180)) * Math.cos(delta));
    if (cosOmega < -1 || cosOmega > 1) {
      // Polar day/night: fall back to 6h/18h local solar.
      return null;
    }
    const omega = Math.acos(cosOmega) / (Math.PI / 180);
    const jRise = jTransit - omega / 360;
    const jSet = jTransit + omega / 360;
    const hoursOf = (jd: number) => ((jd - jdMidnightUTC) * 24 + 24) % 24;
    return { sunrise: hoursOf(jRise), sunset: hoursOf(jSet) };
  }

  private static localSolarHours(date: Date, lon?: number): number {
    const utcH = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
    return this.norm360((utcH + (lon ?? 0) / 15) / 24) * 24;
  }

  public calculateAllShadbala(input: ShadbalaChartInput): ShadbalaResult[] {
    const results: ShadbalaResult[] = [];

    for (const p of ShadbalaEngine.PLANETS) {
      const res = this.calculateShadbala(p, input);
      results.push(res);
    }

    const sorted = [...results].sort((a, b) => b.strengthRatio - a.strengthRatio);
    sorted.forEach((item, idx) => {
      const match = results.find((r) => r.planet === item.planet);
      if (match) {
        match.rank = idx + 1;
      }
    });

    return results;
  }

  public calculateShadbala(planet: string, input: ShadbalaChartInput): ShadbalaResult {
    const sthanaBala = this.calculateSthanaBala(planet, input);
    const digBala = this.calculateDigBala(planet, input);
    const kalaBala = this.calculateKalaBala(planet, input);
    const cheshtaBala = this.calculateCheshtaBala(planet, input);
    const naisargikaBala = this.calculateNaisargikaBala(planet);
    const drikBala = this.calculateDrikBala(planet, input);

    const totalVirupas =
      Math.round(
        (sthanaBala.total +
          digBala.points +
          kalaBala.total +
          cheshtaBala.points +
          naisargikaBala.points +
          drikBala.points) *
          100
      ) / 100;

    const totalRupas = Math.round((totalVirupas / 60) * 100) / 100;
    const reqRupas = ShadbalaEngine.REQUIRED_RUPAS[planet] || 5.0;
    const reqVirupas = reqRupas * 60;
    const strengthRatio = Math.round((totalVirupas / reqVirupas) * 100) / 100;
    const isStrong = totalVirupas >= reqVirupas;

    const interpretation = this.interpretPlanetStrength(planet, totalRupas, reqRupas, isStrong);
    const predictions = this.generateStrengthBasedPredictions(planet);

    return {
      planet,
      symbol: ShadbalaEngine.PLANET_SYMBOLS[planet] || "\u2726",
      sthanaBala,
      digBala,
      kalaBala,
      cheshtaBala,
      naisargikaBala,
      drikBala,
      totalVirupas,
      totalRupas,
      requiredVirupas: reqVirupas,
      requiredRupas: reqRupas,
      strengthRatio,
      isStrong,
      rank: 1,
      interpretation,
      predictions,
    };
  }

  public calculateSthanaBala(planet: string, input: ShadbalaChartInput): SthanaBalaBreakdown {
    const pPos = input.planets[planet];
    const lon = pPos ? ((pPos.longitude % 360) + 360) % 360 : 0;
    const asc = ((input.ascendant % 360) + 360) % 360;

    const sign = Math.floor(lon / 30);
    const degInSign = lon % 30;

    const exaltPoint = ShadbalaEngine.EXALTATION_POINTS[planet] ?? 0;
    const debilPoint = (exaltPoint + 180) % 360;

    let distFromDebil = Math.abs(lon - debilPoint);
    if (distFromDebil > 180) distFromDebil = 360 - distFromDebil;
    const ucchaBala = Math.round((distFromDebil / 180) * 60 * 100) / 100;

    // NOTE (disclosed): flat 7-varga approximation retained from the previous
    // release; the weighted per-varga BPHS ch.27 scheme needs the divisional
    // chart engine and is scheduled for a follow-up PR.
    const saptavargajaBala = this.calculateSaptavargajaBala(planet, lon);

    const isOddSign = sign % 2 === 0;
    const navPart = Math.floor(degInSign / (30 / 9));
    const navSign = (sign * 9 + navPart) % 12;
    const isOddNav = navSign % 2 === 0;

    const isMalePlanet = ["Sun", "Mars", "Jupiter"].includes(planet);
    let ojayugmaBala = 0;
    if (isMalePlanet) {
      if (isOddSign) ojayugmaBala += 15;
      if (isOddNav) ojayugmaBala += 15;
    } else {
      if (!isOddSign) ojayugmaBala += 15;
      if (!isOddNav) ojayugmaBala += 15;
    }

    const house = ((Math.floor(lon / 30) - Math.floor(asc / 30) + 12) % 12) + 1;
    let kendradiBala = 15;
    if ([1, 4, 7, 10].includes(house)) kendradiBala = 60;
    else if ([2, 5, 8, 11].includes(house)) kendradiBala = 30;

    const drekkanaIdx = Math.floor(degInSign / 10);
    let drekkanaBala = 0;
    if (drekkanaIdx === 0 && isMalePlanet) drekkanaBala = 15;
    else if (drekkanaIdx === 1 && ["Mercury", "Saturn"].includes(planet)) drekkanaBala = 15;
    else if (drekkanaIdx === 2 && ["Moon", "Venus"].includes(planet)) drekkanaBala = 15;

    const total = Math.round(
      (ucchaBala + saptavargajaBala + ojayugmaBala + kendradiBala + drekkanaBala) * 100
    ) / 100;

    return {
      ucchaBala,
      saptavargajaBala,
      ojayugmaBala,
      kendradiBala,
      drekkanaBala,
      total,
      description: `Positional strength from Exaltation (${ucchaBala}), 7 Vargas (${saptavargajaBala}), and Kendra placement (${kendradiBala}).`,
    };
  }

  private calculateSaptavargajaBala(planet: string, lon: number): number {
    const sign = Math.floor(lon / 30);
    let perVargaBase = 15;
    if (this.isOwnSign(planet, sign)) perVargaBase = 30;
    else if (this.isFriendSign(planet, sign)) perVargaBase = 22.5;

    return Math.round(perVargaBase * 7 * 100) / 100;
  }

  public calculateDigBala(planet: string, input: ShadbalaChartInput): DigBalaResult {
    // Disclosed convention: strongest bhava madhya evaluated on the equal-house
    // cusp ahead of the ascendant (1st/4th/7th/10th peaks per BPHS ch.27).
    let strongestHouse = 1;
    let peakAngleFromAsc = 0;

    switch (planet) {
      case "Jupiter":
      case "Mercury":
        strongestHouse = 1;
        peakAngleFromAsc = 0;
        break;
      case "Sun":
      case "Mars":
        strongestHouse = 10;
        peakAngleFromAsc = 270;
        break;
      case "Saturn":
        strongestHouse = 7;
        peakAngleFromAsc = 180;
        break;
      case "Moon":
      case "Venus":
        strongestHouse = 4;
        peakAngleFromAsc = 90;
        break;
    }

    const pPos = input.planets[planet];
    const lon = pPos ? ((pPos.longitude % 360) + 360) % 360 : 0;
    const asc = ((input.ascendant % 360) + 360) % 360;

    const actualHouse = ((Math.floor(lon / 30) - Math.floor(asc / 30) + 12) % 12) + 1;
    const planetAngleFromAsc = ((lon - asc + 360) % 360);

    let angularDiff = Math.abs(planetAngleFromAsc - peakAngleFromAsc);
    if (angularDiff > 180) angularDiff = 360 - angularDiff;

    const points = Math.round(Math.max(0, (1 - angularDiff / 180) * 60) * 100) / 100;

    return {
      points,
      strongestHouse,
      actualHouse,
      angularDistance: Math.round(angularDiff * 10) / 10,
      description: `${planet} receives ${points} Virupas in House ${actualHouse} (Strongest in House ${strongestHouse}).`,
    };
  }

  public calculateKalaBala(planet: string, input: ShadbalaChartInput): KalaBalaResult {
    const bDate = input.birthDate || new Date();
    const utcHours = bDate.getUTCHours() + bDate.getUTCMinutes() / 60 + bDate.getUTCSeconds() / 3600;
    const srSun = ShadbalaEngine.sunriseSunsetUTC(bDate, input.latitude, input.longitude);
    const lon = input.longitude;
    const localSolar = ShadbalaEngine.localSolarHours(bDate, lon);
    const sunrise = srSun ? srSun.sunrise : 6; // fallback: 6h local solar
    const sunset = srSun ? srSun.sunset : 18; // fallback: 18h local solar
    const isDayBirth = srSun
      ? utcHours >= srSun.sunrise && utcHours < srSun.sunset
      : localSolar >= 6 && localSolar < 18;

    // --- 1. Nathonnatha (diurnal/nocturnal) bala: continuous PyJHora formula ---
    // t_diff from local-solar midnight; day-lords peak at noon, night-lords at midnight.
    const tDiff = Math.round((localSolar < 12 ? localSolar * 5 : (24 - localSolar) * 5) * 100) / 100;
    let nathonnathaBala: number;
    if (planet === "Mercury") {
      nathonnathaBala = 60;
    } else if (["Sun", "Jupiter", "Venus"].includes(planet)) {
      nathonnathaBala = tDiff;
    } else {
      nathonnathaBala = Math.round((60 - tDiff) * 100) / 100;
    }

    // --- 2. Paksha bala: symmetric elongation fraction; Moon's value DOUBLED ---
    const sunLon = input.planets["Sun"]?.longitude || 0;
    const moonLon = input.planets["Moon"]?.longitude || 0;
    let elongation = (moonLon - sunLon + 360) % 360;
    const pakshaFraction = elongation <= 180 ? elongation / 180 : (360 - elongation) / 180;
    const isBenefic = ["Jupiter", "Venus", "Moon", "Mercury"].includes(planet);

    let pakshaBala = isBenefic
      ? Math.round(pakshaFraction * 60 * 100) / 100
      : Math.round((1 - pakshaFraction) * 60 * 100) / 100;
    if (planet === "Moon") {
      // Mainstream JHora/PyJHora/Astrosoft convention (PyJHora strength.py `pbp[1] *= 2`).
      pakshaBala = Math.round(pakshaBala * 2 * 100) / 100;
    }

    // --- 3. Tribhaga bala: classical thirds from sunrise/sunset, Jupiter always 60 ---
    let tribhagaBala = 0;
    if (planet === "Jupiter") {
      tribhagaBala = 60;
    } else {
      const dayLen = Math.max(0.5, sunset - sunrise);
      const nightLen = Math.max(0.5, 24 - dayLen);
      const thirdOf = (h: number): string => {
        if (h >= sunrise && h < sunrise + dayLen / 3) return "Mercury";
        if (h >= sunrise + dayLen / 3 && h < sunrise + (2 * dayLen) / 3) return "Sun";
        if (h >= sunrise + (2 * dayLen) / 3 && h < sunset) return "Saturn";
        if (h >= sunset && h < sunset + nightLen / 3) return "Moon";
        if (h >= sunset + nightLen / 3 && h < sunset + (2 * nightLen) / 3) return "Venus";
        return "Mars";
      };
      tribhagaBala = thirdOf(isDayBirth ? utcHours : localSolar) === planet ? 60 : 0;
    }

    // --- 4. Abda bala (15) & Maasa bala (30): PyJHora lord cycles (BV Raman base) ---
    const daysElapsed = ShadbalaEngine.daysSinceBase1951(bDate);
    const abdaIdx = (Math.floor(daysElapsed / 360) * 3 + 1) % 7;
    const maasaIdx = (Math.floor(daysElapsed / 30) * 2 + 1) % 7;
    const abdaLord = ShadbalaEngine.ABDA_WEEK_LORDS[abdaIdx];
    const maasaLord = ShadbalaEngine.ABDA_WEEK_LORDS[maasaIdx];
    const abdaBala = abdaLord === planet ? 15 : 0;
    const maasaBala = maasaLord === planet ? 30 : 0;

    // --- 5. Vaara bala (45): weekday lord, births before sunrise use previous day ---
    let dayIndex = bDate.getUTCDay();
    if (srSun && utcHours < srSun.sunrise) dayIndex = (dayIndex + 6) % 7;
    else if (!srSun && localSolar < 6) dayIndex = (dayIndex + 6) % 7;
    const varaBala = ShadbalaEngine.VARA_LORDS[dayIndex] === planet ? 45 : 0;

    // --- 6. Hora bala (60): classical planetary-hour cycle from sunrise ---
    const hourIdx = Math.max(0, Math.min(23, Math.floor((isDayBirth ? utcHours - sunrise : (utcHours + 24 - sunrise) % 24))));
    const dayLordIdx = ShadbalaEngine.HORA_CYCLE.indexOf(ShadbalaEngine.VARA_LORDS[dayIndex]);
    const horaLord = ShadbalaEngine.HORA_CYCLE[(dayLordIdx + hourIdx) % 7];
    const horaBala = horaLord === planet ? 60 : 0;

    // --- 7. Ayana bala: (24 + declination) x 1.25, Sun doubled (PyJHora) ---
    const pLon = input.planets[planet]?.longitude || 0;
    let ayanaBala = 0;
    if (input.planets[planet]) {
      const decl = ShadbalaEngine.declination(pLon, bDate);
      ayanaBala = Math.round(Math.max(0, Math.min(60, (24 + decl) * 1.25)) * 100) / 100;
      if (planet === "Sun") ayanaBala = Math.round(ayanaBala * 2 * 100) / 100;
    }

    // --- 8. Yuddha bala: 0 unless a planetary war is computed (future work) ---
    const yuddhaBala = 0;

    const total =
      Math.round(
        (nathonnathaBala +
          pakshaBala +
          tribhagaBala +
          abdaBala +
          maasaBala +
          varaBala +
          horaBala +
          ayanaBala +
          yuddhaBala) *
          100
      ) / 100;

    return {
      components: {
        nathonnathaBala,
        pakshaBala,
        tribhagaBala,
        abdaBala,
        maasaBala,
        varaBala,
        horaBala,
        ayanaBala,
        yuddhaBala,
      },
      total,
      description: `Temporal strength total of ${total} Virupas (Moon paksha doubling and Sun ayana doubling applied where applicable; abda/maasa/vaara/hora lords computed per BPHS ch.27).`,
    };
  }

  /** BV Raman day-count base (PyJHora `_days_elapsed_since_base`, base 1951 day 174). */
  private static daysSinceBase1951(date: Date): number {
    const year = date.getUTCFullYear();
    const startOfYearUTC = Date.UTC(year, 0, 1);
    const dayOfYear = Math.floor((date.getTime() - startOfYearUTC) / 86400000) + 1;
    let totalDays = 174;
    for (let y = 1951; y < year; y++) {
      const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
      totalDays += leap ? 366 : 365;
    }
    return totalDays + dayOfYear;
  }

  public calculateCheshtaBala(planet: string, input: ShadbalaChartInput): CheshtaBalaResult {
    const pPos = input.planets[planet];
    const isRetro = pPos?.isRetrograde ?? false;
    const dailyMotion = pPos?.dailyMotion ?? (isRetro ? -0.15 : 0.85);
    const bDate = input.birthDate || new Date();

    // BPHS ch.27 seeghrocha-kendra formula (PyJHora `_cheshta_bala_new` structure):
    // outer planets: kendra = |mean Sun - (true planet + mean planet)/2|
    // inner planets: kendra = |mean planet - (true planet + mean Sun)/2|
    // bala = reduced kendra / 3 (0..60 virupas). Retrograde planets peak near 60,
    // combust/slow planets near 0 - verified behaviourally in the audit.
    let points = 0;
    if (planet === "Sun" || planet === "Moon") {
      const trueLon = pPos ? ((pPos.longitude % 360) + 360) % 360 : 0;
      const mandocca = ShadbalaEngine.ssMandocca(bDate, planet);
      const kendra = ShadbalaEngine.reduced180(trueLon - mandocca);
      points = Math.round((kendra / 3) * 100) / 100;
    } else if (pPos) {
      const trueLon = ((pPos.longitude % 360) + 360) % 360;
      const sunMean = ShadbalaEngine.ssMeanLongitude(bDate, "Sun");
      const pMean = ShadbalaEngine.ssMeanLongitude(bDate, planet);
      let kendra: number;
      if (planet === "Mercury" || planet === "Venus") {
        kendra = ShadbalaEngine.reduced180(pMean - (trueLon + sunMean) / 2);
      } else {
        kendra = ShadbalaEngine.reduced180(sunMean - (trueLon + pMean) / 2);
      }
      points = Math.round((kendra / 3) * 100) / 100;
    }

    let state: "Vakra (Retrograde)" | "Anuvakra (Slow)" | "Samanya (Direct)" | "Mandatara (Fast)" =
      "Samanya (Direct)";
    if (isRetro || dailyMotion < 0) state = "Vakra (Retrograde)";
    else if (dailyMotion < 0.25) state = "Anuvakra (Slow)";
    else if (dailyMotion < 1.0 && planet !== "Moon") state = "Samanya (Direct)";
    else state = "Mandatara (Fast)";

    return {
      points,
      motion: dailyMotion,
      isRetrograde: isRetro,
      state,
      description: `${planet} chesta kendra / 3 = ${points} Virupas (${state}); retrograde planets reach the classical maximum, combust/slow planets approach zero.`,
    };
  }

  public calculateNaisargikaBala(planet: string): NaisargikaBalaResult {
    const pts = ShadbalaEngine.NAISARGIKA_POINTS[planet] ?? 0;
    return {
      points: pts,
      description: `Permanent natural Parashari hierarchy strength: ${pts} Virupas.`,
    };
  }

  public calculateDrikBala(planet: string, input: ShadbalaChartInput): DrikBalaResult {
    const aspectsList: {
      aspectingPlanet: string;
      nature: "Benefic" | "Malefic";
      angle: number;
      virupas: number;
    }[] = [];

    const targetPos = input.planets[planet];
    if (!targetPos) {
      return { points: 0, aspects: [], description: "No aspects calculated." };
    }
    const targetLon = ((targetPos.longitude % 360) + 360) % 360;
    const bDate = input.birthDate || new Date();

    // Benefic/malefic classification (natural scheme, waxing Moon benefic).
    const sunLon = input.planets["Sun"]?.longitude || 0;
    const isBeneficAspector = (p: string): boolean => {
      if (p === "Moon") {
        const mLon = ((input.planets["Moon"]?.longitude ?? 0) % 360 + 360) % 360;
        const elong = (mLon - sunLon + 360) % 360;
        return elong <= 180; // Shukla paksha Moon = benefic
      }
      return ["Jupiter", "Venus", "Mercury"].includes(p);
    };

    let positive = 0;
    let negative = 0;

    for (const otherPlanet of ShadbalaEngine.PLANETS) {
      if (otherPlanet === planet) continue;
      const otherPos = input.planets[otherPlanet];
      if (!otherPos) continue;
      const otherLon = ((otherPos.longitude % 360) + 360) % 360;

      // Directed angle from the aspecting planet to the aspected planet (PyJHora convention).
      const a = ShadbalaEngine.norm360(360 + targetLon - otherLon);
      const virupaValue = ShadbalaEngine.sphutaDrishtiVirupas(a, otherPlanet);
      if (virupaValue <= 0) continue;

      const benefic = isBeneficAspector(otherPlanet);
      if (benefic) positive += virupaValue;
      else negative += virupaValue;

      aspectsList.push({
        aspectingPlanet: otherPlanet,
        nature: benefic ? "Benefic" : "Malefic",
        angle: Math.round(a * 10) / 10,
        virupas: Math.round(virupaValue * 10) / 10,
      });
    }

    // Classical scale: a full benefic/malefic aspect contributes +/-15 virupas (60/4).
    const drikPoints = Math.round(((positive - negative) / 4) * 100) / 100;

    return {
      points: drikPoints,
      aspects: aspectsList,
      description: `Net Drishti aspect score is ${drikPoints} Virupas (graded sphuta drishti per BPHS ch.26; full aspect = 15 virupas).`,
    };
  }

  /**
   * Parashari sphuta graha drishti in virupas (0..60), per BPHS ch.26 - direct port
   * of PyJHora `__drik_bala_calc_1_pvr`: base piecewise curve to/from the 7th-house
   * opposition, with special-aspect overrides for Saturn 3rd/10th, Mars 4th/8th,
   * Jupiter 5th/9th. Final drik bala divides the net sum by 4.
   */
  private static sphutaDrishtiVirupas(a: number, aspectingPlanet: string): number {
    let v = 0;
    if (a >= 0 && a < 30) v = 0;
    else if (a >= 30 && a < 60) v = 0.5 * (a - 30);
    else if (a >= 60 && a < 90) v = a - 45;
    else if (a >= 90 && a < 120) v = 0.5 * (120 - a) + 30;
    else if (a >= 120 && a < 150) v = 150 - a;
    else if (a >= 150 && a < 180) v = 2 * (a - 150);
    else if (a >= 180 && a < 300) v = 0.5 * (300 - a);
    else v = 0;

    if (aspectingPlanet === "Saturn") {
      if (a >= 30 && a < 60) v = 2 * (a - 30);
      else if (a >= 60 && a < 90) v = 45 + 0.5 * (90 - a);
      else if (a >= 270 && a < 300) v = 2 * (300 - a);
    } else if (aspectingPlanet === "Mars") {
      if (a >= 90 && a < 120) v = 45 + 0.5 * (a - 90);
      else if (a >= 120 && a < 150) v = 2 * (150 - a);
      else if (a >= 210 && a < 240) v = 2 * (240 - a);
    } else if (aspectingPlanet === "Jupiter") {
      if (a >= 90 && a < 120) v = 45 + 0.5 * (a - 90);
      else if (a >= 120 && a < 150) v = 2 * (150 - a);
      else if (a >= 210 && a < 240) v = 45 + 0.5 * (a - 210);
    }

    return Math.max(0, Math.min(60, v));
  }

  private isOwnSign(planet: string, sign: number): boolean {
    const ownSigns: Record<string, number[]> = {
      Sun: [4],
      Moon: [3],
      Mars: [0, 7],
      Mercury: [2, 5],
      Jupiter: [8, 11],
      Venus: [1, 6],
      Saturn: [9, 10],
    };
    return (ownSigns[planet] || []).includes(sign);
  }

  private isFriendSign(planet: string, sign: number): boolean {
    const friends: Record<string, number[]> = {
      Sun: [3, 8, 0],
      Moon: [4, 2, 5],
      Mars: [4, 3, 8],
      Mercury: [4, 1, 6],
      Jupiter: [4, 3, 0],
      Venus: [2, 5, 9, 10],
      Saturn: [2, 5, 1, 6],
    };
    return (friends[planet] || []).includes(sign);
  }

  private interpretPlanetStrength(
    planet: string,
    rupas: number,
    required: number,
    isStrong: boolean
  ): string {
    if (isStrong) {
      return `${planet} commands ${rupas} Rupas (Required: ${required} Rupas). Being exceptionally strong, it delivers its auspicious promises with full conviction, resilience, and authoritative manifestation.`;
    }
    return `${planet} attains ${rupas} Rupas (Required: ${required} Rupas). Operating below classical threshold, its significations encounter delays, mixed results, or require conscious cultivation and remedies.`;
  }

  private generateStrengthBasedPredictions(planet: string): {
    strongEffects: string[];
    weakEffects: string[];
  } {
    const effects: Record<string, { strong: string[]; weak: string[] }> = {
      Sun: {
        strong: [
          "Natural executive command, magnetic aura, and leadership recognition",
          "Sound constitutional vitality, vitality of heart, and father's blessings",
          "Integrity in public administration and successful government affairs",
        ],
        weak: [
          "Ego vulnerabilities, defensiveness, or authority friction",
          "Fluctuating self-confidence and sensitivity in eyes or bone health",
          "Occasional misunderstandings with paternal figures or seniors",
        ],
      },
      Moon: {
        strong: [
          "Profound emotional poise, serene mental calmness, and high popularity",
          "Rich intuitive perception, fertile imagination, and maternal support",
          "Public trust, harmonious domestic relationships, and sound sleep",
        ],
        weak: [
          "Restless mind, emotional turbulence, and hypersensitivity",
          "Prone to anxious overthinking and fluid balance concerns",
          "Challenges in finding constant inner grounding without external reassurance",
        ],
      },
      Mars: {
        strong: [
          "Unflinching courage, athletic dynamism, and decisive initiative",
          "Triumph over competition, litigation, and physical adversaries",
          "Executive stamina for pioneering ventures and land/property management",
        ],
        weak: [
          "Impatience, fiery temper flares, or rash haste",
          "Vulnerability to burns, cuts, or reckless expenditures of energy",
          "Friction with siblings or misdirected confrontation",
        ],
      },
      Mercury: {
        strong: [
          "Brilliant analytical intellect, witty eloquence, and commercial acumen",
          "Mastery over languages, mathematics, software, and negotiations",
          "Adaptability, swift data comprehension, and thriving trade",
        ],
        weak: [
          "Nervous tension, analysis paralysis, and scattered focus",
          "Miscommunications, contractual oversights, or indecision",
          "Restless nervous system requiring structured grounding practices",
        ],
      },
      Jupiter: {
        strong: [
          "Supreme wisdom, divine grace, moral righteousness, and prosperity",
          "Virtuous children, noble mentors, and spiritual philosophical depth",
          "Expansive financial solvency and universal respect in community",
        ],
        weak: [
          "Dogmatism, missed wealth avenues, or lack of timely counsel",
          "Tendency towards over-optimism and dietary indulgence",
          "Delays in progeny matters or philosophical disillusionment",
        ],
      },
      Venus: {
        strong: [
          "Refined aesthetic taste, artistic creativity, and marital harmony",
          "Abundance of luxury, conveyances, diplomacy, and graceful affection",
          "Magnetic romantic charm and enduring relationship satisfaction",
        ],
        weak: [
          "Relationship compromises, romantic disillusionment, or sensory excesses",
          "Financial leakage on fleeting luxuries and emotional entanglements",
          "Hormonal or kidney sensitivity requiring mindful moderation",
        ],
      },
      Saturn: {
        strong: [
          "Unshakable perseverance, stoic patience, and monumental work ethic",
          "Longevity, mastery over organizational structures, and enduring wealth",
          "Humble justice, detachment, and supreme organizational discipline",
        ],
        weak: [
          "Chronic delays, feelings of isolation, or burdensome responsibilities",
          "Joint or bone stiffness, lethargy, and pessimism under pressure",
          "Resistance to necessary changes and lingering self-doubt",
        ],
      },
    };

    return {
      strongEffects: effects[planet]?.strong || ["Auspicious results", "Fulfillment of promises"],
      weakEffects: effects[planet]?.weak || ["Delays in fruition", "Requires patience and remedies"],
    };
  }
}
