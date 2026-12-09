# Bug Report: El 7al mobile app 1.0.0 (Android build 7, iOS build 8)

**Date:** 3 December 2026 · **Stack:** Expo SDK 54, React Native 0.81, expo-router 6 · **Orientation:** portrait
**Scope:** code review of `apps/mobile` (plus the server's login rule), using the mobile-app-bug-hunter scanner and checklists. Nothing was reproduced on a phone for the original review. Fixes were added afterwards.

## Summary

| Severity | Count | Fixed | Proposed |
|---|---|---|---|
| Critical | 0 | 0 | 0 |
| High | 10 | 10 | 0 |
| Medium | 7 | 6 | 1 (BUG-014) |
| Low | 4 | 4 | 0 |

**Fix status (3 December, after your test notes):** 20 of 21 are fixed in the code and still need a test on a phone. BUG-014 needs an error-reporting key from you. Following your note, sign-in is by e-mail only (this replaces the phone-number fix proposed in BUG-004).

**Fix these three first:**
1. BUG-001 and BUG-002: back button and signed-out screens (one fix covers both).
2. BUG-004: signing in with a phone number fails.
3. BUG-005 and BUG-006: forms that cannot be reached because of small screens or the keyboard.

**Confidence:** "Confirmed in code" means the cause is visible in the source. "Likely" means it depends on the device and must be checked on a phone.

## High

### BUG-001 · Back button returns to Welcome or Login after signing in
- **Category:** Navigation · **Platform:** both (Android back, iOS swipe)
- **Location:** `src/features/auth/hooks/useLogin.ts:47`, `useRegisterWizard.ts:161,180`, `screens/WelcomeScreen.tsx:175-179`
- **Confidence:** Confirmed in code
- **Steps:** Welcome → Log in → sign in → press Back.
- **Expected:** the app closes or stays on Home. **Actual:** Welcome appears again, although signed in. Same after sign-up ("documents sent" page).
- **Root cause:** Welcome *pushes* Login, and signing in only *replaces* Login. Welcome stays underneath.
- **Fix:** in `app/_layout.tsx`, guard the routes with `Stack.Protected` (signed-in screens versus sign-in screens), so history is cleared when the session changes. · **Status:** Fixed, to test on a phone

### BUG-002 · When the session ends, the app stays on signed-in screens
- **Category:** Navigation / State · **Platform:** both
- **Location:** `src/services/http/client.ts` (calls `logout()` only), `app/(tabs)/_layout.tsx`
- **Confidence:** Confirmed in code
- **Steps:** an admin blocks the account, or the session expires, while the app is open.
- **Actual:** the user is signed out but remains on the same screens, which then show errors or empty data.
- **Fix:** same route guard as BUG-001. · **Status:** Fixed, to test on a phone

### BUG-003 · A weak connection can sign the user out
- **Category:** State / Network · **Platform:** both
- **Location:** `src/services/http/session.ts:13-23`, `client.ts` (`renewToken`)
- **Confidence:** Confirmed in code
- **Steps:** the access token has expired and the network drops while it is being renewed.
- **Actual:** any renewal error, including no network or a timeout, is treated as "session refused" and logs the user out.
- **Fix:** log out only when the server answers that the token is refused (401/403). On network errors, keep the session and retry later. · **Status:** Fixed, to test on a phone

### BUG-004 · Signing in with a phone number fails unless typed as +216XXXXXXXX
- **Category:** Validation · **Platform:** both (check the website too)
- **Location:** `src/features/auth/hooks/useLogin.ts:45`; server `modules/auth/auth.service.ts` (`loginUser`)
- **Confidence:** Confirmed in code
- **Steps:** sign in with `22 123 456` or `22123456`.
- **Actual:** "invalid credentials", because the server compares the text exactly with the stored `+216…` number. An e-mail typed with capital letters fails the same way.
- **Fix:** on the server, normalise the identifier (remove spaces, add `+216` to 8 digits, lower-case e-mails). One fix serves mobile and web. Check password reset for the same rule. · **Status:** Fixed, to test on a phone

### BUG-005 · Long bottom sheets cannot scroll
- **Category:** Layout · **Platform:** both · **Conditions:** small phones, large text, keyboard open
- **Location:** `src/shared/ui/BottomSheet.tsx`; affects edit profile, change password, category form, report a problem, change RIB
- **Confidence:** Confirmed in code (no scroll view or maximum height); visibility depends on the phone
- **Actual:** the top fields or the Save button can be pushed off screen.
- **Fix:** in the shared sheet, limit its height and put the content in a `ScrollView` with `keyboardShouldPersistTaps="handled"`. · **Status:** Fixed, to test on a phone

### BUG-006 · Keyboard can cover fields and buttons on Android
- **Category:** Keyboard · **Platform:** Android (edge-to-edge)
- **Location:** `chat/screens/ChatScreen.tsx:83`, `wallet/components/PayForm.tsx:47`, `home/components/RequestSheet.tsx:72`, `shared/ui/Dialog.tsx:36`, `chat/components/ChatDrawer.tsx:24`
- **Confidence:** Likely, verify on a phone
- **Root cause:** `KeyboardAvoidingView` has no behaviour on Android (`undefined`), and with edge-to-edge the window no longer resizes by itself.
- **Fix:** one shared keyboard-aware wrapper (for example `react-native-keyboard-controller`, which needs a new build). · **Status:** Fixed, to test on a phone

### BUG-007 · Android back during sign-up or password reset loses everything
- **Category:** Navigation · **Platform:** Android (iOS swipe too)
- **Location:** `auth/screens/RegisterScreen.tsx`, `ForgotPasswordScreen.tsx`
- **Confidence:** Confirmed in code (only the on-screen arrow goes back one step)
- **Steps:** reach step 3 of sign-up → press the phone's Back button.
- **Actual:** the whole form closes and what was typed is lost.
- **Fix:** handle the system back with the same function as the on-screen arrow, and disable the swipe gesture on later steps. · **Status:** Fixed, to test on a phone

### BUG-008 · Android back with a conversation open leaves the chat tab
- **Category:** Navigation · **Platform:** Android
- **Location:** `chat/screens/ChatScreen.tsx`, `chat/hooks/useDiscussion.ts`
- **Confidence:** Confirmed in code (the conversation is a layer, not a screen, and Back is not handled)
- **Fix:** while a conversation is open, make Back call `discussion.close`. · **Status:** Fixed, to test on a phone

### BUG-009 · Photo uploads give up after 8 seconds
- **Category:** Network · **Platform:** both · **Conditions:** 3G or weak signal
- **Location:** `src/services/http/client.ts:12`
- **Confidence:** Confirmed in code
- **Actual:** the identity card and transfer receipt uploads share the 8-second limit. On a slow network the artisan cannot sign up or send a receipt.
- **Fix:** allow 60 seconds for uploads, reduce photo size before sending, and show progress. · **Status:** Fixed, to test on a phone

### BUG-010 · A new password looks saved but is not
- **Category:** Validation / State · **Platform:** both
- **Location:** `profile/components/ChangePasswordSheet.tsx`, `profile/hooks/useEditProfile.ts` (`confirmNewPassword`, `performSave`)
- **Confidence:** Confirmed in code
- **Steps:** Profile → Edit → Password → fill the new password → "Validate".
- **Actual:** the window only closes. The password changes only if the profile is then saved, and if the old password was left empty the change is silently ignored.
- **Fix:** require the old password and send the change from this window, with a success or error message. · **Status:** Fixed, to test on a phone

## Medium

| ID | Problem | Location | Confidence | Proposed fix |
|---|---|---|---|---|
| BUG-011 | If the profile photo upload fails, the phone's local file path is saved as the photo, so nobody else can see it. | `useEditProfile.ts` (`pickAvatar`) | Confirmed in code | Keep the old photo and show an error. |
| BUG-012 | Edit profile has no field checks (empty name, wrong e-mail), and changing the e-mail shows no loading state, so repeated taps send several codes. | `EditProfileSheet.tsx`, `useEditProfile.ts` (`save`) | Confirmed in code | Check fields before sending; block the button while sending. |
| BUG-013 | Tapping a phone notification does not open the related job, chat or payment page. | no notification response listener in the app | Confirmed in code | Listen for taps (including when the app was closed) and route by type. |
| BUG-014 (**open**) | Crashes on testers' phones are not reported: the store builds have no error-reporting key. | `eas.json`, `src/services/monitoring.ts` | Confirmed in code (unless set elsewhere in Expo) | Add the Sentry key to the build settings, and declare it in the store privacy forms. |
| BUG-015 | Forgot password: with an empty field the button does nothing, and the format is not checked. | `useForgotPassword.ts` (`sendCode`) | Confirmed in code | Show a message under the field. |
| BUG-016 | The fees notice ignores Back and offers no way to sign out. An artisan who does not accept is stuck. | `wallet/components/ProviderTermsGate.tsx` | Confirmed in code | Add "Sign out". |
| BUG-017 | Going "home" from the payment page or a notification may stack a second copy of the tabs, so Back walks through old screens. | `useToastController.ts`, `useNotificationNavigation.ts` | Likely, verify on a phone | Use `router.dismissTo` or `navigate` instead of `push`. |

## Low

| ID | Problem | Location | Confidence |
|---|---|---|---|
| BUG-018 | After a password reset there are two Login screens in the history. | `useForgotPassword.ts` | Confirmed in code |
| BUG-019 | The keyboard "Next" key does not move to the next field, and most fields have no autofill hints. | `LoginScreen.tsx`, `IdentityStep.tsx`, password sheets | Confirmed in code |
| BUG-020 | The change-password window is in French only. | `ChangePasswordSheet.tsx` | Confirmed in code |
| BUG-021 | Android 16 tablets and foldables ignore the portrait lock; screens were not designed for it. | whole app | Likely, verify on a device |

## Scanner results that are not bugs
- "No double-submit guard" in `auth.api.ts`: false alarm, the guards live in the screens' hooks.
- Navigation to the job screen after an artisan accepts (`registerMissionSocketHandlers.ts:75`): intended.
- Most "scroll view without tap handling" hits are on lists without text fields.

## Systemic recommendations
1. One route guard on sign-in state (BUG-001, 002, 018).
2. One scrolling, keyboard-aware bottom sheet and screen wrapper (BUG-005, 006).
3. One shared "system back" helper for steps and overlays (BUG-007, 008).
4. Normalise phone numbers and e-mails on the server (BUG-004).
5. Turn on crash reporting before widening the test group (BUG-014).

## Manual test plan (needs real phones)

| Area | Devices / settings | Steps | Pass? |
|---|---|---|---|
| Back after sign-in and sign-out | Android gestures and 3 buttons; iPhone swipe | Sign in, press Back; sign out, press Back |when i sing in on the profile page if i pres back it get me sing in page |
| Back inside flows | Android | Sign-up step 3, reset step 3, open chat: press Back |fail  |
| Phone sign-in | any | `22123456`, `22 123 456`, `+21622123456`, e-mail with capitals |no need for sing in with mobile only email sing in  |
| Keyboard | small Android (about 360×640), iPhone SE | Last field of each form, chat, receipt page, rating | keyboard some time block the inputs |
| Layout | small phone, largest system text and display size, Arabic | Visit every screen and every bottom sheet |make them responsove for each reoslutions  |
| Forms | any | Empty, spaces only, very long text, emoji, tap Save twice | |
| Network | airplane mode, 3G | Upload a photo, send a request, return after 15 minutes | |
| Notifications | app open, in background, closed | Tap each notification | |

## Not checked
- Nothing was run on a physical device or emulator for this report.
- The website was not audited, apart from the shared login rule.
- Arabic wording and right-to-left layout were not reviewed.
- Small-screen layout fixes made on 2 December were checked only in a browser at 320 and 360 px wide.
