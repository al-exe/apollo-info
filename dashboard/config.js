// Where the dashboard's API is, and the Google sign-in client. Neither is a secret.
// The API's address must also be in connect-src in index.html.
export default {
  // Step 1: the tailnet only. Step 4: "https://omen.tailecec09.ts.net:10000/dashboard-api"
  api: "https://omen.tailecec09.ts.net:8445/dashboard-api",
  // From Google Cloud > Google Auth Platform > Clients (Web application), project "Apollo".
  googleClientId: "10749014567-slal2n17ggae6q02tmh2foemjd5bsukl.apps.googleusercontent.com",
};
