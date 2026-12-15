import { useCallback, useEffect, useState } from "react";
import Decimal from "decimal.js";
import { apiErrorMessage, getJson, sendJson } from "@/lib/api";
import { normalizeNumericInput } from "@/lib/format";
import { Language } from "@/i18n/translations";
import type { PortfolioApiResponse } from "@/types/api";

/** Broker form values as typed by the user; percentages, not fractions. */
export interface BrokerInput {
  name: string;
  buyFeePct: string;
  sellFeePct: string;
  sellTaxPct: string;
  isDefault: boolean;
}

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

/** Converts a typed percentage ("0.3712") into the API's fraction ("0.003712"). */
function percentToRate(value: string): string {
  return new Decimal(normalizeNumericInput(value)).div(100).toFixed(6);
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

  /** Fetch the next page of transactions and append them to `portfolio.transactions`. */
  const loadMoreTransactions = useCallback(async () => {
    if (!portfolio) return;
    const offset = portfolio.transactions.length;
    const res = await getJson<PortfolioApiResponse>(
      `/api/portfolio?transaction_limit=10&transaction_offset=${offset}`
    );
    if (res.ok && res.data) {
      const data = res.data;
      setPortfolio((prev) =>
        prev
          ? {
              ...prev,
              transactions: [...prev.transactions, ...data.transactions],
              transactionsTotal: data.transactionsTotal,
            }
          : data
      );
    }
  }, [portfolio]);

  /** Reset the transactions list back to the first page. */
  const resetTransactions = useCallback(async () => {
    const res = await getJson<PortfolioApiResponse>(
      "/api/portfolio?transaction_limit=10&transaction_offset=0"
    );
    if (res.ok && res.data) {
      apply(res.data);
    }
  }, [apply]);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  const deleteTransaction = useCallback(
    async (id: string) => {
      const res = await sendJson<PortfolioApiResponse>(
        `/api/transactions?id=${id}`,
        "DELETE"
      );
      if (res.ok && res.data) {
        apply(res.data);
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
    [apply, lang, notify]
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
      const res = await sendJson<{ error?: string }>("/api/auth", "POST", {
        action: "change_password",
        currentPassword,
        newPassword,
      });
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

  const createBroker = useCallback(
    async (input: BrokerInput) => {
      const res = await sendJson<PortfolioApiResponse>("/api/brokers", "POST", {
        name: input.name.trim(),
        buyFeePct: percentToRate(input.buyFeePct),
        sellFeePct: percentToRate(input.sellFeePct),
        sellTaxPct: percentToRate(input.sellTaxPct),
        isDefault: false,
      });
      if (res.ok && res.data) {
        apply(res.data);
        notify(lang === "fa" ? "کارگزاری ثبت شد." : "Broker created.");
        return true;
      }
      notify(apiErrorMessage(res.data, "Failed to create broker."));
      return false;
    },
    [apply, lang, notify]
  );

  const updateBroker = useCallback(
    async (id: string, input: BrokerInput) => {
      const res = await sendJson<PortfolioApiResponse>(
        `/api/brokers/${id}`,
        "PUT",
        {
          name: input.name.trim(),
          buyFeePct: percentToRate(input.buyFeePct),
          sellFeePct: percentToRate(input.sellFeePct),
          sellTaxPct: percentToRate(input.sellTaxPct),
          isDefault: input.isDefault,
        }
      );
      if (res.ok && res.data) {
        apply(res.data);
        notify(
          lang === "fa" ? "کارگزاری به‌روزرسانی شد." : "Broker updated."
        );
        return true;
      }
      notify(apiErrorMessage(res.data, "Failed to update broker."));
      return false;
    },
    [apply, lang, notify]
  );

  const deleteBroker = useCallback(
    async (id: string) => {
      const confirmed = window.confirm(
        lang === "fa" ? "حذف این کارگزاری؟" : "Delete this broker?"
      );
      if (!confirmed) return false;

      const res = await sendJson<PortfolioApiResponse>(
        `/api/brokers/${id}`,
        "DELETE"
      );
      if (res.ok && res.data) {
        apply(res.data);
        notify(lang === "fa" ? "کارگزاری حذف شد." : "Broker deleted.");
        return true;
      }
      notify(apiErrorMessage(res.data, "Failed to delete broker."));
      return false;
    },
    [apply, lang, notify]
  );

  const setDefaultBroker = useCallback(
    async (id: string) => {
      const res = await sendJson<PortfolioApiResponse>(
        `/api/brokers/${id}`,
        "PUT",
        { isDefault: true }
      );
      if (res.ok && res.data) {
        apply(res.data);
        notify(
          lang === "fa"
            ? "کارگزاری پیش‌فرض تنظیم شد."
            : "Default broker set."
        );
        return true;
      }
      notify(apiErrorMessage(res.data, "Failed to set default broker."));
      return false;
    },
    [apply, lang, notify]
  );

  /** Returns an error message on failure, or `null` when the session started. */
  const login = useCallback(
    async (identifier: string, password: string) => {
      const res = await sendJson<{ error?: string }>("/api/auth", "POST", {
        action: "login",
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
      const res = await sendJson<{ error?: string }>("/api/auth", "POST", {
        action: "register",
        ...input,
      });
      if (!res.ok) {
        return apiErrorMessage(res.data, "Authentication failed");
      }
      await refresh(false);
      return null;
    },
    [refresh]
  );

  const logout = useCallback(async () => {
    await sendJson("/api/auth", "POST", { action: "logout" });
    setIsUnauthenticated(true);
    setPortfolio(null);
  }, []);

  return {
    portfolio,
    loading,
    isUnauthenticated,
    refreshingQuotes,
    refresh,
    apply,
    loadMorePositions,
    resetPositions,
    loadMoreTransactions,
    resetTransactions,
    deleteTransaction,
    saveSettings,
    changePassword,
    createBroker,
    updateBroker,
    deleteBroker,
    setDefaultBroker,
    login,
    register,
    logout,
  };
}

export type PortfolioController = ReturnType<typeof usePortfolio>;
