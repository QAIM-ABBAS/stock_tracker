/** Every URL the app owns, in one place so links and routes cannot drift apart. */
export const routes = {
  dashboard: "/dashboard",
  transactions: "/transactions",
  /** Buy / Sell transaction form page (new transaction). */
  newTransaction: "/transactions/new",
  /** Buy / Sell transaction form page in edit mode. */
  editTransaction: (id: string) => `/transactions/${encodeURIComponent(id)}/edit`,
  settings: "/settings",
  /** Per-symbol view; the symbol id becomes part of the browser URL. */
  stockDetail: (symbolId: string) => `/stocks/${encodeURIComponent(symbolId)}`,
} as const;
