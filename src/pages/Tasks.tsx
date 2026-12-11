import { useEffect, useState } from 'react';
import { Plus, Pencil, Repeat2 } from 'lucide-react';
import { useFlow } from '../state';
import { type FlowRecord, type Payload, makeRecord, ofKind } from '../domain/model';
import { subtaskDates, subtaskDone, toggleSubtask, taskDone, taskDue } from '../domain/logic';
import { dateLabel, weekDays } from '../domain/dates';
import {
  CheckButton,
  DeleteButton,
  Empty,
  Field,
  Form,
  Modal,
  PageHeading,
  Pill,
  str,
} from '../components/ui';

function TaskEditor({ task, close }: { task?: FlowRecord<'task'>; close: () => void }) {
  const { save, date } = useFlow(),
    t = task?.data;
  return (
    <Modal title={task ? 'Ajuster la tâche' : 'Libérer un peu de place dans ma tête'} onClose={close}>
      <Form
        onSubmit={async (f) => {
          const repeat = str(f, 'repeat') as Payload<'task'>['repeat'];
          const previous = [...(t?.subtasks ?? [])];
          const data: Payload<'task'> = {
            title: str(f, 'title'),
            category: str(f, 'category') as Payload<'task'>['category'],
            priority: str(f, 'priority') as Payload<'task'>['priority'],
            due: str(f, 'due'),
            repeat,
            reminder: str(f, 'reminder'),
            doneDates: t?.doneDates ?? [],
            created: t?.created ?? date,
            subtasks: str(f, 'subtasks')
              .split('\n')
              .filter(Boolean)
              .map((title) => {
                const index = previous.findIndex((s) => s.title === title);
                const old = index >= 0 ? previous.splice(index, 1)[0] : undefined;
                return {
                  id: old?.id ?? crypto.randomUUID(),
                  title,
                  done: repeat === 'none' && old && task ? subtaskDone(task, old, date) : false,
                  ...(repeat !== 'none'
                    ? {
                        doneDates:
                          old && task
                            ? t?.repeat === 'none'
                              ? old.done
                                ? [date]
                                : []
                              : subtaskDates(task, old)
                            : [],
                      }
                    : {}),
                };
              }),
          };
          await save(task ? { ...task, data } : makeRecord('task', data));
          close();
        }}
      >
        <Field label="Une chose à faire">
          <input
            name="title"
            defaultValue={t?.title}
            required
            maxLength={160}
            placeholder="Ex. lancer une machine"
            autoFocus
          />
        </Field>
        <div className="form-grid">
          <Field label="Catégorie">
            <select name="category" defaultValue={t?.category}>
              {['Studio', 'Études', 'Personnel', 'Basket'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Priorité">
            <select name="priority" defaultValue={t?.priority ?? 'Normale'}>
              {['Douce', 'Normale', 'Haute'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Échéance (facultatif)">
            <input type="date" name="due" defaultValue={t?.due} />
          </Field>
          <Field label="Répétition">
            <select name="repeat" defaultValue={t?.repeat ?? 'none'}>
              <option value="none">Une seule fois</option>
              <option value="daily">Tous les jours</option>
              <option value="weekly">Chaque semaine</option>
            </select>
          </Field>
        </div>
        <Field label="Rappel, application ouverte">
          <input name="reminder" type="time" defaultValue={t?.reminder} />
        </Field>
        <Field label="Petites étapes (facultatif)" hint="Une étape par ligne, jusqu’à 30.">
          <textarea
            name="subtasks"
            rows={3}
            defaultValue={t?.subtasks.map((s) => s.title).join('\n')}
            maxLength={4000}
          />
        </Field>
      </Form>
    </Modal>
  );
}
export function Tasks() {
  const { records, save, remove, date } = useFlow();
  const [view, setView] = useState('today'),
    [edit, setEdit] = useState<FlowRecord<'task'> | 'new' | null>(()=>new URLSearchParams(location.search).get('capture')==='1'?'new':null),
    [historyLimit, setHistoryLimit] = useState(30);
  useEffect(()=>{const url=new URL(location.href);if(url.searchParams.get('capture')==='1'){url.searchParams.delete('capture');history.replaceState(null,'',url);}},[]);
  const tasks = ofKind(records, 'task').sort(
    (a, b) =>
      ({ Haute: 0, Normale: 1, Douce: 2 })[a.data.priority] -
      { Haute: 0, Normale: 1, Douce: 2 }[b.data.priority],
  );
  const historyDays = [...new Set(tasks.flatMap((t) => t.data.doneDates))].sort().reverse();
  const groups =
    view === 'history'
      ? historyDays
          .slice(0, historyLimit)
          .map((d) => ({
            date: d,
            title: dateLabel(d),
            tasks: tasks.filter((t) => t.data.doneDates.includes(d)),
          }))
      : view === 'week'
        ? weekDays(date).map((d) => ({
            date: d,
            title: dateLabel(d, { weekday: 'long', day: 'numeric' }),
            tasks: tasks.filter((t) =>
              t.data.repeat !== 'none'
                ? taskDue(t, d)
                : t.data.due === d || (d === date && (!t.data.due || t.data.due < date)),
            ),
          }))
        : [
            {
              date,
              title:
                view === 'history'
                  ? 'Les choses accomplies'
                  : view === 'all'
                    ? 'Toutes mes tâches'
                    : 'Une chose à la fois',
              tasks: tasks.filter((t) =>
                view === 'history'
                  ? t.data.doneDates.length
                  : view === 'all'
                    ? !taskDone(t, date)
                    : taskDue(t, date) && !taskDone(t, date),
              ),
            },
          ];
  async function toggle(t: FlowRecord<'task'>, d: string) {
    const done = taskDone(t, d);
    await save({
      ...t,
      data: {
        ...t.data,
        doneDates: done
          ? t.data.repeat === 'none'
            ? []
            : t.data.doneDates.filter((x) => x !== d)
          : [...new Set([...t.data.doneDates, d])],
      },
    });
  }
  return (
    <>
      <PageHeading
        eyebrow="UN ESPRIT PLUS LÉGER"
        title="Mes tâches"
        description="Posez-les ici. Avancez à votre rythme."
      >
        <button className="button primary" onClick={() => setEdit('new')}>
          <Plus size={18} />
          Une tâche
        </button>
      </PageHeading>
      <div className="tabs">
        {[
          ['today', 'Aujourd’hui'],
          ['week', 'Semaine'],
          ['all', 'À faire'],
          ['history', 'Historique'],
        ].map(([v, l]) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
            {l}
          </button>
        ))}
      </div>
      {groups.map((group) => (
        <section className="panel task-group" key={group.date}>
          <h2>{group.title}</h2>
          {group.tasks.map((t) => (
            <div key={t.id} className="task-block">
              <div className="task-row">
                <CheckButton
                  done={taskDone(t, group.date)}
                  label={`Terminer ${t.data.title}`}
                  onClick={() => void toggle(t, group.date).catch(() => {})}
                />
                <div className="row-main">
                  <strong className={taskDone(t, group.date) ? 'strike' : ''}>{t.data.title}</strong>
                  <div className="meta-row">
                    <span>{t.data.category}</span>
                    {t.data.due && <span>{dateLabel(t.data.due, { day: 'numeric', month: 'short' })}</span>}
                    {t.data.repeat !== 'none' && <Repeat2 size={13} />}
                  </div>
                  {view === 'history' && (
                    <small>
                      {t.data.doneDates.length} réalisation(s) · dernière :{' '}
                      {t.data.doneDates.slice().sort().at(-1)}
                    </small>
                  )}
                </div>
                <Pill className={t.data.priority === 'Haute' ? 'peach' : ''}>{t.data.priority}</Pill>
                <button
                  className="icon-button"
                  aria-label={`Modifier ${t.data.title}`}
                  onClick={() => setEdit(t)}
                >
                  <Pencil size={15} />
                </button>
                <DeleteButton name={t.data.title} onDelete={() => remove(t)} />
              </div>
              {t.data.subtasks.length > 0 && (
                <div className="subtasks">
                  {t.data.subtasks.map((s) => (
                    <label key={s.id}>
                      <input
                        type="checkbox"
                        checked={subtaskDone(t, s, group.date)}
                        onChange={() => void save(toggleSubtask(t, s.id, group.date)).catch(() => {})}
                      />
                      {s.title}
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
          {!group.tasks.length && (
            <Empty
              title={
                view === 'history'
                  ? 'Les prochaines petites victoires seront ici.'
                  : 'Un peu d’espace pour souffler.'
              }
            >
              Vous pouvez ajouter une tâche quand vous en avez besoin.
            </Empty>
          )}
        </section>
      ))}
      {view === 'history' && !groups.length && <Empty title="Les prochaines petites victoires seront ici." />}
      {view === 'history' && historyDays.length > historyLimit && (
        <button className="button" onClick={() => setHistoryLimit((n) => n + 30)}>
          Voir les journées précédentes
        </button>
      )}
      {edit && <TaskEditor task={edit === 'new' ? undefined : edit} close={() => setEdit(null)} />}
    </>
  );
}
