# Revup Commerce for Shopify

This is the Shopify app version of Revup Commerce. Shopify does not support WordPress-style plugins, so this project is built as a Shopify app with:

- Embedded merchant admin pages.
- Theme app extension product share block.
- App proxy storefront/customer pages.
- `orders/paid` webhook commission calculation.
- Customer earnings, withdrawal history, and bank accounts.
- Admin commission and withdrawal request views.

## Important Shopify Notes

- For Shopify App Store distribution, create a Shopify Partner account and submit the app from the Dev Dashboard.
- Public App Store apps must satisfy Shopify App Store requirements, including install flow, UI, data handling, support links, and billing rules when applicable.
- The app proxy must be configured to `/apps/revup`.
- Add the theme app extension block to product templates so the Revup Share button appears.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in Shopify app credentials.
3. Create the database:
   ```bash
   npx prisma migrate dev
   ```
4. Run the app:
   ```bash
   npm run dev
   ```

## Feature Mapping From WordPress

- WooCommerce product fields become merchant product settings stored by product GID.
- WordPress Revup Share button becomes a Shopify theme app block.
- WordPress referral cookie becomes a storefront cookie and cart line item property.
- WooCommerce order completion becomes Shopify `orders/paid` webhook.
- My Account menus become app proxy customer pages.
- Admin WooCommerce pages become embedded Shopify app admin pages.

## Customer URLs

The app proxy exposes customer-facing pages:

- `/apps/revup/earnings?customer_id={{ customer.id }}`
- `/apps/revup/withdrawal-history?customer_id={{ customer.id }}`
- `/apps/revup/bank-accounts?customer_id={{ customer.id }}`

For production, add these links to the customer account area/theme navigation where appropriate. Shopify customer account extensibility is different from WooCommerce My Account menus, so these pages are served through the app proxy.

## App Store Readiness Checklist

Before submitting to the Shopify App Store:

- Replace all placeholder `.env` values.
- Create the app in the Shopify Dev Dashboard.
- Run the app on a public HTTPS host.
- Configure app proxy `/apps/revup`.
- Enable the `Revup Share` theme app extension block on product templates.
- Add required privacy policy, support, pricing, and data usage details.
- Review Shopify protected customer data requirements because the app stores customer IDs and bank account details.
- Add billing if the app is paid or App Store distribution requires it for your chosen model.
