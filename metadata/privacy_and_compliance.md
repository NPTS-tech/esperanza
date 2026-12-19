# Store console answers

Answers for every form in App Store Connect and Play Console that the `mobile-store-listing` workflow can't fill in. The listing text, screenshots and review notes are uploaded from the files in `metadata/`. Everything below has to be entered by hand in each console.

Items marked **⚠ Decide** need a person to choose before submitting.

---

## Data the app handles

Both stores' privacy forms are answered from this table. It was checked against `prisma/schema.prisma` and the registration validators.

| Data | Who | Required? | Where it goes |
|---|---|---|---|
| Name, email, username | All users | Required | Account and sign-in. Shown to the user only. |
| Password | All users | Required | Stored hashed (better-auth). |
| Race, gender, age band, county, primary language | Residents | **Required at signup** | Demographics for analytics |
| Ethnicity, marital status, employment, income brackets, education, children counts, vehicle, industry, age | Residents | Optional | Demographics for analytics |
| Language preference, interests (event categories) | All users | Optional | Personalisation |
| RSVPs and check-ins | Residents | By use | Event sign-up, reminders, attendance counts |
| In-app activity (`analytics_events`) | All users | Automatic | First-party analytics |
| Push token (APNs/FCM device token or web push endpoint) | Opt-in | Optional | Event reminders |
| Provider org name, bio, website, contact email and phone, logo | Providers only | Optional | Public provider profile |

**Who sees demographics.** If a resident leaves **Share with providers** on (the default; it can be turned off at signup or in Profile), the providers whose events they RSVP to see aggregate breakdowns. They also get de-identified per-person rows, with no name or email (`src/lib/provider_demographics_analytics.ts`). Admins see platform-wide aggregates. The privacy policy describes this as "anonymized to all users (including admins and providers)".

