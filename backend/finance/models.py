from django.db import models
import uuid


class Account(models.Model):
    id = models.CharField("ID", max_length=255, primary_key=True)
    name = models.CharField("Аты-жөні", max_length=80)
    email = models.EmailField("Email", max_length=254, unique=True)
    phone = models.CharField("Телефон", max_length=16, unique=True, null=True, blank=True)
    email_verified_at = models.DateTimeField("Email расталған уақыты", null=True, blank=True)
    password_hash = models.CharField(max_length=255)
    created_at = models.DateTimeField("Тіркелген уақыты")
    payment_reminders = models.BooleanField("Төлем туралы еске салу хаты", default=False)

    class Meta:
        db_table = "users"
        verbose_name = "сайт қолданушысы"
        verbose_name_plural = "Сайт қолданушылары"

    def __str__(self):
        return f"{self.name} ({self.email})"


class LoginSession(models.Model):
    token_hash = models.CharField(max_length=64, primary_key=True)
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE)
    expires_at = models.BigIntegerField()

    class Meta:
        db_table = "sessions"


class EmailChallenge(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    purpose = models.CharField(max_length=8)
    email = models.EmailField(max_length=254)
    code_hash = models.CharField(max_length=64)
    user = models.ForeignKey(Account, null=True, blank=True, on_delete=models.CASCADE)
    pending_name = models.CharField(max_length=80, blank=True)
    pending_phone = models.CharField(max_length=16, blank=True)
    pending_password_hash = models.CharField(max_length=255, blank=True)
    password_fingerprint = models.CharField(max_length=64, blank=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "email_challenges"


class Card(models.Model):
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    bank_name = models.CharField("Банк немесе карта атауы", max_length=50)
    last4 = models.CharField("Соңғы 4 сан", max_length=4)
    status = models.CharField("Күйі", max_length=8, choices=(("active", "Белсенді"), ("inactive", "Белсенді емес")), default="active")
    created_at = models.DateTimeField("Қосылған уақыты")

    class Meta:
        db_table = "cards"
        verbose_name = "карта"
        verbose_name_plural = "Карталар"

    def __str__(self):
        return f"{self.bank_name} •••• {self.last4}"


class Transaction(models.Model):
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    card = models.ForeignKey(Card, db_column="card_id", null=True, blank=True, on_delete=models.SET_NULL, verbose_name="Карта")
    merchant = models.CharField("Атауы", max_length=80)
    category = models.CharField("Санат", max_length=40)
    amount = models.PositiveIntegerField("Сома, ₸")
    type = models.CharField("Түрі", max_length=7)
    tx_date = models.DateField("Күні")
    created_at = models.DateTimeField("Енгізілген уақыты")

    class Meta:
        db_table = "transactions"
        verbose_name = "операция"
        verbose_name_plural = "Операциялар"

    def __str__(self):
        return f"{self.merchant} — {self.amount} ₸"


class Subscription(models.Model):
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    merchant = models.CharField("Сервис", max_length=80)
    monthly_amount = models.PositiveIntegerField("Айлық төлем, ₸")
    next_payment = models.DateField("Келесі төлем")
    status = models.CharField("Күйі", max_length=9)
    created_at = models.DateTimeField("Қосылған уақыты")
    reminded_for = models.DateField("Еске салынған төлем күні", null=True, blank=True)

    class Meta:
        db_table = "subscriptions"
        verbose_name = "жазылым"
        verbose_name_plural = "Жазылымдар"

    def __str__(self):
        return self.merchant


class Budget(models.Model):
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    category = models.CharField("Санат", max_length=40)
    monthly_limit = models.PositiveIntegerField("Айлық лимит, ₸")
    updated_at = models.DateTimeField("Жаңартылған уақыты", auto_now=True)

    class Meta:
        db_table = "budgets"
        verbose_name = "бюджет"
        verbose_name_plural = "Бюджеттер"
        constraints = [models.UniqueConstraint(fields=["user", "category"], name="unique_budget_user_category")]

    def __str__(self):
        return f"{self.category} — {self.monthly_limit} ₸"


class CancellationRequest(models.Model):
    """Internal record that the user wants to stop a subscription. It does not stop any real payment."""
    STATUSES = (("requested", "Сұрау тіркелді"), ("completed", "Провайдерде тоқтатылды"), ("withdrawn", "Қайтарылды"))
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    subscription = models.ForeignKey(Subscription, db_column="subscription_id", on_delete=models.CASCADE, verbose_name="Жазылым")
    status = models.CharField("Күйі", max_length=10, choices=STATUSES, default="requested")
    created_at = models.DateTimeField("Жасалған уақыты")
    updated_at = models.DateTimeField("Жаңартылған уақыты", auto_now=True)

    class Meta:
        db_table = "cancellation_requests"
        verbose_name = "тоқтату сұрауы"
        verbose_name_plural = "Тоқтату сұраулары"

    def __str__(self):
        return f"{self.subscription} — {self.get_status_display()}"


class Insight(models.Model):
    """A rule-based recommendation, stored with the period and the figures it was computed from."""
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    period_start = models.DateField("Кезең басы")
    period_end = models.DateField("Кезең соңы")
    rule_code = models.CharField("Ереже коды", max_length=30)
    message = models.CharField("Ұсыныс", max_length=400)
    basis = models.CharField("Негіз", max_length=400)
    created_at = models.DateTimeField("Жасалған уақыты")

    class Meta:
        db_table = "ai_insights"
        verbose_name = "ұсыныс"
        verbose_name_plural = "Ұсыныстар"
        constraints = [models.UniqueConstraint(fields=["user", "rule_code", "period_start", "period_end"], name="unique_insight_user_rule_period")]

    def __str__(self):
        return self.message


class IgnoredSubscription(models.Model):
    """A seller the user chose not to see among "likely subscriptions" any more (normalised name)."""
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    key = models.CharField("Сатушы (қалыпқа келтірілген)", max_length=80)
    created_at = models.DateTimeField("Елеген уақыты")

    class Meta:
        db_table = "ignored_subscriptions"
        verbose_name = "елеген сатушы"
        verbose_name_plural = "Елеген сатушылар"
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="unique_ignored_user_key")]

    def __str__(self):
        return self.key


class Goal(models.Model):
    """A savings goal. Deposits are only a note of what the user has set aside; no money moves anywhere."""
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    name = models.CharField("Атауы", max_length=60)
    target_amount = models.PositiveIntegerField("Мақсатты сома, ₸")
    saved_amount = models.PositiveIntegerField("Жиналған сома, ₸", default=0)
    deadline = models.DateField("Мерзімі", null=True, blank=True)
    created_at = models.DateTimeField("Жасалған уақыты")

    class Meta:
        db_table = "goals"
        verbose_name = "мақсат"
        verbose_name_plural = "Мақсаттар"

    def __str__(self):
        return self.name


class Category(models.Model):
    """A category the user added on top of the built-in lists."""
    user = models.ForeignKey(Account, db_column="user_id", on_delete=models.CASCADE, verbose_name="Қолданушы")
    name = models.CharField("Атауы", max_length=30)
    type = models.CharField("Түрі", max_length=7)
    created_at = models.DateTimeField("Қосылған уақыты")

    class Meta:
        db_table = "categories"
        verbose_name = "жеке санат"
        verbose_name_plural = "Жеке санаттар"
        constraints = [models.UniqueConstraint(fields=["user", "name", "type"], name="unique_category_user_name_type")]

    def __str__(self):
        return f"{self.name} ({self.type})"
