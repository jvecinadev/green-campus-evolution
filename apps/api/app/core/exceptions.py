# apps/api/app/core/exceptions.py
from __future__ import annotations

from http import HTTPStatus
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError, IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException


class ProblemException(Exception):
    """
    RFC 7807 Problem Details exception supporting both positional and keyword
    arguments across all modules (status_code, code, title, detail, type_uri,
    errors, extra, headers).
    """

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        status_code: int = status.HTTP_400_BAD_REQUEST
        code: Optional[str] = None
        detail: str = "An error occurred."

        if len(args) == 3:
            status_code, code, detail = int(args[0]), str(args[1]), str(args[2])
        elif len(args) == 2:
            status_code, detail = int(args[0]), str(args[1])
        elif len(args) == 1:
            if isinstance(args[0], int):
                status_code = args[0]
            else:
                detail = str(args[0])

        self.status_code: int = int(kwargs.pop("status_code", status_code))
        self.detail: str = str(kwargs.pop("detail", detail))
        self.code: Optional[str] = kwargs.pop("code", code)
        self.title: Optional[str] = kwargs.pop("title", None)
        self.type_uri: Optional[str] = kwargs.pop("type_uri", None)
        self.errors: Optional[List[Dict[str, Any]]] = kwargs.pop("errors", None)
        self.extra: Optional[Dict[str, Any]] = kwargs.pop("extra", None)
        self.headers: Optional[Dict[str, str]] = kwargs.pop("headers", None)

        if self.extra and "errors" in self.extra and self.errors is None:
            self.errors = self.extra.get("errors")

        super().__init__(self.detail)


def problem_response(
    *,
    status_code: int,
    detail: str,
    request: Optional[Request] = None,
    title: Optional[str] = None,
    type_uri: Optional[str] = None,
    code: Optional[str] = None,
    errors: Optional[List[Dict[str, Any]]] = None,
    extra: Optional[Dict[str, Any]] = None,
    headers: Optional[Dict[str, str]] = None,
) -> JSONResponse:
    try:
        default_title = HTTPStatus(status_code).phrase
    except ValueError:
        default_title = "Application Error"

    resolved_title = title or default_title
    resolved_type = type_uri or (
        f"https://green-campus.local/problems/{code}"
        if code
        else "about:blank"
    )

    payload: Dict[str, Any] = {
        "type": resolved_type,
        "title": resolved_title,
        "status": status_code,
        "detail": detail,
        "instance": str(request.url.path) if request is not None else "",
    }
    if code:
        payload["code"] = code
    if errors is not None:
        payload["errors"] = errors
    if extra:
        for k, v in extra.items():
            if k not in payload:
                payload[k] = v

    return JSONResponse(
        status_code=status_code,
        content=payload,
        media_type="application/problem+json",
        headers=headers,
    )


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(ProblemException)
    async def handle_problem_exception(
        request: Request, exc: ProblemException
    ) -> JSONResponse:
        return problem_response(
            status_code=exc.status_code,
            detail=exc.detail,
            request=request,
            title=exc.title,
            type_uri=exc.type_uri,
            code=exc.code,
            errors=exc.errors,
            extra=exc.extra,
            headers=exc.headers,
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        return problem_response(
            status_code=exc.status_code,
            detail=str(exc.detail),
            request=request,
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        formatted_errors = [
            {
                "loc": [str(item) for item in err.get("loc", [])],
                "msg": err.get("msg", "Invalid value"),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        return problem_response(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            title="Validation Error",
            detail="One or more request parameters failed validation.",
            type_uri="https://green-campus.local/problems/validation-error",
            request=request,
            errors=formatted_errors,
        )

    @app.exception_handler(DBAPIError)
    @app.exception_handler(IntegrityError)
    async def handle_db_exception(
        request: Request, exc: DBAPIError
    ) -> JSONResponse:
        orig = getattr(exc, "orig", None)
        pgcode = getattr(orig, "pgcode", None)
        diag_msg = str(orig) if orig else str(exc)

        # SRS Section 5.5 PostgreSQL Custom SQLSTATE mappings
        if pgcode == "UE403":
            return problem_response(
                status_code=status.HTTP_403_FORBIDDEN,
                title="Forbidden Operation",
                detail=diag_msg,
                type_uri="https://green-campus.local/problems/forbidden",
                request=request,
            )
        if pgcode == "UE422":
            return problem_response(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                title="Business Rule Violation",
                detail=diag_msg,
                type_uri="https://green-campus.local/problems/business-rule-violation",
                request=request,
            )
        if pgcode == "UE429":
            return problem_response(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                title="Daily Limit Exceeded",
                detail=diag_msg,
                type_uri="https://green-campus.local/problems/rate-limit-exceeded",
                request=request,
            )
        if pgcode in ("55000", "23505"):
            return problem_response(
                status_code=status.HTTP_409_CONFLICT,
                title="Resource State Conflict",
                detail=diag_msg,
                type_uri="https://green-campus.local/problems/conflict",
                request=request,
            )
        if pgcode in ("23514", "23503", "23502"):
            return problem_response(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                title="Database Constraint Violation",
                detail=diag_msg,
                type_uri="https://green-campus.local/problems/constraint-violation",
                request=request,
            )

        return problem_response(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            title="Database Error",
            detail="An unexpected database error occurred.",
            type_uri="https://green-campus.local/problems/database-error",
            request=request,
        )