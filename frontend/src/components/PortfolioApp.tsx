import React, { useState, useEffect, useMemo, useCallback } from "react";
import Decimal from "decimal.js";
import {
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Plus,
  Camera,
  Sparkles,
  Settings,
  FileText,
  BarChart3,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Sun,
  Moon,
  Globe,
  LogOut,
  Edit3,
  Trash2,
  Sliders,
  ShieldAlert,
  Target,
  Clock,
  ArrowUpDown,
  Play,
  UserCheck,
  Lock,
} from "lucide-react";
import {
  PortfolioTimelineChart,
  StockPlBarChart,
  PortfolioAllocationDonut,
  StockPriceHistoryChart,
} from "./PortfolioCharts";
import {
  TransactionModal,
  EditableTransaction,
  SymbolOption,
} from "./TransactionModal";
import {
  formatToman,
  formatPercent,
  formatNumber,
  normalizeNumericInput,
  toPersianDigits,
} from "@/lib/format";
import { formatJalaliDate } from "@/lib/jalali";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO, StructuredAiReport } from "@/types/api";

interface PortfolioApiResponse {
  user: {
    id: number;
    email: string;
    username: string;
    fullName: string;
  };
  marketStatus: {
    isOpen: boolean;
    tehranTimeStr: string;
    statusLabelKey: "marketOpen" | "marketClosedLastSession";
  };
  settings: {
    buyFeePct: string;
    sellFeePct: string;
    sellTaxPct: string;
    showWithFees: boolean;
    language: Language;
    theme: "dark" | "light";
    marketDays: string;
    marketOpenTime: string;
    marketCloseTime: string;
    snapshotTime: string;
  };
  summary: {
    withoutFees: {
      totalInvestedToman: string;
      currentValueToman: string;
      totalUnrealizedPlToman: string;
      totalUnrealizedPlPct: string;
      totalRealizedPlToman: string;
      totalPlToman: string;
      totalPlPct: string;
    };
    withFees: {
      totalInvestedToman: string;
      currentValueToman: string;
      totalUnrealizedPlToman: string;
      totalUnrealizedPlPct: string;
      totalRealizedPlToman: string;
      totalPlToman: string;
      totalPlPct: string;
    };
    bestPerformer: {
      symbolId: number;
      ticker: string;
      nameFa?: string;
      nameEn?: string;
      unrealizedPlPct: string;
      unrealizedPlToman: string;
    } | null;
    worstPerformer: {
      symbolId: number;
      ticker: string;
      nameFa?: string;
      nameEn?: string;
      unrealizedPlPct: string;
      unrealizedPlToman: string;
    } | null;
  };
  positions: EnrichedPositionDTO[];
  transactions: Array<{
    id: number;
    symbolId: number;
    ticker: string;
    nameFa: string;
    nameEn: string;
    type: "buy" | "sell";
    priceToman: string;
    shares: string;
    totalAmountToman: string;
    investedAmountInputToman?: string | null;
    leftoverCashToman: string;
    date: string;
    jalaliDateFa: string;
    jalaliDateEn: string;
    note: string;
  }>;
  charts: {
    portfolioTimeline: Array<{
      date: string;
      jalaliDateFa: string;
      jalaliDateEn: string;
      investedToman: number;
      portfolioValueToman: number;
      netPlToman: number;
    }>;
    plByStock: Array<{
      symbolId: number;
      ticker: string;
      nameFa: string;
      nameEn: string;
      unrealizedPlToman: number;
      unrealizedPlPct: number;
      realizedPlToman: number;
      totalPlToman: number;
    }>;
    allocation: Array<{
      symbolId: number;
      ticker: string;
      nameFa: string;
      nameEn: string;
      valueToman: number;
      weightPct: number;
    }>;
  };
  symbolsCatalog: SymbolOption[];
  lastUpdatedAt: string;
}

interface SavedReportItem {
  id: number;
  symbolId: number;
  provider: string;
  reportData: StructuredAiReport;
  reportMarkdown: string;
  dataTimestamp: string;
  jalaliCreatedAt: string;
  createdAt: string;
}

type ActiveTab =
  | "dashboard"
  | "stock_detail"
  | "transactions"
  | "ai_reports"
  | "settings";

