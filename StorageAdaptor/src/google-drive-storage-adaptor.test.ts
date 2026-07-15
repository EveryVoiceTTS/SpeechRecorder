import { describe, it, expect, beforeEach, beforeAll, vi } from "vitest";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";
import { ClipRecord } from "./types";
import type { AudioMetadata } from "./types";
import type { GoogleDriveConfig, GoogleAuthServiceConfig } from "./config";
import { GoogleDriveStorageAdaptor } from "./google-drive-storage-adaptor";

const sampleClip: Readonly<ClipRecord> = {
  clipId: "clip-123",
  speakerId: "speaker-456",
  audioData: new Blob(["dummy-wav-data"], { type: "audio/wav" }),
  durationMs: 5500,
  recordedAt: new Date(),
  sampleRate: 48000,
  sentenceId: "sentence1",
};
const responses = [
  http.get(/permissions$/, () => {
    return HttpResponse.json({
      permissions: [
        {
          id: "1",
          type: "user",
          kind: "drive#permission",
          role: "writer",
        },
        {
          id: "2",
          type: "user",
          kind: "drive#permission",
          role: "reader",
        },
        {
          id: "3",
          type: "user",
          kind: "drive#permission",
          role: "owner",
        },
      ],
      kind: "drive#permissionList",
    });
  }),
  http.get(/about/, () =>
    HttpResponse.json({
      user: {
        kind: "drive#user",
        displayName: "Test ",
        photoLink:
          "https://commons.wikimedia.org/wiki/File:Sample_User_Icon.png",
        me: true,
        permissionId: "1",
        emailAddress: "test@test.com",
      },
    }),
  ),
  http.get(/files/, ({ request }) => {
    const url = new URL(request.url);
    if (
      url.searchParams.get("q")?.includes("application/vnd.google-apps.folder")
    ) {
      return HttpResponse.json({
        files: [
          {
            kind: "drive#file",
            mimeType: "application/vnd.google-apps.folder",
            id: "1",
            name: "exports",
          },
          {
            kind: "drive#file",
            mimeType: "application/vnd.google-apps.folder",
            id: "2",
            name: "metadata",
          },
          {
            kind: "drive#file",
            mimeType: "application/vnd.google-apps.folder",
            id: "3",
            name: "recordings",
          },
          {
            kind: "drive#file",
            mimeType: "application/vnd.google-apps.folder",
            id: "4",
            name: "sentences",
          },
        ],
        kind: "drive#fileList",
        incompleteSearch: false,
      });
    }

    //assume meta data metadata
    return HttpResponse.json({
      files: [
        {
          kind: "drive#file",
          mimeType: "application/json",
          id: "11",
          name: "clips-test.json",
        },
      ],
      kind: "drive#fileList",
      incompleteSearch: false,
    });
  }),
  http.post(/files/, () => {
    return HttpResponse.json({
      kind: "drive#file",
      id: "10",
      name: "4acd4288-91b5-43e8-8837-543ecd58da2b.wav",
      mimeType: "audio/wav",
    });
  }),
  http.patch(/file/, () =>
    HttpResponse.json({
      id: "saveid",
    }),
  ),
];
const server = setupServer(...responses);

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});
describe("GoogleDriveStorageAdaptor basics ", () => {
  let adaptor: GoogleDriveStorageAdaptor;
  const driveConfig: GoogleDriveConfig = {
    rootFolderId: "abc",
    type: "google_drive",
  };
  const authConfig: GoogleAuthServiceConfig = {
    type: "google",
    clientId: "someid",
    redirectUri: "http://redirect.com",
  };
  adaptor = new GoogleDriveStorageAdaptor(driveConfig, authConfig, true);
  let logSpy;
  const healthCheckSpy = vi.spyOn(adaptor, "healthCheck");

  const getOrCreateSentenceFolderSpy = vi.spyOn(
    adaptor as unknown,
    "getOrCreateSentenceFolder",
  );
  const writeFileSpy = vi.spyOn(adaptor as unknown, "writeFile");
  beforeEach(() => {
    expect(window).toBeDefined();
    logSpy = vi.spyOn(console, "log");
  });
  it("should pass health check", async () => {
    const status = await adaptor.healthCheck();

    expect(status.ok).toBe(true);
  });
  it("should save a recording", async () => {
    await adaptor.saveRecording(sampleClip);
    expect(healthCheckSpy).toHaveBeenCalled();
    expect(getOrCreateSentenceFolderSpy).toHaveBeenCalled();
    expect(writeFileSpy).toHaveBeenCalled();
  });
  it("should batch save recordings", async () => {
    await adaptor.batchSaveRecordings([sampleClip, sampleClip]);
    expect(healthCheckSpy).toHaveBeenCalled();
    expect(getOrCreateSentenceFolderSpy).toHaveBeenCalled();
    expect(writeFileSpy).toHaveBeenCalled();
  });
});
