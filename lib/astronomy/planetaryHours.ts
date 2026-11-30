/**
 * Traditional Planetary Hours and Day Ruler Calculator
 * Calculates unequal day and night hours based on local sunrise and sunset
 * using the classical Chaldean order of planetary rulership.
 */

export interface PlanetaryHour {
  hourNumber: number; // 1 to 12
  isDayHour: boolean;
  ruler: string;
  rulerSymbol: string;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  isCurrentBirthHour: boolean;
}

export type SolarHorizonTimes =
  | { status: "normal"; sunrise: number; sunset: number }
  | { status: "polar-day" | "polar-night"; sunrise: null; sunset: null };

export interface PlanetaryHoursResult {
  dayRuler: string;
  dayRulerSymbol: string;
  nightRuler: string;
  currentHourRuler: string;
  currentHourRulerSymbol: string;
  birthHourNumber: number;
  isBirthInDaytime: boolean;
  sunriseTime: string;
  sunsetTime: string;
  dayHourDurationMinutes: number;
  nightHourDurationMinutes: number;
  hours: PlanetaryHour[];
}

export const CHALDEAN_ORDER = [
  "Saturn",
  "Jupiter",
  "Mars",
  "Sun",
  "Venus",
  "Mercury",
  "Moon",
] as const;

export const DAY_RULERS = [
  { day: "Sunday", ruler: "Sun", symbol: "☉" },
  { day: "Monday", ruler: "Moon", symbol: "☽" },
  { day: "Tuesday", ruler: "Mars", symbol: "♂" },
  { day: "Wednesday", ruler: "Mercury", symbol: "☿" },
  { day: "Thursday", ruler: "Jupiter", symbol: "♃" },
  { day: "Friday", ruler: "Venus", symbol: "♀" },
  { day: "Saturday", ruler: "Saturn", symbol: "♄" },
] as const;

const PLANET_SYMBOLS: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mars: "♂",
  Mercury: "☿",
  Jupiter: "♃",
  Venus: "♀",
  Saturn: "♄",
};

function createUtcCivilDate(year: number, month: number, day: number): Date {
  if (
    !Number.isInteger(year) || year < 1 || year > 9999 ||
    !Number.isInteger(month) || month < 1 || month > 12 ||
    !Number.isInteger(day) || day < 1 || day > 31
  ) {
    throw new RangeError("Date must use an integer Gregorian year (1–9999), month (1–12) and day (1–31).");
  }

  // setUTCFullYear avoids Date.UTC's legacy remapping of years 0–99 to 1900–1999.
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  // Date setters normalize overflow (for example, February 30); reject rather than roll over.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError("The supplied date does not exist in the proleptic Gregorian calendar.");
  }
  return date;
}

function validateSolarLocation(latitude: number, longitude: number, timezoneOffsetHours: number): void {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError("Latitude must be finite and between -90 and +90 degrees.");
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new RangeError("Longitude must be finite, east-positive, and between -180 and +180 degrees.");
  }
  // Supported input range follows the USNO Astronomical Applications API convention.
  if (!Number.isFinite(timezoneOffsetHours) || timezoneOffsetHours < -12 || timezoneOffsetHours > 14) {
    throw new RangeError("UTC offset must be finite and east-positive, between -12 and +14 hours.");
  }
}

