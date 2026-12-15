# Parity checklist: Expo app vs. the current app

Written from the current code before the rewrite (`client/src`, `server/src`). Every item is something a
member can do or see today. Each line names the screen and the test that prove it in the Expo app.

Results on 15 Dec 2026: `npx jest` → 16 suites, 127 tests, all passing · `npx tsc --noEmit` → no errors.

Legend: ✅ done and covered by a test · ☑️ built, but no automated test: still to check on a device · ⚠️ differs, see "Not matched exactly" in `README.md`.

## Screens and states

### Sign in and join (website: `JoinCard`, `SignIn`, `NativeSignIn`, `ProfileForm`, `PhotoManager`)
| | Item | Expo screen | Proof |
|---|---|---|---|
| ✅ | Stepper: Sign in → About you → Photos → Review | `src/app/join.tsx`, `components/join/Stepper.tsx` | `join-flow.test.tsx` |
| ✅ | "Request an *invitation*" + "Continue with Google" | `join.tsx` → `SignInButtons` | `join-flow.test.tsx` |
| ✅ | "Continue with Apple" on iOS only | `SignInButtons` (`Platform.OS === "ios"`) | `sign-in.test.tsx` |
| ✅ | Google ID token → `POST /api/auth/google { credential, app: true }` → token saved | `auth/signIn.ts` | `sign-in.test.tsx` |
| ✅ | Apple identity token → `POST /api/auth/apple { identityToken, firstName, app: true }` | `auth/signIn.ts` | `sign-in.test.tsx` |
| ✅ | Closing the sheet is not an error; Google "[code]" setup errors are shown | `auth/signIn.ts` | `sign-in.test.tsx` |
| ✅ | Email code sign-in only when `EXPO_PUBLIC_EMAIL_SIGNIN=true` | `SignInButtons`, `EmailSignIn` | `sign-in.test.tsx` |
| ✅ | About you: first name, @username (live availability check, 400 ms debounce), date of birth (18+), gender, who they'd like to meet, bio 0/300 | `components/join/ProfileForm.tsx` | `profile-form.test.tsx` |
| ✅ | Username help text: Checking… / Available / server error / default hint | `ProfileForm` | `profile-form.test.tsx` |
| ✅ | Date of birth: real date, not in the future, 18+ (same wording as the server) | `lib/identity.ts`, `ProfileForm` | `identity.test.ts`, `profile-form.test.tsx` |
| ✅ | Server errors shown as-is (e.g. "That username is taken") | `ProfileForm` | `profile-form.test.tsx` |
| ✅ | Photos: "Add your best three", 3 slots, main photo, tips, privacy note | `components/PhotoManager.tsx` | `photo-manager.test.tsx` |
| ✅ | "Let's update your photos" + "A note from the team" + "Send for review again" (disabled under 3 photos) | `join.tsx` | `join-flow.test.tsx` |
| ✅ | Review: "You're on the list, {name}." with the next session's time | `join.tsx` | `join-flow.test.tsx` |
| ✅ | Rejected: "Not this time" | `join.tsx` | `join-flow.test.tsx` |
| ✅ | "Signed in as … · Sign out" footer | `join.tsx` | `join-flow.test.tsx` |
| ☑️ | Approved members land on Tonight (tabs) | `src/app/index.tsx` | on a device (not yet done) |

