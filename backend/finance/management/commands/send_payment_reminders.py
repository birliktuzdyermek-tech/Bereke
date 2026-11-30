from django.core.management.base import BaseCommand
from django.utils import timezone

from finance.reminders import send_payment_reminders


class Command(BaseCommand):
    help = "E-mail the reminders for subscriptions that are due tomorrow."

    def handle(self, *args, **options):
        self.stdout.write(f"reminders sent: {send_payment_reminders(timezone.localdate())}")