export class PlanetaryHoursCalculator {
  /**
   * Approximate sunrise and sunset in local clock time.
   * Includes longitude, timezone meridian and a low-order equation of time;
   * this remains an approximation, not an ephemeris-grade horizon solution.
   */
  public calculateSunTimes(
    year: number,
    month: number,
    day: number,
    latitude: number,
    longitude: number = 0,
    timezoneOffsetHours: number = 0
  ): SolarHorizonTimes {
    // Validate before deriving day-of-year; JavaScript Date constructors otherwise roll invalid dates forward.
    const targetDate = createUtcCivilDate(year, month, day);
    validateSolarLocation(latitude, longitude, timezoneOffsetHours);
    const startOfYear = new Date(targetDate.getTime());
    startOfYear.setUTCMonth(0, 1);
    const dayOfYear = Math.floor((targetDate.getTime() - startOfYear.getTime()) / 86400000) + 1;

    // NOAA GML fractional-year model, evaluated at local noon (h = 12).
    // The Gregorian leap-year length is required by the published gamma formula.
    const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInYear = isLeapYear ? 366 : 365;
    const gamma = (2 * Math.PI / daysInYear) * (dayOfYear - 1);

    const equationOfTimeMinutes =
      229.18 * (
        0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma)
      );
    const declination =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);

    const latRad = (latitude * Math.PI) / 180.0;

    // NOAA's conventional apparent sunrise/sunset zenith: 90.833 degrees
    // (approximately 34' refraction + 16' solar semidiameter).
    const horizonZenithRad = (90.833 * Math.PI) / 180.0;
    const cosH = (Math.cos(horizonZenithRad) - Math.sin(latRad) * Math.sin(declination)) /
                  (Math.cos(latRad) * Math.cos(declination));

    // Outside [-1, 1] there is no real sunrise/sunset hour angle.
    // Do not clamp this into a fabricated 0h or 12h daylight interval.
    if (Number.isNaN(cosH)) {
      throw new RangeError("Sunrise/sunset cannot be calculated from the supplied date or latitude.");
    }
    // Equality is a tangent-only horizon contact, not a finite daylight/night interval.
    if (cosH >= 1) return { status: "polar-night", sunrise: null, sunset: null };
    if (cosH <= -1) return { status: "polar-day", sunrise: null, sunset: null };

    const H = Math.acos(cosH) * (180.0 / Math.PI); // degrees from solar noon

    // NOAA's longitude is east-positive and timezone offset is hours from UTC.
    // Evaluate the daily equation-of-time/declination terms at local noon.
    const solarNoonMinutes =
      720 - 4 * longitude - equationOfTimeMinutes + 60 * timezoneOffsetHours;
    const sunrise = (solarNoonMinutes - 4 * H) / 60;
    const sunset = (solarNoonMinutes + 4 * H) / 60;

    return { status: "normal", sunrise, sunset };
  }

  public calculate(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    latitude: number,
    longitude: number = 0,
    timezoneOffsetHours: number = 0
  ): PlanetaryHoursResult | null {
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
      throw new RangeError("Local birth time must use an integer 24-hour clock value: hour 0–23 and minute 0–59.");
    }
    const birthTimeDecimal = hour + minute / 60.0;
    const sunTimes = this.calculateSunTimes(
      year, month, day, latitude, longitude, timezoneOffsetHours
    );
    if (sunTimes.status !== "normal") return null;
    const { sunrise, sunset } = sunTimes;

    // Day of the week: 0 = Sun, 1 = Mon, ..., 6 = Sat
    const dateObj = createUtcCivilDate(year, month, day);
    // In classical astrology, the astrological day begins at sunrise!
    let dayOfWeekIndex = dateObj.getUTCDay();
    if (birthTimeDecimal < sunrise) {
      // Prior astrological day
      dayOfWeekIndex = (dayOfWeekIndex + 6) % 7;
    }

    const dayRulerInfo = DAY_RULERS[dayOfWeekIndex];
    const dayRuler = dayRulerInfo.ruler;

    // Start index in Chaldean order for the 1st hour of the day
    const firstHourIndex = CHALDEAN_ORDER.indexOf(dayRuler as any);

    const isDaytime = birthTimeDecimal >= sunrise && birthTimeDecimal < sunset;
    const dayDuration = sunset - sunrise;
    const nightDuration = 24.0 - dayDuration;

    const dayHourLength = dayDuration / 12.0;
    const nightHourLength = nightDuration / 12.0;

    const hours: PlanetaryHour[] = [];
    let currentHourRuler = dayRuler;
    let birthHourNumber = 1;

    // 12 Day Hours
    for (let i = 0; i < 12; i++) {
      const hStart = sunrise + i * dayHourLength;
      const hEnd = sunrise + (i + 1) * dayHourLength;
      const rulerIdx = (firstHourIndex + i) % 7;
      const ruler = CHALDEAN_ORDER[rulerIdx];
      const isCurrent = isDaytime && birthTimeDecimal >= hStart && birthTimeDecimal < hEnd;

      if (isCurrent) {
        currentHourRuler = ruler;
        birthHourNumber = i + 1;
      }

      hours.push({
        hourNumber: i + 1,
        isDayHour: true,
        ruler,
        rulerSymbol: PLANET_SYMBOLS[ruler] || "",
        startTime: this.formatTimeDecimal(hStart),
        endTime: this.formatTimeDecimal(hEnd),
        isCurrentBirthHour: isCurrent,
      });
    }

    // 12 Night Hours (continues sequentially in Chaldean order)
    const firstNightHourIndex = (firstHourIndex + 12) % 7;
    for (let i = 0; i < 12; i++) {
      let hStart = sunset + i * nightHourLength;
      let hEnd = sunset + (i + 1) * nightHourLength;
      const rulerIdx = (firstNightHourIndex + i) % 7;
      const ruler = CHALDEAN_ORDER[rulerIdx];

      // Normalized if passing midnight (24:00)
      const hStartNorm = hStart >= 24 ? hStart - 24 : hStart;
      const hEndNorm = hEnd >= 24 ? hEnd - 24 : hEnd;

      let isCurrent = false;
      if (!isDaytime) {
        if (birthTimeDecimal >= sunset) {
          isCurrent = birthTimeDecimal >= hStart && birthTimeDecimal < hEnd;
        } else {
          // Early morning before sunrise
          const normalizedBirth = birthTimeDecimal + 24.0;
          isCurrent = normalizedBirth >= hStart && normalizedBirth < hEnd;
        }
      }

      if (isCurrent) {
        currentHourRuler = ruler;
        birthHourNumber = i + 1;
      }

      hours.push({
        hourNumber: i + 1,
        isDayHour: false,
        ruler,
        rulerSymbol: PLANET_SYMBOLS[ruler] || "",
        startTime: this.formatTimeDecimal(hStartNorm),
        endTime: this.formatTimeDecimal(hEndNorm),
        isCurrentBirthHour: isCurrent,
      });
    }

    return {
      dayRuler,
      dayRulerSymbol: PLANET_SYMBOLS[dayRuler] || "☉",
      nightRuler: CHALDEAN_ORDER[firstNightHourIndex],
      currentHourRuler,
      currentHourRulerSymbol: PLANET_SYMBOLS[currentHourRuler] || "☉",
      birthHourNumber,
      isBirthInDaytime: isDaytime,
      sunriseTime: this.formatTimeDecimal(sunrise),
      sunsetTime: this.formatTimeDecimal(sunset),
      dayHourDurationMinutes: Math.round(dayHourLength * 60),
      nightHourDurationMinutes: Math.round(nightHourLength * 60),
      hours,
    };
  }

  private formatTimeDecimal(decimal: number): string {
    let d = decimal % 24;
    if (d < 0) d += 24;
    const hours = Math.floor(d);
    const minutes = Math.floor((d - hours) * 60);
    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
  }
}
