import secrets
from fastapi import Header, HTTPException, status
from app.core.config import settings

# The exact header name Node.js sends when making internal requests to Python
SERVICE_KEY_HEADER = "X-Service-Key"


async def verify_service_key(
    x_service_key: str | None = Header(
        default=None,
        alias=SERVICE_KEY_HEADER,
        description="Private shared secret sent exclusively by Node.js backend"
    )
) -> bool:
    """
    Scenario Protection:
    - If Darsh asks a question via Node.js -> Node.js passes the valid key -> returns True.
    - If an attacker calls Python directly from Postman without this key -> returns 401 Unauthorized.
    - If someone tries to brute-force the key -> secrets.compare_digest prevents timing leakage.
    """

    # Check 1: Did the caller provide the header at all?
    # Blocks direct browser/Postman calls that bypass Node.js
    if not x_service_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error": "UNAUTHORIZED_SERVICE",
                "message": "Missing required service authentication key header."
            }
        )

    # Check 2: Verify our own server settings have the key configured
    expected_key = settings.AI_SERVICE_SECRET
    if not expected_key:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "error": "SERVER_MISCONFIGURATION",
                "message": "AI service secret key is not configured on the server."
            }
        )

    # Check 3: Compare keys using constant-time comparison
    # secrets.compare_digest ensures comparison takes identical CPU time
    # regardless of how many characters match, preventing timing attacks.
    is_valid = secrets.compare_digest(x_service_key, expected_key)

    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error": "UNAUTHORIZED_SERVICE",
                "message": "Invalid service authentication key."
            }
        )

    return True