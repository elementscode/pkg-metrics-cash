/** What a person can do in the cash metrics. The app's authorize hook is given one. */
export enum MetricsCashAction {
  /** Open the runway page and read every number on it. */
  Read,
}

/** A calendar day in UTC, written "2026-12-22". */
export type Day = string;

/** A calendar month in UTC, written "2026-12". */
export type Month = string;

/** One change of cash on a day, in whole cents: above zero cash came in, below zero it went out. */
export interface CashMovement {
  day: Day;
  cents: number;
}

/**
 * Everything that changed the company's cash, for cashByMonthOf().
 *
 * openings are the amounts of cash put on the books without being earned
 * or spent: the balance a bank account held on the day the books began,
 * and money the owners put in. An opening adds to the cash the company
 * holds. It is not a cash movement, so it is never cash in and it never
 * lowers a month's burn.
 *
 * movements are the cash the company took in and paid out.
 */
export interface CashHistory {
  openings: CashMovement[];
  movements: CashMovement[];
}

/**
 * The company's cash in one month, as the app's `cashByMonth` hook returns
 * it. Cash is the balance of the cash accounts in the app's books. Money
 * moved between two of the company's own accounts is neither cash in nor
 * cash out, and neither is an opening balance: an opening balance is in
 * endingCents and in no month's inCents. cashByMonthOf() builds these rows
 * from a CashHistory and keeps that rule. Amounts are whole cents.
 */
export interface CashMonth {
  month: Month;

  /** Cash at the end of the month, or today for the month that is running. */
  endingCents: number;

  /** Cash that came in during the month. */
  inCents: number;

  /** Cash that went out during the month. */
  outCents: number;
}

/**
 * What the company earned and what it cost in one month, as the app's
 * `incomeByMonth` hook returns it, in whole cents.
 */
export interface IncomeMonth {
  month: Month;
  revenueCents: number;
  expensesCents: number;
}

/** One month of the runway page's table and charts, in whole cents. */
export interface BurnMonth {
  month: Month;

  /** Cash at the start of the month: its ending cash less cash in plus cash out. */
  startingCents: number;
  inCents: number;
  outCents: number;

  /** Cash out less cash in. Below zero, cash grew by that much. */
  netBurnCents: number;
  endingCents: number;

  /** False for the month that is still running, which no average counts. */
  complete: boolean;
}

/** A runway of fewer months than this is short. */
export const SHORT_RUNWAY_MONTHS = 6;

/** Whether the company is spending its cash or adding to it. */
export enum RunwayState {
  /** Cash went down on average, so it runs out on a day. */
  Burning = "burning",

  /** Cash grew or stayed level on average, so it does not run out. */
  NotBurning = "notBurning",
}

/** How long the cash lasts at the average burn. */
export interface BurningRunway {
  state: RunwayState.Burning;

  /** The average net burn of a month, above zero. */
  averageBurnCents: number;

  /** Cash divided by the average burn, to one decimal: 14.2. */
  months: number;

  /** The day cash reaches zero at the average burn. */
  runsOutOn: Day;

  /** True when the cash lasts less than SHORT_RUNWAY_MONTHS months, which a page draws as bad news. */
  isShort: boolean;
}

/** The runway of a company whose cash is not going down. It has no end date. */
export interface NotBurningRunway {
  state: RunwayState.NotBurning;

  /** The average net burn of a month, zero or below. Below zero, cash grew by that much a month. */
  averageBurnCents: number;
}

export type Runway = BurningRunway | NotBurningRunway;

/** Whether a runway is good news, bad news or neither. The values are the tones of a StatCard. */
export type RunwayTone = "good" | "bad" | "neutral";

/**
 * A runway in words, as runwayTextOf() returns it. The runway page draws
 * it, and an app passes it to any other page that shows the runway, so
 * the words and the tone are written once.
 */
export interface RunwayText {
  /** The runway as a card's number: "14.2 months", "Not burning", or "No month yet" when it is not known. */
  value: string;

  /** The sentence under the number, such as "Cash runs out on Feb 22, 2028". */
  detail: string;

  /** good for cash that is not going down, bad for a short runway, neutral otherwise. */
  tone: RunwayTone;
}

/** What the months say about cash coming in faster than it goes out. */
export enum CashFlowState {
  /** Cash has grown in every complete month since a month. */
  Positive = "positive",

  /** Cash still goes down, by less each month, and reaches zero burn in a month to come. */
  Projected = "projected",

  /** The months show neither. */
  Unknown = "unknown",
}

export type CashFlowPositive =
  | { state: CashFlowState.Positive; since: Month }
  | { state: CashFlowState.Projected; month: Month }
  | { state: CashFlowState.Unknown };

/** Every number of the runway page, worked out from the two hooks. */
export interface CashSummary {
  asOf: Day;

  /** Each month the hooks returned, the oldest first. */
  months: BurnMonth[];

  /** Cash now: the ending cash of the newest month. */
  cashCents: number;

  /** The last complete month, or null when no month is complete. */
  lastMonth: BurnMonth | null;

  /** The complete months the average burn counts, the oldest first. At most three. */
  averagedMonths: Month[];

  /** The average net burn of those months, or null when no month is complete. */
  averageBurnCents: number | null;

  /** Null when no month is complete. */
  runway: Runway | null;

  /** The last complete month's revenue times 12, or null with no revenue for that month. */
  revenueRunRateCents: number | null;

  /** The last complete month's revenue, or null with none. */
  lastMonthRevenueCents: number | null;

  /** The last complete month's expenses times 12, or null with none. */
  expenseRunRateCents: number | null;
  cashFlowPositive: CashFlowPositive;
}
