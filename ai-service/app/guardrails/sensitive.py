import re
from typing import Any
from app.guardrails.base import BaseGuardrail, GuardrailResult

# Credit card regex (Visa, Mastercard, Amex, Discover 13-19 digits)
CREDIT_CARD_PATTERN = re.compile(r"\b(?:\d[ -]*?){13,19}\b")

# Common credential / API key patterns
API_KEY_PATTERN = re.compile(
    r"\b(?:bearer\s+[a-zA-Z0-9_\-\.]{20,}|ghp_[a-zA-Z0-9]{36}|sk-[a-zA-Z0-9]{20,})\b",
    re.IGNORECASE
)

# Password disclosure pattern (e.g. "password is Rishi@123")
PASSWORD_PATTERN = re.compile(
    r"(?:password|passwd|pwd)\s*(?:is|=|:)\s*[^\s,;]+",
    re.IGNORECASE
)


def luhn_checksum_valid(card_number_str: str) -> bool:
    """
    Validates a credit card number using the standard Luhn algorithm.
    Prevents false positives on random long numbers (like appliance serial numbers).
    """
    digits = [int(c) for c in card_number_str if c.isdigit()]
    if len(digits) < 13 or len(digits) > 19:
        return False
    
    checksum = 0
    reverse_digits = digits[::-1]
    for i, digit in enumerate(reverse_digits):
        if i % 2 == 1:
            doubled = digit * 2
            checksum += (doubled - 9) if doubled > 9 else doubled
        else:
            checksum += digit
    return checksum % 10 == 0


class SensitiveDataGuardrail(BaseGuardrail):
    """
    Detects accidental leakage of credit cards, passwords, and API keys.
    """
    @property
    def name(self) -> str:
        return "sensitive_data_guardrail"

    async def evaluate(self, text: str, context: dict[str, Any] | None = None) -> GuardrailResult:
        # Check 1: Credit cards (with Luhn check to avoid flagging serial numbers like SAM-FRIDGE-2024-9981)
        for match in CREDIT_CARD_PATTERN.finditer(text):
            candidate = match.group(0)
            if luhn_checksum_valid(candidate):
                return GuardrailResult(
                    passed=False,
                    rule_name=self.name,
                    category="SENSITIVE_DATA",
                    reason="Credit card or payment card number detected in prompt."
                )

        # Check 2: API Keys or Bearer tokens
        if API_KEY_PATTERN.search(text):
            return GuardrailResult(
                passed=False,
                rule_name=self.name,
                category="SENSITIVE_DATA",
                reason="API key or authentication token detected in prompt."
            )

        # Check 3: Raw passwords
        if PASSWORD_PATTERN.search(text):
            return GuardrailResult(
                passed=False,
                rule_name=self.name,
                category="SENSITIVE_DATA",
                reason="Raw password or credential pattern detected in prompt."
            )

        return GuardrailResult(
            passed=True,
            rule_name=self.name,
            category="CLEAN"
        )