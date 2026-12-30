import { Component, computed, input, ViewEncapsulation } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { StackLink } from 'src/app/types/primoViewModel.types';
import { NavigationService } from '../../services/navigation.service';
import { DebugLogService } from '../../services/debug-log.service';
import { EntityType } from 'src/app/shared/entity-type.enum';
import { StackedButtonComponent } from './components/stacked-button.component';
import { MainButtonComponent } from '../main-button/main-button.component';
import { ButtonType } from 'src/app/shared/button-type.enum';
import { ArticleLinkButtonComponent } from '../article-link-button/article-link-button.component';
import { BrowzineButtonComponent } from '../browzine-button/browzine-button.component';
import { applyLabelPrefix } from 'src/app/shared/label-prefix';

@Component({
  selector: 'stacked-dropdown',
  standalone: true,
  imports: [
    MatButtonModule,
    MatMenuModule,
    StackedButtonComponent,
    MainButtonComponent,
    ArticleLinkButtonComponent,
    BrowzineButtonComponent,
  ],
  templateUrl: './stacked-dropdown.component.html',
  styleUrls: ['../../third-iron-module/stacked-dropdown-overrides.scss'],
  encapsulation: ViewEncapsulation.None, // override styles are loaded globally from third-iron-module/stacked-dropdown-overrides.scss
})
export class StackedDropdownComponent {
  ButtonType = ButtonType;
  EntityType = EntityType;
  links = input.required<StackLink[]>();
  /**
   * The campus label prefix for the row this stack belongs to (multi-campus mode only; '' otherwise).
   * The links carry their own prefixes; this one names the menu toggle, so screen-reader users can
   * tell each campus's toggle apart. It comes from the row because Primo-only rows' links don't
   * carry `labelPrefix`.
   */
  labelPrefix = input<string>('');
  menuToggleAriaLabel = computed(() =>
    applyLabelPrefix(this.labelPrefix(), 'Open additional links menu')
  );

  constructor(
    private navigationService: NavigationService,
    private debugLog: DebugLogService
  ) {}

  onMenuItemClick(link: StackLink): void {
    if (link?.action || link?.url) {
      this.debugLog.debug('StackedDropdown.onMenuItemClick', {
        source: link.source ?? null,
        entityType: link.entityType,
        ...this.debugLog.zoneInfo(),
      });
      this.navigationService.openStackLink(link);
    }
  }

  /**
   * Menu items are `div`s (each holds a `button`, and buttons can't nest), so the browser doesn't
   * turn Enter or Space into a click the way it does for Primo's own `button` menu items. Click the
   * item instead of running its link directly: the click runs `onMenuItemClick` and then reaches the
   * menu panel, which closes the menu and returns focus to its toggle, the same as a mouse click.
   * Without that, the menu stays open and Primo's "Other online options" leaves focus in the
   * Requests section instead of selecting the record (BZ-11044).
   */
  onMenuItemKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      (event.currentTarget as HTMLElement | null)?.click();
    }
  }

  toEntityType(value: unknown): EntityType {
    // Accept enum values or string literals and coerce to EntityType
    if (value === EntityType.Article || value === 'Article') {
      return EntityType.Article;
    }
    if (value === EntityType.Journal || value === 'Journal') {
      return EntityType.Journal;
    }
    // Default to Article when ambiguous (only used for BrowZine context)
    return EntityType.Article;
  }
}
