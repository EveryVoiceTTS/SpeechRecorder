---
sidebar_position: 3
title: Reviewing
---

# Reviewing

[**Reviewers**](./index.md#reviewer) check recordings on the **Review** page. It lists clips that haven't
been reviewed yet, oldest first; any reviewer can review any clip.

## Finding clips

Choose which clips to see with the buttons at the top: **Not reviewed**,
**Valid**, **Invalid** or **All**. Below them, filter by **language**,
**speaker**, **search text** in the prompt, and the dates the clips were
**recorded between**.

Each clip shows its prompt, who recorded it, and your decision: the **Valid** or
**Invalid** button stays highlighted once a clip is reviewed, with the reason
and the reviewer's name under it. Open a clip's **Details** for its waveform, its
prompt number, when it was recorded and reviewed, its language, and its dataset.

## Reviewing a clip

Play a clip with its play button, or open its **Details** to see its waveform.
Then:

- **Valid**: the speaker read the prompt clearly, and the recording is usable.
- **Invalid**: something's wrong (noise, a cut-off word, the wrong text). You
  can give a reason: choose one of the community's reasons, or **Other** to type
  your own. The prompt is offered back to that speaker to record again,
  and invalid clips aren't exported unless a [**coordinator**](./index.md#coordinator) asks for them.
- **Correct text**: the recording is good, but the speaker said something
  slightly different from the prompt. Type what they actually said; the clip is
  marked valid, and exports use your text. The prompt itself doesn't change.

You can change a decision later: show the valid or invalid clips, and choose again.

## Reasons a clip is invalid

The reasons a reviewer can choose from are set in the site's
`community-config.yaml`, under `review`:

```yaml
review:
  invalid_reasons:
    - Background noise
    - Cut off at the start or end
    - Doesn't match the text
    - Mispronounced
  # Also offer "Other", with a text box (true unless set to false).
  allow_other_invalid_reason: true
```

Each reason can be up to 150 characters. Without `invalid_reasons`, reviewers
get just a text box. A reason is always optional.

## Keyboard shortcuts

The **Keyboard shortcuts** button on the page lists these too.

| Key                         | Action                   |
| --------------------------- | ------------------------ |
| <kbd>J</kbd> / <kbd>K</kbd> | Next / previous clip     |
| <kbd>Space</kbd>            | Play or pause            |
| <kbd>V</kbd>                | Valid                    |
| <kbd>I</kbd>                | Invalid                  |
| <kbd>C</kbd>                | Correct the text         |
| <kbd>D</kbd>                | Show or hide the details |
