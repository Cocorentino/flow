import { useState } from 'react';
import { LockKeyhole, Check, Activity } from 'lucide-react';
import { useFlow } from '../state';
import { makeRecord, ofKind, type Payload } from '../domain/model';
import { weekDays, dateLabel } from '../domain/dates';
import { CheckButton, Field, Form, PageHeading, Pill, str } from '../components/ui';
const moods = ['Difficile', 'Pas très en forme', 'Ça va', 'Plutôt bien', 'Très bien'];
export function Wellbeing() {
  const { records, save, date, settings, setSettings, toast } = useFlow();
  const journal = ofKind(records, 'wellbeing'),
    entry = journal.find((e) => e.data.date === date);
  const [mood, setMood] = useState(entry?.data.mood ?? 3);
  const [activities, setActivities] = useState<Payload<'wellbeing'>['activities']>(
    entry?.data.activities ?? [],
  );
  const medication = ofKind(records, 'health').find((e) => e.data.date === date);
  return (
    <>
      <PageHeading
        eyebrow="UN MOMENT POUR VOUS"
        title="Comment ça va, aujourd’hui ?"
        description="Un espace personnel. Rien à réussir, rien à justifier."
      >
        <Pill>
          <LockKeyhole size={14} /> Privé
        </Pill>
      </PageHeading>
      <p className="notice">
        Votre humeur et votre traitement ne sont jamais accessibles dans l’espace famille ni sur le tableau de
        bord STM32. Le traitement est conservé uniquement sur cet appareil.
      </p>
      {!settings.wellbeing ? (
        <section className="panel">
          <h2>Un petit carnet, si vous en avez envie.</h2>
          <p>
            Humeur, basket, petits accomplissements et notes personnelles. Vous pouvez le désactiver à tout
            moment.
          </p>
          <button className="button primary" onClick={() => setSettings({ wellbeing: true })}>
            Ouvrir mon carnet
          </button>
        </section>
      ) : (
        <>
          <section className="panel">
            <Form
              submit="Garder ce moment"
              onSubmit={async (f) => {
                await save(
                  makeRecord(
                    'wellbeing',
                    { date, mood, activities, win: str(f, 'win'), note: str(f, 'note') },
                    `wellbeing:${date}`,
                  ),
                );
                toast('Votre moment est enregistré.');
              }}
            >
              <h2>La météo intérieure</h2>
              <div className="mood-options">
                {moods.map((m, i) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mood === i + 1}
                    className={mood === i + 1 ? 'active' : ''}
                    onClick={() => setMood(i + 1)}
                  >
                    <span>{['☁', '☂', '⛅', '☀', '✹'][i]}</span>
                    <small>{m}</small>
                  </button>
                ))}
              </div>
              <fieldset>
                <legend>Ce qui a fait partie de la journée</legend>
                <div className="activity-options">
                  {(['Basket', 'Marche', 'Amis', 'Repos', 'Études'] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      className={activities.includes(a) ? 'active' : ''}
                      aria-pressed={activities.includes(a)}
                      onClick={() =>
                        setActivities((old) => (old.includes(a) ? old.filter((x) => x !== a) : [...old, a]))
                      }
                    >
                      {activities.includes(a) && <Check size={14} />} {a}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Field label="Une petite fierté">
                <input
                  name="win"
                  defaultValue={entry?.data.win}
                  maxLength={500}
                  placeholder="Même toute petite."
                />
              </Field>
              <Field label="Quelques mots pour moi">
                <textarea name="note" defaultValue={entry?.data.note} maxLength={2000} rows={3} />
              </Field>
            </Form>
          </section>
          <section className="panel">
            <div className="section-title">
              <h2>Ma semaine, simplement</h2>
              <Pill>
                <Activity size={14} />
                {
                  journal.filter(
                    (e) => weekDays(date).includes(e.data.date) && e.data.activities.includes('Basket'),
                  ).length
                }{' '}
                séance(s) de basket
              </Pill>
            </div>
            <div className="mood-history">
              {weekDays(date).map((d) => {
                const e = journal.find((x) => x.data.date === d);
                return (
                  <div key={d}>
                    <span>{e ? ['☁', '☂', '⛅', '☀', '✹'][e.data.mood - 1] : '·'}</span>
                    <small>{dateLabel(d, { weekday: 'short' })}</small>
                    <small>{e ? moods[e.data.mood - 1] : 'Non noté'}</small>
                  </div>
                );
              })}
            </div>
            <p className="muted small-text">Ces observations ne constituent pas une évaluation médicale.</p>
          </section>
          <section className="panel">
            <h2>Les moments gardés</h2>
            {journal
              .slice()
              .sort((a, b) => b.data.date.localeCompare(a.data.date))
              .slice(0, 14)
              .map((e) => (
                <div className="journal-entry" key={e.id}>
                  <strong>
                    {dateLabel(e.data.date, { day: 'numeric', month: 'long' })} · {moods[e.data.mood - 1]}
                  </strong>
                  <p>{e.data.win}</p>
                  <p className="muted">{e.data.note}</p>
                </div>
              ))}
            {!journal.length && (
              <p className="muted">Votre premier moment apparaîtra ici après enregistrement.</p>
            )}
          </section>
        </>
      )}
      <section className="panel">
        <div className="section-title">
          <h2>Suivi du traitement prescrit</h2>
          <LockKeyhole size={18} />
        </div>
        {!settings.health ? (
          <>
            <p>
              Facultatif et conservé uniquement sur cet appareil. Notez simplement si vous avez pris votre
              traitement.
            </p>
            <button className="button" onClick={() => setSettings({ health: true })}>
              Activer le suivi privé
            </button>
          </>
        ) : (
          <>
            <div className="habit-row">
              <CheckButton
                done={medication?.data.taken ?? false}
                label="Prise du traitement notée aujourd’hui"
                onClick={() =>
                  void save(
                    makeRecord(
                      'health',
                      {
                        date,
                        taken: !medication?.data.taken,
                        time: new Intl.DateTimeFormat('fr-FR', {
                          timeZone: 'Europe/Ljubljana',
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(new Date()),
                        note: '',
                      },
                      `health:${date}`,
                    ),
                  ).catch(() => {})
                }
              />
              <div>
                <strong>
                  {medication?.data.taken
                    ? `Prise notée à ${medication.data.time}`
                    : 'Prise non notée aujourd’hui'}
                </strong>
                <small>Une absence de saisie ne confirme pas un oubli.</small>
              </div>
            </div>
            <div className="mood-history">
              {weekDays(date).map((d) => (
                <div key={d}>
                  <span>
                    {ofKind(records, 'health').some((h) => h.data.date === d && h.data.taken) ? '✓' : '·'}
                  </span>
                  <small>{dateLabel(d, { weekday: 'short' })}</small>
                </div>
              ))}
            </div>
            <p className="small-text muted">
              En cas de doute ou d’oubli, suivez votre prescription et demandez conseil à un professionnel de
              santé. Ne modifiez pas la dose et ne doublez pas une prise sur la base de ce suivi.
            </p>
          </>
        )}
      </section>
    </>
  );
}
