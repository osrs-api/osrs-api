# Security policy

## Reporting a vulnerability

Please report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue for it.

You can expect an answer within a few days. Fixes go into the latest release; older versions are not patched.

## What counts

The server in `packages/server` and its Docker image: authentication bypass of `API_KEY`, rate limit bypass, request handling that can crash or exhaust the server, and the update path that downloads and decodes the game cache. The game data itself is Jagex's, and problems in it are not vulnerabilities in this project.
