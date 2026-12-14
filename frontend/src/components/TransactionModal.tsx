import React, { useState, useMemo, useEffect, useCallback } from "react";
import Decimal from "decimal.js";
import { X, Search, Calculator, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { JalaliDatePicker } from "./JalaliDatePicker";
import { calculateBuyFromAmount } from "@/lib/buy-amount";
import {
  formatToman,
  formatNumber,
  formatPercent,
  normalizeNumericInput,
  toPersianDigits,
} from "@/lib/format";
import { gregorianToJalali } from "@/lib/jalali";
import { translations, Language } from "@/i18n/translations";
import type { BrokerDTO } from "@/types/api";

export interface SymbolOption {
  id: string;
  ticker: string;
  nameFa: string;
  nameEn: string;
  sectorFa: string;
  lastTradePriceToman: string;
}

export interface EditableTransaction {
  id: string;
  symbolId: string;
  ticker: string;
  type: "buy" | "sell";
  priceToman: string;
  shares: string;
  jalaliDateEn: string;
  note: string;
  brokerId: string | null;
}

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitted: (updatedPortfolioState: unknown) => void;
  symbolsCatalog: SymbolOption[];
  brokers: BrokerDTO[];
  /** symbolId -> brokerIds used to buy that symbol (sells are restricted to these). */
  buyBrokerIdsBySymbolId: Record<string, string[]>;
  heldSharesBySymbolId: Record<string, string>;
  lang: Language;
  theme: "dark" | "light";
  editTx?: EditableTransaction | null;
  defaultSymbolId?: string | null;
  /** Uninvested cash budget; a buy costing more than this is blocked. */
  availableCashToman?: string | null;
}

