# Setup before launch

## Environment variables (Vercel)
- `ALERT_EMAIL`: receives an email when the server fails a request.
- `CRON_SECRET`: a long random value. Also add it, with `API_URL`, to GitHub Actions secrets.
- `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE`: WhatsApp Business alerts. Optional.

## WhatsApp
1. In Meta for Developers, create a business app and add WhatsApp.
2. Register a phone number and create a permanent system user token.
3. Create a **Utility** template with two variables, for example:
   `School update: {{1}}. {{2}} Sign in to your portal for details.`
4. Put the template name in `WHATSAPP_TEMPLATE` once Meta approves it.
Meta charges per message. Students must opt in on their dashboard.

## Payments
- Bank transfer needs no provider: add the school and platform bank accounts in the app.
- Paystack or Flutterwave: use **test keys** first. Create a subaccount per school and save its code on the school's page.
- Real payments carry a fee set by the provider.

## Backups
`node scripts/backup.js` saves a copy to `backups/`. Run it on a schedule from a computer you control,
or use your database host's automatic backups. Test a restore before relying on either.
