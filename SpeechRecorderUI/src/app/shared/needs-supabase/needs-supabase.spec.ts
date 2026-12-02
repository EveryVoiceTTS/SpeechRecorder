import { TestBed } from '@angular/core/testing';

import { NeedsSupabase } from './needs-supabase';

describe('NeedsSupabase', () => {
  it('names the feature and links to the setup guide', () => {
    const fixture = TestBed.createComponent(NeedsSupabase);
    fixture.componentRef.setInput('feature', 'Exporting');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Exporting needs a Supabase project');
    expect(element.querySelector('a')?.getAttribute('href')).toBe(
      'https://speech-recorder.everyvoice.ca/supabase-setup',
    );
  });
});
