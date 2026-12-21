import { ChangeDetectionStrategy, Component, inject, Input, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { content } from 'src/assets/data/content';
import { CVDataContent, Project } from 'src/assets/data/contentInterface';
import { SKILL_CATEGORIES, SkillId, SKILLS } from 'src/assets/data/skills';
import { SupportedLanguage } from '../services/language.service';
import { skillLabel } from '../services/skills.service';
import { formatPeriod } from '../shared/timeline/format';

/** '/print/fr' → 'fr'. The print view is what scripts/build-pdf.mjs turns into the downloadable CV. */
export function printLanguage(pathname: string): SupportedLanguage | null {
  const match = /^\/print\/(fr|en)\/?$/.exec(pathname);
  return match ? (match[1] as SupportedLanguage) : null;
}

/** One-column, A4, print-only CV built from content.ts and skills.ts. */
@Component({
  selector: 'app-cv-print',
  templateUrl: './cv-print.component.html',
  styleUrl: './cv-print.component.scss',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgTemplateOutlet],
})
export class CvPrintComponent implements OnInit {
  @Input({ required: true }) lang!: SupportedLanguage;

  private readonly translate = inject(TranslateService);
  // build-pdf waits for [data-cv-ready]: labels come from the i18n JSON, loaded over HTTP
  readonly ready = signal(false);
  data!: CVDataContent;
  present = '';

  readonly categories = SKILL_CATEGORIES.map(id => ({
    id,
    skills: (Object.keys(SKILLS) as SkillId[]).filter(skill => SKILLS[skill].category === id),
  }));

  async ngOnInit(): Promise<void> {
    this.data = content[this.lang === 'fr' ? 0 : 1];
    document.documentElement.lang = this.lang;
    document.title = `CV ${this.data.header.name} ${this.data.header.surname.toUpperCase()}`;
    await firstValueFrom(this.translate.use(this.lang));
    this.present = this.translate.instant('EXPERIENCES.PRESENT');
    this.ready.set(true);
  }

  period(from: string, to?: string): string {
    return formatPeriod(from, to, this.lang, this.present);
  }

  skill(id: SkillId): string {
    return skillLabel(id, this.lang);
  }

  /** Live site first, else the repo or download page. */
  mainLink(p: Project): string | undefined {
    return (p.links.find(l => l.type === 'live') ?? p.links[0])?.url;
  }

  level(id: SkillId): string {
    return SKILLS[id].level;
  }
}
