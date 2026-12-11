import { useState } from 'react';
import {
  Plus,
  Heart,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Check,
  Utensils,
  Search,
  Pencil,
  X,
} from 'lucide-react';
import { useFlow } from '../state';
import { type FlowRecord, type Ingredient, type Payload, makeRecord, ofKind } from '../domain/model';
import { recipeMatch } from '../domain/logic';
import { addDays, dateLabel, weekStart } from '../domain/dates';
import {
  DeleteButton,
  Empty,
  Field,
  Form,
  Modal,
  PageHeading,
  Pill,
  SectionTitle,
  num,
  str,
} from '../components/ui';

export function RecipeForm({
  initial: r,
  onSave,
  submit = 'Enregistrer',
}: {
  initial?: Partial<Payload<'recipe'>>;
  onSave: (data: Payload<'recipe'>) => Promise<void>;
  submit?: string;
}) {
  const [ingredients, setIngredients] = useState<Ingredient[]>(
    r?.ingredients ?? [{ name: '', quantity: 1, unit: 'pièce', category: 'Frais' }],
  );
  function change(index: number, patch: Partial<Ingredient>) {
    setIngredients((old) => old.map((x, i) => (i === index ? { ...x, ...patch } : x)));
  }
  return (
    <Form
      submit={submit}
      onSubmit={async (f) => {
        const data: Payload<'recipe'> = {
          title: str(f, 'title'),
          minutes: num(f, 'minutes'),
          method: str(f, 'method') as Payload<'recipe'>['method'],
          ingredients,
          steps: str(f, 'steps').split('\n').filter(Boolean),
          favorite: r?.favorite ?? false,
          cost: str(f, 'cost') as '€' | '€€',
          color: r?.color ?? 'sage',
        };
        await onSave(data);
      }}
    >
      <Field label="Nom de la recette">
        <input name="title" required maxLength={160} defaultValue={r?.title} autoFocus />
      </Field>
      <div className="form-grid">
        <Field label="Temps total (minutes)">
          <input name="minutes" type="number" min="1" max="240" defaultValue={r?.minutes ?? 15} required />
        </Field>
        <Field label="Cuisson">
          <select name="method" defaultValue={r?.method}>
            {['Air fryer', 'Poêle', 'Casserole', 'Sans cuisson'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Budget indicatif">
        <select name="cost" defaultValue={r?.cost ?? '€'}>
          <option>€</option>
          <option>€€</option>
        </select>
      </Field>
      <fieldset>
        <legend>Ingrédients pour une personne</legend>
        {ingredients.map((item, i) => (
          <div className="ingredient-editor" key={i}>
            <input
              aria-label={`Ingrédient ${i + 1}`}
              placeholder="Ingrédient"
              required
              maxLength={160}
              value={item.name}
              onChange={(e) => change(i, { name: e.target.value })}
            />
            <input
              aria-label={`Quantité ${i + 1}`}
              type="number"
              min="0.01"
              max="100000"
              step="0.01"
              required
              value={item.quantity}
              onChange={(e) => change(i, { quantity: Number(e.target.value) })}
            />
            <select
              aria-label={`Unité ${i + 1}`}
              value={item.unit}
              onChange={(e) => change(i, { unit: e.target.value as Ingredient['unit'] })}
            >
              {['g', 'ml', 'pièce'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label={`Catégorie ${i + 1}`}
              value={item.category}
              onChange={(e) => change(i, { category: e.target.value as Ingredient['category'] })}
            >
              {['Frais', 'Épicerie', 'Surgelés', 'Maison'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              className="icon-button"
              disabled={ingredients.length === 1}
              aria-label={`Retirer l’ingrédient ${i + 1}`}
              onClick={() => setIngredients((x) => x.filter((_, j) => j !== i))}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-button"
          disabled={ingredients.length >= 40}
          onClick={() =>
            setIngredients((x) => [...x, { name: '', quantity: 1, unit: 'pièce', category: 'Frais' }])
          }
        >
          <Plus size={16} />
          Un ingrédient
        </button>
      </fieldset>
      <Field label="Étapes simples" hint="Une étape par ligne.">
        <textarea name="steps" defaultValue={r?.steps?.join('\n')} rows={5} required maxLength={15000} />
      </Field>
    </Form>
  );
}
export function RecipeEditor({
  recipe,
  initial,
  close,
  onSave,
}: {
  recipe?: FlowRecord<'recipe'>;
  initial?: Partial<Payload<'recipe'>>;
  close: () => void;
  onSave?: (data: Payload<'recipe'>) => Promise<void>;
}) {
  const { save } = useFlow();
  return (
    <Modal title={recipe ? 'Ma recette, à ma façon' : 'Une recette à garder'} onClose={close} wide>
      <RecipeForm
        initial={recipe?.data ?? initial}
        onSave={async (data) => {
          if (onSave) await onSave(data);
          else await save(recipe ? { ...recipe, data } : makeRecord('recipe', data));
          close();
        }}
      />
    </Modal>
  );
}
export function Meals() {
  const { records, save, remove, toast, date } = useFlow();
  const [week, setWeek] = useState(weekStart(date)),
    [filter, setFilter] = useState('all'),
    [query, setQuery] = useState(''),
    [detail, setDetail] = useState<string | null>(null),
    [edit, setEdit] = useState<FlowRecord<'recipe'> | 'new' | null>(null);
  const recipes = ofKind(records, 'recipe');
  const recipe = recipes.find((r) => r.id === detail);
  const meals = ofKind(records, 'meal').filter((m) => m.data.week === week);
  const planned = meals.filter((m) => m.data.status === 'planned');
  const shown = recipes
    .filter(
      (r) =>
        r.data.title.toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')) &&
        (filter === 'favorites'
          ? r.data.favorite
          : filter === 'air'
            ? r.data.method === 'Air fryer'
            : filter === 'stock'
              ? recipeMatch(r, records) > 0
              : true),
    )
    .sort((a, b) => (filter === 'stock' ? recipeMatch(b, records) - recipeMatch(a, records) : 0));
  async function plan(r: FlowRecord<'recipe'>) {
    await save(
      makeRecord('meal', { recipeId: r.id, title: r.data.title, week, status: 'planned', date: '' }),
    );
    toast('Repas ajouté. Vous choisirez le jour selon votre envie.');
  }
  return (
    <>
      <PageHeading
        eyebrow="BIEN MANGER, SIMPLEMENT"
        title="Qu’est-ce qu’on mange ?"
        description="Des idées faciles, et la liberté de changer d’avis."
      >
        <button className="button primary" onClick={() => setEdit('new')}>
          <Plus size={18} />
          Ma recette
        </button>
      </PageHeading>
      <section className="panel meal-plan">
        <SectionTitle title="Mon menu flexible">
          <div className="date-nav">
            <button
              aria-label="Semaine précédente"
              className="icon-button"
              onClick={() => setWeek(addDays(week, -7))}
            >
              <ChevronLeft size={18} />
            </button>
            <span>{dateLabel(week, { day: 'numeric', month: 'short' })}</span>
            <button
              aria-label="Semaine suivante"
              className="icon-button"
              onClick={() => setWeek(addDays(week, 7))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </SectionTitle>
        <p className="muted">
          Visez 4 à 5 repas maison. Aucun jour imposé. <Pill>{planned.length} prévu(s)</Pill>
        </p>
        <div className="plan-list">
          {meals.map((m) => (
            <div className={`plan-item ${m.data.status}`} key={m.id}>
              <span>{m.data.status === 'outside' ? '↗' : m.data.status === 'eaten' ? '✓' : '◌'}</span>
              <div>
                <strong>{m.data.title}</strong>
                <small>
                  {m.data.status === 'planned'
                    ? 'Quand vous voulez'
                    : m.data.status === 'outside'
                      ? `Sortie · ${m.data.date}`
                      : `Cuisiné · ${m.data.date}`}
                </small>
              </div>
              {m.data.status === 'planned' ? (
                <button
                  className="button small"
                  onClick={() =>
                    void save({ ...m, data: { ...m.data, status: 'eaten', date } }).catch(() => {})
                  }
                >
                  <Check size={14} />
                  Cuisiné
                </button>
              ) : (
                <button
                  className="text-button"
                  onClick={() =>
                    void save({ ...m, data: { ...m.data, status: 'planned', date: '' } }).catch(() => {})
                  }
                  disabled={m.data.status === 'outside'}
                >
                  {m.data.status === 'eaten' ? 'Annuler' : ''}
                </button>
              )}
              <DeleteButton name={m.data.title} onDelete={() => remove(m)} />
            </div>
          ))}
          {!meals.length && (
            <div className="plan-placeholder">
              <Utensils size={24} />
              <span>
                Ajoutez quelques recettes ci-dessous.
                <br />
                Le reste de la semaine reste ouvert.
              </span>
            </div>
          )}
        </div>
        <button
          className="text-button"
          onClick={() =>
            void save(
              makeRecord('meal', {
                recipeId: '',
                title: 'Repas à l’extérieur',
                week,
                status: 'outside',
                date,
              }),
            ).catch(() => {})
          }
        >
          <Plus size={16} />
          J’ai mangé dehors
        </button>
      </section>
      <SectionTitle title="Le carnet de recettes">
        <Pill>Pour une personne</Pill>
      </SectionTitle>
      <div className="filter-bar">
        <div className="tabs">
          {[
            ['all', 'Tout'],
            ['favorites', 'Favoris'],
            ['air', 'Air fryer'],
            ['stock', 'Mon placard'],
          ].map(([v, l]) => (
            <button key={v} className={filter === v ? 'active' : ''} onClick={() => setFilter(v)}>
              {l}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Rechercher une recette"
            placeholder="Une envie ?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="recipe-grid">
        {shown.map((r) => (
          <article key={r.id} className="recipe-card">
            <div className={`recipe-visual ${r.data.color}`}>
              <span aria-hidden="true">
                {r.data.title.includes('Wrap')
                  ? '🌯'
                  : r.data.title.includes('Riz')
                    ? '🍚'
                    : r.data.title.includes('Tenders')
                      ? '🍟'
                      : r.data.title.includes('Croque')
                        ? '🥪'
                        : '🍝'}
              </span>
              <Pill>{r.data.method}</Pill>
              <button
                className={`favorite ${r.data.favorite ? 'selected' : ''}`}
                aria-label={`${r.data.favorite ? 'Retirer des' : 'Ajouter aux'} favoris : ${r.data.title}`}
                aria-pressed={r.data.favorite}
                onClick={() =>
                  void save({ ...r, data: { ...r.data, favorite: !r.data.favorite } }).catch(() => {})
                }
              >
                <Heart size={18} fill={r.data.favorite ? 'currentColor' : 'none'} />
              </button>
            </div>
            <div className="recipe-body">
              <button className="recipe-title" onClick={() => setDetail(r.id)}>
                {r.data.title}
              </button>
              <div className="meta-row">
                <Clock3 size={14} />
                <span>{r.data.minutes} min</span>
                <span>·</span>
                <span>{r.data.cost}</span>
                {filter === 'stock' && (
                  <span>
                    {recipeMatch(r, records)}/{r.data.ingredients.length} en stock
                  </span>
                )}
              </div>
              <button className="button recipe-add" onClick={() => void plan(r).catch(() => {})}>
                <Plus size={16} />
                Au menu
              </button>
            </div>
          </article>
        ))}
      </div>
      {!shown.length && (
        <Empty title="Une nouvelle idée à inventer">Aucune recette ne correspond à ce filtre.</Empty>
      )}
      {recipe && (
        <Modal title={recipe.data.title} onClose={() => setDetail(null)}>
          <div className="meta-row">
            <Pill>{recipe.data.minutes} min</Pill>
            <Pill>{recipe.data.method}</Pill>
            <Pill>1 personne</Pill>
          </div>
          <h3>Dans votre cuisine</h3>
          <ul className="ingredients">
            {recipe.data.ingredients.map((i, n) => (
              <li key={n}>
                <span>{i.name}</span>
                <strong>
                  {i.quantity} {i.unit}
                </strong>
              </li>
            ))}
          </ul>
          <h3>Un pas après l’autre</h3>
          <ol className="recipe-steps">
            {recipe.data.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <div className="button-row">
            <button className="button primary" onClick={() => void plan(recipe).catch(() => {})}>
              <Plus size={16} />
              Au menu
            </button>
            <button
              className="button"
              onClick={() => {
                setEdit(recipe);
                setDetail(null);
              }}
            >
              <Pencil size={16} />
              Modifier
            </button>
            <DeleteButton
              name={recipe.data.title}
              onDelete={async () => {
                await remove(recipe);
                setDetail(null);
              }}
            />
          </div>
        </Modal>
      )}
      {edit && <RecipeEditor recipe={edit === 'new' ? undefined : edit} close={() => setEdit(null)} />}
    </>
  );
}
