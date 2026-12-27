/**
 * The typed API client, from the API's OpenAPI description (`bun run api:types` at the repo root
 * writes `./api/schema.d.ts`). The app signs in with Better Auth (`/v1/auth/*`, not in the
 * description) and sends the session token as `Authorization: Bearer`.
 */
import type {
  AboutStyle,
  AccountKind,
  ApplyInput,
  LiveSocket,
  ReportAbout,
  ReportReason,
  SalonApplicationStatus,
} from '@salonstaff/shared';
import { File, UploadType } from 'expo-file-system';
import createClient from 'openapi-fetch';
import { Platform } from 'react-native';

import { API_URL } from '@/lib/config';

import type { components, paths } from './api/schema';

// ---------- The API's shapes ----------

export type Schemas = components['schemas'];
export type Me = Schemas['Me'];
export type NotificationPreferences = Schemas['NotificationPreferences'];
export type MyConversation = Schemas['MyConversation'];
export type ConversationThread = Schemas['MyConversationThread'];
export type ApplicationDetail = Schemas['MyApplicationDetail'];
export type Message = Schemas['Message'];
export type SeekerProfile = Schemas['SeekerProfile'];
export type Verification = Schemas['Verification'];
export type VerificationStatus = Verification['identity'];
export type JobSummary = Schemas['JobSummary'];
export type JobDetail = Schemas['JobDetail'];
export type JobViewer = Schemas['JobViewer'];
export type JobAd = Schemas['JobAd'];
export type SalonPage = Schemas['SalonPage'];
export type MyApplication = Schemas['MyApplication'];
/** A job seeker's whole profile: yours (MyProfile), or a candidate's. */
export type FullProfile = Schemas['FullProfile'];
export type MyProfile = Schemas['MyProfile'];
export type Education = Schemas['Education'];
export type Experience = Schemas['Experience'];
export type PortfolioItem = Schemas['PortfolioItem'];
export type Checks = Schemas['Checks'];
type StartIdentityBody =
  paths['/v1/me/checks/identity']['post']['requestBody']['content']['application/json'];
/** How a check ends with the API's Vericheck test key (locally): `approved`, `rejected`, `retry`. */
export type IdentityTestOutcome = NonNullable<StartIdentityBody['testOutcome']>;
export type JobFilters = NonNullable<paths['/v1/jobs']['get']['parameters']['query']>;
export type ProfileInput = NonNullable<
  paths['/v1/me/profile']['put']['requestBody']
>['content']['application/json'];
export type EducationInput = NonNullable<
  paths['/v1/me/education']['post']['requestBody']
>['content']['application/json'];
export type RightToWorkInput = NonNullable<
  paths['/v1/me/checks/right-to-work']['post']['requestBody']
>['content']['application/json'];
export type DetailsInput = NonNullable<
  paths['/v1/me/profile/details']['put']['requestBody']
>['content']['application/json'];
export type ExperienceInput = NonNullable<
  paths['/v1/me/experience']['post']['requestBody']
>['content']['application/json'];
export type EndorsementRequest = NonNullable<
  paths['/v1/me/endorsements']['post']['requestBody']
>['content']['application/json'];
export type SettingsInput = NonNullable<
  paths['/v1/me/profile/settings']['patch']['requestBody']
>['content']['application/json'];
export type ProfileSettings = Schemas['ProfileSettings'];
export type MyEndorsement = Schemas['MyEndorsement'];
export type HiddenSalon = Schemas['HiddenSalon'];
export type SignInSession = Schemas['SignInSession'];
export type SalonJob = Schemas['SalonJob'];
export type SalonApplicant = Schemas['SalonApplicant'];
export type SalonConversation = Schemas['SalonConversationSummary'];
export type CandidateConversation = Schemas['CandidateConversation'];
export type ConversationSummary = Schemas['ConversationSummary'];
export type CatchUp = Schemas['CatchUp'];
export type Candidate = Schemas['Candidate'];
export type ApplicationStatus = SalonApplicant['status'];
export type SalonApplicantsQuery = NonNullable<
  paths['/v1/employer/applicants']['get']['parameters']['query']
>;
/** One of your salons, as its team sees it (D-20): details, role, listings. */
export type MySalonDetail = Schemas['MySalon'];
export type NewJob = Schemas['NewJob'];
export type JobChanges = Schemas['JobChanges'];
export type SalonChanges = NonNullable<
  paths['/v1/employer/salons/{salonId}']['patch']['requestBody']
>['content']['application/json'];
export type Team = Schemas['Team'];
export type TeamMember = Schemas['TeamMember'];
export type TeamInvite = Schemas['TeamInvite'];
export type OwnerClaim = Schemas['OwnerClaim'];
export type Business = Schemas['Business'];
export type PaymentRequest = Schemas['PaymentRequest'];
export type SalonRole = Schemas['SalonRole'];
export type SignInMethods = Schemas['SignInMethods'];
export type AccountChanges = Schemas['AccountChanges'];
// Adding a salon (D-22, D-61)
export type SalonMatch = Schemas['SalonMatch'];
export type ClaimOptions = Schemas['ClaimOptions'];
export type ClaimMethod = ClaimOptions['methods'][number]['method'];
export type Claim = Schemas['Claim'];
export type StartClaim = Schemas['StartClaim'];
export type NewSalon = NonNullable<
  paths['/v1/employer/salons']['post']['requestBody']
