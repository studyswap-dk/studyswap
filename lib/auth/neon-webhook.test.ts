import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { verifyNeonAuthWebhook } from "./neon-webhook";

const keyId = "test-key";
const eventId = "test-event";
const eventType = "user.before_create";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("verifyNeonAuthWebhook", () => {
  it("F1: verifies a signed, fresh webhook with matching event headers", async () => {
    const request = await createSignedRequest();

    await expect(verifyNeonAuthWebhook(request, requestBody)).resolves.toBe(true);
  });

  it("F1: rejects a payload changed after signing", async () => {
    const request = await createSignedRequest();

    await expect(
      verifyNeonAuthWebhook(
        request,
        requestBody.replace("202412345@post.au.dk", "202412346@post.au.dk"),
      ),
    ).resolves.toBe(false);
  });

  // Five minutes either way is allowed. A second inside and a second outside, so the
  // time the test itself takes cannot move a case across the limit.
  it.each([
    ["old", "inside", -1, true],
    ["old", "outside", 1, false],
    ["ahead", "inside", -1, true],
    ["ahead", "outside", 1, false],
  ] as const)(
    "F1: boundary: a timestamp five minutes %s, one second %s the limit, verifies: %s",
    async (direction, _side, secondsPastLimit, verifies) => {
      const offsetMs = 5 * 60 * 1000 + secondsPastLimit * 1000;
      const request = await createSignedRequest(
        Date.now() + (direction === "old" ? -offsetMs : offsetMs),
      );

      await expect(verifyNeonAuthWebhook(request, requestBody)).resolves.toBe(verifies);
    },
  );

  it.each([
    "x-neon-signature",
    "x-neon-signature-kid",
    "x-neon-timestamp",
    "x-neon-event-id",
    "x-neon-event-type",
  ])("F1: rejects a webhook without the header %s", async (name) => {
    const signed = await createSignedRequest();
    const headers = new Headers(signed.headers);
    headers.delete(name);

    await expect(
      verifyNeonAuthWebhook(new Request(signed, { headers }), requestBody),
    ).resolves.toBe(false);
  });

  it("F1: rejects a webhook signed with a key Neon does not publish", async () => {
    const request = await createSignedRequest();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ keys: [{ kty: "OKP", kid: "another-key" }] })),
    );

    await expect(verifyNeonAuthWebhook(request, requestBody)).resolves.toBe(false);
  });

  it("F1: throws when Neon's keys cannot be fetched, so the route answers 503", async () => {
    const request = await createSignedRequest();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 500 })));

    await expect(verifyNeonAuthWebhook(request, requestBody)).rejects.toThrow(
      "Neon Auth JWKS request failed with status 500.",
    );
  });

  it("F1: throws when NEON_AUTH_BASE_URL is missing, so the route answers 503", async () => {
    const request = await createSignedRequest();
    vi.stubEnv("NEON_AUTH_BASE_URL", "");

    await expect(verifyNeonAuthWebhook(request, requestBody)).rejects.toThrow(
      "NEON_AUTH_BASE_URL is required",
    );
  });
});

const requestBody = JSON.stringify({
  event_id: eventId,
  event_type: eventType,
  user: { email: "202412345@post.au.dk" },
});

async function createSignedRequest(timestampMs = Date.now()) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const jwk = publicKey.export({ format: "jwk" });
  const timestamp = String(timestampMs);
  const headerB64 = Buffer.from(JSON.stringify({ alg: "EdDSA", kid: keyId })).toString("base64url");
  const payloadB64 = Buffer.from(requestBody, "utf8").toString("base64url");
  const signedPayloadB64 = Buffer.from(`${timestamp}.${payloadB64}`, "utf8").toString("base64url");
  const signingInput = `${headerB64}.${signedPayloadB64}`;
  const signatureB64 = sign(null, Buffer.from(signingInput, "utf8"), privateKey).toString(
    "base64url",
  );

  vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test/app/auth");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        keys: [{ ...jwk, kid: keyId }],
      }),
    ),
  );

  return new Request("https://app.example.test/api/webhooks/neon-auth", {
    method: "POST",
    headers: {
      "x-neon-signature": `${headerB64}..${signatureB64}`,
      "x-neon-signature-kid": keyId,
      "x-neon-timestamp": timestamp,
      "x-neon-event-id": eventId,
      "x-neon-event-type": eventType,
    },
    body: requestBody,
  });
}
