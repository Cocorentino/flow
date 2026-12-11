import { useState } from 'react';
import { Plus, Pencil, Sun, Moon, Sunset, ChevronLeft, ChevronRight } from 'lucide-react';
import { useFlow } from '../state';
import { makeRecord, ofKind, type FlowRecord, type Payload } from '../domain/model';
import { habitDone, habitDue, progress } from '../domain/logic';
import { addDays, dateLabel, weekDays } from '../domain/dates';
import {
  CheckButton,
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

export function HabitRow({
  habit,
  date,
  compact = false,
}: {
  habit: FlowRecord<'habit'>;
  date: string;
  compact?: boolean;
}) {
  const { records, save } = useFlow();
  const [edit, setEdit] = useState(false);
  const done = habitDone(records, habit.id, date);
  return (
    <>
      <div className={`habit-row ${done ? 'is-done' : ''}`}>
        <CheckButton
          done={done}
          label={`${habit.data.title} · ${date}`}
          onClick={() =>
            void save(
              makeRecord('check', { habitId: habit.id, date, done: !done }, `check:${habit.id}:${date}`),
            ).catch(() => {})
          }
        />
        <div className="row-main">
          <strong>{habit.data.title}</strong>
          <small>{habit.data.cue}</small>
        </div>
        <span className="duration">{habit.data.minutes} min</span>
        {!compact && (
          <button
            aria-label={`Modifier ${habit.data.title}`}
            className="icon-button subtle"
            onClick={() => setEdit(true)}
          >
            <Pencil size={15} />
          </button>
        )}
      </div>
      {edit && <HabitEditor habit={habit} close={() => setEdit(false)} />}
    </>
  );
}
function HabitEditor({ habit, close }: { habit?: FlowRecord<'habit'>; close: () => void }) {
  const { save, remove, date } = useFlow();
  const h = habit?.data;
  return (
    <Modal title={habit ? 'Ajuster ma routine' : 'Une nouvelle petite habitude'} onClose={close}>
      <Form
        onSubmit={async (f) => {
          const data: Payload<'habit'> = {
            title: str(f, 'title'),
            cue: str(f, 'cue'),
            minutes: num(f, 'minutes'),
            period: str(f, 'period') as Payload<'habit'>['period'],
            days: f.getAll('days').map(Number),
            reminder: str(f, 'reminder'),
            created: h?.created ?? date,
          };
          await save(habit ? { ...habit, data } : makeRecord('habit', data));
          close();
        }}
      >
        <Field label="Habitude">
          <input
            name="title"
            defaultValue={h?.title}
            required
            maxLength={160}
            placeholder="Ex. ouvrir les volets"
            autoFocus
          />
        </Field>
        <Field label="Le tout premier geste">
          <input
            name="cue"
            defaultValue={h?.cue}
            maxLength={180}
            placeholder="Un départ facile, même sans motivation"
          />
        </Field>
        <div className="form-grid">
          <Field label="Moment">
            <select name="period" defaultValue={h?.period ?? 'Matin'}>
              {['Matin', 'Journée', 'Soir'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Durée (minutes)">
            <input name="minutes" type="number" min="1" max="120" defaultValue={h?.minutes ?? 2} />
          </Field>
        </div>
        <fieldset>
          <legend>Les jours qui vous conviennent</legend>
          <div className="day-options">
            {['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'].map((d, i) => (
              <label key={d}>
                <input type="checkbox" name="days" value={i} defaultChecked={h?.days.includes(i) ?? true} />
                <span>{d}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Rappel facultatif" hint="Rappels dans l’application ouverte. Activation dans Réglages.">
          <input type="time" name="reminder" defaultValue={h?.reminder} />
        </Field>
      </Form>
      {habit && (
        <div className="delete-line">
          <span>Retirer cette habitude</span>
          <DeleteButton
            name={habit.data.title}
            onDelete={async () => {
              await remove(habit);
              close();
            }}
          />
        </div>
      )}
    </Modal>
  );
}
export function Habits() {
  const { records, date: now } = useFlow();
  const [date, setDate] = useState(now),
    [adding, setAdding] = useState(false);
  const p = progress(records, date),
    habits = ofKind(records, 'habit').filter((h) => habitDue(h, date));
  return (
    <>
      <PageHeading
        eyebrow="LES PETITS GESTES COMPTENT"
        title="Mes routines"
        description="Un rythme qui vous aide, sans vous mettre la pression."
      >
        <button className="button primary" onClick={() => setAdding(true)}>
          <Plus size={18} />
          Une habitude
        </button>
      </PageHeading>
      <div className="week-strip">
        {weekDays(date).map((d) => {
          const n = progress(records, d);
          return (
            <button key={d} className={d === date ? 'selected' : ''} onClick={() => setDate(d)}>
              <small>{dateLabel(d, { weekday: 'short' })}</small>
              <strong>{Number(d.slice(-2))}</strong>
              <span className="day-dot" style={{ opacity: n.done ? 1 : 0.2 }} />
            </button>
          );
        })}
      </div>
      <div className="section-title">
        <div className="date-nav">
          <button
            className="icon-button"
            aria-label="Jour précédent"
            onClick={() => setDate(addDays(date, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <h2>{date === now ? 'Aujourd’hui' : dateLabel(date, { day: 'numeric', month: 'long' })}</h2>
          <button
            className="icon-button"
            aria-label="Jour suivant"
            disabled={date >= now}
            onClick={() => setDate(addDays(date, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <Pill>
          {p.done} / {p.total} petits pas
        </Pill>
      </div>
      <div className="progress-track">
        <span style={{ width: `${p.percent}%` }} />
      </div>
      {date > now ? (
        <Empty title="Chaque jour à son rythme">Vous pourrez cocher ces habitudes le jour venu.</Empty>
      ) : (
        ['Matin', 'Journée', 'Soir'].map((period, i) => (
          <section className="panel routine-group" key={period}>
            <SectionTitle title={period}>
              {[<Sun size={20} />, <Sunset size={20} />, <Moon size={20} />][i]}
            </SectionTitle>
            {habits
              .filter((h) => h.data.period === period)
              .map((h) => (
                <HabitRow key={h.id} habit={h} date={date} />
              ))}
            {!habits.some((h) => h.data.period === period) && (
              <p className="muted small-text">Un espace libre dans votre journée.</p>
            )}
          </section>
        ))
      )}
      <p className="gentle-note">
        Pas de série perdue, pas de retard à rattraper. On reprend là où on en est.
      </p>
      {adding && <HabitEditor close={() => setAdding(false)} />}
    </>
  );
}