>['content']['application/json'];
export type InvitePreview = Schemas['InvitePreview'];
export type ContactMessage = NonNullable<
  paths['/v1/contact']['post']['requestBody']
>['content']['application/json'];
/** A picked file, ready for a multipart upload. `uri` is the file on the phone, to show it. */
export type UploadFile = { blob: Blob; name: string; uri?: string };

// ---------- Errors ----------

/** An error answer from the API (RFC 9457 with `code` and `hint`), or from Better Auth. */
export class ApiProblem extends Error {
  /** HTTP status, or 0 when the server couldn't be reached. */
  readonly status: number;
  readonly code: string;
  readonly hint: string | undefined;
  readonly errors: { path: string; message: string }[];

  constructor(status: number, body: unknown) {
    const problem = (body ?? {}) as {
      title?: string;
      detail?: string;
      message?: string;
      code?: string;
      hint?: string;
      errors?: { path: string; message: string }[];
    };
    super(
      problem.detail ??
        problem.message ??
        problem.title ??
        (status >= 500 ? 'Server error. Please try again shortly.' : `Request failed (${status})`),
    );
    this.name = 'ApiProblem';
    this.status = status;
    this.code = problem.code ?? 'unknown';
    this.hint = problem.hint;
    this.errors = problem.errors ?? [];
  }

  /** The message for one form field, if the API named it. */
  field(path: string): string | undefined {
    return this.errors.find((error) => error.path === path)?.message;
  }
}

const UNREACHABLE = "Can't reach Salon Staff right now. Check your connection and try again.";

/** A sentence to show a person when something fails. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.') {
  if (err instanceof ApiProblem) return err.errors[0]?.message ?? err.message ?? fallback;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/** The same, followed by the API's hint (what to do about it) when it sent one. */
export function errorWithHint(err: unknown) {
  const message = errorMessage(err);
  if (!(err instanceof ApiProblem) || !err.hint) return message;
  return `${message.replace(/[.!?]?$/, (end) => end || '.')} ${err.hint}`;
}

// ---------- Session wiring (set by AuthProvider) ----------

let authToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setApiToken(token: string | null) {
  authToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function headersFor(token: string | null | undefined): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** A live conversation's socket (D-18) at `path` on the API, signed in with the session's token. */
export function liveSocket(path: string): LiveSocket {
  const url = `${API_URL.replace(/^http/, 'ws')}${path}`;
  // React Native's WebSocket takes headers as a third argument; the DOM types don't know it.
  const NativeSocket = WebSocket as unknown as new (
    url: string,
    protocols: null,
    options: { headers: Record<string, string> },
  ) => LiveSocket;
  return new NativeSocket(url, null, { headers: headersFor(authToken) });
}

/**
 * Every call goes through here. Cookies are never sent (`credentials: 'omit'`): the bearer token is
 * the only session, so signing out really signs out. A 401 on a signed-in call ends the session.
 */
async function send(url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, credentials: 'omit' });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    throw new ApiProblem(0, { detail: UNREACHABLE });
  }
  const hadToken = new Headers(init.headers).has('Authorization');
  if (response.status === 401 && hadToken) unauthorizedHandler?.();
  return response;
}

const client = createClient<paths>({
  baseUrl: API_URL,
  // React Native's fetch is happier with a URL and init than with a Request object.
  fetch: async (request: Request) =>
    send(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text(),
      signal: request.signal,
    }),
});

client.use({
  onRequest({ request }) {
    if (authToken && !request.headers.has('Authorization')) {
      request.headers.set('Authorization', `Bearer ${authToken}`);
    }
    request.headers.set('Accept', 'application/json');
    return request;
  },
});

/** The data from a typed call, or an `ApiProblem` thrown. */
function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (!result.response.ok) throw new ApiProblem(result.response.status, result.error);
  return result.data as T;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * A multipart upload of a file on the phone, natively, reporting how much is sent (0 to 1) as it
 * goes: `fetch` can't. `fields` are the form's other fields. Same answers and errors as `upload`.
 *
 * On iOS it uses a foreground session. The default, a background one, crashes the app on its first
 * upload in expo-file-system 58.0.15: building that session reads a main-actor list off the main
 * thread, and Swift traps. A background session would not help anyway: if iOS ends the app, the
 * JS promise and progress are gone.
 */
async function uploadWithProgress<T>(
  path: string,
  uri: string,
  fields: Record<string, string>,
  onProgress: (fraction: number) => void,
): Promise<T> {
  const file = new File(uri);
  const result = await file.upload(`${API_URL}${path}`, {
    uploadType: UploadType.MULTIPART,
    sessionType: 'foreground',
    fieldName: 'file',
    mimeType: file.type || undefined,
    parameters: fields,
    headers: { Accept: 'application/json', ...headersFor(authToken) },
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) onProgress(Math.min(bytesSent / totalBytes, 1));
    },
  });
  let data: unknown;
  try {
    data = result.body ? JSON.parse(result.body) : undefined;
  } catch {
    data = undefined;
  }
  if (result.status < 200 || result.status >= 300) throw new ApiProblem(result.status, data);
  return data as T;
}

