import {
  describe,
  it,
  expect,
  beforeEach,
  beforeAll,
  afterAll,
  vi,
} from "vitest";
import { SetupServer, setupServer } from "msw/node";
import { http, HttpResponse } from "msw";
import { ClipRecord } from "./types";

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
const responses = {
  permissions: http.get(/permissions$/, () => {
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
  about: http.get(/about/, () =>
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
  getFiles: http.get(/files/, ({ request }) => {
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
  postFiles: http.post(/files/, async ({ request }) => {
    const postData = await request.json();
    //if creating a folder
    if (
      postData &&
      postData["mimeType"] &&
      postData["mimeType"] === "application/vnd.google-apps.folder"
    ) {
      return HttpResponse.json({
        kind: "drive#file",
        id: "someId",
        name: (postData && postData["name"]) || "folder",
        mimeType: "application/vnd.google-apps.folder",
      });
    }

    return HttpResponse.json({
      kind: "drive#file",
      id: "10",
      name: "somefile",
      mimeType: (postData && postData["mimeType"]) || "audio/wav",
    });
  }),
  pathFile: http.patch(/file/, () =>
    HttpResponse.json({
      id: "saveid",
    }),
  ),
};

const driveConfig: GoogleDriveConfig = {
  rootFolderId: "abc",
  type: "google_drive",
};
const authConfig: GoogleAuthServiceConfig = {
  type: "google",
  clientId: "someid",
  redirectUri: "http://redirect.com",
};

describe("GoogleDriveStorageAdaptor basics ", () => {
  const adaptor: GoogleDriveStorageAdaptor = new GoogleDriveStorageAdaptor(
    driveConfig,
    authConfig,
    false,
  );

  const validateSessionStatus = vi.spyOn(
    adaptor as unknown as Record<string, unknown>,
    "validateSessionStatus",
  );

  const getOrCreateSentenceFolderSpy = vi.spyOn(
    adaptor as unknown as Record<string, unknown>,
    "getOrCreateSentenceFolder",
  );
  const writeFileSpy = vi.spyOn(
    adaptor as unknown as Record<string, unknown>,
    "writeFile",
  );
  const updateFileSpy = vi.spyOn(
    adaptor as unknown as Record<string, unknown>,
    "updateFile",
  );
  adaptor.initializeDriveClient();
  const server = setupServer(...Object.values(responses));
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });
  afterAll(() => {
    // Disable request interception and clean up.
    server.close();
  });
  beforeEach(async () => {
    await expect(window).toBeDefined();
  });
  it("should pass health check", async () => {
    const status = await adaptor.healthCheck();

    await expect(status.ok).toBe(true);
  });
  it("should save a recording", async () => {
    await adaptor.saveRecording(sampleClip);
    await expect(validateSessionStatus).toHaveBeenCalled();
    await expect(getOrCreateSentenceFolderSpy).toHaveBeenCalled();
    await expect(writeFileSpy).toHaveBeenCalled();
  });
  it("should batch save recordings", async () => {
    await adaptor.batchSaveRecordings([sampleClip, sampleClip]);
    await expect(validateSessionStatus).toHaveBeenCalled();
    await expect(getOrCreateSentenceFolderSpy).toHaveBeenCalled();
    await expect(writeFileSpy).toHaveBeenCalled();
    await expect(updateFileSpy).toHaveBeenCalled();
  });
});
describe("GoogleDriveStorageAdaptor error handling", async () => {
  let server: SetupServer;
  let adaptor: GoogleDriveStorageAdaptor;

  beforeAll(async () => {
    server = setupServer(...Object.values(responses));
    server.listen();
    adaptor = new GoogleDriveStorageAdaptor(driveConfig, authConfig, false);
    await adaptor.initializeDriveClient();
    server.close();
    await expect(window).toBeDefined();
    window.sessionStorage.setItem("drive", "1");
  });

  it("should try to reauthenticate after expired session", async () => {
    const abnormalResponse = {
      ...responses,
      about: http.get(
        /about/,
        () =>
          new HttpResponse(null, {
            status: 401,
            statusText: "(Unauthorized)",
          }), //access_token has expired
      ),
    };

    server = setupServer(...Object.values(abnormalResponse));
    server.listen();

    const validateSessionStatus = vi.spyOn(
      adaptor as unknown as Record<string, unknown>,
      "validateSessionStatus",
    );
    const reAuthenticate = vi.spyOn(
      adaptor as unknown as Record<string, unknown>,
      "reAuthenticate",
    );

    await expect(async () =>
      adaptor.saveRecording(sampleClip),
    ).rejects.toThrow();

    await expect(validateSessionStatus).toHaveBeenCalled();
    await expect(reAuthenticate).toHaveBeenCalled();
    await expect((await adaptor.healthCheck()).ok).toBe(false);
    server.close();
  });
  it("should try to create folders on initialization if folder is empty", async () => {
    const abnormalResponse = {
      ...responses,
      getFiles: http.get(/files/, () => HttpResponse.json({ files: [] })),
    }; //

    server = setupServer(...Object.values(abnormalResponse));
    server.listen();
    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );

    const driveFilesListSpy = vi.spyOn(
      storage as unknown as Record<string, unknown>,
      "driveFilesList",
    );
    const driveFileCreateSpy = vi.spyOn(
      storage as unknown as Record<string, unknown>,
      "driveFileCreate",
    );
    const validateSessionStatus = vi.spyOn(
      storage as unknown as Record<string, unknown>,
      "validateSessionStatus",
    );
    await storage.initializeDriveClient();
    await expect(driveFilesListSpy).toHaveBeenCalled();
    await expect(driveFileCreateSpy).toHaveBeenCalled();
    await expect(validateSessionStatus).toHaveBeenCalled();
    await expect((await storage.healthCheck()).ok).toBe(true);
    server.close();
  });
  it("should fail to initialize adaptor when user does not have access to the shared folder", async () => {
    const abnormalResponse = {
      ...responses,
      permissions: http.get(/permissions$/, () =>
        HttpResponse.json({
          permissions: [],
        }),
      ),
    };

    server = setupServer(...Object.values(abnormalResponse));
    server.listen();
    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );
    await expect(async () => storage.initializeDriveClient()).rejects.toThrow();
    await expect(storage.status).toBe("insufficient_permission");
    await expect((await storage.healthCheck()).ok).toBe(false);

    server.close();
  });
  it("should fail to initialize adaptor when user only has read permission to the shared folder", async () => {
    const abnormalResponse = {
      ...responses,
      permissions: http.get(/permissions$/, () =>
        HttpResponse.json({
          permissions: [
            {
              id: "1",
              type: "user",
              kind: "drive#permission",
              role: "reader",
            },
          ],
        }),
      ),
    }; //

    server = setupServer(...Object.values(abnormalResponse));
    server.listen();
    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );

    await expect(async () => storage.initializeDriveClient()).rejects.toThrow();

    await expect(storage.status).toBe("insufficient_permission");
    await expect((await storage.healthCheck()).ok).toBe(false);
    server.close();
  });
});
