/**
 * API utility for making authenticated requests to the backend server.
 */

const GWS_PASSPHRASE_KEY = "wmd_gws_passphrase";

export const getGwsPassphrase = (): string => {
    try {
        return sessionStorage.getItem(GWS_PASSPHRASE_KEY) || "";
    } catch {
        return "";
    }
};

export const setGwsPassphrase = (passphrase: string): void => {
    try {
        if (passphrase) {
            sessionStorage.setItem(GWS_PASSPHRASE_KEY, passphrase);
        } else {
            sessionStorage.removeItem(GWS_PASSPHRASE_KEY);
        }
    } catch {
        // Ignore storage restrictions
    }
};

export const clearGwsPassphrase = (): void => {
    try {
        sessionStorage.removeItem(GWS_PASSPHRASE_KEY);
    } catch {
        // Ignore storage restrictions
    }
};

export const getAuthToken = (): string => {
    try {
        return sessionStorage.getItem("token") || localStorage.getItem("token") || "";
    } catch {
        return "";
    }
};

const getHeaders = (endpoint: string) => {
    // User token is in localStorage; admin token is in sessionStorage
    // Checking sessionStorage first ensures Admin tokens override old User tokens
    const token = getAuthToken();
    const gwsPassphrase = endpoint.startsWith("/admin") ? getGwsPassphrase() : "";
    return {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(gwsPassphrase ? { "X-GWS-Passphrase": gwsPassphrase } : {}),
    };
};

// Calculate API base URL
let BASE_API_URL = import.meta.env.VITE_API_URL || "";
if (!import.meta.env.DEV && (BASE_API_URL.includes("localhost") || BASE_API_URL.includes("192.168") || BASE_API_URL.includes("127.0.0.1"))) {
    BASE_API_URL = "";
}

export const getApiUrl = (endpoint: string) => {
    if (BASE_API_URL) {
        return `${BASE_API_URL}/api${endpoint}`;
    }
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    // Backend was moved to /backend/ so we route API calls to its public/ entrypoint
    // The PHP router automatically strips prefixes to match /api/...
    return `${base}/backend/public/api${endpoint}`;
};

const handleResponse = async (res: Response) => {
    if (res.status === 204) return null;

    let data;
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
        data = await res.json();
    } else {
        const text = await res.text();
        if (!res.ok) {
            throw new Error(`Server returned ${res.status} ${res.statusText} (Non-JSON). Is the backend running?`);
        }
        return text;
    }

    if (!res.ok) {
        throw new Error(data?.error || `Request failed with status ${res.status}`);
    }

    return data;
};

export const api = {
    async get(endpoint: string, params?: Record<string, any>) {
        let finalEndpoint = endpoint;
        if (params && typeof params === "object") {
            const qs = new URLSearchParams();
            for (const [k, v] of Object.entries(params)) {
                if (v !== undefined && v !== null && v !== "") {
                    qs.append(k, String(v));
                }
            }
            const queryString = qs.toString();
            if (queryString) {
                finalEndpoint += (finalEndpoint.includes("?") ? "&" : "?") + queryString;
            }
        }
        const res = await fetch(getApiUrl(finalEndpoint), {
            method: "GET",
            headers: getHeaders(endpoint),
            cache: "no-store",
        });
        return handleResponse(res);
    },

    async post(endpoint: string, data: any) {
        const res = await fetch(getApiUrl(endpoint), {
            method: "POST",
            headers: getHeaders(endpoint),
            cache: "no-store",
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    async put(endpoint: string, data: any) {
        const res = await fetch(getApiUrl(endpoint), {
            method: "PUT",
            headers: getHeaders(endpoint),
            cache: "no-store",
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    async delete(endpoint: string, optionsOrData?: any) {
        const hasBody = optionsOrData?.data !== undefined || (optionsOrData && typeof optionsOrData === "object" && !optionsOrData.headers);
        const bodyData = optionsOrData?.data !== undefined ? optionsOrData.data : optionsOrData;
        const res = await fetch(getApiUrl(endpoint), {
            method: "DELETE",
            headers: getHeaders(endpoint),
            cache: "no-store",
            ...(hasBody && bodyData !== undefined ? { body: JSON.stringify(bodyData) } : {}),
        });
        return handleResponse(res);
    },

    async patch(endpoint: string, data: any) {
        const res = await fetch(getApiUrl(endpoint), {
            method: "PATCH",
            headers: getHeaders(endpoint),
            cache: "no-store",
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    }
};
