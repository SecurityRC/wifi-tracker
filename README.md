# Wi-Fi tracker

A phone app for testing Wi-Fi around a large venue, labeling rooms, tracking problems and counting the help given to visitors. Up to 20 people. Works with no connection and sends entries later.

**Keep this repository free of real names, the floor plan and secret keys.** It is public. Private information lives only in the database, behind sign-in.

## Set up (about 20 minutes, on a computer)

1. **Database.** In [Supabase](https://supabase.com), create a free project. Open **SQL Editor**, paste all of `db/setup.sql` and run it.
2. **Practice people.** In a new query, paste `db/sample-data.sql` and run it. It shows five made-up names with their PINs. Copy them now, because they are shown only once.
3. **Connect.** In the project's API settings, copy the project URL and the **publishable** key into `docs/config.js`. Never use a secret or service_role key.
4. **Page.** In this repository's **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/docs`. GitHub shows the address in a minute or two.
5. **Floor plan.** Open the address, sign in as Admin One, tap the name at the top right and add the floor plan file. For practice use `db/practice-floor-plan.json`, a made-up building. A real plan goes to the database, never to GitHub.
6. **Phones.** Open the address and choose **Add to Home Screen**. Sign in while online. After that it opens with no connection.

## Access

| | Admin | Crew | Helper |
|---|---|---|---|
| Map, readings, rooms, problems | Yes | Yes | No |
| Delete someone else's entry | Yes | No | No |
| Log help given to visitors | Yes | Yes | Yes |
| People, PINs, floor plan, backup | Yes | No | No |

- Five wrong PINs lock a name for 15 minutes, longer each time. An admin can issue a new PIN.
- Turning someone off, or issuing a new PIN, signs that person out of every phone.
- Lost phone: issue a new PIN right away. Anything already stored on the phone stays there until the phone is wiped.

## Moving to real use, once approved

1. Run `select app.make_admin('Your Name');` in the SQL Editor. It returns your PIN once.
2. Run `db/clear-data.sql` to remove practice entries and people.
3. Sign in as yourself and turn off Admin One.
4. Set `practice: false` in `docs/config.js`.
5. Free Supabase projects pause after a week without use and have no backups. Use **Download a backup**, and move to the paid plan for the months that matter.

Locked out completely? Run `select app.make_admin('Your Name');` again.

## Changing the code

Run `python3 build.py` after editing `docs/`, so phones pick up the new version. Tests: `tests/start.sh`, then `node tests/db.test.js` and `node tests/app.test.js` (Postgres 16, PostgREST and Playwright required).

## Android app

`android/` holds a small app that shows the same website and adds signal strength, channel and nearby Wi-Fi to each test, which a web page and an iPhone cannot read. Changes to `docs/` reach it without a new install. `android/build.sh` builds `docs/android/wifi-tracker.apk`. The signing key is kept outside this repository; without it, a changed app can only be installed after removing the old one.

Tests: `./tests/start.sh; node tests/radio.test.js`

Site visit: questions are in `STEPS` in `docs/app.js`. Test with `node tests/visit.test.js` after `./tests/start.sh`.

Languages: `docs/lang.js` holds the 14 invited branches and their languages. Test with `./tests/start.sh; node tests/lang.test.js`. `node tests/look.js` takes a picture of every screen. `art/make.py` draws the skyline and background.
