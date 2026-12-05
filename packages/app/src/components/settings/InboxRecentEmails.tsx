import type { InboxNotice } from '@cuewise/shared';
import type React from 'react';

const RECENT_SHOWN = 5;

/** The newest emails as links into the provider's own UI; the Mac app's way in, since its notifications can't be clicked. */
export const InboxRecentEmails: React.FC<{ caption: string; emails: InboxNotice[] }> = ({
  caption,
  emails,
}) => (
  <div className="mt-1">
    <p className="text-xs text-tertiary">{caption}</p>
    <ul className="mt-1.5 flex flex-col gap-1 text-xs">
      {emails.slice(0, RECENT_SHOWN).map((email) => (
        <li key={email.id} className="truncate">
          <a
            href={email.url}
            target="_blank"
            rel="noreferrer"
            className="rounded-sm text-primary underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <span className="font-semibold">{email.sender}</span> · {email.subject}
          </a>
        </li>
      ))}
    </ul>
  </div>
);