/** A multipart upload (photos, certificates): sent directly, so the File blob isn't re-read. */
async function upload<T>(method: 'POST', path: string, form: FormData): Promise<T> {
  const response = await send(`${API_URL}${path}`, {
    method,
    headers: { Accept: 'application/json', ...headersFor(authToken) },
    body: form,
  });
  const data = await readJson(response);
  if (!response.ok) throw new ApiProblem(response.status, data);
  return data as T;
}

// ---------- Sign-in (Better Auth, /v1/auth/*) ----------

/**
 * Where a sign-in code goes (D-61): a mobile (E.164, +614…) signs in to a job seeker's account, an
 * email to a salon's. `recover`: "Lost your number?" (D-41), a code to a job seeker's email that
 * takes the lost mobile off their account (POST /v1/auth/recover).
 */
export type CodeTarget = { email: string; recover?: boolean } | { phone: string };

export type OAuthProvider = 'google' | 'apple';

async function authCall(path: string, body: unknown, token?: string | null): Promise<Response> {
  const response = await send(`${API_URL}/v1/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headersFor(token) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new ApiProblem(response.status, await readJson(response));
  return response;
}

/**
 * The session token from a sign-in: Better Auth's bearer plugin puts it, signed, in
 * `set-auth-token`. The API takes only a signed token, so the raw one in the body is no use.
 * The local dev login has no header and sends the signed token in its body.
 */
async function sessionToken(response: Response): Promise<string> {
  const fromHeader = response.headers.get('set-auth-token');
  const body = (await readJson(response)) as { token?: string } | undefined;
  const token = fromHeader || (body?.token?.includes('.') ? body.token : undefined);
  if (!token) throw new ApiProblem(500, { detail: 'Signed in, but no session came back.' });
  return token;
}

// ---------- Endpoints ----------

const path = (value: string) => ({ path: { id: value } });

export const api = {
  // Sign-in
  sendCode: async (target: CodeTarget) => {
    if ('email' in target)
      await authCall('email-otp/send-verification-otp', { email: target.email, type: 'sign-in' });
    else await authCall('phone-number/send-otp', { phoneNumber: target.phone });
  },
  /**
   * Returns the session token. A first sign-in makes the account: a mobile's is a job seeker's, an
   * email's a salon's (D-61).
   */
  verifyCode: async (target: CodeTarget, code: string) =>
    sessionToken(
      'email' in target
        ? await authCall(target.recover ? 'recover' : 'sign-in/email-otp', {
            email: target.email,
            otp: code,
          })
        : await authCall('phone-number/verify', { phoneNumber: target.phone, code }),
    ),
  /**
   * Native Google / Apple (a salon's account, D-61): the provider's ID token. Apple sends the name
   * on the first sign-in only.
   */
  signInWithIdToken: async (provider: OAuthProvider, idToken: string, name?: string) => {
    const [firstName, ...rest] = (name ?? '').trim().split(/\s+/);
    const user = firstName ? { name: { firstName, lastName: rest.join(' ') } } : undefined;
    return sessionToken(
      await authCall('sign-in/social', { provider, idToken: { token: idToken, user } }),
    );
  },
  /**
   * Local development only (404 anywhere else): a demo account of that kind, without a code. With
   * `email`, that account instead, made on the spot if it's new (to walk a setup with).
   */
  devLogin: async (kind: AccountKind = 'seeker', email?: string) => {
    const response = await authCall('dev-login', email ? { kind, email } : { kind });
    return sessionToken(response);
  },
  signOut: async () => {
    await authCall('sign-out', {}, authToken);
  },

  // Me
  me: async (token?: string) =>
    unwrap(await client.GET('/v1/me', token ? { headers: headersFor(token) } : {})),
  deleteAccount: async () => unwrap(await client.DELETE('/v1/me')),
  /** A salon account's name and phone (D-61): only what's sent changes; a blank phone clears it. */
  updateAccount: async (body: AccountChanges) => unwrap(await client.PATCH('/v1/me', { body })),
  myApplications: async () => unwrap(await client.GET('/v1/me/applications')),
  /** Clears the Applications tab's badge (D-43). */
  applicationsSeen: async () => {
    unwrap(await client.POST('/v1/me/applications/seen'));
  },
  /** Applications, how many salons have seen, and profile views, for the Profile tab (D-43). */
  myActivity: async () => unwrap(await client.GET('/v1/me/activity')),
  // Conversations with salons (D-19): one per salon, about applications or from their profile
  conversations: async () => unwrap(await client.GET('/v1/me/conversations')),
  conversation: async (id: string) =>
    unwrap(await client.GET('/v1/me/conversations/{id}', { params: path(id) })),
  sendMessage: async (conversationId: string, body: string, applicationId?: string) =>
    unwrap(
      await client.POST('/v1/me/conversations/{id}/messages', {
        params: path(conversationId),
        body: applicationId ? { body, applicationId } : { body },
      }),
    ),
  /**
   * Reports something to staff: a salon's messages (`id` is the conversation, D-28), a job ad, a
   * salon's page, or a job seeker (from `salonId`, D-81). `block` also blocks who it's about.
   */
  report: async (
    what: { about: ReportAbout; id: string; salonId?: string },
    body: { reason: ReportReason; note: string; block: boolean },
  ): Promise<Schemas['Reported']> => {
    // The sheet offers only the reasons the API takes for each (`reportReasonsFor`).
    switch (what.about) {
      case 'messages':
        return unwrap(
          await client.POST('/v1/me/conversations/{id}/report', {
            params: path(what.id),
            body: body as Schemas['ReportSalon'],
          }),
        );
      case 'job':
        return unwrap(
          await client.POST('/v1/jobs/{id}/report', {
            params: path(what.id),
            body: body as Schemas['ReportJob'],
          }),
        );
      case 'salon':
        return unwrap(
          await client.POST('/v1/salons/{id}/report', {
            params: path(what.id),
            body: body as Schemas['ReportSalonPage'],
          }),
        );
      case 'job_seeker':
        return unwrap(
          await client.POST('/v1/employer/salons/{salonId}/candidates/{userId}/report', {
            params: { path: { salonId: what.salonId ?? '', userId: what.id } },
            body: body as Schemas['ReportCandidate'],
          }),
        );
    }
  },
  application: async (id: string) =>
    unwrap(await client.GET('/v1/me/applications/{id}', { params: path(id) })),
  /** Takes an application back (D-27): the salon no longer sees it. */
  withdrawApplication: async (id: string) =>
    unwrap(await client.POST('/v1/me/applications/{id}/withdraw', { params: path(id) })),
  mySaved: async () => unwrap(await client.GET('/v1/me/saved')),

  /**
   * The contact form (D-66): emailed to our support inbox, with the account. The app sends no
   * Origin, so no Turnstile; a 429 (`rate_limited`) or 502 (`upstream_unavailable`) has a hint.
   */
  sendContactMessage: async (body: ContactMessage) =>
    unwrap(await client.POST('/v1/contact', { body })),

  /** The suburbs in a postcode, each with its state (D-24). A 404 for a postcode with none. */
  suburbsIn: async (postcode: string) =>
    unwrap(await client.GET('/v1/places/{postcode}', { params: { path: { postcode } } })),

  // Profile
  profile: async () => unwrap(await client.GET('/v1/me/profile')),
  saveProfile: async (body: ProfileInput) => unwrap(await client.PUT('/v1/me/profile', { body })),
  /** Skills, availability and pay are saved together: send the others' current values. */
  /** "Yes, it's still current" (D-24): moves the profile's `updatedAt` to now without changing it. */
  confirmProfileCurrent: async () => unwrap(await client.POST('/v1/me/profile/current')),
  /** A headline and about written with AI from the rest of the profile (D-26). Nothing is saved. */
  writeAboutDraft: async (style: AboutStyle) =>
    unwrap(await client.POST('/v1/me/profile/about-draft', { body: { style } })),
  /** When AI can next write the headline and about: `availableAt` is null if now (D-26). */
  aboutDraftStatus: async () => unwrap(await client.GET('/v1/me/profile/about-draft')),
  saveDetails: async (body: DetailsInput) =>
    unwrap(await client.PUT('/v1/me/profile/details', { body })),
  uploadPhoto: (file: UploadFile) => {
    const form = new FormData();
    form.append('file', file.blob, file.name);
    return upload<Schemas['ProfilePhoto']>('POST', '/v1/me/photo', form);
  },
  removePhoto: async () => unwrap(await client.DELETE('/v1/me/photo')),
  /** With `onProgress`, natively from the file on the phone, saying how much is sent (0 to 1). */
  addPortfolioPhoto: (
    file: UploadFile,
    caption?: string,
    onProgress?: (fraction: number) => void,
  ) => {
    if (onProgress && file.uri && Platform.OS !== 'web') {
      const fields: Record<string, string> = caption?.trim() ? { caption: caption.trim() } : {};
      return uploadWithProgress<PortfolioItem>('/v1/me/portfolio', file.uri, fields, onProgress);
    }
    const form = new FormData();
    form.append('file', file.blob, file.name);
    if (caption?.trim()) form.append('caption', caption.trim());
    return upload<PortfolioItem>('POST', '/v1/me/portfolio', form);
  },
  /** A blank or null caption clears it. */
  updatePortfolioPhoto: async (id: string, caption: string | null) =>
    unwrap(await client.PATCH('/v1/me/portfolio/{id}', { params: path(id), body: { caption } })),
  /** Every portfolio photo's `id`, once each, in the new order. */
  reorderPortfolio: async (ids: string[]) =>
    unwrap(await client.PUT('/v1/me/portfolio/order', { body: { ids } })),
  removePortfolioPhoto: async (id: string) =>
    unwrap(await client.DELETE('/v1/me/portfolio/{id}', { params: path(id) })),
  addExperience: async (body: ExperienceInput) =>
    unwrap(await client.POST('/v1/me/experience', { body })),
  updateExperience: async (id: string, body: ExperienceInput) =>
    unwrap(await client.PUT('/v1/me/experience/{id}', { params: path(id), body })),
  removeExperience: async (id: string) =>
    unwrap(await client.DELETE('/v1/me/experience/{id}', { params: path(id) })),
  addEducation: async (body: EducationInput) =>
    unwrap(await client.POST('/v1/me/education', { body })),
  updateEducation: async (id: string, body: EducationInput) =>
    unwrap(await client.PUT('/v1/me/education/{id}', { params: path(id), body })),
  removeEducation: async (id: string) =>
    unwrap(await client.DELETE('/v1/me/education/{id}', { params: path(id) })),

  // Endorsements
  endorsements: async () => unwrap(await client.GET('/v1/me/endorsements')),
  askForEndorsement: async (body: EndorsementRequest) =>
    unwrap(await client.POST('/v1/me/endorsements', { body })),
  showEndorsement: async (id: string, shown: boolean) =>
    unwrap(await client.PATCH('/v1/me/endorsements/{id}', { params: path(id), body: { shown } })),
  resendEndorsement: async (id: string) =>
    unwrap(await client.POST('/v1/me/endorsements/{id}/resend', { params: path(id) })),
  removeEndorsement: async (id: string) =>
    unwrap(await client.DELETE('/v1/me/endorsements/{id}', { params: path(id) })),

  // Who sees it
  saveSettings: async (body: SettingsInput) =>
    unwrap(await client.PATCH('/v1/me/profile/settings', { body })),
  newShareCode: async () => unwrap(await client.POST('/v1/me/profile/share-code')),
  hiddenSalons: async () => unwrap(await client.GET('/v1/me/hidden-salons')),
  /** Blocking (D-28): no messages or number from the salon, even after applying. */
  blockSalon: async (salonId: string) =>
    unwrap(await client.PUT('/v1/me/blocked-salons/{salonId}', { params: { path: { salonId } } })),
  unblockSalon: async (salonId: string) =>
    unwrap(
      await client.DELETE('/v1/me/blocked-salons/{salonId}', { params: { path: { salonId } } }),
    ),
  hideFromSalon: async (salonId: string) =>
    unwrap(await client.PUT('/v1/me/hidden-salons/{salonId}', { params: { path: { salonId } } })),
  unhideFromSalon: async (salonId: string) =>
    unwrap(
      await client.DELETE('/v1/me/hidden-salons/{salonId}', { params: { path: { salonId } } }),
    ),
  searchSalons: async (q: string) =>
    unwrap(await client.GET('/v1/salons', { params: { query: { q } } })),
  /**
   * A salon's page by its public path (`/salons/new-south-wales/surry-hills/…`), with its live jobs. A renamed
   * salon answers with its new path, which is followed.
   */
  salonPage: async (salonPath: string): Promise<SalonPage> => {
    let current = salonPath;
    for (let hop = 0; hop < 3; hop++) {
      const found = unwrap(
        await client.GET('/v1/salons/by-path', { params: { query: { path: current } } }),
      );
      if (found.kind === 'salon') return found;
      if (found.kind !== 'redirect') break;
      current = found.redirect;
    }
    throw new ApiProblem(404, {
      detail: 'This salon is no longer on Salon Staff.',
      code: 'not_found',
    });
  },

  // Sign-in and security
  changeEmail: async (email: string) =>
    unwrap(await client.POST('/v1/me/email', { body: { email } })),
  confirmEmail: async (email: string, code: string) =>
    unwrap(await client.POST('/v1/me/email/confirm', { body: { email, code } })),
  changeMobile: async (phoneNumber: string) =>
    unwrap(await client.POST('/v1/me/mobile', { body: { phoneNumber } })),
  confirmMobile: async (phoneNumber: string, code: string) =>
    unwrap(await client.POST('/v1/me/mobile/confirm', { body: { phoneNumber, code } })),
  signInMethods: async () => unwrap(await client.GET('/v1/me/sign-in-methods')),
  /** Connect Google or Apple to this account with the provider's ID token (Better Auth). */
  connectProvider: async (provider: OAuthProvider, idToken: string) => {
    await authCall('link-social', { provider, idToken: { token: idToken } }, authToken);
  },
  disconnectProvider: async (provider: OAuthProvider) =>
    unwrap(
      await client.DELETE('/v1/me/sign-in-methods/{provider}', { params: { path: { provider } } }),
    ),
  sessions: async () => unwrap(await client.GET('/v1/me/sessions')),
  signOutSession: async (id: string) =>
    unwrap(await client.DELETE('/v1/me/sessions/{id}', { params: path(id) })),
  signOutOthers: async () => unwrap(await client.DELETE('/v1/me/sessions')),

  // Push notifications (D-15): this phone, for the session it's signed in with
  registerPushDevice: async (body: Schemas['PushDevice']) =>
    unwrap(await client.PUT('/v1/me/push-device', { body })),
  removePushDevice: async () => unwrap(await client.DELETE('/v1/me/push-device')),
  notificationPreferences: async () => unwrap(await client.GET('/v1/me/notifications')),
  saveNotificationPreferences: async (body: NotificationPreferences) =>
    unwrap(await client.PUT('/v1/me/notifications', { body })),

  // Jobs
  jobs: async (query: JobFilters) => unwrap(await client.GET('/v1/jobs', { params: { query } })),
  /**
   * A job ad by its public path (`/jobs/new-south-wales/surry-hills/…`), with what you can do (`viewer`).
   * A renamed ad answers with its new path, which is followed.
   */
  jobAd: async (jobPath: string): Promise<JobAd> => {
    let current = jobPath;
    for (let hop = 0; hop < 3; hop++) {
      const found = unwrap(
        await client.GET('/v1/jobs/by-path', { params: { query: { path: current } } }),
      );
      if (found.kind === 'job') return found;
      if (found.kind !== 'redirect') break;
      current = found.redirect;
    }
    throw new ApiProblem(404, {
      detail: 'This job is no longer on Salon Staff.',
      code: 'not_found',
    });
  },
  apply: async (jobId: string, body: ApplyInput) =>
    unwrap(await client.POST('/v1/jobs/{id}/apply', { params: path(jobId), body })),
  saveJob: async (jobId: string) =>
    unwrap(await client.POST('/v1/jobs/{id}/save', { params: path(jobId) })),
  unsaveJob: async (jobId: string) =>
    unwrap(await client.DELETE('/v1/jobs/{id}/save', { params: path(jobId) })),

  // Verification checks
  checks: async () => unwrap(await client.GET('/v1/me/checks')),
  /** `testOutcome` only with the API's Vericheck test key (locally). */
  startIdentity: async (returnUrl: string, testOutcome?: IdentityTestOutcome) =>
    unwrap(
      await client.POST('/v1/me/checks/identity', {
        body: testOutcome ? { returnUrl, testOutcome } : { returnUrl },
      }),
    ),
  /** A citizen's or permanent resident's right to work, for staff to check. */
  rightToWork: async (body: RightToWorkInput) =>
    unwrap(await client.POST('/v1/me/checks/right-to-work', { body })),
  /** A visa's work rights by My VEVO (D-08): gives `myVevoAddress`, where to email them from VEVO. */
  startMyVevo: async () => unwrap(await client.POST('/v1/me/checks/right-to-work/my-vevo')),
  /**
   * The ID check by photos (D-80): the front of their ID and a selfie holding it, for staff to
   * check. Only while `features.idCheckMethod` is `manual`.
   */
  uploadIdentityPhotos: (front: UploadFile, selfie: UploadFile) => {
    const form = new FormData();
    form.append('front', front.blob, front.name);
    form.append('selfie', selfie.blob, selfie.name);
    return upload<Checks>('POST', '/v1/me/checks/identity/photos', form);
  },
  /** A certificate for one of your qualifications (an education entry). */
  uploadQualification: (file: { blob: Blob; name: string }, educationId: string) => {
    const form = new FormData();
    form.append('educationId', educationId);
    form.append('file', file.blob, file.name);
    return upload<Checks>('POST', '/v1/me/checks/qualification', form);
  },

  /**
   * A salon's account (D-61): jobs, applicants and conversations across every salon you're on, and
   * acting on one through its salon (`salonId` from the item).
   */
  salon: {
    salons: async () => unwrap(await client.GET('/v1/employer/salons')),
    /** Adds a salon (D-22): you become its owner. A 409 whose hint names a listing: claim that. */
    createSalon: async (body: NewSalon) => unwrap(await client.POST('/v1/employer/salons', { body })),
    /** Listed salons with a name like `name` near `postcode`, best first (D-22). */
    matches: async (name: string, postcode: string) =>
      unwrap(await client.GET('/v1/salons/matches', { params: { query: { name, postcode } } })),
    /** How a listing can be claimed: codes go only to its own email or number, shown masked. */
    claimOptions: async (salonId: string) =>
      unwrap(await client.GET('/v1/salons/{id}/claim-options', { params: path(salonId) })),
    /** Your latest claim on a listing, or null if you've made none. */
    myClaim: async (salonId: string): Promise<Claim | null> => {
      const result = await client.GET('/v1/salons/{id}/claims/mine', { params: path(salonId) });
      if (result.response.status === 404) return null;
      return unwrap(result);
    },
    /** Starts a claim (D-22, D-36): a code to the listing's email or number, or a staff check. */
    startClaim: async (salonId: string, body: StartClaim) =>
      unwrap(await client.POST('/v1/salons/{id}/claims', { params: path(salonId), body })),
    /** The six-digit code: the listing is yours. */
    confirmClaim: async (claimId: string, code: string) =>
      unwrap(await client.POST('/v1/claims/{id}/code', { params: path(claimId), body: { code } })),
    /** Staff check it instead (the claim needs an ABN). */
    reviewClaim: async (claimId: string) =>
      unwrap(await client.POST('/v1/claims/{id}/review', { params: path(claimId) })),
    /** What a team invite is for (D-11), from the token in its link. */
    invitePreview: async (token: string) =>
      unwrap(await client.GET('/v1/invites/{token}', { params: { path: { token } } })),
    acceptInvite: async (token: string) =>
      unwrap(await client.POST('/v1/invites/{token}/accept', { params: { path: { token } } })),
    /** One salon: its details, listings and your role there. */
    salon: async (salonId: string) =>
      unwrap(
        await client.GET('/v1/employer/salons/{salonId}', { params: { path: { salonId } } }),
      ),
    /** Owners only. Send only what changes; null clears the website, Instagram, TikTok or about. */
    updateSalon: async (salonId: string, body: SalonChanges) =>
      unwrap(
        await client.PATCH('/v1/employer/salons/{salonId}', {
          params: { path: { salonId } },
          body,
        }),
      ),
    /** The salon's logo or the wide photo across the top of its page (D-22). Owners only. */
    uploadPicture: (salonId: string, kind: 'logo' | 'hero', file: UploadFile) => {
      const form = new FormData();
      form.append('file', file.blob, file.name);
      return upload<MySalonDetail>('POST', `/v1/employer/salons/${salonId}/${kind}`, form);
    },
    removePicture: async (salonId: string, kind: 'logo' | 'hero') =>
      unwrap(
        kind === 'logo'
          ? await client.DELETE('/v1/employer/salons/{salonId}/logo', {
              params: { path: { salonId } },
            })
          : await client.DELETE('/v1/employer/salons/{salonId}/hero', {
              params: { path: { salonId } },
            }),
      ),
    /** One of your businesses (D-76): its name, your role, whether you can pay, requests waiting. */
    business: async (businessId: string): Promise<Business> =>
      unwrap(
        await client.GET('/v1/employer/businesses/{businessId}', {
          params: { path: { businessId } },
        }),
      ),
    /** Who reaches one salon (D-76): who a job's `notifyUserIds` can name. */
    salonTeam: async (salonId: string) =>
      unwrap(
        await client.GET('/v1/employer/salons/{salonId}/team', { params: { path: { salonId } } }),
      ),
    /** A business's team and invites waiting (D-76): the salons each reaches, who can pay. */
    team: async (businessId: string) =>
      unwrap(
        await client.GET('/v1/employer/businesses/{businessId}/team', {
          params: { path: { businessId } },
        }),
      ),
    /** Owners only. A manager reaches `salonIds` (null: every salon) and pays with `canPay`. */
    invite: async (
      businessId: string,
      body: { email: string; role: SalonRole; salonIds: string[] | null; canPay: boolean },
    ) =>
      unwrap(
        await client.POST('/v1/employer/businesses/{businessId}/team/invites', {
          params: { path: { businessId } },
          body,
        }),
      ),
    /** Owners only (D-62): someone asking to be an owner, approved or declined. */
    answerClaim: async (businessId: string, claimId: string, answer: 'approve' | 'decline') =>
      unwrap(
        await client.POST(`/v1/employer/businesses/{businessId}/team/claims/{claimId}/${answer}`, {
          params: { path: { businessId, claimId } },
        }),
      ),
    cancelInvite: async (businessId: string, inviteId: string) =>
      unwrap(
        await client.DELETE('/v1/employer/businesses/{businessId}/team/invites/{inviteId}', {
          params: { path: { businessId, inviteId } },
        }),
      ),
    /** Owners only: role, salons, Can pay; left out keeps it. A business keeps one owner. */
    changeMember: async (
      businessId: string,
      userId: string,
      body: { role?: SalonRole; salonIds?: string[] | null; canPay?: boolean },
    ) =>
      unwrap(
        await client.PATCH('/v1/employer/businesses/{businessId}/team/{userId}', {
          params: { path: { businessId, userId } },
          body,
        }),
      ),
    /** Takes someone off the team, or, with your own ID, leaves. */
    removeMember: async (businessId: string, userId: string) =>
      unwrap(
        await client.DELETE('/v1/employer/businesses/{businessId}/team/{userId}', {
          params: { path: { businessId, userId } },
        }),
      ),
    /**
     * Asks the business's owners to pay (D-76): a listing to publish the job, or featuring it.
     * Owners pay on the website: the app takes no payments (D-55).
     */
    askToPay: async (salonId: string, id: string, kind: 'single_listing' | 'featured') =>
      unwrap(
        await client.POST('/v1/employer/salons/{salonId}/jobs/{id}/payment-requests', {
          params: { path: { salonId, id } },
          body: { kind },
        }),
      ),
    /** Who asked takes their request back. */
    withdrawRequest: async (requestId: string) =>
      unwrap(
        await client.DELETE('/v1/employer/payment-requests/{id}', {
          params: { path: { id: requestId } },
        }),
      ),
    /** Someone who can pay says no, with an optional note for who asked. */
    declineRequest: async (requestId: string, note: string | null) =>
      unwrap(
        await client.POST('/v1/employer/payment-requests/{id}/decline', {
          params: { path: { id: requestId } },
          body: { note },
        }),
      ),
    /** Jobs at one business's salons (D-76), or one salon's. */
    jobs: async (businessId: string | undefined, salonId?: string) =>
      unwrap(await client.GET('/v1/employer/jobs', { params: { query: { businessId, salonId } } })),
    /** A draft, or live at once with `publish: true` (uses the free period or a listing). */
    createJob: async (salonId: string, body: NewJob) =>
      unwrap(
        await client.POST('/v1/employer/salons/{salonId}/jobs', {
          params: { path: { salonId } },
          body,
        }),
      ),
    job: async (salonId: string, id: string) =>
      unwrap(
        await client.GET('/v1/employer/salons/{salonId}/jobs/{id}', {
          params: { path: { salonId, id } },
        }),
      ),
    publish: async (salonId: string, id: string) =>
      unwrap(
        await client.POST('/v1/employer/salons/{salonId}/jobs/{id}/publish', {
          params: { path: { salonId, id } },
        }),
      ),
    close: async (salonId: string, id: string) =>
      unwrap(
        await client.POST('/v1/employer/salons/{salonId}/jobs/{id}/close', {
          params: { path: { salonId, id } },
        }),
      ),
    /** Change some of a job: only what's sent changes. */
    updateJob: async (salonId: string, id: string, body: Schemas['JobChanges']) =>
      unwrap(
        await client.PATCH('/v1/employer/salons/{salonId}/jobs/{id}', {
          params: { path: { salonId, id } },
          body,
        }),
      ),
    applicants: async (query: SalonApplicantsQuery) =>
      unwrap(await client.GET('/v1/employer/applicants', { params: { query } })),
    application: async (salonId: string, id: string) =>
      unwrap(
        await client.GET('/v1/employer/salons/{salonId}/applications/{id}', {
          params: { path: { salonId, id } },
        }),
      ),
    /**
     * Moves an application (D-51): `tell` them or not, a `message` with it (only when telling
     * them), and `close` the conversation so they can't write back.
     */
    setStatus: async (
      salonId: string,
      id: string,
      status: SalonApplicationStatus,
      choice: { tell: boolean; message: string; close: boolean },
    ) =>
      unwrap(
        await client.PATCH('/v1/employer/salons/{salonId}/applications/{id}', {
          params: { path: { salonId, id } },
          body: {
            status,
            notify: choice.tell,
            ...(choice.tell && choice.message ? { message: choice.message } : {}),
            ...(choice.close ? { closeConversation: true } : {}),
          },
        }),
      ),
    /** Closes the conversation so they can't write back, or reopens it (D-51). */
    setConversationClosed: async (salonId: string, userId: string, closed: boolean) =>
      unwrap(
        closed
          ? await client.POST(
              '/v1/employer/salons/{salonId}/candidates/{userId}/conversation/close',
              { params: { path: { salonId, userId } } },
            )
          : await client.POST(
              '/v1/employer/salons/{salonId}/candidates/{userId}/conversation/reopen',
              { params: { path: { salonId, userId } } },
            ),
      ),
    /** Blocks a job seeker, so neither can write and they can't apply, or unblocks them (D-81). */
    setBlocked: async (salonId: string, userId: string, blocked: boolean) => {
      const params = { path: { salonId, userId } };
      return unwrap(
        blocked
          ? await client.PUT('/v1/employer/salons/{salonId}/blocked-candidates/{userId}', {
              params,
            })
          : await client.DELETE('/v1/employer/salons/{salonId}/blocked-candidates/{userId}', {
              params,
            }),
      );
    },
    candidate: async (salonId: string, userId: string) =>
      unwrap(
        await client.GET('/v1/employer/salons/{salonId}/candidates/{userId}', {
          params: { path: { salonId, userId } },
        }),
      ),
    showNumber: async (salonId: string, userId: string) =>
      unwrap(
        await client.POST('/v1/employer/salons/{salonId}/candidates/{userId}/phone', {
          params: { path: { salonId, userId } },
        }),
      ),
    /** Conversations at one business's salons (D-76). */
    conversations: async (businessId: string | undefined) =>
      unwrap(await client.GET('/v1/employer/conversations', { params: { query: { businessId } } })),
    conversation: async (salonId: string, userId: string) =>
      unwrap(
        await client.GET('/v1/employer/salons/{salonId}/candidates/{userId}/conversation', {
          params: { path: { salonId, userId } },
        }),
      ),
    send: async (salonId: string, userId: string, body: string, applicationId?: string) =>
      unwrap(
        await client.POST('/v1/employer/salons/{salonId}/candidates/{userId}/messages', {
          params: { path: { salonId, userId } },
          body: { body, ...(applicationId ? { applicationId } : {}) },
        }),
      ),
    /** A catch-up of the conversation written with AI, kept in it for the salon's team (D-30). */
    summary: async (salonId: string, userId: string) =>
      unwrap(
        await client.POST('/v1/employer/salons/{salonId}/candidates/{userId}/summary', {
          params: { path: { salonId, userId } },
        }),
      ),
    /** Folds a catch-up away for you only, or opens it again. */
    hideCatchUp: async (salonId: string, userId: string, id: string, hidden: boolean) =>
      unwrap(
        await client.PATCH('/v1/employer/salons/{salonId}/candidates/{userId}/catch-ups/{id}', {
          params: { path: { salonId, userId, id } },
          body: { hidden },
        }),
      ),
    /** Deletes a catch-up for the whole team. */
    deleteCatchUp: async (salonId: string, userId: string, id: string) =>
      unwrap(
        await client.DELETE('/v1/employer/salons/{salonId}/candidates/{userId}/catch-ups/{id}', {
          params: { path: { salonId, userId, id } },
        }),
      ),
  },
};
