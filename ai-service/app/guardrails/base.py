from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass
class GuardrailResult:
    """
    Standard output produced by every guardrail check in the pipeline.
    
    HomeOps Scenario:
    - If Darsh asks about Kent Purifier -> passed=True.
    - If someone tries a prompt injection -> passed=False, category='PROMPT_INJECTION'.
    """
    passed: bool
    rule_name: str
    category: str  # e.g., 'CLEAN', 'INJECTION', 'SENSITIVE_DATA', 'MALFORMED'
    reason: str | None = None
    sanitized_text: str | None = None
    details: dict[str, Any] = field(default_factory=dict)


class BaseGuardrail(ABC):
    """
    Abstract base class that all HomeOps guardrail checks must implement.
    Allows us to add new classifiers easily without touching the gateway endpoint.
    """
    @property
    @abstractmethod
    def name(self) -> str:
        """Name of the guardrail rule."""
        pass

    @abstractmethod
    async def evaluate(self, text: str, context: dict[str, Any] | None = None) -> GuardrailResult:
        """
        Executes the security check on the incoming message.
        """
        pass