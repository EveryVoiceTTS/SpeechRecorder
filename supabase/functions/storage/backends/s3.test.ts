// Run with: deno test --allow-env --no-lock --node-modules-dir=none supabase/functions/storage
import { assertEquals } from "jsr:@std/assert@1";

import { namesInListing } from "./s3.ts";

Deno.test("namesInListing gives the folder and file names in a listing", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult>
  <Contents><Key>community/metadata/notes &amp; more.txt</Key><Size>3</Size></Contents>
  <CommonPrefixes><Prefix>community/metadata/snapshot-2026-11-01/</Prefix></CommonPrefixes>
  <CommonPrefixes><Prefix>community/metadata/snapshot-2026-12-02/</Prefix></CommonPrefixes>
</ListBucketResult>`;

  assertEquals(namesInListing(xml), [
    "notes & more.txt",
    "snapshot-2026-11-01",
    "snapshot-2026-12-02",
  ]);
});
