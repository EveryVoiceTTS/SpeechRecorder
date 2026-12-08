import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BrokerStorageAdaptor } from "./broker-storage-adaptor";
import { RecordingNotFoundError, type ClipRecord } from "./types";

const clip: ClipRecord = {
  clipId: "8f14e45f-ceea-4e7a-9b1e-2f0f6c3b1a11",
  promptId: "42",
  speakerId: "speaker-1",
  audioData: new Blob(["RIFF"], { type: "audio/wav" }),
  durationMs: 1234.4,
  sampleRate: 48000,
  recordedAt: new Date("2026-12-02T10:00:00Z"),
};

/** A Supabase client whose Edge Function replies with `reply`. */
function fakeSupabase(reply: { data?: unknown; error?: unknown }) {
  const invoke = vi
    .fn()
    .mockResolvedValue({ data: null, error: null, ...reply });
  return {
    client: { functions: { invoke } } as unknown as SupabaseClient,
    invoke,
  };
}

describe("BrokerStorageAdaptor", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock
      .mockReset()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("asks the broker for links, sending clip facts but no audio, then uploads the audio", async () => {
    const link = {
      clipId: clip.clipId,
      method: "PUT",
      url: "https://signed/x.wav",
      headers: { "content-type": "audio/wav" },
    };
    const { client, invoke } = fakeSupabase({ data: { uploads: [link] } });

    await new BrokerStorageAdaptor(client).batchSaveRecordings([clip]);

    expect(invoke).toHaveBeenCalledWith("storage", {
      body: {
        action: "upload",
        clips: [
          {
            clipId: clip.clipId,
            promptId: 42,
            durationMs: 1234,
            sampleRate: 48000,
            recordedAt: "2026-12-02T10:00:00.000Z",
          },
        ],
      },
    });
    expect(fetchMock).toHaveBeenCalledWith("https://signed/x.wav", {
      method: "PUT",
      headers: { "content-type": "audio/wav" },
      body: clip.audioData,
    });
  });

  it("reports progress as each clip finishes uploading", async () => {
    const links = ["a", "b"].map((clipId) => ({
      clipId,
      method: "PUT",
      url: `https://signed/${clipId}.wav`,
      headers: {},
    }));
    const { client } = fakeSupabase({ data: { uploads: links } });
    const progress = vi.fn();

    await new BrokerStorageAdaptor(client).batchSaveRecordings(
      [
        { ...clip, clipId: "a" },
        { ...clip, clipId: "b" },
      ],
      progress,
    );

    expect(progress.mock.calls).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
  });

  it("throws when an upload fails", async () => {
    const link = {
      clipId: clip.clipId,
      method: "PUT",
      url: "https://signed/x.wav",
      headers: {},
    };
    const { client } = fakeSupabase({ data: { uploads: [link] } });
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    await expect(
      new BrokerStorageAdaptor(client).batchSaveRecordings([clip]),
    ).rejects.toThrow("1 of 1 recordings couldn't be uploaded");
  });

  it("reports the broker's error message from the health check", async () => {
    const context = new Response(JSON.stringify({ error: "Please sign in." }), {
      status: 401,
    });
    const { client } = fakeSupabase({ error: { context } });

    expect(await new BrokerStorageAdaptor(client).healthCheck()).toEqual({
      ok: false,
      message: "Please sign in.",
    });
  });

  it("rejects with RecordingNotFoundError when the clip's audio isn't in storage", async () => {
    const context = new Response(
      JSON.stringify({ error: "This clip's audio isn't in storage." }),
      { status: 404 },
    );
    const { client } = fakeSupabase({ error: { context } });

    await expect(
      new BrokerStorageAdaptor(client).getRecordingUrl(clip.clipId),
    ).rejects.toBeInstanceOf(RecordingNotFoundError);
  });

  it("lists earlier exports", async () => {
    const exports = [
      {
        folder: "exports/2026-12-08T10-00-00-000Z",
        files: [{ name: "export.json", url: "https://signed/export.json" }],
      },
    ];
    const { client, invoke } = fakeSupabase({ data: { exports } });

    expect(await new BrokerStorageAdaptor(client).listExports()).toEqual(
      exports,
    );
    expect(invoke).toHaveBeenCalledWith("storage", {
      body: { action: "export_history" },
    });
  });

  it("asks the broker for an export with the chosen filters", async () => {
    const result = { folder: "exports/x", clipCount: 2, files: [] };
    const { client, invoke } = fakeSupabase({ data: result });

    expect(
      await new BrokerStorageAdaptor(client).exportDataset({
        statuses: ["valid"],
        languageIds: ["crk"],
      }),
    ).toEqual(result);
    expect(invoke).toHaveBeenCalledWith("storage", {
      body: {
        action: "export",
        filters: { statuses: ["valid"], languageIds: ["crk"] },
      },
    });
  });

  it("returns a playback link", async () => {
    const { client } = fakeSupabase({
      data: { url: "https://signed/play.wav" },
    });

    expect(
      await new BrokerStorageAdaptor(client).getRecordingUrl(clip.clipId),
    ).toBe("https://signed/play.wav");
  });
});
