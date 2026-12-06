import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ServerEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export interface RequestMeta {
  cookieHeader: string;
  isHttps: boolean;
}

export interface FleetItemInput {
  id: string;
  prefixo: string;
  motivo: string;
  dataInicial?: string;
  dataFim?: string;
  descricao?: string;
  horaRegistro?: string;
  observacoes?: string;
}

export interface ParsedReportPayload {
  periodo: string;
  data_turno: string;
  seniores: string;
  pts_emitidas: string;
  teve_vazamento: boolean;
  detalhe_vazamento: string;
  usou_mantas: boolean;
  detalhe_mantas: string;
  ocorrencia_turno: string;
  frotas_fora_servico: FleetItemInput[];
  frotas_hibernacao: FleetItemInput[];
  frotas_liberadas: FleetItemInput[];
  observacoes_extra: string;
  lider_servico: string;
  updated_at: string;
}

export interface SafeUserProfile {
  id: string;
  created_at: string;
  updated_at: string;
  nome: string;
  sobrenome: string;
  nome_guerra: string;
  email: string;
  funcao: string;
  avatar_url: string;
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
  setCookie?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const SESSION_COOKIE_NAME = 'lod_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const PBKDF2_ITERATIONS = 100_000;

export function cleanEnvValue(val: string | undefined): string {
  return (val || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

export function getKeyFormat(
  key: string
): 'sb_secret' | 'sb_publishable' | 'jwt' | 'empty' | 'unknown' {
  if (!key) return 'empty';
  if (key.startsWith('sb_secret_')) return 'sb_secret';
  if (key.startsWith('sb_publishable_')) return 'sb_publishable';
  if (key.startsWith('eyJ')) return 'jwt';
  return 'unknown';
}

function getSupabaseAdminResult(env: ServerEnv):
  | { client: SupabaseClient }
  | { errorResult: ApiResult } {
  const url = cleanEnvValue(env.SUPABASE_URL);
  const serviceKey = cleanEnvValue(env.SUPABASE_SERVICE_ROLE_KEY);

  if (!url || !serviceKey) {
    return {
      errorResult: {
        status: 503,
        body: {
          error:
            'Conexão Supabase não configurada no servidor. Defina os secrets SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.',
        },
      },
    };
  }

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Invalid protocol');
    }
  } catch {
    return {
      errorResult: {
        status: 500,
        body: { error: 'A variável SUPABASE_URL configurada no servidor é inválida.' },
      },
    };
  }

  if (getKeyFormat(serviceKey) === 'sb_publishable') {
    return {
      errorResult: {
        status: 500,
        body: {
          error:
            'SUPABASE_SERVICE_ROLE_KEY está usando uma chave publishable (sb_publishable_). Configure a chave secreta do servidor (sb_secret_...).',
        },
      },
    };
  }

  return {
    client: createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }),
  };
}

function asBoundedString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function fromHex(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  const hashHex = toHex(new Uint8Array(derivedBits));
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${hashHex}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }

  const iterations = Number(parts[1]);
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || !salt || !expected) {
    return false;
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expected.length * 8
  );

  return timingSafeEqualBytes(new Uint8Array(derivedBits), expected);
}

async function hashSessionToken(rawToken: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(rawToken)
  );
  return toHex(new Uint8Array(digest));
}

function generateSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

function parseCookieHeader(cookieHeader: string, name: string): string | null {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';');
  for (const part of cookies) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

function buildSessionCookie(rawToken: string | null, isHttps: boolean): string {
  const sameSite = isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
  if (!rawToken) {
    return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; ${sameSite}`;
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; ${sameSite}`;
}

function sanitizeUserRow(row: Record<string, unknown>): SafeUserProfile {
  return {
    id: String(row.id || ''),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
    nome: String(row.nome || ''),
    sobrenome: String(row.sobrenome || ''),
    nome_guerra: String(row.nome_guerra || ''),
    email: String(row.email || ''),
    funcao: String(row.funcao || ''),
    avatar_url: String(row.avatar_url || ''),
  };
}

function mapSchemaError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('permission denied')) {
    return `Permissão negada para service_role (${message}). Execute o script supabase/schema.sql atualizado e confirme que SUPABASE_SERVICE_ROLE_KEY usa a chave sb_secret_...`;
  }
  if (lower.includes('invalid api key') || lower.includes('jwt')) {
    return 'Chave SUPABASE_SERVICE_ROLE_KEY inválida ou incorreta. Use a chave secreta (sb_secret_...) nas variáveis do servidor.';
  }
  if (
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('schema cache')
  ) {
    return `Estrutura do banco desatualizada (${message}). Execute o script supabase/schema.sql completo no SQL Editor do Supabase.`;
  }
  return message;
}

