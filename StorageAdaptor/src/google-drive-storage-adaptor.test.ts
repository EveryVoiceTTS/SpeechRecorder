import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  beforeAll,
  afterAll,
  vi,
} from "vitest";
import { SetupServer, setupServer } from "msw/node";
import { http, HttpResponse } from "msw";
import { ClipRecord } from "./types";

import type { GoogleDriveConfig, GoogleAuthServiceConfig } from "./config";
import { GoogleDriveStorageAdaptor } from "./google-drive-storage-adaptor";
import { toAudioMetadata, type AudioMetadata } from "./types";
type ApiResponseMeta = {
  kind: string;
  name: string;
  id: string;
  parents: string[];
  mimeType: string;
};
const driveConfig: GoogleDriveConfig = {
  rootFolderId: crypto.randomUUID(),
  type: "google_drive",
};
const authConfig: GoogleAuthServiceConfig = {
  type: "google",
  clientId: crypto.randomUUID(),
  redirectUri: "http://redirect.com",
};

const sampleClip: Readonly<ClipRecord> = {
  clipId: crypto.randomUUID(),
  speakerId: crypto.randomUUID(),
  audioData: new Blob(["dummy-wav-data"], { type: "audio/wav" }),
  durationMs: 5500,
  recordedAt: new Date(),
  sampleRate: 48000,
  sentenceId: crypto.randomUUID(),
};
const folderList: ApiResponseMeta[] = [
  {
    kind: "drive#file",
    mimeType: "application/vnd.google-apps.folder",
    id: crypto.randomUUID(),
    name: "exports",
    parents: [driveConfig.rootFolderId],
  },
  {
    kind: "drive#file",
    mimeType: "application/vnd.google-apps.folder",
    id: crypto.randomUUID(),
    name: "metadata",
    parents: [driveConfig.rootFolderId],
  },
  {
    kind: "drive#file",
    mimeType: "application/vnd.google-apps.folder",
    id: crypto.randomUUID(),
    name: "recordings",
    parents: [driveConfig.rootFolderId],
  },
  {
    kind: "drive#file",
    mimeType: "application/vnd.google-apps.folder",
    id: crypto.randomUUID(),
    name: "sentences",
    parents: [driveConfig.rootFolderId],
  },
];
folderList.push({
  kind: "drive#file",
  mimeType: "application/vnd.google-apps.folder",
  id: crypto.randomUUID(),
  name: sampleClip.sentenceId,
  parents: [folderList[2].id], // parent is "recording" folder
});
const fullPermissionList = [
  {
    id: crypto.randomUUID(),
    type: "user",
    kind: "drive#permission",
    role: "writer",
  },
  {
    id: crypto.randomUUID(),
    type: "user",
    kind: "drive#permission",
    role: "reader",
  },
  {
    id: crypto.randomUUID(),
    type: "user",
    kind: "drive#permission",
    role: "owner",
  },
];

