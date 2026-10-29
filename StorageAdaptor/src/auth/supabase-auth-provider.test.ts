// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { SupabaseAuthenticationProvider } from "./supabase-auth-provider";

type ProfileResult = {
  data: unknown;
  error: unknown;
};

function createSession(): Session {
  return {
    access_token: "access-token",
    refresh_token: "refresh-token",
    expires_at: 1_800_000_000,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: "89d0eb7a-63e5-4e9a-b507-09f04e92ce45" },
  } as Session;
}

function createClient(options?: {
  session?: Session | null;
  profile?: ProfileResult;
  signInResult?: { data: { session: Session | null }; error: unknown };
}): {
  client: SupabaseClient;
  getSession: ReturnType<typeof vi.fn>;
  signInWithPassword: ReturnType<typeof vi.fn>;
  signOut: ReturnType<typeof vi.fn>;
  unsubscribe: ReturnType<typeof vi.fn>;
  emitAuthState: (session: Session | null) => void;
  channel: {
    on: ReturnType<typeof vi.fn>;
    subscribe: ReturnType<typeof vi.fn>;
  };
  removeChannel: ReturnType<typeof vi.fn>;
  emitProfileChange: (row: Record<string, unknown>) => void;
} {
  const getSession = vi.fn().mockResolvedValue({
    data: { session: options?.session ?? null },
    error: null,
  });
  const signInWithPassword = vi.fn().mockResolvedValue(
    options?.signInResult ?? {
      data: { session: options?.session ?? createSession() },
      error: null,
    },
  );
  const signOut = vi.fn().mockResolvedValue({ error: null });
  const unsubscribe = vi.fn();
  let authStateListener:
    ((event: unknown, session: Session | null) => void) | undefined;
  const maybeSingle = vi.fn().mockResolvedValue(
    options?.profile ?? {
      data: {
        username: "river-speaker",
        display_name: "River Speaker",
        roles: ["speaker"],
        status: "active",
      },
      error: null,
    },
  );

  let profileChangeHandler:
    ((payload: { new: Record<string, unknown> }) => void) | undefined;
  const channel = {
    on: vi.fn((_type, _filter, handler) => {
      profileChangeHandler = handler;
      return channel;
    }),
    subscribe: vi.fn(() => channel),
  };
  const removeChannel = vi.fn();

  const client = {
    channel: vi.fn(() => channel),
    removeChannel,
    auth: {
      getSession,
      signInWithPassword,
      signOut,
      onAuthStateChange: vi.fn((listener) => {
        authStateListener = listener;
        return { data: { subscription: { unsubscribe } } };
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ maybeSingle })),
      })),
    })),
  } as unknown as SupabaseClient;

  return {
    client,
    getSession,
    signInWithPassword,
    signOut,
    unsubscribe,
    emitAuthState: (session) => authStateListener?.("TOKEN_CHANGED", session),
    channel,
    removeChannel,
    emitProfileChange: (row) => profileChangeHandler?.({ new: row }),
  };
}

