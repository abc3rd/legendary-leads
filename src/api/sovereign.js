// Runs this app on Omega UI's own database (Supabase) with the same `base44`
// calls the pages already use. No Base44 host or SDK is involved.
import { createClient } from '@supabase/supabase-js';

const META = ['id', 'created_date', 'updated_date', 'created_by', 'created_by_id'];
const PAGE = 1000; // the database returns at most 1,000 rows per request

const fail = (message, status, extra = {}) => Object.assign(new Error(message), { status, ...extra });

export function createSovereign({ prefix, appName, url, key, schema, loginPath = '/login', functions = {}, integrations = {}, agents, tell, fetchImpl }) {
  const supabase = createClient(url, key, fetchImpl ? { global: { fetch: fetchImpl }, auth: { persistSession: false } } : undefined);
  const notOn = (what) => {
    const message = `${what} is not switched on yet in ${appName}.`;
    tell?.(message); // shown to the person even where a page swallows the error
    return fail(message, 503, { notSwitchedOn: true, told: true });
  };
  const unwrap = ({ data, error, count }, wantCount) => {
    if (error) throw fail(error.message || 'Request failed', error.code === '42501' ? 403 : 400, { code: error.code });
    return wantCount ? count || 0 : data;
  };

  // ---- sign-in ----
  let mePromise = null;
  let meFor = null;
  async function sessionUser() {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user || null;
  }
  async function me() {
    const u = await sessionUser();
    if (!u) throw fail('Please sign in first.', 401);
    if (!mePromise || meFor !== u.id) {
      meFor = u.id;
      // Also ties rows copied from Base44 (owner email only) to this sign-in.
      mePromise = supabase.rpc(`${prefix}_me`).then(unwrap);
      mePromise.catch(() => { mePromise = null; });
    }
    return mePromise;
  }
  const forget = () => { mePromise = null; meFor = null; };
  const localPath = (next, fallback = '/') => {
    try {
      const u = new URL(next || fallback, window.location.origin);
      return u.origin === window.location.origin ? u.pathname + u.search + u.hash : fallback;
    } catch {
      return fallback;
    }
  };
  const auth = {
    me,
    async isAuthenticated() { return !!(await sessionUser()); },
    async hasToken() { return !!(await sessionUser()); },
    async updateMe(data) {
      const row = unwrap(await supabase.rpc(`${prefix}_update_me`, { p_data: data || {} }));
      mePromise = Promise.resolve(row);
      return row;
    },
    async logout(redirectUrl) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      forget();
      if (typeof window !== 'undefined') window.location.href = redirectUrl ? localPath(redirectUrl) : '/';
    },
    redirectToLogin(next) {
      if (window.location.pathname.toLowerCase().startsWith(loginPath.toLowerCase())) return;
      window.location.href = `${loginPath}?returnTo=${encodeURIComponent(localPath(next || window.location.href))}`;
    },
    async loginViaEmailPassword(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw fail(error.message, 401);
      forget();
      return { access_token: data.session?.access_token, user: data.user };
    },
    async signInWithLink(email, next) {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin + localPath(next) },
      });
      if (error) throw fail(error.message, 400);
      return true;
    },
    async register({ email, password, full_name }) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: window.location.origin + '/', data: full_name ? { full_name } : undefined },
      });
      if (error) throw fail(error.message, 400);
      return { needsConfirmation: !data.session };
    },
    async resendOtp(email) {
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: window.location.origin + '/' } });
      if (error) throw fail(error.message, 400);
      return true;
    },
    async verifyOtp({ email, otpCode }) {
      const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otpCode, type: 'signup' });
      if (error) throw fail(error.message, 400);
      forget();
      return { access_token: data.session?.access_token };
    },
    async resetPasswordRequest(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + '/reset-password' });
      if (error) throw fail(error.message, 400);
      return true;
    },
    async resetPassword({ newPassword }) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw fail(error.message, 400);
      return true;
    },
    setToken() {}, // the session is kept by the sign-in itself
    async loginWithProvider() { throw notOn('Sign-in with another account'); },
  };

  // ---- data ----
  const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v);
  function makeEntity(name) {
    const { table, fields, open } = schema[name];
    const known = new Set([...META, ...Object.keys(fields)]);
    const COLS = open ? ['id', ...Object.keys(fields), 'created_date', 'updated_date'].join(',') : '*';

    const clean = (data) => {
      const out = {};
      for (const [k, v] of Object.entries(data || {})) {
        if (!(k in fields) || v === undefined) continue;
        out[k] = v === '' && (fields[k] === 'number' || fields[k] === 'boolean') ? null : v;
      }
      return out;
    };
    const lit = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const OPS = {
      $eq: (q, k, v) => (v === null ? q.is(k, null) : q.eq(k, v)),
      $ne: (q, k, v) => (v === null ? q.not(k, 'is', null) : q.or(`"${k}".neq.${lit(v)},"${k}".is.null`)),
      $gt: (q, k, v) => q.gt(k, v),
      $gte: (q, k, v) => q.gte(k, v),
      $lt: (q, k, v) => q.lt(k, v),
      $lte: (q, k, v) => q.lte(k, v),
      $in: (q, k, v) => q.in(k, v),
      $nin: (q, k, v) => q.not(k, 'in', `(${v.map(lit).join(',')})`),
      $exists: (q, k, v) => (v ? q.not(k, 'is', null) : q.is(k, null)),
      $regex: (q, k, v) => q.filter(k, 'imatch', String(v)),
    };
    const where = (q, criteria, uid) => {
      for (const [k, v] of Object.entries(criteria || {})) {
        if (v === undefined) continue;
        if (!known.has(k)) throw fail(`${name} has no field called ${k}.`, 400);
        // "My rows" is already what the database returns, copied rows included.
        if (k === 'created_by_id' && v === uid) continue;
        if (isPlain(v)) {
          for (const [op, x] of Object.entries(v)) {
            if (op === '$options') continue;
            if (!OPS[op]) throw fail(`Filter ${op} is not supported.`, 400);
            q = OPS[op](q, k, x);
          }
        } else if (Array.isArray(v)) q = q.in(k, v);
        else q = OPS.$eq(q, k, v);
      }
      return q;
    };
    const order = (q, sort) => {
      const s = sort || '-created_date';
      const col = s.replace(/^[-+]/, '');
      if (known.has(col)) q = q.order(col, { ascending: !s.startsWith('-'), nullsFirst: false });
      return q.order('id', { ascending: true });
    };

    async function rows(criteria, sort, limit, skip = 0) {
      const uid = (await sessionUser())?.id;
      if (!uid && !open) return []; // signed out: only tables open to every visitor have rows
      const max = limit || Infinity;
      const out = [];
      while (out.length < max) {
        const size = Math.min(PAGE, max - out.length);
        const from = skip + out.length;
        const q = order(where(supabase.from(table).select(COLS), criteria, uid), sort).range(from, from + size - 1);
        const got = unwrap(await q) || [];
        out.push(...got);
        if (got.length < size) break;
      }
      return out;
    }
    // Base44 has two call styles: (sort, limit, skip) gives an array and an
    // options object gives a page { items }.
    async function read(criteria, a, limit, skip) {
      if (!isPlain(a)) return rows(criteria, a, limit, skip);
      const size = a.limit || 50;
      const got = await rows(criteria, a.sort, size + 1, a.skip || 0);
      return { items: got.slice(0, size), has_more: got.length > size };
    }
    const signedIn = async () => {
      if (!(await sessionUser())) throw fail('Please sign in first.', 401);
    };

    return {
      list: (a, limit, skip) => read(null, a, limit, skip),
      filter: (criteria, a, limit, skip) => read(criteria, a, limit, skip),
      async get(id) {
        if (!open) await signedIn();
        const row = unwrap(await supabase.from(table).select(COLS).eq('id', id).maybeSingle());
        if (!row) throw fail('Not found', 404);
        return row;
      },
      async count(criteria) {
        const uid = (await sessionUser())?.id;
        if (!uid && !open) return 0;
        return unwrap(await where(supabase.from(table).select('id', { count: 'exact', head: true }), criteria, uid), true);
      },
      async create(data) {
        await signedIn();
        return unwrap(await supabase.from(table).insert(clean(data)).select(COLS).single());
      },
      async bulkCreate(list) {
        await signedIn();
        const out = [];
        for (let i = 0; i < (list || []).length; i += 500) {
          out.push(...unwrap(await supabase.from(table).insert(list.slice(i, i + 500).map(clean), { defaultToNull: false }).select(COLS)));
        }
        return out;
      },
      async update(id, data) {
        await signedIn();
        const row = unwrap(await supabase.from(table).update(clean(data)).eq('id', id).select(COLS).maybeSingle());
        if (!row) throw fail('Not found, or not yours to change.', 404);
        return row;
      },
      async bulkUpdate(list) {
        const out = [];
        for (const { id, ...data } of list || []) out.push(await this.update(id, data));
        return out;
      },
      async delete(id) {
        await signedIn();
        const gone = unwrap(await supabase.from(table).delete().eq('id', id).select('id'));
        if (!gone.length) throw fail('Not found, or not yours to delete.', 404);
        return { id, success: true };
      },
      async deleteMany(criteria) {
        await signedIn();
        if (!criteria || !Object.keys(criteria).length) throw fail('Say which records to delete.', 400);
        const gone = unwrap(await where(supabase.from(table).delete(), criteria, null).select('id'));
        return { success: true, deleted: gone.length };
      },
      subscribe(callback) {
        const type = { INSERT: 'create', UPDATE: 'update', DELETE: 'delete' };
        const channel = supabase
          .channel(`${table}-${Math.random().toString(36).slice(2)}`)
          .on('postgres_changes', { event: '*', schema: 'public', table }, (p) => {
            const data = p.eventType === 'DELETE' ? p.old : p.new;
            callback({ type: type[p.eventType], id: data?.id, data });
          })
          .subscribe();
        return () => { supabase.removeChannel(channel); };
      },
    };
  }
  const entities = Object.fromEntries(Object.keys(schema).map((n) => [n, makeEntity(n)]));

  const core = {
    async InvokeLLM() { throw notOn('AI'); },
    async GenerateImage() { throw notOn('Image generation'); },
    async UploadFile() { throw notOn('File upload'); },
    async CreateFileSignedUrl() { throw notOn('File sharing'); },
    async ExtractDataFromUploadedFile() { throw notOn('Reading uploaded files'); },
    async SendEmail() { throw notOn('Email sending'); },
    async SendSMS() { throw notOn('Text messaging'); },
    ...(typeof integrations === 'function' ? integrations({ supabase, notOn, fail, unwrap }) : integrations),
  };
  // Many pages swallow these errors, so the person is told here, once.
  const spoken = (run) => async (...args) => {
    try {
      return await run(...args);
    } catch (e) {
      if (!e.told) tell?.(e.message);
      e.told = true;
      throw e;
    }
  };

  const base44 = {
    entities,
    auth,
    functions: {
      async invoke(name, payload = {}) {
        if (!functions[name]) throw notOn(name);
        try {
          return { data: await functions[name](payload || {}, { base44, supabase, me, fail, notOn, unwrap }) };
        } catch (e) {
          // Pages read e.response.data.error, as they did on Base44.
          e.response = e.response || { status: e.status || 500, data: { error: e.message } };
          throw e;
        }
      },
    },
    integrations: { Core: Object.fromEntries(Object.entries(core).map(([name, run]) => [name, spoken(run)])) },
    // Base44 kept page-visit and event logs; this version keeps none.
    analytics: { track() {} },
    appLogs: { async logUserInApp() { return true; } },
    agents: agents ? agents({ supabase, notOn, unwrap }) : undefined,
    users: { async inviteUser() { throw notOn('Inviting by email'); } },
  };
  return { base44, supabase };
}
