# CURA reception design

M7.1 refines the locally verified M7 baseline at `70adbc1`. The patient sees Paperfern Clinic first and CURA by Foretyx beside the clinic identity. The evergreen reception header is the visual anchor. Its fern mark appears once and its status describes automated reception, a request to test staff, or a received staff reply.

## Typography and color

| Role | Implementation |
| --- | --- |
| Clinic heading | Manrope variable, 28–34 px desktop and 21–24 px mobile, weight 730. |
| Reception and panel headings | Manrope, about 18 px, weight 710. |
| Reading and controls | Geist variable, chat 15–16 px, composer 16 px, supporting copy about 13–14 px. Chat line height is 1.5. |
| Time and references | Tabular timestamps at about 12 px. References use the platform monospace and stay selectable. |

The Latin variable fonts are bundled and served through `next/font/local` with swap behavior. System font fallback covers characters outside the bundled subsets, including the rupee sign. License files are in [src/app/fonts](../../src/app/fonts/). [Manrope](https://fonts.google.com/specimen/Manrope) · [Geist](https://fonts.google.com/specimen/Geist) · [Next.js local fonts](https://nextjs.org/docs/app/api-reference/components/font)

| Token | Value | Use |
| --- | --- | --- |
| Evergreen | `#15483D` | Reception header and high-emphasis identity |
| Interactive green | `#216C57` | Primary action, selection, focus |
| Canvas / surface | `#F4F6F4` / `#FFFFFF` | Page and reading surfaces |
| Conversation / outgoing | `#F0F4F1` / `#DEF1E5` | Transcript and patient messages |
| Primary / secondary text | `#172923` / `#52675E` | Reading and supporting copy |
| Borders / warning | `#DCE5DF` / `#FFF6DF` | Dividers and synthetic-data warning |

The primary text on white measures 15.24:1, secondary text 6.07:1, and white on the primary action 6.27:1. The evergreen header measures 10.36:1 for the title and 8.42:1 for supporting text. The warning copy measures 9.60:1.

## Interaction decisions

| M7 | M7.1 | Reason |
| --- | --- | --- |
| Separate picker instances owned the doctor, date, slots, period, and time. | One in-memory reducer owns the draft. The sheet and rail present that same state. | Closure and resizing preserve selections. A response started for an older revision leaves newer selections alone. |
| Generated chat turns and slot replies showed ISO dates to patients. | New turns use readable weekday and month labels. The ISO date remains in message metadata, booking operations and audit data. Existing transcript text is preserved. | The patient reads a familiar date and the server validates the canonical value. |
| A generic date prompt followed some scheduling mistakes. | The conversation gives guidance for ambiguous, past, closed, malformed and out-of-window dates. It searches validated slots for relative dates and time preferences and offers handover after repeated misunderstandings during a draft. | The patient can continue from the reply. Alternatives require a choice and the appointment still requires explicit confirmation. |
| Generic actions sat below a mostly empty transcript. | Four starter actions sit beneath the welcome message. Doctor choices and links to the visit picker appear where the server asks for those details. | The contextual controls stay close to the matching message. Typing still works. |
| Each bubble printed a sender and timestamp with its own avatar. | Adjacent messages from the same sender share the visible sender and timestamp treatment. The reader can still select text, navigate the log by keyboard and jump to the latest message. | Less repetition while preserving who spoke and when. |
| Most surfaces had the same card treatment. | The transcript has the evergreen header. The schedule and clinic details share a single desktop rail with a divider. On mobile the sheets keep Radix focus and dismissal behavior. | The two working areas have distinct hierarchy. |
| The operator saw mostly raw event strings and unformatted lines. | Restricted conversation rows show roles and times. Booking history has status, revision and a masked reference suffix. Audit labels use plain language alongside the exact stored event keys. | Staff can follow the record while preserving the original audit vocabulary. |

The picker shows server-returned availability for the selected doctor and date. Manual changes invalidate dependent time selections. Refreshing lets the patient recheck availability and keeps the selected time when it is still offered. Continuing from a list older than two minutes refreshes it before proceeding. Chat requests may prepare proposals. The existing authorized confirmation route commits booking, rescheduling and cancellation. The app keeps drafts in React memory and the server session.

## Motion and accessibility

| Feedback | Timing and behavior |
| --- | --- |
| Press and hover | 100 ms press, 140 ms hover feedback. Button text and background switch together when its enabled state changes to preserve contrast. Ripple follows an activation and fades within 240 ms. |
| Selection | 170 ms color and time-period highlight transitions. |
| Message arrival | 190 ms opacity and 4 px translation on newly received messages. History loads at rest. |
| Mobile sheets | 250 ms entrance and 200 ms dismissal. Radix retains the dialog semantics and focus behavior. |
| Copy and confirmation | A 240 ms icon swap or success reveal. Toasts communicate the actual action result. |

Reduced motion removes message and press movement and keeps explicit status text. The mobile frame sizes to the dynamic viewport and safe-area insets. When the keyboard changes the visual viewport, the focused composer can scroll into view. At short heights the document can scroll naturally. Controls keep full touch targets. Error and pending text lives beside the relevant action. The focus indicator, message accessibility labels, skip link, keyboard date picker, labelled radio choices and sheet focus restoration are visible in the implementation.

The date interpreter is intentionally bounded to supported English forms. Numeric date order and conflicting dates require clarification. Rescheduling keeps the verified doctor. A change to a different doctor requires a separate cancellation and booking. Availability can change between a check and confirmation, so the server rechecks each mutation.

## Components and applied skills

- Frontend Design set the point of emphasis and type hierarchy. UI/UX Pro Max informed the mobile viewport and focus decisions. UI Craft informed the compact record layout, in-context recovery, token reuse and screenshot review.
- shadcn and ReUI guided the existing Radix Calendar, Popover, Sheet, MessageScroller, Message, Bubble and the restricted timeline. The [M7 source and license inventory](../m7/COMPONENTS.md) identifies the upstream examples.
- Magic UI informed the restrained send ripple. Animate UI informed the press, selection, sheet and reply timings using the installed Motion package and CSS. The staggered slot entrance and decorative text shimmer were removed.
- Web Interface Guidelines guided the keyboard, input naming, focus, limited motion and responsive review. The browser evidence and limitations are recorded in [PROGRESS.md](../PROGRESS.md).

The package manifest and lockfile keep the M7 dependencies. The only bundled additions outside application and test code are the two variable font files and their OFL notices.

## Before and after

Captures are from local M7 and M7.1 builds, at desktop 1440 × 900 and mobile 390 × 844. The walkthrough uses the fictional fixture roster and a synthetic booking, then cancels it.

| State | Before | After |
| --- | --- | --- |
| Desktop reception | [Before](screenshots/before-desktop-reception.png) | [After](screenshots/after-desktop-reception.png) |
| Mobile reception | [Before](screenshots/before-mobile-reception.png) | [After](screenshots/after-mobile-reception.png) |
| Empty conversation | [Before](screenshots/before-empty-conversation.png) | [After](screenshots/after-empty-conversation.png) |
| Active conversation | [Before](screenshots/before-active-conversation.png) | [After](screenshots/after-active-conversation.png) |
| Doctor selection | [Before](screenshots/before-doctor-selection.png) | [After](screenshots/after-doctor-selection.png) |
| Calendar | [Before](screenshots/before-calendar.png) | [After](screenshots/after-calendar.png) |
| Available slots | [Before](screenshots/before-available-slots.png) | [After](screenshots/after-available-slots.png) |
| Appointment confirmation | [Before](screenshots/before-confirmation.png) | [After](screenshots/after-confirmation.png) |
| Rescheduling | [Before](screenshots/before-rescheduling.png) | [After](screenshots/after-rescheduling.png) |
| Cancellation | [Before](screenshots/before-cancellation.png) | [After](screenshots/after-cancellation.png) |
| Validation error | [Before](screenshots/before-validation-error.png) | [After](screenshots/after-validation-error.png) |
| Mobile clinic details | [Before](screenshots/before-mobile-clinic-details.png) | [After](screenshots/after-mobile-clinic-details.png) |
| Mobile scheduling sheet | [Before](screenshots/before-mobile-scheduling.png) | [After](screenshots/after-mobile-scheduling.png) |
| Human handover | [Before](screenshots/before-handover.png) | [After](screenshots/after-handover.png) |
| Restricted operator timeline | [Before](screenshots/before-operator-timeline.png) | [After](screenshots/after-operator-timeline.png) |
