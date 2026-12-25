# Security

The viewer runs in the browser and reads static files: PMTiles, GeoJSON and JSON. An optional account service (not in
this repository) can be connected with `VITE_ACCOUNTS_URL`; problems in the client code for it, which is here, are in
scope.

## Report a problem

Write privately to alexa@maptheclouds.com, or use GitHub's private vulnerability reporting ("Report a vulnerability"
under the Security tab). Please do not open a public issue
for a security problem. You will get an answer within seven days.

## Scope

In scope: cross-site scripting through a story, a place file or a data file; reading files outside the app's folders
in the development server; a dependency with a known vulnerability that the build ships.

Out of scope: the data itself (report an error in OpenStreetMap to OpenStreetMap), and denial of service by an
enormous file you serve yourself.

## What we do

`npm audit --omit=dev` runs on every change; a known vulnerability in a shipped dependency fails the check. The
shipped page should be served with a Content-Security-Policy (see `apps/viewer/public/_headers`).
