---
sidebar_position: 4
title: Managing prompts
---

# Managing prompts

[**Coordinators**](./index.md#coordinator) manage what [**speakers**](./index.md#speaker) read on the **Prompts** page. It has three tabs:
**All prompts**, **Datasets** and **Upload prompts**.

Prompts are grouped by **language**, **dataset** (a batch of prompts, such as one
file) and, optionally, **category** (a theme or kind of prompt, such as "numbers").
Speakers filter by all three on the Record page.

## Uploading prompts

Open the **Upload prompts** tab, then:

1. **Choose a file.** A `.txt` file has one prompt per line. A `.tsv`
   (tab-separated) or `.psv` (pipe-separated) file has one prompt per row and a
   header row with a `text` column, plus optional `secondary_text` and
   `external_id` columns. There's no quoting, so prompts can contain commas and
   quotes freely (but not the separator). CSV isn't supported; save as TSV
   instead. Use `external_id` for an
   identifier from another system, if you need to link recordings back to it.
   The page shows an example of the format, and once you've chosen a file, how
   many prompts it found and the first few.
2. **Describe the prompts.** Choose their language and dataset (a batch of
   prompts, such as one file), and optionally a category (a theme or kind of
   prompt, such as "numbers"). Each dropdown lets you create a new entry. A new
   language needs its code (such as `crk`) and name. A new dataset or category
   only needs a name: its id, used in exports, is made from the name ("Farm
   Animals" becomes `farm-animals`) and never changes, even if you rename it.
   If the name has no Latin letters, as in syllabics, you're asked for the id.
3. **Check and add.** Check what will be added or updated (see below), then select
   **Add prompts**. Speakers can record them straight away.

An `external_id` can only be used once in a dataset, so a corrected file can be
uploaded again into the same dataset. The page lists, with a few examples, the
prompts that are already there:

- **Same `external_id` and same text:** left as they are.
- **Same `external_id`, different text:** updated to the file's text if you
  tick **Update these prompts**, and otherwise left as they are. Updating works
  like editing a prompt (see below): recordings keep the text that was read.

Prompts without an `external_id` are always added. A file that repeats an
`external_id` is refused.

## Browsing and editing

The **All prompts** tab lists existing prompts with their recordings, skips and status.
Select **Details** on a prompt to see its number, language, dataset, category and
external id. Choose **Active**, **Retired** or **All** above the list, and filter by
text, by language, dataset or category (when there's more than one), or to prompts
speakers have skipped.

From a prompt's **⋮** menu, coordinators can edit its text and metadata, retire it with a
reason or make it active again, read speakers' skip reasons and suggested corrections
(also opened by selecting the skip count), and see its version history. Selecting several
prompts lets you retire them or make them active with one reason for all, or change
their language, dataset, or category at once. Editing the text of a prompt that has already been recorded or
skipped retires it and creates a new, linked version, so speakers record the corrected
text and existing recordings keep the text they were read from. The new version says
**Edited from #N**, and **All** lists only the current version; earlier ones are under
**Retired**.

## Datasets

The **Datasets** tab lists datasets. Select a dataset's prompt count ("114 of 120
active") to see its prompts on the **All prompts** tab. Coordinators can retire a dataset (or several at once)
so none of its prompts are offered to speakers, and make it active again later; each
prompt keeps its own status. Editing a dataset changes its name and source, and moves its
prompts to a different language or category, or to a new one created just for that
dataset. Other datasets aren't affected.

## Adding prompts in the database

You can also add rows with the dashboard's **Table Editor** or **SQL Editor**.
Add them in this order, since each table refers to the ones before it:
`language`, `category` (optional), `dataset`, then `prompt`. For example:

```sql
insert into public.language (id, display_name) values ('en', 'English');

insert into public.dataset (id, name, created_by)
select 'starter', 'Starter prompts', id
from public.profile where username = 'coordinator@example.org';

insert into public.prompt (text, language_id, dataset_id) values
  ('The quick brown fox jumps over the lazy dog.', 'en', 'starter'),
  ('How are you today?', 'en', 'starter');
```
