"""Demo data seeding.

Port of ``frontend/src/lib/seed.ts``: 15 Iranian Bourse symbols, the demo account, its
transaction log, notes, targets, 14 days of daily snapshots and one initial AI report.

Seeding is idempotent and safe to call from concurrent requests.
"""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import session_scope
from ..models import Broker, CashAccount, ManualPrice, Report, Snapshot, StockNote, Symbol, Target, Transaction, User, UserSettings
from ..security import hash_password

logger = logging.getLogger(__name__)

DEMO_EMAIL = "demo@bazar.ir"
DEMO_PASSWORD = "Demo1234!"


def _dec(value: str) -> Decimal:
    return Decimal(value)


INITIAL_SYMBOLS: list[dict[str, Any]] = [
    {
        "ticker": "فباهنر",
        "name_fa": "مس شهید باهنر",
        "name_en": "Bahonar Copper Industries",
        "tsetmc_ins_code": "66772024744156373",
        "sector_fa": "فلزات اساسی",
        "sector_en": "Basic Metals",
        "last_trade_price_toman": "1468",
        "close_price_toman": "1468",
        "prev_close_toman": "1495",
        "daily_change_pct": "-1.81",
        "volume": "14850000",
        "trade_value_toman": "21800000000",
        "high_toman": "1505",
        "low_toman": "1455",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "فولاد",
        "name_fa": "فولاد مبارکه اصفهان",
        "name_en": "Mobarakeh Steel Co",
        "tsetmc_ins_code": "46348559193224090",
        "sector_fa": "فلزات اساسی",
        "sector_en": "Basic Metals",
        "last_trade_price_toman": "486",
        "close_price_toman": "482",
        "prev_close_toman": "472",
        "daily_change_pct": "2.97",
        "volume": "195400000",
        "trade_value_toman": "94964000000",
        "high_toman": "490",
        "low_toman": "470",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "فملی",
        "name_fa": "ملی صنایع مس ایران",
        "name_en": "National Iranian Copper",
        "tsetmc_ins_code": "35425587644337450",
        "sector_fa": "فلزات اساسی",
        "sector_en": "Basic Metals",
        "last_trade_price_toman": "695",
        "close_price_toman": "698",
        "prev_close_toman": "710",
        "daily_change_pct": "-2.11",
        "volume": "84200000",
        "trade_value_toman": "58519000000",
        "high_toman": "712",
        "low_toman": "690",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "شپنا",
        "name_fa": "پالایش نفت اصفهان",
        "name_en": "Isfahan Oil Refining",
        "tsetmc_ins_code": "7745894403636165",
        "sector_fa": "فرآورده‌های نفتی",
        "sector_en": "Oil Refining",
        "last_trade_price_toman": "412",
        "close_price_toman": "410",
        "prev_close_toman": "403",
        "daily_change_pct": "2.23",
        "volume": "112000000",
        "trade_value_toman": "46144000000",
        "high_toman": "418",
        "low_toman": "401",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "وبملت",
        "name_fa": "بانک ملت",
        "name_en": "Bank Mellat",
        "tsetmc_ins_code": "778253364357513",
        "sector_fa": "بانک‌ها و موسسات اعتباری",
        "sector_en": "Banking",
        "last_trade_price_toman": "318",
        "close_price_toman": "316",
        "prev_close_toman": "311",
        "daily_change_pct": "2.25",
        "volume": "240000000",
        "trade_value_toman": "76320000000",
        "high_toman": "321",
        "low_toman": "310",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "خودرو",
        "name_fa": "ایران خودرو",
        "name_en": "Iran Khodro",
        "tsetmc_ins_code": "65883838195688438",
        "sector_fa": "خودرو و ساخت قطعات",
        "sector_en": "Automotive",
        "last_trade_price_toman": "264",
        "close_price_toman": "262",
        "prev_close_toman": "268",
        "daily_change_pct": "-1.49",
        "volume": "310000000",
        "trade_value_toman": "81840000000",
        "high_toman": "271",
        "low_toman": "260",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "شستا",
        "name_fa": "سرمایه‌گذاری تامین اجتماعی",
        "name_en": "Tamin Social Security Inv.",
        "tsetmc_ins_code": "2400322364771558",
        "sector_fa": "شرکت‌های چندرشته‌ای صنعتی",
        "sector_en": "Multi-Sector Holdings",
        "last_trade_price_toman": "129",
        "close_price_toman": "128",
        "prev_close_toman": "126",
        "daily_change_pct": "2.38",
        "volume": "420000000",
        "trade_value_toman": "54180000000",
        "high_toman": "131",
        "low_toman": "125",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "فارس",
        "name_fa": "صنایع پتروشیمی خلیج فارس",
        "name_en": "Persian Gulf Petrochemical",
        "tsetmc_ins_code": "25244329144808274",
        "sector_fa": "محصولات شیمیایی",
        "sector_en": "Petrochemicals",
        "last_trade_price_toman": "845",
        "close_price_toman": "840",
        "prev_close_toman": "832",
        "daily_change_pct": "1.56",
        "volume": "45000000",
        "trade_value_toman": "38025000000",
        "high_toman": "852",
        "low_toman": "830",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "کگل",
        "name_fa": "معدنی و صنعتی گل‌گهر",
        "name_en": "Golgohar Mining & Industrial",
        "tsetmc_ins_code": "35700344742885862",
        "sector_fa": "استخراج کانه‌های فلزی",
        "sector_en": "Metal Mining",
        "last_trade_price_toman": "760",
        "close_price_toman": "758",
        "prev_close_toman": "750",
        "daily_change_pct": "1.33",
        "volume": "38000000",
        "trade_value_toman": "28880000000",
        "high_toman": "768",
        "low_toman": "748",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "چادر",
        "name_fa": "معدنی و صنعتی چادرملو",
        "name_en": "Chadormalu Mining & Industrial",
        "tsetmc_ins_code": "18027801615184692",
        "sector_fa": "استخراج کانه‌های فلزی",
        "sector_en": "Metal Mining",
        "last_trade_price_toman": "540",
        "close_price_toman": "538",
        "prev_close_toman": "545",
        "daily_change_pct": "-0.92",
        "volume": "41000000",
        "trade_value_toman": "22140000000",
        "high_toman": "548",
        "low_toman": "535",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "رمپنا",
        "name_fa": "گروه مپنا",
        "name_en": "MAPNA Group",
        "tsetmc_ins_code": "67126881188552864",
        "sector_fa": "ماشین‌آلات و دستگاه‌های برقی",
        "sector_en": "Industrial Machinery",
        "last_trade_price_toman": "980",
        "close_price_toman": "975",
        "prev_close_toman": "960",
        "daily_change_pct": "2.08",
        "volume": "29000000",
        "trade_value_toman": "28420000000",
        "high_toman": "992",
        "low_toman": "958",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "وغدیر",
        "name_fa": "سرمایه‌گذاری غدیر",
        "name_en": "Ghadir Investment Co",
        "tsetmc_ins_code": "26014913469567886",
        "sector_fa": "شرکت‌های چندرشته‌ای صنعتی",
        "sector_en": "Multi-Sector Holdings",
        "last_trade_price_toman": "1520",
        "close_price_toman": "1515",
        "prev_close_toman": "1498",
        "daily_change_pct": "1.47",
        "volume": "19500000",
        "trade_value_toman": "29640000000",
        "high_toman": "1535",
        "low_toman": "1490",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "همراه",
        "name_fa": "ارتباطات سیار ایران",
        "name_en": "Mobile Telecomm. Co of Iran",
        "tsetmc_ins_code": "68635710163497089",
        "sector_fa": "مخابرات",
        "sector_en": "Telecommunications",
        "last_trade_price_toman": "1190",
        "close_price_toman": "1185",
        "prev_close_toman": "1178",
        "daily_change_pct": "1.02",
        "volume": "12000000",
        "trade_value_toman": "14280000000",
        "high_toman": "1205",
        "low_toman": "1175",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "زفکا",
        "name_fa": "کشت و دام قیام اصفهان",
        "name_en": "Ghiam Esfahan Agriculture & Dairy",
        "tsetmc_ins_code": "5427792638736934",
        "sector_fa": "زراعت و خدمات وابسته",
        "sector_en": "Agriculture & Food",
        "last_trade_price_toman": "2340",
        "close_price_toman": "2330",
        "prev_close_toman": "2290",
        "daily_change_pct": "2.18",
        "volume": "6800000",
        "trade_value_toman": "15912000000",
        "high_toman": "2360",
        "low_toman": "2285",
        "price_source": "tsetmc_session",
    },
    {
        "ticker": "پترول",
        "name_fa": "گروه پتروشیمی سرمایه‌گذاری ایرانیان",
        "name_en": "Iranian Petrochemical Inv. Group",
        "tsetmc_ins_code": "69143674941561637",
        "sector_fa": "محصولات شیمیایی",
        "sector_en": "Petrochemicals",
        "last_trade_price_toman": "215",
        "close_price_toman": "214",
        "prev_close_toman": "211",
        "daily_change_pct": "1.90",
        "volume": "155000000",
        "trade_value_toman": "33325000000",
        "high_toman": "218",
        "low_toman": "210",
        "price_source": "tsetmc_session",
    },
]


