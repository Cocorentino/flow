import { useCallback, useEffect, useState } from 'react';
import { HeartHandshake, LockKeyhole, Plus, RefreshCw, Check, Mail } from 'lucide-react';
import { useFlow } from '../state';
import { rpc } from '../data/cloud';
import {
  makeRecord,
  ofKind,
  payloads,
  shareLabels,
  sharePermissions,
  type FlowRecord,
  type Payload,
  type SharePermission,
} from '../domain/model';
import { Empty, Field, Form, Modal, PageHeading, Pill, str, num } from '../components/ui';
import { RecipeEditor, RecipeForm } from './Meals';
import { weekStart } from '../domain/dates';
import { db } from '../data/db';
interface Grant {
  id: string;
  owner_id: string;
  member_id: string | null;
  label: string;
  permissions: SharePermission[];
  revoked: boolean;
  expires_at: string;
}
interface FamilyItem {
  id: string;
  owner_id: string;
  author_id: string;
  permission: SharePermission;
  body: {
    title: string;
    note: string;
    quantity?: number;
    unit?: 'g' | 'ml' | 'pièce';
    checked?: boolean;
    recipe?: Payload<'recipe'>;
  };
  status: 'pending' | 'read' | 'accepted' | 'rejected';
  created_at: string;
}
export function Family() {
  const { user, save, scope, records, date, toast, online } = useFlow();
  const [view, setView] = useState<'owner' | 'guest'>('owner'),
    [grants, setGrants] = useState<Grant[]>([]),
    [items, setItems] = useState<FamilyItem[]>([]),
    [selected, setSelected] = useState(''),
    [invite, setInvite] = useState(false),
    [token, setToken] = useState(''),
    [compose, setCompose] = useState(false),
    [permission, setPermission] = useState<SharePermission>('messages'),
    [error, setError] = useState(''),
    [editGrant, setEditGrant] = useState<Grant | null>(null),
    [acceptRecipe, setAcceptRecipe] = useState<FamilyItem | null>(null),
    [acceptMeal, setAcceptMeal] = useState<FamilyItem | null>(null);
  const mine = grants.filter((g) => g.owner_id === user?.id),
    joined = grants.filter((g) => g.member_id === user?.id && !g.revoked);
  const target =
    view === 'owner'
      ? user?.id
      : (joined.find((g) => g.owner_id === selected)?.owner_id ?? joined[0]?.owner_id);
  const allowed =
    view === 'owner' ? [...sharePermissions] : (joined.find((g) => g.owner_id === target)?.permissions ?? []);
  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const [g, i] = await Promise.all([
        rpc<Grant[]>('list_family_grants'),
        rpc<FamilyItem[]>('list_family_items'),
      ]);
      setGrants(g);
      setItems(i);
      setError('');
    } catch {
      setError('Espace famille indisponible. Vérifiez la connexion et la configuration cloud.');
    }
  }, [user]);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 30000);
    return () => clearInterval(t);
  }, [refresh]);
  async function saveSuggestion(record: FlowRecord) {
    // A previous attempt may have saved locally before its status request failed.
    // Never overwrite an accepted item (including an intentional deletion) on retry.
    if (!(await db.records.get([scope, record.id]))) await save(record);
  }
  async function accept(item: FamilyItem, record: FlowRecord) {
    await saveSuggestion(record);
    await rpc('set_family_status', { p_id: item.id, p_status: 'accepted' });
    await refresh();
    toast('Ajouté à votre espace.');
  }
  async function handleItem(item: FamilyItem, status: FamilyItem['status']) {
    try {
      if (status === 'accepted') {
        if (item.permission === 'tasks')
          await saveSuggestion(
            makeRecord(
              'task',
              {
                title: item.body.title,
                category: 'Personnel',
                priority: 'Douce',
                due: '',
                repeat: 'none',
                reminder: '',
                doneDates: [],
                subtasks: [],
                created: date,
              },
              `family:${item.id}`,
            ),
          );
        if (item.permission === 'shopping')
          await saveSuggestion(
            makeRecord(
              'shopping',
              {
                name: item.body.title,
                quantity: item.body.quantity ?? 1,
                unit: item.body.unit ?? 'pièce',
                category: 'Épicerie',
                checked: false,
                boughtAt: '',
                sources: [],
                week: '',
              },
              `family:${item.id}`,
            ),
          );
      }
      await rpc('set_family_status', { p_id: item.id, p_status: status });
      await refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow={view === 'guest' ? 'UN LIEN, TOUT SIMPLEMENT' : 'PROCHE, À LA BONNE DISTANCE'}
        title={view === 'guest' ? 'L’espace famille' : 'Mon cercle de confiance'}
        description={
          view === 'guest'
            ? 'Des idées et des encouragements, à votre manière.'
            : 'Partagez seulement ce que vous choisissez.'
        }
      >
        <Pill>
          <HeartHandshake size={16} />
          Ensemble, sans pression
        </Pill>
      </PageHeading>
      <div className="tabs">
        <button className={view === 'owner' ? 'active' : ''} onClick={() => setView('owner')}>
          Mes partages
        </button>
        <button className={view === 'guest' ? 'active' : ''} onClick={() => setView('guest')}>
          Je suis un proche
        </button>
      </div>
      <div className="family-banner">
        <HeartHandshake size={40} />
        <div>
          <h2>Un coup de pouce, pas un regard sur tout.</h2>
          <p>
            Les routines, le carnet et le traitement restent privés. Seuls les éléments partagés ici sont
            visibles.
          </p>
        </div>
        <LockKeyhole size={22} />
      </div>
      {!user ? (
        <section className="panel">
          <Empty title="Deux comptes, chacun son espace.">
            Connectez votre compte dans Réglages pour inviter un proche ou accepter une invitation. Aucune
            donnée n’est partagée en mode local.
          </Empty>
        </section>
      ) : (
        <>
          {!online && (
            <p className="notice">
              L’espace famille nécessite une connexion. Vos données personnelles restent utilisables hors
              ligne.
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {view === 'owner' ? (
            <section className="panel">
              <div className="section-title">
                <h2>Les personnes invitées</h2>
                <button className="button" onClick={() => setInvite(true)}>
                  <Plus size={16} />
                  Inviter un proche
                </button>
              </div>
              {mine.map((g) => (
                <div className="grant-row" key={g.id}>
                  <div>
                    <strong>{g.label}</strong>
                    <small>
                      {g.revoked
                        ? 'Accès révoqué'
                        : g.member_id
                          ? 'Compte connecté'
                          : 'Invitation en attente · 7 jours'}
                    </small>
                    <div className="permission-tags">
                      {g.permissions.map((p) => (
                        <Pill key={p}>{shareLabels[p]}</Pill>
                      ))}
                    </div>
                  </div>
                  <div className="button-row">
                    <button className="text-button" disabled={g.revoked} onClick={() => setEditGrant(g)}>
                      Permissions
                    </button>
                    <button
                      className="text-button"
                      disabled={g.revoked}
                      onClick={async () => {
                        try {
                          await rpc('update_family_grant', {
                            p_id: g.id,
                            p_permissions: [],
                            p_revoked: true,
                          });
                          await refresh();
                        } catch (e) {
                          toast((e as Error).message);
                        }
                      }}
                    >
                      Révoquer
                    </button>
                  </div>
                </div>
              ))}
              {!mine.length && <p className="muted">Personne n’a accès à votre espace.</p>}
            </section>
          ) : (
            <section className="panel">
              <h2>Rejoindre un espace</h2>
              <Form
                submit="Accepter l’invitation"
                onSubmit={async (f) => {
                  await rpc('accept_family_invite', { p_token: str(f, 'token') });
                  await refresh();
                  toast('Invitation acceptée. Les permissions choisies par votre proche s’appliquent.');
                }}
              >
                <Field label="Code d’invitation reçu en privé">
                  <input name="token" required maxLength={200} />
                </Field>
              </Form>
              {joined.length > 0 && (
                <Field label="Espace partagé">
                  <select value={target} onChange={(e) => setSelected(e.target.value)}>
                    {joined.map((g) => (
                      <option key={g.id} value={g.owner_id}>
                        Espace {g.label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </section>
          )}
          {target && (
            <section className="panel">
              <div className="section-title">
                <h2>{view === 'guest' ? 'Le fil partagé' : 'Idées & encouragements'}</h2>
                <div className="button-row">
                  <button
                    className="icon-button"
                    aria-label="Actualiser la famille"
                    onClick={() => void refresh()}
                  >
                    <RefreshCw size={17} />
                  </button>
                  <button
                    className="button primary"
                    disabled={!allowed.some((p) => view === 'owner' || p !== 'progress')}
                    onClick={() => {
                      setPermission(allowed.find((p) => p !== 'progress') ?? allowed[0]);
                      setCompose(true);
                    }}
                  >
                    <Plus size={17} />
                    {view === 'guest' ? 'Proposer' : 'Partager'}
                  </button>
                </div>
              </div>
              {items
                .filter((i) => i.owner_id === target)
                .map((item) => (
                  <article className="family-item" key={item.id}>
                    <div className="meta-row">
                      <Pill>{shareLabels[item.permission]}</Pill>
                      <small>
                        {item.author_id === user.id ? 'Vous' : 'Votre proche'} ·{' '}
                        {new Date(item.created_at).toLocaleDateString('fr-FR')}
                      </small>
                    </div>
                    <h3>{item.body.title}</h3>
                    {item.body.note && <p>{item.body.note}</p>}
                    {item.body.recipe && (
                      <details>
                        <summary>Voir les ingrédients et les étapes</summary>
                        <p>
                          {item.body.recipe.minutes} min · {item.body.recipe.method} · Pour une personne
                        </p>
                        <ul>
                          {item.body.recipe.ingredients.map((i, n) => (
                            <li key={n}>
                              {i.name} · {i.quantity} {i.unit}
                            </li>
                          ))}
                        </ul>
                        <ol>
                          {item.body.recipe.steps.map((step, n) => (
                            <li key={n}>{step}</li>
                          ))}
                        </ol>
                      </details>
                    )}
                    {item.permission === 'shopping' && (
                      <p>
                        {item.body.quantity} {item.body.unit} · {item.body.checked ? 'Acheté' : 'À acheter'}{' '}
                        <button
                          className="text-button"
                          onClick={async () => {
                            try {
                              await rpc('toggle_family_shopping', {
                                p_id: item.id,
                                p_checked: !item.body.checked,
                              });
                              await refresh();
                            } catch (e) {
                              toast((e as Error).message);
                            }
                          }}
                        >
                          {item.body.checked ? 'Décocher' : 'Marquer acheté'}
                        </button>
                      </p>
                    )}
                    <div className="button-row">
                      {view === 'owner' && ['pending', 'read'].includes(item.status) ? (
                        <>
                          {['tasks', 'shopping'].includes(item.permission) && (
                            <button
                              className="button small"
                              onClick={() => void handleItem(item, 'accepted')}
                            >
                              <Check size={14} />
                              Ajouter à mon espace
                            </button>
                          )}
                          {item.permission === 'recipes' && (
                            <button className="button small" onClick={() => setAcceptRecipe(item)}>
                              Relire et garder la recette
                            </button>
                          )}
                          {item.permission === 'meals' && (
                            <button className="button small" onClick={() => setAcceptMeal(item)}>
                              Ajouter au menu
                            </button>
                          )}
                          <button
                            className="text-button"
                            disabled={item.status === 'read'}
                            onClick={() => void handleItem(item, 'read')}
                          >
                            Marquer lu
                          </button>
                          <button className="text-button" onClick={() => void handleItem(item, 'rejected')}>
                            Décliner
                          </button>
                        </>
                      ) : (
                        <Pill>
                          {
                            {
                              pending: 'Proposition en attente',
                              read: 'Lu',
                              accepted: 'Ajouté à l’espace personnel',
                              rejected: 'Décliné avec douceur',
                            }[item.status]
                          }
                        </Pill>
                      )}
                    </div>
                  </article>
                ))}
              {!items.some((i) => i.owner_id === target) && (
                <Empty title="Le début d’une petite conversation.">
                  Une idée de repas, un mot gentil… à vous de choisir.
                </Empty>
              )}
            </section>
          )}
        </>
      )}
      {(invite || editGrant) && (
        <Modal
          title={editGrant ? 'Choisir les permissions' : 'Inviter une personne de confiance'}
          onClose={() => {
            setInvite(false);
            setEditGrant(null);
          }}
        >
          <Form
            submit={editGrant ? 'Appliquer' : 'Créer une invitation privée'}
            onSubmit={async (f) => {
              const permissions = f.getAll('permissions').map(String);
              if (!permissions.length) throw new Error('Choisissez au moins une permission.');
              if (editGrant)
                await rpc('update_family_grant', {
                  p_id: editGrant.id,
                  p_permissions: permissions,
                  p_revoked: false,
                });
              else {
                const r = await rpc<{ token: string }>('issue_family_invite', {
                  p_label: str(f, 'label'),
                  p_permissions: permissions,
                });
                setToken(r.token);
              }
              setInvite(false);
              setEditGrant(null);
              await refresh();
            }}
          >
            {!editGrant && (
              <Field label="Nom du proche">
                <input name="label" placeholder="Ex. Maman" maxLength={80} required />
              </Field>
            )}
            <fieldset>
              <legend>Ce que cette personne pourra faire</legend>
              {sharePermissions.map((p) => (
                <label className="setting-toggle" key={p}>
                  <span>{shareLabels[p]}</span>
                  <input
                    type="checkbox"
                    name="permissions"
                    value={p}
                    defaultChecked={editGrant?.permissions.includes(p) ?? p === 'messages'}
                  />
                </label>
              ))}
            </fieldset>
            <p className="small-text muted">
              « Voir un bilan » donne accès uniquement aux bilans que vous écrivez et partagez ici.
            </p>
          </Form>
        </Modal>
      )}
      {token && (
        <Modal title="Votre invitation est prête" onClose={() => setToken('')}>
          <p>
            Transmettez ce code en privé à la personne choisie. Il est utilisable une seule fois pendant 7
            jours, avec son propre compte.
          </p>
          <textarea readOnly aria-label="Code d’invitation" value={token} rows={3} />
          <button
            className="button"
            onClick={() => void navigator.clipboard.writeText(token).then(() => toast('Code copié.'))}
          >
            Copier le code
          </button>
          <p className="small-text muted">Aucun message n’a été envoyé automatiquement.</p>
        </Modal>
      )}
      {compose && (
        <Modal
          title={view === 'guest' ? 'Un petit coup de pouce' : 'Partager un élément choisi'}
          onClose={() => setCompose(false)}
        >
          <Field label="Type">
            <select value={permission} onChange={(e) => setPermission(e.target.value as SharePermission)}>
              {allowed
                .filter((p) => view === 'owner' || p !== 'progress')
                .map((p) => (
                  <option key={p} value={p}>
                    {shareLabels[p]}
                  </option>
                ))}
            </select>
          </Field>
          {permission === 'recipes' ? (
            <RecipeForm
              submit="Partager dans cet espace"
              onSave={async (data) => {
                const recipe = payloads.recipe.parse(data);
                await rpc('add_family_item', {
                  p_owner: target,
                  p_permission: 'recipes',
                  p_body: { title: recipe.title, note: '', recipe },
                });
                setCompose(false);
                await refresh();
              }}
            />
          ) : (
            <Form
              submit="Partager dans cet espace"
              onSubmit={async (f) => {
                await rpc('add_family_item', {
                  p_owner: target,
                  p_permission: permission,
                  p_body: {
                    title: str(f, 'title'),
                    note: str(f, 'note'),
                    ...(permission === 'shopping'
                      ? { quantity: num(f, 'quantity'), unit: str(f, 'unit'), checked: false }
                      : {}),
                  },
                });
                setCompose(false);
                await refresh();
              }}
            >
              <Field label={permission === 'shopping' ? 'Produit' : 'Titre'}>
                <input name="title" maxLength={160} required />
              </Field>
              {permission === 'shopping' && (
                <div className="form-grid">
                  <Field label="Quantité">
                    <input
                      name="quantity"
                      type="number"
                      min="0.01"
                      max="100000"
                      step="0.01"
                      defaultValue={1}
                    />
                  </Field>
                  <Field label="Unité">
                    <select name="unit">
                      <option>pièce</option>
                      <option>g</option>
                      <option>ml</option>
                    </select>
                  </Field>
                </div>
              )}
              <Field label="Un mot en plus (facultatif)">
                <textarea name="note" maxLength={4000} rows={4} />
              </Field>
              <p className="small-text muted">
                <Mail size={13} /> Visible aux proches ayant la permission correspondante.
              </p>
            </Form>
          )}
        </Modal>
      )}
      {acceptRecipe && (
        <RecipeEditor
          initial={
            acceptRecipe.body.recipe ?? {
              title: acceptRecipe.body.title,
              steps: acceptRecipe.body.note.match(/[\s\S]{1,800}/g) ?? [],
            }
          }
          close={() => setAcceptRecipe(null)}
          onSave={async (data) => {
            await accept(acceptRecipe, makeRecord('recipe', data, `family:${acceptRecipe.id}`));
          }}
        />
      )}
      {acceptMeal && (
        <Modal title="Une idée pour mon menu" onClose={() => setAcceptMeal(null)}>
          {acceptMeal.body.note && <p>{acceptMeal.body.note}</p>}
          <Form
            submit="Ajouter à mon menu"
            onSubmit={async (f) => {
              const recipeId = str(f, 'recipeId');
              await accept(
                acceptMeal,
                makeRecord(
                  'meal',
                  {
                    title: str(f, 'title'),
                    recipeId,
                    week: weekStart(str(f, 'week')),
                    date: '',
                    status: 'planned',
                  },
                  `family:${acceptMeal.id}`,
                ),
              );
              setAcceptMeal(null);
            }}
          >
            <Field label="Nom du repas">
              <input name="title" defaultValue={acceptMeal.body.title} required maxLength={160} />
            </Field>
            <Field label="Semaine contenant le">
              <input name="week" type="date" defaultValue={date} required />
            </Field>
            <Field
              label="Recette de mon carnet (facultatif)"
              hint="Sans recette associée, aucun ingrédient n’est ajouté automatiquement aux courses."
            >
              <select name="recipeId">
                <option value="">Une idée libre</option>
                {ofKind(records, 'recipe').map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.data.title}
                  </option>
                ))}
              </select>
            </Field>
          </Form>
        </Modal>
      )}
    </>
  );
}
