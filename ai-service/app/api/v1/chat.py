import time
from fastapi import APIRouter, Depends, HTTPException, status
from langchain_core.messages import HumanMessage

from app.core.security import verify_service_key
from app.schemas.gateway import AIChatRequest, AIChatResponse
from app.guardrails.pipeline import guardrail_pipeline
from app.services.rate_limiter import rate_limiter
from app.services.memory import conversation_memory
from app.services.monitoring import ai_monitoring
from app.graph.state import HouseholdAgentState
from app.graph.workflow import household_graph
from app.core.logging import log_gateway_event

router = APIRouter(prefix="/ai", tags=["AI Gateway"])


@router.post(
    "/chat",
    response_model=AIChatResponse,
    status_code=status.HTTP_200_OK,
    summary="AI Request Gateway Endpoint with LangGraph Orchestration",
    description="Authenticates Node.js service, validates household context, enforces rate limits, runs security guardrails, loads Redis conversation memory, executes the LangGraph Supervisor workflow, and records telemetry."
)
async def handle_ai_chat(
    request: AIChatRequest,
    # 1. Enforce service-to-service authentication (rejects direct browser calls)
    authenticated: bool = Depends(verify_service_key)
) -> AIChatResponse:
    start_time = time.perf_counter()
    active_conversation_id = (
        request.conversation_id.strip()
        if request.conversation_id and request.conversation_id.strip()
        else f"conv_{request.household_id}_{request.user_id}"
    )

    # 2. Enforce Dual-Tier Rate Limiting (User + Household)
    try:
        await rate_limiter.check_rate_limit(
            user_id=request.user_id,
            household_id=request.household_id
        )
    except HTTPException as rate_exc:
        latency_ms = (time.perf_counter() - start_time) * 1000
        outcome = "RATE_LIMITED" if rate_exc.status_code == status.HTTP_429_TOO_MANY_REQUESTS else "ERROR"
        await ai_monitoring.record_event(
            request_id=request.request_id,
            household_id=request.household_id,
            user_id=request.user_id,
            user_role=request.role.value,
            outcome=outcome,
            latency_ms=latency_ms,
        )
        raise

    # 3. Execute Modular Guardrail Pipeline (Normalizer -> Injection -> Sensitive Data)
    guardrail_result = await guardrail_pipeline.execute(
        text=request.message,
        context={
            "user_id": request.user_id,
            "household_id": request.household_id,
            "role": request.role.value
        }
    )

    # 4. Fail-Closed: If any guardrail failed, reject immediately with HTTP 400
    if not guardrail_result.passed:
        latency_ms = (time.perf_counter() - start_time) * 1000
        log_gateway_event(
            event_type="AI_GATEWAY_REQUEST",
            request_id=request.request_id,
            user_id=request.user_id,
            household_id=request.household_id,
            outcome="REJECTED_GUARDRAIL",
            latency_ms=latency_ms,
            details={
                "category": guardrail_result.category,
                "reason": guardrail_result.reason
            }
        )
        await ai_monitoring.record_event(
            request_id=request.request_id,
            household_id=request.household_id,
            user_id=request.user_id,
            user_role=request.role.value,
            outcome="REJECTED_GUARDRAIL",
            latency_ms=latency_ms,
            guardrail_category=guardrail_result.category,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": "GUARDRAIL_VIOLATION",
                "category": guardrail_result.category,
                "message": f"Message rejected by security guardrails: {guardrail_result.reason}"
            }
        )

    # 5. Load Redis Multi-Turn Conversation Memory & Prepare State
    cleaned_message = guardrail_result.sanitized_text or request.message
    memory_context = await conversation_memory.load_context(
        household_id=request.household_id,
        user_id=request.user_id,
        conversation_id=active_conversation_id,
    )
    prior_messages = memory_context.get("messages", [])

    initial_state: HouseholdAgentState = {
        "messages": [*prior_messages, HumanMessage(content=cleaned_message)],
        "household_id": request.household_id,
        "user_id": request.user_id,
        "user_role": request.role.value,
        "request_id": request.request_id,
        "next_step": "",
        "routed_specialist": None,
        "appliance_name": memory_context.get("last_appliance"),
        "matched_appliance": None,
        "warranty_details": None,
        "matched_documents": None,
        "operations_summary": None,
        "diagnosis_summary": memory_context.get("last_diagnosis"),
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None
    }

    # 6. Execute the LangGraph Workflow (Supervisor -> Specialist -> Finish)
    try:
        graph_result = await household_graph.ainvoke(initial_state)
    except Exception as exc:
        latency_ms = (time.perf_counter() - start_time) * 1000
        log_gateway_event(
            event_type="AI_GATEWAY_REQUEST",
            request_id=request.request_id,
            user_id=request.user_id,
            household_id=request.household_id,
            outcome="ERROR",
            latency_ms=latency_ms,
            details={"error": str(exc)}
        )
        await ai_monitoring.record_event(
            request_id=request.request_id,
            household_id=request.household_id,
            user_id=request.user_id,
            user_role=request.role.value,
            outcome="ERROR",
            latency_ms=latency_ms,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "WORKFLOW_EXECUTION_ERROR", "message": "AI workflow failed while processing your request."}
        )

    final_reply = (
        graph_result.get("final_response")
        or "I have processed your household inquiry. How else can I assist with your appliances?"
    )
    specialist = graph_result.get("routed_specialist")
    resolved_appliance = (
        (graph_result.get("matched_appliance") or {}).get("name")
        or graph_result.get("appliance_name")
    )

    # 7. Persist Turn to Redis Memory & Record Structured Telemetry
    await conversation_memory.save_turn(
        household_id=request.household_id,
        user_id=request.user_id,
        conversation_id=active_conversation_id,
        user_message=cleaned_message,
        assistant_message=final_reply,
        appliance_name=resolved_appliance,
        diagnosis_summary=graph_result.get("diagnosis_summary"),
        specialist=specialist,
    )

    latency_ms = round((time.perf_counter() - start_time) * 1000, 2)

    log_gateway_event(
        event_type="AI_GATEWAY_REQUEST",
        request_id=request.request_id,
        user_id=request.user_id,
        household_id=request.household_id,
        outcome="SUCCESS",
        latency_ms=latency_ms,
        details={
            "guardrail_decision": "PASSED",
            "routed_step": graph_result.get("next_step"),
            "specialist": specialist,
            "appliance": resolved_appliance,
            "memory_turns_used": len(prior_messages),
        }
    )

    await ai_monitoring.record_event(
        request_id=request.request_id,
        household_id=request.household_id,
        user_id=request.user_id,
        user_role=request.role.value,
        outcome="SUCCESS",
        latency_ms=latency_ms,
        specialist=specialist,
        appliance_name=resolved_appliance,
        memory_turns_used=len(prior_messages),
    )

    # 8. Return structured response to Node.js
    return AIChatResponse(
        request_id=request.request_id,
        conversation_id=active_conversation_id,
        status="success",
        message=final_reply,
        household_id=request.household_id,
        user_id=request.user_id,
        guardrail_decision="PASSED",
        specialist=specialist,
        appliance=graph_result.get("matched_appliance"),
        warranty_details=graph_result.get("warranty_details"),
        documents=graph_result.get("matched_documents"),
        operations_summary=graph_result.get("operations_summary"),
        diagnosis_summary=graph_result.get("diagnosis_summary"),
        requires_approval=graph_result.get("requires_approval", False),
        proposed_action=graph_result.get("proposed_action"),
        latency_ms=latency_ms,
        memory_turns_used=len(prior_messages),
    )
