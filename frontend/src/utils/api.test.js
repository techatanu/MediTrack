import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import api, { getErrorMessage, refreshSession, setUnauthorizedHandler } from "./api";
import { getToken, setToken } from "./session";
import * as reports from "../services/reportsService";
import * as auth from "../services/authService";

// Fake transport: records each request and answers with the queued response.
let requests;
let respond;
beforeEach(() => {
  requests = [];
  setToken("tok-123");
  respond = () => ({ status: 200, data: { data: {} } });
  api.defaults.adapter = async (config) => {
    requests.push(config);
    const { status, data } = respond(config);
    const response = { status, data, headers: {}, config, statusText: "" };
    if (status >= 400) {
      const err = new Error(`Request failed with status code ${status}`);
      Object.assign(err, { response, config, isAxiosError: true });
      throw err;
    }
    return response;
  };
});
afterEach(() => setUnauthorizedHandler(null));

describe("api client", () => {
  test("attaches the bearer token", async () => {
    await api.get("/reports");
    expect(requests[0].headers.Authorization).toBe("Bearer tok-123");
  });

  test("calls the unauthorized handler on a 401 from a protected endpoint", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond = () => ({ status: 401, data: { error: { message: "Session expired" } } });

    await expect(api.get("/reports")).rejects.toThrow();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  test.each(["/users/login", "/users/signup"])("does not log out on a 401 from %s", async (url) => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond = () => ({ status: 401, data: { error: { message: "Invalid email or password" } } });

    await expect(api.post(url, {})).rejects.toThrow();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  test("does not log out on other errors", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond = () => ({ status: 403, data: { error: { message: "Current password is incorrect" } } });

    await expect(api.put("/users/profile/password", {})).rejects.toThrow();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("expired access token", () => {
  const unauthorized = { status: 401, data: { error: { message: "Invalid or expired token" } } };
  const refreshed = { status: 200, data: { data: { token: "fresh", user: { firstName: "Ada" } } } };
  // Answers like the backend: only "fresh" is accepted.
  const backend = (refreshResponse) => (config) => {
    if (config.url === "/users/refresh") return refreshResponse;
    return config.headers.Authorization === "Bearer fresh"
      ? { status: 200, data: { data: "ok" } }
      : unauthorized;
  };
  const refreshCalls = () => requests.filter((r) => r.url === "/users/refresh").length;

  test("is renewed and the request retried without the user noticing", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond = backend(refreshed);

    const res = await api.get("/reports");
    expect(res.data.data).toBe("ok");
    expect(getToken()).toBe("fresh");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  test("is renewed once when several requests fail together", async () => {
    respond = backend(refreshed);
    await Promise.all([api.get("/reports"), api.get("/doctors"), api.get("/users/profile")]);
    expect(refreshCalls()).toBe(1);
  });

  test("retries a file upload with its form data intact", async () => {
    respond = backend(refreshed);
    const file = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    await reports.createReportWithFile({ title: "CBC", category: "Lab", reportDate: "2024-01-01", file });
    expect(requests.at(-1).data.get("title")).toBe("CBC");
    expect(requests.at(-1).data.get("image")).toBeInstanceOf(Blob);
  });

  test("retries only once if the new token is rejected too", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond = (config) => (config.url === "/users/refresh" ? refreshed : unauthorized);

    await expect(api.get("/reports")).rejects.toThrow();
    expect(refreshCalls()).toBe(1);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  test("does not log out when the refresh fails because the server is down", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond = backend({ status: 503, data: "" });

    await expect(api.get("/reports")).rejects.toMatchObject({ response: { status: 503 } });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  test("refreshSession shares one request between callers", async () => {
    respond = backend(refreshed);
    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
    expect(a).toEqual(b);
    expect(refreshCalls()).toBe(1);
  });
});

describe("getErrorMessage", () => {
  const httpError = (data) => ({ response: { status: 400, data } });

  test("prefers the first field-level validation message", () => {
    const err = httpError({ error: { message: "Validation failed", details: [{ field: "body.password", message: "Password must be at least 8 characters" }] } });
    expect(getErrorMessage(err)).toBe("Password must be at least 8 characters");
  });

  test("falls back to the error message, then the fallback", () => {
    expect(getErrorMessage(httpError({ error: { message: "Doctor not found" } }))).toBe("Doctor not found");
    expect(getErrorMessage(httpError("<html>"), "Upload failed")).toBe("Upload failed");
  });

  test("reports network failures distinctly", () => {
    expect(getErrorMessage(new Error("Network Error"))).toMatch(/network error/i);
  });
});

describe("services", () => {
  test("login unwraps { user, token }", async () => {
    respond = () => ({ status: 200, data: { data: { user: { firstName: "Ada" }, token: "t" } } });
    await expect(auth.login("a@b.co", "pw")).resolves.toEqual({ user: { firstName: "Ada" }, token: "t" });
    expect(requests[0]).toMatchObject({ method: "post", url: "/users/login" });
  });

  test("listReports passes params and returns reports with pagination", async () => {
    respond = () => ({ status: 200, data: { data: [{ _id: "1" }], pagination: { total: 1 } } });
    const result = await reports.listReports({ limit: 50, search: "cbc" });
    expect(requests[0].params).toEqual({ limit: 50, search: "cbc" });
    expect(result).toEqual({ reports: [{ _id: "1" }], pagination: { total: 1 } });
  });

  test("createReportWithFile sends multipart form data, not JSON", async () => {
    respond = () => ({ status: 201, data: { data: { _id: "r1" } } });
    const file = new Blob(["%PDF-1.4"], { type: "application/pdf" });

    await reports.createReportWithFile({ title: "CBC", category: "Lab", reportDate: "2024-01-01", doctor: "", file });

    const sent = requests[0].data;
    expect(sent).toBeInstanceOf(FormData);
    expect(sent.get("title")).toBe("CBC");
    expect(sent.get("image")).toBeInstanceOf(Blob);
    expect(sent.has("doctor")).toBe(false);
    expect(String(requests[0].headers["Content-Type"] ?? "")).not.toMatch(/json/);
  });
});

test("a request that fails after logging out neither signs back in nor moves the user", async () => {
  const onUnauthorized = vi.fn();
  setUnauthorizedHandler(onUnauthorized);
  respond = () => {
    setToken(null); // the user logs out while the request is on its way
    return { status: 401, data: {} };
  };
  await expect(api.get("/reports")).rejects.toThrow();
  expect(requests.map((r) => r.url)).toEqual(["/reports"]); // no attempt to refresh
  expect(onUnauthorized).not.toHaveBeenCalled();
});
