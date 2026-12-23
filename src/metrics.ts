import {
  BurnMonth,
  CashFlowPositive,
  CashFlowState,
  CashMonth,
  CashSummary,
  Day,
  IncomeMonth,
  Month,
  Runway,
  RunwayState,
} from "./models";

/*
 * The math of the cash metrics. Every function here takes plain rows and
 * returns a number or a typed result, reads no database and no clock, so a
 * test gives it fixed months and checks the result.
 */

/** How many complete months the average burn counts. */
export const AVERAGED_MONTHS = 3;

/** The day of a time as a UTC day, "2026-12-22". */
export function dayOf(time: Date): Day {
  return time.toISOString().slice(0, 10);
}

/** The month of a day: "2026-12" for "2026-12-22". */
export function monthOf(day: Day): Month {
  return day.slice(0, 7);
}

/** A month a number of months after another. A negative count goes back. */
export function addMonths(month: Month, count: number): Month {
  const [year, number] = month.split("-").map(Number);

  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

/* The number of days in a month. */
function daysIn(month: Month): number {
  const [year, number] = month.split("-").map(Number);

  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}

/**
 * The same day of the month a number of months later. A day the later
 * month does not have becomes its last day: one month after January 31 is
 * February 28.
 */
export function addMonthsToDay(day: Day, count: number): Day {
  const month = addMonths(monthOf(day), count);
  const dayOfMonth = Math.min(Number(day.slice(8, 10)), daysIn(month));

  return `${month}-${String(dayOfMonth).padStart(2, "0")}`;
}

/** A day a number of days after another. */
export function addDays(day: Day, count: number): Day {
  const time = new Date(`${day}T00:00:00Z`);

  time.setUTCDate(time.getUTCDate() + count);

  return dayOf(time);
}

/** The net burn of a month: cash out less cash in. Below zero, cash grew. */
export function netBurnOf(month: CashMonth): number {
  return month.outCents - month.inCents;
}

/** The gross burn of a month: cash out, with no cash in taken off. */
export function grossBurnOf(month: CashMonth): number {
  return month.outCents;
}

/**
 * The months of the table and the charts, the oldest first. A month before
 * the month of asOf is complete. The month of asOf is still running.
 */
export function burnByMonthOf(cash: CashMonth[], asOf: Day): BurnMonth[] {
  const current = monthOf(asOf);
  const sorted = [...cash].sort((a, b) => a.month.localeCompare(b.month));

  return sorted.map((each) => {
    return {
      month: each.month,
      startingCents: each.endingCents - each.inCents + each.outCents,
      inCents: each.inCents,
      outCents: each.outCents,
      netBurnCents: netBurnOf(each),
      grossBurnCents: grossBurnOf(each),
      endingCents: each.endingCents,
      complete: each.month < current,
    };
  });
}

/* The complete months, the oldest first. */
function completeOf(months: BurnMonth[]): BurnMonth[] {
  return months.filter((each) => each.complete);
}

/**
 * The average net burn of the last complete months, three unless count
 * says otherwise, in whole cents. Null when no month is complete.
 */
export function averageBurnOf(months: BurnMonth[], count: number = AVERAGED_MONTHS): number | null {
  const recent = completeOf(months).slice(-count);

  if (recent.length === 0) {
    return null;
  }

  const total = recent.reduce((sum, each) => sum + each.netBurnCents, 0);

  return Math.round(total / recent.length);
}

/**
 * How long cash lasts at an average burn, counted from a day. With an
 * average burn above zero, the result is the number of months and the day
 * cash reaches zero. With an average burn of zero or below, cash is not
 * going down and the result says so. It carries no number of months.
 *
 * The day is asOf plus the whole months by the calendar, plus thirty days
 * for each month of the part that is left, rounded to a day.
 */
export function runwayOf(cashCents: number, averageBurnCents: number, asOf: Day): Runway {
  if (averageBurnCents <= 0) {
    return { state: RunwayState.NotBurning, averageBurnCents };
  }

  const exact = Math.max(cashCents, 0) / averageBurnCents;
  const whole = Math.floor(exact);
  const days = Math.round((exact - whole) * 30);

  return {
    state: RunwayState.Burning,
    averageBurnCents,
    months: Math.round(exact * 10) / 10,
    runsOutOn: addDays(addMonthsToDay(asOf, whole), days),
  };
}

/* The income row of the last complete month, when the app returned one. */
function lastIncomeOf(income: IncomeMonth[], asOf: Day): IncomeMonth | null {
  const lastMonth = addMonths(monthOf(asOf), -1);

  return income.find((each) => each.month === lastMonth) ?? null;
}

/**
 * The revenue run rate: the revenue of the last complete month times 12.
 * Null when the app returned no row for that month.
 */
export function revenueRunRateOf(income: IncomeMonth[], asOf: Day): number | null {
  const last = lastIncomeOf(income, asOf);

  return last ? last.revenueCents * 12 : null;
}

/**
 * The expense run rate: the expenses of the last complete month times 12.
 * Null when the app returned no row for that month.
 */
export function expenseRunRateOf(income: IncomeMonth[], asOf: Day): number | null {
  const last = lastIncomeOf(income, asOf);

  return last ? last.expensesCents * 12 : null;
}

/**
 * The month the company became cash-flow positive, or the month it will.
 *
 * It became positive in the first month of the run of complete months, up
 * to the last one, in which cash did not go down. With cash still going
 * down in the last complete month, the month to come is worked out from
 * the last three complete months: when the burn fell from the first of
 * them to the last, it is taken to keep falling by the same amount a month
 * until it reaches zero. Anything else is unknown.
 */
export function cashFlowPositiveOf(months: BurnMonth[]): CashFlowPositive {
  const complete = completeOf(months);

  if (complete.length === 0) {
    return { state: CashFlowState.Unknown };
  }

  const last = complete[complete.length - 1];

  if (last.netBurnCents <= 0) {
    let first = complete.length - 1;

    while (first > 0 && complete[first - 1].netBurnCents <= 0) {
      first -= 1;
    }

    return { state: CashFlowState.Positive, since: complete[first].month };
  }

  if (complete.length < AVERAGED_MONTHS) {
    return { state: CashFlowState.Unknown };
  }

  const earlier = complete[complete.length - AVERAGED_MONTHS];
  const fallPerMonth = (earlier.netBurnCents - last.netBurnCents) / (AVERAGED_MONTHS - 1);

  if (fallPerMonth <= 0) {
    return { state: CashFlowState.Unknown };
  }

  const monthsToZero = Math.ceil(last.netBurnCents / fallPerMonth);

  return { state: CashFlowState.Projected, month: addMonths(last.month, monthsToZero) };
}

/**
 * Every number of the runway page from the rows of the two hooks. cash
 * holds each month up to the month of asOf. income holds the revenue and
 * expenses of the same months.
 */
export function cashSummaryOf(cash: CashMonth[], income: IncomeMonth[], asOf: Day): CashSummary {
  const months = burnByMonthOf(cash, asOf);
  const complete = completeOf(months);
  const averageBurnCents = averageBurnOf(months);
  const cashCents = months.length > 0 ? months[months.length - 1].endingCents : 0;
  const lastIncome = lastIncomeOf(income, asOf);

  return {
    asOf,
    months,
    cashCents,
    lastMonth: complete.length > 0 ? complete[complete.length - 1] : null,
    averagedMonths: complete.slice(-AVERAGED_MONTHS).map((each) => each.month),
    averageBurnCents,
    runway: averageBurnCents === null ? null : runwayOf(cashCents, averageBurnCents, asOf),
    revenueRunRateCents: revenueRunRateOf(income, asOf),
    lastMonthRevenueCents: lastIncome ? lastIncome.revenueCents : null,
    expenseRunRateCents: expenseRunRateOf(income, asOf),
    cashFlowPositive: cashFlowPositiveOf(months),
  };
}
