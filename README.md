# Yard and Home QC

Static site for yardandhomeqc.com. Edit `build.py` and `src/`, then run `python3 build.py`. The finished site is in `public/`. Forms are handled by Netlify Forms.

- `netlify/lib/core.mts`: how leads are matched, counted and deleted. Test with `node --test`.
- `netlify/functions/`: new leads, the daily run, the admin page's API, and refused-email alerts from Resend.
- Settings in Netlify: `RESEND_API_KEY`, `ADMIN_KEY`, `OWNER_EMAIL`, and `RESEND_WEBHOOK_SECRET` (for `/api/email-events`).

Never put customer data or keys in this repository.
