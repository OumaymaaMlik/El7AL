# UI/UX bug report: status on 15 December 2026

Report: "El 7al UI/UX bug report (web and mobile)". Nothing below is committed, pushed or built into a new app yet.

Checks after the changes: full project check passes, server tests 184/184, website and mobile app opened in a browser with no JavaScript errors. **Nothing was tested on a real iPhone or Android phone.**

## Fixed

| Area | Items |
|---|---|
| Website | W-01 to W-06, W-08 to W-14, W-17 to W-19, W-21, W-22, W-24 to W-26, W-28, W-30 to W-33 |
| Live site (artisan) | L-01, L-02, L-03, L-06, L-10 (amount), L-11, L-12, L-14, L-15 |
| Live site (client) | C-01, C-02, C-03, C-06, C-09, C-10 |
| Full job test | J-01, J-02, J-03, J-04, J-06, J-08, J-09, J-13 (also I-15) |
| Mobile code | M-03, M-04, M-07 to M-10, M-18 to M-21, M-24 to M-27, M-29, M-32 |
| Already fixed in later code | M-01, M-02, M-06, M-12, M-16, M-17, M-22, M-31 |
| iPhone | I-03, I-09, I-11, I-12, I-13 (wording), I-14 |

## Fixed, but needs a real phone to confirm
I-01 and I-02 (keyboard on sign-in and sign-up), M-13 (second window on iPhone), M-14 (Android keyboard), M-15, M-30.

## Partly fixed

| Item | What is left |
|---|---|
| W-07 | The "go online" button on the empty list still answers with an error message when blocked |
| W-15 | The artisan's home map still re-centres on each GPS update |
| W-16 | The offer window still closes when changing page |
| W-20, C-05, L-07 | Profile pages are translated. Tracking, sign-up, admin and several pop-ups are still French. Service names are not translated |
| W-23 | Double clicks are ignored, but the buttons show no spinner |
| W-29 | The tab bar and the request window keep their old dark colours |
| M-05 | Android Back during the artisan search is not handled |
| M-11 | Switching to or from Arabic still needs a manual restart |
| M-23, M-28 | Some auth screens can still pile up; a few French texts remain |
| L-05 | New website addresses follow the chosen language; the phone app does not |
| L-09, C-08 | Badge renamed and icons matched; other wording differences remain |
| L-13 | New icon; the 5-second grey block remains |
| J-10, J-12 | Page no longer jumps to the chat and uses a 24 h clock; grey block remains |
| I-08, I-10 | Password placeholders and plural fixed; French e-mail placeholder and header overlap remain |

## Not done

| Item | Why |
|---|---|
| W-27 | Landing-page search still ignores what was typed |
| L-04 | Old jobs keep the coordinates that were saved |
| L-08 | Map position came from the test browser; check on a phone |
| C-04, I-05, I-06, I-07 | Loading blocks and animations; need a phone to reproduce |
| C-07 | Could not find the cause in the code |
| C-11, I-04 | Phone field looks editable; Arabic language picker layout |
| J-05 | Missing "accepted" notification not investigated |
| J-07 | The second window stays as a confirmation, now with the address placed on the map |

## Your decision
- **L-16, J-11:** should the phone number stay visible after a job ends?

## Behaviour that changed
- A client or an artisan can cancel a job at any step before it is completed. Once an artisan has accepted, they must give a reason, and the cancellation appears in the admin's reports to be verified.
- A search reaches 5 km first, 10 km after 20 seconds and 25 km after 40 seconds, never beyond the artisan's own radius.
- "Unblock" no longer activates an artisan who was never verified.
- A typed address is located on the map instead of using central Tunis.
- At most one delay alert per job.
