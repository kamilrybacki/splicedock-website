// Structured data. Every value is also visible on the page or in the repository it points to.
import { DEFINITION, DESCRIPTION, DOCS, NPM, RELEASED, RELEASE_NOTES, REPO, SITE, VERSION } from './site';

const id = (name: string) => ({ '@id': `${SITE}/#${name}` });
const LICENSE = `${REPO}/blob/main/LICENSE`;

export const GRAPH = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      ...id('website'),
      url: `${SITE}/`,
      name: 'Splicedock',
      description: DESCRIPTION,
      inLanguage: 'en',
      about: id('software'),
      publisher: id('author'),
    },
    {
      '@type': 'SoftwareApplication',
      ...id('software'),
      name: 'Splicedock',
      description: DEFINITION,
      url: `${SITE}/`,
      image: `${SITE}/social.png`,
      screenshot: `${SITE}/product/approvals-phone-780.webp`,
      applicationCategory: 'DeveloperApplication',
      softwareVersion: VERSION,
      dateModified: RELEASED,
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      license: LICENSE,
      downloadUrl: NPM,
      releaseNotes: RELEASE_NOTES,
      softwareHelp: { '@type': 'CreativeWork', name: 'Splicedock documentation', url: `${DOCS}/` },
      author: id('author'),
      sameAs: [REPO, NPM],
    },
    {
      '@type': 'SoftwareSourceCode',
      ...id('source'),
      name: 'Splicedock',
      codeRepository: REPO,
      programmingLanguage: 'TypeScript',
      runtimePlatform: 'Node.js',
      license: LICENSE,
      author: id('author'),
      targetProduct: id('software'),
    },
    {
      '@type': 'Person',
      ...id('author'),
      name: 'Kamil Rybacki',
      url: 'https://github.com/kamilrybacki',
    },
  ],
};
