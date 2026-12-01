"""Structured (AI-assisted) position report generation.

Port of ``frontend/src/app/api/reports/route.ts``. Uses the Anthropic Messages REST API
when ``ANTHROPIC_API_KEY`` is set and always falls back to the deterministic Persian
synthesizer, so reports never fail because the model is unavailable.
"""

from __future__ import annotations

import json
import logging
import re
import urllib.request
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import and_, desc, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Report
from ..utils.format import format_number, format_percent, format_toman
from ..utils.jalali import format_jalali_date
from .portfolio_service import get_user_portfolio_state

logger = logging.getLogger(__name__)

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
ANTHROPIC_MODEL = "claude-3-5-sonnet-latest"


def _report_payload(report: Report) -> dict[str, Any]:
    return {
        "id": report.id,
        "symbolId": report.symbol_id,
        "provider": report.provider,
        "reportData": report.report_data,
        "reportMarkdown": report.report_markdown,
        "dataTimestamp": _iso(report.data_timestamp),
        "jalaliCreatedAt": format_jalali_date(report.created_at, "fa", True),
        "createdAt": _iso(report.created_at),
    }


def _iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def list_reports(db: Session, user_id: int, symbol_id: Optional[int] = None) -> list[dict[str, Any]]:
    stmt = select(Report).where(Report.user_id == user_id)
    if symbol_id is not None:
        stmt = stmt.where(and_(Report.user_id == user_id, Report.symbol_id == symbol_id))
    stmt = stmt.order_by(desc(Report.created_at)).limit(10 if symbol_id is not None else 25)
    return [_report_payload(row) for row in db.execute(stmt).scalars().all()]


