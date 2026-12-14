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

export interface TargetInput {
  symbolId: number;
  targetPriceToman: string;
  stopPriceToman: string;
  horizonMonths: number;
}

export interface SettingsInput {
  marketOpenTime: string;
  marketCloseTime: string;
  snapshotTime: string;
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

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  const saveManualPrice = useCallback(
    async (symbolId: number, priceToman: string, clear: boolean) => {
      const res = await sendJson<PortfolioApiResponse>(
        "/api/portfolio",
        "POST",
        { action: "manual_price", symbolId, priceToman, clear }
      );
      if (res.ok && res.data) {
        apply(res.data);
        notify(
          clear
            ? lang === "fa"
              ? "قیمت دستی حذف شد و به قیمت TSETMC بازگشت."
              : "Reverted to TSETMC quote."
            : lang === "fa"
            ? "قیمت دستی با برچسب Manual ثبت شد."
            : "Manual price override saved."
        );
        return true;
      }
      return false;
    },
    [apply, lang, notify]
  );

  const saveTargets = useCallback(
    async (input: TargetInput) => {
      const res = await sendJson<PortfolioApiResponse>(
        "/api/portfolio",
        "POST",
        { action: "save_target", ...input }
      );
      if (res.ok && res.data) {
        apply(res.data);
        notify(
          lang === "fa"
            ? "سطوح تحلیلی هدف و توقف ذخیره شد."
            : "Analytical target and stop levels saved."
        );
        return true;
      }
      return false;
    },
    [apply, lang, notify]
  );

  const saveStockNote = useCallback(
    async (symbolId: number, note: string) => {
      const res = await sendJson<PortfolioApiResponse>(
        "/api/portfolio",
        "POST",
        { action: "save_note", symbolId, note }
      );
      if (res.ok && res.data) {
        apply(res.data);
        notify(
          lang === "fa" ? "یادداشت نماد ذخیره شد." : "Stock note saved."
        );
        return true;
      }
      return false;
    },
    [apply, lang, notify]
  );

  const deleteTransaction = useCallback(
    async (id: number) => {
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
    async (id: number, input: BrokerInput) => {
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
    async (id: number) => {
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
    async (id: number) => {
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
    saveManualPrice,
    saveTargets,
    saveStockNote,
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
