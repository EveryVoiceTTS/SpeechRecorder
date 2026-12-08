import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { PromptImportService } from '../../../core/services/prompt-import';
import { describeResult, PromptUploadForm } from './prompt-upload';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('PromptUploadForm', () => {
  let fixture: ComponentFixture<PromptUploadForm>;
  let component: PromptUploadForm;
  let importPrompts: ReturnType<typeof vi.fn>;
  let matchExisting: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    importPrompts = vi.fn(async (upload: { prompts: unknown[] }) => ({
      added: upload.prompts.length,
      updated: 0,
      unchanged: 0,
      kept: 0,
    }));
    matchExisting = vi.fn(async () => ({ unchanged: [], changed: [] }));
    await TestBed.configureTestingModule({
      imports: [PromptUploadForm],
      providers: [
        {
          provide: PromptImportService,
          useValue: { available: true, importPrompts, matchExisting },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PromptUploadForm);
    fixture.componentRef.setInput('options', {
      languages: [{ id: 'crk', displayName: 'Plains Cree' }],
      datasets: [{ id: 'birds', displayName: 'Birds' }],
      categories: [],
    });
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  async function chooseFile(name: string, content: string): Promise<void> {
    const file = new File([content], name);
    await component['onFileSelected']({ target: { files: [file] } } as unknown as Event);
    await fixture.whenStable();
  }

  function submit(): void {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
  }

  it('previews the prompts in a chosen file and suggests a dataset', async () => {
    await chooseFile('animals.txt', 'Dog\nCat\n');

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Found 2 prompts.');
    expect(text).toContain('Add 2 prompts');
    expect(component['model']().newDatasetName).toBe('animals');
    expect(text).toContain('Saved with the id animals');
  });

  it('uploads the prompts with the chosen language and a new dataset', async () => {
    let uploaded: number | undefined;
    component.uploaded.subscribe((count) => (uploaded = count));
    await chooseFile('animals.txt', 'Dog\nCat\n');
    component['model'].update((model) => ({ ...model, languageId: 'crk' }));

    submit();
    await settle();

    expect(importPrompts).toHaveBeenCalledWith(
      expect.objectContaining({
        languageId: 'crk',
        newLanguageName: null,
        datasetId: 'animals',
        categoryId: null,
        prompts: [
          { text: 'Dog', secondaryText: null, externalId: null },
          { text: 'Cat', secondaryText: null, externalId: null },
        ],
        updateChanged: false,
      }),
    );
    expect(uploaded).toBe(2);
  });

  it('does not upload until a language is chosen', async () => {
    await chooseFile('animals.txt', 'Dog\n');

    submit();
    await settle();

    expect(importPrompts).not.toHaveBeenCalled();
  });

  it('makes the ids of a new dataset and category from their names', async () => {
    await chooseFile('animals.txt', 'Dog\n');
    component['model'].update((model) => ({
      ...model,
      languageId: 'crk',
      newDatasetName: 'Farm Animals',
      categoryId: '+new',
      newCategoryName: 'Big & small',
    }));

    submit();
    await settle();

    expect(importPrompts).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetId: 'farm-animals',
        newDataset: { name: 'Farm Animals', source: 'animals.txt' },
        categoryId: 'big-small',
        newCategoryName: 'Big & small',
      }),
    );
  });

  it('asks for an id when the name has no Latin letters to make one from', async () => {
    await chooseFile('animals.txt', 'Dog\n');
    component['model'].update((model) => ({
      ...model,
      languageId: 'crk',
      newDatasetName: 'ᐊᐧᐃᓴᔅ',
    }));
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Dataset id');
    submit();
    await settle();
    expect(importPrompts).not.toHaveBeenCalled();

    component['model'].update((model) => ({ ...model, newDatasetId: 'awasis' }));
    submit();
    await settle();
    expect(importPrompts).toHaveBeenCalledWith(expect.objectContaining({ datasetId: 'awasis' }));
  });

  it("doesn't create a dataset with the name of one that exists", async () => {
    await chooseFile('animals.txt', 'Dog\n');
    component['model'].update((model) => ({
      ...model,
      languageId: 'crk',
      newDatasetName: 'birds',
    }));

    submit();
    await settle();

    expect(importPrompts).not.toHaveBeenCalled();
  });

  describe('with an existing dataset', () => {
    const file = 'text|external_id\nDog|a1\nCat|a2\nHorse|a3\nBird|a4\n';

    beforeEach(() => {
      matchExisting.mockResolvedValue({
        unchanged: [
          {
            externalId: 'a1',
            existing: { text: 'Dog', secondaryText: null },
            uploaded: { text: 'Dog', secondaryText: null },
          },
        ],
        changed: [
          {
            externalId: 'a2',
            existing: { text: 'Kat', secondaryText: null },
            uploaded: { text: 'Cat', secondaryText: null },
          },
        ],
      });
    });

    async function chooseDataset(): Promise<void> {
      await chooseFile('animals.psv', file);
      component['model'].update((model) => ({
        ...model,
        languageId: 'crk',
        datasetId: 'birds',
      }));
      await fixture.whenStable();
    }

    it('shows examples of prompts already there and of prompts with new text', async () => {
      await chooseDataset();

      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(matchExisting).toHaveBeenCalledWith('birds', expect.any(Array));
      expect(text).toContain('1 prompt is already there');
      expect(text).toContain('a1: Dog');
      expect(text).toContain('1 prompt has new text');
      expect(text).toMatch(/a2: Kat\s+will become\s+Cat/);
      expect(text).toContain('Add 2 prompts');
    });

    it('updates prompts with new text only when the box is ticked', async () => {
      await chooseDataset();
      (fixture.nativeElement.querySelector('mat-checkbox input') as HTMLInputElement).click();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).textContent).toMatch(
        /Add 2 prompts\s+and update 1/,
      );
      submit();
      await settle();

      expect(importPrompts).toHaveBeenCalledWith(
        expect.objectContaining({ datasetId: 'birds', updateChanged: true }),
      );
    });
  });
});

describe('describeResult', () => {
  it('says what was added, updated, and left alone', () => {
    expect(describeResult({ added: 1, updated: 0, unchanged: 0, kept: 0 })).toBe('Added 1 prompt.');
    expect(describeResult({ added: 3, updated: 2, unchanged: 4, kept: 1 })).toBe(
      'Added 3 prompts and updated 2. 5 were already there and left as they were.',
    );
  });
});
