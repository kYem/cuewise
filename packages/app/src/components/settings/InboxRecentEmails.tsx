import type { InboxNotice } from '@cuewise/shared';
import type React from 'react';

const RECENT_SHOWN = 5;

/** The newest emails as links into the provider's own UI; the Mac app's way in, since its notifications can't be clicked. */
export const InboxRecentEmails: React.FC<{ emails: InboxNotice[] }> = ({ emails }) => (
  <ul className="mt-2 flex flex-col gap-1 text-xs">
    {emails.slice(0, RECENT_SHOWN).map((email) => (
      <li key={email.id} className="truncate">
        <a
          href={email.url}
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          <span className="font-semibold">{email.sender}</span> · {email.subject}
        </a>
      </li>
    ))}
  </ul>
);
