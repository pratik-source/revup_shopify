# TODO - Blank page on preview URL

- [ ] Identify why `/` and `/auth/login` render blank/`{}` during `shopify app dev` preview.
- [x] Inspect auth routes and app root provider wiring.
- [x] Add error handling to `app/routes/auth.login.tsx` so login failures return a proper JSON error (instead of empty `{}`).
- [x] Add error handling to `app/routes/auth.$.tsx` so admin auth failures return a clear JSON error.
- [ ] Restart `npm run dev` and load:
  - [ ] `http://localhost:5173/` (expect redirect to `/auth/login` or visible error)
  - [ ] `http://localhost:5173/auth/login` (expect redirect or JSON error payload)
- [ ] If still blank: check missing env vars / Shopify session strategy mismatch (compare `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `APP_URL`).
- [ ] If the JSON error shows `Missing SHOPIFY_API_KEY`: update `.env` / configuration and restart.

