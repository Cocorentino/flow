import { useState } from 'react';
import { Plus, WandSparkles, Package, Pencil, ChevronLeft, ChevronRight } from 'lucide-react';
import { useFlow } from '../state';
import { makeRecord, ofKind, type FlowRecord, type Ingredient } from '../domain/model';
import { groceryNeeds, ingredientKey } from '../domain/logic';
import { addDays, dateLabel, weekStart } from '../domain/dates';
import {
  CheckButton,
  DeleteButton,
  Empty,
  Field,
  Form,
  Modal,
  PageHeading,
  Pill,
  num,
  str,
} from '../components/ui';

function ItemEditor({
  item,
  stock,
  close,
}: {
  item?: FlowRecord<'shopping'> | FlowRecord<'inventory'>;
  stock: boolean;
  close: () => void;
}) {
  const { save } = useFlow();
  const i = item?.data;
  return (
    <Modal title={stock ? 'Dans mon placard' : 'Sur ma liste de courses'} onClose={close}>
      <Form
        onSubmit={async (f) => {
          const ingredient: Ingredient = {
            name: str(f, 'name'),
            quantity: num(f, 'quantity'),
            unit: str(f, 'unit') as Ingredient['unit'],
            category: str(f, 'category') as Ingredient['category'],
          };
          if (stock)
            await save(makeRecord('inventory', { ...ingredient, expires: str(f, 'expires') }, item?.id));
          else
            await save(
              makeRecord(
                'shopping',
                {
                  ...ingredient,
                  checked: item?.kind === 'shopping' ? item.data.checked : false,
                  boughtAt: item?.kind === 'shopping' ? item.data.boughtAt : '',
                  stocked: item?.kind === 'shopping' ? item.data.stocked : false,
                  sources: item?.kind === 'shopping' ? item.data.sources : [],
                  week: item?.kind === 'shopping' ? item.data.week : '',
                },
                item?.id,
              ),
            );
          close();
        }}
      >
        <Field label="Produit">
          <input name="name" required maxLength={160} defaultValue={i?.name} autoFocus />
        </Field>
        <div className="form-grid">
          <Field label="Quantité">
            <input
              name="quantity"
              type="number"
              min="0.01"
              max="100000"
              step="0.01"
              defaultValue={i?.quantity ?? 1}
              required
            />
          </Field>
          <Field label="Unité">
            <select name="unit" defaultValue={i?.unit ?? 'pièce'}>
              {['pièce', 'g', 'ml'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Rayon">
          <select name="category" defaultValue={i?.category ?? 'Frais'}>
            {['Frais', 'Épicerie', 'Surgelés', 'Maison'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        {stock && (
          <Field label="Date limite (facultatif)">
            <input
              name="expires"
              type="date"
              defaultValue={item?.kind === 'inventory' ? item.data.expires : ''}
            />
          </Field>
        )}
      </Form>
    </Modal>
  );
}
export function Groceries() {
  const { records, save, saveMany, remove, toast, date } = useFlow();
  const [tab, setTab] = useState('list'),
    [edit, setEdit] = useState<FlowRecord<'shopping'> | FlowRecord<'inventory'> | 'new' | null>(null),
    [stock, setStock] = useState(true),
    [week, setWeek] = useState(weekStart(date)),
    [generating, setGenerating] = useState(false);
  const groceries = ofKind(records, 'shopping'),
    inventory = ofKind(records, 'inventory');
  const visible: (FlowRecord<'shopping'> | FlowRecord<'inventory'>)[] =
    tab === 'stock'
      ? inventory
      : groceries.filter((g) => (tab === 'history' ? g.data.checked : !g.data.checked));
  async function generate() {
    setGenerating(true);
    try {
      const needs = groceryNeeds(records, week, stock);
      let added = 0;
      const changes: FlowRecord[] = [];
      for (const item of needs) {
        const current = groceries.find(
          (g) =>
            !g.data.checked &&
            g.data.sources.length > 0 &&
            g.data.week === week &&
            ingredientKey(g.data) === ingredientKey(item),
        );
        changes.push(makeRecord('shopping', { ...item, checked: false, boughtAt: '', week }, current?.id));
        added++;
      }
      for (const old of groceries.filter(
        (g) => !g.data.checked && g.data.sources.length > 0 && g.data.week === week,
      ))
        if (!needs.some((i) => ingredientKey(i) === ingredientKey(old.data)))
          changes.push({ ...old, deleted: true });
      if (changes.length) await saveMany(changes);
      toast(
        added
          ? `${added} article(s) actualisé(s) depuis le menu.`
          : 'Votre liste est déjà prête, ou aucun ingrédient ne manque.',
      );
    } finally {
      setGenerating(false);
    }
  }
  async function toStock(item: FlowRecord<'shopping'>) {
    const old = inventory.find((i) => ingredientKey(i.data) === ingredientKey(item.data));
    await saveMany([
      makeRecord(
        'inventory',
        {
          name: item.data.name,
          quantity: item.data.quantity + (old?.data.quantity ?? 0),
          unit: item.data.unit,
          category: item.data.category,
          expires: old?.data.expires ?? '',
        },
        old?.id,
      ),
      { ...item, data: { ...item.data, checked: true, stocked: true, boughtAt: date } },
    ]);
    toast('Ajouté à l’inventaire et marqué comme acheté.');
  }
  return (
    <>
      <PageHeading
        eyebrow="L’ESSENTIEL, SANS OUBLI"
        title="Courses & placard"
        description="Une liste légère, moins de gaspillage."
      >
        <button className="button primary" onClick={() => setEdit('new')}>
          <Plus size={18} />
          Un produit
        </button>
      </PageHeading>
      <div className="tabs">
        {[
          ['list', 'Ma liste'],
          ['stock', 'Mon placard'],
          ['history', 'Achats effectués'],
        ].map(([v, l]) => (
          <button key={v} className={tab === v ? 'active' : ''} onClick={() => setTab(v)}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'list' && (
        <div className="generate-card">
          <div>
            <h3>Votre menu devient une liste.</h3>
            <p>Les mêmes ingrédients sont regroupés, à unité identique.</p>
            <label className="inline-check">
              <input type="checkbox" checked={stock} onChange={(e) => setStock(e.target.checked)} />
              Déduire les aliments non périmés du placard
            </label>
            <div className="date-nav">
              <button
                className="icon-button"
                aria-label="Menu de la semaine précédente"
                onClick={() => setWeek(addDays(week, -7))}
              >
                <ChevronLeft size={16} />
              </button>
              <small>Semaine du {dateLabel(week, { day: 'numeric', month: 'long' })}</small>
              <button
                className="icon-button"
                aria-label="Menu de la semaine suivante"
                onClick={() => setWeek(addDays(week, 7))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <button
            className="button primary"
            disabled={generating}
            onClick={() => void generate().catch(() => toast('La liste n’a pas pu être générée.'))}
          >
            <WandSparkles size={17} />
            Générer ma liste
          </button>
        </div>
      )}
      {tab === 'stock' && (
        <p className="notice">
          L’inventaire est facultatif. Retirez ou ajustez les quantités après un repas. Une date dépassée est
          signalée et l’aliment n’est plus déduit des courses.
        </p>
      )}
      {['Frais', 'Épicerie', 'Surgelés', 'Maison']
        .filter((c) => visible.some((i) => i.data.category === c))
        .map((category) => (
          <section className="panel" key={category}>
            <div className="section-title">
              <h2>{category}</h2>
              <Pill>{visible.filter((i) => i.data.category === category).length}</Pill>
            </div>
            {visible
              .filter((i) => i.data.category === category)
              .map((item) => (
                <div className="shopping-row" key={item.id}>
                  {item.kind === 'shopping' ? (
                    <CheckButton
                      done={item.data.checked}
                      label={`Acheté : ${item.data.name}`}
                      onClick={() =>
                        void save({
                          ...item,
                          data: {
                            ...item.data,
                            checked: !item.data.checked,
                            boughtAt: item.data.checked ? '' : date,
                          },
                        }).catch(() => {})
                      }
                    />
                  ) : (
                    <span className="stock-icon">
                      <Package size={19} />
                    </span>
                  )}
                  <div className="row-main">
                    <strong>{item.data.name}</strong>
                    {item.kind === 'inventory' && item.data.expires && (
                      <small className={item.data.expires <= addDays(date, 2) ? 'expiry' : ''}>
                        {item.data.expires < date ? 'Date dépassée · ' : 'À utiliser avant le '}
                        {dateLabel(item.data.expires, { day: 'numeric', month: 'short' })}
                      </small>
                    )}
                    {item.kind === 'shopping' && item.data.checked && (
                      <small>Acheté le {item.data.boughtAt}</small>
                    )}
                  </div>
                  <strong className="quantity">
                    {item.data.quantity} {item.data.unit}
                  </strong>
                  {item.kind === 'shopping' && !item.data.checked && (
                    <button
                      className="icon-button"
                      aria-label={`Acheter et ranger ${item.data.name}`}
                      title="Acheter et ajouter au placard"
                      onClick={() => void toStock(item).catch(() => {})}
                    >
                      <Package size={17} />
                    </button>
                  )}
                  <button
                    className="icon-button"
                    aria-label={`Modifier ${item.data.name}`}
                    onClick={() => setEdit(item)}
                  >
                    <Pencil size={15} />
                  </button>
                  <DeleteButton name={item.data.name} onDelete={() => remove(item)} />
                </div>
              ))}
          </section>
        ))}
      {!visible.length && (
        <Empty
          title={
            tab === 'history'
              ? 'Vos prochains achats seront ici.'
              : tab === 'stock'
                ? 'Un petit tour dans les placards ?'
                : 'Rien à acheter pour le moment.'
          }
        >
          {tab === 'list'
            ? 'Choisissez des repas, puis générez votre liste.'
            : 'Vous gardez le contrôle sur les produits et les quantités.'}
        </Empty>
      )}
      {edit && (
        <ItemEditor
          item={edit === 'new' ? undefined : edit}
          stock={edit === 'new' ? tab === 'stock' : edit.kind === 'inventory'}
          close={() => setEdit(null)}
        />
      )}
    </>
  );
}
