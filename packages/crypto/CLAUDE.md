# @cuewise/crypto

- Never implement a primitive. Every cryptographic operation goes through `crypto.subtle` or `crypto.getRandomValues`. Only framing (envelope strings, base64url, the recovery-code layout) is local.
- Wire formats are frozen, including the pairing transcript across app versions. A format change is a new version decoded alongside `v1`, never an edit to `v1`. The lint check blocks edits to the golden fixtures.
- Brands identify which value goes where; they don't prove a value is valid. A decode still needs its own guard.
