/**
 * Comprehensive Chinese BaZi (Four Pillars of Destiny - 八字) & 24 Solar Terms Engine
 * Implements:
 * 1. Solar Calendar & 24 Solar Terms Calculation via Swiss Ephemeris
 * 2. 10 Heavenly Stems (Tian Gan) & 12 Earthly Branches (Di Zhi) with Hidden Stems (Cang Gan)
 * 3. 60 Jia Zi Sexagenary Cycle
 * 4. Four Pillars: Year (Lichun), Month (Solar Terms), Day (60-day cycle), Hour (2-hour branches)
 * 5. Five Element (Wu Xing) Analysis & Day Master Strength (1-10) with Productive/Destructive Cycles
 * 6. 10-Year Luck Pillars (Da Yun) with Forward/Reverse progression based on Stem Polarity & Gender
 * 7. Annual Influence (Liu Nian), Monthly (Liu Yue), Daily (Liu Ri) Influences
 * 8. Comprehensive Metaphysics Interpretations Database
 */

import { swissEphemeris } from "./swissEphemeris";
import { calculateJulianDay, normalizeDegrees } from "./ephemeris";

/**
 * Disclosure for the secondary BaZi panel in TransitView. The current main-page
 * wiring supplies a date-only birth value, which that view normalizes to noon UTC.
 * It does not receive the recorded local birth time, coordinates, or historical
 * timezone policy, and its day/hour pillars are not parity-validated against the
 * primary local-civil-time BaZi path. Keep this panel visibly approximate.
 */
export const BAZI_TRANSIT_PANEL_PROVENANCE_WARNING =
  "Approximate secondary transit view only: current app wiring normalizes the date-only birth input to 12:00 UTC and does not pass the recorded local birth time, birth coordinates, or historical timezone policy. Its Day/Hour pillars and Da Yun are not parity-validated against the primary BaZi birth-profile path; do not treat this panel as an exact natal chart.";

// ============================================================
// 1. DATA TYPES & INTERFACES
// ============================================================