### Tonight (website: `Room.tsx`) — rendered only from the server's `state`
| | Item | Expo screen | Proof |
|---|---|---|---|
| ✅ | Members only: not approved / fewer than 3 photos | `room/RoomBody.tsx` | `room-phases.test.tsx` |
| ✅ | `NO_SESSION`: "No session scheduled" | `RoomBody` | `room-phases.test.tsx` |
| ✅ | `NOT_STARTED`: "Doors open in" + countdown | `RoomBody`, `Countdown` | `room-phases.test.tsx`, `clock.test.tsx` |
| ✅ | Before the socket answers: schedule from `/sessions/next`; "Finding your table…"; connection error | `RoomBody` | `room-phases.test.tsx` |
| ✅ | `OUTSIDE`: "Take a seat", optional "someone in mind" @username, "Sit at their table" | `RoomBody` | `room-phases.test.tsx` |
| ✅ | Someone in mind: "Saving you a chair", re-asks every 4 s, "Take any seat instead", "Stop waiting" | `RoomBody` | `room-phases.test.tsx` |
| ✅ | Join errors shown (e.g. "No member has that username", age band) | `RoomBody` | `room-phases.test.tsx` |
| ✅ | `WAITING`: "Finding someone to write to" + seats | `RoomBody` | `room-phases.test.tsx` |
| ✅ | Session bar: Table NN, 10 seats meter, "N here", time left | `room/SessionBar.tsx` | `room-phases.test.tsx` |
| ✅ | `ROUND/INTRO`: partner name, age, bio, place, distance band, 3 photos (tap sides) | `room/IntroStage.tsx`, `PhotoGallery` | `room-phases.test.tsx` |
| ✅ | Letter: "Dear {name},", 1–500 characters, counter, starters, 60 s timer ring | `IntroStage` | `room-phases.test.tsx` |
| ✅ | "Seal and send" → `round:intro { text }`, error shown on failure | `IntroStage` | `room-phases.test.tsx` |
| ✅ | Sealed: "{name} is still writing…" / "Both letters are sealed. Opening…" | `IntroStage` | `room-phases.test.tsx` |
| ✅ | `ROUND/SWIPE`: their letter opens ("Opened together"), my letter folded below | `room/SwipeStage.tsx` | `room-phases.test.tsx` |
| ✅ | Private Yes / "Not for me" (30 s) → `round:vote { choice }`; drag the card too | `SwipeStage` | `room-phases.test.tsx` (buttons); drag on a device (not yet done) |
| ✅ | Voted: "Your answer is sealed. Waiting for {name}…" | `SwipeStage` | `room-phases.test.tsx` |
| ✅ | Match: wax seal stamps down, "It's mutual.", "Write to {name}", "Back to the table" | `room/MatchMoment.tsx` | `room-phases.test.tsx` |
| ✅ | No match / time ran out / partner left toast + "Finding someone new…" | `room/ResultToast.tsx` | `room-phases.test.tsx` |
| ✅ | `ENDED`: "That's the last post" + "Read your letters" | `RoomBody` | `room-phases.test.tsx` |
| ✅ | "Leave" while seated → `room:leave` | `tonight.tsx` header | `room-phases.test.tsx` |
| ✅ | "Reconnecting… your place in the room is kept." | `RoomBody` | `room-phases.test.tsx` |
| ✅ | Countdown and timers use `serverNow` (device clock may be wrong) | `lib/clock.ts` | `clock.test.tsx` |
| ✅ | Reconnect when the app returns to the foreground (20 s server grace) | `live/socket.ts` (AppState) | `socket.test.ts` |
| ✅ | `room:count` updates the head count without a full state | `live/useRoom.ts` | `socket.test.ts` |
| ✅ | Report or block from the round | `SafetyButton` in Intro/Swipe | `safety.test.tsx` |

### Letters and Chat (website: `Matches.tsx`, `Chat.tsx`)
| | Item | Expo screen | Proof |
|---|---|---|---|
| ✅ | "Freshly sealed · N" (no messages yet, "Write first →") | `src/app/(tabs)/letters.tsx` | `letters.test.tsx` |
| ✅ | "In correspondence": last message, "You: ", "Your turn", short time | `letters.tsx` | `letters.test.tsx` |
| ✅ | Empty: "No letters yet" + "Take a seat tonight" | `letters.tsx` | `letters.test.tsx` |
| ✅ | Reload on `matches:changed` | `letters.tsx` | `letters.test.tsx` |
| ✅ | Chat: older messages via `GET /matches/:id/messages`, live via `chat:message` | `src/app/chat/[id].tsx` | `chat.test.tsx` |
| ✅ | Send via `chat:send { matchId, body }`; on failure the text comes back with the error | `chat/[id].tsx` | `chat.test.tsx` |
| ✅ | Empty chat: "Dear {name}," + icebreakers | `chat/[id].tsx` | `chat.test.tsx` |
| ✅ | Day labels, times, grouping; @username and age in the header | `chat/[id].tsx` | `chat.test.tsx` (header), `identity.test.ts` (time formats); grouping on a device (not yet done) |
| ✅ | Chat closes when either blocks (`matches:changed` → 404 → back to Letters) | `chat/[id].tsx` | `chat.test.tsx` |
| ✅ | Report or block from chat | `SafetyButton` | `safety.test.tsx` |

### You (website: `Profile.tsx`)
| | Item | Expo screen | Proof |
|---|---|---|---|
| ✅ | Preview: "How your round partner sees you" | `src/app/(tabs)/you.tsx` | `you.test.tsx` |
| ✅ | Photos: add, remove, replace, "Make main" (`PUT /me/photos/order`) | `PhotoManager` | `photo-manager.test.tsx` |
| ✅ | Photos shrunk to ≤1600 px before a multipart upload to `POST /api/me/photos` | `lib/image.ts` | `photo-manager.test.tsx` |
| ✅ | Bio editor (300, "Saved") | `components/profile/BioEditor.tsx` | `you.test.tsx` |
| ✅ | Where you spend your days: College / Work / Hangout, suggestions from `/places`, Remove | `PlaceEditor.tsx` | `you.test.tsx` |
| ✅ | Location (optional): `PUT /me/location`, Remove, permission-denied message | `LocationEditor.tsx` | `you.test.tsx` |
| ✅ | Blocked list + Unblock (approved members) | `BlockedList.tsx` | `you.test.tsx` |
| ✅ | Status, I am a, I'd like to meet, Signed in as | `you.tsx` | `you.test.tsx` |
| ✅ | Delete account: type DELETE → `DELETE /api/me { confirm }` → signed out | `DeleteAccount.tsx` | `you.test.tsx` |
| ✅ | Sign out: token, socket, cached data and in-memory photos cleared | `auth/AuthProvider.tsx` | `auth.test.tsx` |
| ✅ | Links to Privacy and Terms | `you.tsx` | `you.test.tsx`, `join-flow.test.tsx` |

