import logging
from typing import Any
from fastapi import HTTPException, status
from langchain_core.exceptions import OutputParserException
from app.llm.factory import get_chat_model
from app.prompts.household_query import household_query_prompt
from app.schemas.llm_output import HouseholdQueryAnalysis, QueryIntent, ActionType

logger = logging.getLogger("homeops.services.llm")


class LLMService:
    """
    Production service for invoking LLM models with structured outputs.
    
    HomeOps Scenario:
    - Analyzes questions from Darsh and Rishi regarding Flat 304's appliances
      (Samsung Refrigerator, Kent Water Purifier).
    - Enforces structured JSON output (HouseholdQueryAnalysis).
    - Sanitizes errors to ensure API keys are NEVER exposed in stack traces.
    """

    def __init__(self):
        # We initialize the model using our configurable factory
        self.model = get_chat_model()
        
        # Bind the Pydantic schema for structured output
        # Groq/OpenAI will return a guaranteed HouseholdQueryAnalysis instance
        self.structured_model = self.model.with_structured_output(HouseholdQueryAnalysis)
        
        # Combine the prompt template and the structured model into an executable chain
        self.chain = household_query_prompt | self.structured_model

    async def analyze_household_query(
        self,
        user_message: str,
        household_id: str,
        user_role: str
    ) -> HouseholdQueryAnalysis:
        """
        Executes the prompt chain with trusted household context.
        """
        try:
            logger.info(
                f"Invoking LLM for household={household_id}, role={user_role}"
            )

            # Asynchronous invocation
            result: HouseholdQueryAnalysis = await self.chain.ainvoke({
                "household_id": household_id,
                "user_role": user_role,
                "user_message": user_message
            })

            return result

        except OutputParserException as e:
            # Occurs if the model returned output that did not match the Pydantic schema
            logger.error(f"Failed to parse LLM structured output: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "error": "MODEL_OUTPUT_INVALID",
                    "message": "AI model returned a malformed response. Please try again."
                }
            )

        except TimeoutError:
            # Request exceeded our 30-second timeout setting
            logger.error(f"LLM request timed out for household={household_id}")
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail={
                    "error": "MODEL_TIMEOUT",
                    "message": "AI model took too long to respond. Please try again."
                }
            )

        except Exception as e:
            # Catch all other provider errors (rate-limits, network errors, auth errors)
            # CRITICAL: We NEVER include str(e) directly in the HTTP response
            # because str(e) might contain the raw Groq API key or host credentials!
            error_msg = str(e)
            logger.error(f"LLM provider error occurred: {error_msg}")

            # Check for common provider rate limit indicators
            if "rate_limit" in error_msg.lower() or "429" in error_msg:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "error": "PROVIDER_RATE_LIMIT",
                        "message": "AI provider rate limit reached. Please wait a moment before trying again."
                    }
                )

            # Safe generic error returned to caller
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "error": "AI_SERVICE_UNAVAILABLE",
                    "message": "Unable to complete AI request. Please try again shortly."
                }
            )


# Global singleton instance
llm_service = LLMService()