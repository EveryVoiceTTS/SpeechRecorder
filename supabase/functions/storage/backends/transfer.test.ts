// Run with: deno test --allow-env --no-lock --node-modules-dir=none supabase/functions/storage
import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { readTransferToken, transferLink } from "./transfer.ts";

Deno.env.set("SUPABASE_URL", "https://example.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-key");

const tokenOf = (link: string) => new URL(link).searchParams.get("transfer")!;

Deno.test("a transfer link grants one method on one path", async () => {
  const link = await transferLink("recordings/7/c1.wav", "PUT", 60);
  assertStringIncludes(
    link,
    "https://example.supabase.co/functions/v1/storage?transfer=",
  );

  const grant = await readTransferToken(tokenOf(link));
  assertEquals(grant?.path, "recordings/7/c1.wav");
  assertEquals(grant?.method, "PUT");
});

Deno.test("a changed or expired transfer link is refused", async () => {
  const token = tokenOf(await transferLink("a.wav", "GET", 60));
  const [payload, mac] = token.split(".");
  const other = tokenOf(await transferLink("b.wav", "GET", 60)).split(".")[0];
  assertEquals(await readTransferToken(`${other}.${mac}`), null);
  assertEquals(await readTransferToken(`${payload}.x${mac.slice(1)}`), null);

  const expired = tokenOf(await transferLink("a.wav", "GET", -1));
  assertEquals(await readTransferToken(expired), null);
});
