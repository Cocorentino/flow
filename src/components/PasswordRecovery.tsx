import { useState } from 'react';
import { cloud } from '../data/cloud';
import { finishRecovery, sendRecovery, useAuth } from '../data/auth';
import { Field, Form, str } from './ui';

export function RecoveryRequest({ back }: { back?: () => void }) {
  const [sent, setSent] = useState(false);
  return (
    <>
      <h3>Retrouver mon accès</h3>
      <p>Recevez un lien pour choisir un nouveau mot de passe.</p>
      {sent ? (
        <p className="notice" role="status">
          Si un compte correspond à cette adresse, un lien vous sera envoyé. Regardez aussi dans les courriers
          indésirables.
        </p>
      ) : (
        <Form
          submit="Recevoir un lien"
          onSubmit={async (f) => {
            await sendRecovery(str(f, 'email'));
            setSent(true);
          }}
        >
          <Field label="Adresse e-mail">
            <input name="email" type="email" autoComplete="email" required maxLength={254} />
          </Field>
        </Form>
      )}
      {back && (
        <button className="text-button" onClick={back}>
          Revenir à la connexion
        </button>
      )}
    </>
  );
}

export function PasswordRecovery() {
  const { recovery, user } = useAuth();
  const [saved, setSaved] = useState(false),
    [requestNew, setRequestNew] = useState(false);
  return (
    <main className="recovery-page">
      <section className="panel" aria-labelledby="recovery-title">
        <p className="eyebrow">MARIBOR FLOW · MON COMPTE</p>
        <h1 id="recovery-title">{saved ? 'Votre accès est prêt.' : 'Un nouveau départ.'}</h1>
        {saved ? (
          <>
            <p role="status">Votre mot de passe a été modifié.</p>
            <button className="button primary" onClick={finishRecovery}>
              Revenir à mon espace
            </button>
          </>
        ) : requestNew ? (
          <RecoveryRequest />
        ) : recovery === 'checking' ? (
          <p role="status">Vérification de votre lien…</p>
        ) : recovery === 'ready' && user ? (
          <>
            <p>Choisissez un nouveau mot de passe pour {user.email}.</p>
            <Form
              submit="Enregistrer mon nouveau mot de passe"
              onSubmit={async (f) => {
                const password = String(f.get('password') ?? '');
                if (password !== String(f.get('confirm') ?? ''))
                  throw new Error('Les deux mots de passe ne sont pas identiques.');
                if (password.length < 12 || password.length > 128)
                  throw new Error('Choisissez entre 12 et 128 caractères.');
                const { error } = await cloud!.auth.updateUser({ password });
                if (error)
                  throw new Error(
                    'Le mot de passe n’a pas pu être modifié. Le lien a peut-être expiré ; demandez un nouveau lien.',
                  );
                setSaved(true);
              }}
            >
              <Field label="Nouveau mot de passe" hint="Au moins 12 caractères.">
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  autoFocus
                />
              </Field>
              <Field label="Confirmer le mot de passe">
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
              </Field>
            </Form>
            <button className="text-button" onClick={() => setRequestNew(true)}>
              Demander un nouveau lien
            </button>
          </>
        ) : (
          <>
            <p className="notice" role="alert">
              Ce lien n’est plus valide ou a déjà été utilisé.
            </p>
            {cloud ? (
              <RecoveryRequest />
            ) : (
              <p>La connexion au compte doit d’abord être configurée sur cette version de l’application.</p>
            )}
          </>
        )}
        {!saved && recovery !== 'checking' && (
          <button className="text-button" onClick={finishRecovery}>
            Revenir à l’application
          </button>
        )}
      </section>
    </main>
  );
}
