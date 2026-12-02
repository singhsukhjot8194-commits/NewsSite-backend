# Worldwide GoDaddy Hosting Deployment Guide — The African Diplomat (TAD)

This repository is prepared for global deployment on GoDaddy (`theafricadiplomat.in`).

---

## Troubleshooting GoDaddy Managed Node.js Hosting (`host.godaddy.com/nodejs`): "Your site may be listening on the wrong port" / Build status: Unhealthy

If your GoDaddy Node.js project shows **"Your site may be listening on the wrong port. Please ensure your app listens on the port specified by the PORT environment variable"**, check these 4 items:

1. **Pull Latest `backend` Commits (`app.listen` immediate bind)**:
   * `backend/server.js` now binds immediately to `0.0.0.0` on `Number(process.env.PORT) || 5000` before connecting to MongoDB, and `backend/package.json` uses `"main": "server.js"` and `"start": "node server.js"`.
   * Push the latest `backend` commits to GitHub `main`, then click **Update Preview** in GoDaddy.
2. **Add Required Environment Variables in GoDaddy (`Settings > Environment Variables`)**:
   * `MONGO_URI`: Your MongoDB Atlas connection string (`mongodb+srv://...`)
   * `JWT_SECRET_KEY`: Random secret string of **at least 32 characters**
   * `FRONTEND_URL`: `https://theafricadiplomat.in`
   * `CORS_ORIGINS`: `https://theafricadiplomat.in,https://www.theafricadiplomat.in,https://theafricadiplomat.vercel.app`
   * `ADMIN_EMAIL`: `theafricandiplomattad@gmail.com`
   * `ADMIN_PASSWORD`: Your admin password
   * `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   * `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
3. **Allow GoDaddy Cloud IPs in MongoDB Atlas**:
   * In MongoDB Atlas **Network Access**, add `0.0.0.0/0` so GoDaddy's dynamic containers can connect to your database.
4. **Verify Repository Connected**:
   * GoDaddy Managed Node.js Hosting must be connected to **`NewsSite-backend`** (which has `package.json` and `server.js`), not `NewsSite-frontend` alone.
   * After clicking **Update Preview**, test `/api/health` to verify `status: "ok"` and `database: "connected"`.

---

## Option 1: GoDaddy Shared Web Hosting (cPanel `public_html`) + Render/Cloud Backend *(Recommended for Standard GoDaddy Plans)*

Standard GoDaddy Web Hosting accounts run Apache/PHP and host static files in `public_html/`, while your Node.js + MongoDB API remains hosted on Render (`https://newssite-backend.onrender.com`) or a separate API server.

### Step 1: Configure Frontend Domain (if using a domain other than `theafricadiplomat.com`)
1. Open `frontend/js/config.js` and verify `BACKEND_URL` points to your live backend:
   ```js
   window.TAD_CONFIG = {
     SAME_ORIGIN: false,
     BACKEND_URL: 'https://newssite-backend.onrender.com',
     SITE_NAME: 'The African Diplomat'
   };
   ```
2. Update your domain URL in `frontend/robots.txt` and `frontend/sitemap.xml` if your GoDaddy domain differs from `theafricadiplomat.com`.

### Step 2: Upload Frontend to GoDaddy cPanel
1. Log in to **GoDaddy > My Products > Web Hosting > Manage > cPanel Admin**.
2. Open **File Manager** and navigate to **`public_html/`**.
3. Every file inside `frontend/` is organized as an **individual flat file** (no subfolders required, zero filename collisions). Select all files inside `frontend/` (including `.htaccess`, `index.html`, `style.css`, `app.js`, `config.js`, `admin-login.html`, `admin.css`, `admin.js`, all product PNGs, `robots.txt`, `sitemap.xml`, `404.html`) and upload them directly into **`public_html/`**.
   - *Tip:* In cPanel File Manager > **Settings** (top-right), enable **"Show Hidden Files (dotfiles)"** so you can verify `.htaccess` is uploaded!
   - Do **not** upload `backend/`, `.git/`, `vercel.json`, or `README.md` into `public_html/`.
4. The homepage opens at `/` (`index.html`), and the admin panel opens at `/admin` or `/admin-login.html`.

### Step 3: Enable Free SSL (HTTPS)
1. In GoDaddy cPanel, open **SSL/TLS Status** and run **AutoSSL** for both `yourdomain.com` and `www.yourdomain.com`.
2. `.htaccess` automatically redirects HTTP visitors worldwide to `https://` while preserving `/.well-known/` for AutoSSL renewals.

### Step 4: Update Backend Environment Variables (Render Dashboard)
In your Render backend service (**Environment** tab), update:
* `FRONTEND_URL`: `https://yourdomain.com`
* `CORS_ORIGINS`: `https://yourdomain.com,https://www.yourdomain.com,https://theafricadiplomat.vercel.app`
* `STRIPE_SECRET_KEY`: Live Stripe key (`sk_live_...`) when ready for real payments
* `STRIPE_WEBHOOK_SECRET`: Signing secret (`whsec_...`) from Stripe Dashboard for endpoint `https://newssite-backend.onrender.com/api/payments/webhook`

---

## Option 2: GoDaddy VPS or cPanel "Setup Node.js App" (Full-Stack Single Server)

If you have a GoDaddy VPS (Ubuntu/AlmaLinux) or a cPanel plan with **Setup Node.js App**:

### Step 1: Set Frontend to Same-Origin Mode
Edit `frontend/js/config.js`:
```js
window.TAD_CONFIG = {
  SAME_ORIGIN: true,
  BACKEND_URL: '',
  SITE_NAME: 'The African Diplomat'
};
```

### Step 2: Upload Project Structure
Place both `frontend/` and `backend/` inside the same parent directory on the server (e.g., `/home/<user>/news-site/frontend` and `/home/<user>/news-site/backend`). `backend/server.js` automatically detects `../frontend/index.html` and serves both the public website, `/admin`, and `/api/*` from the same domain.

### Step 3: Configure Node.js & Environment
1. In `backend/`, create `.env` based on `backend/.env.example` with production `MONGO_URI` (MongoDB Atlas), `JWT_SECRET_KEY`, `CLOUDINARY_*`, `STRIPE_*`, `FRONTEND_URL`, and `CORS_ORIGINS`.
2. Run `npm install --production` inside `backend/`.
3. Start the app:
   * **cPanel Node.js App**: Set **Application root** to `backend`, **Startup file** to `server.js`, and **Node.js version** to 18+.
   * **GoDaddy VPS**: Run with PM2 (`pm2 start server.js --name tad-news`) behind Nginx with Certbot SSL proxying to `http://127.0.0.1:5000`.
4. Verify health check at `https://yourdomain.com/api/health`.

---

## Post-Launch Checklist
- [ ] Open `https://yourdomain.com` and confirm news articles load from `/api/news`.
- [ ] Open `https://yourdomain.com/admin/` and log in to publish a test item or check dashboard stats.
- [ ] Verify SSL padlock works on both apex (`yourdomain.com`) and `www.yourdomain.com`.
- [ ] Confirm Stripe live webhook points to `<backend-url>/api/payments/webhook`.
- [ ] Submit `https://yourdomain.com/sitemap.xml` in Google Search Console for worldwide indexing.
