import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import http2 from "node:http2";

// Native push for the Capacitor shells: APNs for iOS, FCM HTTP v1 for Android.
// Both use only Node built-ins. Each platform is off until its env vars are set.
//
// iOS:     APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY (the .p8 contents, PEM or base64),
//          APNS_BUNDLE_ID (default tech.npts.esperanza)
// Android: FCM_SERVICE_ACCOUNT_JSON (Firebase service account JSON, raw or base64)

export type NativePayload = { title: string; body: string; url?: string; tag?: string };
export type NativeResult = "sent" | "gone" | "failed";

function read_secret(value: string | undefined): string | undefined {
    if (!value) return undefined;
    const trimmed = value.trim();
    // A PEM pasted into a single-line env var often has literal "\n" sequences.
    if (trimmed.startsWith("-----BEGIN")) return trimmed.replace(/\\n/g, "\n");
    if (trimmed.startsWith("{")) return trimmed;
    return Buffer.from(trimmed, "base64").toString("utf8");
}

const b64url = (input: string | Buffer) => Buffer.from(input).toString("base64url");

function signed_jwt(header: object, claims: object, key: KeyObject, alg: "ES256" | "RS256") {
    const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
    const signature =
        alg === "ES256"
            ? sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" })
            : sign("sha256", Buffer.from(unsigned), key);
    return `${unsigned}.${b64url(signature)}`;
}

// ---------- APNs ----------

const apns_key_pem = read_secret(process.env.APNS_KEY);
const apns_key_id = process.env.APNS_KEY_ID;
const apns_team_id = process.env.APNS_TEAM_ID;
const apns_bundle_id = process.env.APNS_BUNDLE_ID ?? "tech.npts.esperanza";

export const apns_enabled = Boolean(apns_key_pem && apns_key_id && apns_team_id);

const APNS_HOSTS = {
    production: "https://api.push.apple.com",
    sandbox: "https://api.sandbox.push.apple.com",
} as const;

let apns_jwt: { token: string; issued: number } | null = null;

function apns_auth_token() {
    const now = Math.floor(Date.now() / 1000);
    // Apple rejects tokens older than an hour and throttles ones refreshed more than every 20 min.
    if (apns_jwt && now - apns_jwt.issued < 40 * 60) return apns_jwt.token;
    const key = createPrivateKey(apns_key_pem!);
    const token = signed_jwt({ alg: "ES256", kid: apns_key_id }, { iss: apns_team_id, iat: now }, key, "ES256");
    apns_jwt = { token, issued: now };
    return token;
}

const apns_sessions = new Map<string, http2.ClientHttp2Session>();

function apns_session(host: string) {
    const existing = apns_sessions.get(host);
    if (existing && !existing.closed && !existing.destroyed) return existing;
    const session = http2.connect(host);
    session.on("error", () => apns_sessions.delete(host));
    session.on("close", () => apns_sessions.delete(host));
    // Reuse the connection across a reminder batch, then let it go.
    session.setTimeout(60_000, () => session.close());
    apns_sessions.set(host, session);
    return session;
}

function apns_post(host: string, device_token: string, payload: NativePayload) {
    const body = JSON.stringify({
        aps: {
            alert: { title: payload.title, body: payload.body },
            sound: "default",
            ...(payload.tag ? { "thread-id": payload.tag } : {}),
        },
        ...(payload.url ? { url: payload.url } : {}),
    });

    return new Promise<{ status: number; reason?: string }>((resolve, reject) => {
        const req = apns_session(host).request({
            ":method": "POST",
            ":path": `/3/device/${device_token}`,
            authorization: `bearer ${apns_auth_token()}`,
            "apns-topic": apns_bundle_id,
            "apns-push-type": "alert",
            "apns-priority": "10",
            ...(payload.tag ? { "apns-collapse-id": payload.tag.slice(0, 64) } : {}),
        });
        let status = 0;
        let data = "";
        req.setEncoding("utf8");
        req.on("response", (headers) => (status = Number(headers[":status"])));
        req.on("data", (chunk) => (data += chunk));
        req.on("end", () => {
            let reason: string | undefined;
            try {
                reason = data ? (JSON.parse(data) as { reason?: string }).reason : undefined;
            } catch {
                reason = data;
            }
            resolve({ status, reason });
        });
        req.on("error", reject);
        req.setTimeout(10_000, () => req.close(http2.constants.NGHTTP2_CANCEL));
        req.end(body);
    });
}

