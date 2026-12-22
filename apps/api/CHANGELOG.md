# @cuewise/api

## 0.5.0

### Minor Changes

- 97460e7: Settings → Inbox no longer lists emails; the Resend row names the inboxes that notify you.

### Patch Changes

- a4bd28a: Every device now asks you to reconnect a refused inbox.
- Updated dependencies [29d7e06]
- Updated dependencies [95a0fc1]
- Updated dependencies [8fb6a64]
- Updated dependencies [1855769]
- Updated dependencies [1dd5f57]
  - @cuewise/shared@1.32.0

## 0.4.1

### Patch Changes

- 5d66ffc: Allow the website's Cloudflare Pages previews to call the API from the browser.

## 0.4.0

### Minor Changes

- b0c65d9: The weather popover expands to a 14-day forecast with each day's chance of rain.

### Patch Changes

- Updated dependencies [f7f7b2d]
- Updated dependencies [035f823]
- Updated dependencies [b0c65d9]
  - @cuewise/shared@1.29.0

## 0.3.3

### Patch Changes

- Updated dependencies [db251cf]
- Updated dependencies [d449ce0]
  - @cuewise/shared@1.28.1

## 0.3.2

### Patch Changes

- Updated dependencies [0fb4598]
- Updated dependencies [51f01b9]
  - @cuewise/shared@1.28.0

## 0.3.1

### Patch Changes

- 5479fba: Cloud sync no longer loses an edit when a save fails.
- Updated dependencies [13b1c5c]
- Updated dependencies [669eb60]
- Updated dependencies [a3a8983]
  - @cuewise/shared@1.27.0

## 0.3.0

### Minor Changes

- 48ddcba: Cloud sync, concept cards and background photos are more reliable.

### Patch Changes

- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [1e93525]
  - @cuewise/shared@1.26.0

## 0.2.1

### Patch Changes

- 9786286: The weather popover's hourly strip now rolls into tomorrow instead of emptying out at the end of the day, and a window left open refreshes itself rather than keeping the reading it started with. A reading whose age can no longer be trusted says so and refreshes, instead of claiming it was updated just now — as does the calendar strip when its own last-sync time is unreadable.
- Updated dependencies [a2e35dc]
- Updated dependencies [9786286]
  - @cuewise/shared@1.25.1

## 0.2.0

### Minor Changes

- b215f72: Connect a new device by approving it from one you already have — no recovery code typing; a short code on both screens confirms it's really your device.
- 641ac48: An account export now includes the wrapped key envelopes, so it is no longer permanently undecryptable. Previously it held ciphertext and no key — unreadable even by the person who exported it.

### Patch Changes

- 340e2a5: Device pairing now stops straight away if the other device's key arrives damaged, instead of waiting out the full ten minutes.
- Updated dependencies [b215f72]
- Updated dependencies [641ac48]
- Updated dependencies [67744a5]
- Updated dependencies [340e2a5]
  - @cuewise/crypto@0.2.0
  - @cuewise/shared@1.25.0

## 0.1.6

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @cuewise/shared@1.21.0

## 0.1.5

### Patch Changes

- Updated dependencies [b96a7ae]
  - @cuewise/shared@1.20.0

## 0.1.4

### Patch Changes

- Updated dependencies [62e6a93]
- Updated dependencies [d5cd0b3]
  - @cuewise/shared@1.19.0

## 0.1.3

### Patch Changes

- Updated dependencies [0559dd2]
- Updated dependencies
- Updated dependencies [328ff4a]
  - @cuewise/shared@1.18.0

## 0.1.2

### Patch Changes

- Updated dependencies
  - @cuewise/shared@1.17.1

## 0.1.1

### Patch Changes

- Updated dependencies [374d7a8]
  - @cuewise/shared@1.17.0