export function PortfolioApp() {
  const [portfolio, setPortfolio] = useState<PortfolioApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);

  // UI preferences
  const [lang, setLang] = useState<Language>("fa");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [showWithFees, setShowWithFees] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [selectedSymbolId, setSelectedSymbolId] = useState<number>(1);

  // Table sorting
  const [sortField, setSortField] = useState<
    "ticker" | "currentValue" | "unrealizedPl" | "unrealizedPlPct"
  >("currentValue");
  const [sortAsc, setSortAsc] = useState(false);

  // Modals & Action states
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editTx, setEditTx] = useState<EditableTransaction | null>(null);
  const [txDefaultSymbolId, setTxDefaultSymbolId] = useState<number | null>(null);
  const [refreshingQuotes, setRefreshingQuotes] = useState(false);
  const [takingSnapshot, setTakingSnapshot] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeAcceptanceStep, setActiveAcceptanceStep] = useState<number>(1);

  // Transactions filter
  const [txFilterSymbolId, setTxFilterSymbolId] = useState<string>("all");
  const [txFilterType, setTxFilterType] = useState<string>("all");

  // Stock Detail & What-If states
  const [whatIfPriceInput, setWhatIfPriceInput] = useState<string>("");
  const [manualPriceInput, setManualPriceInput] = useState<string>("");
  const [targetPriceInput, setTargetPriceInput] = useState<string>("");
  const [stopPriceInput, setStopPriceInput] = useState<string>("");
  const [horizonMonthsInput, setHorizonMonthsInput] = useState<number>(3);
  const [stockNoteInput, setStockNoteInput] = useState<string>("");

  // AI Reports states
  const [savedReports, setSavedReports] = useState<SavedReportItem[]>([]);
  const [generatingReportSymId, setGeneratingReportSymId] = useState<number | null>(
    null
  );

  // Settings form states
  const [buyFeeInput, setBuyFeeInput] = useState("0.3712");
  const [sellFeeInput, setSellFeeInput] = useState("0.38");
  const [sellTaxInput, setSellTaxInput] = useState("0.50");
  const [marketOpenInput, setMarketOpenInput] = useState("09:00");
  const [marketCloseInput, setMarketCloseInput] = useState("12:30");
  const [snapshotTimeInput, setSnapshotTimeInput] = useState("13:00");
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");

  // Auth screen states
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authIdentifier, setAuthIdentifier] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authUsername, setAuthUsername] = useState("");
  const [authFullName, setAuthFullName] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  }, []);

  const syncFromPortfolioData = useCallback((data: PortfolioApiResponse) => {
    setPortfolio(data);
    setIsUnauthenticated(false);
    if (data.settings) {
      setShowWithFees(data.settings.showWithFees);
      setBuyFeeInput((Number(data.settings.buyFeePct) * 100).toFixed(4));
      setSellFeeInput((Number(data.settings.sellFeePct) * 100).toFixed(2));
      setSellTaxInput((Number(data.settings.sellTaxPct) * 100).toFixed(2));
      setMarketOpenInput(data.settings.marketOpenTime);
      setMarketCloseInput(data.settings.marketCloseTime);
      setSnapshotTimeInput(data.settings.snapshotTime);
    }
    if (data.positions && data.positions.length > 0) {
      setSelectedSymbolId((prev) => {
        const exists = data.positions.some((p) => p.symbolId === prev);
        return exists ? prev : data.positions[0].symbolId;
      });
    }
  }, []);

  const fetchPortfolio = useCallback(
    async (refresh = false) => {
      try {
        if (refresh) setRefreshingQuotes(true);
        const res = await fetch(
          `/api/portfolio${refresh ? "?refresh=true" : ""}`
        );
        if (res.status === 401) {
          setIsUnauthenticated(true);
          setLoading(false);
          return;
        }
        const data = await res.json();
        if (res.ok) {
          syncFromPortfolioData(data);
        }
      } catch (err) {
        console.error("Failed to fetch portfolio:", err);
      } finally {
        setLoading(false);
        setRefreshingQuotes(false);
      }
    },
    [syncFromPortfolioData]
  );

  const fetchReports = useCallback(async () => {
    try {
      const res = await fetch("/api/reports");
      if (res.ok) {
        const data = await res.json();
        setSavedReports(data.reports || []);
      }
    } catch (err) {
      console.error("Failed to load reports:", err);
    }
  }, []);

  useEffect(() => {
    fetchPortfolio(false);
    fetchReports();
  }, [fetchPortfolio, fetchReports]);

  const selectedPosition = useMemo(() => {
    if (!portfolio?.positions.length) return null;
    return (
      portfolio.positions.find((p) => p.symbolId === selectedSymbolId) ||
      portfolio.positions[0]
    );
  }, [portfolio, selectedSymbolId]);

  useEffect(() => {
    if (selectedPosition) {
      setWhatIfPriceInput(selectedPosition.currentPriceToman);
      setManualPriceInput(
        selectedPosition.manualOverridePriceToman ||
          selectedPosition.currentPriceToman
      );
      setTargetPriceInput(selectedPosition.target.targetPriceToman || "");
      setStopPriceInput(selectedPosition.target.stopPriceToman || "");
      setHorizonMonthsInput(selectedPosition.target.horizonMonths || 3);
      setStockNoteInput(selectedPosition.note || "");
    }
  }, [selectedPosition]);

  const t = translations[lang];
  const isDark = theme === "dark";

  // Held shares map for TransactionModal
  const heldSharesBySymbolId = useMemo(() => {
    const map: Record<number, string> = {};
    portfolio?.positions.forEach((p) => {
      map[p.symbolId] = p.sharesHeld;
    });
    return map;
  }, [portfolio]);

  // Sorted positions for table
  const sortedPositions = useMemo(() => {
    if (!portfolio?.positions) return [];
    return [...portfolio.positions].sort((a, b) => {
      const mA = showWithFees ? a.withFees : a.withoutFees;
      const mB = showWithFees ? b.withFees : b.withoutFees;
      let cmp = 0;
      if (sortField === "ticker") {
        cmp = a.ticker.localeCompare(b.ticker);
      } else if (sortField === "currentValue") {
        cmp = Number(mA.currentValueToman) - Number(mB.currentValueToman);
      } else if (sortField === "unrealizedPl") {
        cmp = Number(mA.unrealizedPlToman) - Number(mB.unrealizedPlToman);
      } else if (sortField === "unrealizedPlPct") {
        cmp = Number(mA.unrealizedPlPct) - Number(mB.unrealizedPlPct);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [portfolio, showWithFees, sortField, sortAsc]);

  // What-If Live Simulation calculation in client using Decimal
  const whatIfSimulation = useMemo(() => {
    if (!selectedPosition || !portfolio) return null;
    const rawHypo = normalizeNumericInput(whatIfPriceInput);
    if (!rawHypo || Number(rawHypo) <= 0) return null;

    try {
      const hypoPrice = new Decimal(rawHypo);
      const shares = new Decimal(selectedPosition.sharesHeld);
      const mCurrent = showWithFees
        ? selectedPosition.withFees
        : selectedPosition.withoutFees;
      const totalCost = new Decimal(mCurrent.totalCostToman);

      const exitFeeRate = showWithFees
        ? new Decimal(portfolio.settings.sellFeePct).add(
            portfolio.settings.sellTaxPct
          )
        : new Decimal(0);

      const grossVal = shares.mul(hypoPrice);
      const netVal = grossVal.mul(new Decimal(1).sub(exitFeeRate));
      const simPosPl = netVal.sub(totalCost);
      const simPosPlPct = totalCost.gt(0)
        ? simPosPl.div(totalCost).mul(100)
        : new Decimal(0);

      const portSummary = showWithFees
        ? portfolio.summary.withFees
        : portfolio.summary.withoutFees;

      const currentPosVal = new Decimal(mCurrent.currentValueToman);
      const valDelta = netVal.sub(currentPosVal);

      const simPortfolioVal = new Decimal(portSummary.currentValueToman).add(
        valDelta
      );
      const simPortfolioUnrealized = new Decimal(
        portSummary.totalUnrealizedPlToman
      ).add(valDelta);
      const simPortfolioTotalPl = simPortfolioUnrealized.add(
        portSummary.totalRealizedPlToman
      );
      const totalInv = new Decimal(portSummary.totalInvestedToman);
      const simPortfolioPlPct = totalInv.gt(0)
        ? simPortfolioTotalPl.div(totalInv).mul(100)
        : new Decimal(0);

      return {
        hypoPrice: hypoPrice.toString(),
        simPositionValue: netVal.toFixed(0),
        simPositionPl: simPosPl.toFixed(0),
        simPositionPlPct: simPosPlPct.toFixed(2),
        simPortfolioValue: simPortfolioVal.toFixed(0),
        simPortfolioPl: simPortfolioTotalPl.toFixed(0),
        simPortfolioPlPct: simPortfolioPlPct.toFixed(2),
      };
    } catch {
      return null;
    }
  }, [selectedPosition, portfolio, whatIfPriceInput, showWithFees]);

  const handleToggleFeeMode = async () => {
    const next = !showWithFees;
    setShowWithFees(next);
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ showWithFees: next }),
    });
  };

  const handleTakeSnapshot = async () => {
    setTakingSnapshot(true);
    try {
      const res = await fetch("/api/snapshots", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        syncFromPortfolioData(data);
        showToast(t.snapshotSuccess);
      }
    } finally {
      setTakingSnapshot(false);
    }
  };

  const handleRunAcceptanceStep = async (step: number) => {
    setActiveAcceptanceStep(step);
    const res = await fetch("/api/portfolio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "acceptance_scenario", step }),
    });
    const data = await res.json();
    if (res.ok) {
      syncFromPortfolioData(data);
      const fab = data.positions?.find(
        (p: EnrichedPositionDTO) => p.ticker === "فباهنر"
      );
      if (fab) setSelectedSymbolId(fab.symbolId);
      showToast(
        lang === "fa"
          ? `گام ${toPersianDigits(step)} تست پذیرش فباهنر با موفقیت اعمال شد.`
          : `Acceptance Test Step ${step} applied to فباهنر.`
      );
    }
  };

  const handleManualPriceSave = async (clear: boolean) => {
    if (!selectedPosition) return;
    const res = await fetch("/api/portfolio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "manual_price",
        symbolId: selectedPosition.symbolId,
        priceToman: manualPriceInput,
        clear,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      syncFromPortfolioData(data);
      showToast(
        clear
          ? lang === "fa"
            ? "قیمت دستی حذف شد و به قیمت TSETMC بازگشت."
            : "Reverted to TSETMC quote."
          : lang === "fa"
          ? "قیمت دستی با برچسب Manual ثبت شد."
          : "Manual price override saved."
      );
    }
  };

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPosition) return;
    const res = await fetch("/api/portfolio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_target",
        symbolId: selectedPosition.symbolId,
        targetPriceToman: targetPriceInput,
        stopPriceToman: stopPriceInput,
        horizonMonths: horizonMonthsInput,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      syncFromPortfolioData(data);
      showToast(
        lang === "fa"
          ? "سطوح تحلیلی هدف و توقف ذخیره شد."
          : "Analytical target and stop levels saved."
      );
    }
  };

  const handleSaveStockNote = async () => {
    if (!selectedPosition) return;
    const res = await fetch("/api/portfolio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_note",
        symbolId: selectedPosition.symbolId,
        note: stockNoteInput,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      syncFromPortfolioData(data);
      showToast(lang === "fa" ? "یادداشت نماد ذخیره شد." : "Stock note saved.");
    }
  };

  const handleDeleteTransaction = async (id: number) => {
    const res = await fetch(`/api/transactions?id=${id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok) {
      syncFromPortfolioData(data);
      showToast(lang === "fa" ? "تراکنش حذف شد." : "Transaction deleted.");
    } else {
      showToast(data.error || "خطا در حذف تراکنش");
    }
  };

  const handleGenerateAiReport = async (symbolId: number) => {
    setGeneratingReportSymId(symbolId);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbolId }),
      });
      const data = await res.json();
      if (res.ok && data.report) {
        setSavedReports((prev) => [data.report, ...prev]);
        setActiveTab("ai_reports");
        showToast(
          lang === "fa"
            ? "گزارش تحلیلی هوشمند با موفقیت تولید و ذخیره شد."
            : "AI Report generated and saved."
        );
      }
    } finally {
      setGeneratingReportSymId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        buyFeePct: (Number(normalizeNumericInput(buyFeeInput)) / 100).toFixed(6),
        sellFeePct: (Number(normalizeNumericInput(sellFeeInput)) / 100).toFixed(6),
        sellTaxPct: (Number(normalizeNumericInput(sellTaxInput)) / 100).toFixed(6),
        marketOpenTime: marketOpenInput,
        marketCloseTime: marketCloseInput,
        snapshotTime: snapshotTimeInput,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      syncFromPortfolioData(data);
      showToast(lang === "fa" ? "تنظیمات با موفقیت ذخیره شد." : "Settings saved.");
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const payload =
      authMode === "login"
        ? {
            action: "login",
            identifier: authIdentifier,
            password: authPassword,
          }
        : {
            action: "register",
            email: authEmail,
            username: authUsername,
            fullName: authFullName,
            password: authPassword,
          };

    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || "Authentication failed");
    } else {
      await fetchPortfolio(false);
      await fetchReports();
    }
  };

  const handleDemoLogin = async () => {
    setAuthError(null);
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "demo" }),
    });
    if (res.ok) {
      await fetchPortfolio(false);
      await fetchReports();
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setIsUnauthenticated(true);
    setPortfolio(null);
  };

  if (loading) {
    return (
      <div
        dir={lang === "fa" ? "rtl" : "ltr"}
        className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <div className="text-sm font-medium opacity-80">
            {lang === "fa"
              ? "در حال بارگذاری پرتفوی‌بان بورس تهران..."
              : "Loading Bourse Portfolio Tracker..."}
          </div>
        </div>
      </div>
    );
  }

  // Auth Screen when logged out
  if (isUnauthenticated || !portfolio) {
    return (
      <div
        dir={lang === "fa" ? "rtl" : "ltr"}
        className={`min-h-screen flex items-center justify-center p-4 ${
          isDark ? "bg-[#0B0F17] text-slate-100" : "bg-slate-50 text-slate-900"
        }`}
      >
        <div
          className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl space-y-5 ${
            isDark
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-extrabold text-emerald-400">
                {t.appName}
              </h1>
              <p className="text-xs opacity-70 mt-0.5">{t.appSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setLang((l) => (l === "fa" ? "en" : "fa"))}
              className="px-2.5 py-1 rounded-lg border border-slate-700 text-xs font-bold"
            >
              {lang === "fa" ? "EN" : "فارسی"}
            </button>
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/20 transition"
          >
            <UserCheck className="w-4 h-4" />
            <span>{t.demoLoginBtn}</span>
          </button>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-700/50" />
            <span className="shrink mx-3 text-[11px] opacity-60">
              {lang === "fa" ? "یا ورود / ثبت‌نام اختصاصی" : "OR SIGN IN / REGISTER"}
            </span>
            <div className="flex-grow border-t border-slate-700/50" />
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-800/40 text-xs font-bold">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`py-2 rounded-lg transition ${
                authMode === "login"
                  ? "bg-slate-700 text-white"
                  : "opacity-70"
              }`}
            >
              {t.loginTitle}
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("register")}
              className={`py-2 rounded-lg transition ${
                authMode === "register"
                  ? "bg-slate-700 text-white"
                  : "opacity-70"
              }`}
            >
              {t.registerTitle}
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3.5 text-xs">
            {authMode === "login" ? (
              <div>
                <label className="block mb-1 opacity-80">
                  {t.emailOrUsername}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={authIdentifier}
                  onChange={(e) => setAuthIdentifier(e.target.value)}
                  placeholder="demo@bazar.ir"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  required
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="block mb-1 opacity-80">{t.fullName}</label>
                  <input
                    type="text"
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block mb-1 opacity-80">{t.username}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={authUsername}
                      onChange={(e) => setAuthUsername(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                      required
                    />
                  </div>
                  <div>
                    <label className="block mb-1 opacity-80">{t.email}</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                      required
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block mb-1 opacity-80">{t.password}</label>
              <input
                type="password"
                dir="ltr"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                required
              />
            </div>

            {authError && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-400">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold transition"
            >
              {authMode === "login" ? t.loginTitle : t.registerTitle}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeSummary = showWithFees
    ? portfolio.summary.withFees
    : portfolio.summary.withoutFees;

  const totalUnrealizedNum = Number(activeSummary.totalUnrealizedPlToman);
  const totalPlNum = Number(activeSummary.totalPlToman);

  const fabahonarPos = portfolio.positions.find((p) => p.ticker === "فباهنر");

  const filteredTransactions = portfolio.transactions.filter((tx) => {
    if (txFilterSymbolId !== "all" && String(tx.symbolId) !== txFilterSymbolId) {
      return false;
    }
    if (txFilterType !== "all" && tx.type !== txFilterType) {
      return false;
    }
    return true;
  });

  return (
    <div
      dir={lang === "fa" ? "rtl" : "ltr"}
      className={`min-h-screen transition-colors ${
        isDark ? "bg-[#0B0F17] text-[#F1F5F9]" : "bg-[#F8FAFC] text-[#0F172A]"
      }`}
    >
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 left-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 text-white px-4 py-3 text-xs font-bold shadow-2xl">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Sticky Header */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark
            ? "bg-[#0B0F17]/90 border-slate-800/80"
            : "bg-white/90 border-slate-200"
        }`}
      >
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand & Market Status Pill */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-black text-base">
                ب
              </div>
              <div>
                <div className="font-extrabold text-sm sm:text-base tracking-tight">
                  {t.appName}
                </div>
                <div className="text-[11px] opacity-65 hidden sm:block">
                  {t.appSubtitle}
                </div>
              </div>
            </div>

            <div
              className={`hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
                portfolio.marketStatus.isOpen
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-400"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  portfolio.marketStatus.isOpen
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              <span>{t[portfolio.marketStatus.statusLabelKey]}</span>
              <span className="opacity-75 font-mono">
                (
                {lang === "fa"
                  ? toPersianDigits(portfolio.marketStatus.tehranTimeStr)
                  : portfolio.marketStatus.tehranTimeStr}{" "}
                IRST)
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Fee Inclusion Toggle */}
            <button
              type="button"
              onClick={handleToggleFeeMode}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                showWithFees
                  ? "bg-sky-500/15 border-sky-500/40 text-sky-400"
                  : isDark
                  ? "bg-slate-900 border-slate-700 text-slate-300"
                  : "bg-slate-100 border-slate-300 text-slate-700"
              }`}
            >
              {showWithFees ? t.withFees : t.withoutFees}
            </button>

            {/* Refresh Prices Button */}
            <button
              type="button"
              onClick={() => fetchPortfolio(true)}
              disabled={refreshingQuotes}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                isDark
                  ? "bg-slate-900 border-slate-700 hover:bg-slate-800"
                  : "bg-white border-slate-300 hover:bg-slate-50"
              }`}
              title={t.refreshPrices}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  refreshingQuotes ? "animate-spin text-emerald-400" : ""
                }`}
              />
              <span className="hidden md:inline">
                {refreshingQuotes ? t.refreshing : t.refreshPrices}
              </span>
            </button>

            {/* Take Daily Snapshot Button */}
            <button
              type="button"
              onClick={handleTakeSnapshot}
              disabled={takingSnapshot}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                isDark
                  ? "bg-slate-900 border-slate-700 hover:bg-slate-800 text-amber-400"
                  : "bg-white border-slate-300 hover:bg-slate-50 text-amber-600"
              }`}
              title={t.takeSnapshot}
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t.takeSnapshot}</span>
            </button>

            {/* Add Buy / Sell Transaction CTA */}
            <button
              type="button"
              onClick={() => {
                setEditTx(null);
                setTxDefaultSymbolId(selectedSymbolId);
                setTxModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 transition"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addTransaction}</span>
            </button>

            {/* FA / EN Language Toggle */}
            <button
              type="button"
              onClick={() => setLang((l) => (l === "fa" ? "en" : "fa"))}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                isDark
                  ? "bg-slate-900 border-slate-700 hover:bg-slate-800"
                  : "bg-white border-slate-300 hover:bg-slate-100"
              }`}
              title="Switch Language (FA / EN)"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{lang === "fa" ? "EN" : "فا"}</span>
            </button>

            {/* Dark / Light Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme((th) => (th === "dark" ? "light" : "dark"))}
              className={`p-1.5 rounded-lg border transition ${
                isDark
                  ? "bg-slate-900 border-slate-700 text-amber-400 hover:bg-slate-800"
                  : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
              }`}
              title="Toggle Theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Logout Button */}
            <button
              type="button"
              onClick={handleLogout}
              className={`p-1.5 rounded-lg border transition ${
                isDark
                  ? "bg-slate-900 border-slate-700 text-rose-400 hover:bg-rose-500/10"
                  : "bg-white border-slate-300 text-rose-600 hover:bg-rose-50"
              }`}
              title={`${t.logout} (${portfolio.user.username})`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 flex items-center gap-2 overflow-x-auto py-2 border-t border-slate-800/40">
          {[
            { id: "dashboard", label: t.navDashboard, icon: BarChart3 },
            { id: "stock_detail", label: t.navStockDetail, icon: Sliders },
            { id: "transactions", label: t.navTransactions, icon: Layers },
            { id: "ai_reports", label: t.navAiReports, icon: Sparkles },
            { id: "settings", label: t.navSettings, icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as ActiveTab)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  isActive
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/40"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* ================= VIEW 1: DASHBOARD ================= */}
        {activeTab === "dashboard" && (
          <>
            {/* 4 Top KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Total Invested */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div className="text-xs font-medium opacity-70">
                  {t.totalInvested}
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono tabular-nums">
                    {formatToman(activeSummary.totalInvestedToman, lang)}
                  </span>
                  <span className="text-xs opacity-70">{t.toman}</span>
                </div>
                <div className="mt-2 text-[11px] opacity-65 flex items-center justify-between">
                  <span>{showWithFees ? t.withFees : t.withoutFees}</span>
                  {fabahonarPos && Number(fabahonarPos.totalLeftoverCashToman) > 0 && (
                    <span className="text-amber-400 font-mono">
                      {t.leftoverCashLabel}:{" "}
                      {formatToman(fabahonarPos.totalLeftoverCashToman, lang)}{" "}
                      {t.toman}
                    </span>
                  )}
                </div>
              </div>

              {/* Card 2: Current Portfolio Value */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div className="text-xs font-medium opacity-70">
                  {t.currentPortfolioValue}
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-sky-400">
                    {formatToman(activeSummary.currentValueToman, lang)}
                  </span>
                  <span className="text-xs opacity-70">{t.toman}</span>
                </div>
                <div className="mt-2 text-[11px] opacity-65 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  <span>
                    {formatJalaliDate(portfolio.lastUpdatedAt, lang, true)}
                  </span>
                </div>
              </div>

              {/* Card 3: Unrealized & Realized P/L */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium opacity-70">
                    {t.unrealizedPl}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums ${
                      totalUnrealizedNum >= 0
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-rose-500/15 text-rose-400"
                    }`}
                  >
                    {formatPercent(activeSummary.totalUnrealizedPlPct, lang)}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span
                    className={`text-2xl font-extrabold font-mono tabular-nums ${
                      totalUnrealizedNum >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {formatToman(activeSummary.totalUnrealizedPlToman, lang)}
                  </span>
                  <span className="text-xs opacity-70">{t.toman}</span>
                </div>
                <div className="mt-2 text-[11px] flex items-center justify-between opacity-80">
                  <span>{t.realizedPl}:</span>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    +{formatToman(activeSummary.totalRealizedPlToman, lang)}{" "}
                    {t.toman}
                  </span>
                </div>
              </div>

              {/* Card 4: Total Net P/L + Best/Worst Performer */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium opacity-70">
                    {t.totalPl}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums ${
                      totalPlNum >= 0
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-rose-500/15 text-rose-400"
                    }`}
                  >
                    {formatPercent(activeSummary.totalPlPct, lang)}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span
                    className={`text-2xl font-extrabold font-mono tabular-nums ${
                      totalPlNum >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {formatToman(activeSummary.totalPlToman, lang)}
                  </span>
                  <span className="text-xs opacity-70">{t.toman}</span>
                </div>
                <div className="mt-2 text-[11px] flex items-center justify-between gap-2">
                  {portfolio.summary.bestPerformer && (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" />
                      {portfolio.summary.bestPerformer.ticker} (
                      {formatPercent(
                        portfolio.summary.bestPerformer.unrealizedPlPct,
                        lang
                      )}
                      )
                    </span>
                  )}
                  {portfolio.summary.worstPerformer && (
                    <span className="text-rose-400 flex items-center gap-1">
                      <TrendingDown className="w-3 h-3" />
                      {portfolio.summary.worstPerformer.ticker} (
                      {formatPercent(
                        portfolio.summary.worstPerformer.unrealizedPlPct,
                        lang
                      )}
                      )
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Interactive Acceptance Test Verifier Card (فباهنر) */}
            {fabahonarPos && (
              <div
                className={`rounded-xl border p-4 ${
                  isDark
                    ? "bg-emerald-950/20 border-emerald-800/50"
                    : "bg-emerald-50/80 border-emerald-200"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t.acceptanceVerifierTitle}</span>
                    </div>
                    <p className="text-xs opacity-80">
                      {t.acceptanceVerifierDesc}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono tabular-nums">
                      <span>
                        {t.sharesHeld}:{" "}
                        <strong className="text-emerald-400">
                          {formatNumber(fabahonarPos.sharesHeld, lang)}
                        </strong>
                      </span>
                      <span>
                        {t.avgBuyCost}:{" "}
                        <strong>
                          {formatToman(
                            showWithFees
                              ? fabahonarPos.withFees.avgCostToman
                              : fabahonarPos.withoutFees.avgCostToman,
                            lang,
                            2
                          )}{" "}
                          {t.toman}
                        </strong>
                      </span>
                      <span>
                        {t.totalCost}:{" "}
                        <strong>
                          {formatToman(
                            showWithFees
                              ? fabahonarPos.withFees.totalCostToman
                              : fabahonarPos.withoutFees.totalCostToman,
                            lang
                          )}{" "}
                          {t.toman}
                        </strong>
                      </span>
                      <span>
                        {t.leftoverCashLabel}:{" "}
                        <strong className="text-amber-400">
                          {formatToman(
                            fabahonarPos.totalLeftoverCashToman,
                            lang
                          )}{" "}
                          {t.toman}
                        </strong>
                      </span>
                      <span>
                        {t.currentValue} (@{" "}
                        {formatToman(fabahonarPos.currentPriceToman, lang)}):{" "}
                        <strong>
                          {formatToman(
                            showWithFees
                              ? fabahonarPos.withFees.currentValueToman
                              : fabahonarPos.withoutFees.currentValueToman,
                            lang
                          )}{" "}
                          {t.toman}
                        </strong>
                      </span>
                      <span>
                        {t.unrealizedPl}:{" "}
                        <strong
                          className={
                            Number(fabahonarPos.withoutFees.unrealizedPlToman) >=
                            0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }
                        >
                          {formatToman(
                            showWithFees
                              ? fabahonarPos.withFees.unrealizedPlToman
                              : fabahonarPos.withoutFees.unrealizedPlToman,
                            lang
                          )}{" "}
                          {t.toman} (
                          {formatPercent(
                            showWithFees
                              ? fabahonarPos.withFees.unrealizedPlPct
                              : fabahonarPos.withoutFees.unrealizedPlPct,
                            lang
                          )}
                          )
                        </strong>
                      </span>
                      {Number(fabahonarPos.withoutFees.realizedPlToman) !== 0 && (
                        <span>
                          {t.realizedPl}:{" "}
                          <strong className="text-emerald-400">
                            {formatToman(
                              showWithFees
                                ? fabahonarPos.withFees.realizedPlToman
                                : fabahonarPos.withoutFees.realizedPlToman,
                              lang,
                              2
                            )}{" "}
                            {t.toman}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {[
                      { step: 1, label: t.runStep1 },
                      { step: 2, label: t.runStep2 },
                      { step: 3, label: t.runStep3 },
                    ].map((s) => (
                      <button
                        key={s.step}
                        type="button"
                        onClick={() => handleRunAcceptanceStep(s.step)}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                          activeAcceptanceStep === s.step
                            ? "bg-emerald-600 text-white border-emerald-500"
                            : isDark
                            ? "bg-slate-900 border-slate-700 hover:bg-slate-800"
                            : "bg-white border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        <Play className="w-3 h-3" />
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Positions Table */}
            <div
              className={`rounded-xl border overflow-hidden ${
                isDark
                  ? "bg-[#111827] border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <div className="p-4 border-b border-slate-800/60 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <span>{t.positionsTitle}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-mono">
                    {formatNumber(sortedPositions.length, lang)}
                  </span>
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <span className="opacity-65">
                    {lang === "fa" ? "مرتب‌سازی:" : "Sort by:"}
                  </span>
                  {[
                    { key: "currentValue", label: t.currentValue },
                    { key: "unrealizedPl", label: t.unrealizedPl },
                    { key: "unrealizedPlPct", label: "%" },
                    { key: "ticker", label: t.symbol },
                  ].map((col) => (
                    <button
                      key={col.key}
                      type="button"
                      onClick={() => {
                        if (sortField === col.key) {
                          setSortAsc((a) => !a);
                        } else {
                          setSortField(col.key as typeof sortField);
                          setSortAsc(false);
                        }
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition ${
                        sortField === col.key
                          ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400 font-bold"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <span>{col.label}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] uppercase opacity-75 ${
                        isDark
                          ? "bg-slate-900/60 border-slate-800"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <th className="py-3 px-4 text-start">{t.symbol}</th>
                      <th className="py-3 px-3 text-start">{t.sharesHeld}</th>
                      <th className="py-3 px-3 text-start">{t.avgBuyCost}</th>
                      <th className="py-3 px-3 text-start">{t.totalCost}</th>
                      <th className="py-3 px-3 text-start">{t.currentPrice}</th>
                      <th className="py-3 px-3 text-start">{t.currentValue}</th>
                      <th className="py-3 px-3 text-start">{t.unrealizedPl}</th>
                      <th className="py-3 px-3 text-start">{t.realizedPl}</th>
                      <th className="py-3 px-3 text-start">
                        {t.targetStopBadge}
                      </th>
                      <th className="py-3 px-4 text-end">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40">
                    {sortedPositions.map((pos) => {
                      const m = showWithFees ? pos.withFees : pos.withoutFees;
                      const uPl = Number(m.unrealizedPlToman);
                      const rPl = Number(m.realizedPlToman);
                      return (
                        <tr
                          key={pos.symbolId}
                          className={`transition ${
                            isDark
                              ? "hover:bg-slate-800/35"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSymbolId(pos.symbolId);
                                setActiveTab("stock_detail");
                              }}
                              className="text-start group"
                            >
                              <div className="font-extrabold text-sm text-emerald-400 group-hover:underline">
                                {pos.ticker}
                              </div>
                              <div className="text-[11px] opacity-65">
                                {lang === "fa" ? pos.nameFa : pos.nameEn}
                              </div>
                            </button>
                          </td>

                          <td className="py-3.5 px-3 font-mono font-bold tabular-nums">
                            {formatNumber(pos.sharesHeld, lang)}
                          </td>

                          <td className="py-3.5 px-3 font-mono tabular-nums">
                            {formatToman(m.avgCostToman, lang, 2)} {t.toman}
                          </td>

                          <td className="py-3.5 px-3 font-mono tabular-nums">
                            <div>
                              {formatToman(m.totalCostToman, lang)} {t.toman}
                            </div>
                            {Number(pos.totalLeftoverCashToman) > 0 && (
                              <div className="text-[10px] text-amber-400">
                                {t.leftoverCashLabel}:{" "}
                                {formatToman(pos.totalLeftoverCashToman, lang)}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums">
                              <span>
                                {formatToman(pos.currentPriceToman, lang)}{" "}
                                {t.toman}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-sans font-semibold ${
                                  pos.priceBadge === "manual"
                                    ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                                    : pos.priceBadge === "live"
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-slate-700/60 text-slate-300"
                                }`}
                              >
                                {pos.priceBadge === "manual"
                                  ? t.badgeManual
                                  : pos.priceBadge === "live"
                                  ? t.badgeLive
                                  : t.badgeSession}
                              </span>
                            </div>
                            <div className="text-[10px] opacity-60 mt-0.5 font-mono">
                              {formatJalaliDate(pos.priceUpdatedAt, lang, true)}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 font-mono font-bold tabular-nums">
                            {formatToman(m.currentValueToman, lang)} {t.toman}
                          </td>

                          <td className="py-3.5 px-3 font-mono tabular-nums">
                            <div
                              className={`font-bold ${
                                uPl >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {formatToman(m.unrealizedPlToman, lang)} {t.toman}
                            </div>
                            <div
                              className={`text-[11px] font-bold ${
                                uPl >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              ({formatPercent(m.unrealizedPlPct, lang)})
                            </div>
                          </td>

                          <td className="py-3.5 px-3 font-mono tabular-nums">
                            <span
                              className={
                                rPl > 0
                                  ? "text-emerald-400 font-bold"
                                  : rPl < 0
                                  ? "text-rose-400 font-bold"
                                  : "opacity-60"
                              }
                            >
                              {formatToman(m.realizedPlToman, lang)} {t.toman}
                            </span>
                          </td>

                          <td className="py-3.5 px-3">
                            {pos.target.alertStatus === "target_crossed" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                <Target className="w-3 h-3" />
                                {t.targetCrossedAlert} (
                                {formatToman(
                                  pos.target.targetPriceToman,
                                  lang
                                )}
                                )
                              </span>
                            ) : pos.target.alertStatus === "stop_crossed" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                <AlertTriangle className="w-3 h-3" />
                                {t.stopCrossedAlert} (
                                {formatToman(pos.target.stopPriceToman, lang)})
                              </span>
                            ) : (
                              <span className="text-[11px] opacity-65 font-mono">
                                {pos.target.targetPriceToman
                                  ? `هدف: ${formatToman(
                                      pos.target.targetPriceToman,
                                      lang
                                    )}`
                                  : "-"}{" "}
                                /{" "}
                                {pos.target.stopPriceToman
                                  ? `توقف: ${formatToman(
                                      pos.target.stopPriceToman,
                                      lang
                                    )}`
                                  : "-"}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-end">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSymbolId(pos.symbolId);
                                  setActiveTab("stock_detail");
                                }}
                                className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 font-semibold transition"
                              >
                                {lang === "fa"
                                  ? "جزئیات و شبیه‌ساز"
                                  : "Detail / What-If"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleGenerateAiReport(pos.symbolId)
                                }
                                disabled={generatingReportSymId === pos.symbolId}
                                className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 font-semibold flex items-center gap-1 transition"
                                title={t.generateAiReport}
                              >
                                <Sparkles className="w-3 h-3" />
                                <span className="hidden xl:inline">
                                  {generatingReportSymId === pos.symbolId
                                    ? "..."
                                    : "AI"}
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4 Recharts Grid (2x2) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart 1: Portfolio Value Over Time vs Invested Capital */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <h3 className="text-sm font-bold mb-4">
                  {t.chartTimelineTitle}
                </h3>
                <PortfolioTimelineChart
                  data={portfolio.charts.portfolioTimeline}
                  lang={lang}
                  theme={theme}
                />
              </div>

              {/* Chart 2: P/L Per Stock Bar Chart */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <h3 className="text-sm font-bold mb-4">{t.chartPlBarTitle}</h3>
                <StockPlBarChart
                  data={portfolio.charts.plByStock}
                  lang={lang}
                  theme={theme}
                />
              </div>

              {/* Chart 3: Portfolio Allocation Donut */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <h3 className="text-sm font-bold mb-4">
                  {t.chartAllocationTitle}
                </h3>
                <PortfolioAllocationDonut
                  data={portfolio.charts.allocation}
                  lang={lang}
                  theme={theme}
                />
              </div>

              {/* Chart 4: Price History per Stock with User's Buy/Sell Points Marked */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h3 className="text-sm font-bold">
                    {t.chartStockHistoryTitle}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {portfolio.positions.map((p) => (
                      <button
                        key={p.symbolId}
                        type="button"
                        onClick={() => setSelectedSymbolId(p.symbolId)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                          selectedPosition?.symbolId === p.symbolId
                            ? "bg-emerald-600 text-white"
                            : isDark
                            ? "bg-slate-800 text-slate-300"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {p.ticker}
                      </button>
                    ))}
                  </div>
                </div>
                {selectedPosition && (
                  <StockPriceHistoryChart
                    data={selectedPosition.priceHistorySeries}
                    ticker={selectedPosition.ticker}
                    lang={lang}
                    theme={theme}
                  />
                )}
              </div>
            </div>
          </>
        )}

        {/* ================= VIEW 2: STOCK DETAIL & WHAT-IF SIMULATOR ================= */}
        {activeTab === "stock_detail" && selectedPosition && (
          <div className="space-y-6">
            {/* Stock Selector Pills */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 flex-wrap">
                {portfolio.positions.map((pos) => (
                  <button
                    key={pos.symbolId}
                    type="button"
                    onClick={() => setSelectedSymbolId(pos.symbolId)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
                      pos.symbolId === selectedPosition.symbolId
                        ? "bg-emerald-600 border-emerald-500 text-white shadow-lg"
                        : isDark
                        ? "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {pos.ticker} — {lang === "fa" ? pos.nameFa : pos.nameEn}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleGenerateAiReport(selectedPosition.symbolId)
                  }
                  disabled={
                    generatingReportSymId === selectedPosition.symbolId
                  }
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-lg transition"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {generatingReportSymId === selectedPosition.symbolId
                      ? t.generatingAiReport
                      : t.generateAiReport}
                  </span>
                </button>
              </div>
            </div>

            {/* Side-by-Side Comparison: Without Fees vs With Broker Fees & Tax */}
            <div
              className={`rounded-xl border p-5 ${
                isDark
                  ? "bg-[#111827] border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800/60">
                <div>
                  <h2 className="text-base font-extrabold text-emerald-400">
                    {selectedPosition.ticker} (
                    {lang === "fa"
                      ? selectedPosition.nameFa
                      : selectedPosition.nameEn}
                    ) — {t.bothFeeComparisonTitle}
                  </h2>
                  <p className="text-xs opacity-70 mt-0.5">
                    {t.sharesHeld}:{" "}
                    <strong className="font-mono">
                      {formatNumber(selectedPosition.sharesHeld, lang)}
                    </strong>{" "}
                    {t.shares} | {t.currentPrice}:{" "}
                    <strong className="font-mono">
                      {formatToman(selectedPosition.currentPriceToman, lang)}{" "}
                      {t.toman}
                    </strong>{" "}
                    ({selectedPosition.priceSourceLabel} —{" "}
                    {formatJalaliDate(
                      selectedPosition.priceUpdatedAt,
                      lang,
                      true
                    )}
                    )
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {/* Box A: Without Fees */}
                <div
                  className={`rounded-xl border p-4 space-y-2 text-xs ${
                    isDark
                      ? "bg-slate-900/70 border-slate-800"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="font-bold text-sky-400 border-b border-slate-700/40 pb-2">
                    {t.withoutFees}
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.avgBuyCost}:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(
                        selectedPosition.withoutFees.avgCostToman,
                        lang,
                        2
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.totalCost}:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(
                        selectedPosition.withoutFees.totalCostToman,
                        lang
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.currentValue}:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(
                        selectedPosition.withoutFees.currentValueToman,
                        lang
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.unrealizedPl}:</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        Number(selectedPosition.withoutFees.unrealizedPlToman) >=
                        0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      {formatToman(
                        selectedPosition.withoutFees.unrealizedPlToman,
                        lang
                      )}{" "}
                      {t.toman} (
                      {formatPercent(
                        selectedPosition.withoutFees.unrealizedPlPct,
                        lang
                      )}
                      )
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.realizedPl}:</span>
                    <span className="font-mono font-bold tabular-nums text-emerald-400">
                      {formatToman(
                        selectedPosition.withoutFees.realizedPlToman,
                        lang
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                </div>

                {/* Box B: With Fees */}
                <div
                  className={`rounded-xl border p-4 space-y-2 text-xs ${
                    isDark
                      ? "bg-slate-900/70 border-slate-800"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="font-bold text-amber-400 border-b border-slate-700/40 pb-2">
                    {t.withFees}
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.avgBuyCost}:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(
                        selectedPosition.withFees.avgCostToman,
                        lang,
                        2
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.totalCost}:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(
                        selectedPosition.withFees.totalCostToman,
                        lang
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.currentValue} (خالص فروش):</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(
                        selectedPosition.withFees.currentValueToman,
                        lang
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.unrealizedPl}:</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        Number(selectedPosition.withFees.unrealizedPlToman) >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      {formatToman(
                        selectedPosition.withFees.unrealizedPlToman,
                        lang
                      )}{" "}
                      {t.toman} (
                      {formatPercent(
                        selectedPosition.withFees.unrealizedPlPct,
                        lang
                      )}
                      )
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">{t.realizedPl}:</span>
                    <span className="font-mono font-bold tabular-nums text-emerald-400">
                      {formatToman(
                        selectedPosition.withFees.realizedPlToman,
                        lang
                      )}{" "}
                      {t.toman}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* What-If Simulator + Stock Price History Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* What-If Simulator */}
              <div
                className={`rounded-xl border p-5 space-y-4 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div>
                  <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
                    <Sliders className="w-4 h-4" />
                    <span>{t.whatIfTitle}</span>
                  </h3>
                  <p className="text-xs opacity-70 mt-1">{t.whatIfDesc}</p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {t.hypotheticalPrice}
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        dir="ltr"
                        value={
                          lang === "fa"
                            ? toPersianDigits(whatIfPriceInput)
                            : whatIfPriceInput
                        }
                        onChange={(e) =>
                          setWhatIfPriceInput(
                            normalizeNumericInput(e.target.value)
                          )
                        }
                        className={`w-44 rounded-lg border px-3 py-2 text-sm font-mono font-bold tabular-nums ${
                          isDark
                            ? "bg-slate-950 border-slate-700 text-slate-100"
                            : "bg-slate-50 border-slate-300 text-slate-900"
                        }`}
                      />
                      <input
                        type="range"
                        min={Math.max(
                          10,
                          Math.round(
                            Number(selectedPosition.currentPriceToman) * 0.5
                          )
                        )}
                        max={Math.round(
                          Number(selectedPosition.currentPriceToman) * 1.8
                        )}
                        value={
                          Number(normalizeNumericInput(whatIfPriceInput)) ||
                          Number(selectedPosition.currentPriceToman)
                        }
                        onChange={(e) => setWhatIfPriceInput(e.target.value)}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  </div>

                  {whatIfSimulation && (
                    <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                      <div
                        className={`rounded-xl border p-3 ${
                          isDark
                            ? "bg-slate-900 border-slate-800"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="opacity-70">
                          {t.projectedPositionValue}
                        </div>
                        <div className="font-mono font-bold text-sm mt-1 tabular-nums">
                          {formatToman(
                            whatIfSimulation.simPositionValue,
                            lang
                          )}{" "}
                          {t.toman}
                        </div>
                        <div
                          className={`font-mono font-bold text-xs mt-1 tabular-nums ${
                            Number(whatIfSimulation.simPositionPl) >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {formatToman(whatIfSimulation.simPositionPl, lang)}{" "}
                          {t.toman} (
                          {formatPercent(
                            whatIfSimulation.simPositionPlPct,
                            lang
                          )}
                          )
                        </div>
                      </div>

                      <div
                        className={`rounded-xl border p-3 ${
                          isDark
                            ? "bg-slate-900 border-slate-800"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="opacity-70">
                          {t.projectedPortfolioValue}
                        </div>
                        <div className="font-mono font-bold text-sm mt-1 tabular-nums text-sky-400">
                          {formatToman(
                            whatIfSimulation.simPortfolioValue,
                            lang
                          )}{" "}
                          {t.toman}
                        </div>
                        <div
                          className={`font-mono font-bold text-xs mt-1 tabular-nums ${
                            Number(whatIfSimulation.simPortfolioPl) >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {formatToman(whatIfSimulation.simPortfolioPl, lang)}{" "}
                          {t.toman} (
                          {formatPercent(
                            whatIfSimulation.simPortfolioPlPct,
                            lang
                          )}
                          )
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Manual Price Override Section */}
                <div className="pt-4 border-t border-slate-800/60 space-y-2">
                  <div className="text-xs font-bold">{t.manualPriceTitle}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={
                        lang === "fa"
                          ? toPersianDigits(manualPriceInput)
                          : manualPriceInput
                      }
                      onChange={(e) =>
                        setManualPriceInput(
                          normalizeNumericInput(e.target.value)
                        )
                      }
                      className={`w-36 rounded-lg border px-3 py-1.5 text-xs font-mono ${
                        isDark
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-50 border-slate-300"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleManualPriceSave(false)}
                      className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition"
                    >
                      {t.setManualPrice}
                    </button>
                    {selectedPosition.priceBadge === "manual" && (
                      <button
                        type="button"
                        onClick={() => handleManualPriceSave(true)}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs hover:bg-slate-800 transition"
                      >
                        {t.clearManualPrice}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Price History Chart with Buy/Sell Markers */}
              <div
                className={`rounded-xl border p-5 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <h3 className="text-sm font-bold mb-3">
                  {t.chartStockHistoryTitle}
                </h3>
                <StockPriceHistoryChart
                  data={selectedPosition.priceHistorySeries}
                  ticker={selectedPosition.ticker}
                  lang={lang}
                  theme={theme}
                />
              </div>
            </div>

            {/* Targets & Analytical Stops + Stock Notes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveTargets}
                className={`rounded-xl border p-5 space-y-4 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
                  <ShieldAlert className="w-4 h-4" />
                  <span>{t.targetsTitle}</span>
                </div>
                <p className="text-[11px] opacity-75 leading-relaxed">
                  {t.targetsDisclaimer}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block mb-1 opacity-80">
                      {t.targetPriceLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={
                        lang === "fa"
                          ? toPersianDigits(targetPriceInput)
                          : targetPriceInput
                      }
                      onChange={(e) =>
                        setTargetPriceInput(
                          normalizeNumericInput(e.target.value)
                        )
                      }
                      className={`w-full rounded-lg border px-3 py-2 font-mono ${
                        isDark
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-50 border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 opacity-80">
                      {t.stopPriceLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={
                        lang === "fa"
                          ? toPersianDigits(stopPriceInput)
                          : stopPriceInput
                      }
                      onChange={(e) =>
                        setStopPriceInput(
                          normalizeNumericInput(e.target.value)
                        )
                      }
                      className={`w-full rounded-lg border px-3 py-2 font-mono ${
                        isDark
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-50 border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 opacity-80">
                      {t.horizonLabel}
                    </label>
                    <select
                      value={horizonMonthsInput}
                      onChange={(e) =>
                        setHorizonMonthsInput(Number(e.target.value))
                      }
                      className={`w-full rounded-lg border px-3 py-2 ${
                        isDark
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-50 border-slate-300"
                      }`}
                    >
                      <option value={3}>{t.horizon3Months}</option>
                      <option value={6}>{t.horizon6Months}</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                >
                  {t.saveTargets}
                </button>
              </form>

              {/* Per-Stock Analytical Notes */}
              <div
                className={`rounded-xl border p-5 space-y-4 ${
                  isDark
                    ? "bg-[#111827] border-slate-800"
                    : "bg-white border-slate-200 shadow-sm"
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-bold">
                  <FileText className="w-4 h-4 text-sky-400" />
                  <span>{t.stockNoteTitle}</span>
                </div>
                <textarea
                  rows={3}
                  value={stockNoteInput}
                  onChange={(e) => setStockNoteInput(e.target.value)}
                  className={`w-full rounded-lg border p-3 text-xs ${
                    isDark
                      ? "bg-slate-950 border-slate-700 text-slate-100"
                      : "bg-slate-50 border-slate-300 text-slate-900"
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSaveStockNote}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition"
                >
                  {t.saveNote}
                </button>
              </div>
            </div>

            {/* Lot History & Weighted-Average Cost Audit Table */}
            <div
              className={`rounded-xl border overflow-hidden ${
                isDark
                  ? "bg-[#111827] border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <div className="p-4 border-b border-slate-800/60 font-bold text-sm">
                {t.lotHistoryTitle}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b opacity-75 ${
                        isDark
                          ? "bg-slate-900/60 border-slate-800"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <th className="py-2.5 px-4 text-start">
                        {t.jalaliDateLabel}
                      </th>
                      <th className="py-2.5 px-3 text-start">{t.actions}</th>
                      <th className="py-2.5 px-3 text-start">{t.shares}</th>
                      <th className="py-2.5 px-3 text-start">
                        {t.unitPriceLabel}
                      </th>
                      <th className="py-2.5 px-3 text-start">{t.sharesHeld}</th>
                      <th className="py-2.5 px-3 text-start">{t.avgBuyCost}</th>
                      <th className="py-2.5 px-3 text-start">{t.realizedPl}</th>
                      <th className="py-2.5 px-4 text-start">
                        {t.leftoverCashLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40">
                    {selectedPosition.lotHistory.map((lot, idx) => (
                      <tr key={idx}>
                        <td className="py-3 px-4 font-mono">
                          {lang === "fa"
                            ? lot.jalaliDateFa
                            : lot.jalaliDateEn}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded font-bold ${
                              lot.type === "buy"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {lot.type === "buy" ? t.txTypeBuy : t.txTypeSell}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums">
                          {formatNumber(lot.shares, lang)}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums">
                          {formatToman(lot.priceToman, lang)} {t.toman}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold tabular-nums">
                          {formatNumber(lot.sharesAfter, lang)}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums">
                          {formatToman(
                            showWithFees
                              ? lot.avgCostAfterWithFee
                              : lot.avgCostAfterNoFee,
                            lang,
                            2
                          )}{" "}
                          {t.toman}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-emerald-400">
                          {lot.type === "sell"
                            ? `${formatToman(
                                showWithFees
                                  ? lot.realizedPlWithFeeToman
                                  : lot.realizedPlNoFeeToman,
                                lang,
                                2
                              )} ${t.toman}`
                            : "-"}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-amber-400">
                          {Number(lot.leftoverCashToman) > 0
                            ? `${formatToman(lot.leftoverCashToman, lang)} ${
                                t.toman
                              }`
                            : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= VIEW 3: TRANSACTIONS LOG ================= */}
        {activeTab === "transactions" && (
          <div
            className={`rounded-xl border overflow-hidden ${
              isDark
                ? "bg-[#111827] border-slate-800"
                : "bg-white border-slate-200 shadow-sm"
            }`}
          >
            <div className="p-4 border-b border-slate-800/60 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold">{t.navTransactions}</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={txFilterSymbolId}
                  onChange={(e) => setTxFilterSymbolId(e.target.value)}
                  className={`rounded-lg border px-3 py-1.5 ${
                    isDark
                      ? "bg-slate-900 border-slate-700"
                      : "bg-slate-50 border-slate-300"
                  }`}
                >
                  <option value="all">{t.filterAllSymbols}</option>
                  {portfolio.positions.map((p) => (
                    <option key={p.symbolId} value={String(p.symbolId)}>
                      {p.ticker}
                    </option>
                  ))}
                </select>

                <select
                  value={txFilterType}
                  onChange={(e) => setTxFilterType(e.target.value)}
                  className={`rounded-lg border px-3 py-1.5 ${
                    isDark
                      ? "bg-slate-900 border-slate-700"
                      : "bg-slate-50 border-slate-300"
                  }`}
                >
                  <option value="all">{t.filterAllTypes}</option>
                  <option value="buy">{t.txTypeBuy}</option>
                  <option value="sell">{t.txTypeSell}</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className={`border-b opacity-75 ${
                      isDark
                        ? "bg-slate-900/60 border-slate-800"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <th className="py-3 px-4 text-start">
                      {t.jalaliDateLabel}
                    </th>
                    <th className="py-3 px-3 text-start">{t.symbol}</th>
                    <th className="py-3 px-3 text-start">{t.actions}</th>
                    <th className="py-3 px-3 text-start">{t.shares}</th>
                    <th className="py-3 px-3 text-start">{t.unitPriceLabel}</th>
                    <th className="py-3 px-3 text-start">{t.totalCost}</th>
                    <th className="py-3 px-3 text-start">
                      {t.leftoverCashLabel}
                    </th>
                    <th className="py-3 px-3 text-start">{t.txNoteLabel}</th>
                    <th className="py-3 px-4 text-end">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 px-4 font-mono">
                        {lang === "fa" ? tx.jalaliDateFa : tx.jalaliDateEn}
                      </td>
                      <td className="py-3 px-3 font-bold text-emerald-400">
                        {tx.ticker}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            tx.type === "buy"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {tx.type === "buy" ? t.txTypeBuy : t.txTypeSell}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold tabular-nums">
                        {formatNumber(tx.shares, lang)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums">
                        {formatToman(tx.priceToman, lang)} {t.toman}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold tabular-nums">
                        {formatToman(tx.totalAmountToman, lang)} {t.toman}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-amber-400">
                        {Number(tx.leftoverCashToman) > 0
                          ? `${formatToman(tx.leftoverCashToman, lang)} ${
                              t.toman
                            }`
                          : "-"}
                      </td>
                      <td className="py-3 px-3 opacity-80 max-w-xs truncate">
                        {tx.note || "-"}
                      </td>
                      <td className="py-3 px-4 text-end">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditTx({
                                id: tx.id,
                                symbolId: tx.symbolId,
                                ticker: tx.ticker,
                                type: tx.type,
                                priceToman: tx.priceToman,
                                shares: tx.shares,
                                investedAmountInputToman:
                                  tx.investedAmountInputToman,
                                jalaliDateEn: tx.jalaliDateEn,
                                note: tx.note,
                              });
                              setTxModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg hover:bg-sky-500/15 text-sky-400 transition"
                            title={t.editTx}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTransaction(tx.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400 transition"
                            title={t.deleteTx}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= VIEW 4: PHASE 2 AI REPORTS ================= */}
        {activeTab === "ai_reports" && (
          <div className="space-y-6">
            <div
              className={`rounded-xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
                isDark
                  ? "bg-[#111827] border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <div>
                <h2 className="text-base font-extrabold flex items-center gap-2 text-purple-400">
                  <Sparkles className="w-5 h-5" />
                  <span>{t.aiReportTitle}</span>
                </h2>
                <p className="text-xs opacity-75 mt-1">{t.aiDisclaimer}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {portfolio.positions.map((pos) => (
                  <button
                    key={pos.symbolId}
                    type="button"
                    onClick={() => handleGenerateAiReport(pos.symbolId)}
                    disabled={generatingReportSymId === pos.symbolId}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow transition disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {generatingReportSymId === pos.symbolId
                        ? t.generatingAiReport
                        : `${t.generateAiReport} — ${pos.ticker}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {savedReports.map((rep) => (
                <div
                  key={rep.id}
                  className={`rounded-xl border p-5 space-y-4 ${
                    isDark
                      ? "bg-[#111827] border-slate-800"
                      : "bg-white border-slate-200 shadow-sm"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/60">
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-lg bg-purple-500/15 text-purple-300 font-extrabold text-sm">
                        {rep.reportData.ticker}
                      </span>
                      <span className="font-bold text-sm">
                        {rep.reportData.nameFa}
                      </span>
                    </div>
                    <div className="text-xs font-mono opacity-70">
                      {rep.jalaliCreatedAt} | Model: {rep.provider}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                    <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-1">
                      <div className="font-bold text-emerald-400">
                        {t.boardStatusSection}
                      </div>
                      <p>{rep.reportData.boardStatus}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-1">
                      <div className="font-bold text-amber-400">
                        {t.moneyFlowSection}
                      </div>
                      <p>{rep.reportData.moneyFlow}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-1">
                      <div className="font-bold text-sky-400">
                        {t.codalSection}
                      </div>
                      <p>{rep.reportData.codalAnnouncements}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-1">
                      <div className="font-bold text-purple-400">
                        {t.monthlyNewsSection}
                      </div>
                      <p>{rep.reportData.monthlyReportNews}</p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs space-y-2">
                    <div className="font-bold text-emerald-400">
                      {t.scenariosSection}
                    </div>
                    <ul className="space-y-1.5 list-disc list-inside">
                      <li className="text-emerald-300">
                        {rep.reportData.scenarios?.bull}
                      </li>
                      <li className="text-sky-300">
                        {rep.reportData.scenarios?.range}
                      </li>
                      <li className="text-rose-300">
                        {rep.reportData.scenarios?.bear}
                      </li>
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-800/40 space-y-1">
                      <div className="font-bold text-emerald-400">
                        {t.plSummarySection}
                      </div>
                      <p>{rep.reportData.plSummary}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-800/40 space-y-1">
                      <div className="font-bold text-amber-400">
                        {t.riskPlanSection}
                      </div>
                      <p>{rep.reportData.riskPlan}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= VIEW 5: SETTINGS & FEES ================= */}
        {activeTab === "settings" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveSettings}
              className={`rounded-xl border p-6 space-y-5 ${
                isDark
                  ? "bg-[#111827] border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/60">
                <h2 className="text-sm font-bold text-emerald-400">
                  {t.settingsFeesSection}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setBuyFeeInput("0.3712");
                    setSellFeeInput("0.38");
                    setSellTaxInput("0.50");
                  }}
                  className="text-xs text-sky-400 hover:underline"
                >
                  {t.resetDefaultFees}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block mb-1.5 opacity-80">
                    {t.buyFeeLabel}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={buyFeeInput}
                    onChange={(e) => setBuyFeeInput(e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 font-mono ${
                      isDark
                        ? "bg-slate-950 border-slate-700"
                        : "bg-slate-50 border-slate-300"
                    }`}
                  />
                </div>
                <div>
                  <label className="block mb-1.5 opacity-80">
                    {t.sellFeeLabel}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={sellFeeInput}
                    onChange={(e) => setSellFeeInput(e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 font-mono ${
                      isDark
                        ? "bg-slate-950 border-slate-700"
                        : "bg-slate-50 border-slate-300"
                    }`}
                  />
                </div>
                <div>
                  <label className="block mb-1.5 opacity-80">
                    {t.sellTaxLabel}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={sellTaxInput}
                    onChange={(e) => setSellTaxInput(e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 font-mono ${
                      isDark
                        ? "bg-slate-950 border-slate-700"
                        : "bg-slate-50 border-slate-300"
                    }`}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/60 space-y-4">
                <h3 className="text-sm font-bold text-sky-400">
                  {t.marketScheduleSection}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block mb-1.5 opacity-80">
                      {t.marketOpenTimeLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={marketOpenInput}
                      onChange={(e) => setMarketOpenInput(e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 font-mono ${
                        isDark
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-50 border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1.5 opacity-80">
                      {t.marketCloseTimeLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={marketCloseInput}
                      onChange={(e) => setMarketCloseInput(e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 font-mono ${
                        isDark
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-50 border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1.5 opacity-80">
                      {t.snapshotTimeLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={snapshotTimeInput}
                      onChange={(e) => setSnapshotTimeInput(e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 font-mono ${
                        isDark
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-50 border-slate-300"
                      }`}
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg transition"
              >
                {t.saveSettings}
              </button>
            </form>

            {/* Change Password Card */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch("/api/auth", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "change_password",
                    currentPassword: currentPasswordInput,
                    newPassword: newPasswordInput,
                  }),
                });
                const data = await res.json();
                if (res.ok) {
                  setCurrentPasswordInput("");
                  setNewPasswordInput("");
                  showToast(
                    lang === "fa"
                      ? "رمز عبور با موفقیت تغییر یافت."
                      : "Password updated."
                  );
                } else {
                  showToast(data.error || "Failed to update password");
                }
              }}
              className={`rounded-xl border p-6 space-y-4 ${
                isDark
                  ? "bg-[#111827] border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold text-amber-400 pb-3 border-b border-slate-800/60">
                <Lock className="w-4 h-4" />
                <span>{t.changePasswordTitle}</span>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block mb-1 opacity-80">
                    {t.currentPassword}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={currentPasswordInput}
                    onChange={(e) => setCurrentPasswordInput(e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${
                      isDark
                        ? "bg-slate-950 border-slate-700"
                        : "bg-slate-50 border-slate-300"
                    }`}
                    required
                  />
                </div>
                <div>
                  <label className="block mb-1 opacity-80">
                    {t.newPassword}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${
                      isDark
                        ? "bg-slate-950 border-slate-700"
                        : "bg-slate-50 border-slate-300"
                    }`}
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition"
              >
                {t.updatePasswordBtn}
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Buy / Sell Transaction Modal */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditTx(null);
        }}
        onSubmitted={(updated) => {
          syncFromPortfolioData(updated as PortfolioApiResponse);
          showToast(
            lang === "fa"
              ? "تراکنش با موفقیت ثبت شد و موقعیت‌ها بازمحاسبه شدند."
              : "Transaction recorded and positions recomputed."
          );
        }}
        symbolsCatalog={portfolio.symbolsCatalog}
        heldSharesBySymbolId={heldSharesBySymbolId}
        lang={lang}
        theme={theme}
        editTx={editTx}
        defaultSymbolId={txDefaultSymbolId}
      />
    </div>
  );
}
