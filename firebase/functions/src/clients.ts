/**
 * Clients a coach adds by hand, and email invites to the portal.
 *
 * - A coach can add a "basic" client with just a name. They get an account
 *   with no email or password (users/{uid}.managed = true), so the coach can
 *   keep their check-ins, plans, sessions and billing in one place.
 * - With an email, the coach can send an invite. The link opens
 *   /portal/invite/{token}, where the client chooses a password. Links last
 *   INVITE_DAYS; sending a new one cancels the old one.
 *
 * Only a SHA-256 hash of each token is stored (invites/{hash}), so someone who
 * can read the database can't use it to take over an account.
 */
import { createHash, randomBytes } from "node:crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { auth, db, COL } from "./lib/firebase.js";
import { parse, requireRole } from "./lib/auth.js";
import { applyRole } from "./users.js";
import { appBaseUrl, REGION, RESEND_API_KEY } from "./config.js";
import { button, esc, firstName, layout, para, send, transport } from "./notifications.js";

export const INVITE_DAYS = 14;
const INVITES = "invites";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const normalEmail = (email: string) => email.trim().toLowerCase();

async function emailTaken(email: string): Promise<boolean> {
  try {
    await auth.getUserByEmail(email);
    return true;
  } catch (err) {
    if ((err as { code?: string }).code === "auth/user-not-found") return false;
    throw err;
  }
}

/**
 * Accounts a coach added stay `managed` until the client accepts an invite;
 * everyone else signed up themselves, so already has a login.
 */
const hasLogin = (profile: FirebaseFirestore.DocumentSnapshot): boolean => profile.get("managed") !== true;

// ------------------------------------------------------------ add a client

export interface NewClient {
  name: string;
  email?: string;
  phone?: string;
}

/** Creates a client account a coach manages. No password: they can be invited later. */
export async function createManagedClient(input: NewClient, by: { uid: string }): Promise<string> {
  const email = input.email ? normalEmail(input.email) : undefined;
  if (email && (await emailTaken(email))) {
    throw new HttpsError("already-exists", "There's already an account with that email. Find them in your client list.");
  }
  const user = await auth.createUser({ displayName: input.name, ...(email ? { email } : {}) });
  await db.collection(COL.users).doc(user.uid).set(
    {
      displayName: input.name,
      email: email ?? null,
      ...(input.phone ? { phone: input.phone } : {}),
      managed: true,
      addedBy: by.uid,
      createdAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await applyRole(user.uid, "client");
  return user.uid;
}

// ------------------------------------------------------------ invites

export interface IssuedInvite {
  url: string;
  email: string;
  expiresAt: Date;
}

/**
 * Makes a new invite link for a client (cancelling any earlier one) and stores
 * the email on the account if it didn't have one.
 */
export async function issueInvite(clientId: string, by: { uid: string; name?: string }, emailIn?: string): Promise<IssuedInvite & { name: string }> {
  const ref = db.collection(COL.users).doc(clientId);
  const snap = await ref.get();
  if (!snap.exists || snap.get("role") !== "client" || snap.get("deleted")) {
    throw new HttpsError("not-found", "That client doesn't exist.");
  }
  const user = await auth.getUser(clientId);
  if (hasLogin(snap)) {
    throw new HttpsError("failed-precondition", "This client already has a portal login. They can use \"Forgot password\" on the sign-in page.");
  }
  let email = user.email ?? undefined;
  if (emailIn) {
    const wanted = normalEmail(emailIn);
    if (wanted !== email) {
      if (await emailTaken(wanted)) throw new HttpsError("already-exists", "Another account already uses that email.");
      await auth.updateUser(clientId, { email: wanted, emailVerified: false });
      email = wanted;
    }
  }
  if (!email) throw new HttpsError("invalid-argument", "Add the client's email address first.");

  const token = randomBytes(24).toString("base64url");
  const id = hashToken(token);
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 86_400_000);
  const batch = db.batch();
  batch.set(db.collection(INVITES).doc(id), {
    uid: clientId,
    email,
    createdBy: by.uid,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromDate(expiresAt),
    usedAt: null,
  });
  batch.set(
    ref,
    {
      email,
      invite: { id, email, sentAt: FieldValue.serverTimestamp(), sentBy: by.uid, expiresAt: Timestamp.fromDate(expiresAt), acceptedAt: null },
    },
    { merge: true },
  );
  await batch.commit();
  return { url: `${appBaseUrl()}/portal/invite/${token}`, email, expiresAt, name: snap.get("displayName") ?? "" };
}

export function inviteEmail(to: string, name: string, coachName: string | undefined, url: string, expiresAt: Date) {
  const hi = firstName(name) ? `Hi ${firstName(name)},` : "Hi,";
  const coach = coachName ? firstName(coachName) || coachName : "your coach";
  const until = expiresAt.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Los_Angeles" });
  return {
    to,
    subject: "Your Toro Fitness client portal invite",
    text: [
      hi,
      `${coach} has set up your Toro Fitness client portal. It's where you'll get your training and nutrition plans, send weekly check-ins, book sessions and see your progress.`,
      `Choose a password to get started (link works until ${until}):`,
      url,
      "Questions? Just reply to this email.",
    ].join("\n\n"),
    html: layout(
      "Welcome to Toro Fitness",
      [
        para(esc(hi)),
        para(`${esc(coach)} has set up your Toro Fitness client portal. It's where you'll get your training and nutrition plans, send weekly check-ins, book sessions and see your progress.`),
        para("Choose a password to get started. It takes about 10 minutes to finish setting up."),
        button(url, "Set up my account"),
        para(`<span style="font-size:13px;color:#5b6676">This link works until ${esc(until)}. If the button doesn't work, copy this into your browser:<br>${esc(url)}</span>`),
      ],
      "You're getting this because your coach invited you to the Toro Fitness client portal. Reply to reach your coach.",
    ),
  };
}

/** What the invite page shows before the client picks a password. */
export async function readInvite(token: string) {
  const snap = await db.collection(INVITES).doc(hashToken(token)).get();
  if (!snap.exists) return { status: "invalid" as const };
  const inv = snap.data()!;
  const user = await db.collection(COL.users).doc(inv.uid).get();
  if (inv.usedAt) return { status: "used" as const, email: inv.email as string };
  if (user.get("invite.id") !== snap.id) return { status: "replaced" as const };
  if ((inv.expiresAt as Timestamp).toMillis() < Date.now()) return { status: "expired" as const };
  return { status: "ok" as const, email: inv.email as string, name: (user.get("displayName") as string | null) ?? "" };
}

/** Sets the client's password from a valid invite. Returns the email to sign in with. */
export async function acceptInviteToken(token: string, password: string): Promise<string> {
  const id = hashToken(token);
  const ref = db.collection(INVITES).doc(id);
  const { uid, email } = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "This invite link isn't valid. Ask your coach for a new one.");
    const inv = snap.data()!;
    const userRef = db.collection(COL.users).doc(inv.uid);
    const user = await tx.get(userRef);
    if (inv.usedAt) throw new HttpsError("failed-precondition", "This invite has already been used. Sign in with your email and password.");
    if (user.get("invite.id") !== id) throw new HttpsError("failed-precondition", "There's a newer invite for this account. Use the link in the latest email.");
    if ((inv.expiresAt as Timestamp).toMillis() < Date.now()) throw new HttpsError("deadline-exceeded", "This invite has expired. Ask your coach to send a new one.");
    tx.update(ref, { usedAt: FieldValue.serverTimestamp() });
    tx.set(userRef, { managed: false, invite: { acceptedAt: FieldValue.serverTimestamp() } }, { merge: true });
    return { uid: inv.uid as string, email: inv.email as string };
  });
  await auth.updateUser(uid, { password, email, emailVerified: true });
  return email;
}