async function send_apns(device_token: string, payload: NativePayload): Promise<NativeResult> {
    if (!apns_enabled) return "failed";
    // Store and TestFlight builds get production tokens; Xcode debug builds get sandbox
    // tokens. A token sent to the wrong host comes back as BadDeviceToken.
    let res = await apns_post(APNS_HOSTS.production, device_token, payload);
    if (res.status === 400 && res.reason === "BadDeviceToken") {
        res = await apns_post(APNS_HOSTS.sandbox, device_token, payload);
    }
    if (res.status === 200) return "sent";
    if (res.status === 410 || res.reason === "BadDeviceToken" || res.reason === "Unregistered") return "gone";
    console.error("APNs send failed:", res.status, res.reason);
    return "failed";
}

// ---------- FCM ----------

type ServiceAccount = { project_id: string; client_email: string; private_key: string; token_uri?: string };

function parse_service_account(): ServiceAccount | null {
    const raw = read_secret(process.env.FCM_SERVICE_ACCOUNT_JSON);
    if (!raw) return null;
    try {
        return JSON.parse(raw) as ServiceAccount;
    } catch {
        console.error("FCM_SERVICE_ACCOUNT_JSON is not valid JSON; Android push is off");
        return null;
    }
}

const fcm_account = parse_service_account();
export const fcm_enabled = Boolean(fcm_account);

let fcm_access: { token: string; expires: number } | null = null;

async function fcm_access_token() {
    const now = Math.floor(Date.now() / 1000);
    if (fcm_access && fcm_access.expires - 60 > now) return fcm_access.token;
    const token_uri = fcm_account!.token_uri ?? "https://oauth2.googleapis.com/token";
    const assertion = signed_jwt(
        { alg: "RS256", typ: "JWT" },
        {
            iss: fcm_account!.client_email,
            scope: "https://www.googleapis.com/auth/firebase.messaging",
            aud: token_uri,
            iat: now,
            exp: now + 3600,
        },
        createPrivateKey(fcm_account!.private_key),
        "RS256",
    );
    const res = await fetch(token_uri, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    });
    if (!res.ok) throw new Error(`FCM token exchange failed: ${res.status} ${await res.text()}`);
    const json = (await res.json()) as { access_token: string; expires_in: number };
    fcm_access = { token: json.access_token, expires: now + json.expires_in };
    return json.access_token;
}

async function send_fcm(device_token: string, payload: NativePayload): Promise<NativeResult> {
    if (!fcm_account) return "failed";
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${fcm_account.project_id}/messages:send`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${await fcm_access_token()}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            message: {
                token: device_token,
                notification: { title: payload.title, body: payload.body },
                data: payload.url ? { url: payload.url } : undefined,
                android: {
                    priority: "high",
                    // Channel is created by the app (NativeMobileBridge); icon and colour
                    // come from the manifest defaults.
                    notification: {
                        channel_id: "event_reminders",
                        ...(payload.tag ? { tag: payload.tag } : {}),
                    },
                },
            },
        }),
    });
    if (res.ok) return "sent";
    const text = await res.text();
    // UNREGISTERED: app uninstalled or token rotated. INVALID_ARGUMENT here is almost always a bad token.
    if (res.status === 404 || text.includes("UNREGISTERED") || (res.status === 400 && text.includes("registration token"))) {
        return "gone";
    }
    console.error("FCM send failed:", res.status, text);
    return "failed";
}

// ---------- dispatch ----------

export const native_push_enabled = apns_enabled || fcm_enabled;

export async function send_native(platform: string, device_token: string, payload: NativePayload): Promise<NativeResult> {
    try {
        if (platform === "ios") return await send_apns(device_token, payload);
        if (platform === "android") return await send_fcm(device_token, payload);
        return "failed";
    } catch (error) {
        console.error(`native push (${platform}) error:`, error);
        return "failed";
    }
}
