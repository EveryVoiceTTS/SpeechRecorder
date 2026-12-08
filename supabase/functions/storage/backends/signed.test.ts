// Run with: deno test --allow-env --no-lock --node-modules-dir=none supabase/functions/storage
import { assertEquals } from "jsr:@std/assert@1";

import { readToken, signToken } from "./signed.ts";

Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-key");

Deno.test(
  "a token is only read back for the purpose it was made for",
  async () => {
    const token = await signToken("drive-connect", { userId: "u1" }, 60);
    assertEquals(
      (await readToken<{ userId: string }>("drive-connect", token))?.userId,
      "u1",
    );
    assertEquals(await readToken("transfer", token), null);
  },
);
