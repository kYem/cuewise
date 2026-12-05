# Resend inbox notifications

Cuewise can notify you when an email arrives in your Resend account, like a Gmail notifier. It shows
the sender and subject only. Cuewise never reads or stores email bodies.

It works in the browser extension and the macOS app, behind a build flag while it is new, and it needs
Cloud Sync, because your Resend key is kept on the Cuewise API.

## Turn it on in a build

Set the flag next to the sync settings (`.env.local` in `apps/browser-extension` or `apps/macos`):

```sh
VITE_RESEND_INBOX=true
```

The API needs `PROVIDER_TOKEN_KEY` set. It already is wherever Notion works.

## Connect

1. In Resend, make sure receiving is set up: either your `<id>.resend.app` address (Emails →
   Receiving → ⋯ → Receiving address) or an MX record on your own domain from the Domains page.
2. In Resend, open API Keys and create a key with **Full access**. Resend has no read-only key, and
   a sending-only key cannot list received mail.
3. Sign in to Cloud Sync, open Settings → Resend inbox, paste the key and click Connect.

The API checks the key with Resend, then stores it encrypted (AES-GCM under `PROVIDER_TOKEN_KEY`)
in the same table as Notion grants. Every device signed in to that Cuewise account then gets the
notifications. Disconnect deletes the stored key. Deleting the Cuewise account deletes it too.

## How it behaves

- Each signed-in device asks the API once a minute while you are using it (every 15 minutes when idle: `chrome.idle` in the extension, window focus in the Mac app), and the API reads the newest 50 received emails
  from Resend with the stored key.
- The first check after connecting only records what is already there, so only mail that arrives
  afterwards is announced.
- Up to three new emails each get a notification. A larger burst gets one summary.
- In the extension, clicking a notification opens the email in Resend. macOS notifications can't be
  clicked through, so the settings section lists the latest emails as links into Resend.
- If Resend stops accepting the key, the API deletes it and the section asks for a new one. A device
  with no key connected checks again every 30 minutes.
