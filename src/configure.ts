import { AuthError, ForbiddenError, session } from "@elements/app";
import { CashMonth, IncomeMonth, MetricsCashAction } from "./models";

/**
 * Plain values from the app's config.jsoc, passed as `config.metricsCash`.
 */
export interface MetricsCashOptions {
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
 * Throws a ForbiddenError unless the app's `authorize` hook returns true
 * for the action. The package decides: a hook that returns false or
 * nothing refuses, and so does no hook. The hook's answer is waited for,
 * so a hook that reads the user's roles from the database refuses before
 * anything is loaded. An error the hook throws is passed on unchanged.
 * With nobody signed in the package throws an AuthError, which an app's
 * guard sends to sign in, and does not call the hook. The build sends each call to authorizeAsync and
 * awaits it.
 *
 * @server
 * @redirect to=authorizeAsync
 */
export function authorize(action: MetricsCashAction): void {
  throw new Error("@elements/metrics-cash: authorize() is called through authorizeAsync().");
}

/*
 * The actions a person takes with no session. The package has none: the
 * runway page is for a signed-in person.
 */
const PUBLIC_ACTIONS: ReadonlySet<MetricsCashAction> = new Set<MetricsCashAction>();

/** @server */
export async function authorizeAsync(action: MetricsCashAction): Promise<void> {
  // Nobody is signed in, so the package refuses and the hook is not asked:
  // a hook never decides for a request that has no user.
  if (!PUBLIC_ACTIONS.has(action) && !session.isLoggedIn()) {
    throw new AuthError();
  }

  if (!hooks.authorize) {
    throw new ForbiddenError(
      "@elements/metrics-cash: pass an authorize function to metricsCash.configure() to allow access.",
    );
  }

  if ((await hooks.authorize(action)) !== true) {
    throw new ForbiddenError();
  }
}

/**
 * The cash of each month, from the app's `cashByMonth` hook. The build
 * sends each call to cashRowsAsync and awaits it.
 *
 * @server
 * @redirect to=cashRowsAsync
 */
export function cashRows(): CashMonth[] {
  throw new Error("@elements/metrics-cash: cashRows() is called through cashRowsAsync().");
}

/** @server */
export async function cashRowsAsync(): Promise<CashMonth[]> {
  if (!hooks.cashByMonth) {
    throw new Error("@elements/metrics-cash: pass a cashByMonth function to metricsCash.configure().");
  }

  return await hooks.cashByMonth();
}

/**
 * The revenue and expenses of each month, from the app's `incomeByMonth`
 * hook. The build sends each call to incomeRowsAsync and awaits it.
 *
 * @server
 * @redirect to=incomeRowsAsync
 */
export function incomeRows(): IncomeMonth[] {
  throw new Error("@elements/metrics-cash: incomeRows() is called through incomeRowsAsync().");
}

/** @server */
export async function incomeRowsAsync(): Promise<IncomeMonth[]> {
  if (!hooks.incomeByMonth) {
    throw new Error("@elements/metrics-cash: pass an incomeByMonth function to metricsCash.configure().");
  }

  return await hooks.incomeByMonth();
}
