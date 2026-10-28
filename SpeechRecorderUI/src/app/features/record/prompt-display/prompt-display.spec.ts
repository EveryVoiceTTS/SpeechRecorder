import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Prompt } from '../../../core/models/prompt';

import { PromptDisplay } from './prompt-display';

const PROMPT: Prompt = {
  id: 'prompt-001',
  text: 'The sun rises over the mountains.',
  language: 'xyz',
  dataset: 'dataset-alpha',
  domain: 'nature',
  source: 'nature.csv',
};

describe('PromptDisplay', () => {
  let component: PromptDisplay;
  let fixture: ComponentFixture<PromptDisplay>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PromptDisplay],
    }).compileComponents();

    fixture = TestBed.createComponent(PromptDisplay);
    fixture.componentRef.setInput('prompt', PROMPT);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the prompt text', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain(PROMPT.text);
  });
});