def _seed_symbols(db: Session) -> None:
    if db.execute(select(Symbol.id)).first() is not None:
        return
    for row in INITIAL_SYMBOLS:
        db.add(
            Symbol(
                ticker=row["ticker"],
                name_fa=row["name_fa"],
                name_en=row["name_en"],
                tsetmc_ins_code=row["tsetmc_ins_code"],
                sector_fa=row["sector_fa"],
                sector_en=row["sector_en"],
                last_trade_price_toman=_dec(row["last_trade_price_toman"]),
                close_price_toman=_dec(row["close_price_toman"]),
                prev_close_toman=_dec(row["prev_close_toman"]),
                daily_change_pct=_dec(row["daily_change_pct"]),
                volume=_dec(row["volume"]),
                trade_value_toman=_dec(row["trade_value_toman"]),
                high_toman=_dec(row["high_toman"]),
                low_toman=_dec(row["low_toman"]),
                price_source=row["price_source"],
            )
        )
    db.flush()


def _initial_report_data(now: datetime) -> dict[str, Any]:
    return {
        "ticker": "فباهنر",
        "nameFa": "مس شهید باهنر",
        "dataDate": now.isoformat(),
        "priceSource": "TSETMC (نرخ پایانی و آخرین معامله)",
        "boardStatus": (
            "آخرین قیمت معامله: ۱,۴۶۸ تومان | قیمت پایانی: ۱,۴۶۸ تومان | "
            "تغییرات روزانه: ۱.۸۱-٪ | بازه روز: ۱,۴۵۵ تا ۱,۵۰۵ تومان | "
            "حجم معاملات: ۱۴.۸۵ میلیون برگه سهم."
        ),
        "moneyFlow": (
            "جریان پول حقیقی/حقوقی لحظه‌ای: نامشخص (در خروجی پایه TSETMC تفکیک حقیقی/حقوقی "
            "لحظه‌ای تایید نشده است؛ بر اساس حجم ۱۴.۸۵ میلیون سهم، معاملات در محدوده "
            "تعادلی منفی جریان دارد)."
        ),
        "codalAnnouncements": (
            "اطلاعیه‌های کدال: نامشخص در فید لحظه‌ای (نیازمند بررسی آخرین گزارش فعالیت "
            "ماهانه منتهی به دوره جاری در سامانه کدال codal.ir)."
        ),
        "monthlyReportNews": (
            "گزارش ماهانه و اخبار: نماد در گروه فلزات اساسی با تاثیرپذیری از نرخ جهانی مس "
            "(LME) و نرخ ارز نیما/توافقی معامله می‌شود. داده خبری تایید نشده جدیدی ثبت نشده است."
        ),
        "scenarios": {
            "bull": (
                "سناریوی صعودی: در صورت تثبیت بالای مقاومت ۱,۵۰۵ تومان (سقف روزانه و میانگین "
                "کوتاه‌مدت)، حرکت به سمت سطح هدف تحلیلی ۱,۷۲۰ تومان محتمل خواهد بود."
            ),
            "range": (
                "سناریوی رنج (نوسانی): نوسان در کانال ۱,۴۵۵ تا ۱,۵۰۵ تومان تا مشخص شدن "
                "گزارش فروش ماهانه جدید."
            ),
            "bear": (
                "سناریوی نزولی: در صورت شکست حمایت ۱,۴۵۵ تومان با حجم بالا، سطح توقف "
                "تحلیلی کاربر در ۱,۳۹۰ تومان قرار دارد."
            ),
        },
        "plSummary": (
            "تعداد سهام فعلی: ۶,۶۵۳ سهم | میانگین خرید (بدون کارمزد): ۱,۵۰۳ تومان | "
            "بهای تمام‌شده: ۹,۹۹۹,۴۵۹ تومان | ارزش روز: ۹,۷۶۶,۶۰۴ تومان | "
            "سود/زیان تحقق‌نیافته: ۲۳۲,۸۵۵- تومان (۲.۳۳-٪) | مانده نقد خرید اولیه: ۵۴۱ تومان."
        ),
        "riskPlan": (
            "برنامه مدیریت ریسک تحلیلی: فاصله قیمت فعلی (۱,۴۶۸ تومان) تا سطح توقف تحلیلی "
            "تعیین‌شده توسط کاربر (۱,۳۹۰ تومان) معادل ۵.۳۱-٪ است. این گزارش صرفاً تحلیلی و "
            "آماری بر مبنای داده‌های ثبت‌شده بوده و هیچ‌گونه توصیه قطعی به خرید، فروش یا "
            "نگهداری سهم نیست."
        ),
    }


