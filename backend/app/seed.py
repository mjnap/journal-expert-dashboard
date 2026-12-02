from sqlalchemy.orm import Session

from .models import ChecklistItem, OptionItem

DEFAULT_CHECKLIST = [
    "بررسی اخبار و زمان‌های ممنوعه",
    "بررسی سشن معاملاتی",
    "بررسی بایاس و نقدینگی 4H",
    "بررسی نقدینگی 4H و 15M",
    "تأیید SMT",
    "شناسایی OB مناسب",
    "انتظار برای Pullback به FVG یا BPR",
    "تأیید SMT و MSS در 1M",
    "بررسی حداقل RR = 2",
]

DEFAULT_OPTIONS: dict[str, list[str]] = {
    "entry_reason": [
        "Liquidity Sweep",
        "SMT",
        "MSS",
        "FVG",
        "BPR",
        "Order Block",
        "Breaker Block",
        "سایر موارد",
    ],
    "exit_reason": [
        "TP Hit",
        "SL Hit",
        "Liquidity Target Reached",
        "Early Exit",
        "Manual Close",
        "سایر موارد",
    ],
    "emotion_before": [
        "آرام",
        "مطمئن",
        "مضطرب",
        "ترسیده",
        "طمع‌کار",
        "هیجان‌زده",
        "ناامید",
        "خنثی",
        "عصبانی",
        "خسته",
    ],
    "emotion_after": [
        "راضی",
        "پشیمان",
        "خوشحال",
        "ناراحت",
        "عصبانی",
        "آرام",
        "بی‌تفاوت",
        "مضطرب",
        "سرخوش",
        "مایوس",
    ],
    "entry_motivation": [
        "طبق استراتژی",
        "FOMO",
        "انتقام از بازار",
        "توصیه دیگران",
        "اخبار",
        "کاملاً الکی",
    ],
    "no_trade_reason": [
        "نبود ستاپ معتبر",
        "سشن نامناسب",
        "اخبار / زمان ممنوعه",
        "خستگی / انرژی کم",
        "استراحت برنامه‌ریزی‌شده",
        "نظم شخصی / قانون روزانه",
        "سایر موارد",
    ],
    "day_feeling": [
        "متمرکز",
        "حرفه‌ای",
        "آرام",
        "پراکنده",
        "احساسی",
        "خسته",
        "عجول",
        "خنثی",
    ],
}

OPTION_CATEGORIES = list(DEFAULT_OPTIONS.keys())


def seed_checklist(db: Session) -> None:
    existing = {item.label for item in db.query(ChecklistItem).all()}
    for index, label in enumerate(DEFAULT_CHECKLIST):
        if label not in existing:
            db.add(ChecklistItem(label=label, sort_order=index, is_active=True))
    db.commit()


def seed_options(db: Session) -> None:
    existing = {(item.category, item.label) for item in db.query(OptionItem).all()}
    for category, labels in DEFAULT_OPTIONS.items():
        for index, label in enumerate(labels):
            if (category, label) not in existing:
                db.add(
                    OptionItem(
                        category=category,
                        label=label,
                        sort_order=index,
                        is_active=True,
                    )
                )
    db.commit()


def seed_all(db: Session) -> None:
    seed_checklist(db)
    seed_options(db)
