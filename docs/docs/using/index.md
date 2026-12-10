---
sidebar_position: 1
title: Using SpeechRecorder
---

# Using SpeechRecorder

Once a community's site is [set up](../supabase-setup.md), everyone signs in with
the username and password they chose from their invite link. The pages in the
header depend on each person's [roles](#roles).

## Roles

Someone can have several roles. Coordinators give people their roles when inviting
them, and can change them later.

### Speaker

Records prompts on the **Record** page. See
[Recording](./recording.md).

### Reviewer

Listens to recordings on the **Review** page, and marks each one valid or invalid,
or corrects its text. See [Reviewing](./reviewing.md).

### Coordinator

Runs the community's site: manages prompts on the **Prompts** page, exports
recordings on the **Export** page, and invites and manages people on the **Admin**
page. There's always at least one. See [Managing prompts](./managing-prompts.md),
[Exporting recordings](./exporting.md) and
[People and activity](./people-and-activity.md).

### Operator

Keeps an eye on progress: sees the **Admin** page's
[analytics](./people-and-activity.md#analytics), but not its people or storage
settings.

## On every page

- **The cloud icon** in the header shows whether recordings can be saved right now.
  It turns red when the connection is lost or a save fails; point at it for the
  reason, and click it to check again.
- **The account menu** (the person icon) shows who's signed in, and has
  **My activity** (see [People and activity](./people-and-activity.md#my-activity))
  and **Logout**.
