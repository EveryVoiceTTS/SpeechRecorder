import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Sentence } from '../../../core/models/sentence';

import { SentencePrompt } from './sentence-prompt';

const SENTENCE: Sentence = {
  id: 'sent-001',
  text: 'The sun rises over the mountains.',
  language: 'xyz',
  dataset: 'dataset-alpha',
  domain: 'nature',
  source: 'nature.csv',
};

describe('SentencePrompt', () => {
  let component: SentencePrompt;
  let fixture: ComponentFixture<SentencePrompt>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SentencePrompt],
    }).compileComponents();

    fixture = TestBed.createComponent(SentencePrompt);
    fixture.componentRef.setInput('sentence', SENTENCE);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the sentence text', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain(SENTENCE.text);
  });
});
