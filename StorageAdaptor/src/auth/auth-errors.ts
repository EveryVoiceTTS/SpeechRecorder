// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

/** Stable error categories callers can use to choose authentication behavior. */
export type AuthenticationErrorCode =
  | "invalid-credentials"
  | "network"
  | "session-expired"
  | "configuration"
  | "profile-not-found"
  /** The account is waiting for a coordinator's approval, or was disabled. */
  | "account-not-active"
  | "unknown";

/** A provider-neutral authentication error that never exposes SDK errors. */
export class AuthenticationError extends Error {
  public readonly code: AuthenticationErrorCode;

  public constructor(
    code: AuthenticationErrorCode,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.code = code;
    this.name = "AuthenticationError";
  }
}
