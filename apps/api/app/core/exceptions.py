from typing import Any
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError, IntegrityError

STATUS_TITLES: dict[int, str] = {
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    409: "Conflict",
    413: "Payload Too Large",
    422: "Unprocessable Entity",
    429: "Too Many Requests",
    500: "Internal Server Error",
}

STATUS_CODES_MAP: dict[int, str] = {
    400: "MALFORMED_INPUT",
    401: "UNAUTHENTICATED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    413: "PAYLOAD_TOO_LARGE",
    422: "RULE_VIOLATION",
    429: "RATE_LIMITED",
    500: "SERVER_FAULT",
}


class ProblemException(HTTPException):
    """Custom exception that carries an explicit machine-readable error code."""

    def __init__(
        self,
        status_code: int,
        detail: str,
        code: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(status_code=status_code, detail=detail, headers=headers)
        self.code = code or STATUS_CODES_MAP.get(status_code, "ERROR")


def problem_response(
    request: Request,
    status_code: int,
    detail: str,
    code: str | None = None,
    errors: list[Any] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    """Build an RFC 7807 application/problem+json response (FR-API-03)."""
    machine_code = code or STATUS_CODES_MAP.get(status_code, "ERROR")
    content: dict[str, Any] = {
        "type": f"https://greencampus.edu.ph/problems/{machine_code.lower()}",
        "title": STATUS_TITLES.get(status_code, "Error"),
        "status": status_code,
        "detail": detail,
        "code": machine_code,
        "instance": str(request.url.path),
    }
    if errors is not None:
        content["errors"] = errors

    return JSONResponse(
        status_code=status_code,
        content=content,
        media_type="application/problem+json",
        headers=headers,
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register global RFC 7807 and PostgreSQL SQLSTATE exception handlers."""

    @app.exception_handler(ProblemException)
    async def handle_problem_exception(
        request: Request, exc: ProblemException
    ) -> JSONResponse:
        return problem_response(
            request=request,
            status_code=exc.status_code,
            detail=str(exc.detail),
            code=exc.code,
            headers=exc.headers,
        )

    @app.exception_handler(HTTPException)
    async def handle_http_exception(
        request: Request, exc: HTTPException
    ) -> JSONResponse:
        return problem_response(
            request=request,
            status_code=exc.status_code,
            detail=str(exc.detail),
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return problem_response(
            request=request,
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request validation failed.",
            code="MALFORMED_INPUT",
            errors=exc.errors(),
        )

    @app.exception_handler(DBAPIError)
    async def handle_dbapi_error(request: Request, exc: DBAPIError) -> JSONResponse:
        """
        Maps PostgreSQL trigger SQLSTATE codes to HTTP statuses (Section 5.5):
        - UE403 -> 403 Forbidden
        - UE422 -> 422 Unprocessable Entity
        - UE429 -> 429 Too Many Requests
        - 55000 -> 409 Conflict
        - 23505 (Unique violation) -> 409 Conflict
        - 23514 (Check constraint violation) -> 422 Rule Violation
        """
        orig = getattr(exc, "orig", None)
        pgcode = getattr(orig, "pgcode", None)
        diag = getattr(orig, "diag", None)
        msg = (
            getattr(diag, "message_primary", None)
            or str(orig)
            or "Database constraint or trigger error."
        )

        if pgcode == "UE403":
            return problem_response(request, 403, msg, code="FORBIDDEN")
        if pgcode == "UE422":
            return problem_response(request, 422, msg, code="RULE_VIOLATION")
        if pgcode == "UE429":
            return problem_response(request, 429, msg, code="RATE_LIMITED")
        if pgcode == "55000":
            return problem_response(request, 409, msg, code="CONFLICT")
        if pgcode == "23505":
            return problem_response(request, 409, msg, code="DUPLICATE_RESOURCE")
        if pgcode == "23514":
            if "ck_no_self_review" in str(orig):
                return problem_response(
                    request,
                    403,
                    "A reviewer shall never review their own submission (BR-07).",
                    code="SELF_REVIEW_FORBIDDEN",
                )
            return problem_response(request, 422, msg, code="RULE_VIOLATION")

        return problem_response(
            request, 500, "An unexpected database error occurred.", code="SERVER_FAULT"
        )