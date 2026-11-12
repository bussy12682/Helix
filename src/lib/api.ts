export type ApiError = {
  code: string;
  message: string;
  requestId?: string | undefined;
  details?: string[] | undefined;
  verificationToken?: string | undefined;
};

export class ApiRequestError extends Error {
  code: string;
  details?: string[] | undefined;
  requestId?: string | undefined;
  verificationToken?: string | undefined;

  constructor(error: ApiError) {
    super(error.message);
    this.name = "ApiRequestError";
    this.code = error.code;
    this.details = error.details;
    this.requestId = error.requestId;
    this.verificationToken = error.verificationToken;
  }
}

export type ApiResponse<T> = {
  data?: T;
  error?: ApiError;
};

const STORAGE_KEY = "helix_session";
const DEFAULT_BASE_URL = "http://localhost:3001";

/**
 * Cookie-session mode (opt-in at build time with VITE_COOKIE_SESSIONS=true, paired with
 * HELIX_COOKIE_SESSIONS=true on the backend). The session credential then lives in an
 * httpOnly cookie the page cannot read: requests authenticate through
 * `credentials: "include"` instead of an Authorization header, and no token is ever
 * written to localStorage (nothing for a script injection to exfiltrate).
 */
export const COOKIE_SESSIONS = import.meta.env["VITE_COOKIE_SESSIONS"] === "true";

/**
 * Opaque marker returned by getStoredSessionToken() in cookie-session mode. It is never a
 * secret — it only signals "the httpOnly cookie is the credential" so existing signed-in
 * guards (`if (!token)`) keep working after a page reload, when no in-memory token exists.
 * authHeaders() strips it before any request is sent; the server decides session validity.
 */
const COOKIE_SESSION_CREDENTIAL = "__helix_cookie_session__";

function getBaseUrl() {
  return (import.meta.env["VITE_API_BASE_URL"] ?? DEFAULT_BASE_URL).replace(/\/$/, "");
}

export function getStoredSessionToken() {
  if (typeof window === "undefined") return null;
  if (COOKIE_SESSIONS) return COOKIE_SESSION_CREDENTIAL;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as { token?: string | null };
    return session.token ?? null;
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null) {
  if (typeof window === "undefined") return;

  if (COOKIE_SESSIONS) {
    // Cookie-session mode: never persist a session token client-side. Also wipe any
    // legacy localStorage entry so switching modes cannot resurrect a stale token.
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }

  if (!token) {
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ token }));
}

/**
 * Authorization header for a session credential. In cookie-session mode — or when no
 * token is available — no Authorization header is sent; the httpOnly cookie attached by
 * `credentials: "include"` authenticates the request instead.
 */
