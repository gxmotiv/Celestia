/**
 * Complete Classical Avastha Engine (BPHS ch.45) - corrected release.
 * Implements all 4 primary Avastha systems from Brihat Parashara Hora Shastra:
 * 1. Baladi Avastha (Age states: Bala, Kumara, Yuva, Vriddha, Mrita with Odd/Even sign reversals)
 * 2. Jagradi Avastha (Wakefulness: Jagrata, Svapna, Sushupti by dignity - BPHS 45.5)
 * 3. Deeptadi Avastha (9 Mood/Dignity states - BPHS 45.8-10)
 * 4. Sayanadi Avastha (12 Activity states - BPHS 45.30-37, full formula)
 * 5. Lajjitadi Avastha (6 Condition states - BPHS 45.11-18)
 *
 * Corrections in this revision (verified against the BPHS ch.45 primary text -
 * two independent translations agree - and the compound-friendship chapter):
 *  A. Deeptadi: BPHS 45.8-10 mapping corrected:
 *     - Kopa = planet eclipsed by the Sun (combust)   [was: Vikala]
 *     - Vikala = planet conjunct a malefic            [was: unreachable/combust]
 *     - Khal = in a GREAT ENEMY's sign (adhi-shatru, compound relation)
 *     - Pramudita = in a GREAT FRIEND's sign (adhi-mitra, compound relation)
 *       (replaces the old friend + fire-sign approximation)
 *  B. Sayanadi: the full classical formula now includes ALL terms:
 *     (nakshatra# x planet# x navamsa#) + birth-asterism# + ghatis-since-sunrise
 *     + lagna-sign# , divided by 12. The previous implementation omitted the
 *     birth-asterism and ghatis terms entirely. Chesta sub-state (state^2 +
 *     Katapayadi anka + planet additive, /3) added when the native's name is given.
 *  C. Lajjitadi family added (previously missing entirely).
 *
 * Disclosed conventions:
 *  - Rahu/Ketu planet numbers 8/9 for Sayanadi follow the common software
 *    extension; the printed BPHS verse numbers planets "Sun 1 to Saturn 7".
 *  - Moolatrikona evaluated at sign level (Sun Leo, Moon Taurus, Mars Aries,
 *    Mercury Virgo, Jupiter Sagittarius, Venus Libra, Saturn Aquarius).
 *  - Sunrise for ghatis: real NOAA sunrise when lat/lon are provided, otherwise
 *    6h local solar time (UTC hour + longitude/15).
 */

export interface BaladiAvastha {
  state: "Bala (Child)" | "Kumara (Youth)" | "Yuva (Adult)" | "Vriddha (Old)" | "Mrita (Dead)";
  sanskrit: string;
  strengthPercent: number;
  description: string;
}

export interface JagradiAvastha {
  state: "Jagrata (Awake)" | "Svapna (Dreaming)" | "Sushupti (Sleeping)";
  sanskrit: string;
  functionalPercent: number;
  functionalDescription: string;
}

export interface DeeptadiAvastha {
  state:
    | "Deepta (Splendid)"
    | "Swastha (Healthy)"
    | "Pramudita (Joyful)"
    | "Santa (Peaceful)"
    | "Din (Distressed)"
    | "Vikala (Anxious)"
    | "Duhkhita (Sad)"
    | "Khal (Wretched)"
    | "Kopa (Angry)";
  sanskrit: string;
  mood: string;
  dignityLevel: "Exalted" | "Own Sign" | "Great Friend" | "Friend" | "Neutral" | "Enemy" | "Debilitated" | "Afflicted";
  advice: string;
}

export interface LajjitadiAvastha {
  state:
    | "Lajjita (Ashamed)"
    | "Garvita (Proud)"
    | "Kshudhita (Starved)"
    | "Trushita (Thirsty)"
    | "Mudita (Delighted)"
    | "Kshobhita (Agitated)";
  sanskrit: string;
  cause: string;
  effect: string;
}

export interface SayanadiAvastha {
  index: number;
  name: string;
  sanskrit: string;
  meaning: string;
  effect: string;
  chestha?: { subState: "Drishti" | "Chestha" | "Vicheshta"; anka: number; additive: number };
}

export interface PlanetAvasthas {
  planet: string;
  symbol: string;
  longitude: number;
  signIndex: number;
  signName: string;
  degreeInSign: number;
  isOddSign: boolean;
  baladi: BaladiAvastha;
  jagradi: JagradiAvastha;
  deeptadi: DeeptadiAvastha;
  lajjitadi: LajjitadiAvastha;
  sayanadi: SayanadiAvastha;
  overallCondition: "Exceptional" | "Robust" | "Balanced" | "Challenged" | "Dormant";
  functionalPotencyPercent: number;
  interpretation: string;
  remedialMeasure: string;
}

export interface AvasthaChartInput {
  ascendant: number;
  planets: {
    [name: string]: {
      longitude: number;
      isRetrograde?: boolean;
    };
  };
  birthDate?: Date;
  latitude?: number;
  longitude?: number;
  /** Native's name (first syllable drives the Katapayadi anka of the Chesta sub-state). */
  name?: string;
}

export class AvasthaEngine {
  public static readonly PLANETS = [
    "Sun",
    "Moon",
    "Mars",
    "Mercury",
    "Jupiter",
    "Venus",
    "Saturn",
    "Rahu",
    "Ketu",
  ];