const responses = {
  permissions: http.get(/permissions$/, () => {
    return HttpResponse.json({
      permissions: fullPermissionList,
      kind: "drive#permissionList",
    });
  }),
  about: http.get(/about/, () => {
    return HttpResponse.json({
      user: {
        kind: "drive#user",
        displayName: "Test ",
        photoLink:
          "https://commons.wikimedia.org/wiki/File:Sample_User_Icon.png",
        me: true,
        permissionId: crypto.randomUUID(),
        emailAddress: "test@test.com",
      },
    });
  }),
  getFiles: http.get(/files/, ({ request }) => {
    const url = new URL(request.url);
    //If looking for folder list
    if (
      url.searchParams.get("q")?.includes("application/vnd.google-apps.folder")
    ) {
      return HttpResponse.json({
        files: folderList.filter((folder) =>
          url.searchParams.get("q")?.includes("parent")
            ? url.searchParams.get("q")?.includes(folder.parents[0])
            : true,
        ),
        kind: "drive#fileList",
        incompleteSearch: false,
      });
    } else if (url.searchParams.get("alt") === "media") {
      //downloading user recordings metadata file
      const response = new HttpResponse(
        `[
        {
          "clipId": "${crypto.randomUUID()}",
          "speakerId": "${crypto.randomUUID()}",
          "durationMs": 5500,
          "recordedAt": "${new Date()}",
          "sampleRate": 48000,
          "sentenceId":"${crypto.randomUUID()}"
        }
      ]`,
        {
          status: 200,
          statusText: "OK",
        },
      );
      return response;
    }
    //get user metadata file metadata
    if (request.url.match(/files\/[\w-]+$/)) {
      return HttpResponse.json({
        kind: "drive#file",
        mimeType: "application/json",
        id: crypto.randomUUID(),
        name: "clips-test.json",
      });
    }

    //list meta data metadata
    return HttpResponse.json({
      files: [
        {
          kind: "drive#file",
          mimeType: "application/json",
          id: crypto.randomUUID(),
          name: "clips-test.json",
        },
      ],
      kind: "drive#fileList",
      incompleteSearch: false,
    });
  }),
  postFiles: http.post(/files/, async ({ request }) => {
    type PostData = {
      mimeType: string;
      name: string;
      parents?: string[];
    };
    const postData = (await request.json()) as PostData;

    //if creating a folder
    if (
      postData &&
      postData["mimeType"] &&
      postData["mimeType"] === "application/vnd.google-apps.folder"
    ) {
      return HttpResponse.json(
        folderList
          .filter((folder) => folder.name === postData["name"])
          .shift() || {
          kind: "drive#file",
          id: crypto.randomUUID(),
          name: (postData && postData["name"]) || "folder",
          mimeType: "application/vnd.google-apps.folder",
        },
      );
    }

    return HttpResponse.json({
      kind: "drive#file",
      id: crypto.randomUUID(),
      name: "somefile",
      mimeType: (postData && postData["mimeType"]) || "audio/wav",
    });
  }),
  patchFile: http.patch(/file/, () =>
    HttpResponse.json({
      id: crypto.randomUUID(),
    }),
  ),
};

