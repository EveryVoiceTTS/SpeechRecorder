import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";

import { GoogleDriveFolder } from "./google-drive-folder";

/**
 * A tiny fake Drive: folders and files by id, each with a name and a parent.
 * Requests are answered from it, so the tests check what ends up where.
 */
type Entry = { id: string; name: string; parent: string; body?: string };
let drive: Entry[] = [];
const requests: Request[] = [];

function nameAndParent(query: string) {
  return {
    name: /name = '([^']*)'/.exec(query)?.[1],
    parent: /'([^']*)' in parents/.exec(query)?.[1],
  };
}

const server = setupServer(
  http.get("https://www.googleapis.com/drive/v3/files", ({ request }) => {
    const { name, parent } = nameAndParent(
      new URL(request.url).searchParams.get("q") ?? "",
    );
    return HttpResponse.json({
      files: drive.filter(
        (entry) =>
          (!name || entry.name === name) &&
          (!parent || entry.parent === parent),
      ),
    });
  }),
  http.post(
    "https://www.googleapis.com/drive/v3/files",
    async ({ request }) => {
      const body = (await request.json()) as {
        name: string;
        parents?: string[];
      };
      const entry = {
        id: `id-${drive.length + 1}`,
        name: body.name,
        parent: body.parents?.[0] ?? "my-drive",
      };
      drive.push(entry);
      return HttpResponse.json(entry);
    },
  ),
  http.patch(
    "https://www.googleapis.com/upload/drive/v3/files/:id",
    async ({ request, params }) => {
      requests.push(request.clone());
      const entry = drive.find((e) => e.id === params.id)!;
      entry.body = await request.text();
      return HttpResponse.json({ id: entry.id });
    },
  ),
  http.post(
    "https://www.googleapis.com/upload/drive/v3/files",
    ({ request }) => {
      requests.push(request.clone());
      return new HttpResponse(null, {
        headers: { Location: "https://upload.example/session-1" },
      });
    },
  ),
  http.get("https://www.googleapis.com/drive/v3/files/:id", ({ request }) => {
    requests.push(request.clone());
    return new HttpResponse("wav", {
      status: request.headers.get("range") ? 206 : 200,
    });
  }),
  http.delete("https://www.googleapis.com/drive/v3/files/:id", ({ params }) => {
    drive = drive.filter((entry) => entry.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),
);

describe("GoogleDriveFolder paths", () => {
  let folder: GoogleDriveFolder;

  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());
  afterEach(() => {
    server.resetHandlers();
    drive = [];
    requests.length = 0;
  });

  function connected() {
    folder = new GoogleDriveFolder();
    folder.connect("token", "root");
    return folder;
  }

  it("creates the folders on a path once, and reuses them", async () => {
    connected();
    const [a, b] = await Promise.all([
      folder.folderAt("recordings/12"),
      folder.folderAt("recordings/12"),
    ]);
    expect(a).toBe(b);
    expect(drive.map((e) => `${e.parent}/${e.name}`)).toEqual([
      "root/recordings",
      "id-1/12",
    ]);
  });

  it("writes a new file, then replaces it instead of adding a second", async () => {
    connected();
    await folder.writeAt("metadata/README.txt", new Blob(["one"]));
    await folder.writeAt("metadata/README.txt", new Blob(["two"]));

    expect(drive.filter((e) => e.name === "README.txt")).toHaveLength(1);
    expect(drive.find((e) => e.name === "README.txt")!.body).toContain("two");
  });

  it("reads a file, passing the range on, or gives null if it's missing", async () => {
    connected();
    await folder.writeAt("recordings/12/c1.wav", new Blob(["wav"]));

    const response = await folder.readAt("recordings/12/c1.wav", "bytes=0-1");
    expect(response!.status).toBe(206);
    expect(requests.at(-1)!.headers.get("range")).toBe("bytes=0-1");
    expect(await folder.readAt("recordings/12/missing.wav", null)).toBeNull();
  });

  it("lists a folder and deletes files", async () => {
    connected();
    await folder.writeAt(
      "metadata/snapshot-2026-11-01/clips.json",
      new Blob([]),
    );
    await folder.writeAt(
      "metadata/snapshot-2026-12-02/clips.json",
      new Blob([]),
    );

    expect(await folder.listAt("metadata")).toEqual([
      "snapshot-2026-11-01",
      "snapshot-2026-12-02",
    ]);
    await folder.deleteAt("metadata/snapshot-2026-11-01/clips.json");
    await folder.deleteAt("metadata/never-there.json");
    expect(await folder.listAt("metadata/snapshot-2026-11-01")).toEqual([]);
  });

  it("lists every page of a large folder", async () => {
    connected();
    server.use(
      http.get(
        "https://www.googleapis.com/drive/v3/files",
        ({ request }) => {
          const url = new URL(request.url);
          const q = url.searchParams.get("q") ?? "";
          if (q.startsWith("name = 'metadata'")) {
            return HttpResponse.json({
              files: [{ id: "m", name: "metadata" }],
            });
          }
          return url.searchParams.get("pageToken") === "2"
            ? HttpResponse.json({ files: [{ id: "b", name: "second" }] })
            : HttpResponse.json({
                files: [{ id: "a", name: "first" }],
                nextPageToken: "2",
              });
        },
        { once: false },
      ),
    );

    expect(await folder.listAt("metadata")).toEqual(["first", "second"]);
  });

  // From GoogleDriveStorageAdaptor's tests (by Delasie), moved here with the
  // permission check on 2026-12-08, when the browser adaptor was removed.
  it("can only edit the root with writer or owner access", async () => {
    connected();
    const roles = (role: string) =>
      server.use(
        http.get(/permissions$/, () =>
          HttpResponse.json({ permissions: [{ role }] }),
        ),
      );

    roles("reader");
    expect(await folder.canEditRoot()).toBe(false);
    roles("writer");
    expect(await folder.canEditRoot()).toBe(true);
    roles("owner");
    expect(await folder.canEditRoot()).toBe(true);
  });

  it("starts an upload the browser can send the file to", async () => {
    connected();
    const session = await folder.startUpload(
      "recordings/12/c1.wav",
      "audio/wav",
      "https://app.example",
    );

    expect(session).toBe("https://upload.example/session-1");
    const started = requests.at(-1)!;
    expect(started.headers.get("x-upload-content-type")).toBe("audio/wav");
    expect(started.headers.get("origin")).toBe("https://app.example");
    expect(await started.json()).toEqual({
      name: "c1.wav",
      mimeType: "audio/wav",
      parents: ["id-2"],
    });
  });
});