  public static readonly PLANET_NUMBERS: Record<string, number> = {
    Sun: 1,
    Moon: 2,
    Mars: 3,
    Mercury: 4,
    Jupiter: 5,
    Venus: 6,
    Saturn: 7,
    // Extended software convention (printed verse numbers "Sun 1 to Saturn 7")
    Rahu: 8,
    Ketu: 9,
  };

  /** BPHS Chesta additives: Sun 5, Moon 2, Mars 2, Mercury 3, Jupiter 5, Venus 3, Saturn 3, Rahu(Ketu) 4 */
  public static readonly CHESTA_ADDITIVES: Record<string, number> = {
    Sun: 5,
    Moon: 2,
    Mars: 2,
    Mercury: 3,
    Jupiter: 5,
    Venus: 3,
    Saturn: 3,
    Rahu: 4,
    Ketu: 4,
  };

  public static readonly SIGN_NAMES = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
  ];

  public static readonly SIGN_LORDS: string[] = [
    "Mars", // Aries
    "Venus", // Taurus
    "Mercury", // Gemini
    "Moon", // Cancer
    "Sun", // Leo
    "Mercury", // Virgo
    "Venus", // Libra
    "Mars", // Scorpio
    "Jupiter", // Sagittarius
    "Saturn", // Capricorn
    "Saturn", // Aquarius
    "Jupiter", // Pisces
  ];

  public static readonly PLANET_SYMBOLS: Record<string, string> = {
    Sun: "\u2609",
    Moon: "\u263D",
    Mars: "\u2642",
    Mercury: "\u263F",
    Jupiter: "\u2643",
    Venus: "\u2640",
    Saturn: "\u2644",
    Rahu: "\u260A",
    Ketu: "\u260B",
  };

  /** Natural (Naisargika) relations: 1 = friend, 0 = neutral, -1 = enemy */
  public static readonly NATURAL_RELATIONS: Record<string, Record<string, number>> = {
    Sun: { Sun: 1, Moon: 1, Mars: 1, Mercury: 0, Jupiter: 1, Venus: -1, Saturn: -1 },
    Moon: { Sun: 1, Moon: 1, Mars: 0, Mercury: 1, Jupiter: 0, Venus: 0, Saturn: 0 },
    Mars: { Sun: 1, Moon: 1, Mars: 1, Mercury: -1, Jupiter: 1, Venus: 0, Saturn: 0 },
    Mercury: { Sun: 1, Moon: -1, Mars: 0, Mercury: 1, Jupiter: 0, Venus: 1, Saturn: 0 },
    Jupiter: { Sun: 1, Moon: 1, Mars: 1, Mercury: -1, Jupiter: 1, Venus: -1, Saturn: 0 },
    Venus: { Sun: -1, Moon: -1, Mars: 0, Mercury: 1, Jupiter: 0, Venus: 1, Saturn: 1 },
    Saturn: { Sun: -1, Moon: -1, Mars: -1, Mercury: 1, Jupiter: 0, Venus: 1, Saturn: 1 },
  };

  /** Moolatrikona signs (sign-level simplification, disclosed). */
  private static readonly MOOLATRIKONA: Record<string, number> = {
    Sun: 4,
    Moon: 1,
    Mars: 0,
    Mercury: 5,
    Jupiter: 8,
    Venus: 6,
    Saturn: 10,
  };

  private static readonly MALEFICS = ["Sun", "Mars", "Saturn", "Rahu", "Ketu"];
  private static readonly BENEFICS = ["Jupiter", "Venus", "Mercury", "Moon"];

  public calculateAllPlanetAvasthas(input: AvasthaChartInput): PlanetAvasthas[] {
    return AvasthaEngine.PLANETS.map((planet) => this.calculatePlanetAvasthas(planet, input));
  }

  public calculatePlanetAvasthas(planet: string, input: AvasthaChartInput): PlanetAvasthas {
    const pPos = input.planets[planet];
    const lon = pPos ? ((pPos.longitude % 360) + 360) % 360 : 0;
    const signIndex = Math.floor(lon / 30);
    const degreeInSign = lon % 30;
    const isOddSign = signIndex % 2 === 0;

    const baladi = this.calculateBaladiAvastha(degreeInSign, isOddSign);
    const jagradi = this.calculateJagradiAvastha(planet, signIndex);
    const deeptadi = this.calculateDeeptadiAvastha(planet, signIndex, input);
    const lajjitadi = this.calculateLajjitadiAvastha(planet, input);
    const sayanadi = this.calculateSayanadiAvastha(planet, lon, input);

    const functionalPotencyPercent = Math.round(
      baladi.strengthPercent * 0.4 +
        jagradi.functionalPercent * 0.35 +
        this.getDeeptadiWeight(deeptadi.dignityLevel) * 0.25
    );

    let overallCondition: PlanetAvasthas["overallCondition"] = "Balanced";
    if (functionalPotencyPercent >= 80) overallCondition = "Exceptional";
    else if (functionalPotencyPercent >= 60) overallCondition = "Robust";
    else if (functionalPotencyPercent >= 40) overallCondition = "Balanced";
    else if (functionalPotencyPercent >= 20) overallCondition = "Challenged";
    else overallCondition = "Dormant";

    const interpretation = this.interpretCombinedAvasthas(
      planet,
      baladi,
      jagradi,
      deeptadi,
      lajjitadi,
      sayanadi,
      functionalPotencyPercent
    );
    const remedialMeasure = this.getRemedialGuidance(planet, overallCondition);

    return {
      planet,
      symbol: AvasthaEngine.PLANET_SYMBOLS[planet] || "\u2726",
      longitude: Math.round(lon * 100) / 100,
      signIndex,
      signName: AvasthaEngine.SIGN_NAMES[signIndex] || "Aries",
      degreeInSign: Math.round(degreeInSign * 100) / 100,
      isOddSign,
      baladi,
      jagradi,
      deeptadi,
      lajjitadi,
      sayanadi,
      overallCondition,
      functionalPotencyPercent,
      interpretation,
      remedialMeasure,
    };
  }

  private calculateBaladiAvastha(deg: number, isOddSign: boolean): BaladiAvastha {
    if (isOddSign) {
      if (deg < 6) {
        return {
          state: "Bala (Child)",
          sanskrit: "\u092C\u093E\u0932 (Bala)",
          strengthPercent: 25,
          description: "Infant state: Nascent, pure, requires supportive external nurturance to manifest fruits.",
        };
      } else if (deg < 12) {
        return {
          state: "Kumara (Youth)",
          sanskrit: "\u0915\u0941\u092E\u093E\u0930 (Kumara)",
          strengthPercent: 50,
          description: "Youthful state: Vigorous, developing strength, energetic growth and continuous striving.",
        };
      } else if (deg < 18) {
        return {
          state: "Yuva (Adult)",
          sanskrit: "\u092F\u0941\u0935\u093E (Yuva)",
          strengthPercent: 100,
          description: "Prime adult state: MAXIMUM PEAK POTENCY (100%), fully mature to deliver definitive results.",
        };
      } else if (deg < 24) {
        return {
          state: "Vriddha (Old)",
          sanskrit: "\u0935\u0943\u0926\u094D\u0927 (Vriddha)",
          strengthPercent: 50,
          description: "Elderly state: Deep experiential wisdom, mature insight, yet physical vigor is in decline.",
        };
      } else {
        return {
          state: "Mrita (Dead)",
          sanskrit: "\u092E\u0943\u0924 (Mrita)",
          strengthPercent: 10,
          description: "Dormant state: Minimal direct physical output (10%), fruits manifest indirectly.",
        };
      }
    } else {
      if (deg < 6) {
        return {
          state: "Mrita (Dead)",
          sanskrit: "\u092E\u0943\u0924 (Mrita)",
          strengthPercent: 10,
          description: "Dormant state in even sign: Weak direct vitality, operates subtly through conjunctions.",
        };
      } else if (deg < 12) {
        return {
          state: "Vriddha (Old)",
          sanskrit: "\u0935\u0943\u0926\u094D\u0927 (Vriddha)",
          strengthPercent: 50,
          description: "Elderly state in even sign: Experienced, contemplative, acts as a wise counselor.",
        };
      } else if (deg < 18) {
        return {
          state: "Yuva (Adult)",
          sanskrit: "\u092F\u0941\u0935\u093E (Yuva)",
          strengthPercent: 100,
          description: "Prime adult state in even sign: MAXIMUM PEAK POTENCY (100%), resolute execution.",
        };
      } else if (deg < 24) {
        return {
          state: "Kumara (Youth)",
          sanskrit: "\u0915\u0941\u092E\u093E\u0930 (Kumara)",
          strengthPercent: 50,
          description: "Youthful state in even sign: Vibrant, receptive, developing resilience.",
        };
      } else {
        return {
          state: "Bala (Child)",
          sanskrit: "\u092C\u093E\u0932 (Bala)",
          strengthPercent: 25,
          description: "Infant state in even sign: Fresh beginnings, gentle, requires nurturing environment.",
        };
      }
    }
  }

  private calculateJagradiAvastha(planet: string, sign: number): JagradiAvastha {
    // BPHS 45.5: own/exaltation = awake, friend/neutral = dreaming, enemy/debilitated = sleeping
    const isExalted = this.isExaltedSign(planet, sign);
    const isOwn = this.isOwnSign(planet, sign);
    const isFriend = this.isFriendSign(planet, sign);

    if (isExalted || isOwn) {
      return {
        state: "Jagrata (Awake)",
        sanskrit: "\u091C\u093E\u0917\u094D\u0930\u0924 (Jagrata)",
        functionalPercent: 100,
        functionalDescription: "Fully conscious & vigilant (100% capacity). Delivers clear, proactive, and unhindered results.",
      };
    } else if (isFriend || this.isNeutralSign(planet, sign)) {
      return {
        state: "Svapna (Dreaming)",
        sanskrit: "\u0938\u094D\u0935\u092A\u094D\u0928 (Svapna)",
        functionalPercent: 50,
        functionalDescription: "Dreaming state (~50% capacity). Active in intentions, requires conscious effort to materialize.",
      };
    } else {
      return {
        state: "Sushupti (Sleeping)",
        sanskrit: "\u0938\u0941\u0937\u0941\u092A\u094D\u0924\u093F (Sushupti)",
        functionalPercent: 25,
        functionalDescription: "Deep slumber (~25% capacity). Sluggish, promises are slow to awaken.",
      };
    }
  }

  /** Compound (5-fold) relation of the planet to the lord of its occupied sign. */
  private compoundRelation(planet: string, sign: number, input: AvasthaChartInput): "adhiMitra" | "mitra" | "sama" | "shatru" | "adhiShatru" {
    const lord = AvasthaEngine.SIGN_LORDS[sign];
    if (!lord || lord === planet) return "sama";

    const natural = AvasthaEngine.NATURAL_RELATIONS[planet]?.[lord] ?? 0;
    const pLon = input.planets[planet]?.longitude;
    const qLon = input.planets[lord]?.longitude;
    if (pLon === undefined || qLon === undefined) return natural === 1 ? "mitra" : natural === -1 ? "shatru" : "sama";

    // Temporary friendship: other planet in 2/3/4/10/11/12 FROM the planet = friend
    const dist = ((Math.floor(qLon / 30) - Math.floor(pLon / 30) + 12) % 12) + 1;
    const temporary = [2, 3, 4, 10, 11, 12].includes(dist) ? 1 : -1;

    if (natural === 1 && temporary === 1) return "adhiMitra";
    if (natural === 1 && temporary === -1) return "mitra";
    if (natural === 0 && temporary === 1) return "mitra";
    if (natural === 0 && temporary === -1) return "shatru";
    if (natural === -1 && temporary === -1) return "adhiShatru";
    return "sama"; // enemy lord + temporary friend
  }

  private calculateDeeptadiAvastha(
    planet: string,
    sign: number,
    input: AvasthaChartInput
  ): DeeptadiAvastha {
    // BPHS 45.8-10 (two independent translations agree):
    // Deepta=exalted, Swastha=own, Pramudita=great friend, Shanta=friend,
    // Dina=neutral, Vikala=conjunct a malefic, Duhkhita=enemy, Khal=great enemy,
    // Kopa=eclipsed by the Sun (combust).
    const sunLon = input.planets["Sun"]?.longitude;
    const pLon = input.planets[planet]?.longitude;
    const isCombust =
      sunLon !== undefined && pLon !== undefined && planet !== "Sun" && planet !== "Rahu" && planet !== "Ketu"
        ? this.angularDistance(pLon, sunLon) < this.combustionLimit(planet)
        : false;

    const conjunctMalefic =
      planet !== "Sun" && planet !== "Rahu" && planet !== "Ketu"
        ? ["Mars", "Saturn", "Rahu", "Ketu"].some((m) => {
            const mLon = input.planets[m]?.longitude;
            return mLon !== undefined && pLon !== undefined && this.angularDistance(pLon, mLon) < 10;
          })
        : false;

    // Priority: dignity first, then the two afflictions (combustion = strongest).
    if (this.isExaltedSign(planet, sign)) {
      return {
        state: "Deepta (Splendid)",
        sanskrit: "\u0926\u0940\u092A\u094D\u0924 (Deepta)",
        mood: "Luminous, regal, confident, and magnanimous",
        dignityLevel: "Exalted",
        advice: "Supreme dignity - bestows royal honor, enduring victory, and clear life direction.",
      };
    }

    if (this.isOwnSign(planet, sign)) {
      return {
        state: "Swastha (Healthy)",
        sanskrit: "\u0938\u094D\u0935\u0938\u094D\u0925 (Swastha)",
        mood: "Comfortable, grounded, sovereign, self-reliant",
        dignityLevel: "Own Sign",
        advice: "Flourishes in its own natural kingdom - steady domestic peace, security, and wealth.",
      };
    }

    if (isCombust) {
      return {
        state: "Kopa (Angry)",
        sanskrit: "\u0915\u094B\u092A (Kopa)",
        mood: "Eclipsed by the Sun; irritated, obstructed, scorched",
        dignityLevel: "Afflicted",
        advice: "BPHS 45.10: a planet eclipsed by the Sun is in Kopa - propitiate the Sun and strengthen the afflicted graha.",
      };
    }

    if (conjunctMalefic) {
      return {
        state: "Vikala (Anxious)",
        sanskrit: "\u0935\u093F\u0915\u0932 (Vikala)",
        mood: "Conjunct a malefic; anxious, hesitant, overshadowed",
        dignityLevel: "Afflicted",
        advice: "BPHS 45.9: conjunction with a malefic makes the graha Vikala - remedies for the afflicting malefic advised.",
      };
    }

    const relation = this.compoundRelation(planet, sign, input);
    if (relation === "adhiMitra") {
      return {
        state: "Pramudita (Joyful)",
        sanskrit: "\u092A\u094D\u0930\u092E\u0941\u0926\u093F\u0924 (Pramudita)",
        mood: "Cheerful, generous, optimistic, and celebratory",
        dignityLevel: "Great Friend",
        advice: "Warmly hosted by a great friend (natural + temporal friendship) - harmony, joy, and prosperous partnerships.",
      };
    }
    if (relation === "mitra") {
      return {
        state: "Santa (Peaceful)",
        sanskrit: "\u0936\u093E\u0928\u094D\u0924 (Santa)",
        mood: "Tranquil, balanced, cooperative, and ethical",
        dignityLevel: "Friend",
        advice: "Peaceful environment - promotes steady intellectual progress and amicable resolution.",
      };
    }
    if (relation === "sama") {
      return {
        state: "Din (Distressed)",
        sanskrit: "\u0926\u0940\u0928 (Din)",
        mood: "Humble, laboring, self-conscious, modest",
        dignityLevel: "Neutral",
        advice: "Neutral territory - requires personal elbow grease and diligence without relying on luck.",
      };
    }
    if (relation === "shatru") {
      return {
        state: "Duhkhita (Sad)",
        sanskrit: "\u0926\u0941\u0903\u0916\u093F\u0924 (Duhkhita)",
        mood: "Restricted, grief-stricken, embattled, unappreciated",
        dignityLevel: "Enemy",
        advice: "Hostile residence - challenges test character and cultivate inner resilience.",
      };
    }
    return {
      state: "Khal (Wretched)",
      sanskrit: "\u0916\u0932 (Khal)",
      mood: "In a great enemy's sign; friction-prone, distressed, vulnerable",
      dignityLevel: "Debilitated",
      advice: "BPHS 45.10: a great enemy's sign produces the Khal state - specific remedial propitiation and disciplined patience advised.",
    };
  }

  /** BPHS 45.11-18: the six Lajjitadi states. */
  private calculateLajjitadiAvastha(planet: string, input: AvasthaChartInput): LajjitadiAvastha {
    const pLon = input.planets[planet]?.longitude;
    const asc = ((input.ascendant % 360) + 360) % 360;
    const ascSign = Math.floor(asc / 30);
    const sign = pLon !== undefined ? Math.floor((((pLon % 360) + 360) % 360) / 30) : 0;
    const house = ((sign - ascSign + 12) % 12) + 1;

    const conjunctWith = (other: string): boolean => {
      const oLon = input.planets[other]?.longitude;
      return oLon !== undefined && pLon !== undefined && other !== planet && this.angularDistance(pLon, oLon) < 10;
    };

    const aspectsFrom = (other: string): boolean => {
      const oLon = input.planets[other]?.longitude;
      if (oLon === undefined || pLon === undefined || other === planet) return false;
      const dist = ((Math.floor(oLon / 30) - Math.floor(pLon / 30)) % 12 + 12) % 12 + 1;
      if (dist === 7) return true;
      if (other === "Mars" && (dist === 4 || dist === 8)) return true;
      if (other === "Jupiter" && (dist === 5 || dist === 9)) return true;
      if (other === "Saturn" && (dist === 3 || dist === 10)) return true;
      return false;
    };

    const waxing = (() => {
      const sunLon = input.planets["Sun"]?.longitude ?? 0;
      const moonLon = input.planets["Moon"]?.longitude ?? 0;
      return ((moonLon - sunLon + 360) % 360) <= 180;
    })();
    const isBeneficP = (p: string) => (p === "Moon" ? waxing : AvasthaEngine.BENEFICS.includes(p));
    const isMaleficP = (p: string) => (p === "Moon" ? !waxing : AvasthaEngine.MALEFICS.includes(p));

    const planets = AvasthaEngine.PLANETS;
    const lord = AvasthaEngine.SIGN_LORDS[sign];
    const naturalRel = lord ? AvasthaEngine.NATURAL_RELATIONS[planet]?.[lord] ?? 0 : 0;

    // 1. Lajjita: 5th house + association with Rahu/Ketu/Sun/Saturn/Mars
    if (house === 5 && ["Rahu", "Ketu", "Sun", "Saturn", "Mars"].some(conjunctWith)) {
      return {
        state: "Lajjita (Ashamed)",
        sanskrit: "\u0932\u091C\u094D\u091C\u093F\u0924 (Lajjita)",
        cause: "In the 5th house conjunct Rahu, Ketu, Sun, Saturn or Mars (BPHS 45.12)",
        effect: "BPHS: destruction of progeny or few children; misery when such a planet is in the 10th.",
      };
    }
    // 2. Garvita: exaltation or moolatrikona
    if (this.isExaltedSign(planet, sign) || AvasthaEngine.MOOLATRIKONA[planet] === sign) {
      return {
        state: "Garvita (Proud)",
        sanskrit: "\u0917\u0930\u094D\u0935\u093F\u0924 (Garvita)",
        cause: "Exalted or in moolatrikona (BPHS 45.13)",
        effect: "Confident, honourable delivery of results; the house occupied prospers.",
      };
    }
    // 3. Kshudhita: enemy sign / conjunct enemy / aspected by enemy / conjunct Saturn
    const enemyAspect = planets.some(
      (o) => (AvasthaEngine.NATURAL_RELATIONS[o]?.[planet] ?? 0) === -1 && aspectsFrom(o)
    );
    const inEnemySign = lord !== undefined && !this.isOwnSign(planet, sign)
      ? (AvasthaEngine.NATURAL_RELATIONS[planet]?.[lord] ?? 0) === -1
      : false;
    if (inEnemySign || conjunctWith("Saturn") || enemyAspect) {
      return {
        state: "Kshudhita (Starved)",
        sanskrit: "\u0915\u094D\u0937\u0941\u0927\u093F\u0924 (Kshudhita)",
        cause: "Enemy sign, conjunction/aspect of an enemy, or conjunction with Saturn (BPHS 45.14)",
        effect: "BPHS: the house occupied by a Kshudhita planet is destroyed; misery when placed in the 10th.",
      };
    }
    // 4. Trushita: watery sign + malefic aspect, no benefic aspect
    if ([3, 7, 11].includes(sign)) {
      const maleficAspect = planets.some((o) => isMaleficP(o) && aspectsFrom(o));
      const beneficAspect = planets.some((o) => isBeneficP(o) && aspectsFrom(o));
      if (maleficAspect && !beneficAspect) {
        return {
          state: "Trushita (Thirsty)",
          sanskrit: "\u0924\u0943\u0937\u093F\u0924 (Trushita)",
          cause: "Watery rasi aspected by a malefic and not by a benefic (BPHS 45.15)",
          effect: "BPHS: troubles to the spouse when in the 7th; parched, unsatisfied significations.",
        };
      }
    }
    // 5. Mudita: friendly sign / conjunct or aspected by a benefic / conjunct Jupiter
    const beneficLink = planets.some((o) => isBeneficP(o) && (conjunctWith(o) || aspectsFrom(o)));
    if (naturalRel === 1 || beneficLink || conjunctWith("Jupiter")) {
      return {
        state: "Mudita (Delighted)",
        sanskrit: "\u092E\u0941\u0926\u093F\u0924 (Mudita)",
        cause: "Friendly sign, benefic conjunction/aspect, or conjunction with Jupiter (BPHS 45.16)",
        effect: "Cheerful, supported significations; the occupied house flourishes.",
      };
    }
    // 6. Kshobhita: conjunct Sun AND (malefic link or enemy aspect)
    if (conjunctWith("Sun")) {
      const affliction =
        planets.some((o) => isMaleficP(o) && (conjunctWith(o) || aspectsFrom(o))) ||
        planets.some((o) => (AvasthaEngine.NATURAL_RELATIONS[o]?.[planet] ?? 0) === -1 && aspectsFrom(o));
      if (affliction) {
        return {
          state: "Kshobhita (Agitated)",
          sanskrit: "\u0915\u094D\u0937\u094B\u092D\u093F\u0924 (Kshobhita)",
          cause: "Conjunct the Sun with malefic or enemy affliction (BPHS 45.17)",
          effect: "BPHS: the wife suffers when in the 7th; agitation and ruin of the occupied house.",
        };
      }
    }
    return {
      state: "Mudita (Delighted)",
      sanskrit: "\u092E\u0941\u0926\u093F\u0924 (Mudita)",
      cause: "Default favourable state (no BPHS 45.11-18 affliction condition met)",
      effect: "Neutral-to-supportive delivery of significations.",
    };
  }

  private calculateSayanadiAvastha(planet: string, lon: number, input: AvasthaChartInput): SayanadiAvastha {
    // BPHS 45.30-37 full formula:
    // (nakshatra# x planet# x navamsa#) + birth-asterism# + ghatis-since-sunrise + lagna-sign#
    // divided by 12; the remainder indicates the state (1=Sayana ... 12=Nidra).
    const pNum = AvasthaEngine.PLANET_NUMBERS[planet] || 1;
    const nakshatraNo = Math.floor(lon / (360 / 27)) + 1;
    const navamsaNo = Math.floor((lon % 30) / (30 / 9)) + 1;
    const ascSign = Math.floor((((input.ascendant % 360) + 360) % 360) / 30) + 1;

    // Birth asterism = nakshatra of the Moon
    const moonLon = input.planets["Moon"]?.longitude ?? 0;
    const birthStar = Math.floor((((moonLon % 360) + 360) % 360) / (360 / 27)) + 1;

    // Ghatis since sunrise (1 ghati = 24 minutes); NOAA sunrise when lat/lon provided
    const ghatis = this.ghatisSinceSunrise(input);

    const product = pNum * nakshatraNo * navamsaNo + birthStar + ghatis + ascSign;
    const stateIdx = ((product % 12) + 12) % 12;

    const sayanadiStates = [
      {
        index: 1,
        name: "Sayana (Resting)",
        sanskrit: "\u0936\u092F\u0928 (Sayana)",
        meaning: "Lying down / reclining at ease",
        effect: "Craves comfort and tranquility; inclined to rest, luxury, or contemplative seclusion.",
      },
      {
        index: 2,
        name: "Upavesana (Sitting)",
        sanskrit: "\u0909\u092A\u0935\u0947\u0936\u0928 (Upavesana)",
        meaning: "Sitting in council or planning",
        effect: "Intellectually deliberative, prepares strategies, cautious assessment before action.",
      },
      {
        index: 3,
        name: "Netrapani (Eyes on Hands)",
        sanskrit: "\u0928\u0947\u0924\u094D\u0930\u092A\u093E\u0923\u093F (Netrapani)",
        meaning: "Deep meditating / observing discreetly",
        effect: "Operates behind the scenes; secret discernment, vigilant observation of motives.",
      },
      {
        index: 4,
        name: "Prakasana (Illuminating)",
        sanskrit: "\u092A\u094D\u0930\u0915\u093E\u0936\u0928 (Prakasana)",
        meaning: "Shining brightly, public visibility",
        effect: "Radiant, expresses creative talents, gains public recognition and honors.",
      },
      {
        index: 5,
        name: "Gamana (Going / Moving)",
        sanskrit: "\u0917\u092E\u0928 (Gamana)",
        meaning: "Active movement, journey, pursuit",
        effect: "Dynamic, initiates travel, moves decisively towards goals, overcomes inertia.",
      },
      {
        index: 6,
        name: "Agamana (Returning / Arriving)",
        sanskrit: "\u0906\u0917\u092E\u0928 (Agamana)",
        meaning: "Arriving at destination, homecoming",
        effect: "Brings fruits home, reunion with kindred souls, harvest of past endeavors.",
      },
      {
        index: 7,
        name: "Sabhastha (In Royal Assembly)",
        sanskrit: "\u0938\u092D\u093E\u0938\u094D\u0925 (Sabhastha)",
        meaning: "Presiding in assembly or court",
        effect: "Commands social respect, participates in governance, dignified speech among peers.",
      },
      {
        index: 8,
        name: "Agama (Attaining Wisdom)",
        sanskrit: "\u0906\u0917\u092E (Agama)",
        meaning: "Study of sacred shastras & sciences",
        effect: "Spiritual discernment, academic absorption, acquiring rare insights.",
      },
      {
        index: 9,
        name: "Bhojana (Feasting / Consuming)",
        sanskrit: "\u092D\u094B\u091C\u0928 (Bhojana)",
        meaning: "Dining, enjoying rich sensory feast",
        effect: "Material enjoyment, fine dining, acquisition of riches and nourishing delights.",
      },
      {
        index: 10,
        name: "Nrityalipsa (Desire to Dance / Arts)",
        sanskrit: "\u0928\u0943\u0924\u094D\u092F\u0932\u093F\u092A\u094D\u0938\u093E (Nrityalipsa)",
        meaning: "Aesthetic passion, celebration, music",
        effect: "Artistic charisma, joyous celebration, love for theater, design, and celebration.",
      },
      {
        index: 11,
        name: "Kauthuka (Curious / Sports)",
        sanskrit: "\u0915\u094C\u0924\u0941\u0915 (Kauthuka)",
        meaning: "Playful enthusiasm, festive eagerness",
        effect: "Youthful curiosity, sporting victory, playful optimism, and buoyant charisma.",
      },
      {
        index: 12,
        name: "Nidra (Asleep / Torpor)",
        sanskrit: "\u0928\u093F\u0926\u094D\u0930\u093E (Nidra)",
        meaning: "Deep slumber, resting senses",
        effect: "Internalized energy, delays external outcomes, favors meditation and restful recovery.",
      },
    ];

    const base = sayanadiStates[stateIdx];

    // Chesta sub-state (BPHS 45.31-33): state#^2 + Katapayadi anka of the name's
    // first syllable, /12 remainder + planet additive, /3 -> 1 Drishti, 2 Chestha, 0 Vicheshta.
    if (input.name) {
      const anka = katapayadiAnka(input.name);
      const step1 = (base.index * base.index + anka) % 12;
      const step2 = (step1 + (AvasthaEngine.CHESTA_ADDITIVES[planet] ?? 0)) % 3;
      const subState = step2 === 1 ? "Drishti" : step2 === 2 ? "Chestha" : "Vicheshta";
      return { ...base, chestha: { subState, anka, additive: AvasthaEngine.CHESTA_ADDITIVES[planet] ?? 0 } };
    }
    return base;
  }

  private ghatisSinceSunrise(input: AvasthaChartInput): number {
    const bDate = input.birthDate || new Date();
    const utcH = bDate.getUTCHours() + bDate.getUTCMinutes() / 60 + bDate.getUTCSeconds() / 3600;
    let sunrise: number;
    if (input.latitude !== undefined && input.longitude !== undefined) {
      const sr = ShadbalaLiteSunrise(bDate, input.latitude, input.longitude);
      sunrise = sr;
    } else {
      sunrise = 6; // fallback: 6h local solar (disclosed approximation)
    }
    const localH = (utcH + (input.longitude ?? 0) / 15 + 24) % 24;
    const localSunrise = (sunrise + (input.longitude ?? 0) / 15 + 24) % 24;
    const elapsed = (localH - localSunrise + 24) % 24;
    return Math.floor(elapsed * 2.5); // 1 hour = 2.5 ghatis
  }

  private getDeeptadiWeight(dignity: DeeptadiAvastha["dignityLevel"]): number {
    switch (dignity) {
      case "Exalted":
        return 100;
      case "Own Sign":
        return 90;
      case "Great Friend":
        return 80;
      case "Friend":
        return 70;
      case "Neutral":
        return 50;
      case "Afflicted":
        return 35;
      case "Enemy":
        return 30;
      case "Debilitated":
        return 15;
      default:
        return 50;
    }
  }

  private angularDistance(a: number, b: number): number {
    let d = Math.abs(((a % 360) + 360) % 360 - ((b % 360) + 360) % 360);
    if (d > 180) d = 360 - d;
    return d;
  }

  private combustionLimit(planet: string): number {
    switch (planet) {
      case "Moon": return 12;
      case "Mars": return 17;
      case "Mercury": return 14;
      case "Jupiter": return 11;
      case "Venus": return 10;
      default: return 15;
    }
  }

  private isExaltedSign(planet: string, sign: number): boolean {
    const ex: Record<string, number> = {
      Sun: 0,
      Moon: 1,
      Mars: 9,
      Mercury: 5,
      Jupiter: 3,
      Venus: 11,
      Saturn: 6,
      Rahu: 1,
      Ketu: 7,
    };
    return ex[planet] === sign;
  }

  private isOwnSign(planet: string, sign: number): boolean {
    const own: Record<string, number[]> = {
      Sun: [4],
      Moon: [3],
      Mars: [0, 7],
      Mercury: [2, 5],
      Jupiter: [8, 11],
      Venus: [1, 6],
      Saturn: [9, 10],
      Rahu: [10],
      Ketu: [8],
    };
    return (own[planet] || []).includes(sign);
  }

  private isFriendSign(planet: string, sign: number): boolean {
    const lord = AvasthaEngine.SIGN_LORDS[sign];
    if (!lord) return false;
    return (AvasthaEngine.NATURAL_RELATIONS[planet]?.[lord] ?? 0) === 1;
  }

  private isNeutralSign(planet: string, sign: number): boolean {
    const lord = AvasthaEngine.SIGN_LORDS[sign];
    if (!lord) return false;
    return (AvasthaEngine.NATURAL_RELATIONS[planet]?.[lord] ?? 0) === 0;
  }

  private interpretCombinedAvasthas(
    planet: string,
    baladi: BaladiAvastha,
    jagradi: JagradiAvastha,
    deeptadi: DeeptadiAvastha,
    lajjitadi: LajjitadiAvastha,
    sayanadi: SayanadiAvastha,
    potency: number
  ): string {
    return `${planet} operates at ${potency}% functional potency. It embodies the ${baladi.state} phase (${baladi.strengthPercent}% power), is in a ${jagradi.state} consciousness state, projects a ${deeptadi.state} disposition and is currently ${lajjitadi.state}. In daily activity, it expresses through ${sayanadi.name} (${sayanadi.meaning}).`;
  }

  private getRemedialGuidance(planet: string, condition: PlanetAvasthas["overallCondition"]): string {
    const remedies: Record<string, string> = {
      Sun: "Chant Gayatri Mantra or Surya Ashtakam at dawn; offer arghya with water and copper vessel; honor paternal figures.",
      Moon: "Practice Pranayama and meditation near water; wear silver; chant Om Namah Shivaya on Mondays; honor mother.",
      Mars: "Chant Hanuman Chalisa; engage in physical training; donate red lentils; cultivate patience before reacting.",
      Mercury: "Chant Vishnu Sahasranama or Budha Beej mantra; study sacred literature; nurture green plants and speech clarity.",
      Jupiter: "Chant Brihaspati mantra or Guru Stotram on Thursdays; respect teachers and mentors; donate yellow grains or turmeric.",
      Venus: "Chant Shukra Stotram; cultivate fine arts and music; treat partners and women with veneration; wear white or silk.",
      Saturn: "Recite Shani Chalisa or Dasharatha Shani Stotram; serve the elderly or underprivileged on Saturdays; light sesame oil lamp.",
      Rahu: "Chant Durga Saptashati or Rahu Beej mantra; maintain clean living quarters; avoid illusions or intoxicants.",
      Ketu: "Chant Ganesha Atharvashirsha; practice detachment and Vipassana meditation; feed stray dogs with devotion.",
    };

    const base = remedies[planet] || "Practice daily mindfulness and mantra japa.";
    if (condition === "Exceptional" || condition === "Robust") {
      return `Fortified graha: Maintain dharmic gratitude. ${base}`;
    }
    return `Remedial propitiation strongly advised: ${base}`;
  }
}

