# Lektio Importer — Chrome / Edge Extension (Manifest V3)

One-click import **YouTube subtitles** and **any web article / blog / news page** directly into Lektio Reader!

## 10-Second Install (Chrome or Edge)
1. Unzip this folder anywhere on your computer.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this extracted folder.
5. Open any **YouTube video** -> click the green **`+ Import to Lektio`** button right below the video (or click the extension icon on any website!).
6. Lektio opens automatically and loads the lesson straight into the Reader!

## Automated Release (Chrome Web Store API v2)

This extension uses `.github/workflows/publish-extension.yml` to validate, package, upload, and submit new versions to the Chrome Web Store via the official **API v2**. Ordinary pushes do **not** trigger publishing.

### Required GitHub Secrets
Configure these 5 secrets under **Settings → Secrets and variables → Actions**:
- `CWS_PUBLISHER_ID` — Chrome Web Store Publisher ID
- `CWS_EXTENSION_ID` — Published Extension Item ID
- `CWS_CLIENT_ID` — Google OAuth 2.0 Client ID
- `CWS_CLIENT_SECRET` — Google OAuth 2.0 Client Secret
- `CWS_REFRESH_TOKEN` — OAuth 2.0 Refresh Token (scope: `https://www.googleapis.com/auth/chromewebstore`)

### Dry-Run Verification
Go to **Actions → Publish Extension to Chrome Web Store → Run workflow**, check **`dry_run: true`**, and run.
This validates JS syntax and `manifest.json`, builds `lektio-extension.zip` as an artifact, verifies secrets, exchanges the OAuth token, and prints `:fetchStatus` without uploading or submitting for review.

### Release Flow (`ext-vX.Y.Z`)
1. Bump `"version"` in `extension/manifest.json` (e.g. `"1.2.3"`) and commit/push.
2. Create and push a matching tag:
   ```powershell
   git tag ext-v1.2.3
   git push origin ext-v1.2.3
   ```
3. The workflow checks that the tag version matches `extension/manifest.json`, packages `extension/` (excluding `.DS_Store`, `*.map`, `README.md`), uploads `lektio-extension.zip`, and calls `:publish` (`DEFAULT_PUBLISH`).
