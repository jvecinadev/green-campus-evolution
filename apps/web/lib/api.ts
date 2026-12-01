import { CsvRowError, ProblemDetails } from "@/types/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export class ApiError extends Error {
  public readonly status: number;
  public readonly title: string;
  public readonly detail: string;
  public readonly code?: string;
  public readonly errors?: CsvRowError[];
  public readonly type?: string;

  constructor(problem: ProblemDetails) {
    const message =
      problem.detail || problem.title || "An unexpected error occurred.";
    super(message);
    this.name = "ApiError";
    this.status = problem.status;
    this.title = problem.title;
    this.detail = message;
    this.code = problem.code;
    this.errors = problem.errors;
    this.type = problem.type;
  }
}

interface FetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  skipAuthRefresh?: boolean;
}

let refreshPromise: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function buildUrl(
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  const normalizedPath = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.append(key, String(value));
      }
    });
  }

  return url.toString();
}

export async function apiFetch<T = unknown>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const { body, params, headers, skipAuthRefresh = false, ...rest } = options;
  const url = buildUrl(endpoint, params);

  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  const requestHeaders = new Headers(headers);
  if (!isFormData && body !== undefined && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (!requestHeaders.has("Accept")) {
    requestHeaders.set("Accept", "application/json, application/problem+json");
  }

  const executeRequest = () =>
    fetch(url, {
      ...rest,
      headers: requestHeaders,
      credentials: "include",
      body: isFormData
        ? (body as FormData)
        : body !== undefined
        ? JSON.stringify(body)
        : undefined,
    });

  let response = await executeRequest();

  const isAuthEndpoint =
    endpoint.includes("/auth/login") || endpoint.includes("/auth/refresh");

  if (response.status === 401 && !skipAuthRefresh && !isAuthEndpoint) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      response = await executeRequest();
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson =
    contentType.includes("application/json") ||
    contentType.includes("application/problem+json");

  if (!response.ok) {
    if (isJson) {
      const problemData = (await response.json()) as Partial<ProblemDetails>;
      throw new ApiError({
        status: problemData.status ?? response.status,
        title: problemData.title ?? response.statusText ?? "Request Failed",
        detail:
          problemData.detail ??
          problemData.title ??
          "Something went wrong while processing your request.",
        code: problemData.code,
        errors: problemData.errors,
        type: problemData.type,
      });
    }

    throw new ApiError({
      status: response.status,
      title: response.statusText || "Request Error",
      detail: `Server responded with HTTP ${response.status}.`,
    });
  }

  if (isJson) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}

export async function apiDownloadFile(
  endpoint: string,
  fallbackFilename: string,
  params?: Record<string, string | number | boolean | undefined | null>
): Promise<void> {
  const url = buildUrl(endpoint, params);

  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    const contentType = response.headers.get("content-type") || "";
    if (
      contentType.includes("application/json") ||
      contentType.includes("application/problem+json")
    ) {
      const problem = (await response.json()) as ProblemDetails;
      throw new ApiError(problem);
    }
    throw new ApiError({
      status: response.status,
      title: "Download Failed",
      detail: `Unable to download file (HTTP ${response.status}).`,
    });
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition");
  let filename = fallbackFilename;

  if (disposition) {
    const match = disposition.match(/filename="?([^"]+)"?/i);
    if (match?.[1]) {
      filename = match[1];
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}