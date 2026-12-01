# apps/api/generate_docs.py
"""
Auto-generates 100% code-accurate API documentation directly from the FastAPI application:
1. docs/openapi.json      - OpenAPI 3.1 specification (for Postman, Bruno, or TypeScript codegen)
2. docs/API_REFERENCE.md  - Complete Markdown API Reference for developers & thesis documentation
"""

import json
from pathlib import Path
from typing import Any, Dict, List

from app.main import app

ROOT_DIR = Path(__file__).resolve().parents[2]
DOCS_DIR = ROOT_DIR / "docs"

TAG_DESCRIPTIONS = [
    {
        "name": "Health",
        "description": "Liveness (`/api/v1/health`) and PostgreSQL readiness (`/api/v1/ready`) probes (SRS Section 4.9).",
    },
    {
        "name": "Auth",
        "description": (
            "Authentication & session lifecycle (SRS Section 4.1). Supports both `Authorization: Bearer <jwt>` "
            "and `HttpOnly` cookies (`gce_access_token`, `gce_refresh_token`). Enforces 5-attempt / 15-minute lockout "
            "and first-login password rotation (`must_change_password`)."
        ),
    },
    {
        "name": "Logs",
        "description": (
            "Photo Logger & image sanitization pipeline (SRS Section 4.2). Enforces 5 MiB limit, JPEG/PNG magic-byte "
            "verification, EXIF stripping, SHA-256 duplicate detection, 10/day Manila submission limit, advisory AI "
            "pre-screening, and HMAC-SHA256 signed photo URLs."
        ),
    },
    {
        "name": "Verification",
        "description": (
            "Officer verification queue, single approve/reject with optimistic concurrency (`status = 'PENDING'`), "
            "and per-row savepoint bulk approval excluding LOW AI band and duplicate-flagged photos (SRS Section 4.3)."
        ),
    },
    {
        "name": "Gamification",
        "description": (
            "Peer endorsements (`+1` point, 5/day Manila cap), personal Eco-Rank progression (`Eco_Seed`, `Sprout`, "
            "`Forest_Guardian`), virtual 2D Section Garden stages, and section/learner leaderboards (SRS Sections 4.4 & 4.5)."
        ),
    },
    {
        "name": "Notifications",
        "description": "In-app notifications list, unread badge counts, and read-state updates (SRS Section 4.7).",
    },
    {
        "name": "Admin",
        "description": (
            "Administrative dashboard KPIs, section CRUD, user provisioning, atomic CSV bulk import, endorsement "
            "collusion reports, system settings, CSV data exports, audit logs, and monthly ReportLab A4 landscape "
            "PDF certificate generation & ZIP downloads (SRS Section 4.6 & Section 5.7)."
        ),
    },
]


def build_enriched_openapi() -> Dict[str, Any]:
    """Extract and enrich the OpenAPI 3.1 schema from the live FastAPI app."""
    schema = app.openapi()
    schema["info"]["title"] = "Green Campus Evolution REST API"
    schema["info"]["version"] = "1.0.0"
    schema["info"]["description"] = (
        "Production-grade REST API for **Green Campus Evolution** (Gamified School Eco-Tracker).\n\n"
        "### Authentication\n"
        "- **Cookie Auth (Browser Recommended):** `gce_access_token` (15m `HttpOnly`, `SameSite=Lax`) and "
        "`gce_refresh_token` (7d rotating `HttpOnly`, `SameSite=Lax` cookie).\n"
        "- **Bearer Auth (API Clients / Tests):** `Authorization: Bearer <access_token>` header.\n\n"
        "### Error Format (RFC 7807)\n"
        "All non-2xx responses return `Content-Type: application/problem+json` with `type`, `title`, "
        "`status`, `detail`, `instance`, and `code`."
    )
    schema["tags"] = TAG_DESCRIPTIONS

    components = schema.setdefault("components", {})
    security_schemes = components.setdefault("securitySchemes", {})
    security_schemes["BearerAuth"] = {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
        "description": "15-minute JWT access token returned by `POST /api/v1/auth/login` or `POST /api/v1/auth/refresh`.",
    }
    security_schemes["CookieAuth"] = {
        "type": "apiKey",
        "in": "cookie",
        "name": "gce_access_token",
        "description": "HttpOnly access token cookie set automatically by `POST /api/v1/auth/login`.",
    }

    schemas = components.setdefault("schemas", {})
    schemas["ProblemDetails"] = {
        "title": "ProblemDetails",
        "type": "object",
        "required": ["type", "title", "status", "detail", "instance", "code"],
        "properties": {
            "type": {"type": "string", "example": "https://green-campus.local/problems/validation-error"},
            "title": {"type": "string", "example": "Validation Error"},
            "status": {"type": "integer", "example": 422},
            "detail": {"type": "string", "example": "Human-readable explanation of the error."},
            "instance": {"type": "string", "example": "/api/v1/logs"},
            "code": {"type": "string", "example": "VALIDATION_ERROR"},
            "errors": {
                "type": "array",
                "items": {"type": "object"},
                "description": "Optional field-level validation errors.",
            },
        },
    }
    return schema