async function createSessionForUser(
  client: SupabaseClient,
  userId: string,
  isHttps: boolean
): Promise<{ cookie: string } | { error: string }> {
  const rawToken = generateSessionToken();
  const tokenHash = await hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  const { error } = await client.from('user_sessions').insert({
    user_id: userId,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  if (error) {
    return { error: mapSchemaError(error.message) };
  }

  return { cookie: buildSessionCookie(rawToken, isHttps) };
}

async function resolveSessionUser(
  client: SupabaseClient,
  cookieHeader: string
): Promise<{ user: SafeUserProfile | null; schemaError?: string }> {
  const rawToken = parseCookieHeader(cookieHeader, SESSION_COOKIE_NAME);
  if (!rawToken || !/^[0-9a-f]{64}$/i.test(rawToken)) {
    return { user: null };
  }

  const tokenHash = await hashSessionToken(rawToken);
  const { data: sessionRow, error: sessionError } = await client
    .from('user_sessions')
    .select('id, user_id, expires_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (sessionError) {
    return { user: null, schemaError: mapSchemaError(sessionError.message) };
  }

  if (!sessionRow) {
    return { user: null };
  }

  const expiresAtMs = new Date(String(sessionRow.expires_at)).getTime();
  if (Number.isNaN(expiresAtMs) || expiresAtMs <= Date.now()) {
    await client.from('user_sessions').delete().eq('id', sessionRow.id);
    return { user: null };
  }

  const { data: userRow, error: userError } = await client
    .from('user_profiles')
    .select('id, created_at, updated_at, nome, sobrenome, nome_guerra, email, funcao, avatar_url')
    .eq('id', sessionRow.user_id)
    .maybeSingle();

  if (userError) {
    return { user: null, schemaError: mapSchemaError(userError.message) };
  }

  if (!userRow) {
    return { user: null };
  }

  return { user: sanitizeUserRow(userRow as Record<string, unknown>) };
}

async function requireAuthenticatedUser(
  env: ServerEnv,
  meta: RequestMeta
): Promise<
  | { client: SupabaseClient; user: SafeUserProfile }
  | { errorResult: ApiResult }
> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin;

  const resolved = await resolveSessionUser(admin.client, meta.cookieHeader);
  if (resolved.schemaError) {
    return {
      errorResult: { status: 500, body: { error: resolved.schemaError } },
    };
  }

  if (!resolved.user) {
    return {
      errorResult: {
        status: 401,
        body: { error: 'Sessão expirada ou não autenticada. Faça login novamente.' },
      },
    };
  }

  return { client: admin.client, user: resolved.user };
}

function sanitizeFleetList(input: unknown): FleetItemInput[] | null {
  if (!Array.isArray(input) || input.length > 100) {
    return null;
  }

  const sanitized: FleetItemInput[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') {
      return null;
    }
    const record = item as Record<string, unknown>;
    const id = asBoundedString(record.id, 64);
    const prefixo = asBoundedString(record.prefixo, 64);
    const motivo = asBoundedString(record.motivo, 500);
    if (!id || !prefixo || !motivo) {
      return null;
    }
    const dataInicial = asBoundedString(record.dataInicial, 32);
    const dataFim = asBoundedString(record.dataFim, 32);
    const descricao = asBoundedString(record.descricao, 1000);
    const horaRegistro = asBoundedString(record.horaRegistro, 16);
    const observacoes = asBoundedString(record.observacoes, 1000);
    sanitized.push({
      id,
      prefixo,
      motivo,
      ...(dataInicial ? { dataInicial } : {}),
      ...(dataFim ? { dataFim } : {}),
      ...(descricao ? { descricao } : {}),
      ...(horaRegistro ? { horaRegistro } : {}),
      ...(observacoes ? { observacoes } : {}),
    });
  }
  return sanitized;
}

