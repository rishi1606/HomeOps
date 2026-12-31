from typing import Any
from app.guardrails.base import BaseGuardrail, GuardrailResult
from app.guardrails.normalizer import InputNormalizer
from app.guardrails.injection import PromptInjectionGuardrail
from app.guardrails.sensitive import SensitiveDataGuardrail


class GuardrailPipeline:
    """
    Orchestrates all input guardrails in a clean sequence.
    
    Sequence:
    1. InputNormalizer (cleans unicode & hidden characters)
    2. PromptInjectionGuardrail (detects jailbreaks and overrides)
    3. SensitiveDataGuardrail (detects credit cards, API keys, passwords)
    
    If any check fails, the pipeline immediately stops and returns the rejection reason.
    """

    def __init__(self, guardrails: list[BaseGuardrail] | None = None):
        # Default production pipeline
        self.guardrails: list[BaseGuardrail] = guardrails or [
            InputNormalizer(),
            PromptInjectionGuardrail(),
            SensitiveDataGuardrail()
        ]

    async def execute(self, text: str, context: dict[str, Any] | None = None) -> GuardrailResult:
        current_text = text

        for guardrail in self.guardrails:
            result = await guardrail.evaluate(current_text, context)
            
            # If any rule flags a violation, reject immediately (Fail-Closed)
            if not result.passed:
                return result

            # If the normalizer produced sanitized text, pass it down to the next checks
            if result.sanitized_text:
                current_text = result.sanitized_text

        # If all checks passed successfully
        return GuardrailResult(
            passed=True,
            rule_name="pipeline",
            category="CLEAN",
            sanitized_text=current_text
        )


# Global singleton instance for the application
guardrail_pipeline = GuardrailPipeline()