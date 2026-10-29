import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Prompt } from '../../../core/models/prompt';

import { PromptDisplay } from './prompt-display';

const PROMPT: Prompt = {
  id: 1,
  text: 'The sun rises over the mountains.',
  secondaryText: 'A translation of the prompt.',
  languageId: 'xyz',
  datasetId: 'dataset-alpha',
  categoryId: 'nature',
  externalId: null,
  previouslyRecorded: false,
};

describe('PromptDisplay', () => {
  let fixture: ComponentFixture<PromptDisplay>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PromptDisplay],
    }).compileComponents();

    fixture = TestBed.createComponent(PromptDisplay);
    fixture.componentRef.setInput('prompt', PROMPT);
    await fixture.whenStable();
  });

  it('renders the prompt and its secondary text', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain(PROMPT.text);
    expect(compiled.textContent).toContain(PROMPT.secondaryText);
  });

  it('explains when a prompt needs recording again', async () => {
    fixture.componentRef.setInput('prompt', { ...PROMPT, previouslyRecorded: true });
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Please record it again');
  });
});
