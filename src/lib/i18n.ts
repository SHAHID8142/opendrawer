// SPDX-License-Identifier: AGPL-3.0-or-later
// Copy for the site chrome and the two translated landing pages. The tool pages stay English
// until someone who speaks the language can review limit notes and safety wording, which is the
// part of this site that must never be approximate.

export type Locale = 'en' | 'es' | 'ar';

export interface LocaleMeta {
  /** Name in its own language, as a language switcher shows it. */
  label: string;
  dir: 'ltr' | 'rtl';
  /** The route this locale lives on. English is the site root. */
  path: string;
  /** `lang` attribute value. */
  tag: string;
}

export const LOCALES: Record<Locale, LocaleMeta> = {
  en: { label: 'English', dir: 'ltr', path: '/', tag: 'en' },
  es: { label: 'Español', dir: 'ltr', path: '/es/', tag: 'es' },
  ar: { label: 'العربية', dir: 'rtl', path: '/ar/', tag: 'ar' },
};

export const TRANSLATED_LOCALES: Locale[] = ['es', 'ar'];

export interface ChromeCopy {
  navMain: string;
  tools: string;
  privacy: string;
  source: string;
  findTool: string;
  skip: string;
  footerNote: string;
  footerPrivacy: string;
  footerSource: string;
  maintained: string;
  language: string;
}

export const CHROME: Record<Locale, ChromeCopy> = {
  en: {
    navMain: 'Main',
    tools: 'Tools',
    privacy: 'Privacy',
    source: 'Source',
    findTool: 'Find tool',
    skip: 'Skip to content',
    footerNote: 'OpenDrawer is free open-source software under the AGPL-3.0. Files stay in your browser: no account, no ads, no upload.',
    footerPrivacy: 'How to verify nothing is uploaded',
    footerSource: 'Source code',
    maintained: 'Maintained by',
    language: 'Language',
  },
  es: {
    navMain: 'Principal',
    tools: 'Herramientas',
    privacy: 'Privacidad',
    source: 'Código',
    findTool: 'Buscar herramienta',
    skip: 'Ir al contenido',
    footerNote: 'OpenDrawer es software libre bajo la AGPL-3.0. Los archivos se quedan en tu navegador: sin cuenta, sin anuncios y sin subidas.',
    footerPrivacy: 'Cómo comprobar que no se sube nada',
    footerSource: 'Código fuente',
    maintained: 'Mantenido por',
    language: 'Idioma',
  },
  ar: {
    navMain: 'الرئيسية',
    tools: 'الأدوات',
    privacy: 'الخصوصية',
    source: 'الشيفرة',
    findTool: 'ابحث عن أداة',
    skip: 'انتقل إلى المحتوى',
    footerNote: 'OpenDrawer برنامج حر بترخيص AGPL-3.0. تبقى الملفات في متصفحك: بلا حساب، بلا إعلانات، وبلا رفع.',
    footerPrivacy: 'كيف تتأكد أن شيئًا لا يُرفع',
    footerSource: 'الشيفرة المصدرية',
    maintained: 'يشرف عليه',
    language: 'اللغة',
  },
};

export interface LandingCopy {
  title: string;
  description: string;
  heading: string;
  lead: string;
  guarantees: string[];
  guaranteesLabel: string;
  catalogueHeading: string;
  catalogueCount: (count: number) => string;
  englishNote: string;
  cta: string;
  principlesHeading: string;
  principles: { heading: string; body: string }[];
}

export const LANDING: Record<'es' | 'ar', LandingCopy> = {
  es: {
    title: 'Herramientas de archivos en tu dispositivo',
    description:
      'OpenDrawer convierte PDF, imágenes, audio, vídeo y office dentro de tu navegador. Sin cuentas, sin anuncios y sin subir archivos a ningún servidor.',
    heading: 'Herramientas de archivos que se quedan en tu dispositivo',
    lead: 'PDF, imágenes, audio, vídeo, texto y cálculo, todo dentro de tu navegador. Nada se sube y todo sigue funcionando sin conexión tras la primera visita.',
    guarantees: ['Sin subidas', 'Sin cuenta', 'Funciona sin conexión', 'AGPL-3.0'],
    guaranteesLabel: 'Garantías básicas',
    catalogueHeading: 'Lo que hay dentro',
    catalogueCount: (count) => `${count} herramientas en inglés por ahora`,
    englishNote:
      'Las páginas de cada herramienta están en inglés mientras alguien que hable el idioma revise los avisos de límites y seguridad.',
    cta: 'Ver todas las herramientas',
    principlesHeading: 'Cómo funciona OpenDrawer',
    principles: [
      { heading: 'Se ejecuta en tu dispositivo', body: 'Los archivos viven en la memoria del navegador, incluso sin conexión.' },
      { heading: 'Cero subidas', body: 'No hay servidor de subida; la CSP bloquea cualquier llamada externa.' },
      { heading: 'Bien común', body: 'Software libre AGPL-3.0, sin cuotas, marcas de agua ni anuncios.' },
    ],
  },
  ar: {
    title: 'أدوات ملفات تبقى على جهازك',    description:
      'OpenDrawer يحوّل ملفات PDF والصور والصوت والفيديو داخل متصفحك. بلا حسابات، بلا إعلانات، وبلا رفع للملفات إلى أي خادم.',
    heading: 'أدوات ملفات تبقى على جهازك',
    lead: 'PDF والصور والصوت والفيديو والنصوص والحسابات، كلها داخل متصفحك. لا يُرفع شيء، وكل شيء يعمل دون اتصال بعد أول زيارة.',
    guarantees: ['بلا رفع', 'بلا حساب', 'تعمل دون اتصال', 'AGPL-3.0'],
    guaranteesLabel: 'ضمانات أساسية',
    catalogueHeading: 'ما يوجد بالداخل',
    catalogueCount: (count) => `${count} أداة، وصفحاتها بالإنجليزية حاليًا`,
    englishNote: 'صفحات الأدوات بالإنجليزية إلى أن يراجعها متحدث باللغة، لأن نصوص الحدود والسلامة لا تُترجم بالتخمين.',
    cta: 'اعرض كل الأدوات',
    principlesHeading: 'كيف يعمل OpenDrawer',
    principles: [
      { heading: 'يعمل على جهازك', body: 'تبقى الملفات في ذاكرة المتصفح، حتى دون اتصال.' },
      { heading: 'بلا أي رفع', body: 'لا يوجد خادم رفع، وسياسة CSP تمنع أي اتصال خارجي.' },
      { heading: 'خير عام', body: 'برنامج حر بتراخيص AGPL-3.0، بلا حصص أو علامات مائية أو إعلانات.' },
    ],
  },
};