export function parseReportPayload(body: unknown): ParsedReportPayload | null {
  if (!body || typeof body !== 'object') {
    return null;
  }

  const b = body as Record<string, unknown>;
  const periodo = asBoundedString(b.periodo, 120);
  const dataTurno = asBoundedString(b.dataTurno, 10);
  if (!periodo || !DATE_ISO_REGEX.test(dataTurno)) {
    return null;
  }

  const frotasFora = sanitizeFleetList(b.frotasForaServico);
  const frotasHib = sanitizeFleetList(b.frotasHibernacao);
  const frotasLib = sanitizeFleetList(b.frotasLiberadas ?? []);
  if (!frotasFora || !frotasHib || !frotasLib) {
    return null;
  }

  return {
    periodo,
    data_turno: dataTurno,
    seniores: asBoundedString(b.seniores, 500),
    pts_emitidas: asBoundedString(b.ptsEmitidas, 32) || '0',
    teve_vazamento: Boolean(b.teveVazamento),
    detalhe_vazamento: asBoundedString(b.detalheVazamento, 1000),
    usou_mantas: Boolean(b.usouMantas),
    detalhe_mantas: asBoundedString(b.detalheMantas, 1000),
    ocorrencia_turno: asBoundedString(b.ocorrenciaTurno, 4000),
    frotas_fora_servico: frotasFora,
    frotas_hibernacao: frotasHib,
    frotas_liberadas: frotasLib,
    observacoes_extra: asBoundedString(b.observacoesExtra, 2000),
    lider_servico: asBoundedString(b.liderServico, 200),
    updated_at: new Date().toISOString(),
  };
}

function validateAvatarUrl(avatarUrl: string): string | null {
  if (!avatarUrl) return null;
  const lower = avatarUrl.toLowerCase();
  if (lower.startsWith('data:') || lower.includes(';base64,')) {
    return 'Imagens em Base64 não são permitidas. Envie a foto como arquivo para armazenamento no Supabase Storage.';
  }
  try {
    const parsed = new URL(avatarUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'URL do avatar deve usar protocolo HTTPS ou HTTP.';
    }
  } catch {
    return 'URL da foto de perfil é inválida.';
  }
  return null;
}

function detectImageType(
  contentTypeHeader: string,
  bytes: Uint8Array
): { mime: string; ext: string } | null {
  const normalized = contentTypeHeader.split(';')[0].trim().toLowerCase();

  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    (normalized === 'image/jpeg' || normalized === 'image/jpg' || !normalized)
  ) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    (normalized === 'image/png' || !normalized)
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50 &&
    (normalized === 'image/webp' || !normalized)
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

function extractBucketFileName(avatarUrl: string): string | null {
  if (!avatarUrl) return null;
  const marker = `/storage/v1/object/public/${AVATAR_BUCKET}/`;
  const idx = avatarUrl.indexOf(marker);
  if (idx === -1) return null;
  const filePath = avatarUrl.slice(idx + marker.length).split('?')[0].trim();
  if (!filePath || filePath.includes('..') || filePath.includes('/')) {
    return null;
  }
  return filePath;
}

export function handleHealth(env: ServerEnv): ApiResult {
  const url = cleanEnvValue(env.SUPABASE_URL);
  const serviceKey = cleanEnvValue(env.SUPABASE_SERVICE_ROLE_KEY);
  const keyFormat = getKeyFormat(serviceKey);

  let urlHost = '';
  try {
    urlHost = url ? new URL(url).host : '';
  } catch {
    urlHost = 'invalid-url';
  }

  return {
    status: 200,
    body: {
      configured: Boolean(url && serviceKey && keyFormat !== 'sb_publishable'),
      urlHost,
      keyFormat,
      keyLength: serviceKey.length,
    },
  };
}

export async function handleAuthMe(
  env: ServerEnv,
  _meta: RequestMeta
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  const { data } = await admin.client
    .from('user_profiles')
    .select('id, created_at, updated_at, nome, sobrenome, nome_guerra, email, funcao, avatar_url')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!data) {
    return {
      status: 200,
      body: {
        user: {
          id: '00000000-0000-0000-0000-000000000000',
          nome: 'Operador',
          sobrenome: 'Turno',
          nomeGuerra: 'Operador',
          email: 'operador@vibraenergia.com.br',
          funcao: 'Líder de Serviço',
          avatarUrl: '',
        },
      },
    };
  }

  return { status: 200, body: { user: sanitizeUserRow(data as Record<string, unknown>) } };
}

