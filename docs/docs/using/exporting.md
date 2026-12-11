---
sidebar_position: 5
title: Exporting recordings
# The app links to this address, so it stays at /exporting.
slug: /exporting
---

# Exporting recordings

[**Coordinators**](./index.md#coordinator) export recordings from the app's **Export** page, as a dataset in
[EveryVoice](https://github.com/EveryVoiceTTS) format.

## Choosing what to export

- **Valid clips** are always included, with the reviewer's corrected text where
  there is one. Tick the boxes to also include clips not reviewed yet, or clips
  marked invalid.
- Narrow it down by **language**, **dataset**, **speaker** and the **dates** the
  clips were recorded (days in your own time zone). Leave a list empty to
  include all of them.

## What you get

Every export saves its metadata in your storage, in
`exports/<date and time>/`, as a log of what was exported, when and by whom:

| File           | What it holds                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `metadata.psv` | EveryVoice metadata: one line per clip, with the text shown (`raw_text`), the text spoken (`text`), the speaker's id, language, dataset, category and source. |
| `clips.json`   | Every detail of each clip, including its review.                                                                                                              |
| `people.json`  | The ids of the speakers, reviewers and the person who made the export, with their display names.                                                              |
| `export.json`  | Who made the export, when, and with which choices.                                                                                                            |
| `README.txt`   | A plain-language description of the above.                                                                                                                    |

This log doesn't copy the audio: it points at the recordings already in
`recordings/<prompt id>/<clip id>.wav`. After an export, **Download metadata
(zip)** gives you these files in one zip (for 10 minutes).

Select **Create export** to make one. You can then also download an audio zip
(**Save audio zip**), with the recordings and the same metadata; leave it if you
only want the record, or will copy the audio from your storage yourself. Choose
where the audio goes in it before creating the export:

- **Nested** (the default): `recordings/<prompt id>/<clip id>.wav`, as in
  storage.
- **Flat**: tick "put all audio in one `wavs/` folder" to get
  `wavs/<clip id>.wav`. The basenames in `metadata.psv` are then relative to
  `wavs/`.

If a clip's audio isn't in storage, the zip leaves it out and lists it in
`missing-audio.txt`.

### Sample rates

Most clips are saved at the community's sample rate, but a speaker whose
microphone can't reach it is recorded at their microphone's rate instead (the
Record page tells them). If an export mixes rates, the Export page says how many
clips there are at each, and `export.json` and `README.txt` list them too.
EveryVoice resamples audio when preprocessing, so mixed rates still train, but
clips below the community's rate carry less detail.

## Earlier exports

Below the form, **Earlier exports** lists the ten most recent exports saved in
your storage, newest first: when each was made, how many clips it has, who made it,
and what was chosen.

- **Download metadata (zip)** downloads that export's metadata files again.
- **Use these choices** fills in the form with that export's choices, to repeat
  it (for example, to get the clips recorded since) or to adjust it.

## Limits to know about

Recordings are large: about 5 MB per minute at 44.1 kHz, and 11.5 MB per minute
at 96 kHz. The Export page shows the zip's estimated size before you save it.

**Data transfer ("egress").** Downloading a zip moves all of its audio out of
your storage, and storage providers count that. Supabase plans include a
monthly egress allowance; beyond it you may be charged, or on the free plan,
limited. Check your project's **Usage** page in the Supabase dashboard before
large or repeated downloads. The app can't see how much allowance is left.

**Browser.** Chrome and Edge save the zip to disk as it's built, so it can be
any size. Firefox and Safari build it in memory, so the app limits zips there
to 1 GB.

**Disk space.** You'll need as much free space as the zip's size.

**Time.** The zip is built in your browser, from recordings downloaded one at a
time. Keep the tab open and the computer awake until it finishes. If it's
interrupted, the partly written file is incomplete: start again.

**Big exports.** To keep each download manageable, export one speaker, dataset
or date range at a time.
