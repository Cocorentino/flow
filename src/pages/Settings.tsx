import { useEffect, useState } from 'react';
import { Download, Upload, Cloud, LockKeyhole, Bell, Smartphone, RefreshCw, LogOut } from 'lucide-react';
import { useFlow } from '../state';
import { cloud, rpc } from '../data/cloud';
import { createBackup, db, importArchive, readRecords, resolveConflict } from '../data/db';
import { exportArchive, parseArchive } from '../domain/logic';
import { PageHeading, Field, Form, Modal, Pill, str } from '../components/ui';
import { RecoveryRequest } from '../components/PasswordRecovery';

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Settings() {
  const { settings, setSettings, user, scope, records, toast, sync, syncStatus, pending, conflicts } =
    useFlow();
  const [mode, setMode] = useState('login'),
    [privateExport, setPrivateExport] = useState(false),
    [incoming, setIncoming] = useState<{ raw: string; count: number } | null>(null),
    [backups, setBackups] = useState<{ id?: number; at: string; json: string }[]>([]),
    [deviceToken, setDeviceToken] = useState(''),
    [devices, setDevices] = useState<{ id: string; name: string; revoked: boolean; expires_at: string }[]>(
      [],
    ),
    [copyLocal, setCopyLocal] = useState(false);
  async function refreshBackups() {
    setBackups(await db.backups.where('scope').equals(scope).toArray());
  }
  async function refreshDevices() {
    if (user)
      try {
        setDevices(await rpc('list_devices'));
      } catch {}
  }
  useEffect(() => {
    void refreshBackups();
    void refreshDevices();
  }, [scope]);
  async function notifications() {
    if (!('Notification' in window)) {
      toast(
        'Les notifications ne sont pas disponibles dans ce navigateur. Sur iPhone, installez d’abord l’application sur l’écran d’accueil.',
      );
      return;
    }
    const permission = await Notification.requestPermission();
    setSettings({ notifications: permission === 'granted' });
    toast(
      permission === 'granted'
        ? 'Rappels activés lorsque l’application reste ouverte.'
        : 'Notifications non autorisées.',
    );
  }
  return (
    <>
      <PageHeading eyebrow="À VOTRE FAÇON" title="Réglages" description="Un espace qui s’adapte à vous." />
      <div className="settings-grid">
        <section className="panel">
          <h2>Ambiance</h2>
          <Field label="Lumière">
            <select
              value={settings.theme}
              onChange={(e) => setSettings({ theme: e.target.value as typeof settings.theme })}
            >
              <option value="system">Comme mon appareil</option>
              <option value="light">Clair</option>
              <option value="dark">Sombre</option>
            </select>
          </Field>
          <Field label="Couleur">
            <select
              value={settings.accent}
              onChange={(e) => setSettings({ accent: e.target.value as typeof settings.accent })}
            >
              <option value="sage">Vert sauge</option>
              <option value="lavender">Lavande</option>
              <option value="clay">Terre douce</option>
            </select>
          </Field>
          <label className="setting-toggle">
            <span>Mode petite énergie</span>
            <input
              type="checkbox"
              checked={settings.gentle}
              onChange={(e) => setSettings({ gentle: e.target.checked })}
            />
          </label>
          <label className="setting-toggle">
            <span>Carnet de bien-être</span>
            <input
              type="checkbox"
              checked={settings.wellbeing}
              onChange={(e) => setSettings({ wellbeing: e.target.checked })}
            />
          </label>
          <label className="setting-toggle">
            <span>Suivi du traitement sur cet appareil</span>
            <input
              type="checkbox"
              checked={settings.health}
              onChange={(e) => setSettings({ health: e.target.checked })}
            />
          </label>
          <small>Désactiver masque le module et conserve vos données.</small>
          {settings.health && (
            <Field
              label="Heure du rappel privé de traitement"
              hint="Notification discrète, uniquement quand l’application est ouverte."
            >
              <input
                type="time"
                value={settings.healthReminder}
                onChange={(e) => setSettings({ healthReminder: e.target.value })}
              />
            </Field>
          )}
        </section>
        <section className="panel">
          <h2>
            <Cloud size={20} /> Compte & synchronisation
          </h2>
          {!cloud ? (
            <>
              <Pill>Mode local actif</Pill>
              <p>
                Vos données sont enregistrées dans ce navigateur. Pour les retrouver sur vos autres appareils,
                configurez le projet Supabase en suivant le guide d’installation fourni.
              </p>
              <p className="small-text muted">Aucun compte cloud n’a été créé automatiquement.</p>
            </>
          ) : user ? (
            <>
              <p>{user.email}</p>
              <Pill>{syncStatus}</Pill>
              <p>{pending} modification(s) en attente.</p>
              <div className="button-row">
                <button className="button" onClick={() => void sync()}>
                  <RefreshCw size={16} />
                  Synchroniser
                </button>
                <button
                  className="button"
                  onClick={() =>
                    void cloud!.auth.signOut().then(({ error }) => {
                      if (error) toast(error.message);
                    })
                  }
                >
                  <LogOut size={16} />
                  Déconnexion
                </button>
              </div>
              <button className="text-button" onClick={() => setCopyLocal(true)}>
                Copier les données du mode local vers ce compte
              </button>
              <small>
                Les comptes disposent d’espaces séparés sur cet appareil. La déconnexion ne supprime pas leur
                copie hors ligne.
              </small>
            </>
          ) : mode === 'recover' ? (
            <RecoveryRequest back={() => setMode('login')} />
          ) : (
            <>
              <div className="tabs">
                <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
                  Connexion
                </button>
                <button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>
                  Créer un compte
                </button>
              </div>
              <Form
                submit={mode === 'login' ? 'Me connecter' : 'Créer mon compte'}
                onSubmit={async (f) => {
                  const args = { email: str(f, 'email'), password: String(f.get('password') ?? '') };
                  const { error } =
                    mode === 'login'
                      ? await cloud!.auth.signInWithPassword(args)
                      : await cloud!.auth.signUp(args);
                  if (error) throw error;
                  if (mode === 'signup')
                    toast('Consultez votre e-mail pour confirmer le compte, si la confirmation est activée.');
                }}
              >
                <Field label="Adresse e-mail">
                  <input name="email" type="email" autoComplete="email" required />
                </Field>
                <Field label="Mot de passe">
                  <input
                    name="password"
                    type="password"
                    minLength={12}
                    maxLength={128}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                  />
                </Field>
              </Form>
              <button className="text-button" onClick={() => setMode('recover')}>
                Mot de passe oublié ?
              </button>
            </>
          )}
        </section>
        <section className="panel">
          <h2>
            <Bell size={20} /> Rappels doux
          </h2>
          <p>
            Les horaires se règlent dans chaque habitude ou tâche. Les rappels fonctionnent quand
            l’application est ouverte et active.
          </p>
          <p className="notice small-text">
            L’envoi de notifications quand l’application est fermée n’est pas encore disponible. Pour un
            rappel important, utilisez aussi l’alarme de votre téléphone.
          </p>
          <button
            className="button"
            onClick={() =>
              settings.notifications ? setSettings({ notifications: false }) : void notifications()
            }
          >
            {settings.notifications ? 'Désactiver les rappels' : 'Autoriser les notifications'}
          </button>
        </section>
        <section className="panel">
          <h2>
            <LockKeyhole size={20} /> Mes données
          </h2>
          <p>
            Gardez une copie sur votre ordinateur. Le fichier JSON n’est pas chiffré ; rangez-le dans un
            emplacement privé.
          </p>
          <label className="inline-check">
            <input
              type="checkbox"
              checked={privateExport}
              onChange={(e) => setPrivateExport(e.target.checked)}
            />
            Inclure le bien-être et le suivi du traitement
          </label>
          <div className="button-row">
            <button
              className="button"
              onClick={() => download('Flow-sauvegarde.json', exportArchive(records, privateExport))}
            >
              <Download size={16} />
              Exporter
            </button>
            <label className="button file-button">
              <Upload size={16} />
              Importer
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    if (file.size > 10_000_000) throw new Error('10 Mo maximum.');
                    const raw = await file.text();
                    const parsed = parseArchive(raw);
                    setIncoming({ raw, count: parsed.records.length });
                  } catch {
                    toast('Sauvegarde invalide. Aucun élément modifié.');
                  }
                }}
              />
            </label>
          </div>
          <button
            className="text-button"
            onClick={async () => {
              await createBackup(scope);
              await refreshBackups();
              toast('Copie locale conservée.');
            }}
          >
            Créer une copie locale
          </button>
          <p className="small-text muted">
            Cinq copies locales sont conservées. Elles ne remplacent pas un export : effacer les données du
            navigateur les efface aussi.
          </p>
          {backups
            .slice()
            .reverse()
            .map((b) => (
              <button
                className="backup-row"
                key={b.id}
                onClick={() => download(`Flow-${b.at.slice(0, 10)}.json`, b.json)}
              >
                <Download size={15} />
                Copie du {new Date(b.at).toLocaleString('fr-FR')}
              </button>
            ))}
        </section>
        <section className="panel">
          <h2>
            <Smartphone size={20} /> Installer Flow
          </h2>
          <p>
            <strong>iPhone / iPad :</strong> ouvrez l’adresse HTTPS dans Safari, puis Partager → Sur l’écran
            d’accueil.
          </p>
          <p>
            <strong>Windows :</strong> dans Edge ou Chrome, utilisez l’icône d’installation près de la barre
            d’adresse.
          </p>
          <p className="small-text muted">
            Après une première ouverture en ligne, les écrans et vos données restent disponibles hors
            connexion. Le mode privé et le manque d’espace peuvent limiter la conservation.
          </p>
          <button
            className="button"
            onClick={() =>
              void navigator.storage
                ?.persist()
                .then((ok) =>
                  toast(
                    ok
                      ? 'Stockage persistant accordé.'
                      : 'Le navigateur gère la conservation automatiquement. Exportez régulièrement.',
                  ),
                )
            }
          >
            Demander la conservation locale
          </button>
        </section>
        <section className="panel">
          <h2>Mon écran de bureau</h2>
          <p>
            L’écran STM32 dispose d’un accès distinct, limité et révocable. Il n’accède ni à l’humeur ni au
            traitement.
          </p>
          {!user ? (
            <Pill>Connexion cloud nécessaire</Pill>
          ) : (
            <>
              <button
                className="button"
                onClick={async () => {
                  try {
                    const r = await rpc<{ token: string }>('issue_device', { p_name: 'Écran du bureau' });
                    setDeviceToken(r.token);
                    await refreshDevices();
                  } catch (e) {
                    toast((e as Error).message);
                  }
                }}
              >
                Créer un accès pour le STM32
              </button>
              {devices.map((d) => (
                <div className="device-row" key={d.id}>
                  <span>
                    {d.name}
                    <small>{d.revoked ? 'Révoqué' : `Expire le ${d.expires_at.slice(0, 10)}`}</small>
                  </span>
                  <button
                    className="text-button"
                    disabled={d.revoked}
                    onClick={async () => {
                      await rpc('revoke_device', { p_id: d.id });
                      await refreshDevices();
                    }}
                  >
                    Révoquer
                  </button>
                </div>
              ))}
            </>
          )}
          <a
            className="text-button"
            href={`${import.meta.env.BASE_URL}?device-preview=1`}
            target="_blank"
            rel="noreferrer"
          >
            Ouvrir l’aperçu tactile 480 × 272 ↗
          </a>
        </section>
      </div>
      {conflicts.length > 0 && (
        <section className="panel">
          <h2>Deux versions à départager</h2>
          <p>Vos deux versions sont conservées. Choisissez celle à garder pour chaque élément.</p>
          {conflicts.map((c) => (
            <div className="conflict" key={c.id}>
              <strong>
                {c.local.kind} · {c.id}
              </strong>
              <div className="form-grid">
                <div>
                  <h3>Sur cet appareil</h3>
                  <pre>{JSON.stringify(c.local.data, null, 2)}</pre>
                  <button className="button" onClick={() => void resolveConflict(scope, c.id, 'local')}>
                    Garder cette version
                  </button>
                </div>
                <div>
                  <h3>Dans le cloud</h3>
                  <pre>{JSON.stringify(c.remote?.data ?? 'Supprimé', null, 2)}</pre>
                  <button className="button" onClick={() => void resolveConflict(scope, c.id, 'remote')}>
                    Garder le cloud
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}
      {incoming && (
        <Modal title="Importer cette sauvegarde ?" onClose={() => setIncoming(null)}>
          <p>
            {incoming.count} éléments valides. Les éléments avec le même identifiant seront remplacés. Une
            copie complète de vos données actuelles sera conservée avant l’import.
          </p>
          <button
            className="button primary"
            onClick={async () => {
              try {
                await importArchive(scope, incoming.raw);
                setIncoming(null);
                await refreshBackups();
                toast('Import terminé.');
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          >
            Sauvegarder puis importer
          </button>
        </Modal>
      )}
      {copyLocal && (
        <Modal title="Copier les données locales ?" onClose={() => setCopyLocal(false)}>
          <p>
            Routines, repas, tâches et carnet seront copiés vers ce compte et synchronisés. Le traitement
            restera sur cet appareil. Les identifiants identiques seront remplacés après sauvegarde.
          </p>
          <button
            className="button primary"
            onClick={async () => {
              try {
                const local = await readRecords('local');
                await importArchive(
                  scope,
                  exportArchive(
                    local.filter((r) => r.kind !== 'health'),
                    true,
                  ),
                );
                setCopyLocal(false);
                toast('Copie effectuée. Synchronisation en attente.');
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          >
            Copier vers ce compte
          </button>
        </Modal>
      )}
      {deviceToken && (
        <Modal title="Accès de votre écran" onClose={() => setDeviceToken('')}>
          <p>
            Ce jeton est affiché une seule fois. Copiez-le dans la configuration privée de la carte, puis
            fermez cette fenêtre. Il expire dans 90 jours et peut être révoqué.
          </p>
          <textarea aria-label="Jeton de l’écran" readOnly value={deviceToken} rows={3} />
          <button
            className="button"
            onClick={() => void navigator.clipboard.writeText(deviceToken).then(() => toast('Jeton copié.'))}
          >
            Copier
          </button>
        </Modal>
      )}
    </>
  );
}
