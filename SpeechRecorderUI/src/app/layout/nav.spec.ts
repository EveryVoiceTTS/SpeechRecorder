import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Nav } from './nav';
import { provideTestConfigService } from '../../testing/config-service.testing';

describe('Nav', () => {
  let component: Nav;
  let fixture: ComponentFixture<Nav>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Nav],
      providers: [provideRouter([]), provideTestConfigService()],
    }).compileComponents();

    fixture = TestBed.createComponent(Nav);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links to every top-level route', () => {
    const hrefs = Array.from(fixture.nativeElement.querySelectorAll('a')).map(
      (a) => (a as HTMLAnchorElement).getAttribute('routerLink') ?? (a as HTMLAnchorElement).getAttribute('href'),
    );
    expect(hrefs).toEqual(
      expect.arrayContaining(['/record', '/sentences', '/review', '/export', '/admin']),
    );
  });
});