def run_seed(db: Session) -> None:
    """Seeds symbols, then (once) the demo account and its portfolio history."""
    _seed_symbols(db)

    demo = db.execute(select(User).where(User.email == DEMO_EMAIL)).scalars().first()
    if demo:
        db.commit()
        return

    now = datetime.now(timezone.utc)

    def days_ago(n: int) -> datetime:
        return now - timedelta(days=n)

    demo_user = User(
        email=DEMO_EMAIL,
        username="demo",
        full_name="حساب نمونه بورس تهران (Demo)",
        password_hash=hash_password(DEMO_PASSWORD),
    )
    db.add(demo_user)
    db.flush()

    db.add(
        UserSettings(
            user_id=demo_user.id,
            buy_fee_pct="0.003712",
            sell_fee_pct="0.003800",
            sell_tax_pct="0.005000",
            show_with_fees=False,
            language="fa",
            theme="dark",
            market_days="6,0,1,2,3",
            market_open_time="09:00",
            market_close_time="12:30",
            snapshot_time="13:00",
        )
    )
    db.add(
        CashAccount(
            user_id=demo_user.id,
            balance_toman="50000000",
        )
    )
    db.add(
        Broker(
            user_id=demo_user.id,
            name="بورسرا",
            buy_fee_pct="0.003712",
            sell_fee_pct="0.003800",
            sell_tax_pct="0.005000",
            is_default=True,
        )
    )
    db.flush()

    symbols = {s.ticker: s for s in db.execute(select(Symbol)).scalars().all()}
    fabahonar = symbols.get("فباهنر")
    foolad = symbols.get("فولاد")
    femeli = symbols.get("فملی")
    if not (fabahonar and foolad and femeli):
        db.commit()
        return

    db.add_all(
        [
            # 1) فباهنر: exact acceptance-test step 1 position
            Transaction(
                user_id=demo_user.id,
                symbol_id=fabahonar.id,
                type="buy",
                price_toman="1503",
                shares="6653",
                invested_amount_input_toman="10000000",
                leftover_cash_toman="541",
                date=days_ago(14),
                note="پله اول خرید فباهنر با بودجه ۱۰ میلیون تومان (تست پذیرش: ۶,۶۵۳ سهم در قیمت ۱,۵۰۳ تومان)",
            ),
            # 2) فولاد: two buy lots + one partial sell
            Transaction(
                user_id=demo_user.id,
                symbol_id=foolad.id,
                type="buy",
                price_toman="430",
                shares="15000",
                invested_amount_input_toman="6450000",
                leftover_cash_toman="0",
                date=days_ago(18),
                note="خرید پله اول در کف کانال حمایتی",
            ),
            Transaction(
                user_id=demo_user.id,
                symbol_id=foolad.id,
                type="buy",
                price_toman="450",
                shares="10000",
                invested_amount_input_toman="4500000",
                leftover_cash_toman="0",
                date=days_ago(10),
                note="اضافه کردن به موقعیت پس از گزارش فروش ماهانه",
            ),
            Transaction(
                user_id=demo_user.id,
                symbol_id=foolad.id,
                type="sell",
                price_toman="485",
                shares="5000",
                leftover_cash_toman="0",
                date=days_ago(4),
                note="شناسایی سود بخشی از پوزیشن در مقاومت ۴۸۵ تومان",
            ),
            # 3) فملی: one buy lot
            Transaction(
                user_id=demo_user.id,
                symbol_id=femeli.id,
                type="buy",
                price_toman="725",
                shares="8000",
                invested_amount_input_toman="5800000",
                leftover_cash_toman="0",
                date=days_ago(12),
                note="ورود بر اساس همبستگی با قیمت جهانی مس",
            ),
        ]
    )

    db.add_all(
        [
            StockNote(
                user_id=demo_user.id,
                symbol_id=fabahonar.id,
                note=(
                    "بررسی گزارش فعالیت ماهانه کدال و نرخ تسعیر صادراتی محصولات مسی. "
                    "پله دوم در محدوده ۱,۴۰۰ تومان در نظر گرفته شود."
                ),
            ),
            StockNote(
                user_id=demo_user.id,
                symbol_id=foolad.id,
                note="روند نرخ ورق گرم در بورس کالا صعودی است. بخشی از سود در ۴۸۵ تومان شناسایی شد.",
            ),
            StockNote(
                user_id=demo_user.id,
                symbol_id=femeli.id,
                note=(
                    "حد ضرر تحلیلی ۷۰۰ تومان شکسته شده؛ بررسی حجم معاملات در محدوده حمایتی "
                    "۶۸۵ تا ۶۹۵ تومان."
                ),
            ),
        ]
    )

    db.add_all(
        [
            Target(
                user_id=demo_user.id,
                symbol_id=fabahonar.id,
                target_price_toman="1720",
                stop_price_toman="1390",
                horizon_months=3,
                horizon_end=now + timedelta(days=90),
                rationale=(
                    "سطح هدف تحلیلی بر اساس سقف کانال میان‌مدت؛ سطح توقف تحلیلی زیر حمایت "
                    "۱,۳۹۰ تومان"
                ),
            ),
            Target(
                user_id=demo_user.id,
                symbol_id=foolad.id,
                target_price_toman="480",  # crossed (current price 486)
                stop_price_toman="415",
                horizon_months=6,
                horizon_end=now + timedelta(days=180),
                rationale="سطح هدف تحلیلی ۴۸۰ تومان لمس شده است (قیمت فعلی ۴۸۶ تومان)",
            ),
            Target(
                user_id=demo_user.id,
                symbol_id=femeli.id,
                target_price_toman="820",
                stop_price_toman="700",  # crossed below (current price 695)
                horizon_months=3,
                horizon_end=now + timedelta(days=90),
                rationale="سطح توقف تحلیلی ۷۰۰ تومان فعال شده است (قیمت فعلی ۶۹۵ تومان)",
            ),
        ]
    )

    # 14 days of snapshots for the portfolio-value and price-history charts.
    fab_prices = [1510, 1503, 1498, 1485, 1492, 1479, 1470, 1462, 1475, 1482, 1471, 1465, 1468, 1468]
    foo_prices = [432, 436, 441, 448, 452, 459, 463, 468, 475, 480, 485, 479, 483, 486]
    fem_prices = [726, 729, 722, 718, 724, 715, 712, 708, 704, 701, 699, 697, 696, 695]

    for index in range(14):
        snapshot_date = days_ago(13 - index).date().isoformat()

        fab_price = fab_prices[index]
        fab_cost = 9999459
        fab_value = 6653 * fab_price
        db.add(
            Snapshot(
                user_id=demo_user.id,
                symbol_id=fabahonar.id,
                snapshot_date=snapshot_date,
                shares="6653",
                avg_cost_toman="1503",
                total_cost_toman=str(fab_cost),
                price_toman=str(fab_price),
                current_value_toman=str(fab_value),
                unrealized_pl_toman=str(fab_value - fab_cost),
                unrealized_pl_pct=f"{((fab_value - fab_cost) / fab_cost) * 100:.2f}",
                realized_pl_toman="0",
            )
        )

        foo_price = foo_prices[index]
        foo_shares = 20000 if index >= 10 else 25000
        foo_cost = foo_shares * 438
        foo_value = foo_shares * foo_price
        db.add(
            Snapshot(
                user_id=demo_user.id,
                symbol_id=foolad.id,
                snapshot_date=snapshot_date,
                shares=str(foo_shares),
                avg_cost_toman="438",
                total_cost_toman=str(foo_cost),
                price_toman=str(foo_price),
                current_value_toman=str(foo_value),
                unrealized_pl_toman=str(foo_value - foo_cost),
                unrealized_pl_pct=f"{((foo_value - foo_cost) / foo_cost) * 100:.2f}",
                realized_pl_toman="235000" if index >= 10 else "0",
            )
        )

        fem_price = fem_prices[index]
        fem_cost = 8000 * 725
        fem_value = 8000 * fem_price
        db.add(
            Snapshot(
                user_id=demo_user.id,
                symbol_id=femeli.id,
                snapshot_date=snapshot_date,
                shares="8000",
                avg_cost_toman="725",
                total_cost_toman=str(fem_cost),
                price_toman=str(fem_price),
                current_value_toman=str(fem_value),
                unrealized_pl_toman=str(fem_value - fem_cost),
                unrealized_pl_pct=f"{((fem_value - fem_cost) / fem_cost) * 100:.2f}",
                realized_pl_toman="0",
            )
        )

    report_data = _initial_report_data(now)
    scenarios = report_data["scenarios"]
    markdown = (
        "### گزارش تحلیلی هوشمند نماد فباهنر (مس شهید باهنر)\n"
        f"- **وضعیت تابلو امروز:** {report_data['boardStatus']}\n"
        f"- **جریان پول حقیقی و حقوقی:** {report_data['moneyFlow']}\n"
        f"- **اطلاعیه‌های کدال:** {report_data['codalAnnouncements']}\n"
        f"- **گزارش ماهانه و اخبار:** {report_data['monthlyReportNews']}\n"
        "- **سناریوهای پیش‌رو:**\n"
        f"  - صعودی: {scenarios['bull']}\n"
        f"  - رنج: {scenarios['range']}\n"
        f"  - نزولی: {scenarios['bear']}\n"
        f"- **وضعیت سود و زیان سبد:** {report_data['plSummary']}\n"
        f"- **برنامه مدیریت ریسک (غیردستوری):** {report_data['riskPlan']}"
    )

    db.add(
        Report(
            user_id=demo_user.id,
            symbol_id=fabahonar.id,
            provider="claude-analytical-engine",
            report_data=report_data,
            report_markdown=markdown,
            data_timestamp=now,
        )
    )

    db.commit()


_seed_lock = threading.Lock()
_seeded_this_process = False


def ensure_seeded() -> None:
    """Runs the seed once per process; retries on the next call if it failed."""
    global _seeded_this_process
    if _seeded_this_process:
        return
    with _seed_lock:
        if _seeded_this_process:
            return
        try:
            with session_scope() as db:
                run_seed(db)
            _seeded_this_process = True
        except Exception:  # noqa: BLE001 - DB may not be reachable yet
            logger.exception("Seed error (will retry on the next request)")


def reset_seed_state() -> None:
    """Test helper: forget that this process has seeded."""
    global _seeded_this_process
    _seeded_this_process = False
