import { cashRows, incomeRows } from "./configure";
import { cashSummaryOf, dayOf } from "./metrics";
import { CashSummary, Day, Runway } from "./models";

/**
 * Each function here asks the app's hooks for the months and returns one
 * result. The math and each number's exact definition are in metrics.ts.
 * Nothing is written. A day is a UTC day, "2026-12-22". A day left out is
 * today.
 */

/**
 * Today as a UTC day.
 *
 * @server
 */
export function today(): Day {
  return dayOf(new Date());
}

/**
 * Every number of the runway page: cash, the burn of each month, the
 * average burn, the runway, the run rates and the cash-flow positive month.
 *
 * @server
 */
export function cashSummary(asOf: Day = today()): CashSummary {
  return cashSummaryOf(cashRows(), incomeRows(), asOf);
}

/**
 * How long cash lasts at the average net burn of the last three complete
 * months. Null when no month is complete.
 *
 * @server
 */
export function runway(asOf: Day = today()): Runway | null {
  return cashSummary(asOf).runway;
}