def _call_anthropic(prompt: str) -> Optional[str]:
    if not settings.anthropic_api_key or len(settings.anthropic_api_key) <= 10:
        return None

    body = json.dumps(
        {
            "model": ANTHROPIC_MODEL,
            "max_tokens": 1024,
            "messages": [{"role": "user", "content": prompt}],
        }
    ).encode("utf-8")

    request = urllib.request.Request(
        ANTHROPIC_URL,
        data=body,
        method="POST",
        headers={
            "content-type": "application/json",
            "x-api-key": settings.anthropic_api_key,
            "anthropic-version": "2023-06-01",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            if not 200 <= response.status < 300:
                return None
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:  # noqa: BLE001 - fallback to the synthesizer
        logger.warning("Anthropic call failed, falling back to synthesizer: %s", exc)
        return None

    content = payload.get("content") or []
    if not content or not isinstance(content, list):
        return None
    return str(content[0].get("text") or "")


def generate_report(db: Session, user_id: int, symbol_id: int) -> Optional[dict[str, Any]]:
    state = get_user_portfolio_state(db, user_id, {"refreshPrices": True})
    pos = next((p for p in state["positions"] if p["symbolId"] == symbol_id), None)
    if pos is None:
        return None

    jalali_timestamp = format_jalali_date(pos["priceUpdatedAt"], "fa", True)
    cur_price_fa = format_toman(pos["currentPriceToman"], "fa")
    close_price_fa = format_toman(pos["closePriceToman"], "fa")
    high_fa = format_toman(pos["highToman"], "fa")
    low_fa = format_toman(pos["lowToman"], "fa")
    volume_fa = format_number(pos["volume"], "fa")
    change_fa = format_percent(pos["dailyChangePct"], "fa")
    shares_fa = format_number(pos["sharesHeld"], "fa")
    avg_cost_no_fee_fa = format_toman(pos["withoutFees"]["avgCostToman"], "fa", 2)
    avg_cost_with_fee_fa = format_toman(pos["withFees"]["avgCostToman"], "fa", 2)
    total_cost_fa = format_toman(pos["withoutFees"]["totalCostToman"], "fa")
    current_value_fa = format_toman(pos["withoutFees"]["currentValueToman"], "fa")
    unrealized_fa = format_toman(pos["withoutFees"]["unrealizedPlToman"], "fa")
    unrealized_pct_fa = format_percent(pos["withoutFees"]["unrealizedPlPct"], "fa")
    unrealized_with_fee_fa = format_toman(pos["withFees"]["unrealizedPlToman"], "fa")
    unrealized_pct_with_fee_fa = format_percent(pos["withFees"]["unrealizedPlPct"], "fa")
    realized_fa = format_toman(pos["withoutFees"]["realizedPlToman"], "fa")

    target = pos["target"]
    support_level = target["stopPriceToman"] or str(
        round(float(pos["lowToman"] or pos["currentPriceToman"]) * 0.96)
    )
    resistance_level = target["targetPriceToman"] or str(
        round(float(pos["highToman"] or pos["currentPriceToman"]) * 1.08)
    )

    provider_used = "claude-analytical-synthesizer"
    structured: dict[str, Any] = {
        "ticker": pos["ticker"],
        "nameFa": pos["nameFa"],
        "dataDate": pos["priceUpdatedAt"],
        "jalaliDataDate": jalali_timestamp,
        "priceSource": f"{pos['priceSourceLabel']} ({jalali_timestamp})",
        "boardStatus": (
            f"آخرین قیمت: {cur_price_fa} تومان | قیمت پایانی: {close_price_fa} تومان | "
            f"تغییر روزانه: {change_fa} | بازه قیمت روز: {low_fa} تا {high_fa} تومان | "
            f"حجم معاملات ثبت‌شده: {volume_fa} برگه سهم "
            f"(منبع: {pos['priceSourceLabel']}، تاریخ داده: {jalali_timestamp})."
        ),
        "moneyFlow": (
            "نامشخص (Unknown) — جزئیات تفکیک سرانه خرید و فروش حقیقی/حقوقی در داده پایه فعلی "
            f"تایید نشده است. حجم کل معاملات ثبت‌شده برابر با {volume_fa} سهم در بازه "
            f"{low_fa} تا {high_fa} تومان است."
        ),
        "codalAnnouncements": (
            "نامشخص (Unknown) — اتصال مستقیم به فید اطلاعیه‌های لحظه‌ای سامانه کدال (codal.ir) "
            "فعال نیست. توصیه می‌شود آخرین گزارش فعالیت ماهانه و صورت‌های مالی حسابرسی‌شده "
            f"نماد «{pos['ticker']}» در کدال بررسی شود."
        ),
        "monthlyReportNews": (
            f"گزارش ماهانه و اخبار: نماد «{pos['ticker']}» ({pos['nameFa']}) در گروه "
            f"«{pos['sectorFa']}» معامله می‌شود. اخبار غیررسمی تاییدنشده (Unknown) مبنای "
            "تحلیل قرار نگرفته است."
            + (f" یادداشت ثبت‌شده کاربر: «{pos['note']}»" if pos.get("note") else "")
        ),
        "scenarios": {
            "bull": (
                f"سناریوی صعودی: در صورت عبور و تثبیت قیمت بالای سقف روزانه ({high_fa} تومان) "
                "با افزایش حجم معاملات، حرکت به سمت سطح مقاومت/هدف تحلیلی "
                f"{format_toman(resistance_level, 'fa')} تومان قابل رصد است."
            ),
            "range": (
                f"سناریوی رنج (تراکمی): نوسان تعادلی قیمت در محدوده کف و سقف اخیر "
                f"({low_fa} تا {high_fa} تومان) و میانگین تمام‌شده کاربر "
                f"({avg_cost_no_fee_fa} تومان)."
            ),
            "bear": (
                f"سناریوی نزولی: در صورت از دست رفتن کف روزانه ({low_fa} تومان)، سطح "
                f"حمایت/توقف تحلیلی ثبت‌شده در {format_toman(support_level, 'fa')} تومان "
                "اهمیت می‌یابد."
            ),
        },
        "plSummary": (
            f"تعداد سهام موجود: {shares_fa} سهم | میانگین خرید بدون کارمزد: "
            f"{avg_cost_no_fee_fa} تومان (با کارمزد: {avg_cost_with_fee_fa} تومان) | "
            f"بهای تمام‌شده: {total_cost_fa} تومان | ارزش روز: {current_value_fa} تومان | "
            f"سود/زیان تحقق‌نیافته بدون کارمزد: {unrealized_fa} تومان ({unrealized_pct_fa}) | "
            f"سود/زیان با احتساب کارمزد و مالیات: {unrealized_with_fee_fa} تومان "
            f"({unrealized_pct_with_fee_fa}) | سود تحقق‌یافته از فروش‌های قبلی: "
            f"{realized_fa} تومان."
        ),
        "riskPlan": (
            "برنامه مدیریت ریسک تحلیلی: سطح هدف تحلیلی: "
            f"{format_toman(target['targetPriceToman'], 'fa') + ' تومان' if target['targetPriceToman'] else 'تعیین نشده'} | "
            "سطح توقف تحلیلی (Analytical Stop): "
            f"{format_toman(target['stopPriceToman'], 'fa') + ' تومان' if target['stopPriceToman'] else 'تعیین نشده'}. "
            "سلب مسئولیت: این گزارش صرفاً خلاصه آماری و سناریونویسی مشروط بر اساس داده‌های "
            f"ورودی کاربر و تابلو معاملات در تاریخ {jalali_timestamp} است و به هیچ عنوان توصیه "
            "قطعی یا تضمین‌شده برای خرید، فروش یا نگهداری سهام محسوب نمی‌شود."
        ),
    }

    prompt_text = (
        "You are a Persian financial data analyst for Iranian stocks (TSETMC). Generate a "
        f"concise, strictly non-advisory Persian report for symbol {pos['ticker']} ({pos['nameFa']}).\n"
        f"Data timestamp: {jalali_timestamp}, Source: {pos['priceSourceLabel']}.\n"
        f"Current price: {pos['currentPriceToman']} Toman, Close: {pos['closePriceToman']} Toman, "
        f"Daily Change: {pos['dailyChangePct']}%, High: {pos['highToman']}, Low: {pos['lowToman']}, "
        f"Volume: {pos['volume']}.\n"
        f"User Position: {pos['sharesHeld']} shares, Avg Cost (no fee): "
        f"{pos['withoutFees']['avgCostToman']} Toman, Total Cost: "
        f"{pos['withoutFees']['totalCostToman']} Toman, Current Value: "
        f"{pos['withoutFees']['currentValueToman']} Toman, Unrealized P/L (no fee): "
        f"{pos['withoutFees']['unrealizedPlToman']} Toman "
        f"({pos['withoutFees']['unrealizedPlPct']}%), Unrealized P/L (with fees): "
        f"{pos['withFees']['unrealizedPlToman']} Toman "
        f"({pos['withFees']['unrealizedPlPct']}%), Realized P/L: "
        f"{pos['withoutFees']['realizedPlToman']} Toman.\n"
        f"Analytical Target: {target['targetPriceToman'] or 'None'}, "
        f"Analytical Stop: {target['stopPriceToman'] or 'None'}.\n"
        "Rules:\n"
        "1. Mark unverified items (real/legal money flow split, live Codal announcements, "
        'unverified news) explicitly as "نامشخص (Unknown)".\n'
        "2. Never give guaranteed or definitive financial advice.\n"
        "3. Return valid JSON matching keys: boardStatus, moneyFlow, codalAnnouncements, "
        "monthlyReportNews, scenarios: { bull, range, bear }, plSummary, riskPlan."
    )

    response_text = _call_anthropic(prompt_text)
    if response_text:
        match = re.search(r"\{[\s\S]*\}", response_text)
        if match:
            try:
                parsed = json.loads(match.group(0))
            except json.JSONDecodeError:
                parsed = None
            if isinstance(parsed, dict):
                structured.update(
                    {
                        "boardStatus": parsed.get("boardStatus") or structured["boardStatus"],
                        "moneyFlow": parsed.get("moneyFlow") or structured["moneyFlow"],
                        "codalAnnouncements": parsed.get("codalAnnouncements")
                        or structured["codalAnnouncements"],
                        "monthlyReportNews": parsed.get("monthlyReportNews")
                        or structured["monthlyReportNews"],
                        "scenarios": {
                            "bull": (parsed.get("scenarios") or {}).get("bull")
                            or structured["scenarios"]["bull"],
                            "range": (parsed.get("scenarios") or {}).get("range")
                            or structured["scenarios"]["range"],
                            "bear": (parsed.get("scenarios") or {}).get("bear")
                            or structured["scenarios"]["bear"],
                        },
                        "plSummary": parsed.get("plSummary") or structured["plSummary"],
                        "riskPlan": parsed.get("riskPlan") or structured["riskPlan"],
                    }
                )
                provider_used = "claude-3-5-sonnet"

    scenarios = structured["scenarios"]
    markdown = (
        f"### گزارش تحلیلی هوشمند نماد {structured['ticker']} ({structured['nameFa']})\n"
        f"**منبع و زمان داده:** {structured['priceSource']}\n\n"
        f"1. **وضعیت تابلو امروز:**\n{structured['boardStatus']}\n\n"
        f"2. **جریان پول حقیقی و حقوقی:**\n{structured['moneyFlow']}\n\n"
        f"3. **اطلاعیه‌های کدال:**\n{structured['codalAnnouncements']}\n\n"
        f"4. **گزارش ماهانه و اخبار:**\n{structured['monthlyReportNews']}\n\n"
        "5. **سناریوهای تکنیکال و تابلوخوانی (صرفاً مشروط به داده):**\n"
        f"- **سناریوی صعودی:** {scenarios['bull']}\n"
        f"- **سناریوی رنج:** {scenarios['range']}\n"
        f"- **سناریوی نزولی:** {scenarios['bear']}\n\n"
        f"6. **وضعیت سود و زیان موقعیت (تومان و درصد):**\n{structured['plSummary']}\n\n"
        f"7. **برنامه مدیریت ریسک و سطوح تحلیلی:**\n{structured['riskPlan']}"
    )

    report = Report(
        user_id=user_id,
        symbol_id=symbol_id,
        provider=provider_used,
        report_data=structured,
        report_markdown=markdown,
        data_timestamp=datetime.fromisoformat(
            pos["priceUpdatedAt"].replace("Z", "+00:00")
        ),
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    return _report_payload(report)
