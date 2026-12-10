---
sidebar_position: 1
title: Using SpeechRecorder
---

# Using SpeechRecorder

Once a community's site is [set up](../supabase-setup.md), everyone signs in with
the username and password they chose from their invite link. The pages in the
header depend on each person's **roles**, and someone can have several:

| Role            | Pages                      | Guide                                                                                                                              |
| --------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Speaker**     | Record                     | [Recording](./recording.md)                                                                                                        |
| **Reviewer**    | Review                     | [Reviewing](./reviewing.md)                                                                                                        |
| **Coordinator** | Prompts, Export, Admin     | [Managing prompts](./managing-prompts.md), [Exporting recordings](./exporting.md), [People and activity](./people-and-activity.md) |
| **Operator**    | Admin (the analytics only) | [People and activity](./people-and-activity.md#analytics)                                                                          |

Coordinators give people their roles when inviting them, and can change them later.

## On every page

- **The cloud icon** in the header shows whether recordings can be saved right now.
  It turns red when the connection is lost or a save fails; point at it for the
  reason, and click it to check again.
- **The account menu** (the person icon) shows who's signed in, and has
  **My activity** (see [People and activity](./people-and-activity.md#my-activity))
  and **Logout**.