describe("SupabaseAuthenticationProvider", () => {
  it("returns null when no Supabase session exists", async () => {
    const { client, getSession } = createClient({ session: null });
    const provider = new SupabaseAuthenticationProvider(client);

    await expect(provider.restoreSession()).resolves.toBeNull();
    expect(getSession).toHaveBeenCalledOnce();
  });

  it("maps a restored UUID, profile, token, expiry, and roles", async () => {
    const session = createSession();
    const { client } = createClient({
      session,
      profile: {
        data: {
          username: "anika",
          display_name: "Anika Wilson",
          roles: ["speaker", "reviewer"],
          status: "active",
        },
        error: null,
      },
    });

    await expect(
      new SupabaseAuthenticationProvider(client).restoreSession(),
    ).resolves.toEqual({
      user: {
        id: session.user.id,
        username: "anika",
        displayName: "Anika Wilson",
        roles: ["speaker", "reviewer"],
      },
      accessToken: "access-token",
      expiresAt: new Date(1_800_000_000_000),
    });
  });

  it("maps the generic username credential to Supabase email", async () => {
    const { client, signInWithPassword } = createClient();
    const provider = new SupabaseAuthenticationProvider(client);

    await provider.signInWithPassword({
      username: "speaker@example.org",
      password: "safe-password",
    });

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "speaker@example.org",
      password: "safe-password",
    });
  });

  it("maps a username to its placeholder sign-in address", async () => {
    const { client, signInWithPassword } = createClient();
    const provider = new SupabaseAuthenticationProvider(client);

    await provider.signInWithPassword({
      username: " Mary_S ",
      password: "safe-password",
    });

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "mary_s@users.speechrecorder.invalid",
      password: "safe-password",
    });
  });

  it("reports a banned (pending or disabled) account as account-not-active", async () => {
    const { client } = createClient({
      signInResult: {
        data: { session: null },
        error: { message: "User is banned", code: "user_banned" },
      },
    });

    await expect(
      new SupabaseAuthenticationProvider(client).signInWithPassword({
        username: "mary_s",
        password: "safe-password",
      }),
    ).rejects.toMatchObject({ code: "account-not-active" });
  });

  it("maps invalid Supabase sign-in errors to invalid-credentials", async () => {
    const { client } = createClient({
      signInResult: {
        data: { session: null },
        error: { message: "Invalid login credentials" },
      },
    });

    await expect(
      new SupabaseAuthenticationProvider(client).signInWithPassword({
        username: "speaker@example.org",
        password: "wrong-password",
      }),
    ).rejects.toMatchObject({
      code: "invalid-credentials",
    });
  });

  it("reports a missing profile as profile-not-found", async () => {
    const { client } = createClient({
      session: createSession(),
      profile: { data: null, error: null },
    });

    await expect(
      new SupabaseAuthenticationProvider(client).restoreSession(),
    ).rejects.toMatchObject({
      code: "profile-not-found",
    });
  });

  it("delegates signOut to Supabase", async () => {
    const { client, signOut } = createClient();

    await new SupabaseAuthenticationProvider(client).signOut();

    expect(signOut).toHaveBeenCalledOnce();
  });

  it("emits anonymous and authenticated states and unsubscribes", async () => {
    const session = createSession();
    const { client, emitAuthState, unsubscribe } = createClient({ session });
    const listener = vi.fn();
    const cleanup = new SupabaseAuthenticationProvider(client).subscribe(
      listener,
    );

    emitAuthState(null);
    emitAuthState(session);
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(2));

    expect(listener).toHaveBeenNthCalledWith(1, { status: "anonymous" });
    expect(listener).toHaveBeenNthCalledWith(2, {
      status: "authenticated",
      session: expect.objectContaining({ accessToken: "access-token" }),
    });
    cleanup();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("rejects profiles containing unsupported roles", async () => {
    const { client } = createClient({
      session: createSession(),
      profile: {
        data: {
          username: "river-speaker",
          display_name: "River Speaker",
          roles: ["administrator"],
          status: "active",
        },
        error: null,
      },
    });

    await expect(
      new SupabaseAuthenticationProvider(client).restoreSession(),
    ).rejects.toMatchObject({ code: "unknown" });
  });

  it("refuses a restored session whose account isn't active, and forgets it", async () => {
    const { client, signOut } = createClient({
      session: createSession(),
      profile: {
        data: {
          username: "river-speaker",
          display_name: "River Speaker",
          roles: ["speaker"],
          status: "disabled",
        },
        error: null,
      },
    });

    await expect(
      new SupabaseAuthenticationProvider(client).restoreSession(),
    ).rejects.toMatchObject({ code: "account-not-active" });
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("signs the user out when their account is disabled while signed in", async () => {
    const { client, emitAuthState, emitProfileChange, channel, signOut } =
      createClient();
    const listener = vi.fn();
    new SupabaseAuthenticationProvider(client).subscribe(listener);

    emitAuthState(createSession());
    expect(channel.on).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({
        table: "profile",
        filter: "id=eq.89d0eb7a-63e5-4e9a-b507-09f04e92ce45",
      }),
      expect.any(Function),
    );

    emitProfileChange({ status: "disabled" });
    await vi.waitFor(() =>
      expect(listener).toHaveBeenCalledWith({
        status: "anonymous",
        reason: "account-not-active",
      }),
    );
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