**Processors, not sharing.** AWS (hosting, SES email), Apple APNs and Google FCM (push delivery), Google Gemini (translating event text written by providers, not user data), and OpenFreeMap tiles (map; the device's IP goes to the tile server). No ads SDK, no tracking SDK, no crash reporting SDK. There is no location, camera, contacts or photo-library permission. The manifest asks for `INTERNET` and `POST_NOTIFICATIONS` only.

Deletion: in-app from Profile → Delete account, or by emailing `info@npts.tech` (the address in the privacy policy).

---

## App Store Connect

### App Information
| Field | Value |
|---|---|
| Name | `Esperanza: Community Services` (from `name.txt`) |
| Subtitle | from `subtitle.txt` |
| Primary / secondary category | Lifestyle / Utilities |
| Content rights | **Yes**, the app shows third-party content (OpenStreetMap map data, provider-written event listings) and has the rights to show it. |
| Age rating | See below |
| Privacy Policy URL | `https://npts.tech/privacy/esperanza` |
| Support URL | `https://npts.tech` |

### Pricing and Availability
- Price: **Free**
- Availability: **⚠ Decide.** United States only is the natural fit for a Dallas County service. Add Mexico if Spanish-speaking families outside the US are expected to use it.

### Age rating questionnaire
| Question | Answer |
|---|---|
| Violence, sexual content, profanity, horror, drugs, alcohol, tobacco, gambling, contests | None |
| Medical or treatment information | None (it lists community events, some at health fairs, and gives no medical advice) |
| Health or wellness topics | No |
| Unrestricted web access | No |
| User-generated content | Yes. Providers publish event listings; residents can't post. |
| Messaging and chat | No |
| Advertising | No |
| Parental controls / age assurance | No |

Expected result: **4+** (or 9+ if Apple weighs the provider-written listings as user-generated content). Either is fine.

### App Privacy (nutrition label)
Data collection: **Yes**. Tracking: **No** (no IDFA, no data brokers, no ad networks).

| Apple data type | Collected | Linked to user | Tracking | Purposes |
|---|---|---|---|---|
| Contact Info → Name | Yes | Yes | No | App Functionality |
| Contact Info → Email Address | Yes | Yes | No | App Functionality |
| Contact Info → Phone Number | Yes (providers only, optional) | Yes | No | App Functionality |
| **Sensitive Info** (race, ethnicity) | Yes | Yes | No | Analytics, App Functionality |
| **Financial Info → Other Financial Info** (income brackets) | Yes | Yes | No | Analytics |
| User Content → Other User Content (provider profile and events) | Yes | Yes | No | App Functionality |
| Identifiers → User ID | Yes | Yes | No | App Functionality |
| Identifiers → Device ID (push token) | Yes | Yes | No | App Functionality |
| Usage Data → Product Interaction | Yes | Yes | No | Analytics |
| **Other Data** (gender, age band, county, language, employment, education, household) | Yes | Yes | No | Analytics |

"Linked to user": the demographics are stored against the account. Providers get them de-identified, but Apple asks about what the developer holds.

### App Review Information
- Sign-in required: **Yes.** The username and password come from the `APP_REVIEW_DEMO_USER` / `APP_REVIEW_DEMO_PASSWORD` secrets.
  - **⚠ Before submitting:** make sure that account exists on **prod** (`esperanza.npts.tech`), is a resident, has a couple of RSVPs, and that at least one upcoming event exists. Reviewers reject apps whose demo account shows an empty screen.
- Notes: `review_information/notes.txt`
- Contact: **⚠ Missing.** Create `metadata/ios/metadata/review_information/first_name.txt`, `last_name.txt`, `phone_number.txt` and `email_address.txt` with the reviewer contact's details. deliver uploads them.
- Export compliance: handled. `ITSAppUsesNonExemptEncryption = false`.

### Version
- Version 1.0, iPhone only (`TARGETED_DEVICE_FAMILY = 1`, so no iPad screenshots are needed).
- Screenshots: `metadata/ios/screenshots/{en-US,es-MX}/`, 5 each at 1320×2868 (6.9"). Apple scales these down for the smaller iPhone sizes.
- What's New: not needed for 1.0.

### Business (account level)
- Free Apps agreement is active (it's needed even for free apps).

---

## Google Play Console

### Store settings
| Field | Value |
|---|---|
| App name / short / full description | from `metadata/android/<locale>/` |
| App category | **Events** (or Lifestyle) |
| Tags | Community, Events, Local |
| Contact email | `info@npts.tech` **⚠ confirm** |
| Website | `https://npts.tech` |
| Privacy policy | `https://npts.tech/privacy/esperanza` |

Graphics: icon and feature graphic are in `en-US/images/`. Phone screenshots: `{en-US,es-419}/images/phoneScreenshots/`, 5 each at 1080×2160. No tablet screenshots are needed. Play shows tablets the phone set.

### App content (Policy → App content)

**Privacy policy:** `https://npts.tech/privacy/esperanza`

**Ads:** No, the app does not contain ads.

**App access:** All or some functionality is restricted → add instructions:
- Name: `Resident demo account`
- Username / password: the same demo account as App Review (see above)
- Notes: `Sign in with the account above. It is a resident account with existing RSVPs. Events, map and reservations are all reachable from the bottom navigation.`

**Content rating (IARC):** Category **Reference, News, or Educational** (or "All other app types"). Violence, sex, language, drugs, gambling: all No. Users can interact or exchange content: **No**; residents don't communicate with each other. Shares the user's location: **No**. Digital purchases: **No**. Expected rating: Everyone / PEGI 3.

**Target audience and content:** **18 and over** only. Registration asks for adult demographics, and the privacy policy says the app isn't intended for children. Choosing an under-13 band would pull the app into the Families policy. Appeals to children: No.

**News app:** No. **Government app:** No (it's run by NPTS for the community center, not by a government body). **Financial features:** None. **Health apps:** "My app does not have any health features". Health events are listings only.

**Data safety:**

*Overview*
- Collects or shares any required user data types: **Yes**
- All user data encrypted in transit: **Yes**
- Users can request data deletion: **Yes**
- Account creation: **Username and password**. Delete account URL: **⚠ Needed.** Play requires a web page that explains how to delete the account without installing the app. The privacy policy has the steps (in-app deletion or email `info@npts.tech`); link to that section, e.g. `https://npts.tech/privacy/esperanza` with a heading anchor, or add a short `/esperanza/delete-account` page.

*Sharing.* **⚠ Decide:** whether to declare demographics as "shared". Play doesn't count data as shared when it is fully anonymised before transfer, or when the user agrees to it through a prominent disclosure. The opt-out toggle at signup and the aggregates arguably qualify. The per-person de-identified rows are the weaker part of that argument. The cautious choice, and the one below, is to declare them **shared** for **Analytics**.

| Play data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Personal info → Name | Yes | No | Required | App functionality, Account management |
| Personal info → Email address | Yes | No | Required | App functionality, Account management, Developer communications (reminder emails) |
| Personal info → User IDs | Yes | No | Required | App functionality, Account management |
| Personal info → Phone number | Yes | No | Optional (providers) | App functionality |
| Personal info → Race and ethnicity | Yes | **Yes** (de-identified, to event providers) | Race required, ethnicity optional | App functionality, Analytics |
| Personal info → Other info (gender, age band, county, language, marital, employment, education, children, vehicle) | Yes | **Yes** (de-identified) | Partly required | Analytics |
| Financial info → Other financial info (income brackets) | Yes | **Yes** (de-identified) | Optional | Analytics |
| App activity → App interactions | Yes | No | Required (automatic) | Analytics, App functionality |
| App activity → Other user-generated content (provider events and profile) | Yes | No | Optional | App functionality |
| Device or other IDs (push token) | Yes | No | Optional | App functionality |

Processing: collected data is **not** processed ephemerally. Data is collected from the user's input and stored.

### Production access
Org developer account, so there's no 12-tester / 14-day closed test. Upload the first AAB to Internal testing by hand (see `docs/MOBILE_RELEASE_GUIDE.md`).

---

## Before you submit
- [ ] Prod env has `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_KEY`, `FCM_SERVICE_ACCOUNT_JSON`
- [ ] Push Notifications capability on App ID `tech.npts.esperanza`
- [ ] Demo account exists on prod with data, and the secrets match it
- [ ] Review contact files in `metadata/ios/metadata/review_information/`
- [ ] Play account-deletion URL
- [ ] Decide availability countries and Play demographics "shared" answer
- [ ] Run **Mobile Store Listing** workflow to push text and screenshots
