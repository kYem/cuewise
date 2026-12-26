import { SITE } from './site';

export interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface FooterColumn {
  heading: string;
  links: readonly FooterLink[];
}

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: 'Product',
    links: [
      { label: 'Features', href: '/features/' },
      { label: 'To-do list', href: '/features/to-do-list/' },
      { label: 'Integrations', href: '/integrations/' },
      { label: 'For students', href: '/for-students/' },
      { label: 'Security', href: '/#private' },
      { label: 'Get the extension', href: SITE.storeUrl, external: true },
    ],
  },
  {
    heading: 'Compare',
    links: [
      { label: 'Cuewise vs Momentum', href: '/cuewise-vs-momentum/' },
      { label: 'Cuewise vs Bonjourr', href: '/cuewise-vs-bonjourr/' },
      { label: 'Cuewise vs Tabliss', href: '/cuewise-vs-tabliss/' },
      { label: 'Cuewise vs Mue', href: '/cuewise-vs-mue/' },
      { label: 'Momentum alternatives', href: '/momentum-alternatives/' },
      { label: 'Tabliss alternatives', href: '/tabliss-alternatives/' },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { label: "What's new", href: '/whats-new/' },
      { label: 'Blog', href: '/blog/' },
      { label: 'Support & FAQ', href: '/support/' },
      { label: 'Request a feature', href: '/feedback/' },
      { label: 'GitHub', href: SITE.githubUrl, external: true },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy Policy', href: '/privacy/' },
      { label: 'Terms of Service', href: '/terms/' },
      { label: 'Sitemap', href: '/sitemap-index.xml' },
      { label: 'llms.txt', href: '/llms.txt' },
    ],
  },
];