export function TransactionModal({
  open,
  onClose,
  onSubmitted,
  symbolsCatalog,
  brokers,
  buyBrokerIdsBySymbolId,
  heldSharesBySymbolId,
  lang,
  theme,
  editTx,
  defaultSymbolId,
  availableCashToman,
}: TransactionModalProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const todayJalali = gregorianToJalali(new Date()).formattedAscii;

  const [txType, setTxType] = useState<"buy" | "sell">("buy");
  const [symbolQuery, setSymbolQuery] = useState("");
  const [selectedSymbolId, setSelectedSymbolId] = useState<string>(
    defaultSymbolId || symbolsCatalog[0]?.id || ""
  );
  const [showSymbolDropdown, setShowSymbolDropdown] = useState(false);
  const [showBrokerDropdown, setShowBrokerDropdown] = useState(false);
  const [priceInput, setPriceInput] = useState("1503");
  const [sharesInput, setSharesInput] = useState("1000");
  const [jalaliDate, setJalaliDate] = useState(todayJalali);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedBrokerId, setSelectedBrokerId] = useState<string | null>(null);
  const [remoteSymbols, setRemoteSymbols] = useState<SymbolOption[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [symbolSort, setSymbolSort] = useState<"default" | "priceAsc">("default");

  useEffect(() => {
    if (editTx) {
      setTxType(editTx.type);
      setSelectedSymbolId(editTx.symbolId);
      setPriceInput(editTx.priceToman);
      setSharesInput(editTx.shares);
      setJalaliDate(editTx.jalaliDateEn || todayJalali);
      setNote(editTx.note || "");
      setSelectedBrokerId(editTx.brokerId ?? null);
      setErrorMsg(null);
    } else if (defaultSymbolId) {
      setSelectedSymbolId(defaultSymbolId);
      const sym = symbolsCatalog.find((s) => s.id === defaultSymbolId);
      if (sym) {
        setPriceInput(sym.lastTradePriceToman);
      }
      // Default to the user's default broker for new buys
      const defaultBroker = brokers.find((b) => b.isDefault);
      setSelectedBrokerId(defaultBroker ? defaultBroker.id : null);
      setErrorMsg(null);
    } else {
      const defaultBroker = brokers.find((b) => b.isDefault);
      setSelectedBrokerId(defaultBroker ? defaultBroker.id : null);
    }
  }, [editTx, defaultSymbolId, open, symbolsCatalog, brokers, todayJalali]);

  // When the user types in the symbol search, call the backend /api/symbols endpoint.
  // It searches the local DB and, on a miss, falls back to the live TSETMC instrument
  // search and caches newly discovered symbols so they can be selected and traded.
  const fetchRemoteSymbols = useCallback(
    async (query: string, force = false) => {
      const q = query.trim();
      if (!q) {
        setRemoteSymbols([]);
        return;
      }
      setSearchLoading(true);
      try {
        const url = `/api/symbols?q=${encodeURIComponent(q)}${
          force ? "&force=1" : ""
        }`;
        const res = await fetch(url);
        const data = await res.json();
        const remote = (Array.isArray(data.symbols) ? data.symbols : []).map(
          (s: any) => ({
            id: s.id,
            ticker: s.ticker,
            nameFa: s.nameFa,
            nameEn: s.nameEn,
            sectorFa: s.sectorFa,
            lastTradePriceToman: s.lastTradePriceToman,
          })
        );
        // Keep only symbols not already present in the local catalog (match by ticker).
        const localTickers = new Set(
          symbolsCatalog.map((s) => s.ticker.toLowerCase())
        );
        setRemoteSymbols(
          remote.filter((s: any) => !localTickers.has(s.ticker.toLowerCase()))
        );
      } catch {
        setRemoteSymbols([]);
      } finally {
        setSearchLoading(false);
      }
    },
    [symbolsCatalog]
  );

  useEffect(() => {
    if (symbolQuery.trim()) {
      fetchRemoteSymbols(symbolQuery);
    } else {
      setRemoteSymbols([]);
    }
  }, [symbolQuery, fetchRemoteSymbols]);

  const allSymbols = useMemo(
    () => [...symbolsCatalog, ...remoteSymbols],
    [symbolsCatalog, remoteSymbols]
  );

  const selectedSymbol = useMemo(
    () =>
      allSymbols.find((s) => s.id === selectedSymbolId) ||
      symbolsCatalog[0] ||
      allSymbols[0],
    [allSymbols, symbolsCatalog, selectedSymbolId]
  );

  const selectedBroker = useMemo(
    () => brokers.find((b) => b.id === selectedBrokerId),
    [brokers, selectedBrokerId]
  );
  const selectedBrokerBuyFee: Decimal.Value = selectedBroker
    ? (selectedBroker.buyFeePct || "0")
    : "0";

  // Sells are restricted to brokers the user already bought this symbol from.
  const sellEligibleBrokerIds = useMemo(
    () => (txType === "sell" ? (buyBrokerIdsBySymbolId[selectedSymbolId] || []) : []),
    [txType, selectedSymbolId, buyBrokerIdsBySymbolId]
  );

  const filteredSymbols = useMemo(() => {
    const q = symbolQuery.trim().toLowerCase();
    let list = allSymbols;
    if (q) {
      list = list.filter(
        (s) =>
          s.ticker.toLowerCase().includes(q) ||
          s.nameFa.toLowerCase().includes(q) ||
          s.nameEn.toLowerCase().includes(q)
      );
    }
    if (symbolSort === "priceAsc") {
      list = [...list].sort((a, b) => {
        const pa = Number(a.lastTradePriceToman || "0");
        const pb = Number(b.lastTradePriceToman || "0");
        return pa - pb;
      });
    }
    return list;
  }, [allSymbols, symbolQuery, symbolSort]);

  const currentlyHeldShares = Number(
    heldSharesBySymbolId[selectedSymbolId] || "0"
  );

  // Live preview of share count -> total cost
  const buyPreview = useMemo(() => {
    const cleanPrice = normalizeNumericInput(priceInput);
    const cleanShares = normalizeNumericInput(sharesInput);

    if (txType !== "buy") return null;
    if (!cleanPrice || Number(cleanPrice) <= 0) return null;
    if (!cleanShares || Number(cleanShares) <= 0) return null;

    try {
      const total = Number(cleanShares) * Number(cleanPrice);
      return calculateBuyFromAmount(
        String(total),
        cleanPrice,
        { buyFeePct: selectedBrokerBuyFee, sellFeePct: 0, sellTaxPct: 0 }
      );
    } catch {
      return null;
    }
  }, [txType, priceInput, sharesInput, selectedBrokerBuyFee]);

  if (!open) return null;

  const availableCash = Number(availableCashToman || "0") || 0;
  // A buy is blocked when its gross cost exceeds the uninvested cash budget.
  const buyCost = buyPreview ? Number(buyPreview.costWithFeesToman) : 0;
  const insufficientCash =
    txType === "buy" && buyPreview !== null && buyCost > availableCash;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // A broker is mandatory for every trade.
    if (selectedBrokerId === null) {
      setErrorMsg(t.brokerRequiredToTrade);
      return;
    }
    // A sell may only go through a broker the user bought this symbol from.
    if (txType === "sell") {
      const eligible = sellEligibleBrokerIds;
      if (eligible.length === 0 || !eligible.includes(selectedBrokerId)) {
        setErrorMsg(t.sellBrokerRestriction);
        return;
      }
    }

    if (insufficientCash) {
      setErrorMsg(
        lang === "fa"
          ? `موجودی نقد کافی نیست. موجودی: ${formatToman(
              availableCashToman || "0",
              lang
            )} تومان، هزینه خرید: ${formatToman(
          String(buyCost),
          lang
        )} تومان.`
          : `Insufficient cash. Available: ${formatToman(
              availableCashToman || "0",
              lang
            )} Toman, buy cost: ${formatToman(String(buyCost), lang)} Toman.`
      );
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        id: editTx?.id,
        symbolId: selectedSymbolId,
        brokerId: selectedBrokerId,
        type: txType,
        priceToman: normalizeNumericInput(priceInput),
        shares: normalizeNumericInput(sharesInput),
        jalaliDate: normalizeNumericInput(jalaliDate),
        note,
      };

      const res = await fetch("/api/transactions", {
        method: editTx ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "خطا در ثبت تراکنش");
      } else {
        onSubmitted(data);
        onClose();
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        dir={lang === "fa" ? "rtl" : "ltr"}
        className={`w-full max-w-lg rounded-2xl border p-6 shadow-2xl ${
          isDark
            ? "bg-slate-900 border-slate-800 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-700/40">
          <h3 className="text-lg font-bold">
            {editTx ? t.txEditModalTitle : t.txModalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800/50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Buy / Sell Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-800/50">
            <button
              type="button"
              onClick={() => setTxType("buy")}
              className={`py-2 rounded-lg text-sm font-bold transition ${
                txType === "buy"
                  ? "bg-emerald-600 text-white shadow"
                  : "opacity-70 hover:opacity-100"
              }`}
            >
              {t.txTypeBuy}
            </button>
            <button
              type="button"
              onClick={() => setTxType("sell")}
              className={`py-2 rounded-lg text-sm font-bold transition ${
                txType === "sell"
                  ? "bg-rose-600 text-white shadow"
                  : "opacity-70 hover:opacity-100"
              }`}
            >
              {t.txTypeSell}
            </button>
          </div>

          {/* Searchable Symbol Selector */}
          <div className="relative">
            <label className="block text-xs font-medium mb-1.5 opacity-80">
              {t.symbol} (جستجو با نام یا نماد فارسی، مثلاً فباهنر)
            </label>
            <div
              onClick={() => setShowSymbolDropdown((s) => !s)}
              className={`flex items-center justify-between rounded-lg border px-3 py-2.5 cursor-pointer ${
                isDark
                  ? "bg-slate-950 border-slate-700"
                  : "bg-slate-50 border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-bold text-emerald-400">
                  {selectedSymbol?.ticker}
                </span>
                <span className="text-xs opacity-75">
                  —{" "}
                  {lang === "fa"
                    ? selectedSymbol?.nameFa
                    : selectedSymbol?.nameEn}
                </span>
              </div>
              <span className="text-xs font-mono opacity-75">
                {formatToman(selectedSymbol?.lastTradePriceToman, lang)}{" "}
                {t.toman}
              </span>
            </div>

            {showSymbolDropdown && (
              <div
                className={`absolute z-40 mt-1 w-full rounded-xl border p-2 shadow-2xl max-h-60 overflow-y-auto ${
                  isDark
                    ? "bg-slate-900 border-slate-700"
                    : "bg-white border-slate-200"
                }`}
              >
                <div
                  className={`flex items-center gap-2 px-2 py-1.5 border-b border-slate-700/40 sticky top-0 z-10 ${
                    isDark ? "bg-slate-900" : "bg-white"
                  }`}
                >
                  <Search className="w-4 h-4 opacity-60" />
                  <input
                    type="text"
                    value={symbolQuery}
                    onChange={(e) => setSymbolQuery(e.target.value)}
                    placeholder={
                      lang === "fa"
                        ? "جستجوی نماد (فباهنر، فولاد، فملی...)"
                        : "Search ticker..."
                    }
                    className="w-full bg-transparent text-xs focus:outline-none"
                    autoFocus
                  />
                  {searchLoading && (
                    <span className="text-[10px] text-emerald-400 animate-pulse">
                      {lang === "fa" ? "در حال جستجو..." : "Searching..."}
                    </span>
                  )}
                  {symbolQuery.trim() && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSymbolSort(
                            symbolSort === "default" ? "priceAsc" : "default"
                          )
                        }
                        className="text-xs opacity-70 hover:text-emerald-400 transition px-1.5 rounded hover:bg-slate-800/30"
                        title={t.sortByPrice}
                      >
                        {symbolSort === "priceAsc"
                          ? lang === "fa"
                            ? "کفتی→گران"
                            : "Price ↓"
                          : lang === "fa"
                            ? "پیش‌فرض"
                            : "Default"}
                      </button>
                      <button
                        type="button"
                        onClick={() => fetchRemoteSymbols(symbolQuery, true)}
                        className="text-xs opacity-70 hover:text-emerald-400 transition px-1.5 rounded hover:bg-slate-800/30"
                        title={t.forceSearch}
                        aria-label={t.forceSearch}
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
                {filteredSymbols.length === 0 ? (
                  <div className="px-3 py-2 text-xs opacity-60 text-center">
                    {symbolQuery.trim()
                      ? lang === "fa"
                        ? "نماد پیدا نشد. نام یا نماد دیگری تست کنید."
                        : "No symbols found. Try another name or ticker."
                      : lang === "fa"
                        ? "هیچ نمادی موجود نیست."
                        : "No symbols available."}
                  </div>
                ) : (
                  filteredSymbols.map((sym) => (
                    <button
                      key={sym.id}
                      type="button"
                      onClick={() => {
                        setSelectedSymbolId(sym.id);
                        setPriceInput(sym.lastTradePriceToman);
                        setShowSymbolDropdown(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs hover:bg-emerald-500/15 transition ${
                        sym.id === selectedSymbolId ? "bg-emerald-500/20 font-bold" : ""
                      }`}
                    >
                      <div>
                        <span className="font-bold text-emerald-400">
                          {sym.ticker}
                        </span>{" "}
                        <span className="opacity-80">
                          ({lang === "fa" ? sym.nameFa : sym.nameEn})
                        </span>
                    </div>
                    <span className="font-mono tabular-nums">
                      {formatToman(sym.lastTradePriceToman, lang)} {t.toman}
                    </span>
                  </button>
                ))
            )}
          </div>
            )}
          </div>

          {/* Broker Selector */}
          <div>
            <label className="block text-xs font-medium mb-1.5 opacity-80">
              {t.brokerLabel}
            </label>
            <div
              onClick={() => setShowBrokerDropdown((s) => !s)}
              className={`flex items-center justify-between rounded-lg border px-3 py-2.5 cursor-pointer ${
                isDark
                  ? "bg-slate-950 border-slate-700"
                  : "bg-slate-50 border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2">
                {selectedBrokerId !== null ? (
                  <>
                    <span className="font-bold text-purple-400">
                      {brokers.find((b) => b.id === selectedBrokerId)?.name}
                    </span>
                    <span className="text-xs opacity-75">
                      {lang === "fa"
                        ? `خرید: ${formatPercent(new Decimal(brokers.find((b) => b.id === selectedBrokerId)?.buyFeePct || "0").mul(100), lang, 4, false)}`
                        : `Buy: ${formatPercent(new Decimal(brokers.find((b) => b.id === selectedBrokerId)?.buyFeePct || "0").mul(100), lang, 4, false)}`}
                    </span>
                  </>
                ) : (
                  <span className="text-purple-400 font-bold">
                    {lang === "fa" ? "کارگزاری انتخاب نشده" : "No broker selected"}
                  </span>
                )}
              </div>
              <span className="text-xs font-mono opacity-75">
                {t.selectBroker}
              </span>
            </div>

            {showBrokerDropdown && (
              <div
                className={`absolute z-40 mt-1 w-full rounded-xl border p-2 shadow-2xl max-h-60 overflow-y-auto ${
                  isDark
                    ? "bg-slate-900 border-slate-700"
                    : "bg-white border-slate-200"
                }`}
              >
                {(
                  txType === "sell"
                    ? brokers.filter((b) => sellEligibleBrokerIds.includes(b.id))
                    : brokers
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedBrokerId(b.id);
                      setShowBrokerDropdown(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition ${
                      selectedBrokerId === b.id
                        ? "bg-purple-500/20 font-bold"
                        : ""
                    } ${
                      b.isDefault ? "border-l-2 border-purple-400" : ""
                    }`}
                  >
                    <div>
                      <span className={`font-bold ${b.isDefault ? "text-purple-400" : "text-emerald-400"}`}>
                        {b.name}
                      </span>
                      {b.isDefault && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 font-bold ml-1">
                          {lang === "fa" ? "پیش‌فرض" : "Default"}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono opacity-75">
                      <span>
                        {lang === "fa"
                          ? `خرید: ${formatPercent(new Decimal(b.buyFeePct).mul(100), lang, 4, false)}`
                          : `Buy: ${formatPercent(new Decimal(b.buyFeePct).mul(100), lang, 4, false)}`}
                      </span>
                      <span>
                        {lang === "fa"
                          ? `فروش: ${formatPercent(new Decimal(b.sellFeePct).mul(100), lang, 4, false)}`
                          : `Sell: ${formatPercent(new Decimal(b.sellFeePct).mul(100), lang, 4, false)}`}
                      </span>
                      <span>
                        {lang === "fa"
                          ? `مالیت: ${formatPercent(new Decimal(b.sellTaxPct).mul(100), lang, 4, false)}`
                          : `Tax: ${formatPercent(new Decimal(b.sellTaxPct).mul(100), lang, 4, false)}`}
                      </span>
                    </div>
                  </button>
                ))}
                {brokers.length === 0 && (
                  <div className="px-3 py-2 text-xs opacity-60 text-center">
                    {lang === "fa"
                      ? "هیچ کارگزاری‌ای موجود نیست. ابتدا یک کارگزاری اضافه کنید."
                      : "No brokers available. Add a broker first."}
                  </div>
                )}
                {txType === "sell" && brokers.length > 0 && sellEligibleBrokerIds.length === 0 && (
                  <div className="px-3 py-2 text-xs opacity-60 text-center">
                    {lang === "fa"
                      ? "هیچ کارگزاری معتبر برای فروش این نماد وجود ندارد. ابتدا این نماد را خریداری کنید."
                      : "No eligible broker to sell this symbol. Buy this symbol through a broker first."}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Price and Share Count Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1.5 opacity-80">
                {t.unitPriceLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={
                  lang === "fa" ? toPersianDigits(priceInput) : priceInput
                }
                onChange={(e) =>
                  setPriceInput(normalizeNumericInput(e.target.value))
                }
                className={`w-full rounded-lg border px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  isDark
                    ? "bg-slate-950 border-slate-700 text-slate-100"
                    : "bg-white border-slate-300 text-slate-900"
                }`}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium opacity-80">
                  {t.shareCountLabel}
                </label>
                {txType === "sell" && (
                  <button
                    type="button"
                    onClick={() => setSharesInput(String(currentlyHeldShares))}
                    className="text-[11px] text-emerald-400 hover:underline"
                  >
                    {lang === "fa"
                      ? `موجودی: ${formatNumber(currentlyHeldShares, lang)} سهم`
                      : `Held: ${formatNumber(currentlyHeldShares, lang)}`}
                  </button>
                )}
              </div>
              <input
                type="text"
                dir="ltr"
                value={
                  lang === "fa" ? toPersianDigits(sharesInput) : sharesInput
                }
                onChange={(e) =>
                  setSharesInput(normalizeNumericInput(e.target.value))
                }
                className={`w-full rounded-lg border px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  isDark
                    ? "bg-slate-950 border-slate-700 text-slate-100"
                    : "bg-white border-slate-300 text-slate-900"
                }`}
                required
              />
            </div>
          </div>

          {/* Live Calculation Preview Box for Buy */}
          {txType === "buy" && buyPreview && (
            <div
              className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                insufficientCash
                  ? isDark
                    ? "bg-rose-950/25 border-rose-800/50"
                    : "bg-rose-50 border-rose-200"
                  : isDark
                  ? "bg-emerald-950/25 border-emerald-800/50"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <div
                className={`flex items-center gap-1.5 font-bold ${
                  insufficientCash ? "text-rose-400" : "text-emerald-400"
                }`}
              >
                {insufficientCash ? (
                  <AlertCircle className="w-4 h-4" />
                ) : (
                  <Calculator className="w-4 h-4" />
                )}
                <span>
                  {insufficientCash
                    ? lang === "fa"
                      ? "موجودی نقد برای این خرید کافی نیست:"
                      : "Insufficient cash for this buy:"
                    : lang === "fa"
                    ? "پیش‌نمایش محاسبه خرید (Decimal):"
                    : "Decimal Buy Calculation Preview:"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <div className="opacity-70">{t.computedSharesPreview}</div>
                  <div className="font-mono font-bold text-sm text-emerald-400 tabular-nums mt-0.5">
                    {formatNumber(buyPreview.shares, lang)} {t.shares}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">{t.computedCostPreview}</div>
                  <div className="font-mono font-bold text-sm tabular-nums mt-0.5">
                    {formatToman(buyPreview.costWithFeesToman, lang)}{" "}
                    {t.toman}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">{t.cashBalance}</div>
                  <div
                    className={`font-mono font-bold text-sm tabular-nums mt-0.5 ${
                      insufficientCash ? "text-rose-400" : "text-amber-400"
                    }`}
                  >
                    {formatToman(availableCashToman || "0", lang)} {t.toman}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Jalali Datepicker (optional: empty means today) */}
          <JalaliDatePicker
            value={jalaliDate}
            onChange={setJalaliDate}
            lang={lang}
            theme={theme}
            label={t.jalaliDateLabel}
            optional
          />

          {/* Optional Note */}
          <div>
            <label className="block text-xs font-medium mb-1.5 opacity-80">
              {t.txNoteLabel}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                lang === "fa"
                  ? "مثلاً خرید پله اول بر اساس گزارش کدال..."
                  : "Optional note..."
              }
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                isDark
                  ? "bg-slate-950 border-slate-700 text-slate-100"
                  : "bg-white border-slate-300 text-slate-900"
              }`}
            />
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-700 hover:bg-slate-800/50 transition"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || insufficientCash}
              className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? "..." : t.submitTx}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