def resolve_ref(ref: str, openapi_schema: Dict[str, Any]) -> Dict[str, Any]:
    """Resolve a JSON reference like '#/components/schemas/LoginRequest'."""
    parts = ref.lstrip("#/").split("/")
    current: Any = openapi_schema
    for part in parts:
        current = current.get(part, {})
    return current


def format_schema_properties(schema_obj: Dict[str, Any], openapi_schema: Dict[str, Any]) -> List[str]:
    """Format an object schema's properties into Markdown bullet lines."""
    if "$ref" in schema_obj:
        schema_obj = resolve_ref(schema_obj["$ref"], openapi_schema)

    props = schema_obj.get("properties", {})
    required_fields = set(schema_obj.get("required", []))
    lines: List[str] = []

    for prop_name, prop_info in props.items():
        if "$ref" in prop_info:
            ref_name = prop_info["$ref"].split("/")[-1]
            prop_type = ref_name
        elif "anyOf" in prop_info:
            sub_types = []
            for item in prop_info["anyOf"]:
                if "$ref" in item:
                    sub_types.append(item["$ref"].split("/")[-1])
                else:
                    sub_types.append(item.get("type", "any"))
            prop_type = " | ".join(sub_types)
        else:
            prop_type = prop_info.get("type", "any")
            if prop_type == "array":
                items = prop_info.get("items", {})
                item_type = items.get("$ref", "").split("/")[-1] if "$ref" in items else items.get("type", "any")
                prop_type = f"array<{item_type}>"

        req_label = "**required**" if prop_name in required_fields else "optional"
        desc = prop_info.get("description", "")
        default = f" (default: `{prop_info['default']}`)" if "default" in prop_info else ""
        desc_suffix = f" — {desc}" if desc else ""
        lines.append(f"  - `{prop_name}` (`{prop_type}`, {req_label}{default}){desc_suffix}")

    return lines


