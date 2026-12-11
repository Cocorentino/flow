import { describe, expect, it } from 'vitest';
import { validateDeploymentConfig } from '../scripts/deployment-config';

const jwt = (role: string) =>
  [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ role })).toString('base64url'),
    'fictional-signature',
  ].join('.');
const env = (key = 'sb_publishable_fictional-key', url = 'https://fictional.supabase.co') => ({
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_ANON_KEY: key,
});

describe('Préparation de la mise en ligne', () => {
  it('conserve le mode local mais refuse de préparer une version synchronisée sans configuration', () => {
    expect(validateDeploymentConfig({})).toEqual({ mode: 'local' });
    expect(() => validateDeploymentConfig({}, { requireCloud: true })).toThrow('non configurée');
    expect(() => validateDeploymentConfig({ VITE_SUPABASE_URL: 'https://fictional.supabase.co' })).toThrow(
      'incomplète',
    );
    expect(() => validateDeploymentConfig({ VITE_SUPABASE_ANON_KEY: 'sb_publishable_fixture' })).toThrow(
      'incomplète',
    );
  });
  it('accepte les deux formes de clé publique Supabase', () => {
    for (const key of ['sb_publishable_fictional-key', jwt('anon')])
      expect(validateDeploymentConfig(env(key), { requireCloud: true })).toEqual({
        mode: 'cloud',
        origin: 'https://fictional.supabase.co',
      });
  });
  it('bloque les secrets, les sessions et les clés mal formées sans les afficher', () => {
    for (const key of [
      'sb_secret_fictional-secret',
      jwt('service_role'),
      jwt('authenticated'),
      'invalid-key',
      'a.bnVsbA.c',
      'sb_publishable_',
    ]) {
      try {
        validateDeploymentConfig(env(key));
        expect.fail('Une clé non publique a été acceptée');
      } catch (error) {
        expect(String(error)).toContain('Clé refusée');
        expect(String(error)).not.toContain(key);
      }
    }
  });
  it('refuse toute variable publique supplémentaire', () => {
    expect(() => validateDeploymentConfig({ ...env(), VITE_SERVICE_ROLE_KEY: 'fictional-secret' })).toThrow(
      'non prévue',
    );
  });
  it('refuse les URL non sécurisées ou contenant des informations et les espaces accidentels', () => {
    for (const url of [
      'not-a-url',
      'http://fictional.supabase.co',
      'https://user:pass@fictional.supabase.co',
      'https://fictional.supabase.co/rest/v1',
      'https://fictional.supabase.co/?secret=x',
      'https://fictional.supabase.co/#x',
      'https://localhost',
      ' https://fictional.supabase.co',
    ])
      expect(() => validateDeploymentConfig(env(undefined, url))).toThrow();
    expect(() => validateDeploymentConfig(env('sb_publishable_fixture '))).toThrow();
  });
  it('autorise un service local seulement pour le développement', () => {
    const local = env(undefined, 'http://127.0.0.1:54321');
    expect(() => validateDeploymentConfig(local)).toThrow('HTTPS');
    expect(validateDeploymentConfig(local, { allowLoopback: true }).mode).toBe('cloud');
  });
});
