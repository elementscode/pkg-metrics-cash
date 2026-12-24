import {
  BurnMonth,
  CashFlowPositive,
  CashFlowState,
  CashHistory,
  CashMonth,
  CashSummary,
  Day,
  IncomeMonth,
  Month,
  Runway,
  RunwayState,
  RunwayText,
  SHORT_RUNWAY_MONTHS,
} from "./models";
import { dayName, money } from "./format";

/*
 * The math of the cash metrics, and the words of a runway. Every function
 * here takes plain rows and returns a number, a typed result or text,
 * reads no database and no clock, so a test gives it fixed months and
 * checks the result.
 */

/** How many complete months the average burn counts. */
export const AVERAGED_MONTHS = 3;

/**
 * The longest runway and the furthest cash-flow positive month the package
 * works out: 1,200 months, which is 100 years. A calendar has no day for a
 * runway of millions of months, which is what a very small burn against a
 * large balance gives.
 */
export const LONGEST_MONTHS = 1200;

/**
 * What each number of the runway page is, in a sentence or two, as the
 * functions below work it out. The page shows the sentence behind the info
 * button of the number's card. A sentence changes with its function, and
 * none explains a term with the term itself.
 */
export const ABOUT = {
  cash: "The money the company holds today: the opening balances of the cash accounts in the books plus the money that came in, less the money that went out.",
  netBurn:
    "The money that went out less the money that came in over the last complete month. An opening balance is not money that came in. Below zero, more came in than went out.",
  runway:
    "How many months the money lasts: the balance today divided by the average, over the last three complete months, of money out less money in.",
  revenueRunRate:
    "The revenue of the last complete month times 12. The expenses under it are the expenses of that month times 12.",
};

/* Two digits of a month or a day of the month: "03" for 3. */
function two(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * The calendar day of a time on the app server's clock, "2026-12-22". The
 * day is the server's local day, in the time zone its process runs in, so
 * it is the day a page of the app prints for the same moment.
 */
export function dayOf(time: Date): Day {
  return `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
}

/* A day from a time that calendar arithmetic made at midnight UTC. */
function utcDay(time: Date): Day {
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

  return utcDay(time);
}

/** The net burn of a month: cash out less cash in. Below zero, cash grew. */
export function netBurnOf(month: CashMonth): number {
  return month.outCents - month.inCents;
}

/**
 * The cash of each month from a cash history, the oldest first, from the
 * month of the first opening or movement to lastMonth. A month with
 * neither ends with the cash of the month before.
 *
 * A movement is cash in or cash out of its month. An opening adds to the
 * month's ending cash and to no month's cash in, so the balance the books
 * began with never lowers a burn.
 */
export function cashByMonthOf(history: CashHistory, lastMonth: Month): CashMonth[] {
  const moved = new Map<Month, { inCents: number; outCents: number; openedCents: number }>();
  let firstMonth = "";

  function monthRow(day: Day): { inCents: number; outCents: number; openedCents: number } {
    const month = monthOf(day);
    const found = moved.get(month) ?? { inCents: 0, outCents: 0, openedCents: 0 };

    moved.set(month, found);

    if (firstMonth === "" || month < firstMonth) {
      firstMonth = month;
    }

    return found;
  }

  for (const opening of history.openings) {
    monthRow(opening.day).openedCents += opening.cents;
  }

  for (const movement of history.movements) {
    const row = monthRow(movement.day);

    if (movement.cents > 0) {
      row.inCents += movement.cents;
    } else {
      row.outCents -= movement.cents;
    }
  }

  const months: CashMonth[] = [];
  let endingCents = 0;

  for (let month = firstMonth; month !== "" && month <= lastMonth; month = addMonths(month, 1)) {
    const found = moved.get(month) ?? { inCents: 0, outCents: 0, openedCents: 0 };

    endingCents += found.openedCents + found.inCents - found.outCents;
    months.push({ month, endingCents, inCents: found.inCents, outCents: found.outCents });
  }

  return months;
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
 * for each month of the part that is left, rounded to a day. A runway
 * longer than LONGEST_MONTHS is given as LONGEST_MONTHS, with the day that
 * many months after asOf.
 */
export function runwayOf(cashCents: number, averageBurnCents: number, asOf: Day): Runway {
  if (averageBurnCents <= 0) {
    return { state: RunwayState.NotBurning, averageBurnCents };
  }

  const exact = Math.min(Math.max(cashCents, 0) / averageBurnCents, LONGEST_MONTHS);
  const whole = Math.floor(exact);
  const days = Math.round((exact - whole) * 30);
  const months = Math.round(exact * 10) / 10;

  return {
    state: RunwayState.Burning,
    averageBurnCents,
    months,
    runsOutOn: addDays(addMonthsToDay(asOf, whole), days),
    isShort: months < SHORT_RUNWAY_MONTHS,
  };
}

/**
 * A runway in words: the number a card shows, the sentence under it and
 * its tone. A runway that is not known, which is null, says so and is
 * never written as zero months. currency is the currency the amount of a
 * growing month is written in.
 *
 * This is the one place the words of a runway are written. The runway
 * page calls it, and an app passes its result to any other page that
 * shows the runway.
 */
export function runwayTextOf(runway: Runway | null, currency: string = "USD"): RunwayText {
  if (runway === null) {
    return { value: "No month yet", detail: "Runway is known when a month ends", tone: "neutral" };
  }

  if (runway.state === RunwayState.NotBurning) {
    return {
      value: "Not burning",
      detail: runway.averageBurnCents === 0
        ? "Cash is level, so it does not run out"
        : `Cash grows ${money(-runway.averageBurnCents, currency)} a month, so it does not run out`,
      tone: "good",
    };
  }

  return {
    value: runway.months === 1 ? "1 month" : `${runway.months} months`,
    detail: `Cash runs out on ${dayName(runway.runsOutOn)}`,
    tone: runway.isShort ? "bad" : "neutral",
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

  // A burn that falls by a cent a month reaches zero in a month no
  // calendar has, and says nothing about the company.
  if (monthsToZero > LONGEST_MONTHS) {
    return { state: CashFlowState.Unknown };
  }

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
