---
sidebar_position: 4
title: Managing prompts
---

# Managing prompts

[**Coordinators**](./index.md#coordinator) manage what [**speakers**](./index.md#speaker) read on the **Prompts** page. It has three tabs:
**Browse and edit**, **Datasets** and **Upload**.

Prompts are grouped by **language**, **dataset** (a batch of prompts, such as one
file) and, optionally, **category** (a theme or kind of prompt, such as "numbers").
Speakers filter by all three on the Record page.

## Uploading prompts

Open the **Upload** tab, then:

1. **Choose a file.** A `.txt` file has one prompt per line. A `.tsv`
   (tab-separated) or `.psv` (pipe-separated) file has one prompt per row and a
   header row with a `text` column, plus optional `secondary_text` and
   `external_id` columns. There's no quoting, so prompts can contain commas and
   quotes freely (but not the separator). CSV isn't supported; save as TSV
   instead. Use `external_id` for an
   identifier from another system, if you need to link recordings back to it.
   The page shows how many prompts it found and previews the first few.
2. **Describe the prompts.** Choose their language and dataset (a batch of
   prompts, such as one file), and optionally a category (a theme or kind of
   prompt, such as "numbers"). Each dropdown lets you create a new entry. A new
   language needs its code (such as `crk`) and name. A new dataset or category
   only needs a name: its id, used in exports, is made from the name ("Farm
   Animals" becomes `farm-animals`) and never changes, even if you rename it.
   If the name has no Latin letters, as in syllabics, you're asked for the id.
3. Select **Add prompts**. Speakers can record them straight away.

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

The **Browse and edit** tab lists existing prompts, and can show only prompts speakers have skipped. Coordinators can edit a prompt's text
and metadata, retire prompts with a reason or make them active again (one at a time, or
several at once with one reason for all), change the language,
dataset, or category of several prompts at once, and read speakers' skip reasons and
suggested corrections. Editing the text of a prompt that has already been recorded or
skipped retires it and creates a new, linked version, so speakers record the corrected
text and existing recordings keep the text they were read from.

## Datasets

The **Datasets** tab lists datasets. Coordinators can retire a dataset (or several at once)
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
