# PRD: BAC Tracker (working title)

## Summary
A personal, mobile-friendly web app for estimating blood alcohol content (BAC) in real time during a night out. Used mainly by Chris, occasionally by his spouse or friends on the same device. Replaces "how I feel" guessing with an actual estimated number, a clear under/over 0.08 flag, and an estimated time until sober. Installed to the iPhone home screen for quick access — no App Store app required.

## Why
Right now, Chris decides whether to drive, keep drinking, or stop based on how he feels, which isn't reliable. This tool exists to replace that gut call with an actual number, so the decision isn't a guess.

## Target user
Chris, on his iPhone, in a bar/restaurant/social setting, phone in hand, with a minute or less between drinks to enter data. Not technical beyond normal phone use. Occasionally a spouse or friend uses the same installed app to enter their own info.

## Problem to solve
Today there is no tool — Chris estimates his impairment by "how he feels," which isn't reliable and gives him no number or stopping point. Nothing here is broken; this is a new capability, not a fix.

## What it does (v1)
1. User enters name, height, weight, age, and gender once per session; this information stays in memory for the rest of the night.
2. User logs each drink individually (type, size, ABV%) as it's ordered, with a timestamp and a one-tap answer to "Do you feel OK to drive right now?" If ABV% is left blank, the app fills in a reasonable default based on the drink type selected (e.g., beer, wine, shot/liquor).
3. On submit, the app recalculates cumulative BAC using the standard Widmark formula (weight, gender, alcohol consumed, elapsed time), then clears only the drink-entry fields (not personal info) and is immediately ready for the next drink.
4. After each entry, the app displays three results: whether the user is under or over 0.08, the specific estimated BAC number, and the estimated time until BAC returns to 0.00.
5. The app keeps a running session log — each drink, its timestamp, the driving gut-check answer, and the resulting BAC at that point — so the full night's history is visible without re-entering totals.
6. Session data persists on the device (e.g., browser local storage) so it survives the phone locking or the browser closing mid-session, until manually cleared.
7. The app is installable to the iPhone home screen ("Add to Home Screen") so it opens full-screen like a native app.
8. Access is restricted to Chris and his circle — not a discoverable public page.

## What it does NOT do (v1)
1. No location sharing.
2. No calling or booking a ride.
3. No shared/multi-user accounts or login system — one device, each person types in their own name and info.
4. No medical advice beyond the numeric estimate.
5. No cloud sync or cross-device history — data lives only in the browser on the device used.
6. No native iOS App Store app. **Later:** a true native app is possible but requires a developer account and app review — out of scope for a first build.

## Data and integrations
Everything reads/writes locally in the browser (e.g., local storage) — no external systems, no accounts, no APIs.

Inputs, entered once per session: name, height, weight, age, gender.
Inputs, entered repeatedly per drink: drink type, size, ABV%, timestamp, and the driving gut-check answer.

Sensitivity: this is personal, alcohol-consumption data. It stays local to the device — nothing is uploaded anywhere — and access is locked to a private link and/or password shared only with Chris's circle.

Messiest part: ABV% and drink size will be a guess for non-standard drinks (mixed cocktails, craft beer). The app should offer presets for standard beer/wine/shot plus a custom-entry option, and auto-fill a default ABV% when the field is left blank.

## Success metrics
1. Still in active use after 30 days. Baseline: 0 (doesn't exist yet). Target: used on at least one drinking occasion in the past 30 days.
2. At least one instance where the tool's output changed a decision not to drive. Baseline: unknown. Target: at least 1 self-reported instance in the first month.

## Constraints
Personal project — no budget beyond free-tier hosting. Chris maintains it himself; no engineering support. Must work well as an installed home-screen web app in iPhone Safari. Access must be locked down — not a public, discoverable link. Simplest workable option is an unlisted URL and/or shared password, not a full account system.

## Assumptions I made
- The calculation uses the standard Widmark formula: weight, gender, alcohol consumed, and elapsed time only. Height and age are still captured and stored per drink-session for your own record-keeping, but do not feed the calculation in v1. Even with this standard formula, the result is an estimate, not a certified/legal BAC reading — the app should say so visibly.
- Default ABV% by drink type (used when the field is left blank): standard beer ~5%, wine ~12%, shot/liquor ~40%. Builder should confirm or adjust these defaults.
- "Locked down to my circle" means a simple shared password or unlisted link, not a full account/login system — full auth is more build time than a personal project needs.
- Session data persists via local storage on the device used, surviving app close/phone lock, but is not synced across devices.
- The "name" field lets multiple people (you, spouse, friends) use the same installed app one at a time by entering their own info, not simultaneously.
- Drink presets (standard beer/wine/shot) plus a custom-entry option, to reduce manual lookups.

## Open questions for the builder
- Confirm the app will visibly disclose that the Widmark-based result is an estimate, not a certified/legal BAC reading.
- Confirm the default ABV% values per drink type used when the field is left blank.
- Confirm whether only the 0.08 line should be shown, or whether lower thresholds (e.g., 0.05) should also be flagged.
- Confirm the technical approach for "locked down" access — password screen vs. unlisted link vs. something else.
- Confirm whether clearing data should be a manual button only, or should also auto-clear after a period of inactivity (e.g., the next morning).

## Suggested first build
A single-page web app: one-time personal info entry, a repeatable "add drink" form (presets + custom, timestamp auto-filled, driving gut-check toggle), a results panel showing under/over 0.08, exact BAC, and time-to-zero, plus a session log list below. Test it on one real night out — check whether the numbers feel trustworthy, whether logging a drink takes under 10 seconds, and whether the data survives your phone locking mid-session.