def generate_markdown(openapi_schema: Dict[str, Any]) -> str:
    """Generate a complete Markdown API reference from the OpenAPI 3.1 schema."""
    lines: List[str] = [
        "# Green Campus Evolution — Complete REST API Reference",
        "",
        "> **Auto-generated directly from the live FastAPI application (`app/main.py`).**",
        "> Every path, parameter, request body, and schema below reflects the exact implementation.",
        "",
        "## Base URL & Authentication",
        "",
        "- **Base URL:** `http://localhost:8000`",
        "- **API Prefix:** `/api/v1`",
        "- **Authentication Modes (Dual-Mode):**",
        "  1. **HttpOnly Cookie Auth (Browser Default):** `POST /api/v1/auth/login` sets `gce_access_token` (15m) and `gce_refresh_token` (7d) cookies automatically.",
        "  2. **Bearer Token Auth (Clients/Scripts):** Pass `Authorization: Bearer <access_token>` in request headers.",
        "- **Error Response Contract:** All errors follow **RFC 7807** (`Content-Type: application/problem+json`).",
        "",
        "---",
        "",
        "## Endpoint Summary Table",
        "",
        "| Module | Method | Path | Summary |",
        "| :--- | :--- | :--- | :--- |",
    ]

    paths: Dict[str, Dict[str, Any]] = openapi_schema.get("paths", {})
    by_tag: Dict[str, List[tuple[str, str, Dict[str, Any]]]] = {}

    for path, path_item in paths.items():
        for method in ("get", "post", "put", "patch", "delete"):
            if method not in path_item:
                continue
            op = path_item[method]
            tags = op.get("tags", ["Default"])
            tag = tags[0]
            summary = op.get("summary", op.get("operationId", ""))
            lines.append(f"| **{tag}** | `{method.upper()}` | `{path}` | {summary} |")
            by_tag.setdefault(tag, []).append((method.upper(), path, op))

    lines.extend(["", "---", ""])

    # Detailed section per module tag
    tag_order = [t["name"] for t in TAG_DESCRIPTIONS]
    for tag in tag_order + [k for k in by_tag if k not in tag_order]:
        if tag not in by_tag:
            continue
        tag_meta = next((t for t in TAG_DESCRIPTIONS if t["name"] == tag), None)
        lines.append(f"## Module: {tag}")
        if tag_meta:
            lines.append("")
            lines.append(tag_meta["description"])
        lines.append("")

        for method, path, op in by_tag[tag]:
            summary = op.get("summary", "")
            description = op.get("description", "")
            lines.append(f"### `{method} {path}`")
            if summary:
                lines.append(f"**{summary}**")
            if description:
                lines.append("")
                lines.append(description.strip())
            lines.append("")

            # Parameters (Path / Query)
            params = op.get("parameters", [])
            if params:
                lines.append("#### Parameters")
                for p in params:
                    p_name = p.get("name")
                    p_in = p.get("in")
                    p_req = "**required**" if p.get("required") else "optional"
                    p_schema = p.get("schema", {})
                    p_type = p_schema.get("type", "string")
                    if "anyOf" in p_schema:
                        p_type = " | ".join(x.get("type", "any") for x in p_schema["anyOf"])
                    lines.append(f"- `{p_name}` (*{p_in}*, `{p_type}`, {p_req})")
                lines.append("")

            # Request Body
            req_body = op.get("requestBody", {})
            content = req_body.get("content", {})
            for content_type, media_info in content.items():
                lines.append(f"#### Request Body (`{content_type}`)")
                schema_obj = media_info.get("schema", {})
                prop_lines = format_schema_properties(schema_obj, openapi_schema)
                if prop_lines:
                    lines.extend(prop_lines)
                elif "$ref" in schema_obj:
                    lines.append(f"- Schema: `{schema_obj['$ref'].split('/')[-1]}`")
                lines.append("")

            # Responses
            responses = op.get("responses", {})
            if responses:
                lines.append("#### Responses")
                for status_code, resp_info in responses.items():
                    resp_desc = resp_info.get("description", "")
                    lines.append(f"- **HTTP `{status_code}`**: {resp_desc}")
                lines.append("")

            lines.append("---")
            lines.append("")

    return "\n".join(lines)


def main() -> None:
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    openapi_schema = build_enriched_openapi()

    openapi_path = DOCS_DIR / "openapi.json"
    openapi_path.write_text(json.dumps(openapi_schema, indent=2), encoding="utf-8")

    md_path = DOCS_DIR / "API_REFERENCE.md"
    md_path.write_text(generate_markdown(openapi_schema), encoding="utf-8")

    total_paths = len(openapi_schema.get("paths", {}))
    total_ops = sum(
        len([m for m in p.keys() if m in ("get", "post", "put", "patch", "delete")])
        for p in openapi_schema.get("paths", {}).values()
    )
    print(f"Generated {openapi_path} ({total_paths} paths, {total_ops} HTTP operations)")
    print(f"Generated {md_path}")


if __name__ == "__main__":
    main()