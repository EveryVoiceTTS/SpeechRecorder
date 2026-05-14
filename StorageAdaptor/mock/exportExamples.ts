// --- EveryVoice metadata.psv ---
// Pipe-separated values file written alongside the audio files in the everyvoice export.
// Columns: basename | raw_text | speaker | id | text | language | dataset | domain | source
//
// basename  — audio filename without extension (e.g. TEST0001, LJ050-0259)
// raw_text  — verbatim text as provided in the sentence list
// speaker   — speakerId from the ClipRecord
// id        — Sentence.id
// text      — Sentence.text (may differ from raw_text if normalized)
// language  — Sentence.language
// dataset   — Sentence.dataset
// domain    — Sentence.domain
// source    — Sentence.source

export const everyvoiceMetadataPsv = `basename|raw_text|speaker|id|text|language|dataset|domain|source
TEST0001|The sun rises over the mountains in the morning.|speaker-001|sent-001|The sun rises over the mountains in the morning.|xyz|dataset-alpha|nature|nature.csv
TEST0002|We gather near the river every summer.|speaker-001|sent-002|We gather near the river every summer.|xyz|dataset-alpha|conversational|conversation.psv
TEST0003|The sun rises over the mountains in the morning.|speaker-002|sent-001|The sun rises over the mountains in the morning.|xyz|dataset-alpha|nature|nature.csv
TEST0004|The children are learning the old songs.|speaker-002|sent-003|The children are learning the old songs.|xyz|dataset-alpha|conversational|elders-archive.txt
TEST0005|Fresh berries grow along the northern path.|speaker-003|sent-004|Fresh berries grow along the northern path.|xyz|dataset-alpha|nature|nature.csv
`;

// --- JSON export ---
// Array of objects combining ClipRecord metadata with Sentence fields, not totally sure if this is how we should export things.
// Open to suggestions.

export const jsonExportContent = [
  {
    clipId: "clip-001",
    sentenceId: "sent-001",
    speakerId: "speaker-001",
    audioFile: "clip-001.wav",
    durationMs: 2340,
    sampleRate: 48000,
    recordedAt: "2026-05-01T10:15:00.000Z",
    sentence: {
      id: "sent-001",
      text: "The sun rises over the mountains in the morning.",
      language: "xyz",
      dataset: "dataset-alpha",
      domain: "nature",
      source: "community-contributed",
    },
  },
  {
    clipId: "clip-002",
    sentenceId: "sent-002",
    speakerId: "speaker-001",
    audioFile: "clip-002.wav",
    durationMs: 1870,
    sampleRate: 48000,
    recordedAt: "2026-05-01T10:16:12.000Z",
    sentence: {
      id: "sent-002",
      text: "We gather near the river every summer.",
      language: "xyz",
      dataset: "dataset-alpha",
      domain: "conversational",
      source: "community-contributed",
    },
  },
];