describe("GoogleDriveStorageAdaptor basics ", () => {
  const adaptor: GoogleDriveStorageAdaptor = new GoogleDriveStorageAdaptor(
    driveConfig,
    authConfig,
    false,
  );
  /**
   * Testing private methods of the adaptor to ensure that they are called .
   */
  const validateSessionStatus = vi.spyOn(
    adaptor as unknown as {
      validateSessionStatus: GoogleDriveStorageAdaptor["validateSessionStatus"];
    },
    "validateSessionStatus",
  );

  const getOrCreateSentenceFolder = vi.spyOn(
    adaptor as unknown as {
      getOrCreateSentenceFolder: GoogleDriveStorageAdaptor["getOrCreateSentenceFolder"];
    },
    "getOrCreateSentenceFolder",
  );
  const writeFile = vi.spyOn(
    adaptor as unknown as { writeFile: GoogleDriveStorageAdaptor["writeFile"] },
    "writeFile",
  );
  const updateFile = vi.spyOn(
    adaptor as unknown as {
      updateFile: GoogleDriveStorageAdaptor["updateFile"];
    },
    "updateFile",
  );
  const getSpeakerMetaData = vi.spyOn(
    adaptor as unknown as {
      getSpeakerMetaData: GoogleDriveStorageAdaptor["getSpeakerMetaData"];
    },
    "getSpeakerMetaData",
  );
  const saveSpeakerMetaData = vi.spyOn(
    adaptor as unknown as {
      saveSpeakerMetaData: GoogleDriveStorageAdaptor["saveSpeakerMetaData"];
    },
    "saveSpeakerMetaData",
  );
  const readTextFile = vi.spyOn(
    adaptor as unknown as {
      readTextFile: GoogleDriveStorageAdaptor["readTextFile"];
    },
    "readTextFile",
  );
  const readJsonFile = vi.spyOn(
    adaptor as unknown as {
      readJsonFile: GoogleDriveStorageAdaptor["readJsonFile"];
    },
    "readJsonFile",
  );
  const driveGetFileData = vi.spyOn(
    adaptor as unknown as {
      driveGetFileData: GoogleDriveStorageAdaptor["driveGetFileData"];
    },
    "driveGetFileData",
  );

  const server = setupServer(...Object.values(responses));
  beforeAll(async () => {
    server.listen({ onUnhandledRequest: "error" });
    window.sessionStorage.setItem("drive", crypto.randomUUID()); // bypass the auth process
    await adaptor.initializeDriveConnection(crypto.randomUUID());
  });
  afterAll(() => {
    // Disable request interception and clean up.
    server.close();
  });
  beforeEach(async () => {
    await expect(window).toBeDefined();
  });
  afterEach(() => {
    vi.clearAllMocks();
    server.resetHandlers();
  });
  it("should pass health check", async () => {
    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);
    expect(status.message).toBe("ready");
  });
  it("should try to create folders on initialization if shared folder is empty", async () => {
    const simulatedResponse = {
      ...responses,
      getFiles: http.get(/files/, () =>
        HttpResponse.json({
          files: [],
          kind: "drive#fileList",
          incompleteSearch: false,
        }),
      ),
    }; //
    server.use(...Object.values(simulatedResponse));

    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );

    const driveFilesListSpy = vi.spyOn(
      storage as unknown as {
        driveFilesList: GoogleDriveStorageAdaptor["driveFilesList"];
      },
      "driveFilesList",
    );
    const driveFileCreateSpy = vi.spyOn(
      storage as unknown as {
        driveFileCreate: GoogleDriveStorageAdaptor["driveFileCreate"];
      },
      "driveFileCreate",
    );

    await storage.initializeDriveConnection();
    expect(driveFilesListSpy).toHaveBeenCalled();
    expect(driveFileCreateSpy).toHaveBeenCalled();
    expect(driveFileCreateSpy).toHaveBeenCalledTimes(4); // 4 folders should be created
    expect(driveFileCreateSpy).toHaveBeenCalledWith({
      name: "exports",
      mimeType: "application/vnd.google-apps.folder",
      parents: [driveConfig.rootFolderId],
    });
    expect(driveFileCreateSpy).toHaveBeenCalledWith({
      name: "metadata",
      mimeType: "application/vnd.google-apps.folder",
      parents: [driveConfig.rootFolderId],
    });
    expect(driveFileCreateSpy).toHaveBeenCalledWith({
      name: "recordings",
      mimeType: "application/vnd.google-apps.folder",
      parents: [driveConfig.rootFolderId],
    });
    expect(driveFileCreateSpy).toHaveBeenCalledWith({
      name: "sentences",
      mimeType: "application/vnd.google-apps.folder",
      parents: [driveConfig.rootFolderId],
    });

    expect((await storage.healthCheck()).ok).toBe(true);
  });
  it("should save a recording", async () => {
    await adaptor.saveRecording(sampleClip);
    expect(validateSessionStatus).toHaveBeenCalled();
    expect(getOrCreateSentenceFolder).toHaveBeenCalled();
    expect(getOrCreateSentenceFolder).toHaveBeenCalledWith(
      sampleClip.sentenceId,
    );
    expect(readTextFile).toHaveBeenCalled();
    expect(readJsonFile).toHaveBeenCalled();
    expect(driveGetFileData).toHaveBeenCalled();
    expect(writeFile).toHaveBeenCalled();
    expect(writeFile).toHaveBeenCalledWith(
      expect.stringContaining(sampleClip.clipId),
      expect.any(Blob),
      expect.anything(),
    );
    expect(updateFile).toHaveBeenCalled();
    expect(getSpeakerMetaData).toHaveBeenCalled();
    expect(getSpeakerMetaData).toHaveBeenCalledWith(
      `clips-${sampleClip.speakerId}.json`,
    );
    expect(saveSpeakerMetaData).toHaveBeenCalled();
    const metadata = toAudioMetadata(sampleClip);
    expect(saveSpeakerMetaData).toHaveBeenCalledWith(
      `clips-${sampleClip.speakerId}.json`,
      expect.arrayContaining<AudioMetadata>([metadata]),
    );
  });
  it("should batch save recordings", async () => {
    await adaptor.batchSaveRecordings([sampleClip, sampleClip]);
    expect(validateSessionStatus).toHaveBeenCalled();
    expect(getOrCreateSentenceFolder).toHaveBeenCalled();
    expect(readTextFile).toHaveBeenCalled();
    expect(readJsonFile).toHaveBeenCalled();
    expect(driveGetFileData).toHaveBeenCalled();
    expect(writeFile).toHaveBeenCalled();
    expect(updateFile).toHaveBeenCalled();
    expect(getSpeakerMetaData).toHaveBeenCalled();
    expect(saveSpeakerMetaData).toHaveBeenCalled();
  });
  it("should create user meta data file if it does not exist", async () => {
    const simulatedResponse = {
      getFiles: http.get(/files/, ({ request }) => {
        const url = new URL(request.url);
        //If looking for folder list
        if (
          url.searchParams
            .get("q")
            ?.includes("application/vnd.google-apps.folder")
        ) {
          return HttpResponse.json({
            files: folderList.filter((folder) =>
              url.searchParams.get("q")?.includes("parent")
                ? url.searchParams.get("q")?.includes(folder.parents[0])
                : true,
            ),
            kind: "drive#fileList",
            incompleteSearch: false,
          });
        } else if (url.searchParams.get("alt") === "media") {
          //downloading user recordings metadata file should not exist
          const response = new HttpResponse(null, {
            status: 404,
            statusText: "Not Found",
          });
          return response;
        }
        //get user metadata file metadata
        if (request.url.match(/files\/[\w-]+$/)) {
          return HttpResponse.json({});
        }

        //list meta data metadata
        return HttpResponse.json({
          files: [],
          kind: "drive#fileList",
          incompleteSearch: false,
        });
      }),
    };
    server.use(...Object.values(simulatedResponse));

    await adaptor.saveRecording(sampleClip);
    expect(writeFile).toHaveBeenCalled();
    expect(writeFile).toHaveBeenCalledWith(
      expect.stringContaining(sampleClip.clipId),
      expect.any(Blob),
      expect.anything(),
    );
    expect(updateFile).toHaveBeenCalled();
    expect(getSpeakerMetaData).toHaveBeenCalled();
    expect(getSpeakerMetaData).toHaveBeenCalledWith(
      `clips-${sampleClip.speakerId}.json`,
    );
    expect(saveSpeakerMetaData).toHaveBeenCalled();
    const metadata = toAudioMetadata(sampleClip);
    expect(saveSpeakerMetaData).toHaveBeenCalledWith(
      `clips-${sampleClip.speakerId}.json`,
      expect.arrayContaining<AudioMetadata>([metadata]),
    );
  });
});
/**
 * Some error handling tests for the adaptor. These tests simulate various error scenarios and check if the adaptor handles them correctly.
 * The tests include scenarios such as expired sessions, insufficient permissions, and incorrect configurations.
 * The tests use the MSW library to mock HTTP responses from the Google Drive API.
 */

