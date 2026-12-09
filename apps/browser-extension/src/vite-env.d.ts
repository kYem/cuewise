/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Dev-only opt-in to preview the calendar companion in the Vite dev server
  // (Connect is unavailable there). Ignored in production builds.
  readonly VITE_CALENDAR_PREVIEW?: string;
  // Feature flag for Gmail new-email notifications; needs the calendar's OAuth client id too.
  readonly VITE_GMAIL_INBOX?: string;
  // Cloud-sync API origin. A non-empty value IS the ENG-45 enable signal — off by
  // default; when set it enables the Cloud Sync settings section and self-heals/resumes
  // a session enabled some other way (e.g. devtools). Never set in production.
  readonly VITE_SYNC_API_BASE_URL?: string;
  // Web-application OAuth client id for "Sign in with Google" (cloud sync) — a separate client
  // from the calendar's Chrome-Extension one. Unset disables Google sign-in + its `identity` perm.
  readonly VITE_GOOGLE_SYNC_CLIENT_ID?: string;
}

declare const __APP_VERSION__: string;
declare const __APP_NAME__: string;
declare const __BUILD_LABEL__: string;
