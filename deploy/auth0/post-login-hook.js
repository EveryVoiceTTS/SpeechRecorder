/**
 * Handler that will be called during the execution of a PostLogin flow.
 *
 * @param {Event} event - Details about the user and the context in which they are logging in.
 * @param {PostLoginAPI} api - Interface whose methods can be used to change the behavior of the login.
 */
exports.onExecutePostLogin = async (event, api) => {
  const ns = "https://github.com/EveryVoiceTTS/SpeechRecorder/claims";

  // Roles
  const roles = event.authorization?.roles || [];
  api.accessToken.setCustomClaim(`${ns}/roles`, roles);
  api.idToken.setCustomClaim(`${ns}/roles`, roles);

  // Client metadata (allowlist)
  const allowedClientMetadataKeys = [
    "communityId",
    "deployment",
    "featureXEnabled",
    "backend",
  ];
  const md = event.client?.metadata || {};

  for (const key of allowedClientMetadataKeys) {
    if (md[key] != null) {
      api.idToken.setCustomClaim(`${ns}/client/${key}`, md[key]);
      // add to access token too only if your API needs it:
      // api.accessToken.setCustomClaim(`${ns}/client/${key}`, md[key]);
    }
  }
};
