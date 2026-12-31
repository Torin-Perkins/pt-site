import { HttpsError } from "firebase-functions/v2/https";
import { db } from "./firebase.js";

/**
 * App-wide switches an admin flips in the portal: settings/app.
 *
 * billingEnabled — off until the business is ready to take payments. While
 * it's off, nothing can be charged (no checkout, invoices or new
 * memberships) and clients can request sessions without session credits.
 * A missing document means off.
 */
export async function billingEnabled(): Promise<boolean> {
  const snap = await db.doc("settings/app").get();
  return snap.get("billingEnabled") === true;
}

export async function assertBillingEnabled(): Promise<void> {
  if (!(await billingEnabled())) {
    throw new HttpsError("failed-precondition", "Billing is turned off. An admin can turn it on from the Billing page.");
  }
}
