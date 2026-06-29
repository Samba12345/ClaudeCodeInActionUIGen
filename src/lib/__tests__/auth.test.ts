// @vitest-environment node
import { describe, test, expect, vi, beforeEach } from "vitest";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockCookieStore = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(() => Promise.resolve(mockCookieStore)),
}));

import {
  createSession,
  getSession,
  deleteSession,
  verifySession,
} from "@/lib/auth";

const JWT_SECRET = new TextEncoder().encode("development-secret-key");

async function makeToken(
  payload: object,
  opts: { expired?: boolean } = {}
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(opts.expired ? "0s" : "7d")
    .setIssuedAt()
    .sign(JWT_SECRET);
}

function makeRequest(token?: string): NextRequest {
  const req = new NextRequest("http://localhost/api/test");
  if (token) {
    req.cookies.set("auth-token", token);
  }
  return req;
}

describe("createSession", () => {
  beforeEach(() => vi.clearAllMocks());

  test("sets an httpOnly cookie with a signed JWT", async () => {
    await createSession("user-1", "user@example.com");

    expect(mockCookieStore.set).toHaveBeenCalledOnce();
    const [name, _token, options] = mockCookieStore.set.mock.calls[0];
    expect(name).toBe("auth-token");
    expect(options.httpOnly).toBe(true);
    expect(options.path).toBe("/");
    expect(options.sameSite).toBe("lax");
    expect(options.expires).toBeInstanceOf(Date);
  });

  test("cookie expires approximately 7 days from now", async () => {
    const before = Date.now();
    await createSession("user-1", "user@example.com");
    const after = Date.now();

    const expires: Date = mockCookieStore.set.mock.calls[0][2].expires;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    expect(expires.getTime()).toBeGreaterThanOrEqual(before + sevenDaysMs - 1000);
    expect(expires.getTime()).toBeLessThanOrEqual(after + sevenDaysMs + 1000);
  });

  test("JWT contains userId and email", async () => {
    await createSession("user-42", "test@test.com");

    const token = mockCookieStore.set.mock.calls[0][1];
    const { jwtVerify } = await import("jose");
    const { payload } = await jwtVerify(token, JWT_SECRET);

    expect(payload.userId).toBe("user-42");
    expect(payload.email).toBe("test@test.com");
  });

  test("JWT payload expiresAt matches the cookie expires date", async () => {
    await createSession("user-1", "user@example.com");

    const token = mockCookieStore.set.mock.calls[0][1];
    const cookieExpires: Date = mockCookieStore.set.mock.calls[0][2].expires;

    const { jwtVerify } = await import("jose");
    const { payload } = await jwtVerify(token, JWT_SECRET);
    const payloadExpiresAt = new Date(payload.expiresAt as string);

    expect(Math.abs(payloadExpiresAt.getTime() - cookieExpires.getTime())).toBeLessThan(1000);
  });

  test("JWT is signed with HS256", async () => {
    await createSession("user-1", "user@example.com");

    const token: string = mockCookieStore.set.mock.calls[0][1];
    const header = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString());

    expect(header.alg).toBe("HS256");
  });

  test("secure flag is false outside production", async () => {
    await createSession("user-1", "user@example.com");

    const options = mockCookieStore.set.mock.calls[0][2];
    expect(options.secure).toBe(false);
  });

  test("produces a valid three-part JWT string", async () => {
    await createSession("user-1", "user@example.com");

    const token: string = mockCookieStore.set.mock.calls[0][1];
    const parts = token.split(".");

    expect(parts).toHaveLength(3);
    parts.forEach((part) => expect(part.length).toBeGreaterThan(0));
  });
});

describe("getSession", () => {
  beforeEach(() => vi.clearAllMocks());

  test("returns null when no cookie is present", async () => {
    mockCookieStore.get.mockReturnValue(undefined);
    expect(await getSession()).toBeNull();
  });

  test("returns session payload for a valid token", async () => {
    const token = await makeToken({ userId: "user-1", email: "a@b.com" });
    mockCookieStore.get.mockReturnValue({ value: token });

    const session = await getSession();

    expect(session).not.toBeNull();
    expect(session?.userId).toBe("user-1");
    expect(session?.email).toBe("a@b.com");
  });

  test("returns null for an expired token", async () => {
    const token = await makeToken(
      { userId: "user-1", email: "a@b.com" },
      { expired: true }
    );
    // small delay so the token is definitely expired
    await new Promise((r) => setTimeout(r, 10));
    mockCookieStore.get.mockReturnValue({ value: token });

    expect(await getSession()).toBeNull();
  });

  test("returns null for a tampered token", async () => {
    mockCookieStore.get.mockReturnValue({ value: "not.a.valid.jwt" });
    expect(await getSession()).toBeNull();
  });

  test("returns all three session fields", async () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const token = await makeToken({ userId: "u1", email: "a@b.com", expiresAt });
    mockCookieStore.get.mockReturnValue({ value: token });

    const session = await getSession();

    expect(session?.userId).toBe("u1");
    expect(session?.email).toBe("a@b.com");
    expect(session?.expiresAt).toBeDefined();
  });

  test("returns null for a token signed with the wrong secret", async () => {
    const wrongSecret = new TextEncoder().encode("wrong-secret");
    const token = await new SignJWT({ userId: "u1", email: "a@b.com" })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .setIssuedAt()
      .sign(wrongSecret);
    mockCookieStore.get.mockReturnValue({ value: token });

    expect(await getSession()).toBeNull();
  });

  test("returns null when cookie value is an empty string", async () => {
    mockCookieStore.get.mockReturnValue({ value: "" });
    expect(await getSession()).toBeNull();
  });
});

describe("deleteSession", () => {
  beforeEach(() => vi.clearAllMocks());

  test("deletes the auth-token cookie", async () => {
    await deleteSession();
    expect(mockCookieStore.delete).toHaveBeenCalledWith("auth-token");
  });
});

describe("verifySession", () => {
  test("returns null when no cookie is present on the request", async () => {
    const req = makeRequest();
    expect(await verifySession(req)).toBeNull();
  });

  test("returns session payload for a valid token", async () => {
    const token = await makeToken({ userId: "user-99", email: "x@y.com" });
    const req = makeRequest(token);

    const session = await verifySession(req);

    expect(session).not.toBeNull();
    expect(session?.userId).toBe("user-99");
    expect(session?.email).toBe("x@y.com");
  });

  test("returns null for an expired token", async () => {
    const token = await makeToken(
      { userId: "user-99", email: "x@y.com" },
      { expired: true }
    );
    await new Promise((r) => setTimeout(r, 10));
    const req = makeRequest(token);

    expect(await verifySession(req)).toBeNull();
  });

  test("returns null for a tampered token", async () => {
    const req = makeRequest("bad.token.value");
    expect(await verifySession(req)).toBeNull();
  });
});
