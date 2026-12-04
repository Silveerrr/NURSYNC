# NURSYNC

NURSYNC is a nursing career platform with a CV creator, live CV sharing by direct link, QR code and NFC, and separate nurse, employer, and administrator workspaces. The updated MVP carries over the original teal branding and “Sync Your Skills. Build Your Future.” tagline.

## Run locally

Use a supported Node.js LTS version that meets Vite's Node requirements. On Windows, run these commands in the NURSYNC workspace and open the URL Vite prints.

```powershell
npm.cmd ci
npm.cmd run dev
```

The home page, career guides, FAQ, and CV editor, preview, templates, and PDF export work before cloud setup. The guest CV draft is held in the app during the current visit. Sign in as a nurse on a connected deployment to persist it.

## Feature verification

All 14 feature groups are feasible. The table identifies what is in this workspace and what a live deployment needs. The app has no live Supabase project yet.

| Feature | Implemented in this MVP | Live dependencies and checks |
| --- | --- | --- |
| 1. Home | NURSYNC wordmark and tagline, introduction, tool links, Log In, Sign Up, Find a Job, and Hire a Nurse. | Verify desktop and mobile navigation after deployment. |
| 2. Registration and login | Nurse and employer registration, password login, resend verification, email confirmation, and forgotten-password reset. | Configure Supabase Auth and email delivery. Test both roles and reset links with real inboxes. Admin roles are granted by the database owner. |
| 3. Nurse profile | Name, contact info, private profile picture upload and removal, education, nursing qualifications, skills, years of experience, clinical and work history, certifications and training. | Check saved data and photo in two independent sessions. Photos are resized and stored with the private profile. |
| 4. CV Creator | Editable fields, fill from profile, Clinical, Classic and Modern templates, live preview, PDF download, and a unique direct link that stays stable on save. A revision check guards against overwriting a newer CV from another session. | Test link updates across two devices on the hosted app. |
| 5. NFC digital CV | Copy the direct URL, generate and download its QR code, preview the public CV, toggle public access or contact fields, provision and revoke a separate NFC card URL, and write a URL record through supported browsers. The copied URL works with a separate NFC writer. | Use a stable, publicly reachable HTTPS address. Test with a writable NDEF tag and compatible phones. |
| 6. Job opportunities | Browse published nursing jobs, search and filter by market, view descriptions and qualifications, save and unsave vacancies, and apply. | A verified employer must post a vacancy and an administrator must publish it. |
| 7. Matching and applications | Recommendations compare listed skills and years of experience. Nurses submit applications, optionally attach a saved CV copy, track status, withdraw active applications, and receive in-app interview invitations and status notifications. | Run the nurse and employer flow with separate verified accounts. |
| 8. CPD Unit Finder | Browse and filter seminars, webinars, and training. Listings show approved units, accreditation reference, date, fee, and an HTTPS registration link. | An admin checks the source and publishes verified listings. Verify against [PRC CPDAS](https://cpdas.prc.gov.ph/public/index.aspx/main-page.aspx). |
| 9. Employer dashboard | Employer profile, verified-organization vacancy posting, applicant and CV review, review status, shortlisting, hiring decisions, and interview invitations. | An administrator verifies employer accounts. Check that a second employer cannot see the first employer's applicants. |
| 10. Career development | Nursing career tips, CV and interview guides, career advancement guidance, and referral assistance requests in the support queue. | NURSYNC staff handle and follow up on referral requests. |
| 11. FAQ | All 14 requested questions, including how to reach support, update a CV, and revoke a lost NFC card. | The support email appears when the team supplies the official address. |
| 12. Contact and help | Inquiry form for technical, NFC, employer, and recruitment issues, FAQ access, problem reports, configurable support email and social link, and in-app replies for signed-in users. Guests can submit an inquiry. | Set the official email and social link once available. Guest replies are sent by support through the email link in the queue. |
| 13. Account settings and privacy | Profile edits, password changes, CV visibility and card controls, in-app notification preferences, privacy and terms pages, and password-confirmed account deletion. | Publish team-approved privacy and terms URLs. Test deletion using disposable accounts and confirm that old CV and NFC links stop opening. |
| 14. Admin dashboard | Nurse and employer account suspension, employer verification, vacancy moderation, CPD add/edit/publish/remove, support replies, and a queue for reports and complaints. | Grant an administrator role to a named, verified team account and test the dashboard using that account. |

## Overall app flow

```mermaid
flowchart TD
    Home["Home"] --> Browse["Browse jobs, CPD, career guides, FAQ and help"]
    Home --> Signup["Register as a nurse or employer"]
    Signup --> Verify["Confirm email and sign in"]
    Verify --> Nurse["Nurse profile"]
    Verify --> Employer["Employer profile"]
    Nurse --> CV["Create, preview, save and download CV"]
    CV --> Sharing["Enable sharing and choose which contact fields to show"]
    Sharing --> Direct["Copy stable direct link or download its QR"]
    Sharing --> NFC["Activate card link and write it to a card"]
    Direct --> Public["Employer opens latest saved public CV"]
    NFC --> Public
    Nurse --> Apply["Browse or match jobs, save or apply"]
    Employer --> Check["Administrator verifies organization"]
    Check --> Vacancy["Employer submits job and administrator publishes it"]
    Vacancy --> Apply
    Apply --> Review["Employer reviews applicant and attached CV"]
    Review --> Interview["Shortlist or invite to interview"]
    Interview --> Tracking["Nurse views status and in-app invitation"]
    Browse --> Support["Send inquiry or report"]
    Support --> Admin["Administrator reviews and replies"]
    Admin --> CPD["Maintain CPD catalog"]
```

Supabase Auth verifies account email and issues the application session. Hosted PostgreSQL stores accounts, profiles and photos, CVs, vacancies, saved jobs, applications, invitations, CPD records, and support tickets. Row-level security enforces ownership and role access. Anonymous CV readers can fetch only the fields approved for sharing when they supply a valid link.

The direct CV link and NFC card link use different random identifiers. Both read the latest saved CV. A nurse can turn off sharing to pause both links or revoke the card link alone. The QR code encodes the direct link. An application can contain a separate CV copy that stays as submitted. A phone that can write NDEF URLs can program the card in the browser or through an NFC writer. [Chrome Web NFC documentation](https://developer.chrome.com/docs/capabilities/nfc)

### Live data on phones

An online save writes directly to Supabase. The next device reads the current cloud record when it opens the relevant screen. Supabase Realtime also refreshes open workspace views when eligible records change, including new interview invitations and application statuses. Open workspace views recheck periodically and when the app returns to the foreground or reconnects. If a form has unsaved edits, the app offers to refresh it so the edits can be saved or explicitly discarded. Public CV links read through the token-restricted endpoint every 10 seconds while visible, and again when the phone returns to the page or reconnects. A nurse can use the same account from a phone and a computer. [Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes)

## Action plan

1. **Connect the team's cloud project.** Create one team-owned Supabase project. In its GitHub integration, select `Silveerrr/NURSYNC`, set the working directory to `.`, and enable **Deploy to production** for `main`. A push to the configured branch applies the pending [database](supabase/migrations/202612010001_nursync.sql) and [Realtime](supabase/migrations/202612010002_realtime.sql) migrations in order. Check the deployment's **Migrate** step before registering accounts. For a project without automatic deployment, use the linked Supabase CLI to apply the same migrations and record their versions. [Supabase GitHub integration](https://supabase.com/docs/guides/deployment/branching/github-integration#deploying-changes-to-production) · [Supabase migration deployment](https://supabase.com/docs/guides/deployment/database-migrations)
2. **Configure account email.** In Supabase Authentication, enable email confirmation, set the Site URL to the public NURSYNC address, and allow the exact local and hosted app URLs used for testing. Configure custom SMTP for public signups and password resets. [Supabase redirect settings](https://supabase.com/docs/guides/auth/redirect-urls), [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp)
3. **Deploy the website on Vercel.** Import `Silveerrr/NURSYNC` from GitHub as a new Vercel project using the `main` branch. The repo specifies Vite, `npm run build`, and the `dist` output directory. Add the Supabase URL and publishable key to Vercel's Production environment variables before building. Set `VITE_PUBLIC_ORIGIN` to the permanent public production URL and redeploy if you set it after the first build. Use that same URL for Supabase Auth redirects and NFC cards. Test the production URL in a signed-out phone browser before writing any cards. [Vercel Git integration](https://vercel.com/docs/git), [Vercel environment variables](https://vercel.com/docs/environment-variables)
4. **Verify the priority demo.** Save a CV, download the PDF and QR, and confirm that a signed-out phone sees edits at the direct CV link. In Chrome on an NFC-enabled Android phone, open **My NFC Card**, activate a card link, tap **Write NFC card**, and hold the writable NDEF card against your phone. Use **Verify NFC card** to read the URL back. Tap the physical card on a compatible Android phone or iPhone and open its notification. Test revocation and confirm the direct CV link still opens. [Chrome Web NFC](https://developer.chrome.com/docs/capabilities/nfc) · [iPhone background tag reading](https://developer.apple.com/documentation/CoreNFC/adding-support-for-background-tag-reading)
5. **Run the hiring and support pilot.** Create a test nurse, employer, and verified admin. Verify the employer, publish a vacancy, save and apply as the nurse, review and shortlist as the employer, and send an interview invitation. Submit and resolve an inquiry. Publish a verified CPD program and test its provider registration link.
6. **Prepare the launch content.** Add the official support email and social link when the team supplies them. Have the team approve its Privacy Policy and Terms of Service, including how it handles applicant data, retention, and account deletion. Publish genuine job and CPD listings and assign responsibility for reviewing employers, reports, and referrals. [National Privacy Commission](https://privacy.gov.ph/data-privacy-act/)

### Cloud and Vercel configuration

For local development, copy `.env.example` to `.env.local`. On Vercel, use the project’s Settings → Environment Variables. Vite includes `VITE_` values in the browser bundle. The Supabase publishable key is designed for browser use.

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | The team's HTTPS Supabase project URL. |
| `VITE_GOOGLE_MAPS_API_KEY` | Browser key for the NFC delivery map. Enable Maps JavaScript API and restrict the key to your site's HTTPS referrers. Without a key, customers can open Google Maps and paste the pin coordinates. |
| `VITE_GOOGLE_MAPS_MAP_ID` | Optional Google Maps JavaScript map ID for the delivery map's advanced marker. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase browser key beginning with `sb_publishable_`. Keep service credentials in Supabase or the relevant backend service. |
| `VITE_PUBLIC_ORIGIN` | The public HTTPS origin for CV URLs. If omitted, the app uses its current origin. |
| `VITE_SUPPORT_EMAIL` | The team's official support email when ready. Used in the FAQ and Contact Us. |
| `VITE_SOCIAL_URL` | The team's official HTTPS social profile. |
| `VITE_PRIVACY_URL`, `VITE_TERMS_URL` | HTTPS URLs for the approved policies. Until supplied, the built-in pages identify their text as drafts. |
| `OPENAI_API_KEY` | Server-only OpenAI API key for the FAQ assistant. Add it as a Production **Secret** in Vercel and redeploy. Use the exact name without a `VITE_` prefix. |

The FAQ assistant calls the OpenAI Responses API with public NURSYNC reference material and the latest chat turns. The static FAQ works without a key. NURSYNC does not save the chat to Supabase. Test the deployed endpoint with an app question, a nursing question, and an unrelated question after setting the key. [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) · [Vercel environment variables](https://vercel.com/docs/environment-variables)

Use the following link targets for the Supabase Confirm signup and Reset password templates. The app displays a confirmation button before redeeming the link and accepts a valid link on another browser or device. [Supabase email template variables](https://supabase.com/docs/guides/auth/auth-email-templates)

```html
<!-- Confirm signup -->
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=email">Verify your NURSYNC email</a>
<!-- Reset password -->
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=recovery">Reset your NURSYNC password</a>
```

To create the first administrator, have the team member register as a nurse and verify their email. The database owner can run the following statement with that account's ID from Supabase Authentication. Use a dedicated team account.

```sql
update public.members
set role = 'admin'
where id = 'REPLACE-WITH-THE-VERIFIED-AUTH-USER-UUID' and role = 'nurse';
```

### Publish the first listings

**Find Jobs.** Sign up with a separate Employer account, verify its email, and save the organization name in Employer Profile. In the Admin Dashboard, open the employer under **Accounts**, select **Verify submitted organization**, and click **Update account**. The employer can then use **Employer Dashboard → Post a vacancy**. In **Admin Dashboard → Vacancy moderation**, select **Publish** for that vacancy and click **Save decision**.

**CPD Finder.** Check the program and approved units in [PRC CPDAS](https://cpdas.prc.gov.ph/public/index.aspx/main-page.aspx) and get the registration link, date, and fee from the provider. In **Admin Dashboard → Manage CPD listings → Add a CPD listing**, fill out the program details, check **Publish this verified listing**, and click **Add listing**.

### Enable Jooble Philippines in Find Jobs

1. Request a Philippines API key through [Jooble’s Philippines API form](https://ph.jooble.org/api/about). Enter the public NURSYNC site when asked for the website. Review the terms supplied for your API access, including the use of short-lived cached search results.
2. In Vercel, open NURSYNC’s **Environment Variables** and add `JOOBLE_API_KEY` as a **Secret** for **Production**. Paste the key from Jooble and redeploy. The server function reads this variable directly.
3. Open **Find Jobs** and check **Nursing jobs from Jooble**. NURSYNC combines two pages of general nursing results with searches for registered nurses and specialty roles. Vercel caches full responses for up to four hours and partial responses for up to two hours to reduce API usage. The size of the feed depends on Jooble’s results. [Jooble API documentation](https://help.jooble.org/en/support/solutions/articles/60001448238-rest-api-documentation)

## Photo credits

Job listings also use these Creative Commons hospital photos where the employer can be matched to the photographed facility.

- [Pasay City General Hospital by Gdfrdymldo1999](https://commons.wikimedia.org/wiki/File:Pasay_City_General_Hospital_05.jpg), resized under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Bicol Medical Center by Sharlon J. Bolivar](https://commons.wikimedia.org/wiki/File:Bicol_medical_center_1.JPG), resized under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- [The Medical City, Ortigas by A.C.T. Alejandre](https://commons.wikimedia.org/wiki/File:The_Medical_City_Ortigas.jpg), resized under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Cardinal Santos Medical Center by Jun Acullador](https://www.flickr.com/photos/acullador/2339894834/), under [CC BY-ND 2.0](https://creativecommons.org/licenses/by-nd/2.0/).

NURSYNC uses stock photography under the [Pexels license](https://www.pexels.com/license/).

- Home portrait by [Mix and Match Studio](https://www.pexels.com/photo/a-young-woman-in-blue-scrubs-holding-a-stethoscope-4930705/).
- Nursing team and page background by [Adarsh Mp](https://www.pexels.com/photo/healthcare-professionals-in-hospital-corridor-31499386/).
- CPD Finder photo by [RDNE Stock project](https://www.pexels.com/photo/woman-wearing-a-face-mask-reading-a-document-6129202/).
- Job cards feature [ward care by RDNE Stock project](https://www.pexels.com/photo/female-nurse-in-blue-scrubsuit-6129577/), [patient care by Wellington Tavares](https://www.pexels.com/photo/nurse-assisting-patient-in-hospital-corridor-33932453/), and [pediatric care by Pavel Danilyuk](https://www.pexels.com/photo/a-doctor-examining-a-child-patient-5998459/).
- Job cards also feature [workplace screening by Ninthgrid](https://www.pexels.com/photo/healthcare-professional-checking-patient-s-blood-pressure-30688589/), [vital signs by Sahil Singh](https://www.pexels.com/photo/healthcare-professional-checking-patient-blood-pressure-35645526/), [clinical assessment by SHVETS production](https://www.pexels.com/photo/a-person-taking-notes-while-talking-to-the-patient-8413183/), and [telehealth by Kaboompics](https://www.pexels.com/photo/doctor-using-a-laptop-to-see-a-patient-7195308/).
- CPD cards feature [simulation by Sahil Singh](https://www.pexels.com/photo/nursing-students-practicing-patient-care-35645504/), [clinical work by RDNE Stock project](https://www.pexels.com/photo/a-doctor-and-a-nurse-working-together-in-a-hospital-6129243/), and [training by Duy Tân Đại học](https://www.pexels.com/photo/medical-students-learning-with-training-mannequin-30902100/).

## Local verification

```powershell
npm.cmd test
npm.cmd run test:browser
npm.cmd run build
```

The database test loads the Supabase migrations into embedded Postgres and checks ownership, permission grants, CV and card revocation, employer verification, applications, interview notifications, CPD, support, account deletion, and the Realtime publication. The browser check uses installed Edge or Chromium and local API fixtures. Set `NURSYNC_BROWSER_PATH` if the browser is in a custom location. Auth email delivery, the hosted Supabase endpoints and live replication, and a physical NFC tap require the live pilot.
