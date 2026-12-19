# 2. How people stay signed in

**Status:** in use.

A 15-minute access token is kept in the page's memory. A refresh token is kept in an httpOnly, SameSite=Strict cookie and replaced on every use.

**Why not one long-lived token in localStorage:** any script that got into the page could copy it and read someone's medical records for as long as it lasted.

**Why check the database on every request:** so that "sign out this device" and a password change work at once, not 15 minutes later. It costs two lookups by id.

**What it needs:** the app and API on the same site, so Vercel forwards `/api` to Render. Reusing an old refresh token ends that session, because it means someone copied it. Two tabs refreshing together get 10 seconds' grace.
