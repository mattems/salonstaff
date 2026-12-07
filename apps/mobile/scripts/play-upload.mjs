#!/usr/bin/env node
// Uploads an app bundle to Google Play and releases it on Internal testing, with the Google Play
// Developer API as a service account. play.sh runs it for `npm run play -- --upload`.
// docs/runbooks/play-store.md §6
//
//   PLAY_SERVICE_ACCOUNT_JSON='{…}' node scripts/play-upload.mjs <file.aab> <release name>
//
// The service account's key comes in PLAY_SERVICE_ACCOUNT_JSON (play.sh reads it from 1Password),
// never from a file in the repo. No packages: Node's own crypto and fetch.
import { Buffer } from 'node:buffer';
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const PACKAGE = 'au.com.salonstaff.app';
const TRACK = 'internal';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}`;
const UPLOAD = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE}`;

class PlayError extends Error {
  constructor(status, message) {
    super(`Google Play said ${status}: ${message}`);
    this.status = status;
  }
}

const [file, releaseName] = process.argv.slice(2);
if (!file || !releaseName) fail('Usage: play-upload.mjs <file.aab> <release name>');

let key;
try {
  key = JSON.parse(process.env.PLAY_SERVICE_ACCOUNT_JSON ?? '');
} catch {
  fail('PLAY_SERVICE_ACCOUNT_JSON is not the service account\'s JSON key (play-store.md §6).');
}
if (!key.client_email || !key.private_key) {
  fail('The service account key has no client_email or private_key (play-store.md §6).');
}

try {
  await upload();
} catch (err) {
  if (!(err instanceof PlayError)) fail(`Couldn't reach Google Play: ${err.cause?.message ?? err.message}`);
  const hint =
    err.status === 401 || err.status === 403
      ? '\nCheck the Google Play Android Developer API is on in Google Cloud, and that the service account is invited in Play Console with "Release apps to testing tracks" for Salon Staff (play-store.md §6).'
      : '';
  fail(`${err.message}${hint}`);
}

async function upload() {
  const token = await accessToken(key);
  const call = async (method, url, body, headers = { 'Content-Type': 'application/json' }) => {
    const isJson = headers['Content-Type'] === 'application/json';
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...headers },
      body: body === undefined ? undefined : isJson ? JSON.stringify(body) : body,
    });
    const text = await res.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      if (res.ok) throw new PlayError(res.status, `not JSON: ${text.slice(0, 200)}`);
    }
    if (!res.ok) throw new PlayError(res.status, json.error?.message ?? text.slice(0, 500));
    return json;
  };

  console.log(`Uploading ${file} to Google Play…`);
  const edit = await call('POST', `${API}/edits`, {});
  const bundle = await call(
    'POST',
    `${UPLOAD}/edits/${edit.id}/bundles?uploadType=media`,
    await readFile(file),
    { 'Content-Type': 'application/octet-stream' },
  );
  const versionCode = String(bundle.versionCode);

  const release = (status) =>
    call('PUT', `${API}/edits/${edit.id}/tracks/${TRACK}`, {
      track: TRACK,
      releases: [{ name: releaseName, versionCodes: [versionCode], status }],
    });

  await release('completed');
  try {
    await call('POST', `${API}/edits/${edit.id}:commit`);
    console.log(
      `Released ${releaseName} (${versionCode}) on Internal testing. Testers get it from the Play Store in a few minutes.`,
    );
  } catch (err) {
    // An app that has never been published only takes draft releases from the API.
    if (!(err instanceof PlayError) || !/draft/i.test(err.message)) throw err;
    await release('draft');
    await call('POST', `${API}/edits/${edit.id}:commit`);
    console.log(
      `Uploaded ${releaseName} (${versionCode}) as a draft on Internal testing: Google only takes drafts from the API until the app is published.\n` +
        'Play Console → Test and release → Internal testing → Edit release → Review and roll out.',
    );
  }
}

/** A short-lived access token for the service account (OAuth 2.0 JWT bearer grant). */
async function accessToken({ client_email, private_key, token_uri = 'https://oauth2.googleapis.com/token' }) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: token_uri,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(private_key, 'base64url');
  const res = await fetch(token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    fail(`Google refused the service account (${json.error_description ?? json.error ?? res.status}).`);
  }
  return json.access_token;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
