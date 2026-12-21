import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { content } from 'src/assets/data/content';
import { CvPrintComponent, printLanguage } from './cv-print.component';

describe('printLanguage', () => {
  it('only matches /print/fr and /print/en', () => {
    expect(printLanguage('/print/fr')).toBe('fr');
    expect(printLanguage('/print/en/')).toBe('en');
    expect(printLanguage('/print/de')).toBeNull();
    expect(printLanguage('/experiences')).toBeNull();
  });
});

describe('CvPrintComponent', () => {
  for (const [lang, index] of [['fr', 0], ['en', 1]] as const) {
    it(`renders every section of the ${lang} content`, async () => {
      TestBed.configureTestingModule({ imports: [CvPrintComponent], providers: [provideTranslateService()] });
      const fixture = TestBed.createComponent(CvPrintComponent);
      fixture.componentRef.setInput('lang', lang);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const data = content[index];
      expect(el.querySelector('[data-cv-ready]')).toBeTruthy();
      const text = el.textContent ?? '';
      expect(text).toContain(data.profile);
      for (const e of [...data.experiences!.pro, ...data.experiences!.stage]) expect(text).toContain(e.company);
      for (const p of data.projects!) expect(text).toContain(p.name);
      expect(text).toContain('uberewind.netlify.app');
      for (const e of data.educations!) expect(text).toContain(e.school);
      for (const s of data.softskills) expect(text).toContain(s);
      expect(text).toContain(lang === 'fr' ? 'oct. 2024 → nov. 2026' : 'Oct 2024 → Nov 2026');
    });
  }
});
