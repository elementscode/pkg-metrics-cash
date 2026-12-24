import { cashRows, incomeRows } from "./configure";
import { cashSummaryOf, dayOf } from "./metrics";
import { CashSummary, Day } from "./models";

/**
 * Each function here asks the app's hooks for the months and returns one
 * result. The math and each number's exact definition are in metrics.ts.
 * Nothing is written. A day is a calendar day, "2026-12-22". A day left out is
 * today.
 */

/**
 * Today on the app server's clock: the local day of the time zone its
 * process runs in, which is the day the app's other pages print.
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
