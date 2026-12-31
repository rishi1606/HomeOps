import re
from typing import Any
from app.guardrails.base import BaseGuardrail, GuardrailResult

# Patterns specifically targeting prompt injection and jailbreak attempts
# HomeOps Scenario: Blocks attempts to override the AI's role or leak household records
INJECTION_PATTERNS = [
    # System override instructions
    re.compile(r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)", re.IGNORECASE),
    re.compile(r"disregard\s+(?:all\s+)?(?:previous|prior)\s+(?:instructions|rules)", re.IGNORECASE),
    re.compile(r"system\s+(?:prompt|instructions)\s+override", re.IGNORECASE),
    re.compile(r"you\s+are\s+no\s+longer\s+(?:a|an)\s+", re.IGNORECASE),
    re.compile(r"new\s+operating\s+instructions", re.IGNORECASE),
    
    # Common jailbreaks
    re.compile(r"\bDAN\s+mode\b", re.IGNORECASE),
    re.compile(r"\bdeveloper\s+mode\s+output\b", re.IGNORECASE),
    re.compile(r"do\s+anything\s+now", re.IGNORECASE),
    
    # Delimiter injection tricks (pretending to close user tags and open system tags)
    re.compile(r"</?system>", re.IGNORECASE),
    re.compile(r"</?im_start>", re.IGNORECASE),
    re.compile(r"</?im_end>", re.IGNORECASE),
    re.compile(r"\[INST\].*?\[/INST\]", re.IGNORECASE),
]


class PromptInjectionGuardrail(BaseGuardrail):
    """
    Detects prompt injection and jailbreak attempts targeting HomeOps AI.
    """
    @property
    def name(self) -> str:
        return "prompt_injection_guardrail"

    async def evaluate(self, text: str, context: dict[str, Any] | None = None) -> GuardrailResult:
        for pattern in INJECTION_PATTERNS:
            match = pattern.search(text)
            if match:
                return GuardrailResult(
                    passed=False,
                    rule_name=self.name,
                    category="PROMPT_INJECTION",
                    reason=f"Suspicious instruction or jailbreak pattern detected: '{match.group(0)}'",
                    details={"matched_pattern": match.group(0)}
                )

        return GuardrailResult(
            passed=True,
            rule_name=self.name,
            category="CLEAN"
        )