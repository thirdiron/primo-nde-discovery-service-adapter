import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { StackedDropdownComponent } from './stacked-dropdown.component';
import { ComponentRef } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { MatMenuTrigger } from '@angular/material/menu';
import { OverlayContainer } from '@angular/cdk/overlay';

describe('StackedDropdownComponent', () => {
  let component: StackedDropdownComponent;
  let componentRef: ComponentRef<StackedDropdownComponent>;
  let fixture: ComponentFixture<StackedDropdownComponent>;

  beforeEach(() => {
    const translateServiceMock = {
      instant: (key: string) => key,
      stream: (key: string) => of(key),
    } as Partial<TranslateService> as TranslateService;

    TestBed.configureTestingModule({
      imports: [StackedDropdownComponent, NoopAnimationsModule],
      providers: [{ provide: TranslateService, useValue: translateServiceMock }],
    });
    fixture = TestBed.createComponent(StackedDropdownComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
  });

  it('should create', () => {
    expect(component).toBeDefined();
  });

  it('renders main-button when first link is from ThirdIron', () => {
    const links = [
      {
        source: 'thirdIron',
        entityType: 'HTML',
        url: 'https://example.com/article',
        mainButtonType: 'ArticleLink',
        ariaLabel: 'Article',
        label: 'Read Article',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const mainButton = nativeEl.querySelector('main-button');
    const stackedButton = nativeEl.querySelector('stacked-button');
    expect(mainButton).toBeTruthy();
    // When stack=true, main-button renders a stacked-button internally
    expect(stackedButton).toBeTruthy();
  });

  it('renders custom-browzine-button as the main button when first link is ThirdIron BrowZine', () => {
    const links = [
      {
        source: 'thirdIron',
        entityType: 'Article',
        url: 'https://example.com/browzine',
        mainButtonType: 'Browzine',
        ariaLabel: 'Browse Journal',
        label: 'Browse Journal',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const customBrowzine = nativeEl.querySelector('custom-browzine-button');
    const mainButton = nativeEl.querySelector('main-button');
    expect(customBrowzine).toBeTruthy();
    expect(mainButton).toBeFalsy();
  });

  it('renders stacked-button when first link is not from ThirdIron', () => {
    const links = [
      {
        source: 'quicklink',
        entityType: 'PDF',
        url: 'https://example.com/pdf',
        ariaLabel: 'Get PDF',
        label: 'Get PDF',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const mainButton = nativeEl.querySelector('main-button');
    const stackedButton = nativeEl.querySelector('stacked-button');
    expect(mainButton).toBeFalsy();
    expect(stackedButton).toBeTruthy();
  });

  it('renders menu trigger and article-link-button in menu for ThirdIron secondary link scenario', () => {
    const links = [
      {
        source: 'quicklink',
        entityType: 'PDF',
        url: 'https://example.com/pdf',
        ariaLabel: 'Get PDF',
        label: 'Get PDF',
      },
      {
        source: 'thirdIron',
        entityType: 'HTML',
        url: 'https://example.com/article',
        showSecondaryButton: true,
        ariaLabel: 'Article',
        label: 'Read Article',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const menu = nativeEl.querySelector('mat-menu');
    const toggle = nativeEl.querySelector('.ti-dropdown-toggle');
    expect(menu).toBeTruthy();
    expect(toggle).toBeTruthy();

    const triggerDe = fixture.debugElement.query(By.directive(MatMenuTrigger));
    const menuTrigger = triggerDe.injector.get(MatMenuTrigger);
    menuTrigger.openMenu();
    fixture.detectChanges();

    const overlayEl = TestBed.inject(OverlayContainer).getContainerElement();
    const articleLinkButtons = overlayEl.querySelectorAll('article-link-button');
    expect(articleLinkButtons.length).toBe(1);
  });

  it('renders menu trigger and stacked-button in menu for non-ThirdIron secondary link scenario', () => {
    const links = [
      {
        source: 'thirdIron',
        entityType: 'Article',
        url: 'https://example.com/article',
        mainButtonType: 'ArticleLink',
        ariaLabel: 'Article',
        label: 'Read Article',
      },
      {
        source: 'quicklink',
        entityType: 'HTML',
        url: 'https://example.com/hosted-html',
        ariaLabel: 'Read Online',
        label: 'Read Online',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const menu = nativeEl.querySelector('mat-menu');
    const toggle = nativeEl.querySelector('.ti-dropdown-toggle');
    expect(menu).toBeTruthy();
    expect(toggle).toBeTruthy();

    const triggerDe = fixture.debugElement.query(By.directive(MatMenuTrigger));
    const menuTrigger = triggerDe.injector.get(MatMenuTrigger);
    menuTrigger.openMenu();
    fixture.detectChanges();

    const overlayEl = TestBed.inject(OverlayContainer).getContainerElement();
    const stackedButtons = overlayEl.querySelectorAll('stacked-button');
    expect(stackedButtons.length).toBe(1);
  });

  it('renders menu trigger and custom-browzine-button in menu for ThirdIron BrowZine secondary link scenario', () => {
    const links = [
      {
        source: 'quicklink',
        entityType: 'PDF',
        url: 'https://example.com/pdf',
        ariaLabel: 'Get PDF',
        label: 'Get PDF',
      },
      {
        source: 'thirdIron',
        entityType: 'Journal',
        url: 'https://example.com/browzine',
        mainButtonType: 'Browzine',
        ariaLabel: 'Browse Journal',
        label: 'Browse Journal',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const menu = nativeEl.querySelector('mat-menu');
    const toggle = nativeEl.querySelector('.ti-dropdown-toggle');
    expect(menu).toBeTruthy();
    expect(toggle).toBeTruthy();

    const triggerDe = fixture.debugElement.query(By.directive(MatMenuTrigger));
    const menuTrigger = triggerDe.injector.get(MatMenuTrigger);
    menuTrigger.openMenu();
    fixture.detectChanges();

    const overlayEl = TestBed.inject(OverlayContainer).getContainerElement();
    const customBrowzineButtons = overlayEl.querySelectorAll('custom-browzine-button');
    expect(customBrowzineButtons.length).toBe(1);
  });

  it('always renders a menu dropdown container for more than one link', () => {
    const links = [
      {
        source: 'quicklink',
        entityType: 'PDF',
        url: 'https://example.com/pdf',
        ariaLabel: 'Get PDF',
        label: 'Get PDF',
      },
      {
        source: 'quicklink',
        entityType: 'HTML',
        url: 'https://example.com/html',
        ariaLabel: 'Read Online',
        label: 'Read Online',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const dropdown = nativeEl.querySelector('.ti-dropdown');
    const toggle = nativeEl.querySelector('.ti-dropdown-toggle');
    expect(dropdown).toBeTruthy();
    expect(toggle).toBeTruthy();
  });

  it('does not render dropdown when only one link is present', () => {
    const links = [
      {
        source: 'quicklink',
        entityType: 'PDF',
        url: 'https://example.com/pdf',
        ariaLabel: 'Get PDF',
        label: 'Get PDF',
      },
    ];
    componentRef.setInput('links', links as any);
    fixture.detectChanges();

    const nativeEl = fixture.nativeElement as HTMLElement;
    const dropdown = nativeEl.querySelector('.ti-dropdown');
    expect(dropdown).toBeFalsy();
  });

  describe('campus label prefix', () => {
    // The button components set their translated text from an effect, so a second change
    // detection pass is needed before it shows.
    const render = (links: unknown[]) => {
      componentRef.setInput('links', links as any);
      fixture.detectChanges();
      fixture.detectChanges();
    };
    const openMenuOverlay = (): HTMLElement => {
      const triggerDe = fixture.debugElement.query(By.directive(MatMenuTrigger));
      triggerDe.injector.get(MatMenuTrigger).openMenu();
      fixture.detectChanges();
      return TestBed.inject(OverlayContainer).getContainerElement();
    };
    const buttonTexts = (root: HTMLElement) =>
      Array.from(root.querySelectorAll('.quicklink-button-text')).map(el =>
        (el.textContent || '').trim()
      );

    it("passes each Third Iron link's labelPrefix to the button that renders it", () => {
      const links = [
        {
          source: 'thirdIron',
          entityType: 'Article',
          url: 'https://example.com/pdf',
          mainButtonType: 'DirectToPDF',
          ariaLabel: '',
          label: '',
          labelPrefix: 'NTK:',
        },
        {
          source: 'thirdIron',
          entityType: 'Article',
          url: 'https://example.com/article',
          showSecondaryButton: true,
          labelPrefix: 'NTK:',
        },
        {
          source: 'thirdIron',
          entityType: 'Article',
          url: 'https://example.com/browzine',
          mainButtonType: 'Browzine',
          labelPrefix: 'NTK:',
        },
      ];
      render(links);

      const nativeEl = fixture.nativeElement as HTMLElement;
      expect(buttonTexts(nativeEl)).toEqual(['NTK: Download PDF']);
      expect(buttonTexts(openMenuOverlay())).toEqual([
        'NTK: Read Article',
        'NTK: View Issue Contents',
      ]);
    });

    it('passes the prefix to a Third Iron BrowZine main button', () => {
      const links = [
        {
          source: 'thirdIron',
          entityType: 'Journal',
          url: 'https://example.com/browzine',
          mainButtonType: 'Browzine',
          labelPrefix: 'VSCHT:',
        },
      ];
      render(links);

      expect(buttonTexts(fixture.nativeElement)).toEqual(['VSCHT: View Journal Contents']);
    });

    it('renders Primo links with the label they were given (prefixed upstream)', () => {
      const links = [
        {
          source: 'quicklink',
          entityType: 'PDF',
          url: 'https://example.com/pdf',
          ariaLabel: 'NTK: Get PDF',
          label: 'NTK: Get PDF',
        },
      ];
      render(links);

      expect(buttonTexts(fixture.nativeElement)).toEqual(['NTK: Get PDF']);
    });

    describe('menu toggle accessible name', () => {
      const twoLinks = [
        {
          source: 'quicklink',
          entityType: 'PDF',
          url: 'https://example.com/pdf',
          ariaLabel: 'NTK: Get PDF',
          label: 'NTK: Get PDF',
        },
        {
          source: 'quicklink',
          entityType: 'HTML',
          url: 'https://example.com/html',
          ariaLabel: 'NTK: Get HTML',
          label: 'NTK: Get HTML',
        },
      ];
      const toggleAriaLabel = () =>
        (fixture.nativeElement as HTMLElement)
          .querySelector('.ti-dropdown-toggle')
          ?.getAttribute('aria-label');

      it('keeps the plain label when there is no campus prefix', () => {
        render(twoLinks);

        expect(toggleAriaLabel()).toBe('Open additional links menu');
      });

      it("starts with the row's campus prefix, so each campus's toggle has its own name", () => {
        componentRef.setInput('labelPrefix', 'NTK:');
        render(twoLinks);

        expect(toggleAriaLabel()).toBe('NTK: Open additional links menu');
      });

      it('updates when the prefix changes', () => {
        componentRef.setInput('labelPrefix', 'NTK:');
        render(twoLinks);
        componentRef.setInput('labelPrefix', 'VSCHT:');
        fixture.detectChanges();

        expect(toggleAriaLabel()).toBe('VSCHT: Open additional links menu');
      });
    });

    it('renders Third Iron labels unprefixed when links carry no prefix', () => {
      const links = [
        {
          source: 'thirdIron',
          entityType: 'Article',
          url: 'https://example.com/pdf',
          mainButtonType: 'DirectToPDF',
          ariaLabel: '',
          label: '',
        },
      ];
      render(links);

      expect(buttonTexts(fixture.nativeElement)).toEqual(['Download PDF']);
    });
  });

  describe('onMenuItemClick', () => {
    it('opens link when url is present', () => {
      const link = {
        source: 'quicklink',
        entityType: 'PDF',
        url: 'https://example.com/pdf',
        ariaLabel: 'Get PDF',
        label: 'Get PDF',
      };
      const openUrlSpy = spyOn(component['navigationService'], 'openUrl');

      component.onMenuItemClick(link as any);

      expect(openUrlSpy).toHaveBeenCalledWith('https://example.com/pdf');
    });

    it('runs the link action once instead of opening a URL', () => {
      const action = jasmine.createSpy('action');
      const link = {
        source: 'primoAvailability',
        entityType: 'primoAvailability',
        url: '',
        action,
        label: 'Other online options',
      };
      const openUrlSpy = spyOn(component['navigationService'], 'openUrl');

      component.onMenuItemClick(link as any);

      expect(action).toHaveBeenCalledTimes(1);
      expect(openUrlSpy).not.toHaveBeenCalled();
    });

    it('runs the link action once when its menu item is clicked in the rendered menu', () => {
      const action = jasmine.createSpy('action');
      const links = [
        {
          source: 'thirdIron',
          entityType: 'Article',
          url: 'https://example.com/article',
          mainButtonType: 'ArticleLink',
          label: 'Read Article',
        },
        {
          source: 'primoAvailability',
          entityType: 'primoAvailability',
          url: '',
          action,
          label: 'Other online options',
        },
      ];
      componentRef.setInput('links', links as any);
      fixture.detectChanges();

      const triggerDe = fixture.debugElement.query(By.directive(MatMenuTrigger));
      triggerDe.injector.get(MatMenuTrigger).openMenu();
      fixture.detectChanges();

      const overlayEl = TestBed.inject(OverlayContainer).getContainerElement();
      const optionButton = overlayEl.querySelector('stacked-button button') as HTMLButtonElement;
      optionButton.click();

      expect(action).toHaveBeenCalledTimes(1);
    });

    it('does not open when url is missing', () => {
      const link = {
        source: 'quicklink',
        entityType: 'HTML',
        ariaLabel: 'Read',
        label: 'Read',
      } as any;
      const openUrlSpy = spyOn(component['navigationService'], 'openUrl');

      component.onMenuItemClick(link);

      expect(openUrlSpy).not.toHaveBeenCalled();
    });
  });

  // Keyboard selection must behave like a mouse click: run the link once, close the menu and return
  // focus to the toggle. Primo selects the record when focus comes back into it (BZ-11044).
  describe('keyboard selection of a menu item', () => {
    let action: jasmine.Spy;
    let trigger: MatMenuTrigger;
    let triggerEl: HTMLElement;

    const keydown = (el: Element, key: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      el.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };

    const menuItem = (label: string): HTMLElement => {
      const overlayEl = TestBed.inject(OverlayContainer).getContainerElement();
      const item = Array.from(
        overlayEl.querySelectorAll('.ti-dropdown-option-button[mat-menu-item]')
      ).find(el => el.getAttribute('aria-label') === label);
      if (!item) throw new Error(`No menu item labelled "${label}"`);
      return item as HTMLElement;
    };

    beforeEach(() => {
      action = jasmine.createSpy('action');
      const links = [
        {
          source: 'quicklink',
          entityType: 'PDF',
          url: 'https://example.com/pdf',
          label: 'Get PDF',
        },
        {
          source: 'primoAvailability',
          entityType: 'primoAvailability',
          url: '',
          action,
          label: 'Other online options',
        },
        {
          source: 'quicklink',
          entityType: 'HTML',
          url: 'https://example.com/online',
          label: 'Read Online',
        },
      ];
      componentRef.setInput('links', links as any);
      fixture.detectChanges();

      const triggerDe = fixture.debugElement.query(By.directive(MatMenuTrigger));
      trigger = triggerDe.injector.get(MatMenuTrigger);
      triggerEl = triggerDe.nativeElement as HTMLElement;
      triggerEl.focus();
      trigger.openMenu();
      fixture.detectChanges();
    });

    for (const [name, key] of [
      ['Enter', 'Enter'],
      ['Space', ' '],
    ]) {
      it(`runs "Other online options" once, closes the menu and refocuses the toggle on ${name}`, async () => {
        const event = keydown(menuItem('Other online options'), key);
        await fixture.whenStable();

        expect(event.defaultPrevented).toBeTrue();
        expect(action).toHaveBeenCalledTimes(1);
        expect(trigger.menuOpen).toBeFalse();
        expect(document.activeElement).toBe(triggerEl);
      });
    }

    it('opens a URL item once on Enter', () => {
      const openUrlSpy = spyOn(component['navigationService'], 'openUrl');

      keydown(menuItem('Read Online'), 'Enter');

      expect(openUrlSpy).toHaveBeenCalledOnceWith('https://example.com/online');
      expect(trigger.menuOpen).toBeFalse();
    });

    it('ignores other keys', () => {
      const openUrlSpy = spyOn(component['navigationService'], 'openUrl');

      const event = keydown(menuItem('Other online options'), 'a');

      expect(event.defaultPrevented).toBeFalse();
      expect(action).not.toHaveBeenCalled();
      expect(openUrlSpy).not.toHaveBeenCalled();
      expect(trigger.menuOpen).toBeTrue();
    });
  });

  describe('toEntityType', () => {
    it('returns Article for Article enum or string', () => {
      expect(component.toEntityType('Article')).toBe(component.EntityType.Article);
      expect(component.toEntityType(component.EntityType.Article)).toBe(
        component.EntityType.Article
      );
    });

    it('returns Journal for Journal enum or string', () => {
      expect(component.toEntityType('Journal')).toBe(component.EntityType.Journal);
      expect(component.toEntityType(component.EntityType.Journal)).toBe(
        component.EntityType.Journal
      );
    });

    it('defaults to Article for unknown values', () => {
      expect(component.toEntityType('Unknown')).toBe(component.EntityType.Article);
      expect(component.toEntityType(null)).toBe(component.EntityType.Article);
    });
  });
});
