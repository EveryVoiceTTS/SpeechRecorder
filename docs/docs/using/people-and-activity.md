---
sidebar_position: 6
title: People and activity
---

# People and activity

The **Admin** page is for [**coordinators**](./index.md#coordinator) and [**operators**](./index.md#operator). Coordinators see everything
on it; operators see only the [analytics](#analytics).

## People

Coordinators manage people on the **Admin** page.

1. **Invite someone.** Enter their display name and [roles](./index.md#roles), and
   choose how many days the link stays valid (7 by default). Copy the link that appears
   and share it with that person, for example by text message or in person. It's shown
   only once, because only a scrambled form of it is stored.
2. **They create their account.** The link lets them choose a username and password.
   Each link works once.
3. **Approve them.** Their account waits as "Waiting for approval" until a coordinator
   selects **Approve**, so a link that ends up with the wrong person can't be used to get
   in. They can then sign in with their username.

On the same page, coordinators can change someone's display name or roles, disable or
re-enable an account (disabling signs the person out straight away, even if they're in
the middle of using the app; their recordings are kept),
cancel unused invites, and **create a password reset link** for someone who has forgotten
their password. Reset links also work once, and expire after 24 hours.

The available roles are `speaker`, `reviewer`, `coordinator`, and `operator`. There must
always be at least one active coordinator, and coordinators can't remove their own
coordinator role.

## Google Drive

When the community's recordings are saved to Google Drive, the Admin page also shows
which Google account they go to, and lets a coordinator connect one. See
[Storage options](../storage.md#google-drive).

## Analytics

The analytics show the community's progress:

- **Totals**: the prompts available, how many have been recorded, how many have
  been reviewed and found valid, and the hours of valid audio.
- **Languages** and **Datasets**: progress for each, in alphabetical order, as a
  chart or a table. Retired datasets are still counted, and marked "(retired)",
  since their recordings are still part of the community's work.
- **Speakers** and **Reviewers** (coordinators only): recorded audio per speaker,
  and reviews submitted per reviewer. Reviewers share one queue, so there's no
  "assigned" count.

## My activity

Everyone can open **My activity** from the account menu. Speakers see the clips
they've recorded (today, in the last 7 days, in total) and how much audio that is.
Reviewers see their reviews: how many today and in total, and how many they marked
valid, marked invalid, or corrected. Each has a chart of the last 30 days.
