# Safe Browser Extension

Blocks **adult/pornographic sites** and **ads** in Chrome and reports blocked attempts to the Safe Browser API.

## What it does

1. **Blocks adult content** – Uses Chrome’s declarativeNetRequest to block URLs that contain adult keywords or known adult domains (e.g. pornhub.com, xvideos.com, onlyfans.com, etc.).
2. **Blocks ads** – Blocks requests to common ad/tracker domains (e.g. doubleclick, googlesyndication, criteo, taboola, etc.).
3. **Reports to API** – Each time a user tries to open a blocked adult URL, the extension sends it to `http://localhost:5000/blocked`. The API stores it so you can see how many times someone tried to access such sites.

## How to use

1. **Start the API** (from the project root):
   ```bash
   npm start
   ```
   Or: `node server.js` (with MongoDB running and `MONGODB_URI` in `.env`).

2. **Load the extension in Chrome**
   - Open `chrome://extensions/`
   - Turn on **Developer mode**
   - Click **Load unpacked** and choose the `safe-browser-extension` folder

3. **View stats**
   - **In the extension:** Click the Safe Browser icon in the toolbar. The popup shows **total blocked attempts** (from the API).
   - **In the browser:** Open **http://localhost:5000/** for the dashboard (total count + recent blocked URLs).
   - **API only:** `GET http://localhost:5000/stats` returns `{ "totalBlockedAttempts": 123 }`.

If the popup shows **?** or “Start the API server”, make sure the server is running on port 5000 and MongoDB is connected.
