import { describe, expect, it, vi } from 'vitest';
import {
  detectSupabaseConfig,
  loadUserTimetableState,
  saveUserTimetableState,
} from './supabaseStore.mjs';

describe('supabaseStore helpers', () => {
  it('detects Supabase configuration and trims trailing slashes', () => {
    expect(detectSupabaseConfig({}).configured).toBe(false);
    expect(
      detectSupabaseConfig({ SUPABASE_URL: 'https://demo.supabase.co' }).configured
    ).toBe(false);

    expect(
      detectSupabaseConfig({
        SUPABASE_URL: 'https://demo.supabase.co///',
        SUPABASE_SERVICE_ROLE_KEY: 'srv-key-123',
      })
    ).toEqual({
      configured: true,
      url: 'https://demo.supabase.co',
      serviceRoleKey: 'srv-key-123',
    });

    expect(
      detectSupabaseConfig({
        SUPABASE_URL: 'https://demo.supabase.co',
        SUPABASE_SECRET_KEY: 'sb_secret_abc123',
      })
    ).toEqual({
      configured: true,
      url: 'https://demo.supabase.co',
      serviceRoleKey: 'sb_secret_abc123',
    });

    expect(
      detectSupabaseConfig({
        SUPABASE_URL: 'https://demo.supabase.co/rest/v1/',
        SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_123',
      })
    ).toEqual({
      configured: true,
      url: 'https://demo.supabase.co',
      serviceRoleKey: 'sb_secret_123',
    });
  });

  it('sends only apikey header for new sb_secret_ keys and adds Authorization Bearer for legacy JWT keys', async () => {
    const secretFetch = vi.fn().mockResolvedValueOnce(new Response('[]', { status: 200 }));
    await loadUserTimetableState(
      { configured: true, url: 'https://demo.supabase.co', serviceRoleKey: 'sb_secret_xyz' },
      'user@college.edu',
      secretFetch
    );
    const secretHeaders = secretFetch.mock.calls[0][1].headers;
    expect(secretHeaders.apikey).toBe('sb_secret_xyz');
    expect(secretHeaders.Authorization).toBeUndefined();

    const jwtKey = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig';
    const jwtFetch = vi.fn().mockResolvedValueOnce(new Response('[]', { status: 200 }));
    await loadUserTimetableState(
      { configured: true, url: 'https://demo.supabase.co', serviceRoleKey: jwtKey },
      'user@college.edu',
      jwtFetch
    );
    const jwtHeaders = jwtFetch.mock.calls[0][1].headers;
    expect(jwtHeaders.apikey).toBe(jwtKey);
    expect(jwtHeaders.Authorization).toBe(`Bearer ${jwtKey}`);
  });

  it('loads user timetable state (found, not found, and missing table error)', async () => {
    const cfg = {
      configured: true,
      url: 'https://demo.supabase.co',
      serviceRoleKey: 'srv-key-123',
    };

    // 1. Found row
    const foundFetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            state_json: { settings: { collegeName: 'VEC' }, sections: [] },
            updated_at: '2026-12-27T10:00:00Z',
          },
        ]),
        { status: 200 }
      )
    );
    const found = await loadUserTimetableState(cfg, 'Admin@College.edu', foundFetch);
    expect(found).toEqual({
      found: true,
      state: { settings: { collegeName: 'VEC' }, sections: [] },
      updatedAt: '2026-12-27T10:00:00Z',
    });
    expect(foundFetch.mock.calls[0][0]).toContain(
      'user_email=eq.admin%40college.edu'
    );

    // 2. Empty array -> not found
    const emptyFetch = vi.fn().mockResolvedValueOnce(new Response('[]', { status: 200 }));
    const empty = await loadUserTimetableState(cfg, 'new@college.edu', emptyFetch);
    expect(empty).toEqual({ found: false, state: null, updatedAt: null });

    // 3. Missing table (PGRST205)
    const missingTableFetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 'PGRST205', message: 'table not found' }), {
        status: 404,
      })
    );
    await expect(
      loadUserTimetableState(cfg, 'a@b.com', missingTableFetch)
    ).rejects.toThrow(/supabase\/schema\.sql/);
  });

  it('saves user timetable state via PostgREST upsert and handles HTTP errors', async () => {
    const cfg = {
      configured: true,
      url: 'https://demo.supabase.co',
      serviceRoleKey: 'srv-key-123',
    };
    const sampleState = {
      settings: { collegeName: 'Velammal Engineering College' },
      sections: [{ id: 'sec-1' }],
    };

    const okFetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify([{ updated_at: '2026-12-27T12:00:00Z' }]), {
        status: 201,
      })
    );
    const saved = await saveUserTimetableState(
      cfg,
      'Admin@VEC.edu',
      'Admin User',
      sampleState,
      okFetch
    );
    expect(saved).toEqual({ ok: true, updatedAt: '2026-12-27T12:00:00Z' });
    expect(okFetch.mock.calls[0][0]).toBe(
      'https://demo.supabase.co/rest/v1/college_timetables?on_conflict=user_email'
    );
    expect(okFetch.mock.calls[0][1].headers.Prefer).toBe(
      'resolution=merge-duplicates,return=representation'
    );
    const sentBody = JSON.parse(okFetch.mock.calls[0][1].body);
    expect(sentBody.user_email).toBe('admin@vec.edu');
    expect(sentBody.college_name).toBe('Velammal Engineering College');
    expect(sentBody.state_json).toEqual(sampleState);

    const errFetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 })
    );
    await expect(
      saveUserTimetableState(cfg, 'admin@vec.edu', 'Admin', sampleState, errFetch)
    ).rejects.toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it('rejects dashboard URLs and accidentally pasted sb_publishable_ keys with clear guidance', async () => {
    await expect(
      loadUserTimetableState(
        {
          configured: true,
          url: 'https://supabase.com/dashboard/project/abc',
          serviceRoleKey: 'sb_secret_xyz',
        },
        'admin@vec.edu'
      )
    ).rejects.toThrow(/Invalid SUPABASE_URL/);

    await expect(
      saveUserTimetableState(
        {
          configured: true,
          url: 'https://demo.supabase.co',
          serviceRoleKey: 'sb_publishable_abc',
        },
        'admin@vec.edu',
        'Admin',
        { settings: { collegeName: 'VEC' }, sections: [] }
      )
    ).rejects.toThrow(/Publishable key/);
  });
});
