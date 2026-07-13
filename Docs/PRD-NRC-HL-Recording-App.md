# Product Requirements Document
## NRC/HL Recording App

**Version:** 0.1 (Draft)
**Date:** 2026-04-21
**Status:** For review

---

## 1. Problem Statement

Creating high-quality TTS (text-to-speech) datasets for Indigenous languages is challenging. Coordinating data between multiple different people (people working to create text, people recording, people pull data for modelling) is error-prone and results in frustration and lost time/data. Existing tools like Mozilla CommonVoice require centralized infrastructure, making them expensive and unsuitable for communities that need data sovereignt. This project builds a recording web application that mirrors the CommonVoice user experience but is designed for distributed, community-controlled deployment.

---

## 2. Goals

- Make it easy for speakers to contribute recordings through a simple, familiar interface
- Give community coordinators control over sentence lists, recording targets, and data validation
- Allow each community to host their own instance and choose their own storage backend
- Produce parallel text/audio data in a format suitable for TTS model training

---

## 3. Users

### Speaker (Contributor)
A community member who records sentences. May have limited technical capabilities. Needs a simple, low-friction interface that works on a standard laptop or desktop browser. May record in short sessions of 10–30 minutes, or longer sessions of multiple hours. Might record in settings with intermittent network issues.

### Reviewer (Contributor)
A community member who reviews sentences and annotates recorded sentences. May have limited technical capabilities. Needs a simple, low-friction interface that works on a standard laptop or desktop browser. May review in short sessions of 10–30 minutes, or longer sessions of multiple hours. Might review in settings with intermittent network issues.

### Coordinator
A community language coordinator or researcher who manages the recording project. Uploads sentence lists, monitors coverage, reviews and validates clips, and configures the instance. The coordinator should have the ability to add/remove users. Has moderate technical literacy.

### Instance Operator
A technically capable person (often the same as the coordinator in smaller communities) who deploys and maintains the app. Configures the storage backend and community settings via `community-config.yaml`.

---

## 5. Core User Flows

### 5.1 Contributor: Recording a sentence

(look to HeritageLab or CommonVoice for inspiration)

1. Contributor navigates to the community's instance URL
2. Signs in and continues as a registered speaker
3. Contributor can select which sentences to record (i.e. language, dataset or other filters, and whether the sentence prompt order should be randomized, default yes)
4. A sentence is displayed in large, readable text. A sentence can be skipped and a plain text reason (<150 char) can be provided
5. Contributor clicks **Record**, reads the sentence aloud, clicks **Stop**
6. Contributor listens back to their recording
7. Contributor clicks **Submit** to accept, or **Re-record** to try again
8. Next sentence is displayed automatically
9. After 5 sentences, speaker submits recordings and receives some sort of congratulatory message upon successful storage to DB.
10. Session ends when contributor chooses to stop or the queue is exhausted

### 5.2 Option A: Coordinator: Uploading sentences via Web UI

1. Coordinator signs in with a coordinator account
2. Navigates to the **Sentence Management** panel
3. Uploads a CSV or plain text file of sentences (I think we might need some dataset metadata as well, like language code, source, domain (e.g., "conversational", "numbers"), for filtering)
4. Sentences are added to the queue for speakers to record

### 5.2 Option B: Instance Operator: Uploading sentences via GitHub

1. Instance Operator signs in to a GitHub account
2. Uploads a CSV or plain text file of sentences
3. Trigger builds the site and adds new sentences to the queue

### 5.3 Reviewer: Reviewing and validating clips

1. Reviewer navigates to the **Review** panel
2. Each clip is presented with the source sentence and audio playback
3. Reviewer marks each clip as **Valid** or **Invalid** (with optional reason)

### 5.4a Option A: Coordinator: Exporting a dataset via Web UI

1. Coordinator navigates to **Export**
2. Selects export format (e.g., EveryVoice, CommonVoice TSV + audio)
3. Export is generated and written to the configured storage backend
4. Coordinator receives a download link or path to the export

### 5.4b Option B: Instance Operator: Exporting a dataset via 3rd party storage

1. Instance Operator navigates to **3rd party data storage solution**
2. There is some documented process for how to download dataset

---

## 6. Feature Requirements

### 6.1 Recording UI

- Display one sentence at a time in large, legible text
- Display waveform that's been recorded
- Support microphone access via the browser Web Audio API
- Show a real-time audio sound level meter indicator while recording
- Allow contributors to listen back before submitting
- Client-side quality checks: reject clips that are too short (<1s), too silent, or clipped
- Keyboard shortcut support (space to record/stop, enter to submit)
- Allow the user to record 5 sentences before progressing to another batch of 5.
- Progress indicator showing sentences completed in the current session

### 6.2 Sentence Management

- Import sentences from CSV (one sentence per row) or plain text (one per line)
- Prevent the same sentence from being served to the same contributor twice
- Support sentence metadata: language code, source, domain (e.g., "conversational", "numbers")

### 6.3 Authentication and Identity

- Coordinator accounts with username/password login
- Contributors accounts with username/password login
- Contributor ID is attached to every clip for per-speaker dataset analysis
- Optional: OAuth login (Google, GitHub) — v2

### 6.4 Review and Validation

- Audio playback with waveform display in the review panel
- Single-click valid/invalid workflow for fast coordinator review
- Filter clips by: sentence, contributor, validation status, date range

### 6.5 Dataset Export

- Export validated clips with accompanying metadata manifest
- Support EveryVoice format (audio files + metadata.psv) for v1
- Export only validated clips by default; option to include un-validated

### 6.6 Administration

- Community configuration via `community-config.yaml` (see ADR)
- Storage backend selection and configuration in the same file
- Basic usage dashboard: clips recorded today, total clips, sentences complete

---

## 7. UI Reference

The UI should closely follow the Mozilla CommonVoice recording interface. Key design principles:

- Large sentence text, centred on screen
- Prominent record button with clear active/inactive states
- Minimal chrome — the recording action should dominate the screen

Please review the CommonVoice interface before development begins: https://commonvoice.mozilla.org/en/speak

---

## 8. Acceptance Criteria (v1)

- A contributor can complete a recording session of 20 sentences without errors
- A coordinator can upload a sentence list and see it appear in the queue within 30 seconds (if 5.2a) or 2 hours (if 5.2b)
- A coordinator can review and validate 50 clips in under 10 minutes
- A dataset export produces a valid EveryVoice-format archive
- The app can be deployed by an operator following the setup documentation in under 3 hours
- All recorded audio and metadata is written only to the configured storage backend

---

## 9. Out of Scope for v1

- i18n
- Automatic audio quality scoring
- Prompt prioritization based on phonological coverage
- Cloud-based resampling or other audio manipulation
- Federated dataset sharing between community instances
- Speaker demographic collection
- Gamification or contributor leaderboards
