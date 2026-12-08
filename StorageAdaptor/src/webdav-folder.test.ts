import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("webdav", () => ({
  createClient: vi.fn(),
  AuthType: { Password: "Password", None: "None" },
}));

import { createClient, type WebDAVClient } from "webdav";
import { statusForError, WebDAVFolder } from "./webdav-folder";

function mockClient() {
  return {
    getDirectoryContents: vi.fn(async () => [
      { basename: "snapshot-2026-12-01" },
      { basename: "notes.txt" },
    ]),
    exists: vi.fn(async () => true),
    createDirectory: vi.fn(async () => undefined),
    putFileContents: vi.fn(async () => true),
    deleteFile: vi.fn(async () => undefined),
    customRequest: vi.fn(async () => new Response("wav")),
  } as unknown as WebDAVClient;
}

describe("WebDAVFolder", () => {
  let client: WebDAVClient;
  let folder: WebDAVFolder;

  beforeEach(() => {
    client = mockClient();
    vi.mocked(createClient).mockReturnValue(client);
    folder = new WebDAVFolder({
      endPoint: "https://example.com/dav",
      rootFolder: "community",
      username: "u",
      password: "p",
    });
  });

  it("signs in with the password when one is given", () => {
    expect(createClient).toHaveBeenCalledWith(
      "https://example.com/dav",
      expect.objectContaining({
        authType: "Password",
        username: "u",
        password: "p",
      }),
    );
  });

  it("puts paths under the root folder", () => {
    expect(folder.url("recordings/7/c1.wav")).toBe(
      "/community/recordings/7/c1.wav",
    );
  });

  it("writes a file, and fails if the server refuses it", async () => {
    await folder.writeFile("a.json", "{}", {
      "content-type": "application/json",
    });
    expect(client.putFileContents).toHaveBeenCalledWith(
      "/community/a.json",
      "{}",
      {
        headers: { "content-type": "application/json" },
      },
    );

    vi.mocked(client.putFileContents).mockResolvedValue(false);
    await expect(folder.writeFile("a.json", "{}")).rejects.toThrow(
      "Failed to save file a.json",
    );
  });

  it("reads a file, or gives null when it's missing", async () => {
    expect(await (await folder.read("c1.wav"))!.text()).toBe("wav");

    vi.mocked(client.customRequest).mockResolvedValue(
      new Response("", { status: 404 }) as never,
    );
    expect(await folder.read("missing.wav")).toBeNull();
  });

  it("lists a folder's entries by name", async () => {
    expect(await folder.list("metadata")).toEqual([
      "snapshot-2026-12-01",
      "notes.txt",
    ]);
  });

  it("deletes files that exist, and ignores missing ones", async () => {
    await folder.remove("old.json");
    expect(client.deleteFile).toHaveBeenCalledWith("/community/old.json");

    vi.mocked(client.exists).mockResolvedValue(false);
    vi.mocked(client.deleteFile).mockClear();
    await folder.remove("gone.json");
    expect(client.deleteFile).not.toHaveBeenCalled();
  });
});

describe("statusForError", () => {
  it("maps HTTP failures to statuses", () => {
    expect(statusForError(new Error("Invalid response: 401"))).toBe(
      "authentication_failed",
    );
    expect(statusForError(new Error("403 Forbidden"))).toBe(
      "insufficient_permission",
    );
    expect(statusForError(new Error("404"))).toBe("incorrect_configuration");
    expect(statusForError(new TypeError("Failed to fetch"))).toBe(
      "connection_failed",
    );
  });
});