export const authHeaders = (token?: string | null): Record<string, string> =>
  !COOKIE_SESSIONS && token ? { Authorization: `Bearer ${token}` } : {};

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${getBaseUrl()}${path}`;
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const response = await fetch(url, {
    ...init,
    credentials: COOKIE_SESSIONS ? "include" : "same-origin",
    headers: {
      ...(isFormData ? {} : { "content-type": "application/json" }),
      ...(init.headers ?? {}),
    },
  });

  const body = response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    const error = body?.error ?? {
      code: "REQUEST_FAILED",
      message: "Request failed",
    };
    throw new ApiRequestError({
      code: error.code ?? "REQUEST_FAILED",
      message: error.message ?? "Request failed",
      requestId: error.requestId,
      details: error.details,
      verificationToken: error.verificationToken,
    });
  }

  return body as T;
}

export async function getHealth() {
  return apiRequest<{
    ok: boolean;
    service: string;
    status: string;
    environment: string;
    timestamp: string;
  }>("/api/v1/health", { method: "GET" });
}

export async function registerUser(payload: { name: string; email: string; password: string }) {
  return apiRequest<{
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    verificationEmailSent: boolean;
    verificationToken?: string;
    message: string;
  }>("/api/v1/auth/register", { method: "POST", body: JSON.stringify(payload) });
}

export async function loginUser(payload: {
  email: string;
  password: string;
  rememberMe?: boolean;
}) {
  return apiRequest<{
    token: string;
    user: { id: string; name: string; email: string };
    expiresAt: string;
    rememberMe: boolean;
  }>("/api/v1/auth/login", { method: "POST", body: JSON.stringify(payload) });
}

export async function demoLogin() {
  return apiRequest<{
    token: string;
    user: { id: string; name: string; email: string };
    expiresAt: string;
    rememberMe: boolean;
  }>("/api/v1/auth/demo", { method: "POST", body: JSON.stringify({}) });
}

export async function createProject(
  payload: { name: string; description?: string; keyFeatures?: string[]; techStack?: string[] },
  token: string,
) {
  return apiRequest<{
    id: string;
    name: string;
    description: string;
    keyFeatures: string[];
    techStack: string[];
    status: string;
    progress: number;
    ownerId: string;
    createdAt: string;
  }>("/api/v1/projects", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: authHeaders(token),
  });
}

export type ProjectAnalysis = {
  name: string;
  description: string;
  keyFeatures: string[];
  techStack: string[];
  provider?: string | undefined;
  simulated?: boolean | undefined;
  warning?: string | undefined;
};

export async function analyzeProject(
  payload: {
    name: string;
    description: string;
    conversation?: Array<{ role: "user" | "assistant"; content: string }>;
  },
  token: string,
) {
  return apiRequest<ProjectAnalysis>("/api/v1/projects/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: authHeaders(token),
  });
}

export async function sendVoiceTurn(
  payload: {
    name: string;
    messages: Array<{ role: "user" | "assistant"; content: string }>;
  },
  token: string,
) {
  return apiRequest<{ reply: string }>("/api/v1/voice/turn", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: authHeaders(token),
  });
}

export async function transcribeVoiceNote(file: Blob, token: string) {
  const formData = new FormData();
  formData.append("audio", file, "voice-note.webm");

  return apiRequest<{ transcript: string }>("/api/v1/voice/transcribe", {
    method: "POST",
    body: formData,
    headers: authHeaders(token),
  });
}

export async function extractProjectDocument(file: File, token: string) {
  const formData = new FormData();
  formData.append("file", file);

  return apiRequest<{ fileName: string; description: string; truncated: boolean }>(
    "/api/v1/projects/extract-document",
    {
      method: "POST",
      body: formData,
      headers: authHeaders(token),
    },
  );
}

export async function deleteProject(projectId: string, token: string) {
  return apiRequest<{ message: string; id: string }>(`/api/v1/projects/${projectId}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}

export async function listProjects(token: string) {
  return apiRequest<
    Array<{
      id: string;
      name: string;
      description: string;
      status: string;
      progress: number;
      ownerId: string;
      createdAt: string;
    }>
  >("/api/v1/projects", {
    method: "GET",
    headers: authHeaders(token),
  });
}

export async function getDashboard(token: string) {
  return apiRequest<{
    user: { id: string; name: string; email: string };
    projects: Array<{
      id: string;
      name: string;
      description: string;
      status: string;
      progress: number;
      ownerId: string;
      createdAt: string;
    }>;
    stats: {
      projects: number;
      activeProjects: number;
      completedProjects: number;
      deployments: number;
    };
  }>("/api/v1/dashboard", {
    method: "GET",
    headers: authHeaders(token),
  });
}

