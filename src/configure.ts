import { ForbiddenError } from "@elements/app";
import { CashMonth, IncomeMonth, MetricsCashAction } from "./models";

/**
 * Plain values from the app's config.jsoc, passed as `config.metricsCash`.
 */
export interface MetricsCashOptions {
  /**
   * The start of the link to one month's statements, such as
   * "/books/statements?span=month&period=". The month, "2026-08", is added
   * to its end. When set, a month of a chart or of the table opens that
   * link. Left out, a month is plain text and a click does nothing.
   */
  monthPath?: string;

  /** The currency every amount is written in. */
  currency?: string;
}

/** Functions the app passes to the cash metrics. */
export interface MetricsCashHooks {
  /**
   * Decides whether the current session may take an action. It is given
   * the action and returns true to allow it. Any other result refuses:
   * false, nothing, or a throw. The runway page's load calls it first with
   * `MetricsCashAction.Read`. With no `authorize` passed, it refuses.
   */
  authorize?: (action: MetricsCashAction) => boolean | Promise<boolean>;

  /**
   * Returns the company's cash month by month, up to the month that is
   * running: the cash at the end of each month, and the cash that came in
   * and went out during it. The package has no table of its own and reads
   * every cash number from this function.
   */
  cashByMonth?: () => CashMonth[] | Promise<CashMonth[]>;

  /**
   * Returns the revenue and the expenses of each month, up to the month
   * that is running. The run rates are worked out from it.
   */
  incomeByMonth?: () => IncomeMonth[] | Promise<IncomeMonth[]>;
}

const DEFAULTS: Required<MetricsCashOptions> = {
  monthPath: "",
  currency: "USD",
};

let options: Required<MetricsCashOptions> = DEFAULTS;

let hooks: MetricsCashHooks = {};

/**
 * Sets the options and hooks. Call it in the app's setup/packages.ts, which
 * the web server, the job worker and tests all run.
 *
 * @server
 */
export function configure(opts?: MetricsCashOptions, fns?: MetricsCashHooks): void {
  options = { ...DEFAULTS, ...opts };
  hooks = { ...fns };
}

/** @server */
export function metricsCashOptions(): Required<MetricsCashOptions> {
  return options;
}

/**
 * Returns the value of a hook that may be async. A hook the app passes can
 * query the database, and the build then makes it async. The build awaits
 * this call, so the functions that call hooks are written like the rest of
 * the package, without `await`.
 *
 * @redirect to=settleAsync
 */
export function settle<T>(value: T | Promise<T>): T {
  return value as T;
}

export async function settleAsync<T>(value: T | Promise<T>): Promise<T> {
  return await value;
}

/**
 * Throws unless the app's `authorize` hook returns true for the action.
 * The hook's answer is waited for, so a hook that reads the user's roles
 * from the database refuses before anything is loaded. A hook that
 * returns false or nothing is refused with ForbiddenError, and an error
 * the hook throws, such as AuthError for a person who is not signed in,
 * is passed on unchanged.
 *
 * @server
 */
export function authorize(action: MetricsCashAction): void {
  if (!hooks.authorize) {
    throw new ForbiddenError(
      "@elements/metrics-cash: pass an authorize function to metricsCash.configure() to allow access.",
    );
  }

  if (settle(hooks.authorize(action)) !== true) {
    throw new ForbiddenError();
  }
}

/**
 * The cash of each month, from the app's `cashByMonth` hook.
 *
 * @server
 */
export function cashRows(): CashMonth[] {
  if (!hooks.cashByMonth) {
    throw new Error("@elements/metrics-cash: pass a cashByMonth function to metricsCash.configure().");
  }

  return settle(hooks.cashByMonth());
}

/**
 * The revenue and expenses of each month, from the app's `incomeByMonth` hook.
 *
 * @server
 */
export function incomeRows(): IncomeMonth[] {
  if (!hooks.incomeByMonth) {
    throw new Error("@elements/metrics-cash: pass an incomeByMonth function to metricsCash.configure().");
  }

  return settle(hooks.incomeByMonth());
}
