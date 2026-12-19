import { useCallback, useEffect, useState } from "react";
import { apiErrorMessage, getJson, sendJson } from "@/lib/api";
import { Language } from "@/i18n/translations";
import type {
  PortfolioApiResponse,
  TransactionDTO,
  TransactionsApiResponse,
} from "@/types/api";

const TRANSACTIONS_PAGE_SIZE = 10;

export interface SettingsInput {
  marketOpenTime: string;
  marketCloseTime: string;
}

export interface RegisterInput {
  email: string;
  username: string;
  fullName: string;
  password: string;
}

/**
 * Owns the portfolio payload plus every write to the backend.
 *
 * Views stay presentational: they read `portfolio` and call the actions here,
 * which re-sync the whole payload after each successful write (the API always
 * replies with the freshly recomputed portfolio) and surface a toast message.
 */
export function usePortfolio(lang: Language, notify: (msg: string) => void) {
  const [portfolio, setPortfolio] = useState<PortfolioApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [refreshingQuotes, setRefreshingQuotes] = useState(false);
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [transactionsTotal, setTransactionsTotal] = useState(0);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  /** True once the first transaction-log page has been fetched at least once. */
  const [transactionsLoaded, setTransactionsLoaded] = useState(false);

  const apply = useCallback((data: PortfolioApiResponse) => {
    setPortfolio(data);
    setIsUnauthenticated(false);
  }, []);

  const refresh = useCallback(
    async (refreshQuotes = false) => {
      if (refreshQuotes) setRefreshingQuotes(true);
      const res = await getJson<PortfolioApiResponse>(
        `/api/portfolio${refreshQuotes ? "?refresh=true" : ""}`
      );
      if (res.status === 401) {
        setIsUnauthenticated(true);
      } else if (res.ok && res.data) {
        apply(res.data);
      }
      setLoading(false);
      setRefreshingQuotes(false);
    },
    [apply]
  );

  /** Fetch the next page of positions and append them to `portfolio.positions`. */
  const loadMorePositions = useCallback(async () => {
    if (!portfolio) return;
    const offset = portfolio.positions.length;
    const res = await getJson<PortfolioApiResponse>(
      `/api/portfolio?position_limit=5&position_offset=${offset}`
    );
    if (res.ok && res.data) {
      const data = res.data;
      setPortfolio((prev) =>
        prev
          ? {
              ...prev,
              positions: [...prev.positions, ...data.positions],
              positionsTotal: data.positionsTotal,
            }
          : data
      );
    }
  }, [portfolio]);

  /** Reset the positions list back to the first page. */
  const resetPositions = useCallback(async () => {
    const res = await getJson<PortfolioApiResponse>(
      "/api/portfolio?position_limit=5&position_offset=0"
    );
    if (res.ok && res.data) {
      apply(res.data);
    }
  }, [apply]);

  /** Fetch the first page of the transaction log from the dedicated endpoint. */
  const loadTransactions = useCallback(async () => {
    setTransactionsLoading(true);
    const res = await getJson<TransactionsApiResponse>(
      `/api/transactions?limit=${TRANSACTIONS_PAGE_SIZE}&offset=0`
    );
    if (res.status === 401) {
      setIsUnauthenticated(true);
    } else if (res.ok && res.data) {
      setTransactions(res.data.transactions);
      setTransactionsTotal(res.data.transactionsTotal);
    }
    setTransactionsLoaded(true);
    setTransactionsLoading(false);
  }, []);

  /** Fetch the next page of transactions and append them to the log. */
  const loadMoreTransactions = useCallback(async () => {
    const offset = transactions.length;
    const res = await getJson<TransactionsApiResponse>(
      `/api/transactions?limit=${TRANSACTIONS_PAGE_SIZE}&offset=${offset}`
    );
    if (res.status === 401) {
      setIsUnauthenticated(true);
    } else if (res.ok && res.data) {
      const data = res.data;
      setTransactions((prev) => [...prev, ...data.transactions]);
      setTransactionsTotal(data.transactionsTotal);
    }
  }, [transactions.length]);

  /** Reset the transactions list back to the first page. */
  const resetTransactions = useCallback(async () => {
    const res = await getJson<TransactionsApiResponse>(
      `/api/transactions?limit=${TRANSACTIONS_PAGE_SIZE}&offset=0`
    );
    if (res.status === 401) {
      setIsUnauthenticated(true);
    } else if (res.ok && res.data) {
      setTransactions(res.data.transactions);
      setTransactionsTotal(res.data.transactionsTotal);
    }
  }, []);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  const deleteTransaction = useCallback(
    async (id: string) => {
      const res = await sendJson<PortfolioApiResponse>(
        `/api/transactions/delete?id=${id}`,
        "DELETE"
      );
      if (res.ok && res.data) {
        apply(res.data);
        await loadTransactions();
        notify(lang === "fa" ? "تراکنش حذف شد." : "Transaction deleted.");
        return true;
      }
      notify(
        apiErrorMessage(
          res.data,
          lang === "fa" ? "خطا در حذف تراکنش" : "Failed to delete transaction."
        )
      );
      return false;
    },
    [apply, lang, loadTransactions, notify]
  );

  const saveSettings = useCallback(
    async (input: SettingsInput) => {
      const res = await sendJson<PortfolioApiResponse>(
        "/api/settings",
        "PUT",
        input
      );
      if (res.ok && res.data) {
        apply(res.data);
        notify(
          lang === "fa"
            ? "تنظیمات با موفقیت ذخیره شد."
            : "Settings saved."
        );
        return true;
      }
      return false;
    },
    [apply, lang, notify]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const res = await sendJson<{ error?: string }>(
        "/api/auth/change-password",
        "POST",
        {
          currentPassword,
          newPassword,
        }
      );
      if (res.ok) {
        notify(
          lang === "fa"
            ? "رمز عبور با موفقیت تغییر یافت."
            : "Password updated."
        );
        return true;
      }
      notify(apiErrorMessage(res.data, "Failed to update password"));
      return false;
    },
    [lang, notify]
  );

  /** Returns an error message on failure, or `null` when the session started. */
  const login = useCallback(
    async (identifier: string, password: string) => {
      const res = await sendJson<{ error?: string }>("/api/auth/login", "POST", {
        identifier,
        password,
      });
      if (!res.ok) {
        return apiErrorMessage(res.data, "Authentication failed");
      }
      await refresh(false);
      return null;
    },
    [refresh]
  );

  /** Returns an error message on failure, or `null` when the account was created. */
  const register = useCallback(
    async (input: RegisterInput) => {
      const res = await sendJson<{ error?: string }>(
        "/api/auth/register",
        "POST",
        input
      );
      if (!res.ok) {
        return apiErrorMessage(res.data, "Authentication failed");
      }
      await refresh(false);
      return null;
    },
    [refresh]
  );

  const logout = useCallback(async () => {
    await sendJson("/api/auth/logout", "POST");
    setIsUnauthenticated(true);
    setPortfolio(null);
    setTransactions([]);
    setTransactionsTotal(0);
    setTransactionsLoaded(false);
  }, []);

  return {
    portfolio,
    loading,
    isUnauthenticated,
    refreshingQuotes,
    transactions,
    transactionsTotal,
    transactionsLoading,
    transactionsLoaded,
    refresh,
    apply,
    loadMorePositions,
    resetPositions,
    loadTransactions,
    loadMoreTransactions,
    resetTransactions,
    deleteTransaction,
    saveSettings,
    changePassword,
    login,
    register,
    logout,
  };
}

export type PortfolioController = ReturnType<typeof usePortfolio>;
