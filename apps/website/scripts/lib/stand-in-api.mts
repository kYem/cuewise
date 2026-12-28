import { createServer } from 'node:http';

const HOUR_MS = 60 * 60 * 1000;

interface NotionItem {
  pageId: string;
  text: string;
  done: boolean;
}

let notionItems: NotionItem[] = [];

/** Puts the sample Notion table back as it starts. */
export function resetNotionItems() {
  notionItems = sampleNotionItems();
}

function sampleNotionItems(): NotionItem[] {
  return [
    { pageId: 'p1', text: 'Review the onboarding flow', done: false },
    { pageId: 'p2', text: '30-minute walk at lunch', done: false },
    { pageId: 'p3', text: 'Draft the Q1 planning doc', done: false },
    { pageId: 'p4', text: 'Reply to the design feedback', done: true },
  ];
}

export function sampleEvents(now: Date) {
  const hour = new Date(now);
  hour.setMinutes(0, 0, 0);
  const event = (id: string, title: string, startsIn: number, minutes: number, color: string) => {
    const start = new Date(hour.getTime() + startsIn * HOUR_MS);
    const end = new Date(start.getTime() + minutes * 60 * 1000);
    return { id, title, allDay: false, start: start.toISOString(), end: end.toISOString(), color };
  };
  return [
    event('demo-e1', 'Team standup', -3, 15, '#039be5'),
    event('demo-e2', 'Design review', -1, 45, '#33b679'),
    event('demo-e3', 'Call with Sam', 1, 30, '#f6bf26'),
  ];
}

/** A stand-in for the sync API: an empty change feed and one Notion table. */
export function startApi() {
  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', '*');
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    const send = (body: unknown) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const url = req.url ?? '';
    if (url.startsWith('/v1/changes')) {
      send(req.method === 'GET' ? { records: [], cursor: 0 } : { accepted: [], rejected: [] });
      return;
    }
    if (url === '/v1/integrations/notion') {
      send({ workspace: 'Acme', dataSourceId: 'demo', tableName: 'Today' });
      return;
    }
    if (url === '/v1/integrations/notion/items') {
      send({ workspace: 'Acme', items: notionItems, truncated: false });
      return;
    }
    const item = url.match(/^\/v1\/integrations\/notion\/items\/(.+)$/);
    if (item && req.method === 'PATCH') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const { done } = JSON.parse(body) as { done: boolean };
        notionItems = notionItems.map((entry) =>
          entry.pageId === decodeURIComponent(item[1]) ? { ...entry, done } : entry
        );
        res.writeHead(204).end();
      });
      return;
    }
    res.writeHead(404).end();
  });
  return new Promise<typeof server>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(server))
  );
}