describe("GoogleDriveStorageAdaptor error handling", () => {
  let server: SetupServer;
  let adaptor: GoogleDriveStorageAdaptor;

  beforeAll(async () => {
    server = setupServer(...Object.values(responses));
    server.listen();
    adaptor = new GoogleDriveStorageAdaptor(driveConfig, authConfig, false);
    await adaptor.initializeDriveConnection();

    await expect(window).toBeDefined();
    //window.sessionStorage.setItem("drive", "1"); // bypass the auth process
  });
  afterAll(() => {
    server.close();
  });
  afterEach(() => {
    vi.clearAllMocks();
    server.resetHandlers();
  });

  it("should try to reauthenticate after expired session", async () => {
    const simulateAlternateResponse = {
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
    server.use(...Object.values(simulateAlternateResponse));

    const validateSessionStatus = vi.spyOn(
      adaptor as unknown as {
        validateSessionStatus: GoogleDriveStorageAdaptor["validateSessionStatus"];
      },
      "validateSessionStatus",
    );
    const reAuthenticate = vi.spyOn(
      adaptor as unknown as {
        reAuthenticate: GoogleDriveStorageAdaptor["reAuthenticate"];
      },
      "reAuthenticate",
    );

    await expect(
      async () => await adaptor.saveRecording(sampleClip),
    ).rejects.toThrow();

    expect(validateSessionStatus).toHaveBeenCalled();
    expect(reAuthenticate).toHaveBeenCalled();
    expect((await adaptor.healthCheck()).ok).toBe(false);
  });
  it("should fail to initialize adaptor when user data is corrupted", async () => {
    const simulateAlternateResponse = {
      ...responses,
      about: http.get(/about/, () =>
        HttpResponse.json({
          user: {
            kind: "drive#user",
            displayName: "Test ",
            photoLink:
              "https://commons.wikimedia.org/wiki/File:Sample_User_Icon.png",
            me: true,
            permissionId: crypto.randomUUID(),
            //missing emailAddress field to simulate corrupted user data
          },
        }),
      ),
    };
    server.use(...Object.values(simulateAlternateResponse));

    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );
    await expect(
      async () => await storage.initializeDriveConnection(),
    ).rejects.toThrow("Account not found");
    expect(storage.status).toBe("authentication_failed");
    expect((await storage.healthCheck()).ok).toBe(false);
  });

  it("should fail to initialize adaptor when user does not have access to the shared folder", async () => {
    const simulateAlternateResponse = {
      ...responses,
      permissions: http.get(
        /permissions$/,
        () =>
          new HttpResponse(null, {
            status: 404,
            statusText: "Not found",
          }), //shared folder not found
      ),
    };
    server.use(...Object.values(simulateAlternateResponse));

    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );
    await expect(
      async () => await storage.initializeDriveConnection(),
    ).rejects.toThrow();
    expect(storage.status).toBe("insufficient_permission");
    expect((await storage.healthCheck()).ok).toBe(false);
  });
  it("should fail to initialize adaptor when user only has read permission to the shared folder", async () => {
    const simulateAlternateResponse = {
      ...responses,
      permissions: http.get(/permissions$/, () =>
        HttpResponse.json({
          permissions: [
            {
              id: crypto.randomUUID(),
              type: "user",
              kind: "drive#permission",
              role: "reader",
            },
          ],
        }),
      ),
    }; //
    server.use(...Object.values(simulateAlternateResponse));

    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );

    await expect(
      async () => await storage.initializeDriveConnection(),
    ).rejects.toThrow();

    expect(storage.status).toBe("insufficient_permission");
    expect((await storage.healthCheck()).ok).toBe(false);
  });
  it("should fail to initialize adaptor when user only has read permission to a  required sub folder shared folder", async () => {
    const simulateAlternateResponse = {
      ...responses,
      permissions: http.get(/permissions$/, ({ request }) =>
        HttpResponse.json({
          permissions: request.url.includes(folderList[0].id)
            ? [
                {
                  id: crypto.randomUUID(),
                  type: "user",
                  kind: "drive#permission",
                  role: "reader",
                },
              ]
            : fullPermissionList,
        }),
      ),
    }; //
    server.use(...Object.values(simulateAlternateResponse));

    const storage = new GoogleDriveStorageAdaptor(
      driveConfig,
      authConfig,
      false,
    );

    await expect(
      async () => await storage.initializeDriveConnection(),
    ).rejects.toThrow("Editor permission to the folder");

    expect(storage.status).toBe("insufficient_permission");
    expect((await storage.healthCheck()).ok).toBe(false);
  });
  it("should fail to initialize adaptor when config is missing root_folder_id", async () => {
    const storage = new GoogleDriveStorageAdaptor(
      //@ts-expect-error if rootFolderId is null
      { ...driveConfig, rootFolderId: null },
      authConfig,
      false,
    );

    await expect(
      async () => await storage.initializeDriveConnection(),
    ).rejects.toThrow();

    expect(storage.status).toBe("incorrect_configuration");
    expect((await storage.healthCheck()).ok).toBe(false);
  });
  it("should delete file meta when upload fails", async () => {
    const simulateAlternateResponse = {
      ...responses,
      patchFile: http.patch(
        /files/,
        () =>
          new HttpResponse(null, {
            status: 500,
            statusText: "Internal Server Error",
          }),
      ),
      deleteFile: http.delete(
        /files/,
        () =>
          new HttpResponse(null, {
            status: 500,
            statusText: "Internal Server Error",
          }),
      ),
    };
    server.use(...Object.values(simulateAlternateResponse));

    await expect(
      async () => await adaptor.saveRecording(sampleClip),
    ).rejects.toThrow("FAILED TO DELETE FILE META");
  });
});
