export interface Speaker {
  id: string;
  pin: string;
  name: string | null;
  photoUrl?: string;
}

/**
 * @deprecated
 */
export async function verifyPin(pin: string): Promise<Speaker> {
  console.warn(
    "verifyPin() has been stubbed out until we implement cloud based authentication",
  );
  return { id: `user_${pin}`, pin: "1234", name: "A user" };

  // const res = await fetch("/api/auth", {
  //   method: "POST",
  //   headers: { "Content-Type": "application/json" },
  //   body: JSON.stringify({ pin }),
  // });
  // if (!res.ok) {
  //   const data = await res.json().catch(() => ({}));
  //   throw new Error(data.error || "Authentication failed");
  // }
  // return res.json();
}

/**
 * @deprecated
 */
export async function fetchProgress(
  _speakerId: string,
): Promise<Record<string, number>> {
  console.warn(
    "fetchProgress() has been stubbed out until we implement data access methods",
  );
  return {
    words: 0,
    sentences: 0,
    questions: 0,
    grammar: 0,
  };

  // const res = await fetch(`/api/progress?speaker_id=${speakerId}`);
  // if (!res.ok) throw new Error("Failed to load progress");
  // const data = await res.json();
  // return data.progress;
}

/**
 * @deprecated
 */
export async function fetchLatestPrompt(
  _speakerId: string,
): Promise<Record<string, string>> {
  console.warn(
    "fetchLatestPrompt() has been stubbed out until we implement data access methods",
  );
  return {
    words: "",
    sentences: "",
    questions: "",
    grammar: "",
  };

  //   const res = await fetch(`/api/progress?speaker_id=${speakerId}`);
  //   if (!res.ok) throw new Error("Failed to load latestPrompt");
  //   const data = await res.json();
  //   return data.latestprompts;
}

/**
 * @deprecated
 */
export async function saveProgress(
  _speakerId: string,
  _items: { prompt_id: string; category: string }[],
): Promise<void> {
  console.warn(
    "saveProgress() has been stubbed out until we implement data access methods",
  );

  // const res = await fetch("/api/progress", {
  //   method: "POST",
  //   headers: { "Content-Type": "application/json" },
  //   body: JSON.stringify({ speaker_id: speakerId, items }),
  // });
  // if (!res.ok) throw new Error("Failed to save progress");
}

export interface NoteItem {
  prompt_id: string;
  category: string;
  note: string;
}

/**
 * @deprecated
 */
export async function saveNotes(
  _speakerId: string,
  _items: NoteItem[],
): Promise<void> {
  console.warn(
    "saveNotes() has been stubbed out until we implement data access methods",
  );
  // const res = await fetch("/api/notes", {
  //   method: "POST",
  //   headers: { "Content-Type": "application/json" },
  //   body: JSON.stringify({ speaker_id: speakerId, items }),
  // });
  // if (!res.ok) throw new Error("Failed to save notes");
}

/**
 * @deprecated
 */
export async function setupDatabase(): Promise<void> {
  console.warn(
    "setupDatabase() has been stubbed out until we implement data access methods",
  );
  // const res = await fetch("/api/setup", { method: "POST" });
  // if (!res.ok) throw new Error("Failed to initialize database");
}
