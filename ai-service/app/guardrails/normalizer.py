import re
import unicodedata
from typing import Any
from app.guardrails.base import BaseGuardrail, GuardrailResult

# Regex to catch zero-width spaces, soft hyphens, and invisible Unicode markers
# often used by hackers to disguise attack words like "i​g​n​o​r​e"
ZERO_WIDTH_AND_INVISIBLE_PATTERN = re.compile(
    r"[\u200B-\u200D\uFEFF\u00AD\u2060\u180E]"
)

# Regex to collapse 3 or more repeated newlines/spaces into clean spacing
EXCESSIVE_WHITESPACE_PATTERN = re.compile(r"[ \t]{3,}")


class InputNormalizer(BaseGuardrail):
    """
    Normalizes incoming user messages before passing them to security detectors.
    
    HomeOps Scenario:
    - Strips invisible unicode characters that might be used to sneak past
      prompt injection detectors while asking about appliances.
    - Normalizes accented characters and collapses excessive blank lines.
    """

    @property
    def name(self) -> str:
        return "input_normalizer"

    async def evaluate(self, text: str, context: dict[str, Any] | None = None) -> GuardrailResult:
        # Step 1: NFKC Unicode normalization (converts full-width/confusable symbols to standard forms)
        normalized = unicodedata.normalize("NFKC", text)

        # Step 2: Remove zero-width spaces and invisible characters
        normalized = ZERO_WIDTH_AND_INVISIBLE_PATTERN.sub("", normalized)

        # Step 3: Collapse repeated tabs/spaces while preserving intentional single spaces
        normalized = EXCESSIVE_WHITESPACE_PATTERN.sub("  ", normalized)
        normalized = normalized.strip()

        # Step 4: Verify text did not become empty after stripping invisible characters
        if not normalized:
            return GuardrailResult(
                passed=False,
                rule_name=self.name,
                category="EMPTY_NORMALIZED_TEXT",
                reason="Message contains only invisible or unprintable characters."
            )

        return GuardrailResult(
            passed=True,
            rule_name=self.name,
            category="CLEAN",
            sanitized_text=normalized
        )