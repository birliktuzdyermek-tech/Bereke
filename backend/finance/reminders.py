"""Payment reminders: one e-mail the day before a subscription is due, only for users who switched it on."""
import logging
from datetime import date, timedelta

from django.conf import settings
from django.core.mail import send_mail

from .models import Subscription

logger = logging.getLogger(__name__)


def upcoming_payment(next_payment, today):
    """The next due date that is today or later: the stored date, moved forward by whole months while it is in the past."""
    due, step = next_payment, 0
    while due < today and step < 600:
        step += 1
        total = next_payment.year * 12 + next_payment.month - 1 + step
        year, month = total // 12, total % 12 + 1
        last = (date(year + (month == 12), (month % 12) + 1, 1) - timedelta(days=1)).day
        due = date(year, month, min(next_payment.day, last))
    return due


def send_payment_reminders(today):
    """E-mails every opted-in, verified user whose active subscription is due tomorrow. Returns how many mails were sent.
    `reminded_for` remembers the due date that was already announced, so running the job twice in a day sends nothing new."""
    tomorrow = today + timedelta(days=1)
    sent = 0
    queryset = Subscription.objects.filter(status="active", user__payment_reminders=True, user__email_verified_at__isnull=False).select_related("user")
    for item in queryset:
        due = upcoming_payment(item.next_payment, today)
        if due != tomorrow or item.reminded_for == due:
            continue
        message = (f"Ертең «{item.merchant}» жазылымы бойынша төлем болуы мүмкін: {item.monthly_amount:,} ₸".replace(",", " ") + f" ({due.isoformat()}).\n"
                   f"Қаламасаңыз, жазылымды провайдер қызметінде өзіңіз тоқтатыңыз: Теңгерім төлемді тоқтатпайды.\n{settings.FRONTEND_URL}\n\n"
                   "Еске салу хаттарын профильде өшіруге болады.\n")
        try:
            send_mail(f"Теңгерім: ертең төлем, {item.merchant}", message, settings.DEFAULT_FROM_EMAIL, [item.user.email], fail_silently=False)
        except Exception:
            logger.exception("Payment reminder delivery failed")
            continue
        item.reminded_for = due
        item.save(update_fields=["reminded_for"])
        sent += 1
    return sent
