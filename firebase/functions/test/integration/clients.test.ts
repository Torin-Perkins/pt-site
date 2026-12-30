/**
 * Coach-added clients and portal invites, against the Auth and Firestore
 * emulators (`npm run test:integration`).
 */
import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase-admin/firestore";

process.env.FUNCTIONS_EMULATOR = "true";
process.env.GCLOUD_PROJECT ??= "demo-toro";
process.env.APP_BASE_URL ??= "http://127.0.0.1:5173";

const { auth, db } = await import("../../src/lib/firebase.js");
const { createManagedClient, issueInvite, readInvite, acceptInviteToken, hashToken, inviteEmail } = await import("../../src/clients.js");

const coach = { uid: "coach-1", name: "Torin Perkins" };
const tokenOf = (url: string) => url.split("/invite/")[1];
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e: { code?: string }) => e.code);

describe("basic clients (no email)", () => {
  it("creates a client account with just a name", async () => {
    const uid = await createManagedClient({ name: "Pat Basic", phone: "360-555-0100" }, coach);
    const user = await auth.getUser(uid);
    expect(user.email).toBeUndefined();
    expect(user.customClaims?.role).toBe("client");
    const doc = (await db.doc(`users/${uid}`).get()).data()!;
    expect(doc).toMatchObject({ displayName: "Pat Basic", email: null, phone: "360-555-0100", managed: true, addedBy: "coach-1", role: "client" });
  });

  it("can't invite a client without an email, then can once one is added", async () => {
    const uid = await createManagedClient({ name: "Later Email" }, coach);
    expect(await code(issueInvite(uid, coach))).toBe("invalid-argument");
    const inv = await issueInvite(uid, coach, "Later@Example.com");
    expect(inv.email).toBe("later@example.com");
    expect((await auth.getUser(uid)).email).toBe("later@example.com");
    expect(inv.url).toMatch(/^http:\/\/127\.0\.0\.1:5173\/portal\/invite\/[\w-]{20,}$/);
  });

  it("refuses an email that's already in use", async () => {
    await createManagedClient({ name: "Taken", email: "taken@example.com" }, coach);
    expect(await code(createManagedClient({ name: "Dup", email: "TAKEN@example.com" }, coach))).toBe("already-exists");
  });
});

describe("invites", () => {
  it("lets the client set a password once, and stores only a hash", async () => {
    const uid = await createManagedClient({ name: "Ivy Invite", email: "ivy@example.com" }, coach);
    const inv = await issueInvite(uid, coach);
    const token = tokenOf(inv.url);
    expect((await db.doc(`invites/${token}`).get()).exists).toBe(false);
    expect((await db.doc(`invites/${hashToken(token)}`).get()).data()).toMatchObject({ uid, email: "ivy@example.com", usedAt: null });

    expect(await readInvite(token)).toEqual({ status: "ok", email: "ivy@example.com", name: "Ivy Invite" });
    expect(await acceptInviteToken(token, "a-good-password")).toBe("ivy@example.com");
    expect(await readInvite(token)).toMatchObject({ status: "used" });
    expect(await code(acceptInviteToken(token, "another-password"))).toBe("failed-precondition");

    const user = await auth.getUser(uid);
    expect(user.emailVerified).toBe(true);
    const doc = (await db.doc(`users/${uid}`).get()).data()!;
    expect(doc.managed).toBe(false);
    expect(doc.invite.acceptedAt).toBeInstanceOf(Timestamp);
    expect(doc.invite.email).toBe("ivy@example.com");

    // Signed up now: no more invites.
    expect(await code(issueInvite(uid, coach))).toBe("failed-precondition");
  });

  it("re-sending cancels the earlier link", async () => {
    const uid = await createManagedClient({ name: "Rae Resend", email: "rae@example.com" }, coach);
    const first = tokenOf((await issueInvite(uid, coach)).url);
    const second = tokenOf((await issueInvite(uid, coach)).url);
    expect(await readInvite(first)).toEqual({ status: "replaced" });
    expect(await code(acceptInviteToken(first, "a-good-password"))).toBe("failed-precondition");
    expect(await acceptInviteToken(second, "a-good-password")).toBe("rae@example.com");
  });

  it("rejects expired and made-up links", async () => {
    const uid = await createManagedClient({ name: "Eve Expired", email: "eve@example.com" }, coach);
    const token = tokenOf((await issueInvite(uid, coach)).url);
    await db.doc(`invites/${hashToken(token)}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    expect(await readInvite(token)).toEqual({ status: "expired" });
    expect(await code(acceptInviteToken(token, "a-good-password"))).toBe("deadline-exceeded");
    expect(await readInvite("not-a-real-token-at-all-xyz")).toEqual({ status: "invalid" });
  });

  it("writes a friendly email with the link", () => {
    const m = inviteEmail("ivy@example.com", "Ivy Invite", "Torin Perkins", "https://x.test/portal/invite/abc", new Date(Date.UTC(2027, 0, 13, 20)));
    expect(m.subject).toMatch(/invite/i);
    expect(m.text).toContain("Hi Ivy,");
    expect(m.text).toContain("Torin has set up");
    expect(m.text).toContain("January 13");
    expect(m.html).toContain('href="https://x.test/portal/invite/abc"');
  });
});
