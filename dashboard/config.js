// Where the dashboard's API is, and the Google sign-in client. Neither is a secret.
// The API's address must also be in connect-src in index.html.
export default {
  // Public since 2026-12-18 (Alex). Only people on Apollo's access list can sign in.
  api: "https://omen.tailecec09.ts.net:10000/dashboard-api",
  // From Google Cloud > Google Auth Platform > Clients (Web application), project "Apollo".
  googleClientId: "10749014567-slal2n17ggae6q02tmh2foemjd5bsukl.apps.googleusercontent.com",
};
