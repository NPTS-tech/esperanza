# Mobile Build, Testing & Store Submission Guide

Builds, store listings and review info are driven from this repo through GitHub Actions and [fastlane](https://fastlane.tools). The store consoles are only needed for the one-time setup below.

---

## 1. Pipelines

| Workflow | Trigger | Does |
|---|---|---|
| `mobile-release-android.yml` | tag `v*.*.*` / `v*.*.*-android`, or manual | Builds a signed `.aab` and uploads it to a Play track |
| `mobile-release-ios.yml` | tag `v*.*.*` / `v*.*.*-ios`, or manual | Builds a signed `.ipa` and uploads it to TestFlight |
| `mobile-store-listing.yml` | manual only | Pushes listing text, images and review info from `metadata/`. Never uploads a build, never submits for review |

Build numbers come from the workflow run number (`GITHUB_RUN_NUMBER`), so every run gets a new Android `versionCode` and iOS build number. Don't rename these workflow files: a renamed workflow restarts its run number at 1.

Store listing files live in `metadata/` in fastlane's folder layout:

- `metadata/android/<locale>/` for Google Play (`en-US`, `es-419`), images in `en-US/images/`
- `metadata/ios/metadata/<locale>/` for the App Store (`en-US`, `es-MX`), review notes in `review_information/`
- Screenshots: `metadata/android/en-US/images/phoneScreenshots/` and `metadata/ios/screenshots/<locale>/`

Run `python3 metadata/check_lengths.py` after editing listing text. The listing workflow runs it too.

---

## 2. Google Play: one-time setup

1. **Keystore** (done). The release key is `esperanza-release.keystore`, alias `esperanza`. Keep a copy and its passwords in the password manager. Losing it means a key reset through Google support.
2. **Create the app** in Play Console with package name `tech.npts.esperanza`.
3. **Service account for uploads:**
   ```bash
   nix shell nixpkgs#google-cloud-sdk
   gcloud auth login
   gcloud iam service-accounts create play-publisher --project <gcp-project>
   gcloud iam service-accounts keys create play-key.json \
     --iam-account play-publisher@<gcp-project>.iam.gserviceaccount.com
   gh secret set PLAY_STORE_JSON_KEY < play-key.json && rm play-key.json
   ```
   Then in Play Console → **Users and permissions**, invite the service account email and grant it release and store listing permissions for this app.
4. **First upload by hand.** Download the `app-release-aab` artifact from a release run and upload it to **Internal testing** in Play Console. Play's API may refuse uploads to an app that has no release yet.
5. **Console-only forms:** content rating questionnaire, target audience, ads declaration, app access (give the demo login), data safety. Answers are drafted in `metadata/privacy_and_compliance.md`.
6. **Push notifications.** Add an Android app `tech.npts.esperanza` to a Firebase project, download `google-services.json` and commit it to `android/app/` (or `base64 -w0 google-services.json | gh secret set GOOGLE_SERVICES_JSON`). Give the server a service account key as `FCM_SERVICE_ACCOUNT_JSON`. See `PUSH_NOTIFICATIONS.md`.
7. **Testing requirement.** A personal developer account must run a closed test with at least 12 testers for 14 days before production access. An organization account skips this.

GitHub secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (all set), `PLAY_STORE_JSON_KEY`.

While the app is still a draft in Play Console, releases upload with status `draft`. That is the default. Once the app has a published release, set the repo variable `gh variable set PLAY_RELEASE_STATUS --body completed` so tag pushes roll out, or pick `completed` on a manual run.

---

## 3. Apple: one-time setup

1. **App Store Connect API key.** App Store Connect → Users and Access → Integrations → App Store Connect API. Create a key with the **Admin** role, because `match` must create certificates. Download the `.p8` and note the Key ID and Issuer ID.
2. **Register the App ID** `tech.npts.esperanza` in the Apple Developer portal (Identifiers), with the **Push Notifications** capability turned on. Then create an APNs auth key (Keys → +, Apple Push Notifications service) and give the server `APNS_KEY_ID`, `APNS_TEAM_ID` and `APNS_KEY`. See `PUSH_NOTIFICATIONS.md`.
3. **Create the app record** in App Store Connect (My Apps → +) with that bundle ID.
4. **Signing storage for match.** Create an empty **private** GitHub repo, for example `NPTS-tech/esperanza-signing`. match stores the certificate and profile there, encrypted with `MATCH_PASSWORD`.
5. **Set the secrets:**
   ```bash
   gh secret set APPLE_TEAM_ID                       # 10-character Team ID
   gh secret set APP_STORE_CONNECT_API_KEY_KEY_ID
   gh secret set APP_STORE_CONNECT_API_KEY_ISSUER_ID
   base64 -w0 AuthKey_XXXX.p8 | gh secret set APP_STORE_CONNECT_API_KEY_KEY
   gh secret set MATCH_GIT_URL                       # https://github.com/NPTS-tech/esperanza-signing.git
   gh secret set MATCH_PASSWORD                      # new random passphrase; save it in the password manager
   echo -n "<github-user>:<PAT with repo access>" | base64 -w0 | gh secret set MATCH_GIT_BASIC_AUTHORIZATION
   gh secret set APP_REVIEW_DEMO_USER
   gh secret set APP_REVIEW_DEMO_PASSWORD
   ```
6. **First iOS run:** run **Mobile Release - iOS** manually with `create_signing` checked. match creates the Apple Distribution certificate and App Store profile and stores them. Later runs only read them.
7. **Console-only items:** App Privacy labels, age rating, pricing and availability, and accepting the agreements in the Business section.
8. **Review contact.** Fill in `metadata/ios/metadata/review_information/` with `first_name.txt`, `last_name.txt`, `phone_number.txt` and `email_address.txt`.

`ITSAppUsesNonExemptEncryption` is `false` in `Info.plist`, so TestFlight builds skip the export compliance prompt. The app uses only standard HTTPS.

---

## 4. Releasing

```bash
git tag v1.0.0 && git push origin v1.0.0                  # both stores
git tag v1.0.0-android && git push origin v1.0.0-android  # Android only
git tag v1.0.0-ios && git push origin v1.0.0-ios          # iOS only
```

Or run the workflows from the GitHub **Actions** tab. Run **Mobile Store Listing** whenever `metadata/` changes.

Submitting for review stays manual in each console, after testing the TestFlight and internal-track builds.
