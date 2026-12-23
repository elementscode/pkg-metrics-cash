import { Request, Response } from "@elements/app";
import { authorize, metricsCashOptions } from "../../configure";
import { CashSummary, MetricsCashAction } from "../../models";
import { cashSummary } from "../../services";

/** How many months the charts and the table of the runway page show. */
const MONTHS_SHOWN = 12;

/** What the runway page shows, as its load function returns it. */
export interface RunwayData {
  /** The page's title, for the app's <title>. */
  title: string;

  currency: string;

  /** Every number of the page. Its months are the last twelve, the oldest first. */
  summary: CashSummary;
}

/**
 * The links of the runway page, which the app's wrapper template passes as
 * `links`. month returns the address of the app's page for one month, such
 * as the month's statements, given the month as "2026-08". A month of a
 * chart and of the table opens it. An app with no page for a month passes
 * null: a click on a chart then opens nothing, and a month of the table is
 * text with no link.
 */
export interface RunwayLinks {
  month: ((month: string) => string) | null;
}

/**
 * Loads the runway page: cash, the net burn of the last complete month,
 * the runway, the revenue run rate, and the last twelve months of cash and
 * burn. The app's two hooks are each called once. It has a route's
 * signature, so an app's route passes its own req and res.
 *
 * @server
 */
export default function load(req: Request, res: Response): RunwayData {
  authorize(MetricsCashAction.Read);

  const options = metricsCashOptions();
  const summary = cashSummary();

  return {
    title: "Runway",
    currency: options.currency,
    summary: { ...summary, months: summary.months.slice(-MONTHS_SHOWN) },
  };
}
