# Mollie in test mode: setting it up and trying it

Written 2026-12-22. Test money only: nothing here moves real money.

## Why Mollie, not Stripe

- **Mollie is already built in.** That covers paying with iDEAL in the Send app, Mollie's payment notices back to us
  (`/v1/sbg/mollie/webhook`), and carriers linking their own Mollie accounts. Stripe is not built.
- **Stripe adds little for our countries.** Both cover the Netherlands and Bulgaria. Neither lets a business in Kenya,
  Tanzania or Ethiopia take payments. East Africa needs a mobile-money provider (see `mpesa_rail.md`).
- **The server chooses the provider per country.** Users never pick or see the provider, so another one can be added
  later beside Mollie.
- **Where it is offered today:** in the Send app for a parcel dropped at a shop in the Netherlands, and since 2026-12-27
  at that shop's counter too, by a QR code on the shop's screen. In euros only.

## Setting it up

(1) Make a free account at mollie.com. You don't need to finish the business checks to use test mode.

(2) In the Mollie dashboard, open **Developers → API keys** and copy the **Test API key**. It starts with `test_`.
Don't paste it into a chat or into the repo.

(3) In DigitalOcean, open the droplet and choose **Access → Launch Droplet Console**.

(4) In the console, type `nano /opt/seebuyget/.env`, add this line at the end, and save with Ctrl+O, Enter, Ctrl+X:

```
GLOS_MOLLIE_TEST_KEY=test_...your key...
```

Leave `GLOS_MOLLIE_API_KEY` empty for now: that one is for the live key later. The server ignores a key that is not a
test key in this setting, and says so in its log.

(5) In the console, type `cd /opt/seebuyget && docker compose up -d`. The server restarts on the new setting.

## Trying it

(6) In the Send app, book a parcel at a shop in the Netherlands. The booking page shows "Pay now", marked as a test
payment.

(7) Tap it. Mollie's test page opens and lets you pick the result. Choose **Paid**. Back in the app, the parcel shows
as paid within a few seconds.

(8) Book a second parcel and choose **Failed**, then a third and choose **Canceled**. Each time the app says it was
not paid, and paying at the shop counter still works.

(9) Hand the paid parcel in at the shop. The Shop app shows it as already paid and asks for no money.

(10) In the Shop app, take in a parcel that nobody booked. Under the price, tap "Show the code for …", scan it with your
phone, and choose **Paid** on Mollie's test page. The Shop app says it is paid within a few seconds.

(11) Do the same once more, but tap "Give the money back" instead of taking the parcel in. In Mollie's dashboard the
payment then shows a refund.

## Later, not now

- **Going live:** put the live key (`live_...`) in `GLOS_MOLLIE_API_KEY` once Mollie has approved the account. A live
  key is refused on a test server.
- **Carriers' own accounts:** a carrier linking its own Mollie account needs a Mollie "Connect app"
  (`GLOS_MOLLIE_CLIENT_ID` and `GLOS_MOLLIE_CLIENT_SECRET`). Until then the test key stands in, for test money only.
- **Paying the carrier straight from the sender's payment:** this needs Mollie's split payments, which Mollie switches
  on by request. Then set `GLOS_MOLLIE_ROUTING=on`.
