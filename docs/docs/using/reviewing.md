---
sidebar_position: 3
title: Reviewing
---

# Reviewing

[**Reviewers**](./index.md#reviewer) check recordings on the **Review** page. It lists clips that haven't
been reviewed yet, oldest first; any reviewer can review any clip.

## Finding clips

Filter by **status** (not reviewed yet, valid, invalid, or all), **language**,
**speaker**, **search text** in the prompt, and the dates the clips were
**recorded between**. Each clip shows its prompt, who recorded it and when (by
display name), and its status.

## Reviewing a clip

Play a clip with its play button, or open its **waveform** to see and hear it in
full. Then:

- **Valid**: the speaker read the prompt clearly, and the recording is usable.
- **Invalid**: something's wrong (noise, a cut-off word, the wrong text). You
  can give a reason. The prompt is offered back to that speaker to record again,
  and invalid clips aren't exported unless a [**coordinator**](./index.md#coordinator) asks for them.
- **Correct text**: the recording is good, but the speaker said something
  slightly different from the prompt. Type what they actually said; the clip is
  marked valid, and exports use your text. The prompt itself doesn't change.

You can change a decision later: filter by valid or invalid, and choose again.

## Keyboard shortcuts

| Key                         | Action                    |
| --------------------------- | ------------------------- |
| <kbd>J</kbd> / <kbd>K</kbd> | Next / previous clip      |
| <kbd>Space</kbd>            | Play or pause             |
| <kbd>V</kbd>                | Valid                     |
| <kbd>I</kbd>                | Invalid                   |
| <kbd>C</kbd>                | Correct the text          |
| <kbd>W</kbd>                | Show or hide the waveform |
