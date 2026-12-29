# M7 component provenance

The baseline is the M6 staging runtime at `0d8b9e7`. The local branch starts at `6d1eebd`, which adds staging documentation to that runtime. CURA uses one light token set in [globals.css](../../src/app/globals.css), the existing shadcn Radix configuration, and individual component adaptations. Registry demo data, card chrome, styling systems, and features beyond the reception workflow were removed during adaptation.

| Component and upstream source | License | CURA integration | Runtime requirements used here |
| --- | --- | --- | --- |
| [ReUI Message Scroller 1](https://reui.io/components/message-scroller/c-message-scroller-1) · [example registry](https://reui.io/r/radix-nova/c-message-scroller-1.json) · [primitive registry](https://ui.shadcn.com/r/styles/radix-nova/message-scroller.json) | MIT | [Message scroller](../../src/components/ui/message-scroller.tsx) and [patient chat](../../src/components/patient-chat.tsx). Bounded viewport, automatic following near the end, preserved reading position, and a jump control outside the viewport. | `@shadcn/react/message-scroller`, Lucide |
| [ReUI Two-sided Conversation](https://reui.io/components/message/c-message-1) · [example registry](https://reui.io/r/radix-nova/c-message-1.json) | MIT | [Message and Bubble](../../src/components/ui/message.tsx). Outgoing messages use `align="end"` and role-specific styling. | React, Tailwind |
| [Preline Chat Bubbles](https://preline.co/docs/components/chat-bubbles.html) · [license](https://preline.co/license.html) | Free components under MIT and Preline Fair Use terms | [Patient chat](../../src/components/patient-chat.tsx). Sender label, reception/operator avatar, and persisted IST timestamp in the two-sided rows. | React, Tailwind |
| [SmoothUI AI Prompt Input](https://smoothui.dev/docs/components/ai-prompt-input) · [registry](https://smoothui.dev/r/ai-prompt-input.json) | MIT | [Prompt input](../../src/components/prompt-input.tsx). Bounded textarea resize and Enter-to-send with Shift+Enter and IME support. | React, Lucide |
| [Magic UI Ripple Button](https://magicui.design/docs/components/ripple-button) · [registry](https://magicui.design/r/ripple-button.json) | MIT | [Send feedback](../../src/components/ui/animated-feedback.tsx). A bounded ripple begins at the pointer or the center for a keyboard activation and clears after it completes. | React, Motion |
| [Kibo UI Choicebox](https://www.kibo-ui.com/components/choicebox) · [registry](https://www.kibo-ui.com/r/choicebox.json) | MIT | [Doctor choices](../../src/components/ui/choicebox.tsx) use Radix radio behavior, names, specialties, and fictional consultation fees. | Radix Radio Group |
| [Watermelon UI Schedule Date](https://ui.watermelon.sh/animated-components/schedule-date) · [registry](https://registry.watermelon.sh/r/schedule-date.json) | MIT | [Scheduling panel](../../src/components/schedule-visit.tsx). The panel, picker and action footer are adapted to a single appointment date. The clinic service supplies the slot choices. | React, Tailwind |
| [shadcn Calendar and Popover](https://ui.shadcn.com/docs/components/radix/date-picker) · [calendar registry](https://ui.shadcn.com/r/styles/radix-nova/calendar.json) · [popover registry](https://ui.shadcn.com/r/styles/radix-nova/popover.json) | MIT | [Calendar](../../src/components/ui/calendar.tsx), [Popover](../../src/components/ui/popover.tsx). One selectable date, IST calendar boundaries, keyboard grid, and focus restoration. | React DayPicker, Radix Popover, Lucide |
| [Motion Primitives Animated Background](https://motion-primitives.com/docs/animated-background) · [registry](https://motion-primitives.com/c/animated-background.json) | MIT | [Time-period selector](../../src/components/schedule-visit.tsx) uses a shared-layout highlight only for the active Morning or Afternoon button. | Motion |
| [SmoothUI Dot Morph Button](https://smoothui.dev/docs/components/dot-morph-button) · [registry](https://smoothui.dev/r/dot-morph-button.json) | MIT | [Pending and confirmed booking feedback](../../src/components/ui/animated-feedback.tsx). The proposal has a pending dot and a successful persisted booking card has a check mark. | Motion, Lucide |
| [SmoothUI Button Copy](https://smoothui.dev/docs/components/button-copy) · [registry](https://smoothui.dev/r/button-copy.json) | MIT | [Reference copy](../../src/components/ui/animated-feedback.tsx). The control keeps a stable name, reports clipboard success or failure through Sonner, and resets its icon. | Clipboard API, Motion, Lucide, Sonner |
| [Motion Primitives Animated Group](https://motion-primitives.com/docs/animated-group) · [registry](https://motion-primitives.com/c/animated-group.json) | MIT | [Slot entrance](../../src/components/ui/animated-feedback.tsx). A short stagger runs for the returned group and is skipped with reduced motion. | Motion |
| [Motion Primitives Text Shimmer](https://motion-primitives.com/docs/text-shimmer) · [registry](https://motion-primitives.com/c/text-shimmer.json) | MIT | [Pending response](../../src/components/ui/animated-feedback.tsx). One shimmer pass while an actual request is in flight. | Motion |
| [Eldora Animated Badge](https://www.eldoraui.site/docs/components/animated-badge) · [registry](https://www.eldoraui.site/r/animated-badge.json) | MIT | [Handover feedback](../../src/components/ui/animated-feedback.tsx). The request badge follows the persisted support request. The reply badge follows an operator message. New events receive a finite entrance. | Motion, Lucide |
| [Kibo UI Banner](https://www.kibo-ui.com/components/banner) · [registry](https://www.kibo-ui.com/r/banner.json) | MIT | [Synthetic-data warning](../../src/components/ui/banner.tsx). Graphic and text slots with a persistent warning for patients and operators. | React, Lucide |
| [ReUI Timeline Basic](https://reui.io/components/timeline/c-timeline-1) · [example registry](https://reui.io/r/radix-nova/c-timeline-1.json) | MIT | [Timeline markup](../../src/components/ui/timeline.tsx) in the [authorized operator view](../../src/components/operator-view.tsx). Uses existing event timestamps, outcomes, and order. | React, Tailwind |
| [shadcn Sheet](https://ui.shadcn.com/docs/components/radix/sheet) · [registry](https://ui.shadcn.com/r/styles/radix-nova/sheet.json) | MIT | [Mobile sheets](../../src/components/ui/sheet.tsx). A bottom placement with the Radix dialog title, description, focus trap, and close control. | Radix Dialog, Lucide |
| [shadcn Sonner](https://ui.shadcn.com/docs/components/radix/sonner) · [registry](https://ui.shadcn.com/r/styles/radix-nova/sonner.json) | MIT | [Notifications](../../src/components/ui/sonner.tsx) for reference copying and completed appointment actions. The toaster uses the same light tokens as the chat. | Sonner, Lucide |

[Dqnamo Dynamic Button](https://www.dqnamo.com/lab/dynamic-button) informed the stable action and the changing icon. [60fps.design Swiggy chat response loading](https://60fps.design/shots/swiggy-chat-response-loading-animation) informed the placement of genuine pending feedback directly above the composer. Both were reviewed as interaction references.

## Dependencies

The lockfile adds `@radix-ui/react-dialog`, `@radix-ui/react-popover`, `@radix-ui/react-radio-group`, `@shadcn/react`, `lucide-react`, `motion`, `react-day-picker`, and `sonner`. The accessibility browser test uses the new dev dependency `@axe-core/playwright`. DayPicker brings `date-fns` transitively. The shared Motion package covers the selected animation components. Existing React, Next.js, Tailwind, and shadcn versions and styling conventions were retained.

## License notices

MIT component sources and adaptations include the following notices.

- Copyright (c) 2025 Keenthemes Inc ([ReUI](https://github.com/keenthemes/reui/blob/main/LICENSE.md))
- Copyright (c) 2023 shadcn ([shadcn/ui](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md))
- Copyright (c) 2024 Eduardo Calvo ([SmoothUI](https://github.com/educlopez/smoothui/blob/main/LICENSE))
- Copyright (c) Magic UI ([Magic UI](https://github.com/magicuidesign/magicui/blob/main/LICENSE.md))
- Copyright (c) 2023 — Present shadcnblocks ([Kibo UI](https://github.com/shadcnblocks/kibo/blob/main/license.md))
- Copyright (c) 2026 Watermelon Platform Contributors ([Watermelon UI Schedule Date](https://ui.watermelon.sh/animated-components/schedule-date))
- Copyright (c) 2024 ibelick ([Motion Primitives](https://github.com/ibelick/motion-primitives/blob/main/LICENCE.md))
- Copyright (c) Mudunuri Bhaskara Karthikeya Varma ([Eldora UI](https://github.com/karthikmudunuri/eldoraui/blob/main/LICENSE.md))

The Preline example uses the terms in the [Preline license](https://preline.co/license.html).

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
