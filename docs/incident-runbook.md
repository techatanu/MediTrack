# If data may have been exposed

Work through this in order. Write down what you do and when, as you go: the report needs it. This is a working guide, not legal advice.

## 1. Detect

Signs: a user reports records they don't recognise in **Access history**; many failed-login emails; unusual traffic in Render or Cloudinary; a secret found in public (GitHub, gitleaks).

Note the time you found out. Reporting deadlines count from here.

## 2. Contain, within the hour

- **One account:** set `tokenVersion` up by one on the user and delete their `sessions` and `shares`. That signs out every device and ends every link.
- **Everyone, or not sure:** in Render, change `JWT_SECRET`. This signs everyone out at once. It also makes stored login-code secrets unreadable, so those users need a recovery code.
- **The API itself is unsafe:** suspend the service in Render. Being offline is better than leaking.
- Don't delete anything yet. Save Render's logs and take a database snapshot first.

## 3. Rotate secrets

Change each one at its provider, then in Render, then redeploy: the MongoDB Atlas password, the Cloudinary API secret, the Brevo key, `JWT_SECRET`. Check Atlas's allowed IP list.

## 4. Find out what happened

- `auditevents` shows which records were opened, when, and from which device (IPs are scrambled, but the same IP always gives the same value).
- Render logs, the Atlas access log and the Cloudinary usage report cover the rest.
- List whose data was affected, what kind, and from when to when.

## 5. Tell people

Under India's DPDP Act and the 2025 Rules:

- **Affected users, without delay**, in plain words: what happened and when, what it could mean for them, what we have done, what they should do, and who to contact.
- **The Data Protection Board of India:** a first notice without delay, then a detailed report within 72 hours: the facts, causes, steps taken, and the notices sent to users.

Check the current rules and get legal advice before sending. Don't wait for every detail.

Email to users:

> Subject: Your MediTrack data was exposed
>
> On [date] someone was able to see [what] in your MediTrack account between [times]. We closed this on [date]. This could mean [consequence]. Please [change your password / watch for …]. We have told the Data Protection Board of India. Questions: [contact].

## 6. Fix and learn

Fix the cause, with a test that fails without the fix. Within a week, write down: the timeline, the cause, what worked, what didn't, and what changes. No blame.