### Safety (website: `SafetyDialog.tsx`)
| | Item | Expo screen | Proof |
|---|---|---|---|
| ✅ | Menu: Report / Block | `components/SafetyButton.tsx` | `safety.test.tsx` |
| ✅ | Same six reasons as the server enum, optional details (1000) | `SafetyButton` | `safety.test.tsx` |
| ✅ | `POST /reports { userId, reason, details, roundId | matchId }`, `POST /blocks { userId }` | `SafetyButton` | `safety.test.tsx` |
| ✅ | Done texts ("Thanks for telling us", "{name} is blocked") | `SafetyButton` | `safety.test.tsx` |

### Other
| | Item | Expo screen | Proof |
|---|---|---|---|
| ✅ | Privacy and Terms, same text as `Legal.tsx` | `src/app/privacy.tsx`, `terms.tsx`, `content/legal.ts` | `legal.test.tsx` |
| ✅ | Weekly theme tokens from `GET /sessions/next` (default "Letters") | `theme/ThemeProvider.tsx` | `theme.test.tsx` |
| ✅ | Session picked by age band (`upcoming`), "Ages 18–25" label | `lib/ages.ts` | `identity.test.ts` |
| ✅ | Clock corrected from `/sessions/next` `serverNow` and every `state` | `lib/clock.ts` | `clock.test.tsx` |
| ✅ | Photos only through `/api/photos/:id?mt=<media token>`, memory-only cache | `api/photos.ts`, `components/Photo.tsx` | `api.test.ts`, `auth.test.tsx` (cache cleared on sign-out) |
| ✅ | Haptics on sending a letter, voting and a match | `lib/haptics.ts` | `room-phases.test.tsx` |
| ☑️ | Motion respects Reduce Motion | `lib/motion.ts` (every animation uses `ReduceMotion.System`) | on a device (not yet done) |

## Every REST call the member app makes
| Method | Path | Used by |
|---|---|---|
| GET | `/api/sessions/next` | theme, schedule, clock |
| POST | `/api/auth/google` `{ credential, app: true }` | sign in |
| POST | `/api/auth/apple` `{ identityToken, firstName?, app: true }` | sign in (iOS) |
| POST | `/api/auth/email/start` `{ email }` / `/api/auth/email/verify` `{ email, code, app: true }` | hidden email sign-in |
| GET | `/api/auth/socket-token` | socket auth |
| GET | `/api/auth/media-token` | photo links |
| POST | `/api/auth/logout` | sign out |
| GET | `/api/me` | everything |
| PUT | `/api/me/profile` `{ firstName, username, birthDate, gender, interestedIn, bio }` | About you |
| GET | `/api/me/username-check?name=` | About you |
| PUT | `/api/me/bio` `{ bio }` | You |
| PUT | `/api/me/place` `{ kind, name }` / `{ kind: null }` | You |
| GET | `/api/places?kind=&q=` | You |
| PUT / DELETE | `/api/me/location` `{ lat, lng }` | You |
| POST | `/api/me/photos` (multipart `photo`) | photos |
| DELETE | `/api/me/photos/:id` | photos |
| PUT | `/api/me/photos/order` `{ ids }` | photos |
| POST | `/api/me/resubmit` | Better photos |
| GET | `/api/photos/:id?mt=` | every photo |
| GET | `/api/matches` | Letters |
| GET | `/api/matches/:id/messages` | Chat |
| POST | `/api/blocks` `{ userId }` · GET `/api/blocks` · DELETE `/api/blocks/:userId` | Safety, You |
| POST | `/api/reports` `{ userId, reason, details?, roundId?, matchId? }` | Safety |
| DELETE | `/api/me` `{ confirm: "DELETE" }` | Delete account |

## Every socket event
| Direction | Event | Payload |
|---|---|---|
| → | `room:join` | `{ near? }` → ack `{ ok, error?, waiting? }` |
| → | `room:leave` | `{}` |
| → | `round:intro` | `{ text }` (1–500) |
| → | `round:vote` | `{ choice: "LIKE" \| "PASS" }` |
| → | `chat:send` | `{ matchId, body }` (1–2000) |
| ← | `state` | `RoomState` (also on every connect) |
| ← | `room:count` | `{ roomId, memberCount }` |
| ← | `round:ended` | `{ roundId, outcome, matchId?, partnerName, partnerLeft }` |
| ← | `chat:message` | `Message` |
| ← | `matches:changed` | — |
| ← | `connect_error` `not_allowed` | "Only approved members can join rooms." |