// ------------------------------------------------------------ callables

const NewClientInput = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
  sendInvite: z.boolean().optional(),
});

async function deliver(invite: IssuedInvite & { name: string }, coachName?: string): Promise<boolean> {
  try {
    await send(inviteEmail(invite.email, invite.name, coachName, invite.url, invite.expiresAt));
    return transport() === "resend";
  } catch (err) {
    logger.error("Invite email failed", { email: invite.email, err: (err as Error).message });
    return false;
  }
}

/** Staff: add a client. With an email and sendInvite, also emails a portal invite. */
export const createClient = onCall({ region: REGION, secrets: [RESEND_API_KEY] }, async (request) => {
  const c = requireRole(request, "trainer", "admin");
  const input = parse(NewClientInput, request.data);
  const uid = await createManagedClient(input, c);
  logger.info("Client added by coach", { uid, by: c.uid });
  if (!input.email || !input.sendInvite) return { uid, invite: null };
  const invite = await issueInvite(uid, c);
  const emailed = await deliver(invite, c.name);
  return { uid, invite: { url: invite.url, email: invite.email, emailed } };
});

const InviteInput = z.object({
  clientId: z.string().min(1).max(128),
  email: z.email().max(200).optional(),
});

/** Staff: send (or re-send) a portal invite to a client who has no login yet. */
export const inviteClient = onCall({ region: REGION, secrets: [RESEND_API_KEY] }, async (request) => {
  const c = requireRole(request, "trainer", "admin");
  const { clientId, email } = parse(InviteInput, request.data);
  const invite = await issueInvite(clientId, c, email);
  const emailed = await deliver(invite, c.name);
  logger.info("Invite sent", { clientId, by: c.uid, emailed });
  return { url: invite.url, email: invite.email, emailed };
});

const TokenInput = z.object({ token: z.string().min(20).max(100) });

/** Anyone with the link: what to show on the invite page. */
export const getInvite = onCall({ region: REGION }, async (request) => {
  const { token } = parse(TokenInput, request.data);
  return readInvite(token);
});

const AcceptInput = TokenInput.extend({ password: z.string().min(8, "Use at least 8 characters.").max(128) });

/** Anyone with the link: choose a password. The page then signs in with it. */
export const acceptInvite = onCall({ region: REGION }, async (request) => {
  const { token, password } = parse(AcceptInput, request.data);
  const email = await acceptInviteToken(token, password);
  return { email };
});
