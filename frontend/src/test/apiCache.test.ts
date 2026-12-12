import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api, getApiUrl } from "@/lib/api";

describe("api cache policy", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    sessionStorage.setItem("token", "admin-test-token");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("passes cache: 'no-store' on api.get() requests while preserving auth headers", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ invoices: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const data = await api.get("/admin/invoices/user/185");
    expect(data).toEqual({ invoices: [] });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(getApiUrl("/admin/invoices/user/185"));
    expect(init.method).toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.headers).toEqual(
      expect.objectContaining({
        "Content-Type": "application/json",
        Authorization: "Bearer admin-test-token",
      })
    );
  });

  it("serializes query params on api.get(endpoint, params)", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ invoices: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await api.get("/admin/invoices", { export: "1", source: "MANUAL", empty: "" });
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(getApiUrl("/admin/invoices?export=1&source=MANUAL"));
  });

  it("passes cache: 'no-store' on mutating api helpers as well", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await api.post("/admin/users/185/impersonate", {});
    await api.put("/admin/invoices/78", { status: "PAID" });
    await api.patch("/admin/invoices/78", { status: "PAID" });
    await api.delete("/admin/invoices/78");

    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const call of fetchMock.mock.calls) {
      const [, init] = call as unknown as [string, RequestInit];
      expect(init.cache).toBe("no-store");
    }
  });
});
