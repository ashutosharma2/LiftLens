// Serves index.html for the app's own pages (/history, /check-in), so opening
// or refreshing one of them loads the app. Paths whose last part has a dot are
// files and pass through. Runs only on the default (S3) behavior, never /api/*.
function handler(event) {
  var request = event.request;
  var last = request.uri.split("/").pop();
  if (last.indexOf(".") === -1) {
    request.uri = "/index.html";
  }
  return request;
}
