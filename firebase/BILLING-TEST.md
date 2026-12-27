# Billing test plan

Run through this with Stripe in **test mode** before taking real money. Nothing
here charges a real card. Allow about 30 minutes.

## 0. Before you start

- [ ] The portal is deployed with the `STRIPE_SECRET_KEY` secret set to a
      **`sk_test_…`** key (Stripe → Developers → API keys, with *Test mode* on).
- [ ] Stripe → Developers → Webhooks (test mode) has an endpoint for
      `https://us-west1-toro-fitness-f2b82.cloudfunctions.net/stripeWebhook`
      sending `invoice.*`, `customer.subscription.*` and
      `checkout.session.completed`, and its signing secret is the
      `STRIPE_WEBHOOK_SECRET` secret.
- [ ] Stripe → Settings → Billing → **Customer portal**: click *Activate test
      link* (otherwise "Manage membership" won't open).
- [ ] You can sign in as **admin**, and you have a **test client** account in a
      second browser or a private window. A `+test` address works
      (e.g. `yourname+client1@gmail.com`) and the emails still reach you.

**Test cards** (any future expiry, any CVC, any ZIP):

| Card | Result |
| --- | --- |
| `4242 4242 4242 4242` | Pays |
| `4000 0000 0000 9995` | Declined (insufficient funds) |
| `4000 0025 0000 3155` | Asks for 3-D Secure; approve it in the popup |
| `4000 0000 0000 0341` | Saves, then fails on the next charge (use for renewals) |

## 1. Create test products in Stripe (test mode)

- [ ] **Products → Add product** "TEST 3-session pack", one-time price **$1.00**.
      Copy its `prod_…` ID.
- [ ] **Add product** "TEST monthly membership", recurring **$1.00 / month**.
      Copy its `prod_…` ID.

## 2. Add them to the portal (admin)

- [ ] Portal → **Billing → Packages & memberships → Add**. Paste the pack's
      product ID. Name, price and type fill in from Stripe. Set *Session credits
      included* to **3**, tick **On sale**, then click **Save**.
- [ ] **Add** again with the membership's product ID. Type should say recurring.
      Set *Session credits per billing period* to **4**, tick **On sale**, then
      click **Save**.

## 3. Buy a package (client)

- [ ] As the test client: **Billing → Session packages** shows "TEST 3-session
      pack" and $1.00.
- [ ] Click buy and pay with `4242…`. You land back on Billing with a success
      message.
- [ ] Within a few seconds the credits read **3**, and **History** shows the
      $1.00 payment.
- [ ] Admin: **Clients → test client → Billing** shows the same 3 credits and
      the paid invoice.
- [ ] Stripe → Webhooks → your endpoint: the recent deliveries are all **200**.
- [ ] **Declined card:** buy again with `4000 0000 0000 9995`. Stripe shows the
      decline, no credits are added, and you can go back.
- [ ] **3-D Secure:** buy with `4000 0025 0000 3155`, approve, and you get +3
      credits (6 total).

## 4. Book with a credit

- [ ] Client: request a session from **Schedule**. Credits go down by 1 right
      away. Confirm it as coach.
- [ ] Cancel it well ahead of time, and the credit comes back. (A late cancel by
      the client keeps the credit; a declined request refunds it.)

## 5. Membership (coach assigns, client starts)

- [ ] Admin: **Clients → test client → Billing → Memberships → Assign a
      membership tier**, then pick "TEST monthly membership" and assign. The
      client gets an email "…set you up with TEST monthly membership".
- [ ] Client: **Billing** shows the offer. Click **Add your card & start** and
      pay with `4242…`.
- [ ] Back in the portal: the membership is **active** and credits went up by
      **4**. Admin sees the subscription under Memberships.
- [ ] Client: **Manage membership** opens Stripe's portal. Change the card to
      `4000 0000 0000 0341`, then return.

## 6. Renewals and failed payments (Stripe test clocks)

These need a clock. In Stripe (test mode) go to **Billing → Subscriptions →**
open the test subscription → **Run simulation** (or create a test clock from
the customer page).

- [ ] Advance the clock one month **with the good card**. You get a new paid
      invoice and **+4 credits**.
- [ ] Switch the card to `…0341` and advance another month. The invoice fails,
      the membership shows **past due**, and the client sees **Payment due** on
      Billing.
- [ ] Client pays the due invoice with `4242…`. It goes back to **active**.

If the portal ever looks out of date, click **Refresh from Stripe** on the
client's Billing tab.

## 7. Invoices (one-off charges)

- [ ] Admin: **Billing → New invoice** for the test client, with a $1.00 line
      ("Test check-in call") due in 7 days, then **Send invoice**.
- [ ] Client gets Stripe's email, and the portal shows it under **Due now**.
      Pay with `4242…`. It moves to paid in both places.
- [ ] Send another and click **Void** on it before paying. The client no longer sees it
      as due.

## 8. Ending a membership

- [ ] Admin: client's **Billing → Memberships → End membership**. It shows the
      end date, and the client sees that it won't renew.
- [ ] Click **Keep membership (undo ending)**. It's back to renewing.
- [ ] End it again and advance the test clock past the period end. Status
      becomes **canceled** and no new credits are added.

## 9. Going live

- [ ] Delete or archive the two TEST products in Stripe, and set the TEST plans
      in the portal to not on sale.
- [ ] Create the real products **in live mode** and add them in the portal.
- [ ] Set the live key and a **live-mode** webhook (it has its own signing
      secret), then redeploy functions:
      `firebase functions:secrets:set STRIPE_SECRET_KEY` and
      `firebase functions:secrets:set STRIPE_WEBHOOK_SECRET`.
- [ ] Activate the customer portal in live mode too.
- [ ] Portal: **Billing → Clean up test data → Preview**, check the list, then
      **Remove test data**. This clears test customers and credits from test
      payments.
- [ ] Buy your own cheapest real package with a real card, then refund it in
      Stripe, to confirm live payments, webhooks and emails.

## If something doesn't update

1. Stripe → Developers → Webhooks → your endpoint → recent deliveries. A red
   delivery's response says why. Make sure you're in the same mode (test/live)
   as the payment.
2. Firebase console → Functions → **stripeWebhook** → Logs.
3. After fixing, click **Resend** on the failed delivery in Stripe.