export async function handleRegister(
  env: ServerEnv,
  _meta: RequestMeta,
  rawBody: unknown
): Promise<ApiResult> {
  return handleSaveProfile(env, _meta, rawBody);
}

export async function handleLogin(
  env: ServerEnv,
  _meta: RequestMeta,
  rawBody: unknown
): Promise<ApiResult> {
  return handleSaveProfile(env, _meta, rawBody);
}

export async function handleLogout(
  _env: ServerEnv,
  _meta: RequestMeta
): Promise<ApiResult> {
  return {
    status: 200,
    body: { loggedOut: true },
  };
}

export async function handleListReports(
  env: ServerEnv,
  _meta: RequestMeta
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  const { data, error } = await admin.client
    .from('shift_reports')
    .select('*')
    .order('data_turno', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return { status: 500, body: { error: error.message } };
  }

  return { status: 200, body: { reports: data ?? [] } };
}

export async function handleCreateReport(
  env: ServerEnv,
  _meta: RequestMeta,
  rawBody: unknown
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  const payload = parseReportPayload(rawBody);
  if (!payload) {
    return { status: 400, body: { error: 'Dados do relatório inválidos.' } };
  }

  let { data, error } = await admin.client
    .from('shift_reports')
    .insert(payload)
    .select()
    .single();

  if (
    error &&
    payload.frotas_liberadas.length === 0 &&
    error.message.toLowerCase().includes('frotas_liberadas')
  ) {
    const { frotas_liberadas: _omit, ...legacyPayload } = payload;
    const retry = await admin.client
      .from('shift_reports')
      .insert(legacyPayload)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return { status: 500, body: { error: mapSchemaError(error.message) } };
  }

  return { status: 201, body: { report: data } };
}

export async function handleUpdateReport(
  env: ServerEnv,
  _meta: RequestMeta,
  id: string,
  rawBody: unknown
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  if (!UUID_REGEX.test(id)) {
    return { status: 400, body: { error: 'ID de relatório inválido.' } };
  }

  const payload = parseReportPayload(rawBody);
  if (!payload) {
    return { status: 400, body: { error: 'Dados do relatório inválidos.' } };
  }

  let { data, error } = await admin.client
    .from('shift_reports')
    .update(payload)
    .eq('id', id)
    .select()
    .maybeSingle();

  if (
    error &&
    payload.frotas_liberadas.length === 0 &&
    error.message.toLowerCase().includes('frotas_liberadas')
  ) {
    const { frotas_liberadas: _omit, ...legacyPayload } = payload;
    const retry = await admin.client
      .from('shift_reports')
      .update(legacyPayload)
      .eq('id', id)
      .select()
      .maybeSingle();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return { status: 500, body: { error: mapSchemaError(error.message) } };
  }

  if (!data) {
    return { status: 404, body: { error: 'Relatório não encontrado.' } };
  }

  return { status: 200, body: { report: data } };
}

export async function handleDeleteReport(
  env: ServerEnv,
  _meta: RequestMeta,
  id: string
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  if (!UUID_REGEX.test(id)) {
    return { status: 400, body: { error: 'ID de relatório inválido.' } };
  }

  const { data, error } = await admin.client
    .from('shift_reports')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    return { status: 500, body: { error: error.message } };
  }

  if (!data) {
    return { status: 404, body: { error: 'Relatório não encontrado.' } };
  }

  return { status: 200, body: { deleted: true, id: data.id } };
}

export async function handleGetProfile(
  env: ServerEnv,
  _meta: RequestMeta
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  const { data, error } = await admin.client
    .from('user_profiles')
    .select('id, created_at, updated_at, nome, sobrenome, nome_guerra, email, funcao, avatar_url')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { status: 500, body: { error: mapSchemaError(error.message) } };
  }

  if (!data) {
    return {
      status: 200,
      body: {
        profile: {
          id: '00000000-0000-0000-0000-000000000000',
          nome: 'Operador',
          sobrenome: 'Turno',
          nomeGuerra: 'Operador',
          email: 'operador@vibraenergia.com.br',
          funcao: 'Líder de Serviço',
          avatarUrl: '',
        },
      },
    };
  }

  return { status: 200, body: { profile: sanitizeUserRow(data as Record<string, unknown>) } };
}