/** Katapayadi anka value for the first syllable of the native's name (BPHS 45.83). */
function katapayadiAnka(name: string): number {
  const s = (name || "a").trim().toLowerCase();
  // Ordered prefix table (longest first). Vowels: a=1, i=2, u=3, e=4, o=5 per BPHS 45.83.
  const table: [string, number][] = [
    ["ch", 1], ["dh", 1], ["bh", 1], ["k", 1], ["v", 1], ["a", 1],
    ["kh", 2], ["jh", 3], ["gh", 4], ["th", 4], ["ph", 4], ["sh", 3],
    ["j", 2], ["n", 2], ["m", 2], ["i", 2],
    ["g", 3], ["t", 3], ["p", 3], ["y", 3], ["u", 3],
    ["r", 4], ["s", 4], ["e", 4],
    ["o", 5], ["c", 5], ["d", 5], ["b", 5], ["l", 5], ["h", 5],
  ];
  for (const [prefix, val] of table) {
    if (s.startsWith(prefix)) return val;
  }
  return 1;
}

/**
 * Minimal NOAA sunrise (UTC hours) used by the ghatis computation.
 * Mirrors the ShadbalaEngine implementation to keep this file self-contained.
 */
function ShadbalaLiteSunrise(date: Date, lat: number, lon: number): number {
  const jdMidnightUTC = Math.floor(date.getTime() / 86400000 + 2440587.5 - 0.5) + 0.5;
  const n = Math.round(jdMidnightUTC - 2451545.0 + 0.0008);
  const jStar = n - lon / 360;
  const rad = Math.PI / 180;
  const M = (((357.5291 + 0.98560028 * jStar) % 360) + 360) % 360;
  const C =
    1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const lambda = (((M + C + 180 + 102.9372) % 360) + 360) % 360;
  const jTransit =
    2451545.0 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * lambda * rad);
  const sinDelta = Math.sin(lambda * rad) * Math.sin(23.44 * rad);
  const delta = Math.asin(Math.max(-1, Math.min(1, sinDelta)));
  const cosOmega =
    (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(delta)) /
    (Math.cos(lat * rad) * Math.cos(delta));
  if (cosOmega < -1 || cosOmega > 1) return 6;
  const omega = Math.acos(cosOmega) / rad;
  const jRise = jTransit - omega / 360;
  return ((jRise - jdMidnightUTC) * 24 + 24) % 24;
}