export async function initiateGoogleOAuth() {
  const codeVerifier = generateRandomString(128);
  const codeChallenge = await generateCodeChallenge(codeVerifier);

  window.localStorage.setItem("google_pkce_verifier", codeVerifier);
  const state = generateRandomString(32);
  window.localStorage.setItem("google_oauth_state", state);

  const params = new URLSearchParams({
    client_id: import.meta.env["VITE_GOOGLE_CLIENT_ID"] || "",
    redirect_uri: `${window.location.origin}/auth/google/callback`,
    response_type: "code",
    scope: "openid profile email",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function initiateGitHubOAuth() {
  const state = generateRandomString(32);
  window.localStorage.setItem("github_oauth_state", state);

  const params = new URLSearchParams({
    client_id: import.meta.env["VITE_GITHUB_CLIENT_ID"] || "",
    redirect_uri: `${window.location.origin}/auth/github/callback`,
    scope: "user:email",
    state,
  });

  window.location.href = `https://github.com/login/oauth/authorize?${params}`;
}

export async function completeGoogleOAuth(code: string, state?: string | null) {
  const codeVerifier = window.localStorage.getItem("google_pkce_verifier");
  const savedState = window.localStorage.getItem("google_oauth_state");
  window.localStorage.removeItem("google_pkce_verifier");
  window.localStorage.removeItem("google_oauth_state");
  if (!savedState || savedState !== state) {
    throw new Error("OAuth state mismatch");
  }

  return apiRequest<{
    token: string;
    user: { id: string; name: string; email: string };
    expiresAt: string;
  }>("/api/v1/auth/google/callback", {
    method: "POST",
    body: JSON.stringify({
      code,
      codeVerifier,
      redirectUri: `${window.location.origin}/auth/google/callback`,
    }),
  });
}

export async function completeGitHubOAuth(code: string, state: string) {
  const savedState = window.localStorage.getItem("github_oauth_state");
  window.localStorage.removeItem("github_oauth_state");

  if (savedState !== state) {
    throw new Error("OAuth state mismatch");
  }

  return apiRequest<{
    token: string;
    user: { id: string; name: string; email: string };
    expiresAt: string;
  }>("/api/v1/auth/github/callback", {
    method: "POST",
    body: JSON.stringify({
      code,
      redirectUri: `${window.location.origin}/auth/github/callback`,
    }),
  });
}

export async function requestPasswordReset(email: string) {
  return apiRequest<{ message: string }>("/api/v1/auth/password-reset/request", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, password: string) {
  return apiRequest<{ message: string }>("/api/v1/auth/password-reset/complete", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

export async function verifyEmail(token: string) {
  return apiRequest<{
    message: string;
    user: { id: string; name: string; email: string; emailVerified: boolean };
  }>("/api/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

function generateRandomString(length: number): string {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("A secure random generator is required for OAuth. Use a modern HTTPS browser.");
  }

  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const acceptanceLimit = Math.floor(256 / chars.length) * chars.length;
  let result = "";
  while (result.length < length) {
    const values = new Uint8Array(length - result.length);
    globalThis.crypto.getRandomValues(values);
    for (const value of values) {
      if (value >= acceptanceLimit) continue;
      result += chars.charAt(value % chars.length);
      if (result.length === length) break;
    }
  }
  return result;
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return btoa(String.fromCharCode.apply(null, Array.from(new Uint8Array(digest))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

// Password validation utilities
export type PasswordStrength = "weak" | "fair" | "good" | "strong";

export interface PasswordValidation {
  isValid: boolean;
  errors: string[];
  strength: PasswordStrength;
}

export function validatePasswordComplexity(password: string): PasswordValidation {
  const errors: string[] = [];

  if (!password || password.length < 8) {
    errors.push("Password must be at least 8 characters long");
  }

  if (!/[A-Z]/.test(password)) {
    errors.push("Password must contain at least one uppercase letter");
  }

  if (!/[a-z]/.test(password)) {
    errors.push("Password must contain at least one lowercase letter");
  }

  if (!/[0-9]/.test(password)) {
    errors.push("Password must contain at least one number");
  }

  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    errors.push("Password must contain at least one special character (!@#$%^&*...)");
  }

  return {
    isValid: errors.length === 0,
    errors,
    strength: calculatePasswordStrength(password),
  };
}

function calculatePasswordStrength(password: string): PasswordStrength {
  let strength = 0;

  if (password.length >= 8) strength++;
  if (password.length >= 12) strength++;
  if (password.length >= 16) strength++;
  if (/[a-z]/.test(password)) strength++;
  if (/[A-Z]/.test(password)) strength++;
  if (/[0-9]/.test(password)) strength++;
  if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) strength++;

  if (strength <= 2) return "weak";
  if (strength <= 4) return "fair";
  if (strength <= 5) return "good";
  return "strong";
}

export type WorkflowStatus =
  "pending" | "running" | "awaiting_approval" | "completed" | "failed" | "cancelled";

export type OfficeAgent = {
  id: string;
  role: string;
  name: string;
  title: string;
  initials: string;
  description: string;
  category: string;
  status: "working" | "queued" | "done" | "idle" | "awaiting_approval" | "failed" | "cancelled";
  progress: number;
  currentTask: string;
  provider?: string;
  model?: string;
  simulated?: boolean;
};

export type AgentRisk = { description: string; severity: "low" | "medium" | "high" | "critical" };

export type OfficeTask = {
  id: string;
  agent: string;
  role: string;
  task: string;
  status:
    | "queued"
    | "running"
    | "completed"
    | "awaiting_approval"
    | "needs_revision"
    | "failed"
    | "cancelled";
  progress: number;
  summary: string | null;
  requiresApproval: string | null;
  approvalGranted?: boolean;
  error?: string | null;
  provider?: string | null;
  model?: string | null;
  simulated?: boolean;
  attempts?: number;
  durationMs?: number | null;
  risks?: AgentRisk[];
  reviewFindings?: string[];
};

export type OfficeFloorState = {
  hasActiveWorkflow: boolean;
  workflowId?: string;
  workflowStatus: WorkflowStatus | "idle";
  workflowError?: string | null;
  progress?: number;
  reviewLoopCount?: number;
  currentCheckpoint: {
    taskId: string;
    checkpointType: string;
    agent: string;
    title: string;
    summary: string;
  } | null;
  agents: OfficeAgent[];
  tasks: OfficeTask[];
};

export type Workflow = {
  id: string;
  projectId: string;
  status: WorkflowStatus;
  progress: number;
  error: string | null;
  currentCheckpoint: OfficeFloorState["currentCheckpoint"];
};

export type Artifact = {
  name: string;
  type: string;
  path: string;
  content: string;
  version: number;
  createdBy?: string;
  updatedAt?: string;
};

export type Project = {
  id: string;
  name: string;
  description: string;
  keyFeatures: string[];
  techStack: string[];
  status: string;
  progress: number;
  ownerId: string;
  createdAt: string;
  workflowStatus?: WorkflowStatus;
};

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  authProvider: string;
  createdAt: string;
};

export async function startProjectWorkflow(
  projectId: string,
  token: string,
  options: { restart?: boolean } = {},
) {
  return apiRequest<Workflow>(`/api/v1/projects/${projectId}/workflows`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(options),
  });
}

export async function getProjectOffice(projectId: string, token: string) {
  return apiRequest<OfficeFloorState>(`/api/v1/projects/${projectId}/office`, {
    method: "GET",
    headers: authHeaders(token),
  });
}

export async function getProjectArtifacts(projectId: string, token: string) {
  return apiRequest<{ artifacts: Artifact[] }>(`/api/v1/projects/${projectId}/artifacts`, {
    method: "GET",
    headers: authHeaders(token),
  });
}

export async function approveWorkflowCheckpoint(
  workflowId: string,
  checkpointType: string,
  approved: boolean,
  comments: string,
  token: string,
  options: { revise?: boolean } = {},
) {
  return apiRequest<Workflow>(`/api/v1/workflows/${workflowId}/approve`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ checkpointType, approved, comments, revise: options.revise ?? false }),
  });
}

export async function retryWorkflow(workflowId: string, token: string) {
  return apiRequest<Workflow>(`/api/v1/workflows/${workflowId}/retry`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export async function cancelWorkflow(workflowId: string, token: string) {
  return apiRequest<Workflow>(`/api/v1/workflows/${workflowId}/cancel`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export type TraceSpan = {
  spanId: string;
  agentRole: string;
  taskTitle: string;
  status: string;
  provider: string | null;
  model: string | null;
  durationMs: number;
  error: string | null;
  usage: { total_tokens?: number } | null;
  artifactsCreated: string[];
};

export async function getWorkflowTraces(workflowId: string, token: string) {
  return apiRequest<{
    metrics: { totalSpans: number; completed: number; failed: number; totalDurationMs: number };
    traces: TraceSpan[];
  }>(`/api/v1/workflows/${workflowId}/traces`, { method: "GET", headers: authHeaders(token) });
}

export async function getProject(projectId: string, token: string) {
  return apiRequest<Project>(`/api/v1/projects/${projectId}`, {
    method: "GET",
    headers: authHeaders(token),
  });
}

export async function updateProject(
  projectId: string,
  patch: Partial<Pick<Project, "name" | "description" | "keyFeatures" | "techStack">>,
  token: string,
) {
  return apiRequest<Project>(`/api/v1/projects/${projectId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(patch),
  });
}

export async function getCurrentUser(token?: string | null) {
  return apiRequest<{ user: CurrentUser; session: { expiresAt: string; rememberMe: boolean } }>(
    "/api/v1/auth/me",
    {
      method: "GET",
      headers: authHeaders(token),
    },
  );
}

export async function updateCurrentUser(patch: { name: string }, token: string) {
  return apiRequest<{ user: CurrentUser }>("/api/v1/auth/me", {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(patch),
  });
}

export async function changePassword(currentPassword: string, newPassword: string, token: string) {
  return apiRequest<{ message: string }>("/api/v1/auth/change-password", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function logout() {
  const token = getStoredSessionToken();
  setStoredSessionToken(null);
  if (typeof window !== "undefined") window.sessionStorage.removeItem("helix_active_project_id");
  // In cookie-session mode the server must always be called so the httpOnly cookie is
  // cleared — there is no client-side token to inspect.
  if (!token && !COOKIE_SESSIONS) return;
  await apiRequest("/api/v1/auth/logout", { method: "POST", headers: authHeaders(token) }).catch(
    () => null,
  );
}

export type SystemHealth = {
  ok?: boolean;
  service?: string;
  status: string;
  environment: string;
  storage: string;
  ai: {
    mode: "live" | "mock" | "unconfigured";
    primaryProvider: string;
    fallbackProviders: string[];
    configuredProviders: string[];
    mockFallbackAllowed: boolean;
  } | null;
  /**
   * Detailed readiness reported by the backend's /api/v1/health (Stage 2+). The legacy
   * fields above stay stable for existing consumers; this block carries the depth.
   */
  readiness?: {
    storage: {
      mode?: string;
      pendingWrites?: number;
      lastWriteError?: string | null;
    };
    execution: {
      available?: boolean | null;
      reason?: string | null;
      active?: number | null;
      trackedJobs?: number | null;
      maxConcurrent?: number | null;
    };
    providers: SystemHealth["ai"];
    recovery: {
      hydratedExecutionJobs: number;
      interruptedExecutionJobs: number;
      hydratedPipelineRuns: number;
      interruptedPipelineRuns: number;
      recoveredAt: string;
    } | null;
  };
  uptimeSeconds?: number;
  timestamp?: string;
};

export async function getSystemHealth() {
  return apiRequest<SystemHealth>("/api/v1/health", { method: "GET" });
}

export type WorkflowEvent = {
  id?: string;
  type: string;
  timestamp: string;
  payload?: Record<string, unknown> & { taskId?: string; delta?: string; projectId?: string };
};

/**
 * Subscribes to the project's Server-Sent Events stream. Returns an unsubscribe function.
 */
export function subscribeToProjectEvents(
  projectId: string,
  token: string,
  handlers: { onEvent: (event: WorkflowEvent) => void; onStatus?: (connected: boolean) => void },
) {
  // Cookie-session mode: the stream authenticates via the httpOnly cookie (withCredentials)
  // and no token is embedded in the URL. Bearer mode keeps the query-param flow the
  // EventSource API requires (it cannot send headers).
  const url = COOKIE_SESSIONS
    ? `${getBaseUrl()}/api/v1/projects/${projectId}/workflows/stream`
    : `${getBaseUrl()}/api/v1/projects/${projectId}/workflows/stream?token=${encodeURIComponent(token)}`;
  const source = new EventSource(url, COOKIE_SESSIONS ? { withCredentials: true } : undefined);
  source.onopen = () => handlers.onStatus?.(true);
  source.onerror = () => handlers.onStatus?.(false);
  source.onmessage = (message) => {
    try {
      handlers.onEvent(JSON.parse(message.data) as WorkflowEvent);
    } catch {
      // Ignore malformed frames.
    }
  };
  return () => source.close();
}

export type WorkspaceFile = {
  path: string;
  name: string;
  type: string;
  version: number;
  updatedAt?: string;
  bytes: number;
};

export type ExecutionStatus = {
  available: boolean;
  isolation: string;
  network?: string;
  reason?: string;
};

export type ExecutionResult = {
  executed: boolean;
  status: string;
  command?: string[];
  exitCode?: number | null;
  signal?: string | null;
  stdout?: string;
  stderr?: string;
  error?: string;
  timedOut?: boolean;
  outputTruncated?: boolean;
  durationMs?: number;
  sandbox?: {
    isolation: string;
    network: string;
    timeoutMs: number;
    virtualMemoryBytes?: number;
    nodeHeapBytes?: number;
  };
};

export type ExecutionJob = {
  id: string;
  projectId: string;
  kind: "command" | "test" | "install" | "build" | "verify" | "preview";
  command: string[];
  status: "queued" | "running" | "stopping" | "stopped" | "completed" | "failed" | "unavailable";
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  result: ExecutionResult | null;
};

export type PreviewState = {
  id: string;
  projectId: string;
  status: "starting" | "ready" | "failed" | "stopped";
  mode: "static" | "server";
  jobId: string | null;
  url: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ExecutionEvent = {
  id?: string;
  type: string;
  timestamp: string;
  projectId?: string;
  payload?: {
    job?: ExecutionJob;
    preview?: PreviewState;
    jobs?: ExecutionJob[];
    stream?: "stdout" | "stderr";
    data?: string;
    runId?: string;
    status?: string;
    round?: number;
    verified?: boolean;
    summary?: string;
    simulated?: boolean;
    step?: { kind: string; title: string; status: string };
    error?: string;
  };
};

export type RepairProposal = {
  summary: string;
  files: Array<{ name: string; type: string; path: string; content: string }>;
  decisions: Array<{ key: string; decision: string; rationale?: string }>;
  basedOnJobId: string;
  provider: string;
  model: string;
  simulated: boolean;
  verified: false;
  role?: string;
};

export type RepairRound = {
  round: number;
  appliedFiles: Array<{ path: string; version: number }>;
  proposal: { summary: string; provider: string; model: string; simulated: boolean } | null;
  jobId: string;
  exitCode: number | null;
  status: string;
  stdout?: string;
  stderr?: string;
};

export type RepairVerification = {
  verified: boolean;
  finalStatus: string;
  provider: string | null;
  simulated: boolean | null;
  rounds: RepairRound[];
};

export type PipelineStep = {
  kind: "generate" | "materialize" | "install" | "test" | "build" | "repair";
  title: string;
  status: "running" | "completed" | "failed" | "skipped";
  startedAt: string;
  finishedAt?: string | null;
  jobId?: string | null;
  verified?: boolean | null;
  repairRounds?: number;
  detail?: Record<string, unknown>;
  error?: string | null;
};

export type PipelineRun = {
  id: string;
  projectId: string;
  status: "running" | "completed" | "failed";
  steps: PipelineStep[];
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  verified: boolean | null;
};

export type ProjectContext = {
  project: {
    id: string;
    name: string;
    description?: string;
    keyFeatures?: string[];
    techStack?: string[];
  };
  files: Array<{ path: string; bytes: number; version: number; lastEditedBy: string | null }>;
  fileCount: number;
  totalBytes: number;
  packageJson: {
    valid: boolean;
    name: string | null;
    scripts: Record<string, string>;
    dependencies: string[];
    devDependencies: string[];
    error?: string;
  } | null;
  recentExecutions: Array<{
    id: string;
    kind: string;
    command: string;
    status: string;
    exitCode: number | null;
    createdAt: string;
  }>;
  repairHistory: Array<{
    createdAt: string;
    summary: string;
    verified: boolean;
    rounds: number;
    provider: string | null;
    simulated: boolean | null;
    command: string;
  }>;
  pipelineRuns: Array<{
    id: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    error: string | null;
    steps: Array<{ kind: string; status: string; verified: boolean | null }>;
  }>;
  promptDigest: string;
};

export function resolveApiUrl(path: string) {
  return `${getBaseUrl()}${path}`;
}

export async function listWorkspaceFiles(projectId: string, token: string) {
  return apiRequest<{ files: WorkspaceFile[]; execution: ExecutionStatus }>(
    `/api/v1/projects/${projectId}/files`,
    { headers: authHeaders(token) },
  );
}

export async function readWorkspaceFile(projectId: string, filePath: string, token: string) {
  return apiRequest<{ file: WorkspaceFile & { content: string; createdBy?: string } }>(
    `/api/v1/projects/${projectId}/files?path=${encodeURIComponent(filePath)}`,
    { headers: authHeaders(token) },
  );
}

export async function saveWorkspaceFile(
  projectId: string,
  filePath: string,
  content: string,
  token: string,
  expectedVersion?: number,
) {
  return apiRequest<{ file: WorkspaceFile & { content: string } }>(
    `/api/v1/projects/${projectId}/files`,
    {
      method: "PUT",
      headers: authHeaders(token),
      body: JSON.stringify({
        path: filePath,
        content,
        ...(expectedVersion === undefined ? {} : { expectedVersion }),
      }),
    },
  );
}

export async function deleteWorkspaceFile(projectId: string, filePath: string, token: string) {
  return apiRequest<{ deleted: true }>(
    `/api/v1/projects/${projectId}/files?path=${encodeURIComponent(filePath)}`,
    { method: "DELETE", headers: authHeaders(token) },
  );
}

export async function executeWorkspaceCommand(projectId: string, command: string, token: string) {
  return apiRequest<{ job: ExecutionJob }>(`/api/v1/projects/${projectId}/execute`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ command }),
  });
}

export async function runWorkspaceTests(projectId: string, token: string) {
  return apiRequest<{ job: ExecutionJob }>(`/api/v1/projects/${projectId}/tests`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

export async function listExecutionJobs(projectId: string, token: string) {
  return apiRequest<{
    jobs: ExecutionJob[];
    preview: PreviewState | null;
    execution: ExecutionStatus;
  }>(`/api/v1/projects/${projectId}/executions`, { headers: authHeaders(token) });
}

export async function stopExecutionJob(projectId: string, jobId: string, token: string) {
  return apiRequest<{ job: ExecutionJob }>(
    `/api/v1/projects/${projectId}/executions/${jobId}/stop`,
    {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({}),
    },
  );
}

export async function installWorkspaceDependencies(projectId: string, token: string) {
  return apiRequest<{ job: ExecutionJob; network: string }>(
    `/api/v1/projects/${projectId}/install`,
    {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({}),
    },
  );
}

export async function buildWorkspaceApplication(
  projectId: string,
  token: string,
  command?: string,
) {
  return apiRequest<{ job: ExecutionJob }>(`/api/v1/projects/${projectId}/build`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(command ? { command } : {}),
  });
}

export async function getWorkspacePreview(projectId: string, token: string) {
  return apiRequest<{ preview: PreviewState | null }>(
    `/api/v1/projects/${projectId}/preview/status`,
    {
      headers: authHeaders(token),
    },
  );
}

export async function startWorkspacePreview(projectId: string, token: string, command?: string) {
  return apiRequest<{ preview: PreviewState }>(`/api/v1/projects/${projectId}/preview/start`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(command ? { command } : {}),
  });
}

export async function stopWorkspacePreview(projectId: string, token: string) {
  return apiRequest<{ preview: PreviewState }>(`/api/v1/projects/${projectId}/preview/stop`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

export async function proposeWorkspaceRepair(
  projectId: string,
  jobId: string,
  filePath: string | null,
  token: string,
) {
  return apiRequest<RepairProposal>(`/api/v1/projects/${projectId}/repair`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ jobId, filePath }),
  });
}

export async function verifyWorkspaceRepair(
  projectId: string,
  files: Array<{ path: string; content: string }>,
  command: string[],
  token: string,
  maxRounds = 2,
) {
  return apiRequest<RepairVerification>(`/api/v1/projects/${projectId}/repair/verify`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ files, command, maxRounds }),
  });
}

export async function getProjectContext(projectId: string, token: string) {
  return apiRequest<ProjectContext>(`/api/v1/projects/${projectId}/context`, {
    headers: authHeaders(token),
  });
}

export async function startAutonomousPipeline(
  projectId: string,
  token: string,
  options: {
    regenerate?: boolean;
    install?: boolean;
    test?: boolean;
    build?: boolean;
    repairRounds?: number;
  } = {},
) {
  return apiRequest<{ run: PipelineRun }>(`/api/v1/projects/${projectId}/pipeline/run`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(options),
  });
}

export async function listAutonomousPipelineRuns(projectId: string, token: string) {
  return apiRequest<{ runs: PipelineRun[] }>(`/api/v1/projects/${projectId}/pipeline/runs`, {
    headers: authHeaders(token),
  });
}

export function subscribeToExecutionEvents(
  projectId: string,
  token: string,
  handlers: { onEvent: (event: ExecutionEvent) => void; onStatus?: (connected: boolean) => void },
) {
  // Same cookie/bearer split as subscribeToProjectEvents above.
  const url = COOKIE_SESSIONS
    ? `${getBaseUrl()}/api/v1/projects/${projectId}/executions/stream`
    : `${getBaseUrl()}/api/v1/projects/${projectId}/executions/stream?token=${encodeURIComponent(token)}`;
  const source = new EventSource(url, COOKIE_SESSIONS ? { withCredentials: true } : undefined);
  source.onopen = () => handlers.onStatus?.(true);
  source.onerror = () => handlers.onStatus?.(false);
  source.onmessage = (message) => {
    try {
      handlers.onEvent(JSON.parse(message.data) as ExecutionEvent);
    } catch {
      // Ignore malformed frames; the next snapshot will restore state.
    }
  };
  return () => source.close();
}
