import { Component, ChangeDetectionStrategy } from '@angular/core';
import { ShellComponent } from './layout/shell/shell.component';
import { CursorComponent } from './shared/cursor/cursor.component';
import { DebugPanelComponent } from './shared/debug-panel/debug-panel.component';
import { CvPrintComponent, printLanguage } from './cv-print/cv-print.component';

@Component({
  selector: 'app-root',
  template: `
    @if (printLang) {
      <app-cv-print [lang]="printLang" />
    } @else {
      <app-shell />
      <app-cursor />
      <app-debug-panel />
    }
  `,
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [ShellComponent, CursorComponent, DebugPanelComponent, CvPrintComponent],
})
export class AppComponent {
  // Read once: the print view is only ever opened directly (by scripts/build-pdf.mjs), never navigated to
  readonly printLang = printLanguage(location.pathname);
}
