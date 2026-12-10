---
sidebar_position: 1
title: Using the EveryVoice SpeechRecorder
---

# Using the EveryVoice SpeechRecorder

Once a community's site is [set up](../supabase-setup.md), everyone signs in with
the username and password they chose from their invite link. The pages in the
header depend on each person's [roles](#roles).

## Roles

These roles describe the various permissions a user of the site can have. In practise, a single person might have multiple roles. For example, a person who records (i.e. a Speaker) could also have the role of reviewing (i.e. a Reviewer) - or, you could be a one-person show managing everything on the site. A person with the 'Coordinator' role gives people their roles when inviting them, and can change them later.

### Speaker

Is able to record prompts on the **Record** page. See [Recording](./recording.md).

### Reviewer

Is able to listen to recordings on the **Review** page, and marks each one valid or invalid,
or corrects its text. See [Reviewing](./reviewing.md).

### Coordinator

The person with this role runs the community's site: they manage prompts on the **Prompts** page,
export recordings on the **Export** page, and invite and manage people on the **Admin**
page. Your site must always have at least one person with a Coordinator role. See [Managing prompts](./managing-prompts.md), [Exporting recordings](./exporting.md) and [People and activity](./people-and-activity.md).

### Operator

The Operator is the person responsible for setting up and configuring the website; in other words they are the website administrator. They are able to see the **Admin** page's [analytics](./people-and-activity.md#analytics), but not its people or storage settings.