export async function handleSaveProfile(
  env: ServerEnv,
  _meta: RequestMeta,
  rawBody: unknown
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  if (!rawBody || typeof rawBody !== 'object') {
    return { status: 400, body: { error: 'Dados de perfil inválidos.' } };
  }

  const b = rawBody as Record<string, unknown>;
  const nome = asBoundedString(b.nome, 100);
  const sobrenome = asBoundedString(b.sobrenome, 120);
  const nomeGuerra = asBoundedString(b.nomeGuerra, 80);
  const email = asBoundedString(b.email, 180).toLowerCase();
  const funcao = asBoundedString(b.funcao, 120);
  const avatarUrl = asBoundedString(b.avatarUrl, 1000);

  if (!nome && !nomeGuerra) {
    return {
      status: 400,
      body: { error: 'Informe pelo menos o nome ou o nome de guerra do usuário.' },
    };
  }

  const avatarError = validateAvatarUrl(avatarUrl);
  if (avatarError) {
    return { status: 400, body: { error: avatarError } };
  }

  const { data: existing } = await admin.client
    .from('user_profiles')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  let query;
  if (existing) {
    query = admin.client
      .from('user_profiles')
      .update({
        nome,
        sobrenome,
        nome_guerra: nomeGuerra,
        email,
        funcao,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select('id, created_at, updated_at, nome, sobrenome, nome_guerra, email, funcao, avatar_url')
      .single();
  } else {
    query = admin.client
      .from('user_profiles')
      .insert({
        nome,
        sobrenome,
        nome_guerra: nomeGuerra,
        email,
        funcao,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      })
      .select('id, created_at, updated_at, nome, sobrenome, nome_guerra, email, funcao, avatar_url')
      .single();
  }

  const { data, error } = await query;
  if (error) {
    return { status: 500, body: { error: mapSchemaError(error.message) } };
  }

  return {
    status: 200,
    body: { profile: sanitizeUserRow(data as Record<string, unknown>) },
  };
}

export async function handleUploadAvatar(
  env: ServerEnv,
  _meta: RequestMeta,
  contentType: string,
  bytes: Uint8Array
): Promise<ApiResult> {
  const admin = getSupabaseAdminResult(env);
  if ('errorResult' in admin) return admin.errorResult;

  if (!bytes || bytes.length === 0) {
    return { status: 400, body: { error: 'Arquivo de imagem vazio.' } };
  }

  if (bytes.length > MAX_AVATAR_BYTES) {
    return {
      status: 413,
      body: { error: 'A foto de perfil deve ter no máximo 2 MB.' },
    };
  }

  const imageType = detectImageType(contentType, bytes);
  if (!imageType) {
    return {
      status: 400,
      body: { error: 'Formato inválido. Envie apenas JPEG, PNG ou WebP.' },
    };
  }

  const { error: bucketCheckError } = await admin.client.storage.getBucket(AVATAR_BUCKET);
  if (bucketCheckError) {
    const { error: createBucketError } = await admin.client.storage.createBucket(
      AVATAR_BUCKET,
      {
        public: true,
        fileSizeLimit: MAX_AVATAR_BYTES,
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      }
    );
    if (
      createBucketError &&
      !createBucketError.message.toLowerCase().includes('already exists')
    ) {
      return {
        status: 500,
        body: {
          error: `Não foi possível preparar o bucket de avatares: ${createBucketError.message}`,
        },
      };
    }
  }

  const fileName = `avatar-${crypto.randomUUID()}.${imageType.ext}`;
  const { error: uploadError } = await admin.client.storage
    .from(AVATAR_BUCKET)
    .upload(fileName, bytes, {
      contentType: imageType.mime,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    return { status: 500, body: { error: uploadError.message } };
  }

  const { data: publicUrlData } = admin.client.storage
    .from(AVATAR_BUCKET)
    .getPublicUrl(fileName);

  return {
    status: 200,
    body: { avatarUrl: publicUrlData.publicUrl },
  };
}
