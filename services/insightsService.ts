import { ReviewRequest } from "../types";

/**
 * Dashboard insights are produced by a backend service, never by the browser.
 * Set VITE_INSIGHTS_ENDPOINT to a URL that accepts
 *   POST { requests: { type, amount, status }[] }
 * and answers { summary: string }. When it is not set the feature is off.
 */
const ENDPOINT = import.meta.env.VITE_INSIGHTS_ENDPOINT as string | undefined;

export const INSIGHTS_NOT_CONFIGURED =
  "AI insights are not configured for this environment.";

export const getDashboardInsights = async (requests: ReviewRequest[]): Promise<string> => {
  if (!ENDPOINT) return INSIGHTS_NOT_CONFIGURED;

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: requests.map(r => ({ type: r.type, amount: r.amount, status: r.status })),
      }),
    });
    if (!response.ok) throw new Error(`Insights service returned ${response.status}`);
    const data = (await response.json()) as { summary?: string };
    return data.summary?.trim() || "No insights were returned for the current queue.";
  } catch (error) {
    console.error("Error generating insights:", error);
    return "Unable to generate insights at this time. Please check your network connection.";
  }
};
